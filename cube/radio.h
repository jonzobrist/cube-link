#include <WiFi.h>
#include <sys/time.h>
#include "utc.h"
#include <WebServer.h>
#include <NimBLEDevice.h>
#include <Preferences.h>
#include <atomic>
#include <mutex>
#include <psa/crypto.h>
#include <qrcode.h>

WebServer api(80);
Preferences prefs;
char network[18], password[13];
std::atomic<uint32_t> lastControl{0}, controls{0x01646400}, spectrum{0};
std::atomic<bool> paired{false};
std::mutex guard;
uint8_t secret[16], challenge[16];
constexpr char serviceId[] = "2bdc5040-0698-4264-a0dc-1114db55cb12";
constexpr char controlId[] = "2bdc5041-0698-4264-a0dc-1114db55cb12";
constexpr char nonceId[] = "2bdc5042-0698-4264-a0dc-1114db55cb12";
NimBLECharacteristic *nonceChar,*hotspotChar;

String hexBytes(const uint8_t *b,int n) {
  String out;
  for(int i=0;i<n;i++) {
    char s[3];
    snprintf(s,sizeof(s),"%02X",b[i]);
    out += s;
  }
  return out;
}

bool mac(uint8_t domain,const uint8_t *body,uint8_t *out,size_t size=4,const uint8_t *salt=nullptr) {
  uint8_t data[17+161], digest[32];
  if(size>161) return false;
  data[0]=domain;
  memcpy(data+1,salt?salt:challenge,16);
  memcpy(data+17,body,size);
  psa_key_attributes_t attr=PSA_KEY_ATTRIBUTES_INIT;
  psa_set_key_type(&attr,PSA_KEY_TYPE_HMAC);
  psa_set_key_usage_flags(&attr,PSA_KEY_USAGE_SIGN_MESSAGE);
  psa_set_key_algorithm(&attr,PSA_ALG_HMAC(PSA_ALG_SHA_256));
  psa_key_id_t id;
  if(psa_import_key(&attr,secret,16,&id)!=PSA_SUCCESS) return false;
  size_t len=0;
  auto result=psa_mac_compute(id,PSA_ALG_HMAC(PSA_ALG_SHA_256),data,17+size,digest,sizeof(digest),&len);
  psa_destroy_key(id);
  if(result!=PSA_SUCCESS || len!=32) return false;
  memcpy(out,digest,16);
  return true;
}

// Expose only a masked, per-boot random hotspot key to the paired phone.
// 12 random salt bytes and 6 key bytes fit the minimum BLE payload.
void shareHotspot() {
  uint8_t salt[16]={}, packet[18], pad[16], body[4]={};
  esp_fill_random(salt,12);
  if(!mac(7,body,pad,4,salt)) return;
  memcpy(packet,salt,12);
  for(int i=0;i<6;i++) {
    char pair[3]={password[2*i],password[2*i+1],0};
    packet[12+i]=strtoul(pair,nullptr,16)^pad[i];
  }
  hotspotChar->setValue(packet,sizeof packet);
}

// The receiver periodically announces itself. Only complete printable lines
// are delivered. Enter requires its own authenticated button packet.
std::atomic<uint32_t> receiverSeen{0}, enterReceiver{0};
#include "wifi_setup.h"
#include "word_count.h"
std::atomic<uint32_t> wordsSent{0};
#include "display.h"
bool usbText(const uint8_t *msg,size_t size) {
  static WordCounter wordCounter;
  static char line[481];
  static unsigned used=0;
  static bool open=false;
  static uint32_t last=0;
#if CONFIG_IDF_TARGET_ESP32S3
  if(!typing || !USB) return false;
  if(msg[0]==0xB5) {
    if(msg[1]!=0x45 || msg[2]!=0x4e || msg[3]!=0x54 || !enqueueKeys("\n")) return false;
    wordCounter.inside=false;
    return true;
  }
#else
  uint32_t seen=receiverSeen.load();
  if(!seen || millis()-seen>3000) return false;
  if(msg[0]==0xB5) {
    uint32_t ready=enterReceiver.load();
    if(!ready || millis()-ready>3000 || msg[1]!=0x45 || msg[2]!=0x4e || msg[3]!=0x54) return false;
    wordCounter.inside=false;
    Serial.print("CUBE_ENTER\n");
    return true;
  }
#endif
  // C0..C3 carry 1-160 bytes. Flags mark the first and final block.
  if((msg[0]&0xfc)==0xc0) {
    if(msg[0]&1) { used=0; open=true; last=millis(); }
    if(!open || millis()-last>5000 || used+size-1>480) return false;
    uint8_t counter[4]={0}, pad[16];
    for(size_t i=0;i<size-1;i++) {
      if(i%16==0) {
        counter[3]=i/16;
        if(!mac(5,counter,pad)) { open=false; return false; }
      }
      uint8_t c=msg[i+1]^pad[i%16];
      if(c<32 || c>126) { open=false; return false; }
      line[used++]=c;
    }
    last=millis();
    if(!(msg[0]&2)) return true;
  } else if(msg[0]==0xB0) {
    used=0;
    open=true;
    last=millis();
    return true;
  }
  if(!open || millis()-last>5000) return false;
  last=millis();
  if(msg[0]==0xB4 || (msg[0]&0xfc)==0xc0) {
    open=false;
    if(!used) return false;
    line[used]=0;
#if CONFIG_IDF_TARGET_ESP32S3
    bool sent=enqueueKeys(line);
#else
    bool sent=Serial.printf("CUBE_TEXT %s\n",line)==used+11;
#endif
    if(sent) wordsSent.fetch_add(wordCounter.add(line));
    memset(line,0,sizeof(line));
    return sent;
  }
  unsigned n=msg[0]-0xB0;
  if(n>3 || used+n>480) return false;
  uint8_t zero[4]={0}, mask[16];
  if(!mac(4,zero,mask)) return false;
  for(unsigned i=0;i<n;i++) {
    uint8_t c=msg[i+1]^mask[i];
    if(c<32 || c>126) { open=false; return false; }
    line[used++]=c;
  }
  return true;
}

void rotateNonce() {
  esp_fill_random(challenge,16);
  challenge[0]=paired ? 1 : 0;
  if(paired) { challenge[1]=0x43; challenge[2]=0x4c; challenge[3]=0x35; }
#if CONFIG_IDF_TARGET_ESP32S3 && !defined(CUBE_KEYBOARD_ONLY)
  if(paired) challenge[3]='6'; // CL6 adds the remote while retaining CL5 time sync.
#endif
  nonceChar->setValue(challenge,16);
}

// The first authenticated packet binds a phone. Later packets carry controls.
bool command(const uint8_t *msg,size_t len,uint8_t *reply,bool ble=false) {
  std::lock_guard<std::mutex> lock(guard);
  uint8_t tag[16];
  if(len<18 || len>177) return false;
  size_t size=len-16;
  bool block=paired && (msg[0]&0xfc)==0xc0;
  if((!block && size!=4) || !mac(1,msg,tag,size)) return false;
  volatile unsigned diff=0;
  for(int i=0;i<16;i++) diff=diff | (tag[i]^msg[i+size]);
  if(diff || !mac(2,msg,reply,size)) return false;
  if(!paired) {
    uint8_t owner[16];
    if(!mac(3,msg,owner) || prefs.putBytes("owner",owner,16)!=16) return false;
    memcpy(secret,owner,16);
    shareHotspot();
    paired=true;
  } else {
#if CONFIG_IDF_TARGET_ESP32S3 && !defined(CUBE_KEYBOARD_ONLY)
    if((msg[0]&0xfc)==0x40) {
      if(!enqueueRemote(msg)) return false;
      rotateNonce();
      return true;
    }
#endif
    if(clockPacket(msg)) {
      struct timeval now={time_t(clockSeconds(msg)),0};
      if(settimeofday(&now,nullptr)!=0) return false;
      rotateNonce();
      return true;
    }
    if(ble && msg[0]>=0xd0 && msg[0]<=0xf1) {
      if(!provision(msg)) return false;
      rotateNonce();
      return true;
    }
    if (block || (msg[0]>>4)==0xB) {
      if(!usbText(msg,size)) return false;
      rotateNonce();
      return true;
    }
    // Seven 4-bit levels correspond to the seven voxel columns.
    if ((msg[0] >> 4)==0xA) {
      spectrum.store((uint32_t(msg[0])<<24)|(msg[1]<<16)|(msg[2]<<8)|msg[3]);
      controls.store((controls.load() & 0x00ffff00) | 0x03000000);
    } else {
      if(msg[0]>2 || msg[1]>200 || msg[2]>100) return false;
      controls.store((uint32_t(msg[0])<<24)|(msg[1]<<16)|(msg[2]<<8)|msg[3]);
    }
    lastControl.store(millis());
  }
  rotateNonce();
  return true;
}

class Input : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *ch, NimBLEConnInfo &) override {
    auto msg=ch->getValue();
    uint8_t reply[16];
    if(command(msg.data(),msg.size(),reply,true)) ch->setValue(reply,16);
    else ch->setValue("ERR");
  }
};

void drawCode(esp_qrcode_handle_t qr) {
#ifdef CUBE_LILY
  int n=esp_qrcode_get_size(qr), scale=232/(n+8), origin=(240-n*scale)/2;
  frame.fillScreen(0xffff);
  for(int y=0;y<n;y++) for(int x=0;x<n;x++)
    if(esp_qrcode_get_module(qr,x,y)) frame.fillRect(origin+x*scale,origin+y*scale,scale,scale,0);
  lilyPixels(0,300,240,236,frame.getBuffer());
#else
  int n=esp_qrcode_get_size(qr), scale=160/(n+8), origin=(172-n*scale)/2;
  lcd.fillRect(6,156,160,160,0xffff);
  for(int y=0;y<n;y++) for(int x=0;x<n;x++)
    if(esp_qrcode_get_module(qr,x,y)) lcd.fillRect(origin+x*scale,150+origin+y*scale,scale,scale,0);
#endif
}

bool compact=true;
void pairingScreen() {
  static uint32_t held=0;
  if(digitalRead(bootPin)==HIGH) held=0;
  else if(!held) held=millis();
  else if(millis()-held>=5000) {
    std::lock_guard<std::mutex> lock(guard);
    if(prefs.isKey("wifi")) prefs.remove("wifi");
    if(!prefs.isKey("owner") || prefs.remove("owner")) ESP.restart();
    held=0;
  }
  if(compact && paired) {
    compact=false;
    lcd.fillScreen(0);
  }
  if(!compact) hud::refresh();
}

void startRadio() {
  pinMode(bootPin,INPUT_PULLUP);
  WiFi.persistent(false);
  WiFi.mode(WIFI_AP_STA);
  snprintf(network,sizeof(network),"Cube-%04X",(unsigned)(ESP.getEfuseMac()>>32)&65535);
  snprintf(password,sizeof(password),"%08X%04X",(unsigned)esp_random(),(unsigned)esp_random()&65535);
  WiFi.softAP(network,password);
  if(psa_crypto_init()!=PSA_SUCCESS || !prefs.begin("cubelink",false)) {
    lcd.println("Storage/crypto error");
    return;
  }
  paired=prefs.getBytesLength("owner")==16 && prefs.getBytes("owner",secret,16)==16;
  if(!paired) {
    esp_fill_random(secret,16);
    hud::pairing();
    auto cfg=ESP_QRCODE_CONFIG_DEFAULT();
    cfg.display_func=drawCode;
    cfg.qrcode_ecc_level=ESP_QRCODE_ECC_MED;
    String payload=String("CL2:")+(network+5)+":"+hexBytes(secret,16);
    esp_qrcode_generate(&cfg,payload.c_str());
  }
  wifiChanged=true;
  WiFi.setAutoReconnect(false);
  MDNS.begin(network);
  NimBLEDevice::init(network);
  auto server=NimBLEDevice::createServer();
  server->advertiseOnDisconnect(true);
  auto svc=server->createService(serviceId);
  nonceChar=svc->createCharacteristic(nonceId,NIMBLE_PROPERTY::READ,16);
  hotspotChar=svc->createCharacteristic("2bdc5044-0698-4264-a0dc-1114db55cb12",NIMBLE_PROPERTY::READ,18);
  if(paired) shareHotspot();
  wifiStatus=svc->createCharacteristic("2bdc5043-0698-4264-a0dc-1114db55cb12",NIMBLE_PROPERTY::READ,2);
  updateNetwork();
  rotateNonce();
  auto ch=svc->createCharacteristic(controlId,NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::READ,177);
  static Input input;
  ch->setCallbacks(&input);
  svc->start();
  auto adv=NimBLEDevice::getAdvertising();
  adv->addServiceUUID(serviceId);
  adv->enableScanResponse(true);
  adv->setName(network);
  adv->start();
  api.on("/challenge",HTTP_GET,[](){
    std::lock_guard<std::mutex> lock(guard);
    api.sendHeader("Cache-Control","no-store");
    api.send(200,"text/plain",hexBytes(challenge,16));
  });
  api.on("/control",HTTP_POST,[](){
    String body=api.arg("plain");
    uint8_t msg[177], reply[16];
    int size=body.length()/2;
    bool ok=body.length()%2==0 && size>=18 && size<=177;
    for(int i=0;ok && i<2*size;i++) ok=isxdigit(body[i]);
    if(ok) {
      for(int i=0;i<size;i++) msg[i]=strtoul(body.substring(i*2,i*2+2).c_str(),nullptr,16);
      ok=command(msg,size,reply);
    }
    api.send(ok?200:403,"text/plain",ok?hexBytes(reply,16):String("ERR"));
  });
  api.begin();
}

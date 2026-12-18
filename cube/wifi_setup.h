#pragma once
#include <ESPmDNS.h>

// Called under guard after BLE authentication. Use the minimum BLE MTU.
// Each sequential fragment has its own challenge, authenticator and pad.
struct NetworkConfig { char ssid[33]; char pass[66]; };
static_assert(sizeof(NetworkConfig)==99);
std::atomic<bool> wifiChanged{false};
NimBLECharacteristic *wifiStatus;
bool provision(const uint8_t *msg) {
  static NetworkConfig pending{};
  static unsigned next=0;
  static uint32_t started=0;
  if(msg[0]==0xf1) {
    next=0;
    memset(&pending,0,sizeof pending);
    if(prefs.isKey("wifi") && !prefs.remove("wifi")) return false;
    wifiChanged=true;
    return true;
  }
  unsigned index=msg[0]-0xd0;
  if(!index) { next=0; started=millis(); }
  if(index!=next || index>=33 || millis()-started>30000) return false;
  uint8_t pad[16], counter[4]={msg[0],0,0,0};
  if(!mac(6,counter,pad)) return false;
  for(int i=0;i<3;i++) reinterpret_cast<uint8_t*>(&pending)[3*index+i]=msg[i+1]^pad[i];
  if(++next<33) return true;
  next=0;
  size_t len=strnlen(pending.pass,sizeof pending.pass);
  bool ok=pending.ssid[0] && !pending.ssid[32] && len>=8 && len<=63 &&
    prefs.putBytes("wifi",&pending,sizeof pending)==sizeof pending;
  memset(&pending,0,sizeof pending);
  if(ok) wifiChanged=true;
  return ok;
}

bool usbReady() {
#if CONFIG_IDF_TARGET_ESP32S3
  return typing && USB;
#else
  uint32_t seen=receiverSeen.load();
  return seen && millis()-seen<3000;
#endif
}

void updateNetwork() {
  static bool saved=false;
  static uint32_t retry=0;
  if(wifiChanged.exchange(false)) {
    NetworkConfig cfg{};
    {
      std::lock_guard<std::mutex> lock(guard);
      saved=paired && prefs.getBytesLength("wifi")==sizeof cfg &&
        prefs.getBytes("wifi",&cfg,sizeof cfg)==sizeof cfg;
    }
    WiFi.disconnect(false,true);
    if(saved) WiFi.begin(cfg.ssid,cfg.pass);
    memset(&cfg,0,sizeof cfg);
    retry=millis();
  }
  bool online=WiFi.status()==WL_CONNECTED;
  static bool ntpStarted=false;
  if(online && !ntpStarted) {
    configTime(0,0,"pool.ntp.org","time.cloudflare.com");
    ntpStarted=true;
  }
  if(saved && !online && millis()-retry>30000) {
    retry=millis();
    WiFi.reconnect();
  }
  bool ready=usbReady();
  uint8_t flags[]={uint8_t(!saved?0:online?2:1),uint8_t(ready)};
  if(wifiStatus) wifiStatus->setValue(flags,2);
}

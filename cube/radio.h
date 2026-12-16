#include <WiFi.h>
#include <WebServer.h>
#include <NimBLEDevice.h>
#include <atomic>

WebServer api(80);
char pinCode[9], network[18], password[13];
std::atomic<uint32_t> lastControl{0};
std::atomic<uint32_t> controls{0x00646400}; // mode, speed, brightness, level
constexpr char serviceId[] = "2bdc5040-0698-4264-a0dc-1114db55cb12";
constexpr char controlId[] = "2bdc5041-0698-4264-a0dc-1114db55cb12";

bool command(const char *msg, size_t len) {
  if (len != 16 || memcmp(msg, pinCode, 8)) return false;
  uint32_t value = 0;
  for (int i=8; i<16; ++i) {
    char c = msg[i];
    if (!isxdigit(c)) return false;
    value = value*16 + (isdigit(c) ? c-'0' : tolower(c)-'a'+10);
  }
  if ((value>>24)>2 || ((value>>16)&255)>200 || ((value>>8)&255)>100) return false;
  lastControl.store(millis());
  controls.store(value);
  return true;
}

class Input : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *ch, NimBLEConnInfo &) override {
    auto msg = ch->getValue();
    bool ok = command((const char*)msg.data(), msg.size());
    ch->setValue(ok ? "OK" : "ERR");
  }
};

void startRadio() {
  WiFi.mode(WIFI_AP);
  snprintf(network,sizeof(network),"Cube-%04X",(unsigned)(ESP.getEfuseMac()>>32)&65535);
  snprintf(password,sizeof(password),"%08X%04X",(unsigned)esp_random(),(unsigned)esp_random()&65535);
  snprintf(pinCode,sizeof(pinCode),"%08X",(unsigned)esp_random());
  bool online = WiFi.softAP(network,password);
  lcd.setCursor(8,12);
  lcd.printf("%s\n Wi-Fi  %s\n Code   %s",online ? network : "Wi-Fi offline",password,pinCode);
  api.on("/control",HTTP_POST,[](){
    String msg = api.arg("plain");
    bool ok = command(msg.c_str(),msg.length());
    api.send(ok ? 200 : 403,"text/plain",ok ? "OK" : "ERR");
  });
  api.begin();
  NimBLEDevice::init(network);
  auto server = NimBLEDevice::createServer();
  server->advertiseOnDisconnect(true);
  auto svc = server->createService(serviceId);
  auto ch = svc->createCharacteristic(controlId,NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::READ,20);
  static Input input;
  ch->setCallbacks(&input);
  svc->start();
  auto adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(serviceId);
  adv->enableScanResponse(true);
  adv->setName(network);
  adv->start();
}

#pragma once
#if CONFIG_IDF_TARGET_ESP32S3
#if ARDUINO_USB_MODE || ARDUINO_USB_CDC_ON_BOOT
#error Select USB-OTG (TinyUSB) with CDC on boot disabled
#endif
#include <USB.h>
#include <USBHIDKeyboard.h>
USBHIDKeyboard keyboard;
// Queue whole phrases so Bluetooth callbacks never wait for hundreds of key reports.
struct Phrase { char text[481]; };
QueueHandle_t typing;
void keyboardTask(void *) {
  Phrase p;
  for(;;) {
    if(xQueueReceive(typing,&p,portMAX_DELAY)!=pdTRUE) continue;
    for(char c:p.text) {
      if(!c || !USB) break;
      keyboard.write(c=='\n' ? KEY_RETURN : uint8_t(c));
      delay(3);
    }
    if(!USB) xQueueReset(typing);
    memset(&p,0,sizeof p);
  }
}
void startKeyboard() {
  typing=xQueueCreate(6,sizeof(Phrase));
  if(!typing || xTaskCreate(keyboardTask,"typing",4096,nullptr,2,nullptr)!=pdPASS) {
    typing=nullptr;
    return;
  }
  USB.productName("Cube Link STT");
  keyboard.begin();
  USB.begin();
}
bool enqueueKeys(const char *line) {
  Phrase p={};
  strlcpy(p.text,line,sizeof p.text);
  return typing && USB && xQueueSend(typing,&p,0)==pdTRUE;
}
#endif

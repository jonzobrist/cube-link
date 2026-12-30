#pragma once
#if CONFIG_IDF_TARGET_ESP32S3
#if ARDUINO_USB_MODE || ARDUINO_USB_CDC_ON_BOOT
#error Select USB-OTG (TinyUSB) with CDC on boot disabled
#endif
#include <atomic>
#include <USB.h>
#include <USBHIDKeyboard.h>
#ifndef CUBE_KEYBOARD_ONLY
#include <USBHIDMouse.h>
#include <USBHIDConsumerControl.h>
#include "remote.h"
// Register a report-protocol interface before the keyboard. A boot-keyboard
// interface can suppress report IDs, which a composite device needs.
USBHIDMouse pointerHid;
USBHIDConsumerControl mediaHid;
#endif
USBHIDKeyboard keyboard;
#ifndef CUBE_KEYBOARD_ONLY
void dispatchRemote(RemoteAction action) {
  static constexpr uint16_t media[]={
    CONSUMER_CONTROL_SCAN_PREVIOUS, CONSUMER_CONTROL_PLAY_PAUSE, CONSUMER_CONTROL_SCAN_NEXT,
    CONSUMER_CONTROL_VOLUME_DECREMENT, CONSUMER_CONTROL_MUTE, CONSUMER_CONTROL_VOLUME_INCREMENT
  };
  static constexpr uint8_t nav[]={
    KEY_LEFT_ARROW,KEY_UP_ARROW,KEY_DOWN_ARROW,KEY_RIGHT_ARROW,
    KEY_ESC,KEY_TAB,KEY_BACKSPACE,' ',KEY_HOME,KEY_PAGE_UP,KEY_PAGE_DOWN,KEY_END
  };
  if(!action.valid()) return;
  switch(action.op) {
    case 0x40: pointerHid.move(int8_t(action.a),int8_t(action.b),int8_t(action.c)); break;
    case 0x41: pointerHid.click(action.a==1 ? MOUSE_LEFT : MOUSE_RIGHT); break;
    case 0x42: mediaHid.press(media[action.a-1]); mediaHid.release(); break;
    case 0x43: keyboard.write(nav[action.a-1]); break;
  }
}
#endif

// One worker owns HID so a click cannot split a keystroke or shift a phrase's focus.
struct Phrase {
  uint32_t session;
#ifndef CUBE_KEYBOARD_ONLY
  RemoteAction action;
  uint32_t queued;
#endif
  char text[481];
};
QueueHandle_t typing;
std::atomic<uint32_t> usbSession{0}, outstandingText{0};
void keyboardTask(void *) {
  Phrase p;
  for(;;) {
    if(xQueueReceive(typing,&p,portMAX_DELAY)!=pdTRUE) continue;
#ifndef CUBE_KEYBOARD_ONLY
    if(p.action.op) {
      if(USB && p.session==usbSession.load() && p.action.current(millis(),p.queued))
        dispatchRemote(p.action);
      continue;
    }
#endif
    for(char c:p.text) {
      if(!c || !USB || p.session!=usbSession.load()) break;
      keyboard.write(c=='\n' ? KEY_RETURN : uint8_t(c));
      delay(3);
    }
    outstandingText--;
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
  USB.onEvent([](void *,esp_event_base_t,int32_t event,void *){
    if(event==ARDUINO_USB_STOPPED_EVENT || event==ARDUINO_USB_SUSPEND_EVENT) usbSession++;
  });
  keyboard.begin();
#ifndef CUBE_KEYBOARD_ONLY
  pointerHid.begin();
  mediaHid.begin();
#endif
  USB.begin();
}
bool enqueueKeys(const char *line) {
  Phrase p={};
  p.session=usbSession.load();
  strlcpy(p.text,line,sizeof p.text);
  outstandingText++;
  if(typing && USB && xQueueSend(typing,&p,0)==pdTRUE) return true;
  outstandingText--;
  return false;
}
#ifndef CUBE_KEYBOARD_ONLY
bool enqueueRemote(const uint8_t *msg) {
  Phrase p={};
  p.session=usbSession.load();
  p.action={msg[0],msg[1],msg[2],msg[3]};
  p.queued=millis();
  return p.action.valid() && typing && USB && !outstandingText.load() &&
         xQueueSend(typing,&p,0)==pdTRUE;
}
#endif
#endif

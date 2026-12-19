#ifdef CUBE_LILY
#include <Arduino_GFX_Library.h>
static Arduino_ESP32QSPI bus(6,47,18,7,48,5);
static Arduino_RM67162 panel(&bus,17,0);
void lilyBegin() {
  delay(100);
  panel.begin();
}
void lilyPixels(int x,int y,int w,int h,uint16_t *pixels) {
  panel.draw16bitRGBBitmap(x,y,pixels,w,h);
}
#endif

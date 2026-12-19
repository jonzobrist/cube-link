#pragma once
// Keep the shared HUD in its 172 px design grid. Expand in strips to
// avoid allocating another full image in internal RAM.
void lilyBegin();
void lilyPixels(int x,int y,int w,int h,uint16_t *pixels);
struct LilyDisplay {
  uint16_t color565(int r,int g,int b) {return ((r&248)<<8)|((g&252)<<3)|(b>>3);}
  void fillRect(int x,int y,int w,int h,uint16_t color) {
    uint16_t line[240];
    std::fill_n(line,w,color);
    for(int i=0;i<h;i++) lilyPixels(x,y+i,w,1,line);
  }
  void fillScreen(int color) {fillRect(0,0,240,536,color);}
  void println(const char *) {fillScreen(0xf800);}
  void drawRGBBitmap(int,int top,uint16_t *src,int,int rows) {
    int y=top==260?452:top==138?276:0;
    int height=rows==60?84:24;
    uint16_t line[240];
    for(int j=0;j<height;j++) {
      for(int x=0;x<240;x++) line[x]=src[(j*rows/height)*widthPx+x*172/240];
      lilyPixels(0,y+j,240,1,line);
    }
  }
} lcd;

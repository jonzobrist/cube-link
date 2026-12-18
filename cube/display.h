#pragma once

// Static panels reuse the animation buffer between frames. GFX writes host-order
// RGB565 for drawRGBBitmap, while the animation streams its own swapped pixels.
namespace hud {
constexpr uint16_t base=0x0843, panel=0x10c6, rail=0x1a70, cyan=0x27ff,
                   pink=0xf976, mint=0x77f1, white=0xe7ff, muted=0x8578;
void label(int x,int y,const char *s,uint16_t color) {
  frame.setTextWrap(false);
  frame.setTextColor(color);
  frame.setCursor(x,y);
  frame.print(s);
}
void slashes(int x,int y,uint16_t color) {
  for(int i=0;i<3;i++,x+=5)
    for(int j=0;j<3;j++) frame.drawLine(x+j,y+6,x+j+3,y,color);
}
// A sheared, cut-corner pixel wordmark. Each row is five bits wide.
void logo(int x,int y) {
  static const uint8_t glyphs[8][7]={
    {15,16,16,16,16,16,15},{17,17,17,17,17,17,14},
    {30,17,17,30,17,17,30},{31,16,16,30,16,16,31},
    {16,16,16,16,16,16,31},{31,4,4,4,4,4,31},
    {17,25,25,21,19,19,17},{17,18,20,24,20,18,17}
  };
  for(int i=0;i<8;i++,x+=12) {
    if(i==4) x+=4;
    for(int r=0;r<7;r++) for(int c=0;c<5;c++)
      if(glyphs[i][r]&(16>>c)) frame.fillRect(x+2*c+(6-r)/3,y+2*r,2,2,i<4?white:cyan);
  }
}
void digits(uint32_t words) {
  static const uint8_t segments[]={0x3f,6,0x5b,0x4f,0x66,0x6d,0x7d,7,0x7f,0x6f};
  char value[12];
  snprintf(value,sizeof value,"%05lu",(unsigned long)words);
  if(strlen(value)>6) { label(10,17,value,white); return; }
  bool leading=true;
  for(int i=0;value[i];i++) {
    const int x=9+i*13;
    leading=leading && value[i]=='0' && value[i+1];
    const uint16_t ink=leading?rail:mint;
    uint8_t mask=segments[value[i]-'0'];
    for(int y=0;y<21;y++) {
      int left=x+(20-y)/9;
      if(y%9<3) {
        if(mask&(1<<(y<3?0:y<12?6:3))) frame.drawFastHLine(left+1,10+y,8,ink);
      } else {
        if(mask&(y<9?32:16)) frame.drawFastHLine(left,10+y,3,ink);
        if(mask&(y<9?2:4)) frame.drawFastHLine(left+7,10+y,3,ink);
      }
    }
  }
}
void header(bool online,const String &ssid,bool linked) {
  frame.fillRect(0,0,widthPx,60,base);
  frame.drawFastHLine(9,3,108,rail);
  frame.drawFastHLine(9,3,25,cyan);
  logo(9,9);
  frame.fillRoundRect(118,8,47,16,3,panel);
  label(124,12,linked?"LINKED":"PAIRED",linked?mint:muted);
  frame.fillRect(6,30,160,25,panel);
  frame.fillRect(6,30,2,25,online?cyan:pink);
  for(int i=0;i<4;i++) frame.fillRect(12+i*4,46-i*3,3,4+i*3,online?cyan:rail);
  if(!online) frame.drawLine(11,36,28,51,pink);
  label(34,33,"WI-FI",online?cyan:pink);
  if(!online) label(34,44,"NOT CONNECTED",white);
  else {
    char name[33]={};
    int n=0;
    for(unsigned i=0;i<ssid.length() && n<32;i++) {
      uint8_t c=ssid[i];
      if((c&0xc0)!=0x80) name[n++]=(c>=32 && c<127)?c:'?';
    }
    if(n>21) {
      char first[13]={};
      memcpy(first,name,12);
      label(74,33,first,white);
      label(34,44,name+12,white);
    } else label(34,44,name,white);
  }
  frame.drawFastHLine(6,58,160,rail);
  frame.drawFastHLine(137,58,29,cyan);
  lcd.drawRGBBitmap(0,0,frame.getBuffer(),widthPx,60);
}
void clockLine(int y,time_t now) {
  char stamp[17];
  bool synced=formatUTC(now,stamp);
  label(10,y,synced?stamp:"---- -- -- --:--",synced?white:muted);
  label(115,y,"UTC",cyan);
  slashes(142,y,pink);
}
void footer(uint32_t words,bool ready,time_t now) {
  frame.fillRect(0,0,widthPx,60,base);
  frame.drawFastHLine(6,1,160,rail);
  frame.drawFastHLine(6,1,29,pink);
  digits(words);
  label(94,10,"WORDS SENT",white);
  label(94,23,ready?"USB READY":"USB OFF",ready?mint:pink);
  frame.drawFastHLine(8,37,156,rail);
  clockLine(44,now);
  lcd.drawRGBBitmap(0,260,frame.getBuffer(),widthPx,60);
}
void refresh() {
  static uint32_t last=0,previous=0;
  static bool initialized=false,oldOnline=false,oldReady=false,oldLinked=false;
  static String lastName;
  uint32_t now=millis();
  if(initialized && now-last<300) return;
  last=now;
  bool online=WiFi.status()==WL_CONNECTED;
  String name=online?WiFi.SSID():String();
  uint32_t control=lastControl.load();
  bool linked=control && now-control<6500;
  bool ready=usbReady();
  uint32_t words=wordsSent.load();
  if(!initialized || oldOnline!=online || name!=lastName || oldLinked!=linked)
    header(online,name,linked);
  static time_t lastMinute=0;
  time_t seconds=time(nullptr);
  if(!initialized || previous!=words || oldReady!=ready || seconds/60!=lastMinute) {
    footer(words,ready,seconds);
    lastMinute=seconds/60;
  }
  initialized=true;
  oldOnline=online; oldLinked=linked; lastName=name;
  previous=words; oldReady=ready;
}
void pairing() {
  frame.fillRect(0,0,widthPx,18,base);
  slashes(9,6,pink);
  label(33,6,network,cyan);
  label(97,6,"SCAN TO PAIR",white);
  lcd.drawRGBBitmap(0,0,frame.getBuffer(),widthPx,18);
  frame.fillRect(0,0,widthPx,18,panel);
  label(17,5,"PAIR VIA BLUETOOTH",cyan);
  slashes(142,5,pink);
  lcd.drawRGBBitmap(0,138,frame.getBuffer(),widthPx,18);
}
}

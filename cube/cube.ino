#include <Adafruit_ST7789.h>
#include "demo.h"

#include "keyboard.h"
#ifdef CUBE_LILY
#include <algorithm>
constexpr int widthPx=240, heightPx=368, bootPin=0;
#include "lily.h"
#else
constexpr int widthPx = 172, heightPx = 200;
#if CONFIG_IDF_TARGET_ESP32S3
constexpr int cs=42, dc=41, rst=39, bl=48, bootPin=0;
#elif CONFIG_IDF_TARGET_ESP32C6
constexpr int cs=14, dc=15, rst=21, bl=22, bootPin=9;
#else
#error Unsupported Cube Link board
#endif
Adafruit_ST7789 lcd(&SPI, cs, dc, rst);
#endif
GFXcanvas16 frame(widthPx, heightPx);
#include "radio.h"

struct Vec { float x, y, z; };
struct Point { int x, y; };
struct Voxel {
  Vec home, scatter;
  float delayTime, radius;
  int band;
} voxels[343];
struct Box {
  Vec center;
  float size, energy, light;
} boxes[343];

float bands[16], assembly, dim, level;
uint32_t lastPacket;
bool connected;
unsigned long frames, drawMs, sendMs;

void update(uint32_t now) {
#if CONFIG_IDF_TARGET_ESP32C6
  static uint8_t payload[18];
  static unsigned used = sizeof(payload);
  while (Serial.available()) {
    int b = Serial.read();
    if (used==sizeof(payload) && b==69) {enterReceiver.store(millis());continue;}
    if (used==sizeof(payload) && b==82) {receiverSeen.store(millis());continue;}
    if (used == sizeof(payload) && b == '?') {
      Serial.printf("tstt frames=%lu usb=%d band0=%d draw=%lu send=%lu heap=%u rotation=%u words=%lu ready=%d\n", frames, connected, int(bands[0]*254), drawMs, sendMs, ESP.getFreeHeap(),lcd.getRotation(),(unsigned long)wordsSent.load(),usbReady());
      continue;
    }
    if (b == 255) used = 0;
    else if (used < sizeof(payload)) {
      payload[used++] = b;
      if (used == sizeof(payload)) {
        assembly = payload[0] / 254.f;
        dim = payload[1] / 254.f;
        for (int i = 0; i < 16; ++i) bands[i] = payload[i+2] / 254.f;
        lastPacket = now;
        connected = true;
      }
    }
  }
  if (connected && now - lastPacket < 1000) return;
#endif
  connected = false;
  assembly = fminf(1, now * .00045f);
  dim = 0;
  if (paired && controls.load()>>24) return;
  unsigned offset = now / hopMs % ((sizeof(demo)-1)/16) * 16;
  for (int i = 0; i < 16; ++i)
    bands[i] = .6f * bands[i] + .22f * (demo[offset+i]-'0') / 9;
}

float norm(Vec v) { return sqrtf(v.x*v.x + v.y*v.y + v.z*v.z); }
float unit(float x) { return fminf(1, fmaxf(0, x)); }
float mix(float a, float b, float t) { return a + (b-a)*t; }

void setup() {
#if CONFIG_IDF_TARGET_ESP32S3
  startKeyboard();
#ifndef CUBE_LILY
  SPI.begin(40,-1,45,cs);
#endif
#else
  Serial.begin(115200);
  pinMode(4, OUTPUT);
  digitalWrite(4, HIGH); // deselect SD
  SPI.begin(7, 5, 6, cs);
#endif
#ifdef CUBE_LILY
  lilyBegin();
#else
  lcd.init(widthPx, 320);
  lcd.setRotation(2); // USB connector at the bottom
  lcd.setSPISpeed(40000000);
#endif
  lcd.fillScreen(0);
#ifndef CUBE_LILY
  pinMode(bl, OUTPUT);
  digitalWrite(bl, HIGH);
#endif
  if (!frame.getBuffer()) {
    lcd.println("Framebuffer allocation failed");
    while (true) delay(1000);
  }
  startRadio();
  int i = 0;
  srand(12345);
  auto rnd = []() { return rand() / float(RAND_MAX); };
  for (int x=-3; x<=3; ++x) for (int y=-3; y<=3; ++y) for (int z=-3; z<=3; ++z) {
    Voxel &v = voxels[i];
    v.home = {x*.3f, y*.3f, z*.3f};
    Vec s = {rnd()-.5f, rnd()-.5f, rnd()-.5f};
    float k = (3 + rnd()*4) / fmaxf(.001f, norm(s));
    v.scatter = {s.x*k, s.y*k, s.z*k};
    v.delayTime = (y+3)*(.35f/6) + (i*7919%97)*(.15f/97);
    v.radius = norm(v.home);
    v.band = abs(x)==3 || abs(y)==3 || abs(z)==3 ? (x+3)*1599/600 : -1;
    ++i;
  }
}

Point project(Vec v) {
  float f = widthPx * (compact ? 1.68f : 2.48f) / (9.5f-v.z);
  return {int(widthPx/2 + f*v.x), int(heightPx/2 - f*v.y)};
}

void render(float t) {
  unsigned long start = millis();
  float yaw = .6f + .18f*t, pitch = .45f + .06f*sinf(.2f*t);
  float c = cosf(yaw), s = sinf(yaw), a = cosf(pitch), b = sinf(pitch);
  auto rotate = [=](Vec p) {
    float z = c*p.z - s*p.x;
    return Vec{c*p.x+s*p.z, a*p.y-b*z, b*p.y+a*z};
  };
  float sum = 0;
  for (float v : bands) sum += v;
  level = mix(level, unit(sum*2.2f/16), .3f);
  // Quantized depth buckets keep the painter's pass linear on the C6.
  static int16_t head[512], next[343];
  memset(head, -1, sizeof(head));
  int count = 0;
  for (const Voxel &v : voxels) {
    float r = 1-unit(assembly*1.5f-v.delayTime);
    float progress = 1-r*r*r*r;
    float energy = v.band < 0 ? 0 : bands[v.band];
    float scale = 1 + .03f*level;
    if (v.band >= 0) scale += energy*(.25f+(v.home.y+.9f)*(.35f/1.8f))/v.radius;
    auto coord = [&](float src, float dest) { return mix(src, dest*scale, progress); };
    Vec p = rotate({coord(v.scatter.x,v.home.x), coord(v.scatter.y,v.home.y),
                    coord(v.scatter.z,v.home.z)});
    float light = v.band < 0 ? .42f*progress : .5f+.5f*progress+energy*.8f;
    int depth = constrain(int(p.z*96)+256, 0, 511);
    next[count] = head[depth];
    head[depth] = count;
    boxes[count++] = {p, .085f*(.15f+.85f*progress)*(1+.6f*energy), energy, light*(1-.6f*dim)};
  }
  frame.fillScreen(0);
  Vec corners[8];
  for (int i=0; i<8; ++i)
    corners[i] = rotate({i&1 ? 1.f:-1.f, i&2 ? 1.f:-1.f, i&4 ? 1.f:-1.f});
  auto vertices = [&](Vec p, float size, Point *out) {
    for (int i=0; i<8; ++i) {
      Vec v = corners[i];
      out[i] = project({p.x+size*v.x, p.y+size*v.y, p.z+size*v.z});
    }
  };
  Vec axes[] = {rotate({1,0,0}), rotate({0,1,0}), rotate({0,0,1})};
  // All voxels share a rotation. Rasterize each apparent size once per frame.
  static GFXcanvas16 masks(24, 24*9);
  masks.fillScreen(0);
  float shade[3];
  for (int k=0; k<3; ++k) {
    Vec n = axes[k];
    int i = n.z>0 ? 1<<k : 0, h = 1<<((k+1)%3), w = 1<<((k+2)%3);
    float facing = (i ? 1 : -1)*(3*n.x+5*n.y+4*n.z);
    shade[k] = .62f+.55f*unit(facing/7);
    for (int size=1; size<=9; ++size) {
      Point pts[8];
      for (int m=0; m<8; ++m)
        pts[m] = {int(corners[m].x*size*.5f+12.5f),
                  24*(size-1)+int(12.5f-corners[m].y*size*.5f)};
      Point p = pts[i], q = pts[i|h], r = pts[i|h|w], d = pts[i|w];
      masks.fillTriangle(p.x,p.y,q.x,q.y,r.x,r.y,k+1);
      masks.fillTriangle(p.x,p.y,d.x,d.y,r.x,r.y,k+1);
    }
  }
  for (int bucket : head) for (int j=bucket; j>=0; j=next[j]) {
    const Box &box = boxes[j];
    Point center = project(box.center);
    int size = constrain(int(.5f+box.size*widthPx*4.96f/(9.5f-box.center.z)), 1, 9);
    float u = unit(box.energy*2), v = unit(box.energy*2-.6f);
    uint16_t palette[4] = {};
    for (int k=0; k<3; ++k) {
      float light = box.light*shade[k];
      auto channel = [&](float base, float cyan, float lime) {
        return uint8_t(fminf(255, light*mix(mix(base,cyan,u),lime,v)));
      };
      palette[k+1] = __builtin_bswap16(lcd.color565(channel(58,90,183),channel(66,209,255),channel(86,255,90)));
    }
    int x0 = center.x-12, y0 = center.y-12;
    int left = max(0,x0+12-size), right = min(widthPx,x0+13+size);
    int bottom = min(heightPx,y0+13+size);
    for (int y=max(0,y0+12-size); y<bottom; ++y) {
      auto src = masks.getBuffer()+((size-1)*24+y-y0)*24;
      auto dst = frame.getBuffer()+y*widthPx;
      for (int x=left; x<right; ++x)
        if (src[x-x0]) dst[x] = palette[src[x-x0]];
    }
  }
  Point edge[8];
  vertices({0,0,0}, 1.125f, edge);
  int gray = (55+level*50)*unit(assembly*1.4f-.4f)*(1-.6f*dim);
  for (int i=0; i<8; ++i) for (int mask=1; mask<=4; mask*=2) if (!(i&mask)) {
    Point p=edge[i], q=edge[i|mask];
    frame.drawLine(p.x,p.y,q.x,q.y,__builtin_bswap16(lcd.color565(gray,gray,gray)));
  }
  drawMs = millis()-start;
#ifdef CUBE_LILY
  int rows=compact?252:heightPx;
  uint16_t *pixels=frame.getBuffer()+widthPx*((heightPx-rows)/2);
  for(int i=0;i<widthPx*rows;i++) pixels[i]=__builtin_bswap16(pixels[i]);
  lilyPixels(0,compact?24:84,widthPx,rows,pixels);
#else
  lcd.startWrite();
  int rows = compact ? 120 : heightPx;
  lcd.setAddrWindow(0, compact ? 18 : 60, widthPx, rows);
  SPI.writeBytes(reinterpret_cast<uint8_t*>(frame.getBuffer()+widthPx*((heightPx-rows)/2)), widthPx*rows*2);
  lcd.endWrite();
#endif
  sendMs = millis()-start-drawMs;
}

void loop() {
  uint32_t now = millis();
  update(now);
  updateNetwork();
  api.handleClient();
  pairingScreen();
  static float angle = 0;
  static uint32_t previous = 0;
  uint32_t state = controls.load();
  if (!paired) state=0x00646400;
  if ((state>>24)>=2 && millis()-lastControl.load()>900) state=0x01000000|(state&0x00ffff00);
  angle += (now-previous)*.00001f*((state>>16)&255);
  previous = now;
  if (!connected && (state>>24)) {
    uint32_t levels=spectrum.load();
    for (int i=0;i<16;i++) {
      int column=(i*6+7)/15;
      float target=(state>>24)==3 ? ((levels>>(24-column*4))&15)/18.75f :
                   (state>>24)==2 ? (state&255)/255.f : 0;
      bands[i]=mix(bands[i],target,target>bands[i] ? .8f : .38f);
    }
  }
  float savedDim = dim;
  dim = 1-(1-dim)*((state>>8)&255)/100.f;
  render(angle);
  dim = savedDim;
  ++frames;
  uint32_t elapsed = millis()-now;
  delay(elapsed < hopMs ? hopMs-elapsed : 1);
}

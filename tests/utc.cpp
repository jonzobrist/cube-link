#include <initializer_list>
#include "../cube/utc.h"
#include <cassert>
#include <cstring>
int main() {
  char stamp[17];
  assert(!formatUTC(0,stamp));
  for(uint32_t t: {1797552000u,1797638399u,1797638400u}) {
    uint8_t packet[]={uint8_t(t>>24),uint8_t(t>>16),uint8_t(t>>8),uint8_t(t)};
    assert(clockPacket(packet) && clockSeconds(packet)==t);
    assert(formatUTC(t,stamp));
    assert(strcmp(stamp,t==1797552000?"2026-12-18 00:00":
       t==1797638399?"2026-12-18 23:59":"2026-12-19 00:00")==0);
  }
}

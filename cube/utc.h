#pragma once
#include <stdint.h>
#include <time.h>

// CL5 reserves 0x60..0x9f for big-endian Unix seconds (2021–2055).
inline bool clockPacket(const uint8_t *msg) {
  return msg[0]>=0x60 && msg[0]<0xa0;
}
inline uint32_t clockSeconds(const uint8_t *msg) {
  return uint32_t(msg[0])<<24 | uint32_t(msg[1])<<16 | uint32_t(msg[2])<<8 | msg[3];
}
inline bool formatUTC(time_t seconds,char (&stamp)[17]) {
  struct tm utc{};
  return seconds>=0x60000000 && gmtime_r(&seconds,&utc) &&
    strftime(stamp,sizeof stamp,"%Y-%m-%d %H:%M",&utc)==16;
}

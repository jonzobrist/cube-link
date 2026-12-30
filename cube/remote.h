#pragma once
#include <stdint.h>

// CL6 remote packets are four bytes. No raw HID reports, key-down state,
// strings, or implicit Enter. Validate even when the sender is paired.
struct RemoteAction {
  uint8_t op, a, b, c;
  bool valid() const {
    switch(op) {
      case 0x40: // Relative X, Y, wheel (signed bytes)
        return a!=128 && b!=128 && int8_t(c)>=-8 && int8_t(c)<=8 &&
               (c ? !a && !b : a || b);
      case 0x41: return a>=1 && a<=2 && !b && !c; // left, right
      case 0x42: return a>=1 && a<=6 && !b && !c; // media
      case 0x43: return a>=1 && a<=12 && !b && !c; // navigation
      default: return false;
    }
  }
  bool current(uint32_t now,uint32_t queued) const {
    return valid() && now-queued<250;
  }
};

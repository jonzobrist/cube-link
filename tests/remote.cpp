#include "../cube/remote.h"
#include <cassert>
#include <initializer_list>

int main() {
  for(int op=0;op<256;op++) for(int arg=0;arg<256;arg++) {
    RemoteAction a{uint8_t(op),uint8_t(arg),0,0};
    bool expected=op==64 ? arg!=0 && arg!=128 :
      arg>0 && arg<=(op==65?2:op==66?6:op==67?12:0);
    assert(a.valid()==expected);
    if(op!=64) {
      a.b=1;
      assert(!a.valid());
      a.b=0; a.c=1;
      assert(!a.valid());
    }
  }
  RemoteAction move{64,255,127,0};
  assert(move.valid() && move.current(10,UINT32_MAX-10) && !move.current(260,10));
  move.c=1;
  assert(!move.valid());
  for(int i=-128;i<=127;i++) {
    RemoteAction wheel{64,0,0,uint8_t(i)};
    assert(wheel.valid()==(i!=0 && i>=-8 && i<=8));
  }
}

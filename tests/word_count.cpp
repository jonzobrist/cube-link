#include "../cube/word_count.h"
#include <cassert>
#include <string>

int main() {
  WordCounter counter;
  assert(counter.add("  Hello,  world!  ")==2);
  assert(counter.add("... !! -- ")==0);
  assert(counter.add("Don't split Wi-Fi 2026. ")==4);
  std::string full(480,'x');
  assert(counter.add(full.c_str())==1);
  assert(counter.add("yz next ")==1);
  assert(counter.add("full")==1);
  counter.inside=false; // Enter
  assert(counter.add("send!")==1);
}

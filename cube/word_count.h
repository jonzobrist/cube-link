#pragma once
// The phone may split a single word at a 480-byte frame boundary.
struct WordCounter {
  bool inside=false;
  unsigned add(const char *line) {
    unsigned count=0;
    for(;*line;line++) {
      if(*line==' ') inside=false;
      else if(!inside && ((*line>='0' && *line<='9') ||
               (*line>='A' && *line<='Z') || (*line>='a' && *line<='z'))) {
        ++count;
        inside=true;
      }
    }
    return count;
  }
};

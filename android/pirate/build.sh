#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ndk=${ANDROID_NDK_HOME:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}
out=app/src/main/jniLibs/arm64-v8a
mkdir -p "$out"
"$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android23-clang++" \
  -std=c++17 -O3 -fPIC -shared -static-libstdc++ -Wl,-z,max-page-size=16384 \
  -Wl,--no-undefined pirate/t5.cpp -o "$out/libpirate.so"

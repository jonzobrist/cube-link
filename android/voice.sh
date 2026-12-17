#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL https://codeload.github.com/spelabs-ai/tstt/tar.gz/e4b3532156410f89113f1e747192b065ac9b84c3 -o "$tmp/src.tar.gz"
curl -fsSL https://github.com/spelabs-ai/tstt/releases/latest/download/tiny.q8.tstt -o "$tmp/tiny"
echo "31bbc9855857039e3f9dff6448c826cd6e1a48278dc3821b44f36fee38fd8c49  $tmp/src.tar.gz" | sha256sum -c -
echo "780722eb868f312ee1725bcd627de8b97627b54db12c932839c42935a83ad3fb  $tmp/tiny" | sha256sum -c -
tar -xzf "$tmp/src.tar.gz" -C "$tmp" --strip-components=1
mkdir -p app/src/main/{assets,jniLibs/arm64-v8a}
cp "$tmp/tiny" app/src/main/assets/tiny.tstt
cp "$tmp/LICENSE" app/src/main/assets/tstt-license.txt
cp NOTICE.txt app/src/main/assets/model-notice.txt
ndk=${ANDROID_NDK_HOME:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}
"$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android23-clang" -shared -fPIC -O3 -Wl,-z,max-page-size=16384 -I"$tmp/src" voice.c "$tmp"/src/{frontend,model,wav,dispatch,threads,kernels}.c -lm -o app/src/main/jniLibs/arm64-v8a/libvoice.so

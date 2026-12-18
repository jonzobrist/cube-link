#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL https://codeload.github.com/spelabs-ai/tstt/tar.gz/e4b3532156410f89113f1e747192b065ac9b84c3 -o "$tmp/src.tar.gz"
curl -fsSL https://github.com/spelabs-ai/tstt/releases/download/v0.3.0/accurate.q8.tstt -o "$tmp/parakeet"
echo "31bbc9855857039e3f9dff6448c826cd6e1a48278dc3821b44f36fee38fd8c49  $tmp/src.tar.gz" | sha256sum -c -
echo "2a817b96d9c9e134d413fbab0d6815bc95dd320a9bafb75f8d03434f04bfbc70  $tmp/parakeet" | sha256sum -c -
tar -xzf "$tmp/src.tar.gz" -C "$tmp" --strip-components=1
mkdir -p app/src/main/{assets,jniLibs/arm64-v8a}
cp "$tmp/parakeet" app/src/main/assets/parakeet.tstt
cp "$tmp/LICENSE" app/src/main/assets/tstt-license.txt
cp NOTICE.txt app/src/main/assets/model-notice.txt
ndk=${ANDROID_NDK_HOME:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}
# Match tstt's CPU dispatch. Only the specialized kernels require newer ARM instructions.
cc="$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android23-clang"
flags=(-O3 -fPIC -I"$tmp/src")
"$cc" "${flags[@]}" -march=armv8-a -DTSTT_NO_DOTPROD -DTSTT_EMIT_ARM64_TABLES -DTSTT_KNAME=tstt_kernels_neon -c "$tmp/src/kernels.c" -o "$tmp/neon.o"
"$cc" "${flags[@]}" -march=armv8.2-a+dotprod -DTSTT_KNAME=tstt_kernels_dotprod -c "$tmp/src/kernels_arm64_sdot.c" -o "$tmp/dot.o"
"$cc" "${flags[@]}" -march=armv8.2-a+dotprod+fp16 -DTSTT_KNAME=tstt_kernels_fp16 -c "$tmp/src/kernels_arm64_fp16.c" -o "$tmp/fp16.o"
"$cc" "${flags[@]}" -shared -Wl,-z,max-page-size=16384 -Wl,--no-undefined -DTSTT_DISPATCH_ARM64 -DTSTT_COHERE voice.c "$tmp"/src/{frontend,model,wav,dispatch,threads}.c "$tmp"/{neon,dot,fp16}.o -lm -o app/src/main/jniLibs/arm64-v8a/libvoice.so
# Optional local text style transfer. The model is downloaded separately.
bash pirate/build.sh

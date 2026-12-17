#!/bin/bash
set -eu
cd "$(dirname "$0")"
app="build/Cube Link STT.app"
mkdir -p "$app/Contents/MacOS"
cat >"$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Cube Link STT</string>
<key>CFBundleIdentifier</key><string>com.jonzobrist.cubelink.receiver</string>
<key>CFBundleExecutable</key><string>Receiver</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>3.0.1</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
bin="$app/Contents/MacOS/Receiver"
clang -O2 -fobjc-arc -arch x86_64 -arch arm64 -mmacosx-version-min=12.0 Receiver.m -framework Cocoa -framework IOKit -framework ApplicationServices -o "$bin"
lipo -verify_arch x86_64 arm64 "$bin"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
"$bin" --test
ditto -c -k --keepParent "$app" build/Cube-Link-STT-macOS.zip

# Cube Link

Control a 343-voxel animation on the ESP32-C6-LCD-1.47 from Android or iPhone. Choose Bluetooth LE or the board's own Wi-Fi hotspot. No account or router is required.

## Pair a phone

1. Power up the board running the firmware below. The top of its screen shows a Cube name, Wi-Fi password and separate control code. Both credentials change on reboot.
2. For **Bluetooth LE**, enable Bluetooth, enter the display code in Cube Link, tap Connect and select the matching Cube name. Allow Nearby Devices access if prompted.
3. For **Wi-Fi**, join the displayed network in phone settings with its Wi-Fi password. Stay connected despite the no-internet warning. Select Wi-Fi in Cube Link, enter the control code and tap Connect. Allow local network access.
4. Set rotation from stationary to double speed and adjust voxel intensity. Switch between the recorded demo, quiet rotation and live phone volume. Restore demo resets both sliders.

Microphone mode sends one peak level per update. Audio stays on the phone. Live levels expire after 1.5 seconds. The original USB audio stream takes priority. Speech recognition still runs separately on a computer using [tstt](https://github.com/spelabs-ai/tstt). The phone app controls the display and does not transcribe.

The code prevents accidental control by nearby devices. BLE writes use no bonding and HTTP runs over the board's password-protected Wi-Fi. Use in trusted surroundings. Settings are volatile and connecting applies the phone's current controls.

## Mobile builds

[GitHub Actions](https://github.com/jonzobrist/cube-link/actions/workflows/mobile.yml) builds a debug APK and an iOS Simulator archive. Download artifacts from a successful run while signed in. Unzip the Android artifact and install the APK on a test device. Physical iPhones require Xcode signing. Use physical phones for radio testing.

With Node 22 and the Android SDK plus JDK 21, or macOS with Xcode and CocoaPods, run the following from the repo root.

```sh
npm ci
npm test
npm run build
npx cap sync
npx cap open android
# On macOS for iPhone
npx cap open ios
```

Select your signing team for App in Xcode and run on the connected iPhone. Repeat the build and sync after web changes.

## Firmware

Tested target is the 8 MB C6FH8 with a 172 × 320 ST7789, MOSI 6, SCLK 7, CS 14, DC 15, reset 21 and backlight 22. Back up existing firmware before flashing. The huge_app partition layout replaces the previous partition table.

```sh
index=https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli core update-index --additional-urls "$index"
arduino-cli core install esp32:esp32@4.0.0 --additional-urls "$index"
arduino-cli lib install 'Adafruit ST7735 and ST7789 Library' NimBLE-Arduino
board=esp32:esp32:esp32c6:CDCOnBoot=cdc,FlashSize=8M,PartitionScheme=huge_app
arduino-cli compile --fqbn "$board" --output-dir build cube
arduino-cli upload --fqbn "$board" --input-dir build -p /dev/ttyACM0 cube
```

The app sends 16 ASCII characters to the read/write characteristic in [radio.h](cube/radio.h) or POSTs plain text to http://192.168.4.1/control. The first eight are the uppercase display code. Four hexadecimal bytes follow for mode (0–2), speed (0–200), intensity (0–100) and volume (0–255). Read back OK or ERR.

Animation and recorded envelope adapted from SPE Labs' [tstt](https://github.com/spelabs-ai/tstt) under the [MIT license](LICENSE).

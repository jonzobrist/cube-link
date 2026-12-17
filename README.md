# Cube Link

Control a 343-voxel animation on the ESP32-C6-LCD-1.47 from Android or iPhone. Choose Bluetooth LE or the board's own Wi-Fi hotspot. No account or router is required.

## Pair a phone

1. Flash the matching v3 firmware. An unpaired board shows an animated cube above a QR code. Keep the code private. Anyone who can see it during setup could pair first.
2. Open **Cube Voice** on Android or **Cube Link** on iPhone. Choose Bluetooth LE, tap **Scan cube with camera**, and allow camera and nearby device access. Center the entire white square. The app looks for the matching board and authenticates automatically. Images are processed locally.
3. When the display says LINKED, the QR disappears. Tap Connect on subsequent visits. For Wi-Fi, join the displayed Cube network using the Wi-Fi password shown on the LCD, stay connected without internet, select Wi-Fi and connect. The Wi-Fi password changes on each reboot.
4. Hold BOOT on the running board for five seconds and release to forget the phone and generate a fresh code. Do this if you lose the phone or reinstall the app. A phone saves one cube at a time. Pairing another replaces the saved entry. Version 1 control codes are incompatible.
5. Set rotation from stationary to double speed and adjust voxel intensity. Switch between the recorded demo, quiet rotation and live phone volume. Reset to quiet resets both sliders.

## Android dictation

Use Cube Voice on an arm64 Android phone. This build installs separately from Cube Link Pair. Hold BOOT for five seconds on a previously linked board and scan again. Connect via Bluetooth once so the keyboard can find the display. Keyboard dictation also works without a cube. The controller releases Bluetooth when backgrounded.

Tap Enable keyboard, grant microphone access and enable Cube Voice in Android's keyboard settings. Choose Cube Voice with the keyboard picker in a text field. Tap Dictate, speak English, then tap Stop and type. Partial text appears as composing text and the final result replaces it. Recording stops after 20 seconds or on leaving the editor. Switch back with Keyboard. Password fields disable dictation.

The phone runs the [SPE Labs tstt](https://github.com/spelabs-ai/tstt) engine locally with [NVIDIA Conformer CTC Small](https://huggingface.co/nvidia/stt_en_conformer_ctc_small), converted to int8 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Audio is held in memory. Only seven quantized frequency levels go to the display. The keyboard uses Bluetooth. The foreground controller supports Bluetooth and Wi-Fi on Android and iOS. Sample audio levels replay a prerecorded envelope. Quiet rotation is the default. USB has priority.

## Pairing model

A stationary QR carries the board name suffix and a 128-bit setup secret. The animation stays outside its quiet zone. The first authenticated exchange derives an owner key that survives reboots. The app saves it in platform secure storage and the board in NVS. A fresh challenge and distinct HMAC-SHA256 tags authenticate commands and acknowledgments. The protocol rejects replay of accepted commands. It does not encrypt animation settings, protect against relays, or defend against physical flash extraction. Keep setup out of view of other cameras. This custom protocol has not been independently audited.

## Mobile builds

[GitHub Actions](https://github.com/jonzobrist/cube-link/actions/workflows/mobile.yml) builds a debug APK and an iOS Simulator archive. Download artifacts from a successful run while signed in. Unzip the Android artifact and install the APK on a test device. Physical iPhones require Xcode signing. Use physical phones for radio testing.

With Node 22 and the Android SDK plus JDK 21, or macOS with Xcode and CocoaPods, run the following from the repo root.

```sh
npm ci
npm test
npm run build
npx cap sync
# For Android on Linux with Android NDK installed
bash android/voice.sh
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

The 20-byte command contains four bytes of phone randomness during pairing or mode, speed, intensity and volume during control. Live frames use a leading hex A and seven 4-bit column levels. Each body is followed by a 16-byte tag. Bluetooth uses the challenge and command characteristics in [radio.h](cube/radio.h). Wi-Fi uses GET /challenge and POST /control with hexadecimal encoding at 192.168.4.1.

Animation and recorded envelope adapted from SPE Labs' [tstt](https://github.com/spelabs-ai/tstt) under the [MIT license](LICENSE).

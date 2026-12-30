# Cube Link STT setup and reference

[Project overview](../README.md) · [Pairing](#pair-a-phone) · [Computer setup](#computer-keyboard) · [Android keyboard](#android-keyboard) · [Mobile builds](#mobile-builds) · [Firmware](#firmware)

Dictate from an Android phone through a Waveshare ESP32-S3-LCD-1.47 (native USB keyboard) or ESP32-C6-LCD-1.47 (serial receiver) into Windows, macOS or Linux (Wayland). Android and iPhone can also control the 343-voxel animation. Choose Bluetooth LE, shared Wi-Fi or the board's own hotspot. No account or router is required.

## Appearance

Android and iPhone use the cube’s pixel wordmark, cyan controls and magenta accents. Choose **Appearance** at the bottom of the controller to switch between Cyberpunk and Classic. The Android keyboard follows that choice the next time it opens. Orbitron and Space Grotesk are bundled locally with their SIL Open Font Licenses. No network connection is required for the theme.

## Remote 4.0 beta

Use the [4.0 beta](https://github.com/jonzobrist/cube-link/releases/tag/v4.0.0-beta.1) controller with matching ESP32-S3 firmware. The same USB data cable carries keyboard, relative mouse and media reports. The computer runs no Cube Link software on this path. No microSD card, cloud account or microphone access is needed for Remote.

1. Plug the S3 into a computer you control. On the phone, connect over Bluetooth LE, shared Wi-Fi or the cube hotspot. If a draft is open, finish or clear it first.
2. Select **Remote** beside **Voice**. Slide one finger to move, tap for a left click or use the two click buttons. Slide two fingers vertically to scroll. **Fine**, **Normal** and **Fast** set the pointer speed on this phone.
3. For small targets, expand **Precision pointer & keyboard**. The top arrows move the pointer one relative unit. The lower arrows send keyboard navigation keys. The host controls acceleration and how it interprets these keys.
4. Use the media buttons for transport, mute and volume. Switch back to **Voice** for dictation and **Full send!**. Keep the intended field focused while USB typing finishes.

The touchpad has no view of the desktop. Acknowledgments confirm that the cube accepted an action. They cannot confirm where it landed. The controller discards pending remote input on focus loss and returns to Voice on disconnect. Held buttons, drag and automatic skills are outside this beta. On C6 or older firmware the controls stay disabled. C6 dictation still uses the desktop receiver.

### Hardware checks

| Combination | Checked | Pending |
| --- | --- | --- |
| LilyGO T-Display-S3 AMOLED 1.91 + Linux | Native USB mouse, consumer controls and keyboard enumerated together | End-to-end movement, clicking, media and text in host apps |
| Waveshare ESP32-S3-LCD-1.47 | Firmware compiled | Physical testing |
| ESP32-C6-LCD-1.47 | Firmware compiled, controller rejects legacy remote input in tests | Receiver regression on hardware |
| Windows, macOS, iPhone | Shared UI built | Physical device testing |

For a keyboard-only S3 build add `--build-property compiler.cpp.extra_flags=-DCUBE_KEYBOARD_ONLY`. For LilyGO use one combined argument `--build-property 'compiler.cpp.extra_flags=-DCUBE_LILY -DCUBE_KEYBOARD_ONLY'`. This keeps the keyboard-only USB interface and hides active remote input.

**Upgrading or rolling back** — Back up flash first. The beta release includes full images for initial setup at offset 0. Full images erase settings. On an existing Cube Link S3 with the same 16 MB huge_app partition layout, use the matching **app-only** image at **0x10000** to retain pairing. Never put a full image at this offset. To return to 3.10, restore the pre-update backup or use the correct [3.10 full image](https://github.com/jonzobrist/cube-link/releases/tag/v3.10.0) and pair again. The beta phone app supports 3.10 boards.

## Pair a phone

1. Install the [firmware](#firmware) for your exact board. Skip this step if the board is already running the current version. An unpaired board shows an animated cube above a QR code. Keep the code private. Anyone who can see it during setup could pair first.
2. Open **Cube Link STT**. Choose Bluetooth LE, tap **Scan cube with camera**, and allow camera and nearby device access. Center the entire white square. The app looks for the matching board and authenticates automatically. Images are processed locally.
3. When the display says LINKED, the QR disappears. Tap Connect on subsequent visits. To use the cube’s own hotspot, connect over Bluetooth and open **Set up cube Wi-Fi**. Tap **Show cube hotspot password for 15 seconds** in private. Join the indicated Cube network in phone settings, stay connected without internet, then choose **Cube hotspot** and connect. The password changes on reboot.
4. Hold BOOT on the running board for five seconds and release to forget the phone and saved network and generate a fresh code. Do this if you lose the phone or reinstall the app. A phone saves one cube at a time. Pairing another replaces the saved entry. Version 1 control codes are incompatible.
5. Set rotation from stationary to double speed and adjust voxel intensity. Hold the microphone button for audio-reactive movement. Reset animation resets both sliders.

## Display

Firmware 3.8 keeps USB at the bottom. The top panel shows **PAIRED** when an owner is saved and **LINKED** when recent authenticated controls have arrived. Wi-Fi shows the connected network or **NOT CONNECTED**. Bluetooth works independently. The bottom line shows UTC to the minute, for example `2026-12-18 21:05 UTC`. After power-up, dashes appear until the paired app connects or the cube reaches an internet time server over Wi-Fi. Bluetooth time sync works offline. The cube keeps time while powered.

**WORDS SENT** counts space-separated words containing letters or digits since power-on. The board counts accepted USB serial lines on C6 or queued keyboard output on S3. It cannot verify the receiving application or track later edits. **USB READY** means the C6 receiver is responding or the S3 keyboard has enumerated.

## Returning to the app

If the app was connected when you switched away, returning makes one attempt to authenticate the same cube using the selected connection mode. The microphone stays off. Pending text, drafts and Full send requests are discarded when you leave. Tap **Disconnect** before switching away to stay disconnected. A fresh app launch or failed reconnect requires **Connect**.

## Moving between networks

Pair over Bluetooth LE. The saved phone can reconnect over Bluetooth without Wi-Fi or internet. In **Set up cube Wi-Fi**, enter a 2.4 GHz personal network name and password and tap **Save and join**. The phone encrypts and authenticates each fragment using the pairing key. One network is stored in the board’s ordinary flash preferences. Anyone with physical flash access could recover it. **Forget saved network** removes the setting.

When **Wi-Fi connected** appears, disconnect and choose **Shared Wi-Fi** on the same LAN. The app uses the cube’s .local hostname. Networks with client isolation or blocked multicast may prevent discovery. A failed shared-network connection tries Bluetooth. If you move during dictation, reconnect before speaking again. The cube retries its saved network every 30 seconds. The hotspot and Bluetooth remain available for recovery. Enterprise logins and captive portals are unsupported.

## Computer keyboard

**Speech recognition runs on the Android phone by default.** The phone uses its microphone and the selected English model. Optional ZONOS3-Small sends each finished phrase to Zyphra Inference Cloud or a self-hosted server. The phone still sends animation levels and finished text to the paired cube. The computer receives text over USB. Neither the computer nor the ESP32 runs the model.

### ESP32-S3 native USB keyboard

Use the Waveshare ESP32-S3-LCD-1.47 or LilyGO T-Display-S3 AMOLED with its native USB data port. Select **Computer keyboard · USB** in the Android controller. The S3 enumerates as a standard HID keyboard. Skip all receiver instructions below. The current app sends printable US English text and a separate Enter action. Use a US keyboard layout with Caps Lock off. Focus a blank document before speaking. The board queues whole phrases and reports acceptance before the last key is typed. Keep focus until typing finishes. See the hardware checks above for the current test scope.

### ESP32-C6 receiver on Windows and Mac

Download the matching receiver from [Releases](https://github.com/jonzobrist/cube-link/releases/latest). These are test builds. The Windows executable has no publisher signature and the Mac app is ad hoc signed without Apple notarization. Operating system security settings may block them. Only run software you trust.

1. Connect the paired display to the computer with a USB **data** cable. Close other programs using its serial port.
2. **Windows 10/11** — open the Windows EXE. It uses .NET Framework 4.x. Use a regular, non-elevated app such as Notepad for the first test.
3. **Mac** — unzip the download and move Cube Link STT into Applications. Open it and allow Accessibility access when prompted. Start typing again after granting access. The build targets macOS 12 or newer on Intel and Apple silicon.
4. Select the display port and click **Start typing**. If several displays are connected, unplug the others and refresh. Keep the receiver running.
5. Click in a blank document. On the paired Android phone select **Computer keyboard · USB** and press and hold **Hold to talk**. Speak English and release to finish. Keep the phone app in the foreground.
6. Turn off the phone microphone, wait for the final phrase, then click **Stop typing** before changing tasks. No transcript is saved by the receivers. Avoid password fields and terminals. Input goes to the active window and the receiver cannot identify the intended text field.

Rebuild locally with `desktop/windows/build.ps1` on Windows or `bash desktop/macos/build.sh` on a Mac with Xcode command line tools. Both build scripts run the receiver parser tests.

### ESP32-C6 receiver on Linux (Wayland)

The ESP32-C6 exposes USB serial. A receiver on the computer converts text into keyboard input. This is not a generic USB HID device. On a Linux Wayland session supporting virtual keyboards, install Python 3 and wtype, plug in the board and run the following with the specific serial path for your board.

```sh
ls /dev/serial/by-id/
bash desktop/install.sh /dev/serial/by-id/YOUR_BOARD
```

The installer enables a user service that opens only that device. Stop it before flashing, using the older browser USB mirror or lending the board to someone else. Use `systemctl --user stop cube-link-stt` to stop it and `systemctl --user start cube-link-stt` to resume. To disable automatic startup use `systemctl --user disable --now cube-link-stt`.

Select **Computer keyboard · USB** in the foreground Android app and focus a blank document on the computer. Hold **Hold to talk** while speaking and release to finish. By default, a pause of about 0.48 seconds ends a phrase. Long phrases split at 7 seconds. The phone sends the final English text through the board. The receiver types printable ASCII into the currently focused window, including a trailing space. Only a tap on **Full send!** requests Enter. Keep the intended field focused until the last phrase arrives. Avoid terminals and password fields. The computer cannot detect which field you intended.

## Microphone control

In the Android foreground controller, **Bluetooth headset only** requests a call-capable headset on Android 12 or later. Wait for the Bluetooth mic indicator before speaking. If the headset route is unavailable, capture stops. The headset connects to the phone separately from the cube’s BLE control link. Speaker output is managed by Android. The Android system keyboard still follows the default recording route.


Hold to talk is the default. Release to finish the phrase without pressing Enter. On the controller, Space or Enter held on the focused talk button also works. Choose **Tap to start and stop** for hands-free sessions or switch access. The Android keyboard has its own mode switch. These preferences are saved independently.

## Speech and correction settings

In Computer keyboard mode, open **Speech and correction settings** before starting the mic. Select a pause of 0.48, 0.96 or 1.6 seconds. Choose **Review before typing** to collect a draft locally. Turn off the microphone to edit it, then tap **Type draft without Enter**. **Full send!** is disabled while reviewing an unfinished draft. Clear removes the draft. Disconnecting or backgrounding the controller also clears the draft. The app remembers your pause and review preferences on the phone.

## Full send and clear

In Computer keyboard mode, **🏴‍☠️ Full send!** ends capture, waits for the last transcription and queued text, then requests one Return keystroke. It can submit a form or a chat. Confirm the intended window is focused before tapping. Speaking “enter” is ordinary dictation. **Clear unsent text** stops capture and discards pending text and the phone preview. It cannot retract a phrase or Enter already in transit. For C6, use the receivers included in the [current release](https://github.com/jonzobrist/cube-link/releases/latest) for **Full send!**.

## Android keyboard

Use Cube Link STT on an arm64 Android phone. Choose Android keyboard under Output. Connect via Bluetooth once so the keyboard can find the display. Keyboard dictation also works without a cube. The controller releases Bluetooth when backgrounded.

Tap Enable keyboard, grant microphone access and enable Cube Link STT in Android's keyboard settings. Choose Cube Link STT with the keyboard picker in a text field. Hold the talk button, speak English, then release to type. Partial text appears as composing text and the final result replaces it. Recording stops after 20 seconds or on leaving the editor. Switch back with Keyboard. Password fields disable dictation.

## Speech model

Open **Speech model** on Android. The selection applies to USB computer dictation and the Android keyboard. Parakeet (116.5 MB) comes with the app. With internet access, choose Cohere Nano (446 MB) or Tiny (14 MB) and tap **Download and use**. Each file is checked against a pinned SHA-256 digest before activation. If connected to the cube’s Wi-Fi hotspot, switch to an internet connection for downloads. Offline speech stays on the phone.

**ZONOS3-Small** is optional and remote. Choose it, then configure Zyphra Inference Cloud (`https://api.zyphracloud.com/api/v1`) with an API key, or a custom OpenAI-compatible base URL for `zonos3-serve`, SGLang, or vLLM-Omni. The default model ID is `zyphra/ZONOS3-Small`. A blank API key keeps the saved key only for the same server. Changing servers clears a blank key so it is not sent to a different host. Self-hosted servers may omit the key when they do not require one. Audio leaves the phone only while this model is selected. Auto does not choose it.

**Run Auto** tests installed models in order of size, largest first. It skips Cohere under memory pressure, with less than 1.2 GB available, or at moderate thermal stress. It looks for a warm average of 650 ms or less over three decodes of seven seconds of sample speech. It falls back to Tiny when installed or Parakeet otherwise. The choice persists until changed. Run it again after installing another model. This measures speed, not recognition accuracy. No microphone or cube is needed for this test.

Parakeet is the default. On first use the app extracts it into private storage for memory mapping. The phone runs the [SPE Labs tstt](https://github.com/spelabs-ai/tstt) engine locally with [NVIDIA Parakeet TDT-CTC 110M](https://huggingface.co/nvidia/parakeet-tdt_ctc-110m), converted to int8 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Audio is held in memory. The display receives seven quantized frequency levels. Computer mode also sends transcripts. The keyboard uses Bluetooth. The foreground controller supports Bluetooth and Wi-Fi on Android and iOS. The unpaired display plays a prerecorded envelope. A paired display defaults to quiet rotation.

## Testing Pirate Mode

See [Flavortown](../README.md#-flavortown) for controls. The [native text decoder](../android/pirate/t5.cpp) uses the model’s translation prefix, a printable ASCII unigram tokenizer, cached attention and greedy decoding. It caps both input and output at 128 tokens per sentence. The controller uses simpler substitutions if the decoder returns no result. The original transcript remains available until the draft is typed, cleared or discarded.

To reproduce the optional pack, use an empty directory outside the checkout with Python 3 and NumPy. Run the converter with its absolute path. It downloads two pinned files, checks their hashes and writes `pirate-v1.q8`. Compare that file with the digest in [Pirate.java](../android/app/src/main/java/com/jonzobrist/cubelink/Pirate.java). The Android build compiles the decoder through `android/voice.sh`. The pack stays out of the APK.

`npm test` exercises the preview, cancellation and text checks. The Android instrumented `PirateTest` runs sample phrases when the pack is installed. Passing the instrumentation argument `-e installPirate true` opts into downloading the pack before the test.

## Testing offline speech

After an Android build, run `bash android/test-voice.sh` with the same SDK/NDK environment, ffmpeg, a test device and a matching signing key. This restarts the app and runs a synthetic seven-second sample through the native decoder six times. The first pass includes initialization. Subsequent passes measure decoding only, excluding capture, silence detection, transmission and typing. This test checks the speech pipeline, not general accuracy.

## Pairing model

A stationary QR carries the board name suffix and a 128-bit setup secret. The animation stays outside its quiet zone. The first authenticated exchange derives an owner key that survives reboots. The app saves it in platform secure storage and the board in NVS. A fresh challenge and distinct HMAC-SHA256 tags authenticate commands and acknowledgments. The protocol rejects replay of accepted commands. Computer mode masks printable text fragments with a challenge-derived HMAC pad. The USB cable carries plaintext. It does not encrypt animation settings, protect against relays, or defend against physical flash extraction. Keep setup out of view of other cameras. This custom protocol has not been independently audited.

## Mobile builds

**TestFlight is on hold.** See the [distribution plan and open contributor tasks](testflight.md). The Xcode instructions below are for local development.

[GitHub Actions](https://github.com/jonzobrist/cube-link/actions/workflows/mobile.yml) builds a debug APK and an iOS Simulator archive. Download artifacts from a successful run while signed in. Unzip the Android artifact and install the APK on a test device. Physical iPhones require Xcode signing. Use physical phones for radio testing.

With Node 22 and the Android SDK plus JDK 21, or macOS with Xcode and CocoaPods, run the following from the repo root.

```sh
npm ci
npm test
npm run build
```

Android builds use a Linux host with the Android NDK and `ANDROID_HOME` configured. The voice build downloads the pinned engine and Parakeet, verifies both files and builds the arm64 library.

```sh
npx cap sync android
bash android/voice.sh
(cd android && bash gradlew assembleDebug)
```

For iPhone, use macOS with Xcode and CocoaPods.

```sh
npx cap sync ios
npx cap open ios
```

Select your signing team for App in Xcode and run on the connected iPhone. Repeat the build and sync after web changes.

## Firmware

> [!WARNING]
> Check the chip marking before flashing. A merged image replaces the complete flash contents, including pairing and saved Wi-Fi. Back up the board first. Stop the receiver and close serial monitors.

### First installation from a release

Download the matching **C6** or **S3** merged image from [Releases](https://github.com/jonzobrist/cube-link/releases/latest). Use a data cable. The following example uses esptool 5 and the 8 MB C6. Replace the port with the actual serial device. Verify the chip type in the first command’s output before continuing.

```sh
esptool --port /dev/ttyACM0 read-mac
esptool --chip esp32c6 --port /dev/ttyACM0 read-flash 0 0x800000 backup-c6.bin
esptool --chip esp32c6 --port /dev/ttyACM0 write-flash 0x0 Cube-Link-STT-3.10.0-C6-LCD-1.47.bin
```

For the 16 MB S3, use `esp32s3`, a backup length of `0x1000000`, a separate backup filename and the **S3** image. Keep backups private. Reconnect the board after flashing and [pair your phone](#pair-a-phone).

### Build from source

For the Waveshare ESP32-S3-LCD-1.47, use the same Arduino libraries below with this board configuration. Hold BOOT while resetting to enter download mode for subsequent flashes. A merged release image is for first installation at offset 0 only. It overwrites the flash including existing pairing. Never cross-flash S3 and C6 images.

```sh
board=esp32:esp32:esp32s3:USBMode=default,CDCOnBoot=default,FlashSize=16M,PartitionScheme=huge_app
arduino-cli compile --fqbn "$board" --output-dir build/s3 cube
arduino-cli upload --fqbn "$board" --input-dir build/s3 -p /dev/ttyACM0 cube
```

The C6 target is the 8 MB C6FH8 with a 172 × 320 ST7789, MOSI 6, SCLK 7, CS 14, DC 15, reset 21 and backlight 22. Back up existing firmware before flashing. The huge_app partition layout replaces the previous partition table.

```sh
index=https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli core update-index --additional-urls "$index"
arduino-cli core install esp32:esp32@4.0.0 --additional-urls "$index"
arduino-cli lib install 'Adafruit ST7735 and ST7789 Library' NimBLE-Arduino
board=esp32:esp32:esp32c6:CDCOnBoot=cdc,FlashSize=8M,PartitionScheme=huge_app
arduino-cli compile --fqbn "$board" --output-dir build cube
arduino-cli upload --fqbn "$board" --input-dir build -p /dev/ttyACM0 cube
```

A 20-byte control command contains four bytes of phone randomness during pairing or mode, speed, intensity and volume during control. Live frames use a leading hex A and seven 4-bit column levels. Version 3.1 text frames carry up to 160 ASCII characters plus a flag byte, bounded by the negotiated transport size. Each body is followed by a 16-byte tag. Bluetooth uses the challenge and command characteristics in [radio.h](../cube/radio.h). Wi-Fi uses GET /challenge and POST /control with hexadecimal encoding. The hotspot address is 192.168.4.1. Shared Wi-Fi uses the cube’s local hostname.

Animation adapted from SPE Labs' [tstt](https://github.com/spelabs-ai/tstt) under the [MIT license](../LICENSE).

## Research

[Personalized voice commands on ESP32-C6](voice-commands.md) describes the proposed transfer-learning experiment and hardware tests.

### LilyGO T-Display-S3 AMOLED

For the original 1.91-inch QSPI RM67162 (240 × 536, 16 MB flash, 8 MB OPI PSRAM), use this dedicated target. The Waveshare binaries have different wiring. Back up all 16 MB first. Use the [LilyGO pinout](https://github.com/Xinyuan-LilyGO/LilyGo-AMOLED-Series) and a USB data cable.

```sh
arduino-cli lib install 'Adafruit ST7735 and ST7789 Library' NimBLE-Arduino 'GFX Library for Arduino@1.7.0'
board=esp32:esp32:esp32s3:USBMode=default,CDCOnBoot=default,FlashSize=16M,PSRAM=opi,PartitionScheme=huge_app
arduino-cli compile --fqbn "$board" --build-property compiler.cpp.extra_flags=-DCUBE_LILY --output-dir build/lily cube
arduino-cli upload --fqbn "$board" --input-dir build/lily -p /dev/ttyACM1 cube
```

Substitute the actual port. To reflash after HID starts, hold BOOT, tap Reset, then release BOOT. For normal pairing open Cube Link STT, choose Bluetooth LE and **Pair another cube**, and scan the new QR code privately. Select **Computer keyboard · USB** and test in an empty editor with a US keyboard layout. No desktop receiver is required. Hold BOOT for five seconds during normal operation to erase pairing and saved Wi-Fi.

### Remote developer checks

Run `npm test` for gesture handling, queue limits, older firmware, lost acknowledgments and simulated Bluetooth and Wi-Fi sessions. Compile and run `g++ -std=c++17 tests/remote.cpp -o /tmp/cube-remote-test && /tmp/cube-remote-test` for firmware validation.

For the optional phone test, connect an unlocked Android development device with the debug app and matching test APK installed. Pair an S3 first and grant Bluetooth permissions. The test restarts the app, connects to the saved board, checks the Remote layout and disconnects. It does not send mouse, keyboard or media actions. Replace Cube-XXXX with the saved board name.

```sh
adb shell am instrument -w -e class com.jonzobrist.cubelink.RemoteTest -e cubeName Cube-XXXX com.jonzobrist.cubelink.test/androidx.test.runner.AndroidJUnitRunner
```

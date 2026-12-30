<p align="center">
  <img src="media/readme/banner.svg" width="100%" alt="Cube Link STT — Phone-to-computer voice-to-action platform">
</p>

<p align="center">
  <strong><a href="https://github.com/jonzobrist/cube-link/releases/download/v3.10.0/Cube-Link-STT-3.10.0.apk">Download Android APK</a></strong> &nbsp; · &nbsp;
  <a href="https://github.com/jonzobrist/cube-link/releases/latest">Firmware &amp; receivers</a> &nbsp; · &nbsp;
  <a href="docs/guide.md">Setup guide</a> &nbsp; · &nbsp;
  <a href="PLAN.md">Roadmap</a> &nbsp; · &nbsp;
  <a href="#troubleshooting">Troubleshooting</a>
</p>

**Hold to talk. Release to type. Tap 🏴‍☠️ Full send! for Enter.**

Cube Link is an offline **phone-to-computer voice-to-action platform**. Dictate into the active text field, rewrite a draft on your phone, or press Full send! to send Enter through the ESP32. Speak into the phone or a Bluetooth headset and watch 343 little cubes move with your voice. Your words appear wherever the cursor is.

Speech recognition runs **on the phone** by default. The included English model works offline from the first launch. You can use Bluetooth with Wi-Fi and mobile data turned off. Optional ZONOS3-Small sends each phrase to Zyphra Inference Cloud or a self-hosted server.

> **Where it started** · Try the [original interactive cube](https://tstt.spelabs.ai/) and watch the cube move as you speak. Thank you to [Kunal Sharma](https://github.com/iamkunal9) and [SPE Labs](https://github.com/spelabs-ai/tstt) for the animated cube and the offline speech engine, to **NVIDIA** for Parakeet and Tiny, and to **Cohere** for Transcribe 2.0 Nano. [Meet the creators and explore their work →](CREDITS.md)

## 4.0 beta · Cyberpunk remote

[Get the beta app and matching S3 firmware](https://github.com/jonzobrist/cube-link/releases/tag/v4.0.0-beta.1) · [Setup and hardware checks](docs/guide.md#remote-40-beta)

Switch from **Voice** to **Remote** to move the pointer, tap to click, scroll with two fingers or control music. Use the precision buttons for small targets and the navigation keys to move through a document. The LilyGO S3 presents a keyboard, mouse and media controller over one USB cable. C6 users can keep using Voice with the existing receiver. The main download above remains the stable 3.10 release.

## The cube in action

<p align="center">
  <a href="media/readme/cubelink-main-app-screen-android.png"><img src="media/readme/cubelink-main-app-screen-android.png" width="29%" alt="Android pairing screen with Bluetooth LE selected and a saved cube"></a>
  &nbsp;
  <a href="media/readme/cube-linked.png"><img src="media/readme/cube-linked.png" width="36%" alt="Physical ESP32 display with a glowing voxel cube, 58 words sent and USB ready"></a>
  &nbsp;
  <a href="media/readme/cubelink-main-app-screen-android-paired.png"><img src="media/readme/cubelink-main-app-screen-android-paired.png" width="29%" alt="Connected Android controller using Cohere Nano with Hold to talk and Full send controls"></a>
</p>

<p align="center"><sub>Pair over Bluetooth &nbsp; / &nbsp; Watch the cube react &nbsp; / &nbsp; Dictate into a computer</sub></p>

The display can say **LINKED** and **WI-FI NOT CONNECTED** at the same time. That’s a working Bluetooth connection. **USB READY** means the computer link is available. **WORDS SENT** counts words handed to USB since power-on, including words you may have edited away later.

## Pick your setup

| What you want | What you need | Status |
| --- | --- | --- |
| Dictate on a computer | Arm64 Android phone + Waveshare **ESP32-C6-LCD-1.47** + [desktop receiver](#desktop-receivers) | Tested on hardware |
| Type over native USB without a receiver | Arm64 Android phone + Waveshare **ESP32-S3-LCD-1.47** | Firmware compiles. Physical testing pending |
| Type over native USB without a receiver | Arm64 Android phone + [LilyGO T-Display-S3 AMOLED](docs/guide.md#lilygo-t-display-s3-amoled) | USB HID keyboard detected on Linux. [Dedicated firmware](https://github.com/jonzobrist/cube-link/releases/tag/v3.10.0) |
| Dictate directly in Android apps | [Cube Link Android keyboard](docs/guide.md#android-keyboard) | Works without a cube |
| Animate the display and set up Wi-Fi | Android or iPhone + paired cube | iPhone controller builds for Simulator. Physical iPhone testing pending |

**Stable iPhone support covers display control and setup.** The shared Remote beta UI awaits iPhone testing. Offline transcription requires Android. A physical iPhone needs a signed [Xcode build](docs/guide.md#mobile-builds).

**iPhone TestFlight distribution is on hold.** Open-source contributors are welcome to help with builds, accessibility and physical-device testing. [See the TestFlight plan and pick a task](docs/testflight.md).

## First words in five steps

1. **Check the board.** Plug it into the computer with a USB data cable. New board? Follow the [first-flash guide](docs/guide.md#first-installation-from-a-release). Choose the exact board image. Flashing a merged image erases the saved pairing and network.
2. **Install [Cube Link STT for Android](https://github.com/jonzobrist/cube-link/releases/download/v3.10.0/Cube-Link-STT-3.10.0.apk).** Choose **Bluetooth LE** and **Scan cube with camera**. Center the QR code below the animation. Keep that code private. Already paired? Tap **Connect**.
3. **Start the [desktop receiver](#desktop-receivers) on C6.** Wait for **USB READY**. On S3, use the native USB port and a US keyboard layout with Caps Lock off.
4. **Open a blank document.** Click in it, choose **Computer keyboard · USB** on the phone, then hold **Hold to talk**. Say “The quick brown fox jumps over the lazy dog.” Release and watch the line appear.
5. **Try 🏴‍☠️ Full send!** It waits for queued text and sends one Enter. Saying “enter” just dictates the word.

> [!IMPORTANT]
> Keep the intended field focused until typing finishes. Enter can send a message or submit a form. **Clear unsent text** discards pending text on the phone. It cannot undo keystrokes already sent.

### Desktop receivers

The C6 exposes USB serial. Its receiver converts complete phrases into keystrokes for the focused window. Keep it running while you dictate.

| Computer | Installation |
| --- | --- |
| [Windows 10/11](https://github.com/jonzobrist/cube-link/releases/download/v3.10.0/Cube-Link-STT-Windows.exe) | Open the EXE, select the cube’s port and click **Start typing**. Test in a regular Notepad window. |
| [macOS 12+](https://github.com/jonzobrist/cube-link/releases/download/v3.10.0/Cube-Link-STT-macOS.zip) | Unzip, move to Applications, grant Accessibility access, select the port and click **Start typing**. |
| [Linux / Wayland](docs/guide.md#esp32-c6-receiver-on-linux-wayland) | Install Python 3 and `wtype`, then run the [installer](desktop/install.sh) with the board’s path under `/dev/serial/by-id/`. |

The Windows build is unsigned. The Mac build is ad hoc signed and hasn't been notarized. See the [receiver guide](docs/guide.md#esp32-c6-receiver-on-windows-and-mac) for permissions and source builds.

## Make it comfortable to use

- **Prefer a single tap?** Choose **Tap to start and stop**. The Android keyboard and controller remember their settings independently.
- **Need more time between words?** Choose a pause of 0.48, 0.96 or 1.6 seconds under **Speech and correction settings**.
- **Want to review a message first?** Choose **Review before typing**, stop the mic, edit your draft and tap **Type draft without Enter**.
- **Using a headset?** Select **Bluetooth headset only** in the foreground Android controller on Android 12+. Wait for the Bluetooth mic indicator. The cube keeps its own BLE connection.
- **Prefer a quieter screen?** Reduce rotation or voxel intensity. Switch between **Cyberpunk** and **Classic** under **Appearance**. The Android keyboard follows the theme when reopened.

If you switch apps while connected, Cube Link tries once to reconnect to that same cube when you return. The mic stays off. Leaving clears drafts, queued text and pending Enter requests. A manual disconnect stays disconnected.

## ⚡ Flavortown

In the Android controller choose **Computer keyboard · USB → Flavortown** and turn on **Style my dictation**. Pick Pirate, Robot, Evil Overlord, Wizard or Cowboy. Each remembers its own strength. Mild swaps familiar words, Bold adds an opening and Electric adds a closing flourish. All five built-in styles work offline without additional downloads. They change the text, leaving your audio alone.

> **Robot · Electric** — Transmission incoming. Greetings human, can you assist me? Beep boop. End transmission.

Speak and release to see an editable draft. Switch styles and tap **Rewrite draft** to try another version, or **Restore original** to start over. **Type draft without Enter** types the reviewed text. Tap **Full send!** separately for Enter. Type or clear the draft before recording again.

Pirate also supports the optional 61.3 MB [T5 pack](https://github.com/jonzobrist/cube-link/releases/tag/pirate-v1). Once installed, Buccaneer and Captain use the model locally. Landlubber keeps the built-in substitutions.

The filter starts off each launch. It is limited to the Android computer controller, leaving the system keyboard and iPhone controller unchanged. The [small model](https://huggingface.co/KafeisM/t5-small-pirate-style) can change meaning or language. A simple check falls back to substitutions for some unreliable rewrites, including changed numbers. Always review. Drafts over 480 characters stay unchanged until shortened.

## Where the speech goes

| Stage | What happens |
| --- | --- |
| **01 · Android** | The [native decoder](android/voice.c) runs [SPE Labs tstt](https://github.com/spelabs-ai/tstt) locally. Optional ZONOS3-Small sends the phrase to Zyphra Inference Cloud or a self-hosted server. The phone holds audio in memory and computes seven frequency levels for the animation. |
| **02 · Bluetooth LE or Wi-Fi** | The phone sends animation levels and, in computer mode, finished text to the paired board. Raw microphone audio stays on the phone unless ZONOS3-Small is selected. |
| **03 · ESP32** | The [renderer](cube/cube.ino) animates a 7 × 7 × 7 voxel cube. The [firmware](cube/radio.h) checks messages before forwarding text over USB. |
| **04 · Computer** | The C6 receiver or S3 keyboard types printable US English text. The computer needs no speech model. |

### Offline English models

| Model | Approximate file size | Availability |
| --- | ---: | --- |
| NVIDIA Parakeet 110M | 116.5 MB | Bundled default |
| NVIDIA Tiny | 14 MB | Optional download for lower memory use |
| Cohere Transcribe 2 Nano | 446 MB | Optional download for faster phones |

Open **Speech model** to choose a model for both Android input modes. Downloads are checked against a pinned SHA-256 digest before activation. **Run Auto** uses a seven-second sample to test installed models without opening your microphone. It considers speed, available memory and thermal status. It does not measure recognition accuracy. Auto never selects ZONOS3-Small.

**Try it offline.** With a model installed, enable airplane mode, turn Bluetooth back on and reconnect. Dictate a sentence into a blank document. No router, account or cloud transcription service is required.

### Optional ZONOS3-Small

[ZONOS3-Small](https://huggingface.co/Zyphra/ZONOS3-Small) is Zyphra’s 61B-parameter, 3.9B-active audio model. It is a server-class model, so Cube Link uses it as an optional remote dictation engine rather than an on-device download. Cube Link currently uses its speech-to-text path. Text-to-speech and audio Q&A stay unused.

In **Speech model**, choose **ZONOS3-Small · remote**. Then pick **Zyphra Inference Cloud** and paste an API key from [Zyphra Inference Cloud](https://platform.zyphra.com/), or pick **Custom OpenAI-compatible server** and enter a `zonos3-serve`, SGLang, or vLLM-Omni base URL such as `http://192.168.1.10:8000/v1`. The default model ID is `zyphra/ZONOS3-Small`. SGLang may need `Zyphra/ZONOS3-Small`. Tap **Use this model**.

While this option is active, each finished phrase is uploaded as WAV to `/audio/transcriptions`. If that route is missing, Cube Link retries `/chat/completions` with the same clip. Offline models remain the default and keep audio on the phone.

### Pairing and privacy

The paired display shows the Wi-Fi network at the top and a 24-hour UTC clock at the bottom. The paired app sets the time even offline. To see the hotspot password briefly, open **Set up cube Wi-Fi** over Bluetooth.

The QR code contains a setup secret. The first successful pairing binds the phone to the board. Hold **BOOT** for five seconds while running to forget the phone and saved Wi-Fi. Keep the QR code, the temporary hotspot password and firmware backups private.

The [pairing protocol](docs/guide.md#pairing-model) authenticates commands and masks wireless text fragments. USB carries plaintext. The board stores credentials in ordinary flash. The custom protocol has not been independently audited.

## Troubleshooting

| Symptom | First thing to check |
| --- | --- |
| The animation moves but no words appear | Choose **Computer keyboard · USB**. Check **USB READY**, the data cable, the C6 receiver and the focused text field. |
| The cube says **PAIRED** | The owner is saved. Tap **Connect** for an active link. A new phone needs a pairing reset. |
| Shared Wi-Fi fails after moving | Connect over Bluetooth and open **Set up cube Wi-Fi**. Save a 2.4 GHz personal network. The phone and cube must share a LAN for Wi-Fi control. |
| A model download stalls on the Cube hotspot | Switch to a network with internet for the download. Reconnect over Bluetooth afterward. |
| ZONOS3-Small dictation fails | Confirm the API key or custom server URL, and that the phone can reach that host. Switch back to Parakeet for offline use. |
| A draft disappeared | Leaving the controller clears unsent text. Finish reviewing before switching apps. |
| The display moves before pairing | The cube rotates at rest. Only live input drives the audio pulses. |

## Build and explore

[Mobile build instructions](docs/guide.md#mobile-builds) · [Firmware and pin assignments](docs/guide.md#firmware) · [Speech tests](docs/guide.md#testing-offline-speech) · [Mobile CI](https://github.com/jonzobrist/cube-link/actions/workflows/mobile.yml)

```sh
git clone https://github.com/jonzobrist/cube-link.git
cd cube-link
npm ci
npm test
npm run build
python3 -m unittest discover -s desktop
```

Use Node 22 for the shared UI. Native builds also need the platform tools described in the [full guide](docs/guide.md). The [personalized voice command experiment](docs/voice-commands.md) is a research proposal.

## Credits and licensing

[Full credits](CREDITS.md) · [Original SPE Labs cube](https://tstt.spelabs.ai/) · [Upstream cube source](https://github.com/spelabs-ai/tstt/blob/main/web/cube.js) · [MIT license](LICENSE) · [Model notices](android/NOTICE.txt)

The Android app bundles NVIDIA’s [Parakeet](https://huggingface.co/nvidia/parakeet-tdt_ctc-110m). Optional downloads use NVIDIA’s [Conformer CTC Small](https://huggingface.co/nvidia/stt_en_conformer_ctc_small) and Cohere’s [Transcribe 2.0 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano). SPE Labs converted all three models to INT8 for tstt. Optional remote dictation can use Zyphra’s [ZONOS3-Small](https://huggingface.co/Zyphra/ZONOS3-Small).

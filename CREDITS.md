# The people behind Cube Link STT

Cube Link started with a question. Could the little cube that dances when you speak in the [tstt live demo](https://tstt.spelabs.ai/) do the same thing on a pocket-sized ESP32 display?

**Thank you to [Kunal Sharma](https://github.com/iamkunal9) and [SPE Labs](https://github.com/spelabs-ai) for sharing the cube and the speech engine, and to the teams at NVIDIA and Cohere for releasing the speech models.** Your work lets someone speak into a phone and type on a computer without sending their voice to a cloud service. Optional remote dictation can also use Zyphra’s ZONOS3-Small.

## The animated cube

Kunal Sharma’s [initial tstt release](https://github.com/spelabs-ai/tstt/commit/0f008164bdd9f821531d529d10210cc8cc4a10f3) included the [original WebGL cube](https://github.com/spelabs-ai/tstt/blob/0f008164bdd9f821531d529d10210cc8cc4a10f3/web/cube.js). Cube Link adapts the 7 × 7 × 7 arrangement, the way the pieces assemble, and the motion in response to speech for a [small LCD driven by an ESP32](cube/cube.ino).

The unpaired animation uses [recorded frequency levels from the SPE Labs demo](https://github.com/spelabs-ai/tstt/blob/e4b3532156410f89113f1e747192b065ac9b84c3/web/demo/demo.json). The Android speed test uses a seven-second excerpt of the [demo recording](https://github.com/spelabs-ai/tstt/blob/e4b3532156410f89113f1e747192b065ac9b84c3/web/demo/dictation.m4a).

## The speech engine

[SPE Labs’ tstt](https://github.com/spelabs-ai/tstt) runs inference on the Android phone. Cube Link’s [Android build](android/voice.sh) compiles the C engine for arm64 and uses [a native bridge](android/voice.c) to pass in audio and return text. SPE Labs also prepared the [INT8 conversions](https://github.com/spelabs-ai/tstt/releases/tag/v0.3.0) of the following models.

Copyright (c) 2026 SPE Labs. See the [upstream MIT license](https://github.com/spelabs-ai/tstt/blob/e4b3532156410f89113f1e747192b065ac9b84c3/LICENSE) and [local copy](LICENSE).

## The speech models

| Creator | Original model | Use in Cube Link | License |
| --- | --- | --- | --- |
| NVIDIA | [Parakeet TDT-CTC 110M](https://huggingface.co/nvidia/parakeet-tdt_ctc-110m) | Bundled Android default | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| NVIDIA | [English Conformer CTC Small](https://huggingface.co/nvidia/stt_en_conformer_ctc_small) | Optional Tiny model | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Cohere | [Cohere Transcribe 2.0 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) | Optional Cohere Nano model | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| Zyphra | [ZONOS3-Small](https://huggingface.co/Zyphra/ZONOS3-Small) | Optional remote dictation through Zyphra Inference Cloud or a self-hosted server | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |

See [SPE Labs’ conversion notes](https://github.com/spelabs-ai/tstt/blob/e4b3532156410f89113f1e747192b065ac9b84c3/docs/MODELS.md) and the [Android notices](android/NOTICE.txt) for more detail.

## Pirate Mode

Thanks to [KafeisM](https://huggingface.co/KafeisM/t5-small-pirate-style) for fine-tuning [T5-small](https://huggingface.co/google-t5/t5-small) on [English and pirate sentence pairs](https://huggingface.co/datasets/KafeisM/pirate-speak-dataset). Cube Link uses this optional model to rewrite English text after transcription. We converted its matrices to INT8 and packaged the printable ASCII vocabulary for a [local Android decoder](android/pirate/t5.cpp). See the [notice](android/pirate/NOTICE.txt), [Apache 2.0 license](public/licenses/pirate-apache-2.0.txt) and [pack converter](android/pirate/convert.py).

## Typography

Thanks to the creators of [Orbitron](public/licenses/orbitron.txt) and [Space Grotesk](public/licenses/space-grotesk.txt). Both fonts ship with the mobile interface under the SIL Open Font License.

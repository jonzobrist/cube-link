# Personalized voice commands on ESP32-C6

This is a proposed experiment. Cube Link STT currently runs Parakeet 110M on Android for offline dictation. Keep that path available while testing a separate small command recognizer on the C6.

## First experiment

1. Start with [Arm DS-CNN Small](https://github.com/ARM-software/ML-KWS-for-MCU). The published graphs are frozen. Verify that the feature layer can be extracted, reproduce the original audio preprocessing and compare its outputs with the reference before training. If weight recovery is impractical, use [Google KWS Streaming](https://github.com/google-research/google-research/tree/master/kws_streaming) to train a compact baseline. Record model provenance and check licenses before redistribution.
2. Establish an audio input path. The current seven display levels are insufficient for recognition. Start with recorded speech on the bench, then evaluate a compatible microphone or streamed acoustic features. Standalone operation requires a microphone connected to the board.
3. Freeze the feature extractor and train a new classifier on a computer. Begin with yes, no, up, down, left and right, plus silence, noise and unknown speech. Compare with a model trained from scratch. Test multiword commands with longer audio windows.
4. Quantize to INT8. Target under 100 KiB of additional peak working RAM, including audio buffers, feature extraction and activations. Measure this with animation, Bluetooth and Wi-Fi running. Record latency, dropped audio, frame rate and memory headroom on the actual board. The SD card can store profiles and models but provides no working RAM.
5. Test in preview mode with no keyboard or pointer actions. Measure missed commands, confusion between commands and false activations per hour during conversation, media playback and background noise. Keep evaluation speakers separate from training speakers.

## Personalization and accessibility

Invite volunteers with a range of speech patterns to record repeated examples at their own pace. Compare the baseline with a personalized classifier on a separate session for each person. Keep recordings local, obtain consent before retaining samples and provide deletion and profile reset. Explore training on the phone or computer and transferring a versioned profile to microSD with rollback.

Potential additional commands include Full send, clear, backspace, undo, start listening, stop listening, click, double-click and scroll up or down. Evaluate [WakeNet10s](https://github.com/espressif/esp-sr) for deliberate activation. Preserve hold-to-talk and tap mode. Keep submission and deletion behind explicit confirmation until false activations have been evaluated. Parakeet can suggest labels for review, but the speaker's intended command is the reference.

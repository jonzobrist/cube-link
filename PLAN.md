# Cube Link STT · Roadmap

**Goal** — Make everyday computer tasks easier for people who find typing, clicking or holding a button difficult. Keep speech processing local and give the person using the cube control over every action.

[Current features](README.md) · [Setup guide](docs/guide.md) · [Credits](CREDITS.md)

Checked items are implemented or verified as described. Later milestones are proposals without promised release dates.

## Starting point

Android runs [SPE Labs’ tstt](https://tstt.spelabs.ai/) on the phone. It supports offline dictation, draft review, hold or tap microphone control, and a separate **🏴‍☠️ Full send!** button. The ESP32 animates the display and relays text. The C6 needs a desktop receiver. The LilyGO S3 enumerates as a native keyboard, mouse and media controller on Linux. The iPhone app currently controls the display and connection settings.

## 4.0 · Phone remote — in beta

**First task** — Connect the phone to a paired S3, move the pointer into a document, click, switch to Voice, dictate a sentence, then return to Remote to navigate and correct it. The computer needs a USB data port and standard HID support. No account, screen capture or desktop receiver is required for this path.

- [x] Add keyboard, relative mouse and consumer media reports on S3. Keep a keyboard-only build option and the existing C6 serial receiver path.
- [x] Keep the cyberpunk theme, classic option, offline dictation, Flavortown and deliberate Full send. Separate Voice and Remote. Make the touchpad usable without a microphone.
- [x] Add three pointer speeds, tap or explicit click, right click, two-finger scroll, scroll buttons, precision steps, navigation keys and media controls.
- [x] Require a paired connection and supported firmware. Bound pending actions, combine adjacent movement, drop expired input and clear pending controls when switching away. Never retry an unconfirmed click.
- [x] Verify Linux recognizes all three input types on the original LilyGO T-Display-S3 AMOLED. Check both S3 builds and the C6 build.
- [ ] Verify pointer accuracy, keyboard layout and media controls from the phone over Bluetooth and Wi-Fi on Windows, macOS and Linux. Repeat on the Waveshare S3. Record model, OS, USB port, layout, latency and unintended input.
- [ ] Test with screen readers, switch access and volunteers with different speech and mobility needs. Measure task completion, fatigue and corrections with consent.
- [ ] Add drag, modifiers and function keys after testing release on cancellation, app backgrounding, Bluetooth loss, USB sleep and host changes. Provide a visible stop control and an on-board timeout before allowing held inputs.

**Stable release gate** — Complete the first task on each supported host. A reconnect must never repeat a click, key or phrase. Keep the [test matrix](docs/guide.md#remote-40-beta) current.

## 4.1 · Portable controls and CubeScript

Start with a visual editor on the phone. A person should be able to save a repeated task, inspect every step and run it from a large button before adding a spoken trigger.

- [ ] Define a versioned format for literal text, named shortcuts, bounded pauses and cube feedback. Map shortcuts to the selected Windows, macOS or Linux profile.
- [ ] Build preview, single-step testing, cancellation and a visible stop control. Reject unknown actions, oversized sequences and unsupported device capabilities.
- [ ] Separate **Dictation** from **Command** mode. In Dictation, saying “send” or “delete” types those words. In Command mode, show the recognized action and let the user cancel or correct it.
- [ ] Require deliberate confirmation for submission, deletion and other consequential actions. Offer a large on-screen control, switch access or a physical button. Never run a script on import, USB insertion, app launch or reconnect.

First example to implement, shown as proposed syntax:

```yaml
version: 1
name: Save my work
trigger: "save my work"
steps:
  - shortcut: save
  - feedback: pulse_mint
```

**Ready when** the same phrase can be dictated literally or deliberately invoked as a shortcut. Test against a mock keyboard before emitting real keystrokes. The cube can report that it sent a shortcut, but cannot know whether the application saved the file.

## 4.2 · Voice commands and offline skills

- [ ] Start with named commands for media, presentations and accessible navigation. Let users review ambiguous matches or cancel with a large target. Keep ordinary dictation literal.
- [ ] Offer guided maintenance checklists for storage, startup apps, built-in protection, backups and installing a preferred environment. Show which changes require administrator approval or install software. Let the owner complete permission prompts on the computer.
- [ ] Keep an offline library with authorship, supported operating systems, version history and a user-editable action preview. No automatic execution on import or connection.

## 4.3 · Optional screen awareness

- [ ] Prototype phone-camera alignment, local cropping and text recognition. Compare with temporary, user-approved browser screen sharing. Make capture visible, stop on demand and discard frames by default.
- [ ] Verify the target before acting. If a screen is unreadable or focus changes, pause and ask. A USB acknowledgment alone cannot show that an app completed a task.

## 4.4 · Supervised AI assistance

- [ ] Convert a spoken goal into a short preview of supported steps. Treat screen content as data, preserve a manual stop control and require confirmation before consequential changes.
- [ ] Keep local control available without a model. Require separate consent for cloud processing and show what leaves the phone. Evaluate computer-use APIs independently of the ChatGPT desktop app.

## 5.0 · Shareable skills and portable profiles

- [ ] Add a personal vocabulary for names, abbreviations and technical terms, with local editing, export and deletion.
- [ ] Test the [C6 personalized command experiment](docs/voice-commands.md) using a small pretrained feature extractor and a separate command classifier. Measure false activations during ordinary conversation before enabling any output.
- [ ] Evaluate a board-mounted microphone for a small standalone command set. Keep full dictation on the phone. The seven animation levels cannot reconstruct speech.
- [ ] Explore microSD storage for versioned profiles, reviewed macros and rollback copies. Exclude pairing secrets and Wi-Fi passwords from exports. Storage capacity does not increase working RAM.

## Cross-platform validation

- [ ] Plug the Waveshare ESP32-S3-LCD-1.47 into Windows, macOS and Linux computers without installing a receiver. Record board revision, USB port, OS version and keyboard layout for every test.
- [ ] Test punctuation, mixed case, long phrases, rapid dictation, sleep, unplugging mid-phrase and reconnecting. Check that a queued phrase or Enter never replays on another computer.
- [ ] Keep the C6 receiver working on all three desktop platforms. Document what happens when the receiver stops or the serial port changes.
- [ ] Benchmark Tiny, Parakeet and Cohere Nano on an older Android phone and a recent flagship. Measure corrections per 100 words, release-to-last-key latency, battery use and heat over a sustained session. Include headset and noisy-room tests.

**Ready when** a published test matrix identifies the working configurations, known limitations and any lost or duplicated text. Keep the S3 marked experimental until hardware tests pass.

## iPhone track · Offline dictation

**TestFlight distribution · On hold · Open to contributors.** The [iPhone beta plan](docs/testflight.md) lists tasks available now and the signing, testing and review steps for maintainers. The first beta can ship the existing controller independently of offline dictation.

- [ ] Build the tstt engine for iOS and run a bundled sample on a physical iPhone. Credit the [engine and model creators](CREDITS.md) in the app.
- [ ] Add microphone capture, live animation, draft review, hold and tap controls, and USB computer dictation through the cube.
- [ ] Add verified optional downloads and measure which models each phone can sustain. Test interruptions from calls, screen lock, route changes and app switching.

**Ready when** a signed build can dictate into a blank document in airplane mode with Bluetooth re-enabled. Returning to the app must leave the mic off and discard pending submissions. Evaluate an iOS system keyboard separately.

## Longer-term experiments

- [ ] **Local language assistant** — Translate a request such as “copy the last sentence and paste it twice” into a preview of approved CubeScript steps. Ask for clarification when the target or intent is ambiguous.
- [ ] **Translation** — Preview translated text before typing. Validate Unicode delivery and keyboard layouts before promising support for a language.
- [ ] **Community library** — Start with reviewed templates for writing, presentations and media playback. Show author, license, required capabilities and exact actions before import. Keep imported triggers disabled until explicitly enabled.
- [ ] **Optional pirate mode** — Give Full send a celebratory cube animation. Respect reduced-motion settings and distinguish a sent Enter key from a message confirmed by the destination app.

## Release checklist

- [ ] Run controller, receiver and firmware tests. Record physical device results separately from simulator and compiler results.
- [ ] Verify that ordinary dictation still works offline and that no action resumes automatically after a disconnect.
- [ ] Publish platform-specific limitations, upgrade and rollback instructions, artifact checksums and current third-party credits.
- [ ] Move shipped features into the [README](README.md) and [guide](docs/guide.md). Link the release that completed each milestone.

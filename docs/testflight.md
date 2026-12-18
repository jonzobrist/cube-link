# Cube Link STT for iPhone · TestFlight plan

**On hold · Open to open-source contributors**

There is no public TestFlight invitation or target date. Contributors can start on the tasks below now. Distribution can resume when a maintainer has access to an [Apple Developer Program](https://developer.apple.com/support/compare-memberships/) team, App Store Connect, a Mac with Xcode and a physical iPhone for release testing.

The goal is for someone to install Cube Link from an invitation on their iPhone, pair a cube and receive beta updates without needing a Mac.

## First beta

Start with the existing iPhone controller. Test QR pairing, Bluetooth LE, Wi-Fi setup, microphone-driven animation and reconnecting after an app switch. Describe these features explicitly in the invitation. Offline transcription, keyboard output and Pirate Mode remain separate [roadmap work](../PLAN.md).

## How to contribute while distribution is paused

Pick one item and [open an issue](https://github.com/jonzobrist/cube-link/issues/new) or submit a pull request. Mention which task you’re taking and what hardware you can test. Documentation and Simulator checks are useful even without an ESP32.

- [ ] Reproduce the [iOS build](guide.md#mobile-builds) from a clean checkout. Record the macOS, Xcode, Node and CocoaPods versions and any missing steps.
- [ ] Check small screens, larger text, VoiceOver labels and both themes in Simulator. Include screenshots without credentials.
- [ ] On a physical iPhone, test camera, Bluetooth, microphone and local network permissions. Deny each permission once and document how to recover.
- [ ] Test a real cube over Bluetooth with Wi-Fi off, then over shared Wi-Fi and the cube hotspot. Move away from the saved network and reconnect using Bluetooth.
- [ ] Confirm that returning to the app reconnects only after an active session, leaves the microphone off and respects a manual disconnect.
- [ ] Draft beta instructions and a troubleshooting guide. Include the iPhone model, iOS version, cube board, firmware version, transport, expected result and observed result in bug reports.

Keep signing keys, provisioning profiles, Apple account credentials, pairing codes, hotspot passwords and private recordings out of issues, logs and pull requests. Contributors can use their own development team for local tests. Keep local signing changes out of shared project files.

## Maintainer release checklist · On hold

### 1. Prepare signing and the app record

- [ ] Confirm the distributing team, register an available bundle identifier and match it to the Xcode target and App Store Connect record. The project currently uses `com.jonzobrist.cubelink`.
- [ ] Review permission descriptions and data handling against the actual iPhone build. Prepare a privacy policy, support contact, beta description, feedback address and export compliance answers.
- [ ] Set the marketing version and a unique build number. Archive a Release build for iOS in Xcode, validate it and upload it to App Store Connect. The [CI Simulator artifact](../.github/workflows/mobile.yml) cannot be installed on a physical phone.

### 2. Run an internal pilot

- [ ] Create an internal TestFlight group and assign the processed build. Include specific steps under **What to Test**.
- [ ] Install through TestFlight on a physical iPhone. Check first launch, pairing, microphone release, recovery from a lost connection and an update over a previously paired build.
- [ ] Record known issues and resolve crashes, unintended microphone activation or pairing failures before inviting external testers.

### 3. Invite external testers

- [ ] Create a small external group for invited testers. Explain the required ESP32 hardware and provide review instructions and a demonstration video with secrets hidden.
- [ ] Submit the first external build for TestFlight App Review. After approval, invite the pilot group by email. Consider a public link only after reviewing pilot feedback.
- [ ] Verify that a tester can install Apple’s TestFlight app, accept the invitation, install Cube Link, pair a supported board and report feedback without Xcode.
- [ ] Assign someone to monitor crashes and feedback, publish replacement builds before expiration and stop testing a broken build. If the beta is paused again, update the README and remove any inactive invitation link.

**Done when** an external tester has completed that flow on a physical iPhone and received an update without losing pairing. Publish the tested hardware and known limitations alongside the invitation.

## Apple references

- [TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- [Inviting external testers and submitting for review](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/)
- [Installing and testing beta apps](https://testflight.apple.com/)

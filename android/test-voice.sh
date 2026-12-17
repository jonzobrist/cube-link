#!/usr/bin/env bash
# Run against a debug build installed with the same signing key. Android
# instrumentation restarts the app, so finish any dictation first.
set -euo pipefail
cd "$(dirname "$0")"
sample=$(mktemp)
trap 'rm -f "$sample"' EXIT
curl -fsSL https://raw.githubusercontent.com/spelabs-ai/tstt/e4b3532156410f89113f1e747192b065ac9b84c3/web/demo/dictation.m4a -o "$sample"
echo "f94f0de8e0ec9a3fc39e8a3f12eb1f05b3bbde640e713794217cc8f98b20b4d1  $sample" | sha256sum -c -
mkdir -p app/src/androidTest/assets
ffmpeg -loglevel error -y -i "$sample" -t 7 -ar 16000 -ac 1 -f s16le app/src/androidTest/assets/dictation.pcm
bash gradlew :app:connectedDebugAndroidTest -Pandroid.testInstrumentationRunnerArguments.class=com.jonzobrist.cubelink.DictationTest

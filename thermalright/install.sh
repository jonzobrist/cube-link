#!/bin/sh
set -eu
cd "$(dirname "$0")"
base="$HOME/.local/share/cube-panel"
mkdir -p "$base" "$HOME/.config/systemd/user"
test -x "$base/env/bin/python" || uv venv "$base/env"
uv pip install --python "$base/env/bin/python" numpy pillow pyusb
install -m644 panel.py "$base/"
install -m644 cube-panel.service "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable cube-panel
systemctl --user restart cube-panel

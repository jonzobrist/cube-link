#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
command -v wtype >/dev/null
test -c "$1"
mkdir -p "$HOME/.local/lib/cube-link" "$HOME/.config/systemd/user"
install -m 644 receiver.py "$HOME/.local/lib/cube-link/receiver.py"
cat >"$HOME/.config/systemd/user/cube-link-stt.service" <<UNIT
[Unit]
Description=Cube Link STT USB keyboard receiver
After=graphical-session.target
PartOf=graphical-session.target

[Service]
ExecStart=/usr/bin/python3 %h/.local/lib/cube-link/receiver.py "$1"
Restart=on-failure
RestartSec=3
NoNewPrivileges=yes

[Install]
WantedBy=graphical-session.target
UNIT
systemctl --user daemon-reload
systemctl --user enable cube-link-stt.service
systemctl --user restart cube-link-stt.service

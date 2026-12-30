# Cube Link on Thermalright LY

Linux renders a rotating 7×7×7 cube from the default playback monitor. No microphone, phone, recording or firmware changes. The UTC clock and spectrum are independent functions in panel.py. Keep the center 620 pixels for the cube when swapping side widgets.

Tested USB communication on Thoth with 0416:5408, panel reply 1, submode 3 (1920×462). Other variants are unverified. The USB interface accepts images only in this implementation. Keep the paired C6 and desktop receiver or use an S3 for keyboard output.

Install from this directory with uv, libusb, systemd and parec (PulseAudio or PipeWire). Close other LCD controllers first. The udev rule gives the active local seat access to this USB model.

```sh
sudo install -m644 70-cube-panel.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
# Replug the display
sh install.sh
journalctl --user -u cube-panel -n 10
~/.local/share/cube-panel/env/bin/python -m unittest
```

Restart after switching audio outputs with `systemctl --user restart cube-panel`. Stop autostart with `systemctl --user disable --now cube-panel`.

The voxel projection follows Cube Link's firmware and the tstt visualizer credited in the main README. USB framing and panel identification follow the LY implementation in [trcc-linux](https://pypi.org/project/trcc-linux/) 9.12.9. See also [Open Trofeo LCD](https://github.com/Abigor-DIY/Open-Trofeo-LCD) for USB captures.

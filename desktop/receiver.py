"""Type committed Cube Link STT phrases into the focused Wayland client."""
import fcntl
import os
import re
import select
import subprocess
import sys
import termios
import time
import tty


def type_text(text):
    # Enter is a separate control frame, never interpreted from dictated text.
    if text is None:
        subprocess.run(["wtype", "-k", "Return"], check=True, timeout=3)
        return
    subprocess.run(["wtype", "-"], input=text, check=True, timeout=8)


def receive(fd, emit=type_text):
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    tty.setraw(fd)
    termios.tcflush(fd, termios.TCIFLUSH)
    pending = b""
    deadline = 0
    while True:
        if time.monotonic() >= deadline:
            os.write(fd, b"RE")
            deadline = time.monotonic() + 1
        if not select.select([fd], [], [], max(0, deadline - time.monotonic()))[0]:
            continue
        block = os.read(fd, 1024)
        if not block:
            return
        *lines, pending = (pending + block).split(b"\n")
        if len(pending) > 512:
            pending = b"!"
        for line in lines:
            if line == b"CUBE_ENTER":
                emit(None)
                continue
            match = re.fullmatch(rb"CUBE_TEXT ([ -~]{1,480})", line)
            if match:
                emit(match[1])


if __name__ == "__main__":
    path = sys.argv[1]
    while True:
        try:
            fd = os.open(path, os.O_RDWR | os.O_NOCTTY)
            with os.fdopen(fd, "r+b", buffering=0) as port:
                receive(port.fileno())
        except (OSError, termios.error):
            pass
        time.sleep(2)

"""Cube Link playback visualizer for Thermalright LY USB panels."""
import io
import os
import struct
import subprocess
import time
from datetime import datetime, timezone
from itertools import product

import numpy as np
import usb.core
from PIL import Image, ImageDraw, ImageFont


def connect():
    panel = usb.core.find(idVendor=0x0416, idProduct=0x5408)
    if panel is None:
        raise ConnectionError("Waiting for Thermalright")
    panel.write(9, bytes([2, 255]) + bytes(6) + b'\x01' + bytes(2039))
    reply = panel.read(129, 512, timeout=1500)
    if len(reply) < 37 or list(reply[:2]) != [3, 255] or reply[8] != 1:
        raise ValueError("Unknown display response")
    model, sub = reply[20], reply[22] + 1
    print("Panel", model, sub, flush=True)
    if model <= 3:
        return panel, (1920, 462), sub not in (2, 3, 4)
    if model == 5:
        return panel, (1920, 440), sub not in (2, 3, 4)
    raise ValueError("Unsupported panel")


def packet(jpeg):
    count = len(jpeg)//496 + 1
    data = bytearray(2048*((count+3)//4))
    for i in range(count):
        part = jpeg[496*i:496*(i+1)]
        offset = i*512
        struct.pack_into('<BBIHBHH', data, offset, 1, 255, len(jpeg), len(part), 1, count, i)
        data[offset+16:offset+16+len(part)] = part
    return data


def send(panel, image):
    buf = io.BytesIO()
    image.save(buf, 'JPEG', quality=87, subsampling=2)
    data = packet(buf.getvalue())
    for i in range(0, len(data), 4096):
        chunk = data[i:i+4096]
        if panel.write(9, chunk, timeout=1500) != len(chunk):
            raise IOError("Short display write")
    return bytes(panel.read(129, 512, timeout=1500))


grid = np.array(list(product(range(-3, 4), repeat=3)))
home = grid*.3
shell = np.abs(grid).max(axis=1) == 3
scatter = np.random.default_rng(12345).normal(size=home.shape)*3
delay = (grid[:, 1]+3)*.35/6 + (np.arange(343)*7919 % 97)*.15/97
corners = np.array(list(product([-1, 1], repeat=3)))
cyan = '#52eaff'
pink = '#ff579f'


def cube(draw, center, t, bands):
    yaw, pitch = .6+.18*t, .45+.06*np.sin(.2*t)
    c, s = np.cos(yaw), np.sin(yaw)
    a, b = np.cos(pitch), np.sin(pitch)
    rot = np.array([[c, b*s, -a*s], [0, a, b], [s, -b*c, a*c]])
    energy = bands[(grid[:, 0]+3)*1599//600]*shell
    scale = 1 + energy*(.25+(home[:, 1]+.9)*.35/1.8)/np.maximum(.1, np.linalg.norm(home, axis=1))
    progress = 1-(1-np.clip(t*.74-delay, 0, 1))**4
    pos = (scatter*(1-progress[:, None])+home*(scale*progress)[:, None]) @ rot
    points = pos[:, None, :] + (corners @ rot)*(.085*(1+.6*energy)*progress)[:, None, None]
    xy = center + points[:, :, :2]*[1110, -1110]/(9.5-points[:, :, 2:])
    faces = []
    for k, axis in enumerate(rot):
        bit = 4 >> k
        i = bit if axis[2] > 0 else 0
        h, w = [j for j in (1, 2, 4) if j != bit]
        shade = .62+.55*np.clip(np.sign(axis[2])*(axis @ [3, 5, 4])/7, 0, 1)
        faces.append(([i, i+h, i+h+w, i+w], shade))
    u = np.clip(energy*2, 0, 1)[:, None]
    v = np.clip(energy*2-.6, 0, 1)[:, None]
    colors = (([58, 66, 86]*(1-u)+[90, 209, 255]*u)*(1-v)+[183, 255, 90]*v)
    colors *= np.where(shell, 1+.8*energy, .42)[:, None]
    palettes = [np.minimum(colors*shade, 255).astype(int).tolist() for _, shade in faces]
    coords = xy.astype(int).tolist()
    for n in pos[:, 2].argsort():
        for (face, _), palette in zip(faces, palettes):
            draw.polygon([tuple(coords[n][i]) for i in face], tuple(palette[n]))


def clock(draw, x, y):
    now = datetime.now(timezone.utc)
    draw.text((x, y-106), 'CUBE LINK   /   UTC', font=small, fill=cyan)
    draw.text((x, y-68), now.strftime('%H:%M'), font=large, fill='#edfaff')
    draw.text((x, y+73), now.strftime('%Y-%m-%d'), font=small, fill=pink)


def spectrum(draw, x, y, bands):
    draw.text((x, y-106), 'AUDIO   /   PLAYBACK', font=small, fill=cyan)
    for i, energy in enumerate(bands):
        left = x+i*25
        for j in range(1+int(energy*11)):
            top = y+89-j*13
            draw.rectangle((left, top, left+18, top+8), pink if j>8 else cyan)


small, large = (ImageFont.load_default(size=s) for s in (30, 116))


def render(size, t, bands):
    frame = Image.new('RGB', size, '#060a13')
    draw = ImageDraw.Draw(frame)
    x, y = size[0]//2, size[1]//2
    for start in (x-810, x+320):
        for height in (y-146, y+146):
            draw.line((start, height, start+490, height), '#25465d', 3)
            draw.line((start, height, start+72, height), pink, 4)
    clock(draw, x-775, y)
    spectrum(draw, x+360, y, bands)
    middle = Image.new("RGB", (620, size[1]), "#060a13")
    cube(ImageDraw.Draw(middle), (310, y), t, bands)
    frame.paste(middle, (x-310, 0))
    return frame


def main():
    panel, size, flip = connect()
    bands = np.zeros(16)
    samples = np.zeros(2048)
    edges = np.geomspace(3, 1000, 17).astype(int)
    start = time.monotonic()
    with subprocess.Popen(['parec', '-d', '@DEFAULT_MONITOR@', '--raw', '--channels=1',
                           '--rate=24000', '--format=s16le', '--latency-msec=40'],
                          stdout=subprocess.PIPE) as audio:
        os.set_blocking(audio.stdout.fileno(), False)
        try:
            count = 0
            while audio.poll() is None:
                tick = time.monotonic()
                raw = audio.stdout.read()
                if raw:
                    samples = np.concatenate((samples, np.frombuffer(raw, '<i2')/32768))[-2048:]
                else:
                    samples *= .6
                fft = np.abs(np.fft.rfft(samples*np.hanning(2048)))
                peaks = np.maximum.reduceat(fft, edges)[:-1]
                bands = np.maximum(.78*bands, np.clip(np.log1p(peaks)/5, 0, 1))
                frame = render(size, tick-start, bands)
                if flip:
                    frame = frame.transpose(Image.Transpose.ROTATE_180)
                ack = send(panel, frame)
                count += 1
                if count in (1, 30) or count % 900 == 0:
                    print('Frames', count, 'ACK', ack[:8].hex(), flush=True)
                time.sleep(max(0, tick+.08-time.monotonic()))
        finally:
            audio.terminate()
    raise RuntimeError('Playback monitor stopped')


if __name__ == '__main__':
    main()

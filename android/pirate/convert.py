"""Pack KafeisM/t5-small-pirate-style into Cube Link's fixed T5-small format.
Run with Python 3 and numpy. No downloaded Python code is executed.
"""
import hashlib
import json
from pathlib import Path
import struct
import urllib.request
import numpy as np

revision = '1f5105bfa8b18111d0d5de71c7247cc8aeaf9a1f'
base = 'https://huggingface.co/KafeisM/t5-small-pirate-style/resolve/' + revision
for name, digest in [
    ('model.safetensors', 'f06d683332a181922095c5da7befd44fe2fabb030394001187fcd184684df809'),
    ('tokenizer.json', '71c33c3bf57bf2e19b4f8ac686ad8d182a79f7cd1a4921889437c453420223f1'),
]:
    if not Path(name).exists():
        urllib.request.urlretrieve(f'{base}/{name}', name)
    if hashlib.sha256(Path(name).read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unexpected {name}')

with open('model.safetensors', 'rb') as src, open('pirate-v1.q8', 'wb') as out:
    header = json.loads(src.read(int.from_bytes(src.read(8), 'little')))
    offset = src.tell()
    out.write(b'CLT5Q8V1')

    def tensor(name, quantize=False):
        info = header.pop(name + '.weight')
        assert info['dtype'] == 'F32'
        a, b = info['data_offsets']
        src.seek(offset + a)
        x = np.frombuffer(src.read(b-a), dtype='<f4').reshape(info['shape'])
        if quantize:
            scale = np.maximum(np.abs(x).max(axis=1), 1e-12) / 127
            out.write(scale.astype('<f4').tobytes())
            x = np.rint(x / scale[:, None]).astype('int8')
        out.write(x.tobytes())

    tensor('shared', True)
    for stack in ['encoder', 'decoder']:
        tensor(stack + '.block.0.layer.0.SelfAttention.relative_attention_bias')
        for block in range(6):
            prefix = f'{stack}.block.{block}.layer.'
            layers = ['SelfAttention']
            if stack == 'decoder':
                layers.append('EncDecAttention')
            for index, layer in enumerate(layers + ['DenseReluDense']):
                key = prefix + str(index) + '.'
                tensor(key + 'layer_norm')
                for part in (['wi','wo'] if layer == 'DenseReluDense' else 'qkvo'):
                    tensor(key + layer + '.' + part, True)
        tensor(stack + '.final_layer_norm')
    assert list(header) == ['__metadata__']
    # USB accepts printable ASCII only. Retain original IDs and unigram scores.
    for piece, score in json.loads(Path('tokenizer.json').read_text())['model']['vocab'][:32000]:
        piece = piece.replace('▁', ' ')
        data = piece.encode() if piece.isascii() and piece.isprintable() else b''
        out.write(struct.pack('<fB', score, len(data)))
        out.write(data)

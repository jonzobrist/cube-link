import struct
import unittest
from unittest.mock import patch, Mock
import numpy as np
import panel


class TestPanel(unittest.TestCase):
    def test_packet(self):
        for size in (495, 496, 497, 4096, 53021):
            src = bytes(i % 256 for i in range(size))
            data = panel.packet(src)
            self.assertEqual(len(data) % 2048, 0)
            out = bytearray()
            for n in range(size//496+1):
                offset = n*512
                cmd, mark, total, length, mode, count, index = struct.unpack_from('<BBIHBHH', data, offset)
                self.assertEqual((cmd, mark, total, mode, count, index), (1, 255, size, 1, size//496+1, n))
                out.extend(data[offset+16:offset+16+length])
            self.assertEqual(out, src)

    def test_motion(self):
        def center(t, level):
            return panel.render((1920, 462), t, np.full(16, level)).crop((700, 0, 1220, 462)).tobytes()
        self.assertNotEqual(center(4, 0), center(6, 0))
        self.assertNotEqual(center(4, 0), center(4, .6))

    @patch('panel.usb.core.find')
    def test_reconnect(self, find):
        find.return_value = None
        with self.assertRaises(ConnectionError):
            panel.connect()
        reply = bytearray(512)
        reply[:2] = bytes([3, 255])
        reply[8] = 1
        reply[22] = 4
        find.return_value = Mock()
        find.return_value.read.return_value = reply
        self.assertEqual(panel.connect()[1:], ((1920, 462), True))

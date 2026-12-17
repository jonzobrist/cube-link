import os
import pty
import threading
import unittest
from receiver import receive


class TestReceiver(unittest.TestCase):
    def test_serial(self):
        master, slave = pty.openpty()
        lines = []
        done = threading.Event()

        def emit(line):
            lines.append(line)
            if line is None:
                done.set()

        worker = threading.Thread(target=receive, args=(slave, emit), daemon=True)
        worker.start()
        self.assertEqual(os.read(master, 2), b"RE")
        os.write(master, b"boot\nCUBE_TEXT no\x1b\nCUBE_TEXT hello ")
        os.write(master, b"world \nCUBE_TEXT enter\nCUBE_ENTERx\nCUBE_ENTER\n")
        self.assertTrue(done.wait(2))
        self.assertEqual(lines, [b"hello world ", b"enter", None])
        os.close(master)
        worker.join(timeout=2)
        os.close(slave)

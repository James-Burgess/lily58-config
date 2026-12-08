"""ZMK Studio: talk to a running keyboard over its CDC serial port.

ZMK Studio lets us read the keymap off a running keyboard and push edits back
without reflashing. The protocol is protobuf messages framed with three special
bytes and carried over a USB CDC/ACM serial port (or BLE GATT).

    SoF = 0xAB   start of frame
    Esc = 0xAC   escape byte
    EoF = 0xAD   end of frame

Within the payload any of those three bytes is escaped by being prefixed with
Esc, so the payload can contain anything.

This module is the low-level half: framing, serial transport and a
request/response state machine. The high-level half (mapping between our
editor's string bindings and ZMK Studio's numeric behavior ids) lives in
studio_keymap.py and is wired into the editor separately.
"""

from __future__ import annotations

import struct
import threading
import time
from typing import Callable, Iterator

SOF = 0xAB
ESC = 0xAC
EOF = 0xAD
SPECIAL = {SOF, ESC, EOF}

# How long to wait for a response before giving up.
DEFAULT_TIMEOUT = 5.0


def frame(payload: bytes) -> bytes:
    """Wrap a protobuf payload in a ZMK Studio frame."""
    out = bytearray([SOF])
    for b in payload:
        if b in SPECIAL:
            out.append(ESC)
        out.append(b)
    out.append(EOF)
    return bytes(out)


def unframe(data: bytes) -> bytes | None:
    """Extract one frame's payload from `data`, or None if no complete frame.

    Returns the payload bytes. Raises ValueError on a malformed frame.
    """
    # Find SoF
    start = data.find(SOF)
    if start < 0:
        return None
    i = start + 1
    payload = bytearray()
    while i < len(data):
        b = data[i]
        if b == EOF:
            return bytes(payload)
        if b == ESC:
            if i + 1 >= len(data):
                return None  # incomplete escape
            payload.append(data[i + 1])
            i += 2
            continue
        if b == SOF:
            # stray SoF — restart
            return unframe(data[i:])
        payload.append(b)
        i += 1
    return None  # no EoF yet


class FramingBuffer:
    """Accumulate raw bytes and yield complete frame payloads as they arrive."""

    def __init__(self):
        self._buf = bytearray()

    def feed(self, chunk: bytes) -> Iterator[bytes]:
        self._buf.extend(chunk)
        while True:
            payload = unframe(bytes(self._buf))
            if payload is None:
                # check if there's a partial frame we should keep
                sof = self._buf.find(SOF)
                if sof >= 0:
                    self._buf = self._buf[sof:]
                else:
                    self._buf.clear()
                return
            # find how many bytes this frame consumed
            consumed = self._consumed(bytes(self._buf))
            del self._buf[:consumed]
            yield payload

    @staticmethod
    def _consumed(data: bytes) -> int:
        """Number of bytes in `data` up to and including the first EoF."""
        start = data.find(SOF)
        if start < 0:
            return len(data)
        i = start + 1
        while i < len(data):
            b = data[i]
            if b == EOF:
                return i + 1
            if b == ESC:
                i += 2
                continue
            i += 1
        return len(data)


class StudioConnection:
    """A connection to a ZMK Studio-enabled keyboard over a serial port.

    Usage:
        conn = StudioConnection("/dev/cu.usbmodem...")
        conn.open()
        device_info = conn.get_device_info()
        keymap = conn.get_keymap()
        conn.set_layer_binding(layer_id, key_position, binding)
        conn.save_changes()
        conn.close()
    """

    def __init__(self, port: str, baudrate: int = 115200, timeout: float = DEFAULT_TIMEOUT):
        self.port = port
        self.baudrate = baudrate
        self.timeout = timeout
        self._serial = None
        self._framing = FramingBuffer()
        self._lock = threading.Lock()
        self._request_id = 0

    def open(self) -> None:
        import serial

        self._serial = serial.Serial(self.port, self.baudrate, timeout=self.timeout)
        # Give the device a moment to settle after opening the port.
        time.sleep(0.3)
        # Clear any pending data.
        self._serial.reset_input_buffer()

    def close(self) -> None:
        if self._serial is not None:
            try:
                self._serial.close()
            except Exception:
                pass
            self._serial = None

    def is_open(self) -> bool:
        return self._serial is not None and self._serial.is_open

    def _next_request_id(self) -> int:
        self._request_id += 1
        return self._request_id

    def _send_request(self, request) -> None:
        """Send a protobuf Request, framed."""
        from keys.studio_pb import studio_pb2

        payload = request.SerializeToString()
        framed = frame(payload)
        assert self._serial is not None
        self._serial.write(framed)
        self._serial.flush()

    def _recv_response(self, timeout: float | None = None) -> "studio_pb2.Response":
        """Wait for and return one framed Response."""
        from keys.studio_pb import studio_pb2

        deadline = time.monotonic() + (timeout or self.timeout)
        buf = bytearray()
        while time.monotonic() < deadline:
            assert self._serial is not None
            chunk = self._serial.read(256)
            if chunk:
                buf.extend(chunk)
                for payload in self._framing.feed(chunk):
                    resp = studio_pb2.Response()
                    resp.ParseFromString(payload)
                    return resp
        raise TimeoutError(f"no response from {self.port} within {timeout or self.timeout}s")

    def request(self, req, timeout: float | None = None) -> "studio_pb2.Response":
        """Send a Request and return the matching Response."""
        with self._lock:
            self._send_request(req)
            return self._recv_response(timeout)

    # ---- high-level helpers ----

    def get_device_info(self) -> tuple[str, bytes]:
        """Returns (name, serial_number)."""
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.core.get_device_info = True
        resp = self.request(req)
        if resp.request_response.core.HasField("get_device_info"):
            info = resp.request_response.core.get_device_info
            return info.name, info.serial_number
        raise RuntimeError(f"unexpected response: {resp}")

    def get_lock_state(self):
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.core.get_lock_state = True
        resp = self.request(req)
        return resp.request_response.core.get_lock_state

    def list_behaviors(self) -> list[int]:
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.behaviors.list_all_behaviors = True
        resp = self.request(req)
        return list(resp.request_response.behaviors.list_all_behaviors.behaviors)

    def get_behavior_details(self, behavior_id: int):
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.behaviors.get_behavior_details.behavior_id = behavior_id
        resp = self.request(req)
        return resp.request_response.behaviors.get_behavior_details

    def get_keymap(self):
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.keymap.get_keymap = True
        resp = self.request(req)
        if resp.request_response.keymap.HasField("get_keymap"):
            return resp.request_response.keymap.get_keymap
        raise RuntimeError(f"unexpected response: {resp}")

    def set_layer_binding(self, layer_id: int, key_position: int, behavior_id: int, param1: int = 0, param2: int = 0) -> None:
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        rb = req.keymap.set_layer_binding
        rb.layer_id = layer_id
        rb.key_position = key_position
        rb.binding.behavior_id = behavior_id
        rb.binding.param1 = param1
        rb.binding.param2 = param2
        resp = self.request(req)
        result = resp.request_response.keymap.set_layer_binding
        # result is an enum (SetLayerBindingResponse)
        if result != 0:  # SET_LAYER_BINDING_RESP_OK
            raise RuntimeError(f"set_layer_binding failed: {result}")

    def save_changes(self) -> bool:
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.keymap.save_changes = True
        resp = self.request(req)
        result = resp.request_response.keymap.save_changes
        if result.HasField("ok"):
            return result.ok
        raise RuntimeError(f"save_changes failed: {result.err}")

    def discard_changes(self) -> bool:
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.keymap.discard_changes = True
        resp = self.request(req)
        return resp.request_response.keymap.discard_changes

    def check_unsaved_changes(self) -> bool:
        from keys.studio_pb import studio_pb2

        req = studio_pb2.Request(request_id=self._next_request_id())
        req.keymap.check_unsaved_changes = True
        resp = self.request(req)
        return resp.request_response.keymap.check_unsaved_changes


# ---- serial port discovery ----

def find_studio_port() -> str | None:
    """Find the CDC serial port that ZMK Studio is listening on.

    When ZMK_STUDIO is enabled with the studio-rpc-usb-uart snippet, the
    keyboard exposes an additional CDC ACM serial port. We look for a port
    that appeared after the keyboard connected, or any /dev/cu.usbmodem*
    port that responds to a studio request.
    """
    import glob

    ports = sorted(glob.glob("/dev/cu.usbmodem*"))
    if not ports:
        return None
    # Try each port — the one that responds to get_device_info is the studio port.
    for port in ports:
        try:
            conn = StudioConnection(port, timeout=2.0)
            conn.open()
            name, serial = conn.get_device_info()
            conn.close()
            if name:
                return port
        except Exception:
            try:
                conn.close()
            except Exception:
                pass
    return None

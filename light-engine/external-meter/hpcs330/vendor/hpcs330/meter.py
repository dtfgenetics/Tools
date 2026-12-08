"""Talk to an HPCS-330 over its USB serial port."""

from __future__ import annotations

import time
from typing import Protocol

from . import protocol as p


class Port(Protocol):
    """The parts of a pyserial ``Serial`` we use. Tests pass a fake."""

    def write(self, data: bytes) -> int | None: ...
    def read(self, size: int) -> bytes: ...
    def reset_input_buffer(self) -> None: ...
    def close(self) -> None: ...


def find_port() -> str | None:
    """Return the serial port of the first HPCS-330 found, or None."""
    from serial.tools import list_ports

    for info in list_ports.comports():
        if info.vid == p.USB_VID and info.pid in p.USB_PIDS:
            return info.device
    return None


class Meter:
    """An HPCS-330 spectral illuminance meter in "COM mode".

    Use as a context manager so the meter is taken out of PC-test mode
    when you are done::

        with Meter.open() as meter:
            reading = meter.measure()
    """

    def __init__(self, port: Port, address: int = p.DEFAULT_ADDRESS):
        self.port = port
        self.address = address
        self._pc_mode = False

    @classmethod
    def open(cls, device: str | None = None, address: int = p.DEFAULT_ADDRESS, timeout: float = 2.0) -> Meter:
        import serial

        device = device or find_port()
        if device is None:
            raise p.ProtocolError(
                "No HPCS-330 found. Is it plugged in and set to COM mode (Set. > System set > USB mode)?"
            )
        return cls(serial.Serial(device, p.BAUD, timeout=timeout), address)

    def __enter__(self) -> Meter:
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    def close(self) -> None:
        try:
            if self._pc_mode:
                self.stop()
        finally:
            self.port.close()

    def _send(self, command: int, *payload: int, reply_len: int) -> bytes:
        self.port.reset_input_buffer()
        self.port.write(p.request(self.address, command, *payload))
        return self.port.read(reply_len)

    def identify(self) -> p.DeviceInfo:
        return p.parse_identify(self._send(p.CMD_IDENTIFY, reply_len=p.IDENTIFY_REPLY_LEN), self.address)

    def enter_pc_mode(self) -> None:
        reply = self._send(p.CMD_PC_MODE, p.PC_MODE_ON, reply_len=p.ACK_REPLY_LEN)
        p.check_header(reply, self.address, p.CMD_PC_MODE, p.ACK_REPLY_LEN)
        self._pc_mode = True

    def stop(self) -> None:
        """Leave PC-test mode. The meter shows "Test Stop!"."""
        reply = self._send(p.CMD_STOP, reply_len=p.ACK_REPLY_LEN)
        p.check_header(reply, self.address, p.CMD_STOP, p.ACK_REPLY_LEN)
        self._pc_mode = False

    def start(self) -> float:
        """Start a reading. Returns the integration time (ms) the meter reports."""
        return p.parse_start(self._send(p.CMD_START, reply_len=p.START_REPLY_LEN), self.address)

    def ready(self) -> bool:
        return p.parse_status(self._send(p.CMD_STATUS, reply_len=p.STATUS_REPLY_LEN), self.address)

    def fetch(self) -> p.Measurement:
        self.port.reset_input_buffer()
        self.port.write(p.request(self.address, p.CMD_FETCH))
        header = self.port.read(4)
        p.check_header(header, self.address, p.CMD_FETCH, 4)
        body = self.port.read(p.fetch_length(header))
        return p.parse_measurement(header + body, self.address)

    def measure(self, timeout: float = 10.0, poll_interval: float = 0.05) -> p.Measurement:
        """Take one reading and return it. Auto-exposure is done by the meter."""
        if not self._pc_mode:
            self.enter_pc_mode()
            time.sleep(0.1)
        self.start()
        deadline = time.monotonic() + timeout
        while not self.ready():
            if time.monotonic() > deadline:
                raise TimeoutError(f"reading not ready after {timeout} s")
            time.sleep(poll_interval)
        return self.fetch()

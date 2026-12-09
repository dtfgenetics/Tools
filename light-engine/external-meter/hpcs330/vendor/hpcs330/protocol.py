"""Wire format of the Hopoo HPCS-330 serial protocol.

Every request is ``[address, command, *payload]``. Every reply starts with
``[address, command]``. See docs/protocol.md for the full description.
"""

from __future__ import annotations

import struct
from dataclasses import dataclass, field

DEFAULT_ADDRESS = 0x8C
ALT_ADDRESS = 0x25  # The vendor app tries this when 0x8C does not answer.
BAUD = 115200
USB_VID = 0x0483  # STMicroelectronics
USB_PIDS = (0x5740, 0x5741)

# Commands confirmed on a real HPCS-330P.
CMD_IDENTIFY = 0x00
CMD_STATUS = 0x03
CMD_START = 0x05
CMD_PC_MODE = 0x0E
CMD_FETCH = 0x13
CMD_STOP = 0x25

PC_MODE_ON = 0x02

IDENTIFY_REPLY_LEN = 16
START_REPLY_LEN = 7
STATUS_REPLY_LEN = 9
ACK_REPLY_LEN = 2

SPECTRUM_OFFSET = 308


class ProtocolError(Exception):
    """The meter sent something we did not expect."""


@dataclass(frozen=True)
class DeviceInfo:
    model: str
    serial: int  # Last 4 bytes of the identify reply, little-endian. Meaning not confirmed.
    address: int


@dataclass(frozen=True)
class Measurement:
    """One reading. Field names follow the meter's screen."""

    model: str
    illuminance_lx: float
    footcandles: float
    cct_k: float
    peak_nm: float
    par_uw_cm2: float
    ppfd: float  # umol/m2/s, 400-700 nm
    ppfd_uv: float
    ppfd_blue: float
    ppfd_green: float
    ppfd_red: float
    ppfd_far_red: float
    ppfd_ir: float
    kppfv: float  # umol/s/klm
    erb_ratio: float
    ra: float
    ri: tuple[float, ...]  # R1..R15
    integration_ms: float
    wavelengths_nm: tuple[float, ...]
    spectrum: tuple[float, ...]  # mW/m2/nm (divide by 10 for uW/cm2/nm, as on the screen)
    # Not yet checked against the meter's screen; see docs/protocol.md.
    unconfirmed: dict[str, float] = field(default_factory=dict)
    raw: bytes = field(default=b"", repr=False)

    @property
    def spectrum_uw_cm2_nm(self) -> tuple[float, ...]:
        return tuple(v / 10 for v in self.spectrum)


def request(address: int, command: int, *payload: int) -> bytes:
    return bytes([address, command, *payload])


def check_header(reply: bytes, address: int, command: int, length: int | None = None) -> None:
    if len(reply) < 2:
        raise ProtocolError(f"command 0x{command:02X}: no reply (got {reply.hex(' ') or 'nothing'})")
    if reply[0] != address or reply[1] != command:
        raise ProtocolError(f"command 0x{command:02X}: unexpected reply {reply[:16].hex(' ')}")
    if length is not None and len(reply) != length:
        raise ProtocolError(f"command 0x{command:02X}: expected {length} bytes, got {len(reply)}")


def parse_identify(reply: bytes, address: int) -> DeviceInfo:
    check_header(reply, address, CMD_IDENTIFY, IDENTIFY_REPLY_LEN)
    model = reply[2:12].split(b"\0", 1)[0].decode("ascii", "replace")
    serial = struct.unpack_from("<I", reply, 12)[0]
    return DeviceInfo(model=model, serial=serial, address=address)


def parse_start(reply: bytes, address: int) -> float:
    """Returns the integration time the meter reports, in ms."""
    check_header(reply, address, CMD_START, START_REPLY_LEN)
    return struct.unpack_from("<I", reply, 2)[0] / 1000


def parse_status(reply: bytes, address: int) -> bool:
    """True when a reading is ready to fetch."""
    check_header(reply, address, CMD_STATUS, STATUS_REPLY_LEN)
    return reply[3] == 1


def fetch_length(header: bytes) -> int:
    """Number of bytes that follow the 4-byte header of a fetch reply."""
    return (header[2] << 8) | header[3]


def parse_measurement(reply: bytes, address: int) -> Measurement:
    check_header(reply, address, CMD_FETCH)
    if len(reply) != 4 + fetch_length(reply):
        raise ProtocolError(f"fetch: length field says {fetch_length(reply)}, got {len(reply) - 4}")
    if len(reply) < SPECTRUM_OFFSET + 8:
        raise ProtocolError(f"fetch: reply too short ({len(reply)} bytes)")

    def f(offset: int) -> float:
        return struct.unpack_from("<f", reply, offset)[0]

    start_nm, end_nm = struct.unpack_from("<2f", reply, len(reply) - 8)
    count = int(round(end_nm - start_nm)) + 1
    if not 1 < count <= (len(reply) - 8 - SPECTRUM_OFFSET) // 4:
        raise ProtocolError(f"fetch: bad wavelength range {start_nm}-{end_nm}")
    spectrum = struct.unpack_from(f"<{count}f", reply, SPECTRUM_OFFSET)

    return Measurement(
        model=reply[4:14].split(b"\0", 1)[0].decode("ascii", "replace"),
        par_uw_cm2=f(40) * 1000,
        ppfd=f(44),
        ppfd_uv=f(48),
        ppfd_blue=f(52),
        ppfd_green=f(56),
        ppfd_red=f(60),
        ppfd_far_red=f(64),
        ppfd_ir=f(68),
        kppfv=f(72),
        erb_ratio=f(76),
        illuminance_lx=f(100),
        footcandles=f(104),
        cct_k=f(108),
        ra=f(144),
        ri=tuple(f(148 + 4 * i) for i in range(15)),
        peak_nm=f(228),
        integration_ms=f(272),
        wavelengths_nm=tuple(start_nm + i for i in range(count)),
        spectrum=spectrum,
        unconfirmed={
            "duv": f(112),
            "x": f(116),
            "y": f(120),
            "u": f(124),
            "v": f(128),
            "u_prime": f(132),
            "v_prime": f(136),
            "red_ratio_pct": f(240),
            "green_ratio_pct": f(244),
            "blue_ratio_pct": f(248),
        },
        raw=bytes(reply),
    )

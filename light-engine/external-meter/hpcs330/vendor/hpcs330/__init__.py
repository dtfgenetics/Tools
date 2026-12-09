"""Read Hopoo HPCS-330 handheld spectrometers over USB."""

from .meter import Meter, find_port
from .protocol import DeviceInfo, Measurement, ProtocolError

__version__ = "0.1.0"
__all__ = ["DeviceInfo", "Measurement", "Meter", "ProtocolError", "find_port"]

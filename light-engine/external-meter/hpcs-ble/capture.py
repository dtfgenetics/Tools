"""Experimental HPCS-310/330 BLE spectrum adapter.
Protocol framing adapted from madcook1/hpcs310-ble, MIT, commit
02103ab2856d6e0330bfb522d9d471cceb24571c. See LICENSE.upstream.
Only the measurement protocol and spectral tail are used; no metric tables.
"""
import argparse
import asyncio
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

SERVICE_UUID = "0000ffe0-0000-1000-8000-00805f9b34fb"
CHAR_UUID = "0000ffe1-0000-1000-8000-00805f9b34fb"
CMD_INFO = bytes([0x8C, 0xEE])
CMD_INTEG = bytes([0x8C, 0x05])
CMD_START = bytes([0x8C, 0x0E, 0x01])
CMD_STATE = bytes([0x8C, 0x03])
CMD_RESULT = bytes([0x8C, 0x13, 0x31])
CMD_STOP = bytes([0x8C, 0x25])
N_SPECTRUM = 671
RESULT_TAIL = N_SPECTRUM * 4 + 8
MIN_FRAME = 40 + RESULT_TAIL
MAX_FRAME = 8192

def decode_spectrum(frame):
    if not isinstance(frame, bytes) or not MIN_FRAME <= len(frame) <= MAX_FRAME:
        raise ValueError("Invalid frame size")
    if frame[:2] != bytes([0x8C, 0x13]) or struct.unpack_from(">H", frame, 2)[0] + 4 != len(frame):
        raise ValueError("Invalid result header or length")
    start, end = struct.unpack_from("<2f", frame, len(frame) - 8)
    if not (math.isfinite(start) and math.isfinite(end) and 200 <= start < end <= 1100):
        raise ValueError("Invalid wavelength range")
    if start != int(start) or end != int(end):
        raise ValueError("Unsupported nonintegral wavelength grid")
    count = int(end - start) + 1
    if not 2 <= count <= N_SPECTRUM:
        raise ValueError("Invalid spectral point count")
    values = struct.unpack_from("<%df" % N_SPECTRUM, frame, len(frame) - RESULT_TAIL)[:count]
    if any(not math.isfinite(v) or v < 0 for v in values):
        raise ValueError("Negative or nonfinite spectral irradiance")
    return {
        "schema": "thc-light-ble-spectrum@1",
        "status": "instrument-reported-not-certified",
        "source": "hpcs-ble-result-frame",
        "frameSha256": hashlib.sha256(frame).hexdigest(),
        "units": "W/m2/nm",
        # 1 microwatt per square centimeter = 0.01 watt per square meter.
        "samples": [{"nm": int(start)+i, "wattsPerM2PerNm": v * .01} for i,v in enumerate(values)],
    }

class Receiver:
    def __init__(self):
        self.queue = asyncio.Queue(maxsize=512)
        self.overflow = False
    def notify(self, _, data):
        if not data or len(data) > 512 or self.queue.full():
            self.overflow = True
            return
        self.queue.put_nowait(bytes(data))
    def reset(self):
        if self.overflow:
            raise ValueError("BLE notification overflow")
        while not self.queue.empty():
            self.queue.get_nowait()
    async def read(self, deadline, idle=4.0):
        if self.overflow:
            raise ValueError("BLE notification overflow")
        remaining = deadline - asyncio.get_running_loop().time()
        if remaining <= 0:
            raise TimeoutError("BLE deadline reached")
        data = await asyncio.wait_for(self.queue.get(), min(remaining, idle))
        if self.overflow:
            raise ValueError("BLE notification overflow")
        return data

async def wait_ack(rx, prefixes, timeout=3.0):
    deadline = asyncio.get_running_loop().time() + timeout
    while True:
        part = await rx.read(deadline, timeout)
        if any(part.startswith(prefix) for prefix in prefixes):
            return part

async def assemble(rx, timeout=30.0):
    deadline = asyncio.get_running_loop().time() + timeout
    frame = bytearray()
    total = None
    while total is None or len(frame) < total:
        part = await rx.read(deadline)
        if not frame and not part.startswith(bytes([0x8C])):
            continue
        frame.extend(part)
        if len(frame) >= 2 and frame[:2] != bytes([0x8C, 0x13]):
            raise ValueError("Unexpected BLE result header")
        if total is None and len(frame) >= 4:
            total = struct.unpack_from(">H", frame, 2)[0] + 4
            if not MIN_FRAME <= total <= MAX_FRAME:
                raise ValueError("Invalid announced BLE frame length")
        if len(frame) > MAX_FRAME or (total is not None and len(frame) > total):
            raise ValueError("Excess BLE result bytes")
    return bytes(frame)

async def acquire(client, rx):
    async def send(command):
        await asyncio.wait_for(client.write_gatt_char(CHAR_UUID, command, response=False), 5.0)
    # Do not start or stop sampling until model identity is screened.
    rx.reset()
    await send(CMD_INFO)
    info = await wait_ack(rx, (bytes([0x8C,0xEE]), bytes([0x8C,0x00])))
    if len(info) < 12:
        raise ValueError("Missing HPCS identity")
    model = info[2:12].split(bytes([0]),1)[0].decode("ascii").upper().replace("-", "")
    if model not in ("HPCS310P", "HPCS330P"):
        raise ValueError("Only HPCS-310P/330P are candidates for this adapter")
    started = False
    try:
        rx.reset()
        await send(CMD_INTEG)
        integration = await wait_ack(rx, (bytes([0x8C,0x05]),))
        if len(integration)<6 or struct.unpack_from("<I",integration,2)[0]==0:
            raise ValueError("Missing integration time")
        rx.reset()
        started = True
        await send(CMD_START)
        await wait_ack(rx, (bytes([0x8C,0x0E]),))
        deadline = asyncio.get_running_loop().time()+30.0
        while True:
            remaining=deadline-asyncio.get_running_loop().time()
            if remaining<=0:
                raise TimeoutError("Instrument never ready")
            rx.reset()
            await asyncio.wait_for(send(CMD_STATE), remaining)
            state=await wait_ack(rx,(bytes([0x8C,0x03]),),min(remaining,3.0))
            if len(state)<4:
                raise ValueError("Invalid sample state")
            if state[3]==1:
                break
            await asyncio.sleep(.1)
        rx.reset()
        await send(CMD_RESULT)
        result=decode_spectrum(await assemble(rx))
        result["instrument"]=model
        result["integrationMs"]=struct.unpack_from("<I",integration,2)[0]/1000
        return result
    finally:
        if started:
            try:
                await asyncio.shield(send(CMD_STOP))
            except Exception:
                pass

async def capture(address):
    from bleak import BleakClient
    rx=Receiver()
    async with BleakClient(address, timeout=20.0) as client:
        service=client.services.get_service(SERVICE_UUID)
        characteristic=None if service is None else service.get_characteristic(CHAR_UUID)
        if characteristic is None or not {"notify","write-without-response"}.issubset(characteristic.properties):
            raise ValueError("Required HPCS BLE service/characteristic unavailable")
        await client.start_notify(characteristic, rx.notify)
        try:
            return await acquire(client,rx)
        finally:
            await client.stop_notify(characteristic)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--address",help="Explicit user-selected BLE device address")
    group.add_argument("--frame",type=Path,help="Offline binary result frame")
    args=parser.parse_args()
    try:
        if args.frame:
            with args.frame.open("rb") as f:
                result=decode_spectrum(f.read(MAX_FRAME+1))
        else:
            result=asyncio.run(capture(args.address))
        print(json.dumps(result,allow_nan=False))
    except Exception as exc:
        print("HPCS BLE measurement rejected: "+str(exc),file=sys.stderr)
        return 1
    return 0

if __name__=="__main__":
    raise SystemExit(main())

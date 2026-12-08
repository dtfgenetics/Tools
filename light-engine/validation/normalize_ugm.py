"""Normalize the pinned UGM workbook using exact record identity, not row order."""
import argparse
import datetime as dt
import json
import math
import pathlib
import openpyxl
from openpyxl.utils.datetime import from_excel
from acquire import SOURCE, verify

WAVELENGTHS = (410, 435, 460, 485, 510, 535, 560, 585, 610, 645, 680)
KEYS = ("record_id", "datetime", "date", "day_index", "time_hhmm", "scenario", "lamp_status")
CHANNELS = tuple(f"sp_{w}" for w in WAVELENGTHS)

def require(ok, message):
    if not ok:
        raise ValueError(message)

def numeric(value, label):
    require(type(value) in (int, float) and math.isfinite(value), "Invalid number: " + label)
    return value

def integer(value, label):
    n = numeric(value, label)
    require(n == int(n), "Noninteger: " + label)
    return int(n)

def as_datetime(value, epoch):
    if type(value) in (int, float):
        value = from_excel(numeric(value, "datetime"), epoch)
    require(isinstance(value, dt.datetime) and value.tzinfo is None, "Invalid datetime")
    return value

def as_date(value, epoch):
    if type(value) in (int, float):
        value = from_excel(numeric(value, "date"), epoch)
    if isinstance(value, dt.datetime):
        require(value.time() == dt.time(0), "Date must be midnight")
        value = value.date()
    require(isinstance(value, dt.date), "Invalid date")
    return value

def read_sheet(sheet, required, epoch, expected_rows):
    rows = iter(sheet.iter_rows(values_only=True))
    headers = tuple(next(rows))
    require(all(isinstance(h, str) and h for h in headers) and len(set(headers)) == len(headers), "Invalid headers")
    require(set(required).issubset(headers), "Missing required headers: " + sheet.title)
    indices = {h: headers.index(h) for h in required}
    result = {}
    for row in rows:
        require(len(row) == len(headers), "Incomplete row")
        require(len(result) < expected_rows, "Too many source rows")
        r = {h: row[i] for h, i in indices.items()}
        rid = integer(r["record_id"], "record_id")
        require(1 <= rid <= expected_rows and rid not in result, "Duplicate or invalid record ID")
        stamp = as_datetime(r["datetime"], epoch)
        date = as_date(r["date"], epoch)
        require(stamp.date() == date and stamp.second == 0 and stamp.microsecond == 0, "Date/time mismatch")
        minute = stamp.hour * 60 + stamp.minute
        require(r["time_hhmm"] == stamp.strftime("%H:%M") and minute % 10 == 0, "Clock mismatch")
        cycle = integer(r["day_index"], "day_index")
        require(1 <= cycle <= expected_rows // 144, "Invalid cycle")
        lamp = integer(r["lamp_status"], "lamp_status")
        require(lamp in (0, 1), "Invalid lamp status")
        scenario = r["scenario"]
        require(isinstance(scenario, str) and bool(scenario.strip()), "Invalid scenario")
        r["_identity"] = (stamp, date, cycle, minute, lamp, scenario)
        result[rid] = r
    require(len(result) == expected_rows, "Unexpected row count")
    return result

def normalize_workbook(workbook, expected_cycles=25):
    require(1 <= expected_cycles <= 25, "Invalid expected cycle count")
    expected_rows = expected_cycles * 144
    sensor = read_sheet(workbook["25d_Sensor"], KEYS + ("minute_of_day", "PPFD_reference") + CHANNELS, workbook.epoch, expected_rows)
    reference = read_sheet(workbook["25d_Reference"], KEYS + ("PPFD_reference",), workbook.epoch, expected_rows)
    require(sensor.keys() == reference.keys(), "Record IDs differ")
    points = []
    cycle_dates = {}
    positions = set()
    for rid in sorted(sensor):
        s, r = sensor[rid], reference[rid]
        require(s["_identity"] == r["_identity"], "Sensor/reference identity mismatch")
        stamp, date, cycle, minute, lamp, scenario = s["_identity"]
        require(integer(s["minute_of_day"], "minute_of_day") == minute, "Minute-of-day mismatch")
        require((cycle, minute) not in positions, "Duplicate cycle position")
        positions.add((cycle, minute))
        if cycle in cycle_dates:
            require(cycle_dates[cycle] == (date, scenario), "Cycle date or scenario changed")
        else:
            cycle_dates[cycle] = (date, scenario)
        target = numeric(r["PPFD_reference"], "reference PPFD")
        duplicate = numeric(s["PPFD_reference"], "sensor reference copy")
        require(0 <= target <= 1e6 and math.isclose(target, duplicate, rel_tol=1e-12, abs_tol=1e-9), "Reference mismatch")
        values = [numeric(s[c], c) for c in CHANNELS]
        require(all(abs(v) <= 1e12 for v in values), "Channel out of range")
        points.append({"cycle": cycle, "elapsedSeconds": minute * 60, "lampOn": bool(lamp),
                       "referencePPFD": target, "channels": values})
    require(set(cycle_dates) == set(range(1, expected_cycles + 1)), "Missing cycles")
    first = cycle_dates[1][0]
    require(all(cycle_dates[i][0] == first + dt.timedelta(days=i-1) for i in cycle_dates), "Nonconsecutive cycle dates")
    require(positions == {(c, m) for c in range(1, expected_cycles+1) for m in range(0, 1440, 10)}, "Incomplete time grid")
    points.sort(key=lambda p: (p["cycle"], p["elapsedSeconds"]))
    return points

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=pathlib.Path, required=True)
    parser.add_argument("--output", type=pathlib.Path, required=True)
    args = parser.parse_args()
    for spec in SOURCE["files"]:
        verify(args.cache / spec["name"], spec)
    book = openpyxl.load_workbook(args.cache / SOURCE["files"][0]["name"], read_only=True, data_only=True, keep_links=False)
    try:
        points = normalize_workbook(book)
    finally:
        book.close()
    args.output.write_text(json.dumps(points, allow_nan=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps({"sourceId": SOURCE["id"], "checksumVerified": True, "pairedRows": len(points),
                      "cycles": 25, "sourcePredictionColumnsUsed": False}))

if __name__ == "__main__":
    main()

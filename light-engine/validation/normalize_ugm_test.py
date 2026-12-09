import datetime as dt
import unittest
from openpyxl import Workbook
from openpyxl.utils.datetime import to_excel
from normalize_ugm import KEYS, CHANNELS, normalize_workbook

def fixture():
    book = Workbook()
    s = book.active
    s.title = "25d_Sensor"
    r = book.create_sheet("25d_Reference")
    s.append(KEYS + ("minute_of_day", "PPFD_reference") + CHANNELS + ("PPFD_sensor_calibrated",))
    r.append(KEYS + ("PPFD_reference",))
    for i in range(144):
        stamp = dt.datetime(2025, 1, 1) + dt.timedelta(minutes=10*i)
        on = int(24 <= i < 96)
        identity = (i+1, to_excel(stamp), to_excel(stamp.date()), 1, stamp.strftime("%H:%M"), "constant", on)
        s.append(identity + (i*10, 100*on) + (10+on,)*11 + (999999,))
    # Reference rows intentionally reversed: the join cannot depend on row order.
    for i in reversed(range(144)):
        stamp = dt.datetime(2025, 1, 1) + dt.timedelta(minutes=10*i)
        on = int(24 <= i < 96)
        r.append((i+1, stamp, stamp.date(), 1, stamp.strftime("%H:%M"), "constant", on, 100*on))
    return book

class NormalizeTests(unittest.TestCase):
    def test_join(self):
        b = fixture()
        points = normalize_workbook(b, 1)
        self.assertEqual(len(points), 144)
        self.assertEqual(points[24], {"cycle":1,"elapsedSeconds":14400,"lampOn":True,"referencePPFD":100,"channels":[11]*11})
        self.assertEqual(points[-1]["elapsedSeconds"], 85800)
        self.assertEqual(points[0]["referencePPFD"], 0)

    def test_reject_bad_sources(self):
        for sheet, cell, value in [
            ("25d_Sensor","A3",1), ("25d_Reference","H2",123),
            ("25d_Sensor","H2",10), ("25d_Sensor","J2","NaN"),
            ("25d_Reference","G2",2), ("25d_Reference","E2","00:00"),
            ("25d_Sensor","J1","unknown")]:
            with self.subTest(sheet=sheet,cell=cell):
                b=fixture()
                b[sheet][cell]=value
                with self.assertRaises(ValueError):
                    normalize_workbook(b,1)

if __name__ == "__main__":
    unittest.main()

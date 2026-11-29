import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from obj_export import write_obj

class ExportTests(unittest.TestCase):
    def test_triangle(self):
        with TemporaryDirectory() as d:
            p=Path(d)/'triangle.obj'
            write_obj(p,[(0,0,0),(1,0,0),(0,1,0)],[(0,1,2)])
            lines=p.read_text().splitlines()
            self.assertEqual(len(lines),10)
            self.assertEqual(lines[-1],'f 1/1/1 2/2/2 3/3/3')
            self.assertEqual(lines[6:9],['vn 0.0000 0.0000 1.0000']*3)
    def test_invalid(self):
        with TemporaryDirectory() as d:
            p=Path(d)/'bad.obj'
            with self.assertRaises(ValueError):
                write_obj(p,[(0,0,0)],[(0,1,2)])
            self.assertFalse(p.exists())

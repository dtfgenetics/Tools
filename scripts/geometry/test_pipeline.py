import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from generate_demo import build_demo
from obj_export import write_obj

class PipelineTests(unittest.TestCase):
    def test_demo(self):
        mesh=build_demo()
        self.assertEqual(mesh,build_demo())
        v,f,t,u=mesh
        self.assertGreater(len(v),300)
        self.assertEqual(len(v),len(t))
        self.assertEqual(len(v),len(u))
        self.assertTrue(all(0<=i<len(v) for face in f for i in face))
        with TemporaryDirectory() as d:
            p=Path(d)/'demo.obj'
            write_obj(p,*mesh)
            lines=p.read_text().splitlines()
            self.assertEqual(sum(line.startswith('f ') for line in lines),len(f))

import unittest
from mesh import catmull_rom, tube, merge, polyline_length, transport_frames
from vector_math import v_dot, v_len

class MeshTests(unittest.TestCase):
    def test_spline_endpoints(self):
        p=[(0,0,0),(0,1,0),(1,2,0)]
        out=catmull_rom(p)
        self.assertEqual(len(out),9)
        self.assertEqual((out[0],out[-1]),(p[0],p[-1]))
    def test_tube(self):
        mesh=tube([(0,0,0),(0,2,0)],1,segments=8,cap_start=True)
        v,f,t,u=mesh
        self.assertEqual((len(v),len(f),len(t),len(u)),(20,32,20,20))
        self.assertTrue(all(0<=i<len(v) for face in f for i in face))
        combined=merge([mesh,mesh])
        self.assertEqual(len(combined[0]),40)
        self.assertTrue(all(i>=20 for face in combined[1][32:] for i in face))
    def test_frames(self):
        for t,n,b in transport_frames([(0,0,0),(1,0,0),(0,1,0)]):
            self.assertAlmostEqual(v_dot(t,n),0)
            self.assertAlmostEqual(v_len(b),1)
    def test_length(self):
        self.assertEqual(polyline_length([(0,0,0),(3,4,0)]),5)

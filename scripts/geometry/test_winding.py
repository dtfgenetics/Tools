import unittest
from mesh import tube
from vector_math import v_cross, v_sub, v_dot

class WindingTests(unittest.TestCase):
    def test_outward(self):
        v,f,_,_=tube([(0,0,0),(0,1,0)],1,segments=8,cap_start=True)
        for j,(a,b,c) in enumerate(f):
            n=v_cross(v_sub(v[b],v[a]),v_sub(v[c],v[a]))
            center=tuple((v[a][i]+v[b][i]+v[c][i])/3 for i in range(3))
            expected=(center[0],0,center[2]) if j<16 else (0,-1 if j<24 else 1,0)
            self.assertGreater(v_dot(n,expected),0)

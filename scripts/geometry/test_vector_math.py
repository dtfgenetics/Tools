import unittest
import math
from vector_math import v_add, v_sub, v_scale, v_dot, v_cross, v_len, v_norm, rotate_about

class VectorMathTests(unittest.TestCase):
    def test_arithmetic(self):
        self.assertEqual(v_add((1,2,3),(4,5,6)), (5,7,9))
        self.assertEqual(v_sub((4,5,6),(1,2,3)), (3,3,3))
        self.assertEqual(v_scale((1,2,3),2), (2,4,6))
    def test_products(self):
        self.assertEqual(v_dot((1,0,0),(0,1,0)),0)
        self.assertEqual(v_cross((1,0,0),(0,1,0)),(0,0,1))
    def test_norm(self):
        self.assertAlmostEqual(v_len(v_norm((3,4,0))),1)
        self.assertEqual(v_norm((0,0,0)),(0,1,0))
    def test_rotation(self):
        for got,want in zip(rotate_about((1,0,0),(0,0,1),math.pi/2),(0,1,0)):
            self.assertAlmostEqual(got,want)

if __name__ == '__main__':
    unittest.main()

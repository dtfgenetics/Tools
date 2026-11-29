"""Generic vector primitives extracted from Rice Atlas; no species model.
Source: https://github.com/agrarian1226/Rice-Atlas/blob/main/generate_fspm_rice.py
Source blob: 19b2675efa0b6991ea0320edb97598ff51fc22d4
See LICENSE.rice-atlas.txt in this directory.
"""
import math

def v_add(a, b): return (a[0]+b[0], a[1]+b[1], a[2]+b[2])
def v_sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def v_scale(a, s): return (a[0]*s, a[1]*s, a[2]*s)
def v_dot(a, b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def v_cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def v_len(a): return math.sqrt(v_dot(a, a))
def v_norm(a):
    l = v_len(a)
    return (0.0, 1.0, 0.0) if l < 1e-9 else v_scale(a, 1.0/l)

def rotate_about(v, axis, angle):
    """Rodrigues rotation of v about unit axis."""
    c, s = math.cos(angle), math.sin(angle)
    return v_add(v_add(v_scale(v, c), v_scale(v_cross(axis, v), s)),
                 v_scale(axis, v_dot(axis, v)*(1-c)))


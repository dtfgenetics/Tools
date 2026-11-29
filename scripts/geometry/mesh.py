"""Generic mesh primitives from Rice Atlas, blob 19b2675efa0b6991ea0320edb97598ff51fc22d4. See LICENSE.rice-atlas.txt. Frame rotation uses atan2 for obtuse bends."""
import math
from vector_math import v_add, v_sub, v_scale, v_dot, v_cross, v_len, v_norm, rotate_about

def catmull_rom(points, subdivisions=4):
    """Smooth a polyline with Catmull-Rom interpolation."""
    if len(points) < 3 or subdivisions <= 1:
        return list(points)
    pts = [points[0]] + list(points) + [points[-1]]
    out = []
    for i in range(len(pts)-3):
        p0, p1, p2, p3 = pts[i], pts[i+1], pts[i+2], pts[i+3]
        for j in range(subdivisions):
            t = j/subdivisions
            t2, t3 = t*t, t*t*t
            out.append(tuple(
                0.5*((2*p1[k]) + (-p0[k]+p2[k])*t + (2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2
                     + (-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3) for k in range(3)))
    out.append(points[-1])
    return out

def transport_frames(points):
    """Parallel-transport frames along a polyline: (tangent, normal, binormal)."""
    tangents = []
    for i in range(len(points)):
        if i == 0:
            t = v_sub(points[1], points[0])
        elif i == len(points)-1:
            t = v_sub(points[-1], points[-2])
        else:
            t = v_sub(points[i+1], points[i-1])
        tangents.append(v_norm(t))
    up = (0.0, 1.0, 0.0) if abs(tangents[0][1]) < 0.95 else (1.0, 0.0, 0.0)
    n = v_norm(v_cross(tangents[0], up))
    frames = []
    for i, t in enumerate(tangents):
        if i > 0:
            axis = v_cross(tangents[i-1], t)
            l = v_len(axis)
            if l > 1e-9:
                n = rotate_about(n, v_scale(axis, 1.0/l), math.atan2(l, v_dot(tangents[i-1], t)))
        n = v_norm(v_sub(n, v_scale(t, v_dot(n, t))))
        frames.append((t, n, v_norm(v_cross(t, n))))
    return frames

# ------------------------------------------------------------- mesh building
# Meshes are (vertices, faces, tints, uvs) tuples. A tint is a per-vertex RGB
# multiplier in [0, 2] applied on top of the organ color in the shader; uvs
# map the detail textures (striations, veins, papillae).
WHITE = (1.0, 1.0, 1.0)

def tube(points, radii, segments=10, cap_start=False, cap_end=True, tint_fn=None, v_scale_mm=30.0):
    """Sweep a circle of per-point radius along a polyline. Outward winding.

    Rings carry segments+1 columns so the texture seam is clean; v advances
    with real arc length so striations don't stretch.
    """
    frames = transport_frames(points)
    verts, faces, tints, uvs = [], [], [], []
    n_rings = len(points)
    cols = segments+1
    arc = 0.0
    for i, p in enumerate(points):
        _, n, b = frames[i]
        if i > 0:
            arc += v_len(v_sub(points[i], points[i-1]))
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        t = tint_fn(i, n_rings) if tint_fn else WHITE
        vv = arc/v_scale_mm
        for s in range(cols):
            a = 2*math.pi*s/segments
            verts.append(v_add(p, v_add(v_scale(n, r*math.cos(a)), v_scale(b, r*math.sin(a)))))
            tints.append(t)
            uvs.append((s/segments, vv))
    for i in range(len(points)-1):
        for s in range(segments):
            p1, p2 = i*cols+s, i*cols+s+1
            p3, p4 = (i+1)*cols+s, (i+1)*cols+s+1
            faces.append((p1, p3, p2))
            faces.append((p2, p3, p4))
    if cap_start:
        c = len(verts); verts.append(points[0]); tints.append(tint_fn(0, n_rings) if tint_fn else WHITE); uvs.append((0.5, 0.0))
        for s in range(segments):
            faces.append((c, s, s+1))
    if cap_end:
        c = len(verts); verts.append(points[-1]); tints.append(tint_fn(n_rings-1, n_rings) if tint_fn else WHITE); uvs.append((0.5, arc/v_scale_mm))
        base = (len(points)-1)*cols
        for s in range(segments):
            faces.append((c, base+s+1, base+s))
    return verts, faces, tints, uvs

def merge(meshes):
    verts, faces, tints, uvs = [], [], [], []
    for mv, mf, mt, mu in meshes:
        base = len(verts)
        verts.extend(mv)
        tints.extend(mt)
        uvs.extend(mu)
        faces.extend(tuple(i+base for i in f) for f in mf)
    return verts, faces, tints, uvs

def polyline_length(points):
    return sum(v_len(v_sub(points[i+1], points[i])) for i in range(len(points)-1))


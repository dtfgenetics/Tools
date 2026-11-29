"""Adapted Rice Atlas OBJ exporter, source blob 19b2675efa0b6991ea0320edb97598ff51fc22d4. See LICENSE.rice-atlas.txt."""
from vector_math import v_add, v_sub, v_cross, v_len
WHITE = (1.0, 1.0, 1.0)

def write_obj(filename, vertices, faces, tints=None, uvs=None):
    if not vertices or any(len(face)!=3 or any(not isinstance(i,int) or i<0 or i>=len(vertices) for i in face) for face in faces):
        raise ValueError('Invalid mesh topology')
    if any(values is not None and len(values)!=len(vertices) for values in (tints,uvs)):
        raise ValueError('Vertex attribute count mismatch')
    with open(filename, "w", encoding="utf-8", newline="\n") as f:
        for i, v in enumerate(vertices):
            t = tints[i] if tints else WHITE
            f.write(f"v {v[0]:.3f} {v[1]:.3f} {v[2]:.3f} {t[0]:.3f} {t[1]:.3f} {t[2]:.3f}\n")
        for i in range(len(vertices)):
            u, vv = uvs[i] if uvs else (0.0, 0.0)
            f.write(f"vt {u:.4f} {vv:.4f}\n")
        normals = [(0.0, 0.0, 0.0)]*len(vertices)
        for face in faces:
            i1, i2, i3 = face
            v1, v2, v3 = vertices[i1], vertices[i2], vertices[i3]
            n = v_cross(v_sub(v2, v1), v_sub(v3, v1))
            for idx in face:
                normals[idx] = v_add(normals[idx], n)
        for n in normals:
            l = v_len(n)
            if l < 1e-12:
                f.write("vn 0 1 0\n")
            else:
                f.write(f"vn {n[0]/l:.4f} {n[1]/l:.4f} {n[2]/l:.4f}\n")
        for face in faces:
            f.write("f " + " ".join(f"{i+1}/{i+1}/{i+1}" for i in face) + "\n")


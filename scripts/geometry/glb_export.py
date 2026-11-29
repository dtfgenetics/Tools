"""Self-contained glTF 2.0 binary export for triangular educational meshes."""
import json
import math
import struct
from pathlib import Path

def write_glb(path, vertices, faces, tints=None, uvs=None):
    if not vertices or not faces or any(len(v)!=3 or not all(math.isfinite(x) for x in v) for v in vertices):
        raise ValueError("Invalid vertices or empty mesh")
    if any(len(f)!=3 or any(type(i) is not int or not 0<=i<len(vertices) for i in f) for f in faces):
        raise ValueError("Invalid triangle indices")
    positions=struct.pack("<"+"f"*3*len(vertices),*(x for v in vertices for x in v))
    coords=list(struct.iter_unpack("<fff",positions))
    indices=struct.pack("<"+"I"*3*len(faces),*(i for f in faces for i in f))
    binary=positions+indices
    doc={"asset":{"version":"2.0","generator":"THC educational geometry"},
         "scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],
         "meshes":[{"primitives":[{"attributes":{"POSITION":0},"indices":1,"mode":4}]}],
         "buffers":[{"byteLength":len(binary)}],
         "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":len(positions),"target":34962},
                        {"buffer":0,"byteOffset":len(positions),"byteLength":len(indices),"target":34963}],
         "accessors":[{"bufferView":0,"componentType":5126,"count":len(vertices),"type":"VEC3",
                       "min":[min(v[k] for v in coords) for k in range(3)],
                       "max":[max(v[k] for v in coords) for k in range(3)]},
                      {"bufferView":1,"componentType":5125,"count":3*len(faces),"type":"SCALAR"}]}
    if tints is not None:
        if len(tints)!=len(vertices) or any(len(c)!=3 or any(not math.isfinite(x) or not 0<=x<=1 for x in c) for c in tints):
            raise ValueError("Invalid RGB vertex colors")
        colors=struct.pack("<"+"f"*3*len(tints),*(x for c in tints for x in c))
        doc["bufferViews"].append({"buffer":0,"byteOffset":len(binary),"byteLength":len(colors),"target":34962})
        doc["accessors"].append({"bufferView":2,"componentType":5126,"count":len(vertices),"type":"VEC3"})
        doc["meshes"][0]["primitives"][0]["attributes"]["COLOR_0"]=2
        binary+=colors
    if uvs is not None:
        if len(uvs)!=len(vertices) or any(len(uv)!=2 or not all(math.isfinite(x) for x in uv) for uv in uvs):
            raise ValueError("Invalid texture coordinates")
        texture=struct.pack("<"+"f"*2*len(uvs),*(x for uv in uvs for x in uv))
        view=len(doc["bufferViews"])
        accessor=len(doc["accessors"])
        doc["bufferViews"].append({"buffer":0,"byteOffset":len(binary),"byteLength":len(texture),"target":34962})
        doc["accessors"].append({"bufferView":view,"componentType":5126,"count":len(vertices),"type":"VEC2"})
        doc["meshes"][0]["primitives"][0]["attributes"]["TEXCOORD_0"]=accessor
        binary+=texture
    normals=[[0.0,0.0,0.0] for _ in vertices]
    for a,b,c in faces:
        u=[coords[b][k]-coords[a][k] for k in range(3)]
        v=[coords[c][k]-coords[a][k] for k in range(3)]
        n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
        for i in (a,b,c):
            for k in range(3):
                normals[i][k]+=n[k]
    unit=[]
    for n in normals:
        length=math.hypot(*n)
        unit.extend(x/length for x in n) if length else unit.extend((0.0,1.0,0.0))
    data=struct.pack("<"+"f"*len(unit),*unit)
    view=len(doc["bufferViews"])
    accessor=len(doc["accessors"])
    doc["bufferViews"].append({"buffer":0,"byteOffset":len(binary),"byteLength":len(data),"target":34962})
    doc["accessors"].append({"bufferView":view,"componentType":5126,"count":len(vertices),"type":"VEC3"})
    doc["meshes"][0]["primitives"][0]["attributes"]["NORMAL"]=accessor
    binary+=data
    doc["buffers"][0]["byteLength"]=len(binary)
    meta=json.dumps(doc,separators=(",",":")).encode()
    meta+=b" "*(-len(meta)%4)
    binary+=b"\0"*(-len(binary)%4)
    chunks=struct.pack("<I4s",len(meta),b"JSON")+meta+struct.pack("<I4s",len(binary),b"BIN\0")+binary
    Path(path).write_bytes(struct.pack("<4sII",b"glTF",2,12+len(chunks))+chunks)

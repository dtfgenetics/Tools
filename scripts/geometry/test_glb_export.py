import json
import struct
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from glb_export import write_glb
from mesh import tube

class GLBTests(unittest.TestCase):
    def test_tube(self):
        mesh=tube([(0,0,0),(0,1,0)],.1,segments=8)
        with TemporaryDirectory() as d:
            p=Path(d)/"tube.glb"
            write_glb(p,*mesh)
            data=p.read_bytes()
            self.assertEqual(struct.unpack_from("<4sII",data),(b"glTF",2,len(data)))
            size,kind=struct.unpack_from("<I4s",data,12)
            self.assertEqual(kind,b"JSON")
            doc=json.loads(data[20:20+size])
            self.assertEqual(doc["meshes"][0]["primitives"][0]["attributes"]["COLOR_0"],2)
            self.assertEqual(doc["accessors"][2]["count"],len(mesh[0]))
            uv=doc["meshes"][0]["primitives"][0]["attributes"]["TEXCOORD_0"]
            self.assertEqual(doc["accessors"][uv]["type"],"VEC2")
            self.assertEqual(doc["accessors"][uv]["count"],len(mesh[0]))
            self.assertEqual(doc["accessors"][0]["count"],len(mesh[0]))
            self.assertEqual(doc["accessors"][1]["count"],3*len(mesh[1]))
            self.assertEqual(struct.unpack_from("<I4s",data,20+size)[1],b"BIN\0")
    def test_invalid(self):
        with TemporaryDirectory() as d:
            p=Path(d)/"bad.glb"
            with self.assertRaises(ValueError):
                write_glb(p,[(0,0,0)],[(0,1,2)])
            self.assertFalse(p.exists())

    def test_normal_direction(self):
        with TemporaryDirectory() as d:
            p=Path(d)/"triangle.glb"
            write_glb(p,[(0,0,0),(1,0,0),(0,1,0)],[(0,1,2)])
            data=p.read_bytes()
            size=struct.unpack_from("<I",data,12)[0]
            doc=json.loads(data[20:20+size])
            a=doc["accessors"][doc["meshes"][0]["primitives"][0]["attributes"]["NORMAL"]]
            view=doc["bufferViews"][a["bufferView"]]
            self.assertEqual(struct.unpack_from("<9f",data,28+size+view["byteOffset"]),(0.,0.,1.)*3)

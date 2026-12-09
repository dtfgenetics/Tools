import hashlib
import json
import pathlib
root=pathlib.Path(__file__).resolve().parent
source=json.loads((root/"upstream.json").read_text())
for name, expected in source["gitBlobs"].items():
    b=(root/name).read_bytes()
    actual=hashlib.sha1(f"blob {len(b)}\0".encode()+b).hexdigest()
    if actual!=expected:
        raise SystemExit("Upstream blob mismatch: "+name)
print("All pinned Sekonic upstream blobs verified")

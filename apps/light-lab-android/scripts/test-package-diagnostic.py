import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("pack", Path(__file__).with_name("package-diagnostic.py"))
pack = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pack)


class PackageTest(unittest.TestCase):
    def test_manifest_and_rejections(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            apk = root / "sample.apk"
            apk.write_bytes(b"synthetic fixture only")
            revision = "a" * 40
            app = "com.dtfgenetics.lightlab.diagnostics"
            out = root / "out"
            manifest = pack.package(apk, out, revision, "0.10.0-diagnostics", app)
            self.assertEqual(manifest["sourceCommit"], revision)
            self.assertEqual(manifest["sha256"], hashlib.sha256(apk.read_bytes()).hexdigest())
            self.assertEqual(manifest["bytes"], apk.stat().st_size)
            self.assertEqual(json.loads((out / "manifest.json").read_text()), manifest)
            self.assertEqual((out / manifest["file"]).read_bytes(), apk.read_bytes())
            self.assertEqual((out / "SHA256SUMS").read_text(), manifest["sha256"] + "  " + manifest["file"] + "\n")
            for candidate, sha, version, package_id in [
                (apk, "bad", "0.1", app),
                (apk, revision, "../bad", app),
                (apk, revision, "0.1", "other"),
                (root / "missing.apk", revision, "0.1", app),
            ]:
                with self.assertRaises(ValueError):
                    pack.package(candidate, root / "reject", sha, version, package_id)


if __name__ == "__main__":
    unittest.main()

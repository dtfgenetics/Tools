import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("pack", Path(__file__).with_name("package-unsigned-release.py"))
pack = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pack)
BADGING = "package: name='com.dtfgenetics.lightlab.diagnostics' versionCode='13' versionName='0.13.0-diagnostics'\n"
SHA = "a" * 40


def fixture(path, extra=None):
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("AndroidManifest.xml", b"fixture")
        z.writestr("classes.dex", b"fixture")
        if extra:
            z.writestr(extra, b"fixture")


class Tests(unittest.TestCase):
    def test_pack(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            apk = root / "aligned.apk"
            fixture(apk)
            out = root / "output"
            result = pack.package(apk, out, SHA, BADGING)
            self.assertEqual(result["sourceCommit"], SHA)
            self.assertEqual(result["sha256"], pack.fingerprint(apk))
            self.assertEqual((out / result["file"]).read_bytes(), apk.read_bytes())
            self.assertEqual(json.loads((out / "manifest.json").read_text()), result)
            self.assertEqual((out / "SHA256SUMS").read_text(), result["sha256"] + "  " + result["file"] + "\n")
            self.assertTrue(result["ownerSigningRequired"])
            self.assertFalse(result["publicDistributionApproved"])
            with self.assertRaises(FileExistsError):
                pack.package(apk, out, SHA, BADGING)

    def test_wrong_metadata(self):
        for bad in (BADGING + "application-debuggable\n", BADGING.replace("diagnostics'", "other'"), BADGING.replace("13'", "0'", 1)):
            with self.assertRaises(ValueError):
                pack.inspect_badging(bad)

    def test_signed_v1_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            apk = Path(directory) / "signed.apk"
            fixture(apk, "META-INF/CERT.RSA")
            with self.assertRaisesRegex(ValueError, "signature"):
                pack.inspect_unsigned(apk)

    def test_signing_block_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            apk = Path(directory) / "signed.apk"
            fixture(apk)
            original = apk.read_bytes()
            with zipfile.ZipFile(apk) as z:
                offset = z.start_dir
            # Insert a synthetic magic marker before the central directory,
            # adjusting the EOCD central-directory offset. Not a real signature.
            modified = bytearray(original[:offset] + b"APK Sig Block 42" + original[offset:])
            eocd = modified.rfind(b"PK\x05\x06")
            modified[eocd+16:eocd+20] = (offset+16).to_bytes(4, "little")
            apk.write_bytes(modified)
            with self.assertRaisesRegex(ValueError, "signing block"):
                pack.inspect_unsigned(apk)


if __name__ == "__main__":
    unittest.main()

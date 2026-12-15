import importlib.util
import json
import os
import plistlib
import stat
import struct
import tempfile
import unittest
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("packager", Path(__file__).with_name("package-development.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PackageTests(unittest.TestCase):
    def app(self, root):
        app = root / "LightLab.app"
        app.mkdir()
        (app / "Info.plist").write_bytes(plistlib.dumps(dict(CFBundleIdentifier=module.APP_ID,
            CFBundleExecutable="LightLab", CFBundleSupportedPlatforms=["iPhoneOS"],
            DTPlatformName="iphoneos", CFBundleShortVersionString="0.1.0", MinimumOSVersion="17.0")))
        binary = app / "LightLab"
        binary.write_bytes(struct.pack("<II", 0xFEEDFACF, 0x0100000C) + bytes(64))
        binary.chmod(0o755)
        source_notice = Path(__file__).resolve().parents[3] / "light-engine/ios-signal/LICENSE.canopy"
        (app / "LICENSE.canopy").write_bytes(source_notice.read_bytes())
        return app

    def test_owner_signing_scope_and_byte_integrity(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            app = self.app(root)
            manifest = module.package(app, root / "out", "a" * 40)
            self.assertFalse(manifest["ppfdAccuracyVerified"])
            self.assertFalse(manifest["referenceCalibrationIncluded"])
            with zipfile.ZipFile(root / "out" / manifest["file"]) as archive:
                self.assertEqual(archive.read("Payload/LightLab.app/LightLab"), (app / "LightLab").read_bytes())
                if os.name != "nt":
                    self.assertTrue(archive.getinfo("Payload/LightLab.app/LightLab").external_attr >> 16 & stat.S_IXUSR)
            self.assertEqual(json.loads((root / "out/manifest.json").read_text())["sourceCommit"], "a" * 40)
            with self.assertRaises(FileExistsError):
                module.package(app, root / "out", "a" * 40)

    def test_rejects_simulator_provisioning_and_test_payload(self):
        for change in ("simulator", "provisioning", "test", "cpu", "missing-notice", "changed-notice"):
            with self.subTest(change=change), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                app = self.app(root)
                if change == "simulator":
                    info = plistlib.loads((app / "Info.plist").read_bytes())
                    info["CFBundleSupportedPlatforms"] = ["iPhoneSimulator"]
                    (app / "Info.plist").write_bytes(plistlib.dumps(info))
                elif change == "provisioning":
                    (app / "embedded.mobileprovision").write_text("never publish personal provisioning")
                elif change == "test":
                    (app / "locked-profile.json").write_text("test fixture")
                elif change == "missing-notice":
                    (app / "LICENSE.canopy").unlink()
                elif change == "changed-notice":
                    (app / "LICENSE.canopy").write_text("incomplete notice")
                else:
                    (app / "LightLab").write_bytes(bytes(64))
                with self.assertRaises(ValueError):
                    module.package(app, root / "out", "a" * 40)

    def test_fixed_selection_preserves_default_suite(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "source.xctestrun"
            value = dict(__xctestrun_metadata__=dict(FormatVersion=2),TestConfigurations=[dict(TestTargets=[dict(
                TestBundlePath="__TESTROOT__/THCLightLabPhysicalUITests.xctest", TestHostPath="keep-me")])])
            source.write_bytes(plistlib.dumps(value))
            module.select_fixed_test(source, root / "fixed.xctestrun")
            self.assertEqual(plistlib.loads(source.read_bytes()), value)
            filtered = plistlib.loads((root / "fixed.xctestrun").read_bytes())
            target = filtered["TestConfigurations"][0]["TestTargets"][0]
            self.assertEqual(target["OnlyTestIdentifiers"], [module.FIXED_TEST])
            self.assertEqual(target["TestHostPath"], "keep-me")
            with self.assertRaises(ValueError):
                module.select_fixed_test(root / "fixed.xctestrun", root / "overwrite.xctestrun")

    def test_scheme_without_test_plan_uses_version_one(self):
        target = dict(TestBundlePath="__TESTROOT__/THCLightLabPhysicalUITests.xctest")
        for metadata in ({}, {"__xctestrun_metadata__": {"FormatVersion": 1}}):
            with self.subTest(metadata=metadata), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                data = dict(metadata, THCLightLabPhysicalUITests=dict(target))
                source = root / "source.xctestrun"
                source.write_bytes(plistlib.dumps(data))
                module.select_fixed_test(source, root / "fixed.xctestrun")
                fixed = plistlib.loads((root / "fixed.xctestrun").read_bytes())
                self.assertEqual(module.physical_target(fixed)["OnlyTestIdentifiers"], [module.FIXED_TEST])
                self.assertEqual(plistlib.loads(source.read_bytes()), data)
        for data in (dict(__xctestrun_metadata__=dict(FormatVersion=3)),
                     dict(First=target, Second=target), dict(TestConfigurations=[])):
            with self.assertRaises(ValueError):
                module.physical_target(data)

    def test_cloud_candidate_hash_and_selection_are_bound(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            out = root / "out"
            manifest = module.package(self.app(root), out, "b" * 40)
            path = out / "cloud.zip"
            data = dict(__xctestrun_metadata__=dict(FormatVersion=2),TestConfigurations=[dict(TestTargets=[dict(
                TestBundlePath="__TESTROOT__/THCLightLabPhysicalUITests.xctest",OnlyTestIdentifiers=[module.FIXED_TEST])])])
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("FixedCapture.xctestrun", plistlib.dumps(data))
            module.attach_cloud_test(path, out)
            self.assertEqual(json.loads((out / "manifest.json").read_text())["testSelection"], module.FIXED_TEST)
            (out / manifest["file"]).write_bytes(b"altered")
            with self.assertRaises(ValueError):
                module.attach_cloud_test(path, out)


if __name__ == "__main__":
    unittest.main()

import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location("verify",Path(__file__).with_name("verify-owner-release.py"))
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
CERT="a"*64
BADGING="package: name='com.dtfgenetics.lightlab.diagnostics' versionCode='13' versionName='0.13.0-diagnostics'\n"
SIGNATURE="Verified using v2 scheme (APK Signature Scheme v2): true\nSigner #1 certificate SHA-256 digest: "+CERT+"\n"

class MetadataTest(unittest.TestCase):
    def test_owner_signed(self):
        self.assertEqual(module.verify_metadata(BADGING,SIGNATURE,CERT)["versionCode"],13)

    def test_wrong_certificate(self):
        with self.assertRaises(ValueError):
            module.verify_metadata(BADGING,SIGNATURE,"b"*64)

    def test_debuggable(self):
        with self.assertRaises(ValueError):
            module.verify_metadata(BADGING+"application-debuggable\n",SIGNATURE,CERT)

    def test_wrong_package(self):
        with self.assertRaises(ValueError):
            module.verify_metadata(BADGING.replace("diagnostics'","other'",1),SIGNATURE,CERT)

    def test_multiple_signers(self):
        with self.assertRaises(ValueError):
            module.verify_metadata(BADGING,SIGNATURE+"Signer #2 certificate SHA-256 digest: "+CERT+"\n",CERT)

    def test_no_modern_signature(self):
        with self.assertRaises(ValueError):
            module.verify_metadata(BADGING,SIGNATURE.replace("true","false"),CERT)

if __name__=="__main__":
    unittest.main()

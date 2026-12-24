"""Verify the portable client patch against the v1.0 full catalog without a media library."""
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "release"))
from build import ROOT, content_bytes, edition_catalog
from build_full_patch import build


class FullPatchTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.app = root / "app"
        self.app.mkdir()
        (root / "启动大厅.cmd").touch()
        (self.app / "art").mkdir()
        (self.app / "art/sample").write_bytes(b"untouched")
        (self.app / "main.cjs").write_bytes(b"original")
        (self.app / "package.json").write_bytes(content_bytes(dict(name="doro-desktop", version="1.0")))
        original = subprocess.check_output(["git", "-C", str(ROOT), "show", "v1.0:app/catalog.json"])
        (self.app / "catalog.json").write_bytes(content_bytes(edition_catalog(json.loads(original), "full")))
        build(root / "patch.zip", "v1.0.1")
        with zipfile.ZipFile(root / "patch.zip") as z:
            z.extractall(root)
        self.patch, = root.glob("Doro-Update-*")

    def snapshot(self):
        return {p.relative_to(self.app).as_posix(): p.read_bytes() for p in self.app.rglob("*") if p.is_file()}

    def run_patch(self, action="Update", success=True):
        result = subprocess.run(["node", str(self.patch / "patch.cjs"), action], capture_output=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)

    def test_patch_and_restore(self):
        before = self.snapshot()
        self.run_patch()
        after = self.snapshot()
        self.assertEqual(after["main.cjs"], (ROOT / "app/main.cjs").read_bytes())
        self.assertEqual(after["assets.cjs"], (ROOT / "app/assets.cjs").read_bytes())
        self.assertEqual(after["art/sample"], b"untouched")
        self.assertEqual(json.loads(after["catalog.json"])["edition"], "full")
        self.assertNotIn("asset-index.json.gz", after)
        self.run_patch()
        self.run_patch("Restore")
        self.assertEqual(before, self.snapshot())
        self.run_patch()
        self.assertEqual(after, self.snapshot())
        (self.app / "ui.mjs").write_bytes(b"later edits")
        edited = self.snapshot()
        self.run_patch("Restore", success=False)
        self.assertEqual(edited, self.snapshot())

    def test_reject_wrong_edition_and_corrupt_payload(self):
        marker = self.app / "asset-index.json.gz"
        marker.touch()
        before = self.snapshot()
        self.run_patch(success=False)
        self.assertEqual(before, self.snapshot())
        marker.unlink()
        (self.patch / "files/main.cjs").write_bytes(b"damaged")
        before = self.snapshot()
        self.run_patch(success=False)
        self.assertEqual(before, self.snapshot())
        self.assertFalse((self.patch / "backup").exists())


if __name__ == "__main__":
    unittest.main()

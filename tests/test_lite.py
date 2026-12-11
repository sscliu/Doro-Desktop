"""Small, offline checks for the ZIP layout and the incremental publisher."""
import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "release"))
import lite


class PublishedIndexTest(unittest.TestCase):
    def test_checkout_matches_embedded_catalog(self):
        index = lite.load_index(lite.ROOT / "release/index")
        self.assertEqual(index["format"], 1)
        for key in ("catalog", "poses"):
            self.assertEqual(index[key], lite.digest(lite.ROOT / f"app/{key}.json"))
        catalog = json.loads((lite.ROOT / "app/catalog.json").read_bytes())
        wanted = lite.library(catalog)
        lite.validate_coverage(index, wanted)
        self.assertEqual(set(index["files"]), wanted)
        self.assertTrue(lite.starter(catalog) <= wanted)


class LiteIndexTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.previous = self.root / "previous"
        self.previous.mkdir()
        self.output = self.root / "next"
        self.output.mkdir()
        self.a, self.b = "app/art/lobby/a.jpg", "app/art/lobby/b.jpg"
        (self.root / self.a).parent.mkdir(parents=True)
        self.data = {self.a: b"original", self.b: b"unchanged"}
        self.index = dict(repository="test/repo", files={}, packs={})
        self.old = dict(repository="test/repo", files={}, packs={})
        pack = self.previous / "backgrounds.zip"
        lite.archive(pack, self.data)
        lite.inspect_pack(self.old, pack, "v1.0", self.data, {self.b}, self.previous)
        (self.previous / lite.INDEX).write_bytes(gzip.compress(json.dumps(self.old).encode()))

    def publish(self, tag="v1.1"):
        with patch.object(lite, "ROOT", self.root), patch.object(lite, "categories", return_value={self.a:"backgrounds"}):
            lite.delta(self.index, self.previous, tag, {}, self.data, {self.b}, self.output)

    def test_only_changed_entry_is_written(self):
        (self.root / self.a).write_bytes(b"edited")
        self.publish()
        key, start, size, digest = self.index["files"][self.a]
        self.assertEqual(key, "v1.1/backgrounds-00.zip")
        self.assertEqual((self.output / "backgrounds-00.zip").read_bytes()[start:start+size], b"edited")
        self.assertEqual(self.index["files"][self.b], self.old["files"][self.b])
        self.assertEqual((self.output / "starter" / self.b).read_bytes(), self.data[self.b])

    def test_no_changes_no_upload(self):
        (self.root / self.a).write_bytes(self.data[self.a])
        self.publish()
        self.assertEqual(list(self.output.glob("*.zip")), [])
        self.assertEqual(self.old, self.index)

    def test_reuse_of_existing_tag_refused(self):
        with self.assertRaises(ValueError):
            self.publish("v1.0")

    def test_remote_only_files_are_required(self):
        lite.validate_coverage(self.old, set(self.data))
        del self.old["files"][self.a]
        with self.assertRaisesRegex(ValueError, "Missing 1 assets"):
            lite.validate_coverage(self.old, set(self.data))

    def test_remote_ranges_must_fit_their_original_pack(self):
        self.old["files"][self.a][1] = self.old["packs"]["v1.0/backgrounds.zip"]
        with self.assertRaisesRegex(ValueError, "Invalid asset range"):
            lite.validate_coverage(self.old, set(self.data))

    def test_deflated_archives_rejected(self):
        pack = self.root / "deflate.zip"
        lite.archive(pack, self.data, compress=True)
        with self.assertRaises(ValueError):
            lite.inspect_pack(self.index, pack, "v1.1", self.data, set(), self.output)


if __name__ == "__main__":
    unittest.main()

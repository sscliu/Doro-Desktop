"""Build synthetic releases in a local Git repository and apply the actual offline updater."""
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "release"))
import battle_models
import build_full_patch
import full_assets
import lite
from build import ROOT, archive, asset_paths, content_bytes, edition_catalog


def sha(data):
    return hashlib.sha256(data).hexdigest()


class CumulativePatchTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name).resolve()
        self.repo = self.work / "source"
        self.app = self.repo / "app"
        self.app.mkdir(parents=True)
        for module in (build_full_patch, full_assets, battle_models):
            self.enterContext(patch.object(module, "ROOT", self.repo))
        (self.repo / "release/index").mkdir(parents=True)
        shutil.copyfile(ROOT / "release/full_patch.cjs", self.repo / "release/full_patch.cjs")
        self.git("init", "-q")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "user.name", "Patch Test")
        self.git("config", "core.autocrlf", "false")
        self.catalog = dict(characters=[], events=[], music=[], albums={}, backgrounds=["/art/wall.png"])
        self.poses = {}
        (self.app / "poses.json").write_bytes(b"{}")
        self.files = {name: b"original" for name in lite.library(self.catalog)}
        self.release("1.0.1", "v1.0")
        self.tag("v1.0.1")
        self.install = self.work / "Doro Desktop"
        app = self.install / "app"
        app.mkdir(parents=True)
        (self.install / "启动大厅.cmd").touch()
        (app / "package.json").write_bytes(content_bytes(dict(name="doro-desktop", version="1.0")))
        (app / "catalog.json").write_bytes(content_bytes(edition_catalog(self.catalog, "full")))
        (app / "poses.json").write_bytes(b"{}")
        for name, data in self.files.items():
            dest = self.install / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        self.original = self.snapshot()

    def git(self, *args):
        subprocess.run(["git", "-C", str(self.repo), *args], check=True)

    def tag(self, tag):
        self.git("add", "app", "release/index")
        self.git("commit", "-qm", tag)
        self.git("tag", tag)

    def release(self, version, tag, changed=None):
        folder = self.work / version
        folder.mkdir()
        (self.app / "catalog.json").write_bytes(content_bytes(self.catalog))
        (self.app / "poses.json").write_bytes(content_bytes(self.poses))
        (self.app / "package.json").write_bytes(content_bytes(dict(
            name="doro-desktop", version=version, assetVersion="1.0")))
        (self.app / "main.cjs").write_text("// " + version)
        index = dict(format=1, repository="test/repo", catalog=lite.digest(self.app / "catalog.json"),
                     poses=lite.digest(self.app / "poses.json"), packs={}, files={})
        if changed is not None:
            for name in lite.library(self.catalog) - changed.keys():
                row = self.index["files"][name]
                index["files"][name] = row
                index["packs"][row[0]] = self.index["packs"][row[0]]
        pack = folder / ("assets-" + tag.replace(".", "-") + ".zip")
        archive(pack, self.files if changed is None else changed)
        lite.inspect_pack(index, pack, tag, lite.library(self.catalog), set(), folder)
        self.index = index
        self.save_index(folder)
        return folder

    def save_index(self, folder):
        data = gzip.compress(content_bytes(self.index))
        (folder / lite.INDEX).write_bytes(data)
        (self.repo / "release/index" / lite.INDEX).write_bytes(data)

    def snapshot(self):
        return {p.relative_to(self.install).as_posix(): p.read_bytes() for sub in ("app", "media")
                for p in (self.install / sub).rglob("*") if p.is_file()}

    def run_patch(self, version, action="Update", success=True):
        folder = self.install / ("Doro-Update-" + version)
        result = subprocess.run(["node", str(folder / "patch.cjs"), action], capture_output=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)

    def first(self):
        self.catalog["characters"].append({"icon": "/art/actor/a.png"})
        self.catalog["events"].append({"url": "/art/new.mp4"})
        self.poses = {"c001": {"cover": ["file.skel"], "aim": []}}
        (self.app / "poses.json").write_bytes(content_bytes(self.poses))
        self.pose = next(battle_models.models())[1]
        data = {"app/art/actor/a.png": b"portrait", "app/art/new.mp4": b"wallpaper",
                "app/art/wall.png": b"new", self.pose: b"pose"}
        folder = self.release("1.1", "v1.1", data)
        patch_file = self.work / "first.zip"
        build_full_patch.build(patch_file, lite=folder)
        with zipfile.ZipFile(patch_file) as z:
            z.extractall(self.install)
        self.tag("v1.1")
        return patch_file

    def test_skip_and_intermediate_upgrade_dedup_and_rollback(self):
        prior = self.first()
        self.catalog["events"].clear()
        url = "https://example.invalid/track.ogg"
        self.catalog["music"].append({"loop": url})
        self.catalog["backgrounds"].append("/art/copy.png")
        music = next(asset_paths(url))
        folder = self.release("1.2", "v1.2", {music: b"track", "app/art/copy.png": b"portrait",
                                              "app/art/wall.png": b"original"})
        output = self.work / "cumulative.zip"
        # Only the newest Lite pack is available. The pose must come from the previous patch.
        with self.assertRaisesRegex(ValueError, "Missing or mismatched"):
            build_full_patch.build(output, lite=folder)
        self.assertFalse(output.exists())
        build_full_patch.build(output, lite=folder, previous_patch=prior)
        with zipfile.ZipFile(output) as z:
            z.extractall(self.install)
            meta = json.loads(z.read("Doro-Update-1.2/patch.json"))
            self.assertEqual(set(meta["assets"]), {"app/art/wall.png", "app/art/actor/a.png",
                                                   self.pose, music, "app/art/copy.png"})
            self.assertEqual(sum("/assets/" in name for name in z.namelist()), 4)
        self.run_patch("1.2")
        direct = self.snapshot()
        self.assertEqual(direct[music], b"track")
        self.assertEqual(direct[self.pose], b"pose")
        self.assertEqual(json.loads(direct["app/poses.json"]), self.poses)
        self.assertEqual(direct["app/art/actor/a.png"], b"portrait")
        self.run_patch("1.2")
        self.run_patch("1.2", "Restore")
        self.assertEqual(self.snapshot(), self.original)
        # Install the same cumulative ZIP over the intermediate version on a separate copy.
        second = self.work / "another"
        shutil.copytree(self.install, second, ignore=shutil.ignore_patterns("backup"))
        self.install = second
        self.run_patch("1.1")
        middle = self.snapshot()
        self.assertEqual(middle["app/art/wall.png"], b"new")
        self.run_patch("1.2")
        self.assertEqual(self.snapshot(), {**direct, "app/art/new.mp4": b"wallpaper"})
        self.run_patch("1.2", "Restore")
        self.assertEqual(self.snapshot(), middle)
        self.run_patch("1.1", "Restore")
        self.assertEqual(self.snapshot(), self.original)

    def test_corruption_custom_asset_and_path_escape(self):
        self.first()
        folder = self.install / "Doro-Update-1.1"
        blob = folder / "assets" / sha(b"portrait")
        blob.write_bytes(b"broken")
        self.run_patch("1.1", success=False)
        self.assertEqual(self.snapshot(), self.original)
        blob.write_bytes(b"portrait")
        manifest = folder / "patch.json"
        original = manifest.read_bytes()
        meta = json.loads(original)
        meta["assets"]["app/art/../../escape.png"] = meta["assets"]["app/art/wall.png"]
        manifest.write_bytes(content_bytes(meta))
        self.run_patch("1.1", success=False)
        self.assertFalse((self.install / "escape.png").exists())
        manifest.write_bytes(original)
        (self.install / "app/art/wall.png").write_bytes(b"user edit")
        edited = self.snapshot()
        self.run_patch("1.1", success=False)
        self.assertEqual(edited, self.snapshot())
        self.assertFalse((folder / "backup").exists())

    def test_interrupted_install_can_restore_and_retry(self):
        self.first()
        self.run_patch("1.1")
        # Simulate interruption before the package version and one new file were installed.
        (self.install / "app/package.json").write_bytes(self.original["app/package.json"])
        (self.install / self.pose).unlink()
        self.run_patch("1.1", "Restore")
        self.assertEqual(self.snapshot(), self.original)
        self.run_patch("1.1")
        self.assertEqual(self.snapshot()[self.pose], b"pose")

    def test_index_and_pack_validation(self):
        folder = self.release("1.1", "v1.1", {"app/art/wall.png": b"new"})
        output = self.work / "test.zip"
        pack = next(folder.glob("*.zip"))
        data = bytearray(pack.read_bytes())
        data[self.index["files"]["app/art/wall.png"][1]] ^= 1
        pack.write_bytes(data)
        with self.assertRaisesRegex(ValueError, "checksum mismatch"):
            build_full_patch.build(output, lite=folder)
        self.assertFalse(output.exists())
        del self.index["files"]["app/art/wall.png"]
        self.save_index(folder)
        with self.assertRaisesRegex(ValueError, "Missing 1 assets"):
            build_full_patch.build(output, lite=folder)
        for name in ["app/art/../outside.png", "media/NUL.mp4", "app/art/tool.exe", "app/main.cjs"]:
            with self.assertRaises(ValueError):
                full_assets.validate_paths([name])


if __name__ == "__main__":
    unittest.main()

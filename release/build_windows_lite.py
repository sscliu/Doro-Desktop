"""Package the existing Windows runtime and shared Lite starter as a portable ZIP."""
import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

from build import ROOT, content_bytes
from lite import INDEX, digest, prepare_lite
from sync_assets import paths_for_pack


def build(folder, release, output):
    if output.exists() or output.resolve().is_relative_to(ROOT):
        raise ValueError("Choose a new ZIP outside the checkout")
    catalog, files = prepare_lite(folder)
    manifest = json.loads((release / "doro-release.json").read_bytes())
    runtime = next(p for p in manifest["packs"] if p["name"] == "runtime.zip")
    source = release / "runtime.zip"
    if digest(source) != runtime["sha256"]:
        raise ValueError("Windows runtime checksum mismatch")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        dest = Path(temp) / "build.zip"
        with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as z:
            with zipfile.ZipFile(source) as runtime_zip:
                for entry, _ in paths_for_pack(runtime_zip, "runtime"):
                    with runtime_zip.open(entry) as src, z.open(entry.filename, "w") as target:
                        shutil.copyfileobj(src, target, 1024**2)
            for path in (ROOT / "app").rglob("*"):
                if path.is_file() and not path.is_relative_to(ROOT / "app/art") and path.name not in ("catalog.json", INDEX, ".DS_Store"):
                    z.write(path, path.relative_to(ROOT).as_posix())
            z.writestr("app/catalog.json", content_bytes(catalog))
            z.write(folder / INDEX, "app/" + INDEX)
            z.write(ROOT / "启动大厅.cmd", "Start.cmd")
            for name in sorted(files):
                z.write(folder / "starter" / name, name, compress_type=zipfile.ZIP_STORED)
        with zipfile.ZipFile(dest) as z:
            if "runtime/electron.exe" not in z.namelist() or z.testzip():
                raise ValueError("Invalid portable ZIP")
        dest.rename(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lite", required=True, type=Path)
    parser.add_argument("--release", required=True, type=Path, help="folder with runtime.zip and doro-release.json")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    build(args.lite, args.release, args.output)

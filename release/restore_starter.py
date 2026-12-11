"""Recover the shared Lite build inputs from a Windows Lite ZIP on any platform."""
import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

from lite import INDEX, ROOT, load_index, prepare_lite, starter


def restore(client, output):
    output = output.resolve()
    if output.is_relative_to(ROOT) or output.exists():
        raise ValueError("Choose a new directory outside the checkout.")
    source = ROOT / "release/index"
    entries = load_index(source)["files"]
    files = starter(json.loads((ROOT / "app/catalog.json").read_bytes()))
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as temp, zipfile.ZipFile(client) as z:
        folder = Path(temp) / "lite"
        folder.mkdir()
        shutil.copyfile(source / INDEX, folder / INDEX)
        # Read only paths selected by this checkout, never extract the runtime or scripts.
        for name in sorted(files):
            dest = (folder / "starter" / name).resolve()
            if not dest.is_relative_to(folder / "starter") or z.getinfo(name).file_size != entries[name][2]:
                raise ValueError(f"Invalid starter entry: {name}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with z.open(name) as src, dest.open("xb") as target:
                shutil.copyfileobj(src, target)
        prepare_lite(folder)  # Check catalog, poses, coverage and every starter SHA-256.
        folder.rename(output)
    print(f"Restored {len(files)} verified starter files to {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--client", required=True, type=Path, help="Windows Lite ZIP")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    restore(args.client, args.output)

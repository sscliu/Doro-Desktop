"""Prepare the pinned battle rigs in media/ before building an offline release."""
import argparse
import hashlib
import json
import os
import shutil
import tempfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = "06f69baca93e92e68e75b2c82ff49a2686d378bd"
REPO = "Nikke-db/Nikke-db.github.io"
PREFIX = f"https://raw.githubusercontent.com/{REPO}/{REVISION}/"

def models():
    index = json.loads((ROOT / "app/poses.json").read_bytes())
    for db_id, pair in index.items():
        for pose in ("cover", "aim"):
            for name in pair[pose]:
                source = f"l2d/{db_id}/{pose}/{name}"
                key = hashlib.sha256((PREFIX + source).encode()).hexdigest()
                yield source, "media/" + key + Path(name).suffix.lower()

def matches(file, item):
    if not file.is_file() or file.stat().st_size != item["size"]:
        return False
    digest = hashlib.sha1(f"blob {item['size']}\0".encode())
    with file.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest() == item["sha"]

def prepare(tree, workers):
    if tree.get("sha") != REVISION or tree.get("truncated"):
        raise ValueError("Expected the complete pinned Git tree")
    blobs = {entry["path"]: entry for entry in tree["tree"] if entry["type"] == "blob"}
    entries = list(models())
    cache = Path(os.environ.get("APPDATA", ".")) / "NikkeOutpostLobby/pose-cache"
    (ROOT / "media").mkdir(exist_ok=True)
    def fetch(entry):
        source, relative = entry
        dest, item = ROOT / relative, blobs[source]
        if matches(dest, item):
            return
        fd, tmp = tempfile.mkstemp(dir=dest.parent, suffix=".part")
        os.close(fd)
        tmp = Path(tmp)
        try:
            local = cache / dest.name
            if matches(local, item):
                shutil.copyfile(local, tmp)
            else:
                for attempt in range(5):
                    try:
                        with urllib.request.urlopen(PREFIX + source, timeout=60) as response, tmp.open("wb") as out:
                            shutil.copyfileobj(response, out, 1024 * 1024)
                        if not matches(tmp, item):
                            raise ValueError("Unexpected Git blob: " + source)
                        break
                    except (OSError, ValueError):
                        if attempt == 4:
                            raise
                        time.sleep(2 ** attempt)
            tmp.replace(dest)
        finally:
            tmp.unlink(missing_ok=True)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for n, _ in enumerate(pool.map(fetch, entries), 1):
            if n % 200 == 0:
                print(f"{n}/{len(entries)}", flush=True)
    print(len(entries), "verified files,", sum(blobs[path]["size"] for path, _ in entries), "bytes")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tree", type=Path, help="Cached recursive Git tree response")
    parser.add_argument("--workers", type=int, default=12)
    args = parser.parse_args()
    if args.tree:
        tree = json.loads(args.tree.read_bytes())
    else:
        with urllib.request.urlopen(f"https://api.github.com/repos/{REPO}/git/trees/{REVISION}?recursive=1",timeout=60) as response:
            tree = json.load(response)
    prepare(tree, args.workers)

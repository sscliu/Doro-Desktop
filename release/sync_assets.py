"""Restore the runtime and selected media library for a Doro Desktop source checkout."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path, PureWindowsPath
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
GROUPS = {"runtime": ("runtime/",), "actor": ("app/art/", "media/"),
          "battle": ("media/",), "music": ("app/art/", "media/"), "extra": ("app/art/", "media/")}


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])


def release_url(repository, version):
    if not repository:
        origin = git("remote", "get-url", "origin").decode().strip()
        match = re.fullmatch(r"(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)([^/]+/[^/]+?)(?:\.git)?/?", origin)
        if not match:
            raise ValueError("Specify the publishing repository with --repo OWNER/REPO.")
        repository = match[1]
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", repository, re.ASCII) or any(p in (".", "..") for p in repository.split("/")):
        raise ValueError("Invalid repository name.")
    return f"https://github.com/{repository}/releases/download/v{version}/"


def fetch(url):
    return urlopen(Request(url, headers={"User-Agent": "Doro-Desktop-Asset-Sync"}), timeout=120)


DEVICE_NAME = re.compile(r"^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³])(?:\.|$)", re.I)


def paths_for_pack(archive, group):
    for entry in archive.infolist():
        name = entry.filename
        path = PureWindowsPath(name)
        if (not name.startswith(GROUPS[group]) or path.drive or "\\" in name or
                any(not part or part in (".", "..") or part.endswith((".", " ")) or
                    DEVICE_NAME.match(part) or re.search(r'[<>:"|?*\x00-\x1f]', part) for part in name.split("/"))):
            raise ValueError(f"Unexpected {group} archive entry: {name}")
        dest = ROOT / name
        if dest.resolve() != dest or not dest.resolve().is_relative_to(ROOT):
            raise ValueError(f"Unexpected redirected asset path: {dest}")
        yield entry, dest


def sync_pack(pack, base, offline, cache, tracked):
    name, digest, size = pack["name"], pack["sha256"], pack["bytes"]
    if not re.fullmatch(r"[a-z0-9-]+\.zip", name) or not re.fullmatch(r"[0-9a-f]{64}", digest) or not 0 < size < 2**31:
        raise ValueError("Invalid release pack")
    receipt = cache / (digest + ".json")
    if receipt.is_file():
        records = json.loads(receipt.read_bytes())
        if records and all((ROOT / n).is_file() and (ROOT / n).stat().st_size == length
                           and (ROOT / n).stat().st_mtime_ns == modified for n, length, modified in records):
            return "ready"
    with tempfile.TemporaryDirectory(dir=cache) as temp:
        scratch = Path(temp)
        src = offline / name if offline else scratch / name
        if not offline:
            with fetch(base + name) as response, src.open("wb") as out:
                shutil.copyfileobj(response, out, 1024**2)
        with src.open("rb") as f:
            if src.stat().st_size != size or hashlib.file_digest(f, "sha256").hexdigest() != digest:
                raise ValueError(f"Checksum mismatch: {name}")
        records = []
        with zipfile.ZipFile(src) as z:
            for entry, dest in paths_for_pack(z, pack["group"]):
                if entry.filename.casefold() in tracked:
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                # Atomic replacement also supports linked worktrees on another volume.
                with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False, suffix=".part") as out:
                    pending = Path(out.name)
                try:
                    with z.open(entry) as data, pending.open("wb") as out:
                        shutil.copyfileobj(data, out, 1024**2)
                    os.replace(pending, dest)
                finally:
                    pending.unlink(missing_ok=True)
                s = dest.stat()
                records.append((entry.filename, s.st_size, s.st_mtime_ns))
        marker = scratch / "complete.json"
        marker.write_text(json.dumps(records), encoding="utf-8")
        os.replace(marker, receipt)
    return "restored"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--edition", choices=("basic", "full"), default="basic", help="default: basic (no wallpapers)")
    parser.add_argument("--repo", help="publishing GitHub OWNER/REPO (default: origin)")
    parser.add_argument("--offline", type=Path, help="directory containing doro-release.json and its ZIP packs")
    args = parser.parse_args()
    # Client-only Lite releases do not include the legacy full-pack manifest.
    package = json.loads((ROOT / "app/package.json").read_bytes())
    version = package.get("assetVersion", package["version"])
    if not re.fullmatch(r"[0-9]+\.[0-9]+(?:\.[0-9]+)?", version):
        raise ValueError("Invalid checkout version")
    base = None if args.offline else release_url(args.repo, version)
    if args.offline:
        manifest = json.loads((args.offline / "doro-release.json").read_bytes())
    else:
        with fetch(base + "doro-release.json") as response:
            manifest = json.loads(response.read(4 * 1024**2))
    if manifest.get("format") != 1 or manifest.get("version") != version:
        raise ValueError(f"Expected a v{version} release manifest")
    groups = set(GROUPS) if args.edition == "full" else set(GROUPS) - {"extra"}
    if sys.platform == "darwin":
        groups.discard("runtime")  # The shared release contains only the Windows runtime.
    packs = [p for p in manifest["packs"] if p["group"] in groups and
             (p["group"] != "extra" or p.get("component") == "walls")]
    if {p["group"] for p in packs} != groups or len({p["name"] for p in packs}) != len(packs):
        raise ValueError("Incomplete or duplicate asset groups")
    tracked = {n.decode("utf-8").casefold() for n in git("ls-files", "-z").split(b"\0") if n}
    if not tracked:
        raise ValueError("Run from a Git checkout with the project files tracked.")
    cache = Path(os.fsdecode(git("rev-parse", "--path-format=absolute", "--git-path", "doro-asset-sync").strip()))
    cache.mkdir(parents=True, exist_ok=True)
    for i, pack in enumerate(packs, 1):
        print(f'[{i}/{len(packs)}] {pack["name"]}', end=" ... ", flush=True)
        print(sync_pack(pack, base, args.offline, cache, tracked), flush=True)
    with tempfile.NamedTemporaryFile(dir=ROOT, mode="w", encoding="ascii", delete=False) as flag:
        flag.write(args.edition)
    try:
        os.replace(flag.name, ROOT / ".doro-edition")
    finally:
        Path(flag.name).unlink(missing_ok=True)
    print(f"Doro Desktop {version}: {args.edition} asset library ready.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, zipfile.BadZipFile, subprocess.CalledProcessError) as error:
        raise SystemExit(f"Asset sync failed: {error}")

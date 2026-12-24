"""Collect verified, cumulative portable assets without reading the full installed library."""
import gzip
import hashlib
import json
import re
import subprocess
import zipfile

from build import ROOT, content_bytes, edition_catalog
from lite import INDEX, digest, library, load_index, validate_coverage
from sync_assets import DEVICE_NAME


def version_key(version):
    if not re.fullmatch(r"\d+\.\d+(?:\.\d+)?", version, re.ASCII):
        raise ValueError(f"Invalid version: {version}")
    major, minor, *patch = map(int, version.split("."))
    return major, minor, patch[0] if patch else 0


def validate_paths(names):
    seen = set()
    for name in names:
        if (not re.fullmatch(r"(?:app/art/(?:[\w.-]+/)*|media/)[\w.-]+\.(?:atlas|skel|json|png|jpg|webp|wav|mp3|ogg|mp4|webm)", name, re.ASCII)
                or any(p.endswith(".") or DEVICE_NAME.match(p) for p in name.split("/"))
                or name.lower() in seen):
            raise ValueError(f"Invalid or duplicate Windows asset path: {name}")
        seen.add(name.lower())


def full_catalog(raw):
    return content_bytes(edition_catalog(json.loads(raw), "full"))


def target_index(folder, raw):
    index = load_index(folder)
    if (index["format"] != 1 or index["catalog"] != hashlib.sha256(raw).hexdigest()
            or index["poses"] != digest(ROOT / "app/poses.json")):
        raise ValueError("Regenerate the Lite index for the current catalog and poses.")
    wanted = library(json.loads(raw))
    validate_coverage(index, wanted)
    if index["files"].keys() != wanted:
        raise ValueError("Unexpected assets in Lite index")
    validate_paths(wanted)
    return index


def history(baseline, base, version, repository):
    """The first Lite tag can be newer than the actual offline volumes."""
    def git(*args):
        return subprocess.check_output(["git", "-C", str(ROOT), *args])

    if not baseline.startswith("v") or not version_key(base) <= version_key(baseline[1:]) < version_key(version):
        raise ValueError("Use the first matching Lite tag and a newer client version")
    tags = git("tag", "--merged", "HEAD", "--list", "v*").decode().splitlines()
    if baseline not in tags:
        raise ValueError(f"Missing baseline tag {baseline} in this branch. Fetch release tags first.")
    for tag in [baseline] + sorted(t for t in tags if re.fullmatch(r"v[0-9]+\.[0-9]+(?:\.[0-9]+)?", t)
                                   and version_key(baseline[1:]) < version_key(t[1:]) < version_key(version)):
        def read(name):
            return git("show", f"{tag}:{name}")
        package = json.loads(read("app/package.json"))
        if package.get("assetVersion", package["version"]) != base:
            raise ValueError(f"Incompatible offline asset version at {tag}")
        index = json.loads(gzip.decompress(read("release/index/" + INDEX)))
        raw = read("app/catalog.json")
        if (index["repository"] != repository or index["format"] != 1
                or hashlib.sha256(raw).hexdigest() != index["catalog"]
                or (tag == baseline and any(not p.startswith(f"v{base}/") for p in index["packs"]))):
            raise ValueError(f"Incompatible asset baseline or catalog at {tag}")
        yield hashlib.sha256(full_catalog(raw)).hexdigest(), index["files"]


def plan(current, snapshots, prior=None):
    """Include reversions too. A user on an intermediate patch may have different bytes."""
    catalogs, known = set(), {}
    baseline = set()
    for i, (catalog, entries) in enumerate(snapshots):
        if i == 0:
            baseline = set(entries)
        catalogs.add(catalog)
        for name, row in entries.items():
            known.setdefault(name, set()).add(row[3])
    if prior:
        catalogs.update(prior["catalogs"] if "catalogs" in prior else [prior["catalog"]])
        catalogs.add(prior["files"]["catalog.json"])
        for name, row in prior.get("assets", {}).items():
            known.setdefault(name, set()).update([row["sha256"], *row["previous"]])
    assets = {}
    for name, (_, _, size, sha) in sorted(current.items()):
        previous = known.get(name, set()) - {sha}
        if name not in baseline or previous:
            assets[name] = dict(sha256=sha, size=size, previous=sorted(previous))
    return sorted(catalogs), assets, len(known.keys() - current.keys())


def prior_manifest(archive, base, version):
    names = [name for name in archive.namelist() if re.fullmatch(r"Doro-Update-[0-9.]+/patch.json", name)]
    if len(names) != 1:
        raise ValueError("Expected one previous portable patch")
    spec = json.loads(archive.read(names[0]))
    if (spec["base"] != base or version_key(spec["version"]) >= version_key(version)
            or spec.get("format", 1) not in (1, 2)):
        raise ValueError("Incompatible previous patch")
    return spec


def write_assets(out, prefix, assets, index, folders, prior_zip, prior):
    written = set()
    for name, item in assets.items():
        sha, size = item["sha256"], item["size"]
        if sha in written:
            continue
        pack, start, _, _ = index["files"][name]
        member = "assets/" + sha
        source = None
        for folder in folders:
            for rel in (name, "starter/" + name):
                candidate = folder / rel
                if candidate.is_file() and candidate.stat().st_size == size and digest(candidate) == sha:
                    source = candidate.open("rb")
                    break
            if source:
                break
            # Lite packs are ZIP_STORED. Use the indexed byte range even for a reused name.
            for rel in (pack, pack.split("/")[1]):
                candidate = folder / rel
                if candidate.is_file() and candidate.stat().st_size == index["packs"][pack]:
                    source = candidate.open("rb")
                    source.seek(start)
                    break
            if source:
                break
        if not source and prior_zip:
            entry = "Doro-Update-" + prior["version"] + "/" + member
            try:
                source = prior_zip.open(entry)
            except KeyError:
                pass
        if not source:
            raise ValueError(f"Missing or mismatched asset: {name} ({pack}). Supply --assets or --previous-patch.")
        info = zipfile.ZipInfo(prefix + member, (2020, 1, 1, 0, 0, 0))
        info.file_size = size
        checksum = hashlib.sha256()
        with source, out.open(info, "w") as dest:
            remaining = size
            while remaining:
                chunk = source.read(min(remaining, 1024 * 1024))
                if not chunk:
                    raise ValueError(f"Truncated asset: {name}")
                checksum.update(chunk)
                dest.write(chunk)
                remaining -= len(chunk)
        if checksum.hexdigest() != sha:
            raise ValueError(f"Asset checksum mismatch: {name}")
        written.add(sha)

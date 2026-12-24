"""Build the Lite index from existing release ZIPs, or append immutable content packs."""
import argparse
import gzip
import hashlib
import json
import re
import shutil
import struct
import zipfile
from collections import defaultdict
from pathlib import Path

from battle_models import models
from build import ROOT, LIMIT, archive, asset_paths, common_assets, content_bytes, repository

INDEX = "asset-index.json.gz"


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def library(catalog):
    return common_assets(catalog) | set(asset_paths(catalog)) | {name for _, name in models()}


def starter(catalog):
    actor = next(a for a in catalog["characters"] if a["id"] == "char_201001")
    bg = next(b for b in catalog["backgrounds"] if b.get("id") == "lobby-1001")
    track = next(t for t in catalog["music"] if t["id"] == 2)
    previews = [a.get("thumb") or a.get("icon") for key in ("characters", "backgrounds", "events", "bursts")
                for a in catalog[key]]
    return common_assets(dict(characters=[actor], backgrounds=[bg])) | set(asset_paths([previews, track, catalog["albums"]]))


def inspect_pack(index, archive_path, tag, wanted, seeds, output):
    key = tag + "/" + archive_path.name
    index["packs"][key] = archive_path.stat().st_size
    with zipfile.ZipFile(archive_path) as z, archive_path.open("rb") as raw:
        for info in z.infolist():
            name = info.filename
            if name not in wanted:
                continue
            if (info.compress_type != zipfile.ZIP_STORED or info.flag_bits & 1 or not info.file_size
                    or name in index["files"] or ".." in name.split("/") or "\\" in name):
                raise ValueError(f"Invalid or duplicate stored entry: {name}")
            raw.seek(info.header_offset)
            header = raw.read(30)
            if header[:4] != b"PK\x03\x04":
                raise ValueError("Invalid local ZIP header")
            offset = raw.tell() + sum(struct.unpack_from("<HH", header, 26))
            with z.open(info) as source:
                sha = hashlib.file_digest(source, "sha256").hexdigest()
            index["files"][name] = [key, offset, info.file_size, sha]
            if name in seeds:
                dest = output / "starter" / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with z.open(info) as source, dest.open("xb") as target:
                    shutil.copyfileobj(source, target)


def categories(catalog):
    # A logical group can span physical packs. Shared content is written only once.
    owners = {}
    def claim(label, value):
        for name in asset_paths(value):
            owners.setdefault(name, label)
    for album, cover in catalog["albums"].items():
        label = "album-" + hashlib.sha256(album.encode()).hexdigest()[:12]
        claim(label, [cover, [t for t in catalog["music"] if t["album"] == album]])
    claim("backgrounds", catalog["backgrounds"])
    actors = {a["id"]: "actor-" + a["code"] for a in catalog["characters"]}
    poses = defaultdict(list)
    for source, name in models():
        poses[source.split("/")[1]].append(name)
    for a in catalog["characters"]:
        label = actors[a["id"]]
        claim(label, a)
        for name in poses[a["dbId"]]:
            owners.setdefault(name, label)
        for code in (a["code"], a["code"].split("_")[0]):
            claim(label, [catalog[k].get(code) for k in ("combatSounds", "reloadLines")])
    for b in catalog["bursts"]:
        claim(actors.get(b["character"], "bursts"), b)
    for e in catalog["events"]:
        claim("actor-" + e["id"][9:] + "_00" if e.get("favorite") else "events", e)
    return owners


def delta(index, previous, tag, catalog, wanted, seeds, output):
    old = load_index(previous)
    if old["repository"] != index["repository"] or any(k.split("/")[0] == tag for k in old["packs"]):
        raise ValueError("Use the original repository and a new release tag.")
    owners = categories(catalog)
    pending = defaultdict(dict)
    known = {row[3]: row for row in old["files"].values()}
    for name in sorted(wanted):
        source = ROOT / name
        if source.resolve() != source or ".." in source.parts:
            raise ValueError(f"Invalid asset path: {name}")
        row = old["files"].get(name)
        if source.is_file():
            sha = digest(source)
            if sha not in known:
                label = re.sub("[^a-z0-9_-]", "-", owners.get(name, "shared").lower())
                pending[label][name] = source
                continue
            if not row or row[3] != sha:
                row = known[sha]
        if not row:
            raise ValueError(f"Missing new asset: {name}")
        index["files"][name] = row
        index["packs"][row[0]] = old["packs"][row[0]]
        if name in seeds:
            dest = output / "starter" / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            origin = source if source.is_file() else previous / "starter" / name
            if digest(origin) != row[3]:
                raise ValueError(f"Invalid starter asset: {origin}")
            shutil.copyfile(origin, dest)
    for label, files in sorted(pending.items()):
        part, size, number = {}, 0, 0
        def emit():
            path = output / f"{label}-{number:02d}.zip"
            archive(path, part)
            if path.stat().st_size >= 2**31:
                raise ValueError(f"Pack too large: {path}")
            inspect_pack(index, path, tag, wanted, seeds, output)
        for name, file in files.items():
            length = file.stat().st_size
            if part and size + length > LIMIT:
                emit()
                number += 1
                part, size = {}, 0
            part[name] = file
            size += length
        if part:
            emit()
    if len(list(output.glob("*.zip"))) > 990:
        raise ValueError("Too many attachments. Split changes across releases.")


def load_index(folder):
    return json.loads(gzip.decompress((folder / INDEX).read_bytes()))


def validate_coverage(index, wanted):
    # Check remote-only content as well as assets copied into the starter.
    entries = index["files"]
    missing = wanted - entries.keys()
    if missing:
        raise ValueError(f"Missing {len(missing)} assets, first: {min(missing)}")
    for name, (pack, start, size, sha) in entries.items():
        limit = index["packs"].get(pack, 0)
        if (not re.fullmatch(r"v[0-9]+\.[0-9]+(?:\.[0-9]+)?/[a-zA-Z0-9_-]+\.zip", pack)
                or not all(type(v) is int for v in (start, size, limit))
                or start < 0 or size <= 0 or start + size > limit
                or not re.fullmatch("[a-f0-9]{64}", sha)):
            raise ValueError(f"Invalid asset range or digest: {name}")


def prepare_lite(folder):
    catalog = json.loads((ROOT / "app/catalog.json").read_bytes())
    index = load_index(folder)
    if index["catalog"] != digest(ROOT / "app/catalog.json") or index["poses"] != digest(ROOT / "app/poses.json"):
        raise ValueError("Catalog changed. Regenerate the Lite index first.")
    validate_coverage(index, library(catalog))
    files = starter(catalog)
    for name in files:
        if digest(folder / "starter" / name) != index["files"][name][3]:
            raise ValueError(f"Starter checksum mismatch: {name}")
    return dict(catalog, edition="lite"), files


def generate(args):
    patch_output = getattr(args, "full_patch", None)
    if getattr(args, "previous_patch", None) and not patch_output:
        raise ValueError("--previous-patch requires --full-patch")
    if patch_output:
        version = json.loads((ROOT / "app/package.json").read_bytes())["version"]
        if not args.previous or args.tag != "v" + version:
            raise ValueError("--full-patch requires --previous and a --tag matching app/package.json")
        if (patch_output.exists() or patch_output.resolve().is_relative_to(ROOT)
                or patch_output.resolve().is_relative_to(args.output.resolve())):
            raise ValueError("Choose a new full patch ZIP outside the checkout and Lite output directory.")
    out = args.output.resolve()
    if out.is_relative_to(ROOT) or out.exists():
        raise ValueError("Choose a new directory outside the checkout.")
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", args.repo, re.ASCII) or any(t in (".","..") for t in args.repo.split("/")):
        raise ValueError("Expected GitHub owner/repo.")
    catalog = json.loads((ROOT / "app/catalog.json").read_bytes())
    wanted, seeds = library(catalog), starter(catalog)
    index = dict(format=1, repository=args.repo, catalog=digest(ROOT / "app/catalog.json"),
                 poses=digest(ROOT / "app/poses.json"), packs={}, files={})
    out.mkdir(parents=True)
    if args.release:
        manifest = json.loads((args.release / "doro-release.json").read_bytes())
        tag = "v" + manifest["version"]
        if not re.fullmatch(r"v\d+\.\d+(?:\.\d+)?", tag):
            raise ValueError("Invalid version")
        for pack in manifest["packs"]:
            if pack["group"] not in ("actor", "battle", "music", "extra"):
                continue
            if not re.fullmatch(r"[a-z0-9-]+\.zip", pack["name"]):
                raise ValueError("Invalid ZIP name")
            path = args.release / pack["name"]
            if path.stat().st_size != pack["bytes"] or digest(path) != pack["sha256"]:
                raise ValueError(f"Pack checksum mismatch: {path.name}")
            inspect_pack(index, path, tag, wanted, seeds, out)
            print(path.name, len(index["files"]), flush=True)
    else:
        if not args.tag or not re.fullmatch(r"v\d+\.\d+(?:\.\d+)?", args.tag):
            raise ValueError("Supply the new --tag vX.Y or vX.Y.Z")
        delta(index, args.previous, args.tag, catalog, wanted, seeds, out)
    validate_coverage(index, wanted)
    (out / INDEX).write_bytes(gzip.compress(content_bytes(index), mtime=0))
    print(len(index["files"]), "indexed,", len(seeds), "starter assets,", len(list(out.glob("*.zip"))), "new packs")
    if patch_output:
        from build_full_patch import build
        build(patch_output, lite=out, previous_patch=args.previous_patch)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--release", type=Path, help="existing full release folder, including its manifest")
    mode.add_argument("--previous", type=Path, help="previous index and starter folder")
    parser.add_argument("--tag", help="new immutable tag for changed files")
    parser.add_argument("--full-patch", type=Path, help="Also build a cumulative portable ZIP for the v1.0 volumes")
    parser.add_argument("--previous-patch", type=Path, help="Reuse earlier assets from the last portable patch")
    parser.add_argument("--repo", default=repository())
    parser.add_argument("--output", required=True, type=Path)
    generate(parser.parse_args())

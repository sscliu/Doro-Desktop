"""Build a self-contained macOS lobby from the shared, synced asset library."""
import argparse
import hashlib
import json
import platform
import plistlib
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlopen

from lite import INDEX, prepare_lite
from battle_models import models
from build import ROOT, asset_paths, common_assets, content_bytes, edition_catalog

ELECTRON = "45.7.0"
# Electron's SHASUMS256.txt for the two Darwin archives.
DIGESTS = {
    "arm64": "6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3",
    "x64": "1c1610dd4f2176690ad8b89a4db62f1beef155c05db372bd5c5c4493f5bc3091",
}
NAME = "Doro Desktop"


def run(*args):
    subprocess.run(args, check=True)


def sha256(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def runtime(arch):
    cache = Path.home() / "Library/Caches/Doro-Desktop"
    cache.mkdir(parents=True, exist_ok=True)
    archive = cache / f"electron-v{ELECTRON}-darwin-{arch}.zip"
    if archive.is_file() and sha256(archive) == DIGESTS[arch]:
        return archive
    url = f"https://github.com/electron/electron/releases/download/v{ELECTRON}/{archive.name}"
    with tempfile.TemporaryDirectory(dir=cache) as temp:
        partial = Path(temp) / archive.name
        with urlopen(url, timeout=120) as response, partial.open("wb") as target:
            shutil.copyfileobj(response, target, 1024**2)
        if sha256(partial) != DIGESTS[arch]:
            raise ValueError(f"Checksum mismatch: {archive.name}")
        partial.replace(archive)
    return archive


def prepare_assets(edition):
    full = json.loads((ROOT / "app/catalog.json").read_bytes())
    catalog = edition_catalog(full, "characters" if edition == "basic" else "full")
    files = common_assets(catalog) | set(asset_paths([catalog["music"], catalog["albums"]]))
    files.update(name for _, name in models())
    for name in sorted(files):
        src = ROOT / name
        if not name.startswith(("media/", "app/art/")) or src.resolve() != src or ".." in src.parts:
            raise ValueError(f"Invalid asset path: {name}")
        if not src.is_file() or not src.stat().st_size:
            raise ValueError(f"Missing {name}. Run release/sync_assets.py --edition {edition} first.")
    print(f"Checked {len(files)} assets for {edition}.", flush=True)
    return catalog, files


def make_icon(work, resources):
    icons = work / "doro.iconset"
    icons.mkdir()
    source = work / "doro.png"
    run("swift", ROOT / "release/icon_macos.swift", ROOT / "app/art/doro.png", source)
    for size in (16, 32, 128, 256, 512):
        for scale in (1, 2):
            pixels = str(size * scale)
            suffix = "@2x" if scale == 2 else ""
            run("sips", "-z", pixels, pixels, source,
                "--out", icons / f"icon_{size}x{size}{suffix}.png")
    run("iconutil", "-c", "icns", icons, "-o", resources / "doro.icns")


def bundle(work, arch, version, catalog, files, lite=None):
    run("ditto", "-x", "-k", runtime(arch), work)
    app = work / "Electron.app"
    contents = app / "Contents"
    resources = contents / "Resources"
    (resources / "default_app.asar").unlink()
    (resources / "electron.icns").unlink()
    make_icon(work, resources)
    for name in ("LICENSE", "LICENSES.chromium.html"):
        shutil.copyfile(work / name, resources / name)
    info = contents / "Info.plist"
    props = plistlib.loads(info.read_bytes())
    props.pop("ElectronAsarIntegrity", None)
    props.update(CFBundleIdentifier="com.github.sscliu.doro-desktop" + (".lite" if lite else ""), CFBundleName=NAME,
                 CFBundleDisplayName=NAME, CFBundleExecutable=NAME, CFBundleIconFile="doro.icns",
                 CFBundleShortVersionString=version, CFBundleVersion=version,
                 LSApplicationCategoryType="public.app-category.entertainment")
    info.write_bytes(plistlib.dumps(props))
    (contents / "MacOS/Electron").rename(contents / "MacOS" / NAME)
    target = resources / "app"
    target.mkdir()
    for path in (ROOT / "app").iterdir():
        if path.suffix in (".cjs", ".mjs", ".html", ".css") or path.name in ("package.json", "poses.json"):
            shutil.copyfile(path, target / path.name)
    shutil.copytree(ROOT / "app/vendor", target / "vendor")
    (target / "catalog.json").write_bytes(content_bytes(catalog))
    if lite:
        shutil.copyfile(lite / INDEX, target / INDEX)
    source = lite / "starter" if lite else ROOT
    for name in sorted(files):
        dest = resources / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / name, dest)
    app = app.rename(work / f"{NAME}.app")
    run("codesign", "--force", "--deep", "--sign", "-", app)
    run("codesign", "--verify", "--deep", "--strict", app)
    return app


def disk_image(app, work, dest, label):
    # Native segmented images open in Finder and fit the GitHub per-asset limit.
    folder = work / "volume"
    folder.mkdir()
    (folder / "Applications").symlink_to("/Applications")
    app = app.rename(folder / app.name)
    image = work / "offline.dmg"
    small = label.endswith("-lite")
    run("hdiutil", "create", "-volname", NAME, "-fs", "HFS+", "-format", "UDZO" if small else "UDRO",
        "-srcfolder", folder, image)
    parts = work / "parts"
    parts.mkdir()
    first = parts / (label + ".dmg")
    if image.stat().st_size < 2**31:
        image.rename(first)
    else:
        run("hdiutil", "segment", "-segmentSize", "1900m", "-o", first, image)
    run("hdiutil", "verify", "-quiet", first)
    paths = sorted(parts.iterdir())
    if not first.is_file() or any(p.stat().st_size >= 2**31 for p in paths):
        raise ValueError("Invalid disk image segments")
    (parts / "SHA256SUMS.txt").write_text("".join(f"{sha256(p)}  {p.name}\n" for p in paths))
    parts.rename(dest)
    return app


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--arch", choices=DIGESTS, default="arm64" if platform.machine() == "arm64" else "x64")
    edition = parser.add_mutually_exclusive_group()
    edition.add_argument("--edition", choices=("basic", "full"), default="basic")
    edition.add_argument("--lite", type=Path, help="directory produced by lite.py")
    parser.add_argument("--output", type=Path, required=True, help="directory for the new .app outside the checkout")
    parser.add_argument("--dmg", action="store_true", help="also create a segmented disk image and checksums")
    args = parser.parse_args()
    if platform.system() != "Darwin":
        parser.error("Build on macOS with Python 3.11+ and Command Line Tools.")
    output = args.output.resolve()
    dest = output / f"{NAME}.app"
    version = json.loads((ROOT / "app/package.json").read_bytes())["version"]
    if args.lite:
        args.edition = "lite"
    label = f"Doro-Desktop-{version}-macOS-{args.arch}-{args.edition}"
    if output.is_relative_to(ROOT) or dest.exists() or (args.dmg and (output / label).exists()):
        parser.error("Choose an output directory outside the checkout without a previous build.")
    catalog, files = prepare_lite(args.lite) if args.lite else prepare_assets(args.edition)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temp:
        work = Path(temp)
        app = bundle(work, args.arch, version, catalog, files, args.lite)
        if args.dmg:
            app = disk_image(app, work, output / label, label)
        app.rename(dest)
    print(f"Built {dest} ({args.arch}, {args.edition}, ad-hoc signed)")


if __name__ == "__main__":
    main()

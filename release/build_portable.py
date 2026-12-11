"""Build standalone Windows portable volumes from one verified Doro release."""
import argparse
import hashlib
import json
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path, PureWindowsPath


def build(release, output, edition, archiver):
    manifest = json.loads((release / "doro-release.json").read_bytes())
    version = manifest["version"]
    archive_edition = "characters" if edition == "basic" else "full"
    packs = [p for p in manifest["packs"] if
             (p["group"] != "extra" or (edition == "full" and p.get("component") == "walls")) and
             (p["group"] != "catalog" or p["name"] == f"catalog-{archive_edition}.zip")]
    if output.exists():
        raise ValueError(f"Choose a new output directory: {output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        work = Path(temp)
        app = work / "Doro Desktop"
        app.mkdir()
        volumes = work / "volumes"
        volumes.mkdir()
        for pack in packs:
            name = pack["name"]
            if Path(name).name != name or not name.endswith(".zip"):
                raise ValueError(f"Invalid pack name: {name}")
            path = release / name
            with path.open("rb") as f:
                if hashlib.file_digest(f, "sha256").hexdigest() != pack["sha256"]:
                    raise ValueError(f"Checksum mismatch: {name}")
                with zipfile.ZipFile(f) as z:
                    for member in z.infolist():
                        rel = member.filename
                        dest = app / rel
                        if (PureWindowsPath(rel).drive or "\\" in rel or ":" in rel or
                                any(p in ("", ".", "..") or p.endswith((" ", ".")) for p in rel.split("/")) or
                                not dest.resolve().is_relative_to(app) or dest.exists()):
                            raise ValueError(f"Invalid or duplicate archive entry: {rel}")
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        with z.open(member) as src, dest.open("xb") as target:
                            shutil.copyfileobj(src, target, 1024**2)
        catalog = json.loads((app / "app/catalog.json").read_bytes())
        if (catalog["edition"] != archive_edition or not catalog["music"] or
                bool(catalog["events"]) != (edition == "full") or bool(catalog["bursts"]) != (edition == "full")):
            raise ValueError("Portable edition and catalog do not match")
        if not (app / "启动大厅.cmd").is_file():
            raise ValueError("Missing portable launcher in core pack")
        prefix = f"Doro-Desktop-{version}-Windows-x64-{edition.title()}.7z"
        subprocess.run([archiver, "a", "-t7z", "-mx=0", "-ms=off", "-v1900m", "-bso0",
                        str(volumes / prefix), app.name], cwd=work, check=True)
        parts = sorted(volumes.glob(prefix + ".*"))
        if not parts or parts[0].suffix != ".001":
            raise ValueError("No portable volumes produced")
        with (volumes / "SHA256SUMS.txt").open("w", encoding="ascii") as sums:
            for part in parts:
                with part.open("rb") as f:
                    sums.write(f"{hashlib.file_digest(f, 'sha256').hexdigest()}  {part.name}\n")
        label = "基本版" if edition == "basic" else "完整版"
        (volumes / "解压说明.txt").write_text(
            f"Doro Desktop {version} · Windows x64 {label}\n\n"
            f"将本文件夹的 {len(parts)} 个分卷全部下载到同一目录，用 7-Zip 打开 {parts[0].name} 并选择解压。\n"
            "进入解压后的 Doro Desktop 文件夹，双击「启动大厅.cmd」。已包含运行环境，可离线使用。\n",
            encoding="utf-8-sig")
        volumes.rename(output)
    print(f"{edition}: {len(parts)} volumes in {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--edition", choices=("basic", "full"), required=True)
    parser.add_argument("--7z", dest="archiver", default=shutil.which("7z") or r"C:\Program Files\7-Zip\7z.exe")
    args = parser.parse_args()
    build(args.release.resolve(), args.output.resolve(), args.edition, args.archiver)

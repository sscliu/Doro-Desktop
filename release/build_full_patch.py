"""Build a cumulative Windows portable client patch for an unchanged asset library."""
import argparse
import gzip
import hashlib
import json
import subprocess
from pathlib import Path

from build import ROOT, archive, content_bytes, edition_catalog
from lite import INDEX, digest, load_index


def build(output, baseline):
    def previous(name):
        return subprocess.check_output(["git", "-C", str(ROOT), "show", f"{baseline}:{name}"])

    app = ROOT / "app"
    package = json.loads((app / "package.json").read_bytes())
    version = package["version"]
    base = package["assetVersion"]
    old = json.loads(gzip.decompress(previous("release/index/" + INDEX)))
    index = load_index(ROOT / "release/index")
    if (index["files"] != old["files"] or index["packs"] != old["packs"] or
            index["poses"] != old["poses"] or index["poses"] != digest(app / "poses.json") or
            index["catalog"] != digest(app / "catalog.json") or
            not all(p.startswith(f"v{base}/") for p in index["packs"])):
        raise ValueError("Check the index or build a new full asset baseline.")
    if output.resolve().is_relative_to(ROOT) or output.exists():
        raise ValueError("Choose a new ZIP outside the checkout.")
    # The full edition has its own catalog and no Lite index. Leave art, media and runtime in place.
    prefix = f"Doro-Update-{version}/"
    payload = {p.name: p.read_bytes() for p in app.iterdir()
               if p.is_file() and p.suffix in (".cjs", ".mjs", ".css", ".html")}
    payload["package.json"] = (app / "package.json").read_bytes()
    payload["catalog.json"] = content_bytes(edition_catalog(json.loads((app / "catalog.json").read_bytes()), "full"))
    old_catalog = content_bytes(edition_catalog(json.loads(previous("app/catalog.json")), "full"))
    manifest = dict(version=version, base=base, catalog=hashlib.sha256(old_catalog).hexdigest(),
                    files={k: hashlib.sha256(v).hexdigest() for k, v in sorted(payload.items())})
    files = {prefix + "files/" + k: v for k, v in payload.items()}
    files[prefix + "patch.json"] = content_bytes(manifest)
    files[prefix + "patch.cjs"] = ROOT / "release/full_patch.cjs"
    for action in ("Update", "Restore"):
        cmd = rf"""@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist "..\runtime\electron.exe" (
  echo 请将整个 Doro-Update-{version} 文件夹放在启动大厅.cmd 旁边。
  pause
  exit /b 1
)
set "ELECTRON_RUN_AS_NODE=1"
"..\runtime\electron.exe" "patch.cjs" {action}
set "result=%errorlevel%"
pause
exit /b %result%
"""
        files[prefix + action + ".cmd"] = cmd.replace("\n", "\r\n").encode()
    files[prefix + "使用说明.txt"] = f"""Doro Desktop {version} · Windows 完整离线版累计补丁

仅用于百度网盘 v{base} 完整版及同素材版本的兼容更新。Lite 和旧下载器安装版请勿使用。
1. 完全退出 Doro Desktop，检查系统托盘，最小化不等于退出。
2. 解压后，将整个 Doro-Update-{version} 文件夹放到「启动大厅.cmd」旁边，勿放入 app。
3. 进入该文件夹双击 Update.cmd，看到成功提示后，再双击原来的「启动大厅.cmd」。
4. 请保留补丁文件夹。需要还原时先完全退出程序，再双击 Restore.cmd。

补丁会在本文件夹的 backup 中备份原程序文件，不会改动素材、设置和存档。
如提示不兼容，请勿手动覆盖。请反馈 app/package.json 中的版本及提示内容。
""".encode("utf-8-sig")
    output.parent.mkdir(parents=True, exist_ok=True)
    archive(output, files, compress=True)
    print(output, len(payload), "client files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", required=True, help="Git tag of the original Lite index for this full library")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.output, args.baseline)

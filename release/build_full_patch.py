"""Build a cumulative portable client and asset patch from the same index as Lite."""
import argparse
import hashlib
import json
import tempfile
import zipfile
from contextlib import ExitStack
from pathlib import Path

from build import ROOT, archive, content_bytes
from full_assets import full_catalog, history, plan, prior_manifest, target_index, write_assets


def build(output, baseline="v1.0.1", *, lite=None, assets=(), previous_patch=None):
    app = ROOT / "app"
    package = json.loads((app / "package.json").read_bytes())
    version = package["version"]
    base = package["assetVersion"]
    raw = (app / "catalog.json").read_bytes()
    index = target_index(lite or ROOT / "release/index", raw)
    if output.resolve().is_relative_to(ROOT) or output.exists():
        raise ValueError("Choose a new ZIP outside the checkout.")
    prefix = f"Doro-Update-{version}/"
    payload = {p.name: p.read_bytes() for p in app.iterdir()
               if p.is_file() and p.suffix in (".cjs", ".mjs", ".css", ".html")}
    payload["package.json"] = (app / "package.json").read_bytes()
    payload["poses.json"] = (app / "poses.json").read_bytes()
    payload["catalog.json"] = full_catalog(raw)
    manifest = dict(format=2, version=version, base=base,
                    files={k: hashlib.sha256(v).hexdigest() for k, v in sorted(payload.items())})
    files = {prefix + "files/" + k: v for k, v in payload.items()}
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

仅用于百度网盘 v{base} 原始完整版和它的兼容更新版本。只需安装最新累计补丁。Lite 和旧下载器安装版请勿使用。
1. 完全退出 Doro Desktop，检查系统托盘，最小化不等于退出。
2. 解压后，将整个 Doro-Update-{version} 文件夹放到「启动大厅.cmd」旁边，勿放入 app。
3. 进入该文件夹双击 Update.cmd，看到成功提示后，再双击原来的「启动大厅.cmd」。
4. 请保留补丁文件夹。需要还原时先完全退出程序，再双击 Restore.cmd。

请预留解压和备份空间。补丁会校验新增及变更的素材，备份被替换的文件，不会清理旧素材、设置和存档。
如中途断电或更新中断，请先运行 Restore.cmd，再重新更新。多次更新后请按从新到旧的顺序还原。
如提示不兼容，请勿手动覆盖。请反馈 app/package.json 中的版本及提示内容。
""".encode("utf-8-sig")
    output.parent.mkdir(parents=True, exist_ok=True)
    with ExitStack() as stack:
        prior_zip = stack.enter_context(zipfile.ZipFile(previous_patch)) if previous_patch else None
        prior = prior_manifest(prior_zip, base, version) if prior_zip else None
        snapshots = history(baseline, base, version, index["repository"])
        catalogs, changes, retired = plan(index["files"], snapshots, prior)
        manifest.update(catalogs=catalogs, assets=changes)
        files[prefix + "patch.json"] = content_bytes(manifest)
        temp = Path(stack.enter_context(tempfile.TemporaryDirectory(dir=output.parent))) / "patch.zip"
        archive(temp, files, compress=True)
        sources = ([lite] if lite else []) + list(assets) + [ROOT]
        with zipfile.ZipFile(temp, "a") as out:
            write_assets(out, prefix, changes, index, sources, prior_zip, prior)
        temp.rename(output)
    blobs = {row["sha256"]: row["size"] for row in changes.values()}
    print(output, len(payload), "client files,", len(changes), "asset paths,", len(blobs),
          "unique assets,", sum(blobs.values()), "asset bytes,", retired, "retired paths retained on disk")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", default="v1.0.1", help="First Lite tag matching the original full volumes")
    parser.add_argument("--lite", type=Path, help="New Lite build folder containing the index and new packs")
    parser.add_argument("--assets", type=Path, action="append", default=[], help="Additional asset root or Lite pack directory (repeatable)")
    parser.add_argument("--previous-patch", type=Path, help="Last cumulative patch ZIP to reuse older asset bytes")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.output, args.baseline, lite=args.lite, assets=args.assets, previous_patch=args.previous_patch)

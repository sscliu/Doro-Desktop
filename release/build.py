"""Build the Windows component installer and its shared GitHub Release assets."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import zipfile
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from battle_models import models as battle_models

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 1500 * 1024**2
REPO = r"[\w.-]+/[\w.-]+"

def asset_paths(value):
    if isinstance(value, dict):
        for item in value.values():
            yield from asset_paths(item)
    elif isinstance(value, list):
        for item in value:
            yield from asset_paths(item)
    elif isinstance(value, str):
        if value.startswith("/art/"):
            yield "app" + value
        elif value.startswith("https://"):
            yield "media/" + hashlib.sha256(value.encode()).hexdigest() + Path(urlsplit(value).path).suffix.lower()

def edition_catalog(full, edition):
    catalog={**full,"edition":edition}
    if edition not in ("walls","full"):catalog.update(events=[],bursts=[])
    return catalog

def common_assets(catalog):
    return set(asset_paths({**catalog,"music":[],"albums":{}})) | {"app/art/doro.png","app/art/tap.wav",*(f"app/art/click/tap-{i}.png" for i in range(3))}

def content_bytes(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()

def archive(dest, files, compress=False):
    with zipfile.ZipFile(dest, "w", allowZip64=True) as z:
        for name, payload in sorted(files.items()):
            # Fixed ZIP metadata keeps untouched packs reusable across releases.
            header = zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0))
            header.compress_type = zipfile.ZIP_DEFLATED if compress else zipfile.ZIP_STORED
            with z.open(header, "w") as w:
                if isinstance(payload, bytes):
                    w.write(payload)
                else:
                    with payload.open("rb") as f:
                        shutil.copyfileobj(f, w, 1024**2)

def repository():
    result=subprocess.run(["git","-C",str(ROOT),"remote","get-url","origin"],capture_output=True,text=True)
    found=re.fullmatch(r"(?:https://github\.com/|git@github\.com:)([\w.-]+/[\w.-]+?)(?:\.git)?/?",result.stdout.strip())
    return found[1] if found else ""

def build(output, repo):
    if repo and (not re.fullmatch(REPO, repo, re.ASCII) or any(x in (".","..") for x in repo.split("/"))):
        raise ValueError("Expected GitHub owner/repo")
    if output.resolve().is_relative_to(ROOT) or (output.exists() and any(output.iterdir())):
        raise ValueError("Choose a new or empty output directory outside the project")
    output.mkdir(parents=True,exist_ok=True)
    full=json.loads((ROOT/"app/catalog.json").read_bytes())
    version=json.loads((ROOT/"app/package.json").read_bytes())["version"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+(?:\.[0-9]+)?",version): raise ValueError("Expected x.y or x.y.z release version")
    catalogs={}
    # Keep historical edition IDs for earlier installers, updaters and saved lobbies.
    for edition in ("characters","music","walls","full"):
        catalogs[edition]=edition_catalog(full,edition)
    common=common_assets(catalogs["characters"])
    music=set(asset_paths([full["music"],full["albums"]]))-common
    walls=set(asset_paths([full["events"],full["bursts"]]))-common
    overlap=music & walls
    common.update(overlap)
    battle={name for _,name in battle_models()} - common - music
    walls-=battle
    groups=defaultdict(dict)
    for folder in ("app","runtime","sources","docs"):
        for p in (ROOT/folder).rglob("*"):
            if p.is_file() and not p.is_relative_to(ROOT/"app/art") and p!=ROOT/"app/catalog.json":
                groups["runtime" if folder=="runtime" else "core"][p.relative_to(ROOT).as_posix()]=p
    for name in ("README.md","CONTRIBUTING.md","启动大厅.cmd","release/build_portable.py","release/Doro-Setup.ps1","release/catalog_entry.py","release/sync_assets.py","release/build.py","release/battle_models.py","release/AudioSession.cs"):
        groups["core"][name]=ROOT/name
    for edition,catalog in catalogs.items():
        groups["catalog-"+edition]["app/catalog.json"]=content_bytes(catalog)
    for key,paths,shards in (("actor",common,16),("music",music-overlap,8),("battle",battle,8),("walls",walls-overlap,64)):
        for name in paths:
            shard=hashlib.sha256(name.encode()).digest()[0]%shards
            groups[f"{key}-{shard:02d}"][name]=ROOT/name
    manifest={"format":1,"version":version,"packs":[]}
    def add(name, group, files):
        target=output/(name+".zip")
        archive(target,files,group in ("core","runtime","catalog"))
        length=target.stat().st_size
        if length>=2**31: raise ValueError("Asset exceeds GitHub limit: "+name)
        with target.open("rb") as f: digest=hashlib.file_digest(f,"sha256").hexdigest()
        pack=dict(name=target.name,group=group,sha256=digest,bytes=length)
        if group=="walls":pack.update(group="extra",component="walls")
        manifest["packs"].append(pack)
    for group,files in sorted(groups.items()):
        portion={}; size=0; number=0
        for name,p in sorted(files.items()):
            length=len(p) if isinstance(p,bytes) else p.stat().st_size
            if portion and size+length>LIMIT:
                add(f"{group}-{number}",group.split("-")[0],portion);portion={};size=0;number+=1
            portion[name]=p;size+=length
        add(f"{group}-{number}" if number else group,group.split("-")[0],portion)
    (output/"doro-release.json").write_bytes(content_bytes(manifest))
    cmd=b'@echo off\r\ncd /d "%~dp0"\r\npowershell.exe -STA -NoProfile -ExecutionPolicy Bypass -File "%~dp0Doro-Setup.ps1"\r\nif errorlevel 1 pause\r\n'
    archive(output/"Doro-Setup-Windows.zip",{"Install.cmd":cmd,"Doro-Setup.ps1":ROOT/"release/Doro-Setup.ps1","repository.txt":repo.encode()},True)
    for label,edition in (("Basic","characters"),("Full","full")):
        entry=cmd.replace(b'"%~dp0Doro-Setup.ps1"',f'"%~dp0Doro-Setup.ps1" -Edition {edition} -Tag v{version}'.encode())
        archive(output/f"Doro-{label}-Windows.zip",{"Install.cmd":entry,"Doro-Setup.ps1":ROOT/"release/Doro-Setup.ps1","repository.txt":repo.encode()},True)
        if edition=="full":
            archive(output/"Doro-Wallpaper-Addon.zip",{"Install.cmd":entry,"Doro-Setup.ps1":ROOT/"release/Doro-Setup.ps1","repository.txt":repo.encode(),"doro-release.json":content_bytes(manifest),"catalog-full.zip":output/"catalog-full.zip"},True)
    # The loose entry point also works next to a complete offline release.
    (output/"Install.cmd").write_bytes(cmd)
    shutil.copyfile(ROOT/"release/Doro-Setup.ps1",output/"Doro-Setup.ps1")
    print("Release",version,len(manifest["packs"]),"packs")
    for edition in ("characters","full"):
        selected=[p for p in manifest["packs"] if (p["group"]!="catalog" or p["name"]=="catalog-"+edition+".zip") and (p["group"]!="extra" or edition in ("full",p["component"]))]
        print(edition,round(sum(p["bytes"] for p in selected)/2**30,3),"GiB download")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--repo",default=None,help="Public GitHub owner/repo; defaults to git origin")
    args=parser.parse_args()
    build(args.output,repository() if args.repo is None else args.repo)


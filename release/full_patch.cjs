// Run with the portable client's own Electron in Node mode. No network or installer required.
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const root=path.dirname(__dirname);
const app=path.join(root,"app");
const backup=path.join(__dirname,"backup");
const read=file=>JSON.parse(fs.readFileSync(file,"utf8"));
const hash=file=>crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const check=(ok,message)=>{if(!ok)throw Error(message)};
const exists=fs.existsSync;

function patch(action){
  check(action==="Update" || action==="Restore","请运行 Update.cmd 或 Restore.cmd。");
  const spec=read(path.join(__dirname,"patch.json"));
  const names=Object.keys(spec.files);
  check(names.includes("package.json") && names.includes("catalog.json") &&
    names.every(n=>/^[a-z0-9-]+\.(mjs|cjs|css|html)$/.test(n) || ["package.json","catalog.json"].includes(n)),
    "补丁文件清单无效。");
  check(exists(path.join(root,"启动大厅.cmd")) && !exists(path.join(app,"asset-index.json.gz")) &&
    exists(path.join(app,"package.json")) && exists(path.join(app,"catalog.json")),
    "未找到完整便携版。请确认补丁目录与启动大厅.cmd 同级，Lite 和安装器版不适用。");
  const pkg=read(path.join(app,"package.json"));
  const catalog=path.join(app,"catalog.json");
  check(pkg.name==="doro-desktop" && read(catalog).edition==="full","仅支持 Windows 完整离线版。");
  for(const name of names){
    const file=path.join(app,name);
    check(!exists(file) || fs.lstatSync(file).isFile(),"文件类型异常 "+name);
  }
  function verify(folder,hashes){
    for(const name of names){
      const file=path.join(folder,name);
      check(hashes[name]===null ? !exists(file) : hash(file)===hashes[name],"校验不通过 "+name);
    }
  }
  function restore(){
    const saved=read(path.join(backup,"original.json"));
    verify(backup,saved);
    // Permit recovery after an interrupted copy, but never undo later edits or releases.
    for(const name of names){
      const file=path.join(app,name);
      check([saved[name],spec.files[name]].includes(exists(file)?hash(file):null),
        "当前文件与此次补丁不匹配，未执行还原 "+name);
    }
    for(const name of names){
      const file=path.join(app,name);
      if(saved[name]===null){
        if(exists(file))fs.unlinkSync(file);
      }else fs.copyFileSync(path.join(backup,name),file);
    }
    verify(app,saved);
    console.log("已还原到更新前的版本。");
  }
  if(action==="Restore"){
    check(exists(path.join(backup,"original.json")),"未找到更新前的备份。");
    return restore();
  }
  if(pkg.version===spec.version){
    verify(app,spec.files);
    return console.log("已是 v"+spec.version+"，无需重复更新。");
  }
  const old=String(pkg.version).split(".").map(Number), target=spec.version.split(".").map(Number);
  const first=target.findIndex((v,i)=>v!==(old[i]??0));
  check((pkg.assetVersion || pkg.version)===spec.base && first>=0 && target[first]>(old[first]??0) &&
    [spec.catalog,spec.files["catalog.json"]].includes(hash(catalog)),
    "版本或目录不匹配。仅支持 v"+spec.base+" 素材的兼容完整版，当前程序版本为 "+pkg.version+"。");
  const source=path.join(__dirname,"files");
  verify(source,spec.files);
  if(!exists(backup)){
    fs.mkdirSync(backup);
    const saved={};
    for(const name of names){
      const file=path.join(app,name);
      saved[name]=exists(file)?hash(file):null;
      if(saved[name]!==null)fs.copyFileSync(file,path.join(backup,name));
    }
    verify(backup,saved);
    fs.writeFileSync(path.join(backup,"original.json"),JSON.stringify(saved));
  }
  const original=read(path.join(backup,"original.json"));
  verify(backup,original);
  verify(app,original);
  try{
    for(const name of names)fs.copyFileSync(path.join(source,name),path.join(app,name));
    verify(app,spec.files);
  }catch(error){
    restore();
    throw error;
  }
  console.log("更新成功，当前版本 v"+spec.version+"。请使用原来的启动大厅.cmd。");
}

try{patch(process.argv[2])}
catch(error){console.error("操作未完成。"+error.message);process.exitCode=1}

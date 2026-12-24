// Run with the portable client's own Electron in Node mode. No network or installer required.
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const root=path.dirname(__dirname);
const backup=path.join(__dirname,"backup");
const read=file=>JSON.parse(fs.readFileSync(file,"utf8"));
const check=(ok,message)=>{if(!ok)throw Error(message)};
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const buffer=Buffer.allocUnsafe(1024*1024);
function hash(file){
  const digest=crypto.createHash("sha256"),fd=fs.openSync(file,"r");
  try{
    let n;
    while((n=fs.readSync(fd,buffer,0,buffer.length,null)))digest.update(buffer.subarray(0,n));
    return digest.digest("hex");
  }finally{fs.closeSync(fd)}
}

// Refuse junctions and symlinks in existing installation, payload and backup paths.
function fileAt(base,name){
  let dir=base;
  const parts=name.split("/"),leaf=parts.pop();
  for(const part of parts){
    dir=path.join(dir,part);
    const info=stat(dir);
    check(!info || info.isDirectory(),"目录类型异常 "+dir);
  }
  const file=path.join(dir,leaf),info=stat(file);
  check(!info || info.isFile(),"文件类型异常 "+file);
  return file;
}
function replace(source,dest,sha){
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const tmp=path.join(path.dirname(dest),".doro-"+crypto.randomUUID()+".tmp");
  try{
    fs.copyFileSync(source,tmp,fs.constants.COPYFILE_EXCL);
    check(hash(tmp)===sha,"写入校验失败 "+dest);
    fs.renameSync(tmp,dest);
  }finally{fs.rmSync(tmp,{force:true})}
}
const validHash=value=>typeof value==="string" && /^[a-f0-9]{64}$/.test(value);
function assetPath(name){
  return /^(?:app\/art\/(?:[\w.-]+\/)*|media\/)[\w.-]+\.(?:atlas|skel|json|png|jpg|webp|wav|mp3|ogg|mp4|webm)$/.test(name)
    && !name.split("/").some(part=>part.endsWith(".") || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
}

function patch(action){
  check(action==="Update" || action==="Restore","请运行 Update.cmd 或 Restore.cmd。");
  const spec=read(fileAt(__dirname,"patch.json"));
  check(spec.format===2 && spec.files["package.json"] && spec.files["catalog.json"] &&
    Array.isArray(spec.catalogs) && spec.catalogs.every(validHash),"补丁文件清单无效。");
  check(fs.existsSync(path.join(root,"启动大厅.cmd")) && !stat(fileAt(root,"app/asset-index.json.gz")),
    "未找到完整便携版。请确认补丁目录与启动大厅.cmd 同级，Lite 和安装器版不适用。");
  const pkg=read(fileAt(root,"app/package.json"));
  const catalog=fileAt(root,"app/catalog.json");
  check(pkg.name==="doro-desktop" && read(catalog).edition==="full","仅支持 Windows 完整离线版。");
  const rows=[],seen=new Set();
  function add(name,sha,source,previous){
    check(validHash(sha) && !seen.has(name.toLowerCase()),"校验值或文件名异常 "+name);
    seen.add(name.toLowerCase());
    const file=fileAt(root,name);
    rows.push({name,sha,file,previous,source:fileAt(__dirname,source),
      saved:fileAt(__dirname,"backup/"+name),current:stat(file)?hash(file):null});
  }
  // Update assets first and install the new version marker last.
  for(const [name,item] of Object.entries(spec.assets)){
    check(assetPath(name) && Array.isArray(item.previous) && item.previous.every(validHash),
      "素材路径或校验值无效 "+name);
    add(name,item.sha256,"assets/"+item.sha256,item.previous);
  }
  for(const name of [...Object.keys(spec.files).filter(n=>n!=="package.json"),"package.json"]){
    check(/^[a-z0-9-]+\.(mjs|cjs|css|html)$/.test(name) ||
      ["package.json","catalog.json","poses.json"].includes(name),"程序文件名无效 "+name);
    add("app/"+name,spec.files[name],"files/"+name);
  }

  const record=fileAt(__dirname,"backup/original.json");
  function restore(){
    check(stat(record),"未找到更新前的备份。");
    const saved=read(record);
    // Validate every backup and destination before changing anything.
    const pending=[];
    for(const row of rows){
      const {name,file,sha,saved:copy}=row;
      const old=saved[name],now=stat(file)?hash(file):null;
      check(old===null || validHash(old),"备份清单无效 "+name);
      check(now===old || now===sha,"当前文件与此次补丁不匹配，未执行还原 "+name);
      if(now===old)continue;
      if(old!==null)check(hash(copy)===old,"备份校验失败 "+name);
      pending.push(row);
    }
    // Drop newly added files first to free space for replacements.
    for(const {name,file} of pending)if(saved[name]===null)fs.unlinkSync(file);
    for(const {name,file,saved:copy} of pending){
      const old=saved[name];
      if(old!==null)replace(copy,file,old);
    }
    console.log("已还原到更新前的版本。");
  }
  if(action==="Restore")return restore();
  if(pkg.version===spec.version){
    check(rows.every(r=>r.current===r.sha),"文件与当前版本不匹配，请检查备份。");
    return console.log("已是 v"+spec.version+"，无需重复更新。");
  }
  const old=String(pkg.version).split(".").map(Number),target=spec.version.split(".").map(Number);
  const first=target.findIndex((v,i)=>v!==(old[i]??0));
  check((pkg.assetVersion || pkg.version)===spec.base && first>=0 && target[first]>(old[first]??0) &&
    spec.catalogs.includes(hash(catalog)),"版本或目录不匹配。当前程序版本为 "+pkg.version+"。");

  const changed=rows.filter(r=>r.current!==r.sha);
  console.log("正在校验补丁，需要更新 "+changed.length+" 个文件…");
  const checked=new Set();
  for(const {name,current,sha,source,previous} of changed){
    check(!previous || current===null || previous.includes(current),"已有素材与已知版本不符，未覆盖 "+name);
    if(!checked.has(source))check(hash(source)===sha,"补丁校验不通过 "+name);
    checked.add(source);
  }
  if(!stat(record)){
    console.log("正在备份旧文件…");
    fs.mkdirSync(backup,{recursive:true});
    for(const r of changed)if(r.current!==null)replace(r.file,r.saved,r.current);
    const original=Object.fromEntries(rows.map(r=>[r.name,r.current]));
    fs.writeFileSync(record,JSON.stringify(original),{flag:"wx"});
  }
  const original=read(record);
  for(const r of rows){
    check(original[r.name]===r.current,"检测到旧备份，请先运行 Restore.cmd 或重新解压补丁。");
    if(r.current && r.current!==r.sha)check(hash(r.saved)===r.current,"备份校验失败 "+r.name);
  }
  try{
    for(const [i,r] of changed.entries()){
      if(i%50===0)console.log("正在更新 "+(i+1)+"/"+changed.length+"…");
      replace(r.source,r.file,r.sha);
    }
  }catch(error){
    restore();
    throw error;
  }
  console.log("更新成功，当前版本 v"+spec.version+"。更新素材 "+changed.filter(r=>r.previous).length+" 个。");
}

try{patch(process.argv[2])}
catch(error){console.error("操作未完成。"+error.message);process.exitCode=1}

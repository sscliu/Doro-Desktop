const fs=require("node:fs");
const path=require("node:path");
const {spawn}=require("node:child_process");
const version=require("./package.json").version;
const read=file=>JSON.parse(fs.readFileSync(file,"utf8"));
const stateArg=process.platform==="win32" && process.argv.find(v=>v.startsWith("--doro-state="));
const stateFile=stateArg && path.resolve(stateArg.slice("--doro-state=".length));
const root=stateFile && path.dirname(path.dirname(stateFile));
const state=stateFile && read(stateFile);
const files=new Map();
if(state){
  if(state.format!==1 || !Array.isArray(state.packs))throw Error("Invalid installation state");
  for(const hash of state.packs){
    if(!/^[a-f0-9]{64}$/.test(hash))throw Error("Invalid package digest");
    const dir=path.join(root,"packs",hash);
    for(const name of read(path.join(dir,".files.json"))){
      if(files.has(name))throw Error("Duplicate asset: "+name);
      files.set(name,path.join(dir,name));
    }
  }
}
function file(name){
  return state?files.get(name):path.resolve(__dirname,"..",name);
}
function newer(a,b){
  const aa=a.split(".").map(Number),bb=b.split(".").map(Number);
  for(let i=0;i<3;i++){
    const left=aa[i]??0,right=bb[i]??0;
    if(left!==right)return left>right;
  }
  return false;
}
function attach({app,ipcMain,net,dialog},getWindow){
  let pending=null,installing=false;
  const repo=(state?.repository || "").trim();
  const validRepo=/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) && repo.split("/").every(p=>p!=="." && p!=="..");
  ipcMain.handle("release-check",async event=>{
    if(event.sender!==getWindow()?.webContents)throw Error("Invalid window");
    if(!validRepo)return {current:version,configured:false};
    pending=null;
    const r=await net.fetch("https://api.github.com/repos/"+repo+"/releases/latest",{signal:AbortSignal.timeout(20000),headers:{Accept:"application/vnd.github+json"}});
    if(!r.ok)throw Error("GitHub HTTP "+r.status);
    const release=await r.json(),tag=release.tag_name;
    if(release.draft || release.prerelease || !/^v\d+\.\d+(?:\.\d+)?$/.test(tag) || !release.assets?.some(a=>a.name==="doro-release.json"))throw Error("Invalid Doro release");
    if(newer(tag.slice(1),version))pending=tag;
    return {configured:true,current:version,version:tag.slice(1),available:!!pending};
  });
  ipcMain.handle("release-install",async (event,addWalls=false)=>{
    if(event.sender!==getWindow()?.webContents || installing || !state || !validRepo)throw Error("Installation unavailable");
    const tag=addWalls?"v"+version:pending;
    if(!tag)throw Error("No pending update");
    const edition=addWalls?"full":state.edition;
    installing=true;
    const exe=path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
    const proc=spawn(exe,["-NoProfile","-ExecutionPolicy","Bypass","-File",file("release/Doro-Setup.ps1"),"-InstallRoot",root,"-Edition",edition,"-Repository",repo,"-Tag",tag,"-FromApp"],{stdio:"ignore",detached:true});
    const failed=msg=>{installing=false;dialog.showErrorBox("Doro Desktop",msg)};
    proc.on("exit",(code)=>{
      installing=false;
      if(code!==0){failed("Update failed ("+code+"). "+version+" remains available.");return}
      try{
        const next=read(path.join(root,"active.json"));
        if(next.version!==tag.slice(1) || next.edition!==edition || next.repository!==repo)throw Error("Unexpected active release");
        app.relaunch({execPath:path.join(root,"packs",next.runtime,"runtime/electron.exe"),args:[path.join(root,"packs",next.core,"app"),"--doro-state="+path.join(root,"states",next.snapshot+".json")]});
        app.quit();
      }catch(e){failed(e.message)}
    });
    await new Promise((ok,fail)=>{proc.once("spawn",ok);proc.once("error",err=>{installing=false;fail(err)})});
    proc.unref();
  });
}
module.exports={state,stateFile,file,attach,newer};


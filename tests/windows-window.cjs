// Run on Windows with node tests/windows-window.cjs [path-to-electron.exe]
// Exercise the real BrowserWindow and preload without loading media or a user's settings.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {setTimeout:delay}=require("node:timers/promises");

if(!process.versions.electron){
  const root=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"doro-window-"));
  try{
    const electron=process.argv[2] || path.resolve(__dirname,"../runtime/electron.exe");
    const child=require("node:child_process").spawnSync(electron,[__filename,root],{stdio:"inherit",timeout:20000});
    if(child.error)throw child.error;
    process.exitCode=child.status ?? 1;
  }finally{fs.rmSync(root,{recursive:true,force:true,maxRetries:5})}
  return;
}
const {app,screen}=require("electron");
const root=process.argv[2];
const dir=path.join(root,"app");
fs.mkdirSync(dir);
for(const name of ["main.cjs","preload.cjs","updates.cjs","assets.cjs","package.json","doro-transparent.ico"]){
  fs.copyFileSync(path.join(__dirname,"../app",name),path.join(dir,name));
}
for(const name of ["catalog.json","poses.json"])fs.writeFileSync(path.join(dir,name),"{}");
fs.writeFileSync(path.join(dir,"index.html"),"<!doctype html><title>Doro window test</title>");
app.setPath("appData",root);
const timeout=setTimeout(()=>{console.error("Window test timed out");app.exit(1)},15000);

async function checkWindow(win){
  win.show();
  win.focus();
  const wc=win.webContents;
  const send=expr=>wc.executeJavaScript("desktop."+expr);
  const f11=()=>{
    for(const type of ["keyDown","keyUp"])wc.sendInputEvent({type,keyCode:"F11"});
  };
  let fullscreen=false;
  win.on("enter-full-screen",()=>{fullscreen=true});
  async function check(label,max,pin){
    // Let the renderer IPC and Windows size notifications finish before reading state.
    for(let i=0;i<30;i++){
      await delay(50);
      if(win.isMaximized()===max && win.isAlwaysOnTop()===pin)break;
    }
    const actual={max:win.isMaximized(),pin:win.isAlwaysOnTop(),fullscreen};
    console.log(label,actual);
    assert.deepEqual(actual,{max,pin,fullscreen:false},label);
    if(max)assert.deepEqual(win.getBounds(),screen.getDisplayMatching(win.getBounds()).workArea);
  }
  await check("default",false,false);
  await send("pin(true)");
  await check("pinned lobby",false,true);
  f11();
  await check("F11 maximize",true,false);
  f11();
  await check("F11 restore",false,true);
  await send("action('maximize')");
  await check("button maximize",true,false);
  await send("pin(false)");
  await send("pin(true)");
  await check("preference while maximized",true,false);
  await send("action('maximize')");
  await check("button restore",false,true);
  win.maximize();
  await check("system maximize",true,false);
  win.unmaximize();
  await check("system restore",false,true);
  await send("pin(false)");
  await send("action('pet')");
  await check("pet",false,true);
  f11();
  await check("pet ignores F11",false,true);
  await send("action('pet')");
  await check("unpinned lobby",false,false);
  f11();
  await check("unpinned maximize",true,false);
  await send("action('pet')");
  await check("pet from maximized lobby",false,true);
  await send("action('pet')");
  await check("return from pet",false,false);
}
app.once("browser-window-created",(_,win)=>{
  win.webContents.once("did-finish-load",()=>{
    checkWindow(win).then(()=>{clearTimeout(timeout);app.quit()},e=>{console.error(e);app.exit(1)});
  });
});
require(path.join(dir,"main.cjs"));

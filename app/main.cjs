const {app, BrowserWindow, ipcMain, protocol, net, screen, Tray, Menu, nativeImage} = require("electron");
const fs = require("node:fs");
const fsp = fs.promises;
const path = require("node:path");
const crypto = require("node:crypto");
const {pathToFileURL} = require("node:url");
const {Readable} = require("node:stream");
const distribution=require("./updates.cjs");
const {openAssets,mediaKey}=require("./assets.cjs");
let assets;

protocol.registerSchemesAsPrivileged([{scheme:"lobby",privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
app.setPath("userData", path.join(app.getPath("appData"), "NikkeOutpostLobby"));
app.setName("Doro Desktop");
const appId="Doro.Desktop.Lobby";
const mac=process.platform==="darwin";
const windows=process.platform==="win32";
const offlineBundle=mac && app.isPackaged;
const taskbarIcon=path.join(__dirname,mac?"art/doro.png":"doro-transparent.ico");
if(windows)app.setAppUserModelId(appId);
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
const media = distribution.state?path.join(app.getPath("userData"),"media-cache"):path.resolve(__dirname, "../media");
const sources = new Set();
let checkoutCatalog;
const poseRoot="https://raw.githubusercontent.com/Nikke-db/Nikke-db.github.io/06f69baca93e92e68e75b2c82ff49a2686d378bd/l2d/";
const inFlight = new Map();
const types = {".mp4":"video/mp4",".webm":"video/webm",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".js":"text/javascript",".ogg":"audio/ogg",".wav":"audio/wav",".mp3":"audio/mpeg",".atlas":"text/plain",".json":"application/json",".mjs":"text/javascript",".css":"text/css",".html":"text/html"};
function index(value) {
  if (typeof value === "string" && value.startsWith("https://")) sources.add(value);
  else if (value && typeof value === "object") Object.values(value).forEach(index);
}
function cachedFile(source) {
  const key=crypto.createHash("sha256").update(source).digest("hex")+path.extname(new URL(source).pathname).toLowerCase();
  return distribution.file("media/"+key) || path.join(media,key);
}
async function download(source, file) {
  const temp = file + "." + process.pid + ".part";
  try {
    const response = await net.fetch(source, {signal:AbortSignal.timeout(90000)});
    if (!response.ok) throw Error("HTTP " + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || /^(<!doctype|<html|version https:\/\/git-lfs)/i.test(bytes.subarray(0,100).toString().trimStart())) throw Error("素材内容无效");
    await fsp.writeFile(temp, bytes);
    await fsp.rename(temp, file);
  } finally { await fsp.rm(temp, {force:true}); }
}
async function resource(request) {
  const url = new URL(request.url);
  if (url.hostname !== "app") return new Response(null,{status:404});
  if (url.pathname === "/catalog.json" && checkoutCatalog) {
    return new Response(checkoutCatalog, {headers:{"Content-Type":"application/json"}});
  }
  let file;
  if (url.pathname === "/media") {
    const source = url.searchParams.get("url");
    if (!sources.has(source)) return new Response(null,{status:404});
    if(assets){
      try{file=await assets.resolve(mediaKey(source))}
      catch{return new Response("Asset unavailable",{status:503})}
    }else file = cachedFile(source);
    if (!fs.existsSync(file)) {
      if(assets || offlineBundle || distribution.state)return new Response("Installed asset missing",{status:404});
      if (!inFlight.has(file)) inFlight.set(file,download(source,file).finally(()=>inFlight.delete(file)));
      try { await inFlight.get(file); }
      catch (err) { return new Response("素材下载失败 " + err.message,{status:502}); }
    }
  } else {
    const name = decodeURIComponent(url.pathname.slice(1)) || "index.html";
    if (!/^(poses\.json|range-trigger\.mjs|library\.mjs|jukebox\.mjs|portrait\.mjs|index\.html|style\.css|catalog\.json|ui\.mjs|stage\.mjs|i18n\.mjs|cinema\.mjs|art\/(?:cinema\/core-\d+|wall-native\/(?:c\d+_\d+|event-[\w-]+))\.json|vendor\/burst\/[\w-]+\.(?:js|mjs)|art\/(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpg|ogg|wav|atlas|skel|webm|mp4)|vendor\/spine-4\.[01]\.mjs)$/.test(name)) return new Response(null,{status:404});
    if(assets && name.startsWith("art/")){
      try{file=await assets.resolve("app/"+name)}
      catch{return new Response("Asset unavailable",{status:503})}
    }else file = distribution.file("app/"+name);
    if(!file)return new Response(null,{status:404});
  }
  if(/\.(mp4|webm|wav|ogg|mp3)$/i.test(file)){
    const stat=await fsp.stat(file).catch(()=>null);
    if(!stat?.isFile())return new Response(null,{status:404});
    const size=stat.size,range=request.headers.get("range");
    const headers={"Content-Type":types[path.extname(file)],"Accept-Ranges":"bytes"};
    let start=0,end=size-1;
    if(range){
      const m=/^bytes=(\d*)-(\d*)$/i.exec(range);
      if(!m || (!m[1]&&!m[2]))return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
      start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
      end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
      if(start>end || start>=size)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
      headers["Content-Range"]="bytes "+start+"-"+end+"/"+size;
    }
    headers["Content-Length"]=String(end-start+1);
    const body=request.method==="HEAD" || !size?null:Readable.toWeb(fs.createReadStream(file,{start,end}));
    return new Response(body,{status:range?206:200,headers});
  }
  const headers = {};
  if (request.headers.has("range")) headers.Range = request.headers.get("range");
  const response = await net.fetch(pathToFileURL(file).href,{headers});
  const resultHeaders = new Headers(response.headers);
  resultHeaders.set("Content-Type",types[path.extname(file)] || "application/octet-stream");
  return new Response(response.body,{status:response.status,headers:resultHeaders});
}
let win, normal, petBounds, compact = false, lobbyOnTop = false;
distribution.attach(require("electron"),()=>win);
let petDrag, tray, tagTimer, lastTag=0;
function labelAudioSessions(){
  if(!windows || tagTimer)return;
  tagTimer=setTimeout(()=>{
    tagTimer=null;if(!win || win.isDestroyed())return;
    lastTag=Date.now();
    const pids=[...new Set([process.pid,...app.getAppMetrics().map(m=>m.pid)])];
    require("node:child_process").execFile(path.join(__dirname,"AudioSession.exe"),[taskbarIcon,...pids.map(String)],{windowsHide:true,timeout:5000},()=>{});
  },Math.max(500,lastTag+15000-Date.now()));
}
ipcMain.on("audio-device-change",event=>{if(event.sender===win?.webContents)labelAudioSessions()});
function restoreWindow(){
  if(!win || win.isDestroyed())return;
  if(win.isMinimized())win.restore();
  win.show();win.focus();
}
ipcMain.on("master-mute",(event,value)=>{
  if(event.sender===win?.webContents && typeof value==="boolean")event.sender.setAudioMuted(value);
});
ipcMain.on("pet-drag",(event,phase,x,y)=>{
  if(!compact || event.sender!==win?.webContents)return;
  if(phase==="end"){petDrag=null;return}
  if(!Number.isFinite(x) || !Number.isFinite(y))return;
  const cursor={x:Math.round(x),y:Math.round(y)};
  if(phase==="start"){petDrag={cursor,bounds:win.getBounds()};return}
  if(phase!=="move" || !petDrag)return;
  const {bounds,cursor:start}=petDrag;
  win.setBounds(onScreen({...bounds,x:bounds.x+cursor.x-start.x,y:bounds.y+cursor.y-start.y},[220,280]));
});
function onScreen(bounds, minimum) {
  if (!bounds || !["x","y","width","height"].every(k=>Number.isSafeInteger(bounds[k]))) return null;
  const area=screen.getDisplayMatching(bounds).workArea;
  const width=Math.min(area.width,Math.max(minimum[0],bounds.width));
  const height=Math.min(area.height,Math.max(minimum[1],bounds.height));
  const x=Math.min(area.x+area.width-width,Math.max(area.x,bounds.x));
  const y=Math.min(area.y+area.height-height,Math.max(area.y,bounds.y));
  return {x,y,width,height};
}
function syncAlwaysOnTop() {
  // Keep the saved lobby preference while a maximized Windows lobby yields to other apps.
  const pinned=compact || (lobbyOnTop && !(windows && win.isMaximized()));
  if(win.isAlwaysOnTop()!==pinned)win.setAlwaysOnTop(pinned);
}
function toggleMaximize() {
  if(compact)return;
  if(win.isMaximized())win.unmaximize();
  else win.maximize();
}
function togglePet(value) {
  if (!win || compact === value) return;
  compact = value;
  petDrag=null;
  if (value) {
    normal = win.getNormalBounds();
    if (win.isMaximized()) win.unmaximize();
    const area = screen.getDisplayMatching(normal).workArea;
    win.setMinimumSize(220,280);
    win.setBounds(onScreen(petBounds || {x:area.x+area.width-340,y:area.y+area.height-490,width:320,height:470},[220,280]));
  } else {
    petBounds=win.getBounds();
    win.setMinimumSize(320,340);
    win.setBounds(normal);
  }
  syncAlwaysOnTop();
  win.webContents.send("pet",value);
}
ipcMain.handle("get-pet-mode",()=>compact);
ipcMain.on("lobby-on-top",(event,value)=>{
  if(event.sender!==win?.webContents || typeof value!=="boolean") return;
  lobbyOnTop=value;
  syncAlwaysOnTop();
});
ipcMain.on("window-action", (event, name) => {
  if (event.sender !== win?.webContents) return;
  if (name === "pet") togglePet(!compact);
  if (name === "minimize") win.minimize();
  if (name === "close") win.close();
  if (name === "maximize") toggleMaximize();
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance",()=>{ restoreWindow(); });
  app.whenReady().then(async ()=>{
    const liteFile=path.join(__dirname,"asset-index.json.gz");
    const lite=!distribution.state && fs.existsSync(liteFile);
    if(!lite && !offlineBundle)await fsp.mkdir(media,{recursive:true});
    if(mac){
      app.on("activate",restoreWindow);
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        {role:"appMenu"},{role:"editMenu"},{role:"windowMenu"}
      ]));
    }
    const catalog=JSON.parse(await fsp.readFile(distribution.file("app/catalog.json"),"utf8"));
    const editionFile=path.resolve(__dirname,"../.doro-edition");
    if(!lite && !offlineBundle && !distribution.state && fs.existsSync(editionFile)){
      const edition=(await fsp.readFile(editionFile,"utf8")).trim();
      if(edition==="basic")Object.assign(catalog,{edition:"characters",events:[],bursts:[]});
      else if(edition==="full")catalog.edition="full";
      checkoutCatalog=JSON.stringify(catalog);
    }
    index(catalog);
    const poses=JSON.parse(await fsp.readFile(distribution.file("app/poses.json"),"utf8"));
    for(const [id,pair] of Object.entries(poses))for(const [pose,files] of Object.entries(pair)){
      for(const name of files)sources.add(poseRoot+id+"/"+pose+"/"+name);
    }
    if(catalog.edition==="lite"){
      if(!lite)throw Error("Missing Lite index");
      assets=openAssets(liteFile,path.dirname(__dirname),path.join(app.getPath("userData"),"assets"),sources,
        (url,options)=>net.fetch(url,options),progress=>{
          if(win && !win.isDestroyed())win.webContents.send("asset-progress",progress);
        });
      ipcMain.handle("assets",(event,type,arg,job)=>{
        if(event.sender!==win?.webContents)throw Error("Invalid window");
        return assets.action(type,arg,job);
      });
      app.on("before-quit",()=>assets.cancel());
    }
    protocol.handle("lobby",resource);
    const area = screen.getPrimaryDisplay().workAreaSize;
    const prefsFile=path.join(app.getPath("userData"),lite?"lite-window.json":"window.json");
    let saved={};
    try { saved=JSON.parse(await fsp.readFile(prefsFile,"utf8")) || {}; } catch {}
    petBounds=onScreen(saved.petBounds,[220,280]);
    win = new BrowserWindow({title:"Doro Desktop",icon:taskbarIcon,width:Math.min(1160,area.width),height:Math.min(740,area.height),minWidth:320,minHeight:340,
      ...onScreen(saved.normal,[320,340]),
      frame:false,transparent:true,backgroundColor:"#00000000",show:false,
      ...(mac?{hasShadow:false}:{}),
      ...(windows || mac?{fullscreenable:false}:{}),
      webPreferences:{preload:path.join(__dirname,"preload.cjs"),contextIsolation:true,sandbox:true,nodeIntegration:false}});
    if(windows){
      win.setAppDetails({appId,appIconPath:taskbarIcon,appIconIndex:0,relaunchCommand:`"${process.execPath}" "${__dirname}"`+(distribution.stateFile?' "--doro-state='+distribution.stateFile+'"':""),relaunchDisplayName:"Doro Desktop"});
      win.on("maximize",syncAlwaysOnTop);
      win.on("unmaximize",syncAlwaysOnTop);
      // Route Electron's default F11 accelerator through the frameless maximize button.
      win.webContents.on("before-input-event",(event,input)=>{
        if(input.key!=="F11" || input.alt || input.control || input.shift || input.meta)return;
        event.preventDefault();
        if(input.type==="keyDown" && !input.isAutoRepeat)toggleMaximize();
      });
    }
    win.webContents.on("media-started-playing",labelAudioSessions);
    tray=new Tray(mac?nativeImage.createFromPath(taskbarIcon).resize({width:18}):taskbarIcon);
    tray.setToolTip("Doro Desktop");
    tray.setContextMenu(Menu.buildFromTemplate([{label:"Doro Desktop",click:restoreWindow},{role:"quit"}]));
    if(!mac){
      tray.on("click",restoreWindow);
      win.on("minimize",event=>{event.preventDefault();win.hide()});
    }
    win.on("closed",()=>{tray?.destroy();tray=null});
    win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
    win.webContents.on("will-navigate",e=>e.preventDefault());
    if(saved.compact===true) togglePet(true);
    win.on("close",()=>{
      const state={normal:compact?normal:win.getNormalBounds(),petBounds:compact?win.getBounds():petBounds,compact};
      try {fs.writeFileSync(prefsFile+".tmp",JSON.stringify(state));fs.renameSync(prefsFile+".tmp",prefsFile);} catch {}
    });
    win.once("ready-to-show",()=>win.show());
    await win.loadURL("lobby://app/");
  });
  app.on("window-all-closed",()=>app.quit());
}

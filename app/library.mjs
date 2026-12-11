import {battleRig} from "./portrait.mjs";

const format=n=>n>=2**30?(n/2**30).toFixed(2)+" GiB":(n/2**20).toFixed(1)+" MiB";
const bridge=window.desktop;
function paths(value,lang,result=new Set()){
  if(typeof value==="string"){
    if(value.startsWith("/art/") || value.startsWith("https://"))result.add(value);
  }else if(value && typeof value==="object"){
    for(const [key,child] of Object.entries(value)){
      if(key==="voices" && lang)paths(child[lang],lang,result);
      else paths(child,lang,result);
    }
  }
  return result;
}
const el=(tag,cls,text)=>{
  const node=document.createElement(tag);node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
};
const button=(text,handler,cls="action")=>{
  const b=el("button",cls,text);b.onclick=handler;return b;
};

export async function createLibrary({catalog,poses,items,prefs,slots,t,notice}){
  let files,bytes,offline,sequence=0,active,refreshPanel;
  const jobs=new Map(),progress=el("section","transfer");
  const title=el("strong",""),amount=el("span",""),meter=el("progress","");
  progress.hidden=true;progress.setAttribute("role","status");
  const cancel=button("×",()=>bridge.assets("cancel"));
  progress.append(title,amount,cancel,meter);document.body.append(progress);
  const loaded=new Set();
  async function refresh(){
    const state=await bridge.assets("info");
    files=new Map();bytes=state.bytes;offline=state.offline;loaded.clear();
    for(const [source,size,local,key] of state.files){
      files.set(source,{size,local,key});
      if(local)loaded.add(key);
    }
  }
  await refresh();
  function show(){
    const job=jobs.get(active);
    progress.hidden=!job;
    if(!job)return;
    title.textContent=job.title;
    cancel.title=t("stopDownload");
    meter.max=job.total||1;meter.value=job.loaded;
    const value=job.checking?String:format;
    amount.textContent=value(job.loaded)+" / "+value(job.total);
  }
  bridge.onAssetProgress(p=>{
    const job=jobs.get(p.job);
    if(job){Object.assign(job,p);active=p.job;show()}
  });
  const missing=source=>!loaded.has(files.get(source)?.key);
  function sizeOf(sources){
    const unique=new Map();
    for(const source of sources)if(missing(source)){
      const row=files.get(source);if(row)unique.set(row.key,row.size);
    }
    return [...unique.values()].reduce((a,b)=>a+b,0);
  }
  async function run(type,sources,label){
    const id=++sequence,total=type==="get"?sizeOf(sources):0;
    if(type==="get" && total && offline){notice(t("offlineMissing"));return false}
    jobs.set(id,{title:label,total,loaded:0});
    if(total || type==="verify"){active=id;show()}
    try{
      const result=await bridge.assets(type,[...sources],id);
      if(type==="get"){
        for(const source of sources){
          const row=files.get(source);
          if(!loaded.has(row.key)){bytes+=row.size;loaded.add(row.key)}
        }
      }else if(type==="verify")notice(t("badFiles")+" · "+result);
      return true;
    }catch(error){
      await refresh();
      if(!/abort/i.test(error.message))notice(t(offline?"offlineMissing":"downloadFailed"));
      return false;
    }finally{
      jobs.delete(id);active=[...jobs.keys()].at(-1);show();
      if(refreshPanel?.closest("aside")?.dataset.page==="resources")await panel(refreshPanel);
    }
  }
  function related(key,item,lang=prefs.dub){
    if(key==="battle"){
      const code=item.code,base=code.split("_")[0],pair=poses[item.dbId];
      if(!pair)return [];
      return [battleRig(item.dbId,"cover",pair),battleRig(item.dbId,"aim",pair),
        catalog.combatSounds[base],catalog.combatSounds[code],catalog.chargeSounds,
        catalog.reloadLines[code]||catalog.reloadLines[base]];
    }
    if(key==="favorites"){
      const actor=items.characters.find(a=>!a.skin && a.code.split("_")[0]===item.id.replace(/^favorite_/,""));
      return [item,actor?.touch,actor?.idle];
    }
    if(key==="characters" && lang && ["c8004_00","c8005_00","c233_80","c260_80"].includes(item.code)){
      return [item,...[...item.touch,...item.idle].filter(l=>!l.voices?.[lang]).map(l=>l.voices?.zh)];
    }
    return item;
  }
  const sourcesFor=(key,item,lang=prefs.dub)=>paths(related(key,item,lang),lang);
  const get=(key,item,label,lang)=>run("get",sourcesFor(key,item,lang),label||t(key));
  function mark(node,key,item){
    const n=sizeOf(sourcesFor(key,item));
    if(n){node.classList.add("remote");node.title=[node.title,t("download"),format(n)].filter(Boolean).join(" · ")}
  }
  const groups={
    characters:items.characters.map(a=>[a.model,a.extra]),
    dub:items.characters.map(a=>[a.touch,a.idle]),
    battle:items.characters.map(a=>related("battle",a)),
    backgrounds:items.backgrounds,music:items.music,events:items.events,bursts:items.bursts,favorites:items.favorites
  };
  const sets=Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,paths(v)]));
  const basic=new Set(["characters","dub","battle","backgrounds","music"].flatMap(k=>[...sets[k]]));
  const all=new Set(files.keys());
  function retained(){
    const keep=new Set();
    for(const slot of slots){
      for(const key of new Set([slot.kind,"characters","backgrounds"])){
        const item=items[key]?.find(i=>(i.id??i.name)===slot[key]);
        if(item){paths(related(key,item,null),null,keep);if(key==="characters")paths(related("battle",item),null,keep)}
      }
      const ids=new Set([slot.music,...slot.playlist]);
      for(const track of items.music)if(ids.has(track.id))paths(track,null,keep);
    }
    return keep;
  }
  function confirmAction(b,label,action){
    if(!b.dataset.confirm){
      const old=b.textContent;b.dataset.confirm="1";b.textContent=label;
      setTimeout(()=>{delete b.dataset.confirm;b.textContent=old},5000);return;
    }
    b.disabled=true;action();
  }
  let panelId=0;
  async function panel(list){
    const token=++panelId;
    refreshPanel=list;
    await refresh();
    if(token!==panelId || !list.isConnected || list.closest("aside")?.dataset.page!=="resources")return;
    list.replaceChildren();
    const header=el("div","cache-head");
    header.append(el("span","",t("downloaded")),el("strong","",format(bytes)));
    const toggle=el("label","row",t("offlineOnly")),box=el("input","");
    box.type="checkbox";box.checked=offline;
    box.onchange=async()=>{await bridge.assets("offline",box.checked);await panel(list)};
    toggle.append(box);
    list.append(header,toggle);
    const add=(parent,key,sources)=>{
      const size=sizeOf(sources);
      const b=button(size?t("download")+" "+format(size):t("ready"),()=>{
        confirmAction(b,t("confirmGet"),()=>run("get",sources,t(key)));
      },"chip");
      b.disabled=offline||!size||jobs.size>0;
      parent.append(b);
    };
    for(const [key,set] of Object.entries(sets)){
      const row=el("div","cache-row"),col=el("div","");
      const entries=groups[key].map(value=>paths(value,prefs.dub)).filter(set=>set.size);
      const count=entries.filter(item=>!sizeOf(item)).length;
      col.append(el("strong","",t(key)),el("small","",count+" / "+entries.length));row.append(col);
      add(row,key,set);list.append(row);
    }
    const actions=el("div","actions");
    add(actions,"basicFiles",basic);add(actions,"allFiles",all);
    [...actions.children].forEach((b,i)=>{b.textContent=t(i?"allFiles":"basicFiles")+" · "+b.textContent});
    const verify=button(t("verifyFiles"),()=>run("verify",[],t("verifyFiles")));
    const clean=button(t("cleanUnused"),()=>confirmAction(clean,t("confirm"),()=>run("clean",retained(),t("cleanUnused"))));
    verify.disabled=clean.disabled=!!jobs.size;
    actions.append(verify,clean);list.append(actions,el("p","hint",t("keepHint")));
  }
  return {get,mark,panel,album:tracks=>run("get",paths(tracks),tracks[0].album),
    albumSize:tracks=>sizeOf(paths(tracks)),format};
}

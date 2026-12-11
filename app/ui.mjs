import {Stage,mediaUrl} from "./stage.mjs";
import {languages,translate} from "./i18n.mjs";

import {RangeTrigger} from "./range-trigger.mjs";
import {Jukebox} from "./jukebox.mjs";
import {battleRig,expressionLabel} from "./portrait.mjs";
const poses=await (await fetch("/poses.json")).json();
const $=id=>document.getElementById(id);
const catalog=await (await fetch("/catalog.json")).json();
const lite=catalog.edition==="lite";
const items={...catalog,favorites:catalog.events.filter(e=>e.favorite),events:catalog.events.filter(e=>!e.favorite)};
const wallTypes=["events","bursts","favorites"].filter(k=>items[k].length);
const id=i=>i.id ?? i.name;
const lookup=(kind,value)=>items[kind]?.find(i=>value!=null && String(id(i))===String(value));
const readStore=key=>{try{return JSON.parse(localStorage.getItem(key)) || {}}catch{return {}}};
const storageKey=({lite:"doroLite",characters:"doroCharacters",music:"doroMusic",walls:"doroWalls"})[catalog.edition] || "doroDesktop";
const old=readStore("outpost"), saved=localStorage.getItem(storageKey)?readStore(storageKey):
  (catalog.edition==="full"?readStore("doroCharacters"):{});
const prefs={lang:"zh",dub:"ja",pin:false,interval:60,musicVol:28,voiceVol:75,fxVol:55,fill:false,masterMute:false,musicMute:false,deckFold:false};
for(const key of Object.keys(prefs)) prefs[key]=saved.settings?.[key] ?? old[key] ?? prefs[key];
if(!(prefs.lang in languages))prefs.lang="zh";
if(!(prefs.dub in languages))prefs.dub="ja";
const first=lite?{kind:"characters",characters:"char_201001",backgrounds:"lobby-1001",music:2}:{kind:old.kind || "characters",characters:old.characters || "char_201001",backgrounds:old.backgrounds || id(items.backgrounds[0]),music:old.music ?? null,events:old.events || items.events[0]?.id,bursts:old.bursts || items.bursts[0]?.id};
if(first.kind==="events" && lookup("favorites",first.events)){first.kind="favorites";first.favorites=first.events;}
function starterSlots(){
  const result=[first];
  if(lite)return result;
  const anchor=items.characters.find(c=>c.code==="c355_00"),glass=lookup("bursts","c511_01_skillcut");
  const hangar=lookup("backgrounds","lobby-1001");
  if(anchor && hangar && (first.kind!=="characters" || first.characters!==anchor.id || first.backgrounds!==id(hangar)))
    result.push({...first,kind:"characters",characters:anchor.id,backgrounds:id(hangar),music:lookup("music",9180006)?.id ?? null});
  if(glass && (first.kind!=="bursts" || first.bursts!==glass.id))
    result.push({...first,kind:"bursts",characters:glass.character,bursts:glass.id,music:lookup("music",9080017)?.id ?? null});
  return result;
}
const slots=Array.isArray(saved.slots) && saved.slots.length?saved.slots:starterSlots();
const defaultView=()=>({zoom:1,x:0,y:0});
for(const s of slots){
  if(!s.view || ![s.view.zoom,s.view.x,s.view.y].every(Number.isFinite)){
    s.view=defaultView();
    if((saved.settings?.frame ?? old.frame)==="portrait")s.view.legacyZoom=Math.min(150,Math.max(75,Number(saved.settings?.zoom ?? old.zoom)||100));
  }
  s.view.zoom=Math.max(.5,Math.min(4,s.view.zoom));
  if(s.kind==="costumes"){
    s.kind="characters";
    if(lookup("characters",s.costumes))s.characters=s.costumes;
  }
  delete s.costumes;
  if(!lookup("characters",s.characters))s.characters=lookup("characters","char_201001")?.id || items.characters[0].id;
  if(!lookup(s.kind,s[s.kind]))s.kind="characters";
  if(!lookup("backgrounds",s.backgrounds))s.backgrounds=id(items.backgrounds[0]);
  s.music=lookup("music",s.music)?.id ?? null;
}
let index=Math.max(0,Math.min(slots.length-1,Number(saved.index)||0));
const slot=()=>slots[index];
const save=()=>localStorage.setItem(storageKey,JSON.stringify({version:3,settings:prefs,slots,index}));
const t=key=>translate(key,prefs.lang);
const name=i=>i?.names?.[prefs.lang] || (prefs.lang==="zh"?i?.name:i?.alias || i?.name) || "";
const speakers=new Map(items.characters.filter(c=>!c.skin).map(c=>[c.code.split("_")[0],c]));
const selected=(key)=>lookup(key,slot()[key]);
const slotTitle=s=>s.title || name(lookup(s.kind,s[s.kind]));
const thumb=(i,kind)=>kind==="characters"?i.icon:kind==="backgrounds"?i.thumb || i.url:i.thumb || i.icon;
const stage=new Stage($("stage")),voice=new Audio();
const library=lite?await (await import("./library.mjs")).createLibrary({catalog,poses,items,prefs,slots,t,notice}):null;
const jukebox=new Jukebox(items.music,slot,save,updateDeck,()=>notice(t("failed")),
  library?async track=>{
    const ready=await library.get("music",track,track.name);
    if(ready && pane==="music"){
      const row=list.querySelector(`[data-track="${track.id}"]`);
      row?.classList.remove("remote");
      row?.removeAttribute("title");
      if(album===track.album)updateAlbumDownload();
    }
    return ready;
  }:null);
slots.forEach(s=>jukebox.normalize(s));
let generation=0, bgRequest=0, speechToken=0, lastLine, idleTimer, fadeTimer, hideTimer, statusTimer, pet=false;
let crouch=false,creating=false,panMode=false;
let selection=0;
let pane="", album="", query="",corp="",rarity="", confirmDelete=false;
let group="lobby";
let effectTimers=[],playingFx=new Set(), audioContext,clickBuffer;
function notice(message,sticky=false){
  clearTimeout(statusTimer);$("status").textContent=message;$("status").hidden=!message;
  if(message && !sticky)statusTimer=setTimeout(()=>$("status").hidden=true,2400);
}
function cancelVoice(){
  speechToken++;voice.onended=null;voice.pause();voice.removeAttribute("src");voice.load();
  clearTimeout(fadeTimer);clearTimeout(hideTimer);$("caption").hidden=true;
}
function stopFx(){
  effectTimers.forEach(clearTimeout);effectTimers=[];
  for(const a of playingFx){a.pause();a.removeAttribute("src");a.load()}playingFx.clear();
}
function resetIdle(){
  clearTimeout(idleTimer);
  if(stage.canSpeak() && !trigger.profile && prefs.interval && !document.hidden)
    idleTimer=setTimeout(()=>interact("idle"),prefs.interval*1000);
}
function levels(){
  stage.fill=!!prefs.fill;
  document.body.classList.toggle("wall-fill",stage.fill);
  jukebox.audio.volume=prefs.musicVol/100;jukebox.audio.muted=prefs.musicMute;
  window.desktop.masterMute(!!prefs.masterMute);
  if(combatGain)combatGain.gain.value=prefs.masterMute?0:prefs.fxVol/100;
  updateDeck();voice.volume=prefs.voiceVol/100;
  for(const a of playingFx)a.volume=Math.min(1,prefs.fxVol*a.cueVolume/100);
}
function lineFor(lines){
  if(!lines?.length)return null;
  const voiced=lines.filter(x=>x.voices?.[prefs.dub]);
  const all=voiced.length?voiced:lines;
  const pool=all.length>1?all.filter(x=>x!==lastLine):all;
  return pool[Math.floor(Math.random()*pool.length)];
}
function positionCaption(){
  const caption=$("caption");
  if(caption.hidden)return;
  const width=innerWidth,height=innerHeight;
  const anchor=stage.captionAnchor || {x:width/2,y:height*.54};
  const margin=Math.max(8,Math.min(24,width*.045));
  const left=Math.max(margin,Math.min(width-caption.offsetWidth-margin,anchor.x-Math.min(width*.38,220)));
  // Reserve space for the 24px rise, title bar and bottom controls.
  const bottom=Math.max(56,height*.12);
  const lastTop=height-bottom-caption.offsetHeight;
  const firstTop=Math.min(Math.max(60,height*.18),lastTop);
  const top=Math.max(28,Math.max(firstTop,Math.min(anchor.y,lastTop)));
  caption.style.left=Math.round(left)+"px";
  caption.style.top=Math.round(top)+"px";
}
stage.onCaptionAnchorChange=positionCaption;
window.addEventListener("resize",positionCaption);
new ResizeObserver(positionCaption).observe($("caption"));
async function speak(line,actor){
  cancelVoice();if(!line)return;
  lastLine=line;const token=speechToken,caption=$("caption"),sub=line.texts?.[prefs.lang] || t("missingSub");
  caption.children[0].textContent=name(speakers.get(actor.code?.split("_")[0]) || actor);caption.children[1].textContent=sub;
  caption.style.setProperty("--accent",actor.color || "#39baff");caption.classList.remove("fade");
  const reading=Math.min(11000,Math.max(2600,sub.length*100));
  caption.style.setProperty("--time",reading+"ms");void caption.offsetWidth;caption.hidden=false;
  positionCaption();
  const fade=()=>{if(token!==speechToken)return;caption.classList.add("fade");hideTimer=setTimeout(()=>{if(token===speechToken)caption.hidden=true},210)};
  const cnExclusive=["c8004_00","c8005_00","c233_80","c260_80"].includes(actor.code);
  const url=line.voices?.[prefs.dub] || (cnExclusive && line.voices?.zh);
  if(cnExclusive && url && !line.voices?.[prefs.dub])notice(t("cnVoice"));
  if(!url){fadeTimer=setTimeout(fade,reading);notice(t("noDub"));return}
  voice.src=mediaUrl(url);voice.onended=fade;
  try{await voice.play();if(token===speechToken && Number.isFinite(voice.duration))caption.style.setProperty("--time",Math.max(300,voice.duration*1000)+"ms")}
  catch{if(token===speechToken){notice(t("failed"));fadeTimer=setTimeout(fade,reading)}}
}
function interact(kind){
  if(!stage.canSpeak())return;
  let actor=pet?current():selected("characters");
  if(!pet && slot().kind==="bursts")actor=lookup("characters",selected("bursts").character);
  if(!pet && slot().kind==="favorites"){
    actor=speakers.get(selected("favorites").id.replace(/^favorite_/,""));
    if(kind==="touch")stage.tapWallpaper();
  }
  if(!actor || (pet && displayKind()!=="characters"))return;
  const line=lineFor(actor[kind]);
  if(!crouch)stage.react(line?.motion,kind);speak(line,actor);resetIdle();
}
function burstAudio(b){
  stopFx();cancelVoice();
  if(b.lines?.length)speak(lineFor(b.lines),lookup("characters",b.character) || b);
  if(!prefs.fxVol)return;
  for(const cue of b.cues || []){
    const a=new Audio(mediaUrl(cue.url));a.preload="auto";a.cueVolume=cue.volume ?? 1;
    a.volume=Math.min(1,prefs.fxVol*a.cueVolume/100);playingFx.add(a);
    effectTimers.push(setTimeout(()=>{
      if(cue.clip)a.currentTime=cue.clip;
      a.play().catch(()=>{if(playingFx.has(a))notice(t("failed"))});
      effectTimers.push(setTimeout(()=>{a.pause();playingFx.delete(a)},cue.duration*1000));
    },cue.start*1000));
  }
}
stage.onBurstIdle=resetIdle;
function replay(){if(stage.replay){clearTimeout(idleTimer);stage.replay();burstAudio(selected("bursts"))}}
function petActor(){
  if(slot().kind==="bursts")return lookup("characters",selected("bursts")?.character);
  if(slot().kind==="favorites")return speakers.get(selected("favorites")?.id.replace(/^favorite_/,""));
  if(slot().kind==="characters")return selected("characters");
}
function displayKind(){return pet && petActor()?"characters":slot().kind}
function current(){return (pet && petActor()) || selected(slot().kind)}
function framingControls(){
  const percent=Math.round(stage.view.zoom*100);
  $("actorZoom").value=percent;$("zoomLevel").textContent=percent+"%";
  $("actorZoom").setAttribute("aria-valuetext",percent+"%");
}
async function show(){
  cancelTrigger();const token=++generation;cancelVoice();stopFx();clearTimeout(idleTimer);lastLine=null;
  const kind=displayKind(), item=current();
  closeFaces();surface.classList.remove("range");meter.hidden=true;
  const pair=kind==="characters" && poses[item.dbId];
  const useCover=crouch && !pet && !!pair;
  panMode=false;$("panToggle").hidden=!useCover;
  updatePanMode();
  $("poseToggle").hidden=!pair;$("poseToggle").title=t(useCover?"stand":"cover");
  $("poseToggle").setAttribute("aria-label",$("poseToggle").title);
  $("poseToggle").setAttribute("aria-pressed",String(useCover));$("retry").hidden=true;
  stage.view=pet?defaultView():slot().view;
  $("framing").hidden=pet || kind!=="characters";framingControls();
  document.body.classList.toggle("wallpaper",wallTypes.includes(kind));
  $("replay").hidden=true;$("stage").setAttribute("aria-label",name(item));
  if(kind==="bursts" && item.recordingPending && !item.presentation){
    stage.clear();notice(name(item)+" · "+t("recordingPending"),true);return;
  }
  notice(t("loading")+" · "+name(item),true);
  try{
    const model=useCover?{...item,extra:null,default:"cover",model:battleRig(item.dbId,"cover",pair),aimRig:battleRig(item.dbId,"aim",pair)}:item;
    await stage.show(model,kind);if(token!==generation)return;
    if(!useCover && kind==="characters" && slot().face?.[item.id])stage.selectFace?.(slot().face[item.id]);
    surface.classList.toggle("range",useCover);
    if(useCover){
      const profile=fireProfile();
      surface.setAttribute("aria-label",name(item)+" · "+t({auto:"fireAuto",release:"fireRelease",chargeAuto:"fireChargeAuto"}[profile.mode]));
      prepareCombatAudio();
    }
    framingControls();save();notice("");resetIdle();
    if(kind==="bursts"){$("replay").hidden=false;burstAudio(item)}
  }catch(e){
    if(token!==generation)return;
    if(useCover){crouch=false;await show();if(generation===token+1 && stage.ready)notice(t("failed")+" · "+e.message);return}
    stage.clear();notice(t("failed")+" · "+e.message,true);$("retry").hidden=false;
  }
}
async function background(){
  const token=++bgRequest,img=new Image();img.src=mediaUrl(selected("backgrounds").url);
  try{await img.decode();if(token===bgRequest)$("backdrop").style.backgroundImage='url("'+img.src+'")'}
  catch{if(token===bgRequest)notice(t("failed"))}
}
function music(){jukebox.sync()}
function updateDeck(){
  const track=jukebox.current,deck=$("deck");deck.hidden=pet || !items.music.length;
  deck.classList.toggle("folded",prefs.deckFold);
  if(prefs.deckFold || deck.hidden)closeDeckQueue();
  deck.classList.toggle("spinning",!!track && !jukebox.audio.paused);
  $("trackTitle").textContent=track?.name || t("noMusic");
  const cover=track && catalog.albums[track.album],disc=$("disc").firstElementChild;
  if(cover && disc.dataset.cover!==cover){disc.src=mediaUrl(cover);disc.dataset.cover=cover}
  disc.hidden=!cover;
  $("songPlay").textContent=jukebox.audio.paused?"▶":"Ⅱ";
  $("songMute").setAttribute("aria-pressed",String(prefs.musicMute));
  $("songMix").setAttribute("aria-pressed",String(slot().musicMode!=="order"));
  for(const key of ["songPrev","songNext","songPlay"])$(key).disabled=!track;
  $("songQueue").disabled=!jukebox.pool().length;
  if(!$("deckQueue").hidden)renderDeckQueue();
  $("deckVolume").value=prefs.musicVol;
  if($("opt-musicVol"))$("opt-musicVol").value=prefs.musicVol;
  for(const [key,label] of Object.entries({disc:"fold",songPrev:"prevSong",songNext:"nextSong",songPlay:"pausePlay",songMute:"musicMute",songMix:"shuffle",deckVolume:"musicVol",songQueue:"queue"})){
    $(key).title=t(label);$(key).setAttribute("aria-label",t(label));
  }
}
function closeDeckQueue(){
  $("deckQueue").hidden=true;$("songQueue").setAttribute("aria-expanded","false");
}
function renderDeckQueue(){
  const ids=jukebox.pool(),list=$("deckTracks"),panel=$("deckQueue");
  if(!ids.length){closeDeckQueue();return}
  panel.firstElementChild.textContent=t("queue")+" · "+ids.length;
  const signature=ids.join(",")+"|"+prefs.lang;
  if(panel.dataset.key!==signature){
    panel.dataset.key=signature;
    list.replaceChildren(...ids.map((id,i)=>{
      const track=jukebox.tracks.get(id),row=button("",()=>{
        slot().music=id;save();
        if(jukebox.current===track && jukebox.audio.paused)jukebox.toggle();else music();
      },"deck-song");
      row.dataset.id=id;row.title=track.name+" · "+track.artist;
      row.append(element("small","",String(i+1)),element("span","",track.name));return row;
    }));
  }
  for(const row of list.children)row.setAttribute("aria-current",String(row.dataset.id===String(slot().music)));
}
$("songQueue").onclick=()=>{
  if(!$("deckQueue").hidden){closeDeckQueue();return}
  closePanel();$("deckQueue").hidden=false;$("songQueue").setAttribute("aria-expanded","true");
  renderDeckQueue();$("deckTracks").querySelector('[aria-current=true]')?.scrollIntoView({block:"nearest"});
};
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#deck"))closeDeckQueue()});
function mode(value){
  const s=slot();if(value!=="allRandom" && !s.playlist.length && s.music)s.playlist.push(s.music);s.musicMode=value;
  if(value==="allRandom")s.music=jukebox.pick(jukebox.pool());
  jukebox.normalize(s);save();music();
}
$("disc").onclick=()=>{prefs.deckFold=!prefs.deckFold;save();updateDeck()};
$("songPlay").onclick=()=>jukebox.toggle();
$("songPrev").onclick=()=>jukebox.step(-1);$("songNext").onclick=()=>jukebox.step(1);
$("songMute").onclick=()=>{prefs.musicMute=!prefs.musicMute;levels();save()};
$("songMix").onclick=()=>{mode(slot().musicMode==="order"?(slot().playlist.length?"shuffle":"allRandom"):"order");if(pane==="music")render()};
$("deckVolume").oninput=e=>{prefs.musicVol=Number(e.target.value);levels();save()};
function refresh(){crouch=false;save();chrome();background();show();music()}
function go(i){if(i===index)return;index=(i+slots.length)%slots.length;closePanel();refresh()}
function chrome(){
  document.documentElement.lang=prefs.lang;updateDeck();
  $("pet").textContent=t(pet?"lobby":"pet");
  for(const [key,label] of Object.entries({menu:"home",prev:"prev",next:"next",min:"min",max:"max",exit:"close",back:"back",dismiss:"close",retry:"retry",replay:"replay",actorZoom:"actorZoom",resetView:"resetView"})){
    $(key).title=t(label);$(key).setAttribute("aria-label",t(label));
  }
  $("prev").hidden=$("next").hidden=slots.length<2;
  $("search").placeholder=t("search");$("search").setAttribute("aria-label",t("search"));
}
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function button(text,fn,cls="action"){const e=element("button",cls,text);e.onclick=fn;return e}
function img(src){const e=element("img");e.loading="lazy";e.alt="";if(src)e.src=mediaUrl(src);return e}
function selectBox(title,value,options,change){
  const e=element("select");e.setAttribute("aria-label",title);
  for(const [v,label] of options){const o=element("option","",label);o.value=v;e.append(o)}
  e.value=value;e.onchange=()=>change(e.value);return e;
}
function closePanel(){selection++;creating=false;pane="";$("panel").hidden=true;confirmDelete=false}
function open(key,extra={}){
  selection++;
  closeDeckQueue();cancelTrigger();closeFaces();pane=key;
  if(key==="backgrounds")group=selected("backgrounds")?.group || (catalog.backgrounds.some(b=>b.group==="lobby")?"lobby":"extra");
  query="";album=extra.album || "";corp="";rarity="";confirmDelete=false;
  $("search").value="";$("panel").hidden=false;render();
}
function back(){
  if(creating && pane!=="create"){open("create");return}
  if(pane==="create"){creating=false;open("slots");return}
  if(pane==="home")closePanel();
  else if(pane==="music" && album)open("music");
  else if(pane==="queue")open("music");
  else if(wallTypes.includes(pane))open("walls");
  else open("home");
}
const list=$("content"), tools=$("tools"), actions=$("actions");
const labelFor=k=>k==="home"?"Doro Desktop":t(k);
function menuButton(key,fn,asset){
  const b=button("",fn,"route");if(asset)b.append(img(asset));b.append(element("span","",t(key)));b.dataset.route=key;return b;
}
function render(){
  $("panel").dataset.page=pane;
  const searchable=["characters","backgrounds","music",...wallTypes].includes(pane);
  $("search").hidden=!searchable;$("heading").textContent=album || labelFor(pane);
  list.replaceChildren();list.className="";list.scrollTop=0;tools.replaceChildren();actions.replaceChildren();actions.hidden=true;
  if(pane==="home"){
    list.append(menuButton("slots",()=>open("slots"),thumb(current(),displayKind())));
    for(const key of ["characters","backgrounds","walls","music",...(lite?["resources"]:[]),"options"]){
      const row=menuButton(key,()=>open(key));
      row.disabled=(key==="walls" && !wallTypes.length) || (key==="music" && !items.music.length);
      if(row.disabled)row.title=t("missingPack");
      list.append(row);
    }
    actions.hidden=false;
    for(const key of ["lang","dub"]){
      const row=element("label","language-choice",t(key));
      const control=selectBox(t(key),prefs[key],Object.entries(languages),async value=>{
        if(library && key==="dub"){
          const token=++selection;
          const ok=await library.get(displayKind(),current(),name(current()),value);
          if(token!==selection || !ok){control.value=prefs[key];return}
        }
        prefs[key]=value;cancelVoice();save();chrome();render();
        document.getElementById("opt-"+key)?.focus();
      });
      control.id="opt-"+key;row.append(control);actions.append(row);
    }
  }else if(pane==="resources"){library.panel(list)}
  else if(pane==="create"){
    for(const k of ["characters",...wallTypes])list.append(menuButton(k,()=>open(k),thumb(items[k][0],k)));
  }else if(pane==="slots"){renderSlots()}
  else if(pane==="queue"){renderQueue()}
  else if(pane==="walls"){
    for(const key of wallTypes){const row=items[key][0];list.append(menuButton(key,()=>open(key),thumb(row,key)))}
  }else if(pane==="options"){settings()}
  else{
    if(pane==="characters"){
      tools.append(selectBox(t("filter"),corp,[["",t("all")+" · "+t("filter")],...Array.from(new Set(items.characters.map(c=>c.corp))).map(x=>[x,x])],v=>{corp=v;render()}),
        selectBox(t("rarity"),rarity,[["",t("all")+" · "+t("rarity")],...["SSR","SR","R"].map(x=>[x,x])],v=>{rarity=v;render()}));

    }
    if(wallTypes.includes(pane))for(const k of wallTypes)tools.append(button(t(k),()=>open(k),"chip "+(k===pane?"on":"")));
    if(pane==="backgrounds" && catalog.backgrounds.some(b=>b.group==="lobby")){
      for(const [k,title] of [["lobby","gallery"],["extra","extraScenes"]])tools.append(button(t(title),()=>{group=k;render()},"chip "+(k===group?"on":"")));
    }
    if(pane==="music")renderMusic();else renderCards();
  }
}
function renderSlots(){
  const label=element("label","row",t("setName")),input=element("input");input.maxLength=60;input.value=slot().title || "";input.placeholder=slotTitle(slot());
  input.onchange=()=>{slot().title=input.value.trim();save();render()};label.append(input);list.append(label);
  const bar=element("div","actions");
  bar.append(button(t("create"),()=>{creating=true;open("create")},"action primary"));
  if(slots.length>1)bar.append(button(t(confirmDelete?"confirm":"remove"),()=>{
    if(!confirmDelete){confirmDelete=true;render();return}
    slots.splice(index,1);index=Math.min(index,slots.length-1);confirmDelete=false;refresh();render();
  }));list.append(bar);
  slots.forEach((s,n)=>{
    const i=lookup(s.kind,s[s.kind]),b=button("",()=>{index=n;refresh();open("home")},"slot "+(index===n?"on":""));
    b.append(img(thumb(i,s.kind)),element("span","",String(n+1).padStart(2,"0")+"  "+slotTitle(s)),element("small","",name(lookup("music",s.music)) || t("noMusic")));list.append(b);
  });
}
function matches(i){return [name(i),i.name,i.alias,i.artist,i.album,i.dbId,...Object.values(i.names || {})].some(v=>typeof v==="string" && v.toLocaleLowerCase().includes(query))}
const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){
    const clip=target.querySelector(".clip"),span=clip?.firstChild;if(!span)continue;
    const over=span.offsetWidth-clip.clientWidth+8;
    if(over>3){target.style.setProperty("--shift",-over+"px");target.classList.add("long")}
    observer.unobserve(target);
  }
},{root:list});
function card(title,src,fn,on,count){
  const b=button("",fn,"card "+(on?"on":""));b.title=title;b.setAttribute("aria-label",title);b.append(img(src));
  const clip=element("span","clip");clip.append(element("span","",title));b.append(clip);
  if(count!=null)b.append(element("small","",count+" "+t("tracks")));observer.observe(b);return b;
}
function renderCards(){
  observer.disconnect();
  const grid=element("div","grid "+pane);list.append(grid);
  const rows=items[pane].filter(i=>matches(i) && (pane!=="backgrounds" || !!query || (i.group || "extra")===group) && (!corp || corp===i.corp) && (!rarity || rarity===i.rarity));
  for(const i of rows){
    const key=pane,selectedNow=slot()[key]===id(i) && (key==="backgrounds" || slot().kind===key);
    const b=card(name(i),thumb(i,key),async()=>{
      const token=++selection;
      if(library && (!await library.get(key,i,name(i)) || token!==selection))return;
      if(creating){
        const created={kind:key,[key]:id(i),backgrounds:slot().backgrounds,view:defaultView(),music:null,playlist:[],musicMode:"order"};
        slots.splice(index+1,0,created);index++;creating=false;
      }
      if(pet && key!=="characters")window.desktop.action("pet");
      if(key==="characters" && slot().characters!==id(i))slot().view=defaultView();
      slot()[key]=id(i);slot().kind=key==="backgrounds"?"characters":key;
      if(key==="bursts" && i.character)slot().characters=i.character;
      if(key==="favorites"){const actor=speakers.get(i.id.replace(/^favorite_/,""));if(actor)slot().characters=actor.id}
      closePanel();refresh();
    },selectedNow);
    library?.mark(b,key,i);
    if(key==="bursts" && i.recordingPending){
      b.disabled=!i.presentation;
      const label=t(i.presentation?"legacyRecording":"recordingPending");
      b.title=name(i)+" · "+label;
      b.setAttribute("aria-label",b.title);
      b.append(element("span","pending-recording",label));
    }
    grid.append(b);
  }
  if(!rows.length)list.append(element("p","hint",t("empty")));
}
function updateAlbumDownload(){
  const download=tools.querySelector(".album-download");
  if(!download || download.disabled)return;
  const bytes=library.albumSize(items.music.filter(i=>i.album===album));
  download.textContent=bytes?t("downloadAlbum")+" · "+library.format(bytes):t("ready");
  download.disabled=!bytes;
}
function renderMusic(){
  const s=slot();
  const edit=fn=>{
    const scroll=list.scrollTop;
    fn(s);jukebox.normalize(s);
    save();music();render();list.scrollTop=scroll;
  };
  tools.append(button(t("noMusic"),()=>edit(v=>{v.music=null;v.playlist=[];v.musicMode="order"}),"chip"),
    button(t("queue")+" · "+s.playlist.length,()=>open("queue"),"chip"),
    selectBox(t("queue"),s.musicMode,["order","shuffle","allRandom"].map(k=>[k,t(k)]),value=>edit(v=>{
      if(value!=="allRandom" && !v.playlist.length && v.music)v.playlist.push(v.music);
      v.musicMode=value;if(value==="allRandom")v.music=jukebox.pick(jukebox.pool(v));
    })));
  const rows=items.music.filter(i=>(!album || i.album===album) && matches(i));
  if(!album && !query){
    const grid=element("div","grid music");list.append(grid);
    const groups=Map.groupBy(rows,i=>i.album);
    observer.disconnect();
    for(const [a,tracks] of groups){
      const wrap=element("div","album-tile");
      const cover=card(a,catalog.albums[a],()=>open("music",{album:a}),false,tracks.length);
      const check=element("input");check.type="checkbox";check.checked=tracks.every(i=>s.playlist.includes(i.id));
      check.indeterminate=!check.checked && tracks.some(i=>s.playlist.includes(i.id));
      check.title=t("albumAdd")+" · "+a;check.setAttribute("aria-label",check.title);
      check.onchange=()=>edit(v=>{const ids=tracks.map(i=>i.id);v.playlist=check.checked?[...new Set([...v.playlist,...ids])]:v.playlist.filter(id=>!ids.includes(id))});
      wrap.append(cover,check);grid.append(wrap);
    }
  }else{
    if(album)tools.append(button(t("albumAdd"),()=>edit(v=>{v.playlist=[...new Set([...v.playlist,...items.music.filter(i=>i.album===album).map(i=>i.id)])]}),"chip"));
    if(album && library){
      const tracks=items.music.filter(i=>i.album===album);
      const download=button("",async()=>{
        download.disabled=true;await library.album(tracks);
        if(download.isConnected)render();
      },"chip album-download");
      tools.append(download);updateAlbumDownload();
    }
    for(const i of rows){
      const row=element("div","song-row"),toggle=element("input");toggle.type="checkbox";toggle.checked=s.playlist.includes(i.id);
      toggle.setAttribute("aria-label",t("queue")+" · "+i.name);
      toggle.onchange=()=>edit(v=>{v.playlist=toggle.checked?[...new Set([...v.playlist,i.id])]:v.playlist.filter(id=>id!==i.id)});
      const play=button("",()=>edit(v=>{if(!v.playlist.includes(i.id))v.playlist.push(i.id);v.music=i.id}),"track "+(i.id===s.music?"on":""));
      play.dataset.track=i.id;play.append(element("span","",i.name),element("small","",i.artist+" · "+i.album));
      library?.mark(play,"music",i);row.append(toggle,play);list.append(row);
    }
  }
  if(!rows.length)list.append(element("p","hint",t("empty")));
}
function renderQueue(){
  const s=slot();
  s.playlist.forEach((id,n)=>{
    const row=element("div","queue-row");row.append(element("span","",lookup("music",id)?.name));
    for(const [symbol,delta] of [["↑",-1],["↓",1],["×",0]]){
      const b=button(symbol,()=>{
        const order=s.playlist.slice();
        if(delta)[order[n],order[n+delta]]=[order[n+delta],order[n]];
        else order.splice(n,1);
        s.playlist=order; jukebox.normalize(s);
        save();music();render();
      });b.disabled=!!delta && !s.playlist[n+delta];row.append(b);
    }list.append(row);
  });
  if(!s.playlist.length)list.append(element("p","hint",t("noMusic")));
}
function settings(){
  function option(k,options){
    const row=element("label","row",t(k)),prev=prefs[k];let input;
    const set=v=>{prefs[k]=v;levels();save();if(k==="pin")window.desktop.pin(v);if(k==="interval")resetIdle()};
    if(options)input=selectBox(t(k),prev,options,v=>set(typeof prev==="number"?Number(v):v));
    else{input=element("input");if(typeof prev==="boolean" || k==="fill"){input.type="checkbox";input.checked=!!prev;input.onchange=()=>set(input.checked)}
      else{input.type="range";input.min=0;input.max=100;input.value=prev;input.oninput=()=>set(Number(input.value))}}
    input.id="opt-"+k;row.append(input);list.append(row);
  }
  option("interval",[[30,"30 s"],[60,"60 s"],[180,"180 s"],[0,t("off")]]);
  for(const k of ["masterMute","voiceVol",...(items.music.length?["musicVol"]:[]),"fxVol",...(wallTypes.length?["fill"]:[]),"pin"])option(k);
  if(lite || !window.desktop.supportsInstaller)return;
  const check=button(t("checkUpdate"),async()=>{
    check.disabled=true;report.textContent=t("checking");
    try{
      const state=await window.desktop.checkUpdate();
      if(state.available){
        report.textContent=state.current+" → "+state.version;
        install.hidden=false;
      }else report.textContent=t(state.configured?"upToDate":"noRepository")+" · "+state.current;
    }catch(error){report.textContent=t("updateError")+" · "+error.message}
    finally{check.disabled=false}
  });
  const report=element("p","hint");report.setAttribute("role","status");
  const install=button(t("installUpdate"),async()=>{
    install.disabled=true;
    try{await window.desktop.installUpdate();report.textContent=t("installerOpen")}
    catch(error){report.textContent=t("updateError")+" · "+error.message}
    finally{install.disabled=false}
  });
  install.hidden=true;list.append(check,install,report);
  if(catalog.edition && !wallTypes.length)list.append(button(t("installWalls"),async e=>{
    const button=e.currentTarget;button.disabled=true;
    try{
      const state=await window.desktop.checkUpdate();
      if(!state.configured){report.textContent=t("noRepository");return}
      await window.desktop.installUpdate(true);report.textContent=t("installerOpen");
    }catch(error){report.textContent=t("updateError")+" · "+error.message}
    finally{button.disabled=false}
  }));
}
$("menu").onclick=()=>pane?closePanel():open("home");$("dismiss").onclick=closePanel;$("back").onclick=back;
$("prev").onclick=()=>go(index-1);$("next").onclick=()=>go(index+1);$("replay").onclick=replay;$("retry").onclick=show;
$("search").oninput=e=>{query=e.target.value.trim().toLocaleLowerCase();render()};
function closeFaces(){$("faces").hidden=true;$("faces").replaceChildren()}
function openFaces(face){
  const menu=$("faces");menu.replaceChildren();menu.hidden=false;
  const item=current(),options=["",...stage.expressions],chosen=slot().face?.[item.id] || "";
  const availableRight=innerWidth-face.x-face.r,availableLeft=face.x-face.r;
  const width=Math.min(226,innerWidth-16,Math.max(136,availableRight,availableLeft));
  menu.style.width=width+"px";
  menu.style.left=Math.max(8,Math.min(innerWidth-width-8,availableRight>=availableLeft?face.x+face.r+8:face.x-face.r-width-8))+"px";
  for(const [index,exp] of options.entries()){
    const b=button("",()=>{
      slot().face||={};slot().face[item.id]=exp;stage.selectFace(exp);save();
      for(const tile of menu.children)tile.setAttribute("aria-pressed",String(tile===b));
    },"face-tile");

    b.append(element("span","",exp?expressionLabel(exp,prefs.lang):t("natural")));
    b.style.setProperty("--delay",Math.min(index,8)*28+"ms");
    b.setAttribute("aria-pressed",String(exp===chosen));menu.append(b);
  }
  for(const [index,b] of Array.from(menu.children).entries()){
    const pixels=b.clientWidth*Math.max(2,devicePixelRatio)*1.5;
    const tile=stage.previewFace(options[index],pixels);
    if(tile)b.prepend(tile);
  }
  menu.style.top=Math.max(40,Math.min(innerHeight-menu.offsetHeight-12,face.y-menu.offsetHeight*.35))+"px";
}
window.addEventListener("resize",closeFaces);
document.addEventListener("pointerdown",e=>{
  if(!$("faces").hidden && !e.target.closest("#faces") && e.target!==surface && !surface.contains(e.target))closeFaces();
});
$("poseToggle").onclick=async()=>{
  const token=++selection;
  if(!crouch && library && (!await library.get("battle",current(),t("battle")) || token!==selection))return;
  crouch=!crouch;show();
};
const meter=$("chargeMeter"),surface=$("stage");
let onTarget=false,chargeFull=false,gestureSoundId=0,chargeSource=null;
const fireProfile=()=>catalog.firingProfiles?.[current()?.code?.split("_")[0]] || {mode:"auto",rpm:600};
let triggerPointer=null,gesture=null,skipTap=false;
let combatEpoch=0,combatGain,loopSource;
let autoVoice=null,autoSequence=0;
const combatBuffers=new Map(),combatSources=new Set(),reloadTimers=new Set();
// This recording is already at sustained speed. Play its companion single
// shot at the trigger's cadence until the interval is about 75 ms.
const loopEntryRpm=new Map([["/art/weapon/c016_fire_loop.wav",800]]);
function battleSounds(actor=current()){
  const code=actor.code;
  return {...catalog.combatSounds?.[code.split("_")[0]],...catalog.combatSounds?.[code]};
}
function bufferFor(url){
  if(!combatBuffers.has(url)){
    const loaded=fetch(mediaUrl(url)).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()})
      .then(data=>audioContext.decodeAudioData(data)).catch(()=>{combatBuffers.delete(url);return null});
    combatBuffers.set(url,loaded);
  }
  return combatBuffers.get(url);
}
function prepareCombatAudio(){
  if(!audioContext){window.desktop.audioChanged();audioContext=new AudioContext()}
  if(!combatGain){combatGain=audioContext.createGain();combatGain.connect(audioContext.destination)}
  combatGain.gain.value=prefs.masterMute?0:prefs.fxVol/100;
  const sounds=battleSounds();
  combatBuffers.clear();
  for(const group of Object.values({...catalog.chargeSounds,...sounds}))for(const url of group)bufferFor(url);
}
function stopCombatAudio(){
  combatEpoch++;
  for(const timer of reloadTimers)clearTimeout(timer);
  reloadTimers.clear();
  for(const source of combatSources)source.stop();
  combatSources.clear();loopSource=null;chargeSource=null;autoVoice=null;gestureSoundId++;
}
function stopHeldSounds(){
  gestureSoundId++;
  loopSource?.stop();loopSource=null;
  chargeSource?.stop();chargeSource=null;
}
async function playCombatSound(url,kind="oneShot"){
  if(!url || !combatGain || !prefs.fxVol || prefs.masterMute)return;
  const epoch=combatEpoch,held=gestureSoundId,loop=kind==="loop";
  if(loop && loopSource)return;
  const sequence=kind==="autoShot"?++autoSequence:0;
  const buffer=await bufferFor(url);
  if(!buffer || epoch!==combatEpoch || (kind!=="oneShot" && held!==gestureSoundId) ||
     (sequence && sequence!==autoSequence) || (loop && loopSource))return;
  if(loop)autoSequence++; // A late-decoding spin-up shot must not start over the loop.
  const source=audioContext.createBufferSource();
  source.buffer=buffer;source.loop=loop;
  let envelope;
  if(kind==="autoShot" || (loop && autoVoice)){
    // Recorded gunshots often outlast the firing interval. Crossfade the
    // previous automatic round, leaving the last round to decay on release.
    const now=audioContext.currentTime,end=now+.005;
    if(autoVoice){
      autoVoice.envelope.gain.cancelAndHoldAtTime(now);
      autoVoice.envelope.gain.linearRampToValueAtTime(0,end);
      autoVoice.source.stop(end);
    }
    envelope=audioContext.createGain();
    if(autoVoice){
      envelope.gain.setValueAtTime(0,now);
      envelope.gain.linearRampToValueAtTime(1,end);
    }
    source.connect(envelope);envelope.connect(combatGain);
    autoVoice=loop?null:{source,envelope};
  }else source.connect(combatGain);
  combatSources.add(source);if(loop)loopSource=source;
  if(kind==="charge")chargeSource=source;
  source.onended=()=>{
    combatSources.delete(source);source.disconnect();envelope?.disconnect();
    if(autoVoice?.source===source)autoVoice=null;
    if(source===loopSource)loopSource=null;
    if(source===chargeSource)chargeSource=null;
  };
  source.start();
}
stage.onReload=duration=>{
  if(!crouch || pet || pane || document.hidden)return;
  const actor=current(),code=actor.code,base=code.split("_")[0];
  const lines=catalog.reloadLines?.[code] || catalog.reloadLines?.[base];
  if(lines?.length)speak(lineFor(lines),actor);
  const sounds=battleSounds().reload || [];
  sounds.forEach((url,i)=>{
    const timer=setTimeout(()=>{reloadTimers.delete(timer);playCombatSound(url)},duration*1000*(i+.35)/sounds.length);
    reloadTimers.add(timer);
  });
  resetIdle();
};
const trigger=new RangeTrigger({
  canFire:()=>onTarget,
  aim:()=>{
    stopHeldSounds();cancelVoice();clearTimeout(idleTimer);chargeFull=false;
    audioContext?.resume().catch(()=>{});stage.aim?.(fireProfile().mode!=="auto");
    if(fireProfile().mode!=="auto" && onTarget)playCombatSound((battleSounds().charge || catalog.chargeSounds?.charge)?.[0],"charge");
  },
  fire:(_power,rpm)=>{
    stage.fire?.();
    const sounds=battleSounds();
    const loop=sounds.loop?.[0];
    if(loop && (!sounds.fire?.length || !loopEntryRpm.has(loop) || rpm>=loopEntryRpm.get(loop)))playCombatSound(loop,"loop");
    else if(sounds.fire?.length)playCombatSound(sounds.fire[trigger.rounds%sounds.fire.length],trigger.profile.mode==="release"?"oneShot":"autoShot");
    if(sounds.impact?.length)playCombatSound(sounds.impact[trigger.rounds%sounds.impact.length]);
  },
  leave:cancel=>{
    stopHeldSounds();
    stage.leaveAim?.(cancel);if(cancel)resetIdle();
  },
  meter:(mode,progress)=>{
    if(mode && mode!=="auto"){
      const value=Math.round(progress*100);
      if(onTarget && progress>=1 && !chargeFull){chargeFull=true;playCombatSound((battleSounds().chargeMax || catalog.chargeSounds?.chargeMax)?.[0],"held")}
      meter.dataset.charge=value+"%";
    }else delete meter.dataset.charge;
  }
});
function cancelTrigger(){
  triggerPointer=null;trigger.stop(false);stage.cancelRange?.();stopCombatAudio();
  onTarget=false;
  meter.hidden=true;surface.classList.remove("aim-cursor");
}
function updatePanMode(){
  $("panToggle").setAttribute("aria-pressed",String(panMode));
  $("panToggle").title=t("panAim");$("panToggle").setAttribute("aria-label",t("panAim"));
  surface.classList.toggle("pan-mode",panMode);
}
$("panToggle").onclick=()=>{cancelTrigger();panMode=!panMode;updatePanMode()};
function aimAt(e){
  if(!e.isPrimary || !crouch || !stage.pointAim || panMode || gesture || pane || pet || document.hidden)return;
  const r=surface.getBoundingClientRect();
  const over=e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom;
  const radius=Math.min(69,Math.max(24,Math.min(r.width,r.height)*.06));
  const hit=over && Math.hypot(e.clientX-r.left-r.width*.5,e.clientY-r.top-r.height*.19)<=radius;
  if(onTarget && !hit){stopHeldSounds();stage.steadyAim?.()}
  onTarget=hit;
  meter.hidden=!over;surface.classList.toggle("aim-cursor",over);
  meter.style.left=e.clientX+"px";meter.style.top=e.clientY+"px";
  stage.pointAim((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
}
surface.addEventListener("pointermove",aimAt);
surface.addEventListener("pointerenter",aimAt);
surface.addEventListener("pointerleave",()=>{if(onTarget){stopHeldSounds();stage.steadyAim?.()}onTarget=false;meter.hidden=true;surface.classList.remove("aim-cursor")});
function releaseTrigger(event,release){
  if(triggerPointer!==event.pointerId)return;
  triggerPointer=null;trigger.stop(release);
}
// Chromium can relinquish capture on a pressed mouse that is still in the
// window. The window-level up/cancel handlers still own that gesture.
window.addEventListener("pointerout",e=>{
  if(!e.relatedTarget && !surface.hasPointerCapture(e.pointerId))releaseTrigger(e,false);
});
$("actorZoom").oninput=e=>{
  const view=slot().view,zoom=Number(e.target.value)/100,ratio=zoom/view.zoom;
  view.x*=ratio;view.y*=ratio;view.zoom=zoom;delete view.legacyZoom;
  framingControls();save();
};
$("resetView").onclick=()=>{stage.view=slot().view=defaultView();framingControls();save()};
function beginDrag(e,buttons){
  const view=stage.view;
  gesture={id:e.pointerId,x:e.screenX,y:e.screenY,view,originX:view.x,originY:view.y,buttons,pet,moved:false};
  if(pet)window.desktop.petDrag("start",e.screenX,e.screenY);
}
surface.addEventListener("pointerdown",e=>{
  skipTap=false;
  const rightDrag=!pet && crouch && e.button===2;
  if(pane || !e.isPrimary || (e.button!==0 && !rightDrag) || gesture || triggerPointer!==null || (!pet && (slot().kind!=="characters" || !stage.ready)))return;
  surface.setPointerCapture(e.pointerId);
  if(!pet && crouch && stage.fire && !rightDrag && !panMode){
    skipTap=true;aimAt(e);if(stage.reloading)return;
    triggerPointer=e.pointerId;trigger.start(fireProfile());return;
  }
  beginDrag(e,rightDrag?2:1);
});
window.addEventListener("pointermove",e=>{
  if(triggerPointer===e.pointerId){
    if(!(e.buttons&1))releaseTrigger(e,!!(e.buttons&2));
    if((e.buttons&2) && !gesture)beginDrag(e,2);
  }
  if(gesture?.id!==e.pointerId)return;
  if(!(e.buttons&gesture.buttons)){releaseGesture(e);return}
  const dx=e.screenX-gesture.x,dy=e.screenY-gesture.y;
  if(!gesture.moved && Math.hypot(dx,dy)<5)return;
  gesture.moved=true;
  if(gesture.pet)window.desktop.petDrag("move",e.screenX,e.screenY);
  else if(gesture.view===stage.view){
    gesture.view.x=gesture.originX+dx/surface.clientWidth;
    gesture.view.y=gesture.originY+dy/surface.clientHeight;
  }
});
function releaseGesture(e){
  if(gesture?.id!==e.pointerId)return;
  skipTap=gesture.moved || triggerPointer===e.pointerId;
  if(gesture.pet)window.desktop.petDrag("end");else if(gesture.moved)save();
  gesture=null;
}
window.addEventListener("pointerup",e=>{if(triggerPointer===e.pointerId)aimAt(e);releaseGesture(e);releaseTrigger(e,true)});
window.addEventListener("pointercancel",e=>{releaseGesture(e);releaseTrigger(e,false)});
window.addEventListener("blur",cancelTrigger);
window.addEventListener("blur",()=>{if(gesture)releaseGesture({pointerId:gesture.id})});
$("stage").onclick=async e=>{if(e.detail && skipTap){skipTap=false;return}if(pane){closePanel();return}if(!$("faces").hidden){closeFaces();return}
  if(crouch && stage.fire){if(!e.detail && !panMode && !stage.reloading){onTarget=true;trigger.start(fireProfile());trigger.stop(true);onTarget=false}return}
  const f=stage.faceRect;
  if(e.detail && f && stage.expressions.length && Math.hypot((e.clientX-f.x)/f.r,(e.clientY-f.y)/f.r)<1){
    openFaces(f);return;
  }
  if(!stage.canSpeak()){stage.tapWallpaper();return}
  const before=generation;if(e.detail===0 || await stage.hitCharacter(e.clientX,e.clientY))if(before===generation)interact("touch")};
$("stage").onkeydown=e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();$("stage").click()}};
for(const [el,act] of [["pet","pet"],["max","maximize"],["min","minimize"],["exit","close"]])$(el).onclick=()=>window.desktop.action(act);
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){if(!$("deckQueue").hidden){closeDeckQueue();$("songQueue").focus();return}if(!$("faces").hidden){closeFaces();return}if(pane)back();else if(pet)window.desktop.action("pet");return}
  if(pane || e.target.matches("input,select") || slots.length<2)return;
  if(e.key==="ArrowLeft")go(index-1);else if(e.key==="ArrowRight")go(index+1);
});
document.addEventListener("contextmenu",e=>{e.preventDefault();if(pet)window.desktop.action("pet")});
const clickStrips=Array.from({length:3},(_,i)=>{const img=new Image();img.src="/art/click/tap-"+i+".png";return img});
let tapVariant=0;
document.addEventListener("pointerdown",e=>{
  resetIdle();if(e.button!==0 || (crouch && surface.contains(e.target)))return;
  const fx=element("i","spark");fx.style.setProperty("--frames",'url("'+clickStrips[tapVariant++%clickStrips.length].src+'")');fx.style.left=e.clientX+"px";fx.style.top=e.clientY+"px";document.body.append(fx);fx.onanimationend=()=>fx.remove();
  if(!prefs.fxVol || prefs.masterMute)return;
  if(!audioContext)window.desktop.audioChanged();
  audioContext ||= new AudioContext();
  if(audioContext.state==="suspended")audioContext.resume().catch(()=>{});
  if(!clickBuffer)clickBuffer=fetch("/art/tap.wav").then(r=>r.arrayBuffer()).then(raw=>audioContext.decodeAudioData(raw));
  clickBuffer.then(buffer=>{
    const source=audioContext.createBufferSource(),gain=audioContext.createGain();
    source.buffer=buffer;gain.gain.value=prefs.fxVol/100;source.connect(gain);gain.connect(audioContext.destination);
    source.onended=()=>{source.disconnect();gain.disconnect()};source.start();
  }).catch(()=>{clickBuffer=null});
});
navigator.mediaDevices?.addEventListener("devicechange",()=>window.desktop.audioChanged());
document.addEventListener("visibilitychange",()=>{
  resetIdle();if(document.hidden){cancelTrigger();cancelVoice();stopFx()}
});
function petMode(value){crouch=false;pet=value;document.body.classList.toggle("pet",pet);closePanel();chrome();show()}
window.desktop.onPet(petMode);pet=await window.desktop.getPetMode();document.body.classList.toggle("pet",pet);
window.desktop.pin(!!prefs.pin);levels();refresh();

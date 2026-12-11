import v40 from "./vendor/spine-4.0.mjs";
import v41 from "./vendor/spine-4.1.mjs";

import {trackFace} from "./portrait.mjs";

export const mediaUrl = url => url.startsWith("/art/") ? url : "/media?url=" + encodeURIComponent(url);
export function animationClock(){
  const interval=1000/60;
  let next;
  return now=>{
    if(next===undefined || now-next>interval*2)next=now;
    if(now+.6<next)return false;
    next+=interval;
    return true;
  };
}
async function read(url, signal) {
  const response = await fetch(mediaUrl(url),{signal});
  if (!response.ok) throw Error("未能读取素材（" + response.status + "）");
  return response;
}
function layer(runtime, data, spec, fallback) {
  const skeleton = new runtime.Skeleton(data);
  if (!skeleton.drawOrder.some(slot=>slot.attachment) && data.skins.length) {
    for (const skin of data.skins) skeleton.setSkin(skin);
    skeleton.setSlotsToSetupPose();
  }
  const state = new runtime.AnimationState(new runtime.AnimationStateData(data));
  state.data.defaultMix = 0.12;
  const name = spec.animation || fallback;
  state.setAnimation(0,name,true);
  state.apply(skeleton);
  if (spec.transform) {
    const [x,y,scale] = spec.transform;
    Object.assign(skeleton,{x,y,scaleX:scale,scaleY:scale});
  }
  skeleton.updateWorldTransform();
  return {skeleton,state,name,role:spec.role};
}
async function loadRig(model, gl, textures, signal) {
    const [skel,atlasText] = await Promise.all([
      read(model.skel,signal).then(r=>r.arrayBuffer()),
      read(model.atlas,signal).then(r=>r.text())
    ]);
    signal.throwIfAborted();
    const version = new TextDecoder().decode(skel.slice(0,30)).match(/4\.[01]/)?.[0];
    const spine = {"4.0":v40,"4.1":v41}[version];
    if (!spine) throw Error("Unsupported Spine version");
    const context=new spine.ManagedWebGLRenderingContext(gl);
    const atlas = new spine.TextureAtlas(atlasText);
    spine.GLTexture.DISABLE_UNPACK_PREMULTIPLIED_ALPHA_WEBGL = true;
    await Promise.all(atlas.pages.map(async page=>{
      const names = Object.keys(model.images);
      const name = names.find(n=>n.toLowerCase()===page.name.trim().toLowerCase()) ||
        (names.length===1 && atlas.pages.length===1 ? names[0] : null);
      if (!name) throw Error("缺少图集页 " + page.name);
      const blob = await (await read(model.images[name],signal)).blob();
      const image = new Image();
      const src = URL.createObjectURL(blob);
      try {
        image.src = src;
        await image.decode();
        signal.throwIfAborted();
        const texture = new spine.GLTexture(context,image,false);
        textures.push(texture);
        page.setTexture(texture);
      } finally { URL.revokeObjectURL(src); }
    }));
    signal.throwIfAborted();
    const data = new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas)).readSkeletonData(new Uint8Array(skel));
    return {spine,data,pma:atlas.pages.some(p=>p.pma) || /pma:\s*true/i.test(atlasText)};
}
// Measure the opaque rest pose once. Transparent atlas padding and long props
// otherwise pull these asymmetric compositions away from the character.
function visualCenter(part, bounds, canvas, gl) {
  const size=144, span=Math.max(bounds.width,bounds.height)*1.03;
  const center=bounds.x+bounds.width/2;
  canvas.width=canvas.height=size;
  gl.viewport(0,0,size,size);
  gl.clearColor(0,0,0,0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const renderer=part.renderer, camera=renderer.camera;
  camera.setViewport(size,size);
  camera.position.x=center;
  camera.position.y=bounds.y+bounds.height/2;
  camera.zoom=span/size;
  renderer.begin();renderer.drawSkeleton(part.skeleton,part.pma);renderer.end();
  const pixels=new Uint8Array(size*size*4);
  gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  let total=0, sum=0, upper=0, upperSum=0;
  for(let i=3;i<pixels.length;i+=4){
    const alpha=pixels[i];
    if(alpha<16)continue;
    const column=(i>>2)%size+.5;
    total+=alpha;
    sum+=alpha*column;
    const worldY=camera.position.y+(Math.floor((i>>2)/size)/size-.5)*span;
    if(worldY>bounds.y+bounds.height*.62 && worldY<bounds.y+bounds.height*.93){
      upper+=alpha;upperSum+=alpha*column;
    }
  }
  const toWorld=column=>center+(column/size-.5)*span;
  const mass=total ? toWorld(sum/total) : center;
  return {mass,upper:upper ? toWorld(upperSum/upper) : mass};
}

function faceCenter(skeleton,spine) {
  const eyes=[];
  for(const slot of skeleton.drawOrder){
    const a=slot.attachment;
    if(!a?.region || !slot.bone.active || slot.color.a<.1 ||
       !/eyeball|eyewhite|eye_wh|eyebrow|eyelash|mouth/i.test(a.name))continue;
    const n=a.worldVerticesLength || 8, xy=new Float32Array(n);
    if(a.worldVerticesLength)a.computeWorldVertices(slot,0,n,xy,0,2);
    else a.computeWorldVertices(spine===v40?slot.bone:slot,xy,0,2);
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<n;i+=2){lo=Math.min(lo,xy[i]);hi=Math.max(hi,xy[i])}
    if(Number.isFinite(lo+hi))eyes.push((lo+hi)/2);
  }
  if(!eyes.length)return;
  eyes.sort((a,b)=>a-b);
  return (eyes[Math.floor((eyes.length-1)/2)]+eyes[Math.floor(eyes.length/2)])/2;
}

export class Stage {
  constructor(host) {
    this.host = host;
    this.view = {zoom:1,x:0,y:0};
    this.interactive = false;
  }
  clear() {
    this.abort?.abort();
    cancelAnimationFrame(this.frame);
    this.hit?.resolve(false);
    this.hit = null;
    delete this.host.dataset.model;
    delete this.host.dataset.motion;
    this.ready = false;
    this.interactive=false;
    this.favorite=false;this.faceRect=null;this.expressions=[];this.previewFace=null;this.selectFace=null;this.fire=null;this.aim=null;this.leaveAim=null;
    this.cancelRange=null;this.pointAim=null;this.steadyAim=null;this.reloading=false;
    this.layers=[];
    this.mainPart=null;
    this.find=null;
    this.captionAnchor=null;
    this.burstHit=null;
    this.lobbyPlayer=null;
    this.filmActive=false;
    this.replay=null;
    delete this.host.dataset.phase;
    this.dispose?.();
    this.dispose = null;
    this.host.replaceChildren();
  }
  async show(item, kind) {
    return this.load(item,kind);
  }
  async load(item, kind) {
    this.clear();
    const abort = this.abort = new AbortController();
    const signal = abort.signal;
    if(kind==="bursts"){
      const {playLobbyRecording}=await import("./cinema.mjs");
      signal.throwIfAborted();
      await playLobbyRecording(this,item,signal);
      signal.throwIfAborted();
      this.filmActive=true;
      return;
    }
    if(kind==="events" && item.lobbyLoop){
      try{
        const {loadLobbyLoop}=await import("./cinema.mjs");
        signal.throwIfAborted();
        await loadLobbyLoop(this,item,signal,mediaUrl);
        const tick=animationClock();
        const animate=now=>{
          this.frame=requestAnimationFrame(animate);
          if(!document.hidden && tick(now))this.lobbyPlayer(now);
        };
        this.frame=requestAnimationFrame(animate);
        this.ready=true;this.host.dataset.model=item.id;
        return;
      }catch(error){
        signal.throwIfAborted();
        console.warn("Event composition unavailable",item.id,error);
        return this.load({...item,lobbyLoop:null},kind);
      }
    }
    const canvas = document.createElement("canvas");
    this.host.append(canvas);
    const context = new v41.ManagedWebGLRenderingContext(canvas,{alpha:true,antialias:true,premultipliedAlpha:true});
    const gl = context.gl;
    if (!gl) throw Error("WebGL unavailable");
    const textures = [], renderers = new Map();
    const getRenderer = runtime=>{
      if (!renderers.has(runtime)) renderers.set(runtime,new runtime.SceneRenderer(canvas,new runtime.ManagedWebGLRenderingContext(gl)));
      return renderers.get(runtime);
    };
    this.dispose = ()=>{
      for (const texture of textures) texture.dispose();
      for (const renderer of renderers.values()) renderer.dispose();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
    const pieces = item.aimRig ? [["aim",item.aimRig]] : kind==="characters" ? Object.entries(item.extra || {}) : [];
    const rigs = await Promise.all([item.model,...pieces.map(([,model])=>model)].map(model=>loadRig(model,gl,textures,signal)));
    signal.throwIfAborted();
    const {spine,data,pma} = rigs[0];
    const motions = data.animations.map(a=>a.name);
    const find = desired => motions.find(a=>a.toLowerCase()===String(desired).toLowerCase());
    const base = (item.aimRig && (find("cover") || motions.find(a=>/idle|cover_loop/i.test(a)))) || find(item.default) || (kind==="bursts" && motions.find(a=>/skillcut|skill_cut/i.test(a))) || find("idle") || find("animation") || motions[0];
    if (!base) throw Error("骨骼中没有可播放的动画");
    let specs = item.playback?.layers || [{}];
    if (item.favorite) {
      specs = [["bg","background"],["mg","main"],["fg","overlay"]].flatMap(([key,role])=>{
        const animation=find(item.favorite.idle[key]);
        return animation ? [{animation,role,tap:find(item.favorite.tap[key])}] : [];
      });
      if (!specs.length) specs=[{}];
    } else if (kind==="bursts" && !item.playback && find("bg_"+base)) {
      specs=[{role:"background",animation:find("bg_"+base)},{role:"main",animation:base}];
    }
    this.layers = specs.map(spec=>({...layer(spine,data,spec,base),tap:spec.tap,renderer:getRenderer(spine),pma}));
    const main=this.layers.find(x=>x.role==="main") || this.layers[0];
    this.mainPart=main;
    const actor=main.skeleton;
    let bounds = actor.getBoundsRect();
    if (kind === "characters" && !Number.isFinite(bounds.width+bounds.height)) {
      for (const skin of data.skins) {
        actor.setSkin(skin);
        actor.setSlotsToSetupPose();
        this.layers[0].state.apply(actor);
        actor.updateWorldTransform();
        bounds = actor.getBoundsRect();
        if (Number.isFinite(bounds.width+bounds.height) && bounds.width>0 && bounds.height>0) break;
      }
    }
    const exported = {x:data.x,y:data.y,width:data.width,height:data.height};
    if ((kind==="bursts" || !Number.isFinite(bounds.width) || bounds.width <= 0) && exported.width > 0) bounds = exported;
    if (!(bounds.width>0 && bounds.height>0 && Number.isFinite(bounds.width+bounds.height))) throw Error("骨骼画幅无效");
    let aimPart,aiming=false,shotUntil=0,reloadAt=0,needsReload=false;
    let aimBlend=0, transition, aimBounds;
    const transitions={};
    const reloadDelayMs=400;
    let pointerX=.5,pointerY=.5,aimX=.5,aimY=.5;
    const clampUnit=v=>Math.max(0,Math.min(1,v));
    const coverBody=actor.findBone("body1"),coverHead=actor.findBone("head");
    const reload=find("cover_reload") || motions.find(a=>/reload/i.test(a));
    for (let i=0;i<pieces.length;i++) {
      const [role] = pieces[i], rig=rigs[i+1];
      const choices=rig.data.animations.map(a=>a.name);
      const idle=choices.find(a=>a.toLowerCase()===role+"_idle") || choices.find(a=>/idle/i.test(a)) || choices[0];
      if (!idle) continue;
      const part={...layer(rig.spine,rig.data,{role},idle),renderer:getRenderer(rig.spine),pma:rig.pma};
      if(role==="aim"){
        aimPart=part;
        const shot=choices.find(a=>/^shoot$|^fire$/i.test(a)) || choices.find(a=>/shoot|fire|attack/i.test(a)) || idle;
        const charge=choices.find(a=>/charge.*(?:idle|loop)|^aim_charge$/i.test(a)) || idle;
        // The authored aim tracks do not share an axis direction across rigs.
        // Sample their gun mount once so dragging right/up moves the weapon right/up.
        const mount=rig.data.skins.flatMap(s=>s.getAttachments()).find(a=>a.name==="GunMountPoint");
        const axes=["aim_x","aim_y"].map((key,i)=>{
          const animation=choices.find(a=>a.toLowerCase()===key);
          if(!animation)return null;
          const entry=part.state.setAnimation(i+1,animation,false);
          entry.timeScale=0;entry.mixBlend=rig.spine.MixBlend.add;
          const sample=time=>{
            const skeleton=part.skeleton,animation=entry.animation;
            skeleton.setToSetupPose();
            animation.apply(skeleton,0,time,false,null,1,rig.spine.MixBlend.replace,rig.spine.MixDirection.mixIn);
            skeleton.updateWorldTransform();
            const p=mount.attachment,bone=skeleton.slots[mount.slotIndex].bone;
            const world=bone.localToWorld({x:p.x||0,y:p.y||0});
            return i?world.y:world.x;
          };
          const reverse=mount && sample(entry.animation.duration)<sample(0);
          return {entry,reverse};
        });
        part.skeleton.setToSetupPose();
        for(const axis of axes)if(axis)axis.entry.trackTime=axis.entry.animation.duration*.5;
        part.state.apply(part.skeleton);part.skeleton.updateWorldTransform();
        aimBounds=part.skeleton.getBoundsRect();
        for(const name of ["to_aim","to_cover"]){
          const pair=[main,part].map((p,index)=>{
            const runtime=index?rig.spine:spine, data=p.skeleton.data;
            const animation=data.findAnimation(name);
            if(!animation)return null;
            return {...layer(runtime,data,{},name),runtime,animation,renderer:p.renderer,pma:p.pma};
          });
          transitions[name]=pair;
        }
        this.pointAim=(x,y)=>{pointerX=clampUnit(x);pointerY=clampUnit(1-y)};
        part.updateAim=()=>{
          axes.forEach((axis,i)=>{
            if(!axis)return;
            const value=i?aimY:aimX;
            axis.entry.trackTime=axis.entry.animation.duration*(axis.reverse?1-value:value);
          });
        };
        this.aim=charging=>{
          aiming=true;shotUntil=0;reloadAt=0;part.skeleton.setToSetupPose();
          part.state.setAnimation(0,charging?charge:idle,true);
        };
        this.steadyAim=()=>{
          if(aiming && part.state.getCurrent(0)?.animation.name===shot){
            shotUntil=0;part.state.setAnimation(0,idle,true).mixDuration=0;
          }
        };
        this.cancelRange=()=>{
          if(aiming || this.reloading)main.state.setAnimation(0,base,true);
          aiming=false;shotUntil=0;reloadAt=0;needsReload=false;this.reloading=false;
          aimBlend=0;transition=null;
        };
        this.leaveAim=cancel=>{
          aiming=false;
          if(cancel){shotUntil=0;reloadAt=0;needsReload=false;return}
          if(!needsReload)return;
          const track=part.state.getCurrent(0);
          if(track?.animation.name===shot)part.state.addAnimation(0,idle,true,0);
          reloadAt=performance.now()+reloadDelayMs;
        };
        this.fire=()=>{
          needsReload=true;
          let track=part.state.getCurrent(0);
          if(!aiming || track?.animation.name!==shot || track.isComplete()){
            track=part.state.setAnimation(0,shot,false);track.mixDuration=0;
          }
          shotUntil=performance.now()+Math.max(160,Math.min(1200,(track.animation.duration-track.trackTime)*1000));
        };
        continue;
      }
      if (role==="bg") this.layers.unshift(part);
      else this.layers.push(part);
    }
    const burst = kind==="bursts";
    const focus=kind==="characters" ? visualCenter(main,bounds,canvas,gl) : null;
    const massX=focus?.mass ?? bounds.x+bounds.width/2;
    const headX=focus ? faceCenter(actor,spine) ?? focus.upper : massX;
    const getFace=kind==="characters" && !item.aimRig?trackFace(actor,spine===v40,bounds.height):()=>null;
    let syncFace;
    if(getFace()){
      this.expressions=motions.filter(a=>/^(?:face[_-]|emotion[_-]|expression[_-]|delight|angry|shy|surprise|sad|smile|cry|serious|happy|sorrow|embarrass|joy|disgust|fear|upset|laugh|think|no(?:$|[_0-9])|rage|pain|good|worr|void|sleep|panic|crazy|tear|mad|scare|surp|chu)/i.test(a));
      let preferred="",applied="";
      syncFace=()=>{
        const wanted=main.state.getCurrent(0)?.animation.name===base?preferred:"";
        if(wanted===applied)return;
        main.state.clearTrack(1);
        actor.setToSetupPose();
        if(wanted)main.state.setAnimation(1,wanted,true);
        applied=wanted;
      };
      this.selectFace=name=>{preferred=this.expressions.includes(name)?name:"";syncFace()};
      // Render a separate skeleton into the current GL context, sharing all textures.
      // Capture immediately, before WebGL discards its back buffer.
      this.previewFace=(name,pixels)=>{
        const f=getFace();if(!f)return;
        const preview=layer(spine,data,{},base);
        if(actor.skin)preview.skeleton.setSkin(actor.skin);
        if(this.expressions.includes(name))preview.state.setAnimation(1,name,true);
        preview.state.update(.32);preview.state.apply(preview.skeleton);preview.skeleton.updateWorldTransform();
        const face=trackFace(preview.skeleton,spine===v40,bounds.height)() || f;
        const size=Math.ceil(Math.min(640,Math.max(192,pixels)));
        const oldW=canvas.width,oldH=canvas.height;
        if(oldW<size)canvas.width=size;
        if(oldH<size)canvas.height=size;
        gl.viewport(0,0,size,size);
        gl.clearColor(.91,.94,.96,1);gl.clear(gl.COLOR_BUFFER_BIT);
        const camera=main.renderer.camera;camera.setViewport(size,size);
        camera.position.x=face.x;camera.position.y=face.y;camera.zoom=face.size*1.18/size;
        main.renderer.begin();main.renderer.drawSkeleton(preview.skeleton,main.pma);main.renderer.end();
        const tile=document.createElement("canvas");tile.width=tile.height=size;
        tile.getContext("2d").drawImage(canvas,0,canvas.height-size,size,size,0,0,size,size);
        if(canvas.width!==oldW)canvas.width=oldW;
        if(canvas.height!==oldH)canvas.height=oldH;
        gl.clearColor(0,0,0,0);
        return tile;
      };
    }
    const portraitX=massX*.65+headX*.35;
    const centeredX=(scale,width)=>{
      const half=scale*width*.48;
      return Math.max(bounds.x+bounds.width-half,Math.min(bounds.x+half,portraitX));
    };
    // Convert the previous release's portrait preference once, in this window's aspect ratio.
    if(kind==="characters" && this.view.legacyZoom){
      const w=canvas.clientWidth,h=canvas.clientHeight,old=this.view.legacyZoom/100;
      const factor=old<=1?.88+(old-.75)*1.68:1.3+(old-1)*.66;
      const baseScale=Math.max(bounds.width/w,bounds.height/h)/.93;
      const oldScale=Math.max(bounds.height/h/factor,bounds.width*.28/w);
      const cx=Math.max(headX-oldScale*w*.14,Math.min(headX+oldScale*w*.14,portraitX));
      const cy=bounds.y+bounds.height-.41*oldScale*h;
      this.view.zoom=Math.max(.5,Math.min(4,baseScale/oldScale));
      this.view.x=(centeredX(baseScale,w)-cx)/(oldScale*w);
      this.view.y=(cy-bounds.y-bounds.height/2)/(oldScale*h);
      delete this.view.legacyZoom;
    }
    let burstStart;
    const resetBurst=()=>{
      burstStart=performance.now();
      for (const part of this.layers) {
        part.state.clearTracks();
        part.skeleton.setToSetupPose();
        part.state.setAnimation(0,part.name,false);
        part.finished=false;
      }
      this.host.dataset.phase="intro";
    };
    this.replay=burst ? resetBurst : null;
    if (burst) resetBurst();
    this.base = base;
    this.find = find;
    this.interactive = kind === "characters" || kind === "costumes";
    this.favorite = !!item.favorite;
    this.ready = true;
    this.host.dataset.model = item.id;
    this.host.dataset.motion = this.layers[0].name;

    // At these two authored keys Goddeath replaces over 400 outfit attachments at once.
    const outfitChanges=kind==="characters" && item.code==="c472_00" ? [64/30,255/30] : null;
    let last = performance.now();
    const tick=animationClock();
    const draw = now=>{
      this.frame = requestAnimationFrame(draw);
      if(document.hidden || !tick(now))return;
      const elapsed = Math.min(Math.max(0,(now-last)/1000),0.12);
      last = now;
      if (burst && this.host.dataset.phase==="idle" && this.lobbyPlayer) {
        this.lobbyPlayer(now);
        return;
      }
      const ratio = Math.min(devicePixelRatio,1.75);
      const w = Math.max(1,Math.round(canvas.clientWidth*ratio));
      const h = Math.max(1,Math.round(canvas.clientHeight*ratio));
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
      gl.viewport(0,0,w,h);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if(outfitChanges){
        const track=main.state.getCurrent(0);
        if(track?.animation.name==="action" && outfitChanges.some(t=>track.trackTime<t && track.trackTime+elapsed>=t)){
          main.renderer.begin();
          main.renderer.drawSkeleton(main.skeleton,main.pma);
          main.renderer.end();
          const previous=document.createElement("canvas");
          previous.className="outfit-transition";
          previous.width=w;previous.height=h;
          previous.getContext("2d").drawImage(canvas,0,0);
          this.host.append(previous);
          const fade=previous.animate([{opacity:1},{opacity:0}],{duration:160,easing:"ease-out",fill:"forwards"});
          fade.onfinish=()=>previous.remove();
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
      }
      if(aimPart){
        const follow=1-Math.exp(-elapsed*24);
        aimX+=(pointerX-aimX)*follow;aimY+=(pointerY-aimY)*follow;
        if(reloadAt && now>=reloadAt && aimBlend<=0){
          reloadAt=0;needsReload=false;shotUntil=0;
          if(reload){
            this.reloading=true;
            const entry=main.state.setAnimation(0,reload,false);
            main.state.addAnimation(0,base,true,0);
            this.onReload?.(entry.animation.duration);
          }else{this.reloading=false;this.onReload?.(0)}
        }
        if(!reloadAt && this.reloading && main.state.getCurrent(0)?.animation.name===base)this.reloading=false;
      }
      for (const part of this.layers) {
        const track=part.state.getCurrent(0);
        part.state.update(elapsed);
        if(part===main)syncFace?.();
        if (burst && !part.finished) track.trackTime=Math.max(0,(now-burstStart)/1000);
        if (burst && !part.finished && track.trackTime >= (item.playback?.duration || track.animation.duration)) {
          const prefix = /^(bg|fg|mg)_/i.exec(part.name)?.[1];
          const suffix=part.name.match(/skill_?cut(_(?:all|\d+))/i)?.[1];
          const namedPart=part.name.match(/_(all|bg|fg|character)$/i)?.[1];
          const ending = (namedPart && find("idle_"+namedPart)) || (prefix && find(prefix+"_idle")) || (suffix && find("idle"+suffix)) || (!prefix && find("idle"));
          if (ending) {
            part.state.clearTracks();
            part.skeleton.setSlotsToSetupPose();
            part.state.setAnimation(0,ending,true);
          }
          part.finished=true;
        }
        if(aimPart && part===main)part.skeleton.setBonesToSetupPose();
        part.state.apply(part.skeleton);
        if(aimPart && part===main && !this.reloading){
          // The cover rig has no aim tracks. Move its linked torso and gaze together.
          if(coverBody)coverBody.rotation+=(aimX-.5)*5;
          if(coverHead)coverHead.rotation+=(aimY-.5)*6;
        }
        part.skeleton.updateWorldTransform();
      }
      if (burst && this.layers.every(p=>p.finished)) this.enterBurstIdle();
      let cx=bounds.x+bounds.width/2, cy=bounds.y+bounds.height/2;
      let scale=(this.fill && !this.interactive ? Math.min : Math.max)(bounds.width/w,bounds.height/h);
      if (kind==="characters") {
        // Cover and aim use the same Spine units. Size the camera once for
        // both rest poses, independent of the currently drawn animation.
        if(aimBounds && Number.isFinite(aimBounds.width+aimBounds.height)){
          scale=Math.max(scale,aimBounds.width/w,aimBounds.height/h);
        }
        scale/=0.93;
        cx=centeredX(scale,w);
        scale/=this.view.zoom;
        cx-=this.view.x*scale*w;
        cy+=this.view.y*scale*h;
        const height=canvas.clientHeight;
        const top=Math.max(0,height/2-(bounds.y+bounds.height-cy)/scale/ratio);
        const bottom=Math.min(height,height/2-(bounds.y-cy)/scale/ratio);
        const x=canvas.clientWidth/2+(headX-cx)/scale/ratio;
        // Anchor to the visible slice of the standing illustration as the camera moves.
        const visibleHeight=Math.max(0,bottom-top);
        const visibleFraction=visibleHeight/(bounds.height/scale/ratio);
        const y=visibleHeight?top+visibleHeight*(.5-.1*visibleFraction):height*.54;
        if(x!==this.captionAnchor?.x || y!==this.captionAnchor?.y){
          this.captionAnchor={x,y};
          this.onCaptionAnchorChange?.();
        }
      }
      const face=getFace();
      if(face){
        const r=canvas.getBoundingClientRect(),unit=scale*ratio;
        this.faceRect={x:r.left+r.width/2+(face.x-cx)/unit,y:r.top+r.height/2-(face.y-cy)/unit,r:face.size/(unit*2)};
      }else this.faceRect=null;
      const paint=part=>{
        const renderer=part.renderer, camera=renderer.camera;
        camera.setViewport(w,h); camera.position.x=cx; camera.position.y=cy; camera.zoom=scale;
        renderer.begin(); renderer.drawSkeleton(part.skeleton,part.pma); renderer.end();
      };
      if(aimPart){
        const aimWanted=aiming || (reloadAt && now<reloadAt) || (!reloadAt && now<shotUntil);
        const end=aimWanted?1:0;
        transition=null;
        if(end!==aimBlend){
          const pair=transitions[aimWanted?"to_aim":"to_cover"];
          const duration=Math.max(.08,...pair.map(p=>p?.animation.duration || 0));
          aimBlend=Math.max(0,Math.min(1,aimBlend+(aimWanted?1:-1)*elapsed/duration));
          if(end!==aimBlend){
            transition=pair[aimBlend<.5?0:1] || pair.find(Boolean);
            if(transition){
              const {skeleton,animation,runtime}=transition;
              skeleton.setToSetupPose();
              animation.apply(skeleton,0,(aimWanted?aimBlend:1-aimBlend)*animation.duration,false,[],1,runtime.MixBlend.replace,runtime.MixDirection.mixIn);
              skeleton.updateWorldTransform();
            }
          }
        }
      }
      if(aimPart && (transition || aimBlend>0)){
        // Additive aim tracks also key mesh vertices. Reset slots and their
        // deform buffers with the bones before composing each new frame.
        aimPart.skeleton.setToSetupPose();aimPart.updateAim();
        aimPart.state.update(elapsed);aimPart.state.apply(aimPart.skeleton);aimPart.skeleton.updateWorldTransform();
        const shown=transition || aimPart;
        const frame=transition?shown.skeleton.getBoundsRect():aimBounds;
        if(frame.width>0 && frame.height>0 && Number.isFinite(frame.width+frame.height)){
          // Recenter each rig's different origin without zooming the camera.
          const progress=transition?aimBlend:1;
          const startOffset=centeredX(scale*this.view.zoom,w)-bounds.x-bounds.width/2;
          cx=frame.x+frame.width/2+startOffset*(1-progress)-this.view.x*scale*w;
          cy=frame.y+frame.height/2+this.view.y*scale*h;
        }
        paint(shown);
      }else if(this.hit && (pieces.length || this.favorite))paint(main);
      else this.layers.forEach(paint);
      if (this.hit) {
        const {x,y,resolve} = this.hit;
        this.hit = null;
        const rect = canvas.getBoundingClientRect();
        const px = Math.floor((x-rect.left)*w/rect.width);
        const py = h-1-Math.floor((y-rect.top)*h/rect.height);
        const pixel = new Uint8Array(4);
        if (px>=0 && px<w && py>=0 && py<h) gl.readPixels(px,py,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        resolve(pixel[3]>15);
        if(pieces.length || this.favorite){gl.clear(gl.COLOR_BUFFER_BIT);this.layers.forEach(paint)}
      }
      this.host.dataset.motion = main.state.getCurrent(0)?.animation.name || "";
    };
    this.frame = requestAnimationFrame(draw);
  }
  enterBurstIdle() {
    if(this.host.dataset.phase==="idle")return;
    this.host.dataset.phase="idle";
    this.onBurstIdle?.();
  }
  canSpeak() {
    return this.ready && (this.interactive || this.favorite || this.host.dataset.phase==="idle");
  }
  hitCharacter(x,y) {
    if (!this.canSpeak()) return false;
    if(this.burstHit)return this.burstHit(x,y);
    this.hit?.resolve(false);
    return new Promise(resolve=>{ this.hit={x,y,resolve}; });
  }
  tapWallpaper() {
    if (!this.ready) return;
    for (const part of this.layers) {
      if (!part.tap || part.tap===part.name) continue;
      part.state.setAnimation(0,part.tap,false);
      part.state.addAnimation(0,part.name,true,0);
    }
  }
  react(motion, kind) {
    if (!this.ready || !this.interactive) return;
    const fallback = kind==="idle" ? ["idle2","idle_2","special","action","smile"] : ["action","touch","delight","smile","shy","surprise"];
    const name = this.find(motion) || fallback.map(this.find).find(Boolean);
    if (name && name!==this.base) {
      const current=this.mainPart.state.getCurrent(0);
      if(current && !current.isComplete() && (current.animation.name===name || current.animation.name==="action"))return;
      for (const part of this.layers) {
        if(!part.skeleton.data.findAnimation(name))continue;
        part.state.setAnimation(0,name,false);
        part.state.addAnimation(0,part.name,true,0);
      }
    }
  }
}

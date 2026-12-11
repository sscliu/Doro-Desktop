import {createBurst} from "./vendor/burst/burst_scene.js";
async function loadVideo(video,sources,signal){
  for(const source of sources.filter(Boolean)){
    signal.throwIfAborted();
    const listeners=new AbortController();
    try{
      await new Promise((resolve,reject)=>{
        const options={signal:listeners.signal,once:true};
        video.addEventListener("loadeddata",resolve,options);
        video.addEventListener("error",()=>reject(Error(source)),options);
        signal.addEventListener("abort",()=>reject(signal.reason),options);
        video.src=source;
      });
      return source;
    }catch(error){signal.throwIfAborted();if(source===sources.at(-1))throw error}
    finally{listeners.abort()}
  }
}

// Chromium may reject muted video playback while a window is fully occluded.
// Wait for focus to return without treating a power-saving pause as a broken file.
async function playVisible(video,signal){
  while(true){
    signal.throwIfAborted();
    if(document.hidden){
      await new Promise((resolve,reject)=>{
        const done=()=>{signal.removeEventListener("abort",stop);resolve()};
        const stop=()=>{document.removeEventListener("visibilitychange",done);reject(signal.reason)};
        document.addEventListener("visibilitychange",done,{once:true});
        signal.addEventListener("abort",stop,{once:true});
      });
      continue;
    }
    if(video.hidden)return;
    try{return await video.play()}
    catch(error){if(!document.hidden || error.name!=="AbortError")throw error}
  }
}

export async function playLobbyRecording(stage,item,signal){
  const {video:source,loop,idleAt,loopStart,loopEnd,start=0}=item.presentation;
  const video=document.createElement("video");
  video.className="recorded-cut";
  video.muted=true;
  video.playsInline=true;
  stage.host.append(video);
  let callback,standby,loopReady=false;
  stage.dispose=()=>{
    if(callback!==undefined)video.cancelVideoFrameCallback(callback);
    video.onended=null;
    video.pause();
    video.removeAttribute("src");
    video.load();
    if(standby){standby.pause();standby.removeAttribute("src");standby.load()}
  };
  await loadVideo(video,[source],signal);
  signal.throwIfAborted();
  if(loop){
    standby=document.createElement("video");standby.className="recorded-cut";
    standby.muted=true;standby.playsInline=true;standby.loop=true;standby.hidden=true;
    stage.host.append(standby);
    const loading=loadVideo(standby,[loop],signal).then(()=>{loopReady=true});
    await loading;
  }
  stage.burstHit=(x,y)=>{
    const active=video.hidden?standby:video;
    const r=active.getBoundingClientRect();
    const scale=(stage.fill?Math.max:Math.min)(r.width/active.videoWidth,r.height/active.videoHeight);
    return Math.abs(x-r.left-r.width/2)<=active.videoWidth*scale/2 && Math.abs(y-r.top-r.height/2)<=active.videoHeight*scale/2;
  };
  let lastFrame;
  function repeat(){
    if(signal.aborted)return;
    stage.host.dataset.motion="idle";
    stage.enterBurstIdle();
    if(loopReady){
      standby.hidden=false;video.hidden=true;video.pause();
      void playVisible(standby,signal).catch(()=>{if(!signal.aborted && !standby.hidden){loopReady=false;standby.hidden=true;video.hidden=false;repeat()}});
      return;
    }
    if(!loopStart){video.pause();return}
    video.currentTime=loopStart;
    if(video.paused)void playVisible(video,signal).catch(()=>{});
  }
  function frame(now,{mediaTime}){
    if(signal.aborted)return;
    if(!video.seeking && mediaTime!==lastFrame){
      if(mediaTime>=idleAt && stage.host.dataset.phase==="intro"){
        stage.host.dataset.motion="idle";
        stage.enterBurstIdle();
      }
      // Older masters include the first full loop in the opening video.
      // Its first frame also starts the preloaded loop.
      const handoff=loopReady && loopStart>0?loopStart:loopEnd;
      if(mediaTime>=handoff)repeat();
      lastFrame=mediaTime;
    }
    callback=video.requestVideoFrameCallback(frame);
  }
  video.onended=repeat;
  stage.replay=()=>{
    lastFrame=undefined;
    if(standby){standby.pause();standby.hidden=true;if(loopReady)standby.currentTime=0}
    video.hidden=false;
    stage.host.dataset.phase="intro";stage.host.dataset.motion="skillcut";
    video.currentTime=start;
    return playVisible(video,signal);
  };
  stage.interactive=false;
  stage.ready=true;stage.host.dataset.model=item.id;
  callback=video.requestVideoFrameCallback(frame);
  await stage.replay();
}
export async function loadLobbyLoop(stage,item,signal,mediaUrl){
  const record=item.lobbyLoop;
  const response=await fetch(record.path,{signal});
  if(!response.ok)throw Error(record.path);
  const scene=await response.json();
  signal.throwIfAborted();
  const canvas=document.createElement("canvas");
  canvas.style.cssText="position:absolute;inset:0;visibility:hidden";
  const intro=stage.host.querySelector("canvas");
  stage.host.append(canvas);
  let engine;
  const dispose=stage.dispose;
  stage.dispose=()=>{
    engine?.dispose();
    canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
    dispose?.();
  };
  engine=await createBurst(canvas,scene,location.href,()=>{},key=>mediaUrl(record.assets[key]),signal);
  signal.throwIfAborted();
  if(engine.failedModels.length || engine.failedTextures.length)throw Error("Incomplete lobby assets");
  const previousHit=stage.burstHit;
  let start;
  stage.lobbyPlayer=now=>{
    start??=now;
    const height=Math.max(2,Math.min(1920,Math.round(canvas.clientHeight*devicePixelRatio)));
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    const width=Math.max(2,Math.round(height*(stage.fill?aspect:Math.min(aspect,1))));
    canvas.style.objectFit="contain";
    engine.render(((now-start)/1000)%scene.duration,true,true,false,{width,height});
    canvas.style.visibility="visible";
    if(intro)intro.style.visibility="hidden";
    stage.host.dataset.motion=record.tracks.join("+");
  };
  stage.burstHit=(x,y)=>{
    if(start===undefined)return previousHit?.(x,y) ?? false;
    const rect=canvas.getBoundingClientRect();
    const factor=Math.min(rect.width/canvas.width,rect.height/canvas.height);
    const w=canvas.width*factor,h=canvas.height*factor;
    const u=(x-rect.left-(rect.width-w)/2)/w,v=(y-rect.top-(rect.height-h)/2)/h;
    return u>=0 && u<=1 && v>=0 && v<=1 && !!engine.pickPart(rect.left+u*rect.width,rect.top+v*rect.height);
  };
  const replay=stage.replay;
  const reset=()=>{
    start=undefined;canvas.style.visibility="hidden";
    if(intro)intro.style.visibility="visible";
  };
  if(replay){
    stage.replay=()=>{reset();replay()};
    stage.replay();
  }
  return reset;
}


import {mediaUrl} from "./stage.mjs";

export class Jukebox {
  constructor(tracks, slot, save, update, failed, prepare) {
    this.prepare=prepare;this.request=0;
    this.tracks=new Map(tracks.map(track=>[track.id,track]));
    this.slot=slot;this.save=save;this.update=update;this.failed=failed;
    this.audio=new Audio();
    this.token=0;this.history=[];this.remaining=[];
    for(const event of ["play","pause"])this.audio.addEventListener(event,update);
  }
  normalize(s){
    const ids=Array.isArray(s.playlist)?s.playlist:[s.music];
    s.playlist=[...new Set(ids.filter(id=>this.tracks.has(id)))];
    if(!["order","shuffle","allRandom"].includes(s.musicMode))s.musicMode="order";
    if(!this.pool(s).includes(s.music))s.music=s.musicMode==="allRandom"?this.pick(this.pool(s)):s.playlist[0]??null;
  }
  pool(s=this.slot()){return s.musicMode==="allRandom"?Array.from(this.tracks.keys()):s.playlist}
  pick(ids){return ids[Math.floor(Math.random()*ids.length)]??null}
  async sync(force=false){
    const request=++this.request;
    const s=this.slot();this.normalize(s);
    if(this.lastSlot!==s || this.mode!==s.musicMode){this.remaining=[];this.history=[]}
    this.lastSlot=s;this.mode=s.musicMode;
    const track=this.tracks.get(s.music);
    if(!force && this.current===track){this.update();return}
    if(track && this.prepare){
      const ready=await this.prepare(track);
      if(request!==this.request || this.slot()!==s)return;
      if(!ready){
        if(this.current && this.pool(s).includes(this.current.id))s.music=this.current.id;
        this.save();this.update();return;
      }
    }
    const token=++this.token;
    this.current=track;this.audio.onended=null;this.audio.pause();
    this.audio.removeAttribute("src");this.audio.load();
    this.update();if(!track)return;
    const play=intro=>{
      if(token!==this.token)return;
      this.audio.src=mediaUrl(intro?track.intro:track.loop);
      this.audio.onended=()=>{if(token===this.token){if(intro)play(false);else this.step(1)}};
      this.audio.play().catch(e=>{if(token===this.token && e.name!=="AbortError")this.failed()});
    };
    play(!!track.intro);
  }
  step(direction){
    const s=this.slot(),ids=this.pool(),n=ids.length;if(!n)return;
    let next;
    if(s.musicMode==="order")next=ids[(Math.max(0,ids.indexOf(s.music))+direction+n)%n];
    else if(direction<0 && this.history.length)next=this.history.pop();
    else{
      this.remaining=this.remaining.filter(id=>ids.includes(id) && id!==s.music);
      if(!this.remaining.length)this.remaining=ids.filter(id=>id!==s.music);
      next=this.pick(this.remaining)??s.music;
      this.remaining=this.remaining.filter(id=>id!==next);
      if(direction>0){this.history.push(s.music);if(this.history.length>ids.length)this.history.shift()}
    }
    s.music=next;this.save();this.sync(true);
  }
  toggle(){
    if(!this.current)return;
    if(this.audio.paused)this.audio.play().catch(()=>this.failed());else this.audio.pause();
  }
}

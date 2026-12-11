// One gesture owns the trigger until release or cancellation. Missed animation
// frames do not queue up delayed shots when the window regains focus.
export class RangeTrigger {
  constructor({aim, fire, leave, meter, canFire=()=>true}) {
    Object.assign(this,{aim,fire,leave,meter,canFire});
  }
  start(profile, pressedAt=performance.now()) {
    this.stop(false);
    this.profile=profile;this.started=pressedAt;this.rounds=0;
    this.next=pressedAt+(profile.mode==="chargeAuto"?profile.chargeMs:0);
    this.aim();
    const tick=now=>{
      if(this.profile!==profile)return;
      const progress=profile.chargeMs?Math.min(1,Math.max(0,now-this.started)/profile.chargeMs):0;
      this.meter(profile.mode,progress);
      if(profile.mode!=="release" && this.canFire() && now>=this.next){
        const rpm=Math.min(profile.maxRpm || profile.rpm,profile.rpm+this.rounds*(profile.ramp || 0));
        this.fire(1,rpm);this.rounds++;
        const interval=60000/rpm;
        this.next+=interval;
        if(this.next<now)this.next=now+interval;
      }
      this.frame=requestAnimationFrame(tick);
    };
    tick(performance.now());
  }
  stop(release){
    if(!this.profile)return false;
    cancelAnimationFrame(this.frame);
    if(release && this.profile.mode==="release" && this.canFire()){
      this.fire(Math.min(1,(performance.now()-this.started)/this.profile.chargeMs));
      this.rounds++;
    }
    this.profile=null;this.meter("",0);this.leave(!release);
    return release && this.rounds>0;
  }
}

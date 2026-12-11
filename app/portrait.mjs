const root="https://raw.githubusercontent.com/Nikke-db/Nikke-db.github.io/06f69baca93e92e68e75b2c82ff49a2686d378bd/l2d/";
export function battleRig(dbId,kind,files){
  const [skel,atlas,...pages]=files[kind],dir=root+dbId+"/"+kind+"/";
  return {skel:dir+skel,atlas:dir+atlas,images:Object.fromEntries(pages.map(page=>[page,dir+page]))};
}

// Sample currently visible facial attachments. Bone coordinates alone can include
// unused faces belonging to other outfits or parts outside the visible pose.
export function faceBounds(slots,oldRuntime){
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const slot of slots){
    const a=slot.attachment;
    if(!a?.region || !slot.bone.active || slot.color.a<.1)continue;
    const count=a.worldVerticesLength||8,points=new Float32Array(count);
    if(a.worldVerticesLength)a.computeWorldVertices(slot,0,count,points,0,2);
    else a.computeWorldVertices(oldRuntime?slot.bone:slot,points,0,2);
    for(let i=0;i<count;i+=2){
      left=Math.min(left,points[i]);right=Math.max(right,points[i]);
      bottom=Math.min(bottom,points[i+1]);top=Math.max(top,points[i+1]);
    }
  }
  if(!(right>left && top>bottom))return null;
  const size=Math.max((right-left)*1.6,(top-bottom)*2.1);
  return {x:(left+right)/2,y:(top+bottom)/2,size};
}
export function trackFace(skeleton,oldRuntime,height){
  const features=skeleton.slots.filter(slot=>/eye|mouth|(?:^|[_/ ])lip|brow/i.test(slot.data.name+" "+(slot.attachment?.name || "")));
  const marker=skeleton.slots.find(slot=>slot.data.name==="face" && slot.attachment?.computeWorldPosition);
  return ()=>{
    const face=faceBounds(features,oldRuntime);
    if(face && face.size>=height*.05 && face.size<=height*.58)return face;
    if(marker?.attachment?.computeWorldPosition){
      const p=marker.attachment.computeWorldPosition(marker.bone,{x:0,y:0});
      if(Number.isFinite(p.x+p.y))return {x:p.x,y:p.y,size:height*.145};
    }
    return face;
  };
}
const labels={
  think:["思考","Thinking","考え中","생각"],no:["拒绝","No","否定","거절"],rage:["愤怒","Fury","激怒","격노"],
  pain:["痛苦","Pain","痛み","고통"],worry:["担忧","Worried","心配","걱정"],good:["满意","Pleased","満足","만족"],
  void:["茫然","Blank","呆然","멍함"],sleep:["睡意","Sleepy","眠気","졸림"],panic:["慌张","Panic","動揺","당황"],
  delight:["喜悦","Delight","喜び","기쁨"],angry:["生气","Angry","怒り","분노"],shy:["害羞","Shy","照れ","수줍음"],
  surprise:["惊讶","Surprise","驚き","놀람"],sad:["难过","Sad","悲しみ","슬픔"],smile:["微笑","Smile","微笑み","미소"],
  cry:["哭泣","Cry","泣く","울음"],normal:["自然","Natural","通常","기본"],serious:["认真","Serious","真剣","진지"],
  happy:["开心","Happy","笑顔","행복"],sorrow:["悲伤","Sorrow","悲哀","비애"],embarrass:["窘迫","Embarrassed","困惑","당황"]
};
export function expressionLabel(name,lang){
  if(/^expression_/i.test(name))return (["表情","Expression","表情","표정"][["zh","en","ja","ko"].indexOf(lang)])+" "+name.slice("expression_".length).replaceAll("_"," ");
  const key=name.toLowerCase().replace(/^(?:face|emotion|expression)[_-]/,"").replace(/[_-]?\d+$/,"");
  return (labels[key]?.[["zh","en","ja","ko"].indexOf(lang)]??key)+(name.match(/\d+$/)?.[0]??"");
}

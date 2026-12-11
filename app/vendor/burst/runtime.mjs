import projected from "./projected-spine.mjs";
import legacy from "../spine-4.0.mjs";
const getSpine=version=>String(version).startsWith("4.0") ? legacy : projected;
async function read(url,signal,method){
  const res=await fetch(url,{signal});
  if(!res.ok)throw Error("HTTP "+res.status);
  return res[method]();
}
async function loadSpineFiles(sp,gl,{atlasURL,skeletonURL,atlasPageURL,signal}){
  const [text,raw]=await Promise.all([read(atlasURL,signal,"text"),read(skeletonURL,signal,"arrayBuffer")]);
  const atlas=new sp.TextureAtlas(text);
  await Promise.all(atlas.pages.map(async page=>{
    const blob=await read(atlasPageURL(page.name),signal,"blob");
    const image=new Image(),url=URL.createObjectURL(blob);
    try{image.src=url;await image.decode();signal.throwIfAborted();page.setTexture(new sp.GLTexture(gl,image))}
    finally{URL.revokeObjectURL(url)}
  }));
  return {atlas,bytes:new Uint8Array(raw)};
}
function createGL(canvas,sp){
  const raw=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
  if(!raw)return null;
  sp.GLTexture.DISABLE_UNPACK_PREMULTIPLIED_ALPHA_WEBGL=true;
  const mgl=new sp.ManagedWebGLRenderingContext(raw);
  return {mgl,renderer:new sp.SceneRenderer(canvas,mgl)};
}
function updateWorldTransform(skeleton){
  const {x,y,scaleX,scaleY}=skeleton;
  skeleton.x=skeleton.y=0;skeleton.scaleX=skeleton.scaleY=1;
  skeleton.updateWorldTransform();
  Object.assign(skeleton,{x,y,scaleX,scaleY});
  for(const bone of skeleton.bones)if(bone.active){
    bone.a*=scaleX;bone.b*=scaleX;bone.c*=scaleY;bone.d*=scaleY;
    bone.worldX=bone.worldX*scaleX+x;bone.worldY=bone.worldY*scaleY+y;
  }
}
export default {getSpine,ensureSpine:getSpine,createGL,loadSpineFiles,updateWorldTransform};


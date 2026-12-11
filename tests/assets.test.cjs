const {test}=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const os=require("node:os");
const fs=require("node:fs");
const path=require("node:path");
const {Assets,groupRanges}=require("../app/assets.cjs");

const hash=data=>crypto.createHash("sha256").update(data).digest("hex");
const pack="v1.0/actor-01.zip";
const one="/art/a.png",two="/art/b.png";
function fixture(t,serve){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"doro-test-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const calls=[];
  const data=Buffer.from("XXhello----world!");
  const index={format:1,repository:"owner/name",packs:{[pack]:data.length},files:{
    ["app"+one]:[pack,2,5,hash("hello")],["app"+two]:[pack,11,5,hash("world")]
  }};
  const store=new Assets(index,root,path.join(root,"cache"),[],async(url,opt)=>{
    assert.equal(url,"https://github.com/owner/name/releases/download/"+pack);
    calls.push(opt.headers.Range);
    const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(opt.headers.Range);
    const body=data.subarray(+a,+b+1);
    const headers={"Content-Range":"bytes "+a+"-"+b+"/"+data.length};
    if(serve)return serve(body,headers,opt.signal);
    return new Response(new ReadableStream({start(c){for(const v of body)c.enqueue(Uint8Array.of(v));c.close()}}),{status:206,headers});
  },()=>{});
  return {store,calls};
}
test("selected range only, concurrent loads share a transfer and offline cache survives",async t=>{
  const {store,calls}=fixture(t);
  await Promise.all([store.ensure([one]),store.resolve("app"+one)]);
  assert.deepEqual(calls,["bytes=2-6"]);
  await store.action("offline",true);
  assert.equal(fs.readFileSync(await store.resolve("app"+one),"utf8"),"hello");
  await assert.rejects(store.ensure([two]),/Offline/);
  await assert.rejects(store.ensure(["/art/unknown.jpg"]),/Unknown/);
  assert.equal(calls.length,1);
});
test("merged ZIP ranges skip headers, validate separately and clean only unprotected cache",async t=>{
  const {store,calls}=fixture(t);
  await store.ensure([two,one]);
  assert.deepEqual(calls,["bytes=2-15"]);
  assert.equal((await store.info()).bytes,10);
  const target=await store.resolve("app"+two);
  assert.equal(fs.readFileSync(target,"utf8"),"world");
  await store.action("clean",[two]);
  assert.equal((await store.info()).bytes,5);
  fs.writeFileSync(target,"wrong");
  assert.equal(await store.action("verify"),1);
  assert.equal((await store.info()).bytes,0);
});
for(const [kind,response] of [
  ["whole package",()=>new Response("entire ZIP")],
  ["wrong range",body=>new Response(body,{status:206,headers:{"Content-Range":"bytes 1-5/17"}})],
  ["short body",(body,headers)=>new Response(body.subarray(0,2),{status:206,headers})],
  ["wrong SHA",(body,headers)=>new Response("HELLO",{status:206,headers})]
])test("reject "+kind+" and remove partial downloads",async t=>{
  const {store}=fixture(t,response);
  await assert.rejects(store.ensure([one]));
  assert.deepEqual(fs.readdirSync(store.cache),[]);
});
test("cancellation stops active transfers",async t=>{
  const {store}=fixture(t,(body,headers,signal)=>new Promise((resolve,reject)=>{
    signal.addEventListener("abort",()=>reject(signal.reason));setImmediate(()=>store.cancel());
  }));
  await assert.rejects(store.ensure([one]),/abort/i);
  assert.deepEqual(fs.readdirSync(store.cache),[]);
});
test("ranges never cross a pack or bridge large unused assets",()=>{
  assert.equal(groupRanges([{pack,start:42,size:6},{pack,start:750,size:6},{pack:"v1.2/new.zip",start:756,size:2}]).length,3);
});

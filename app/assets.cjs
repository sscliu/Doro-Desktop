// Lite bundles pin every media byte range and its SHA-256. No remote code or paths.
const fs=require("node:fs");
const fsp=fs.promises;
const path=require("node:path");
const crypto=require("node:crypto");
const {gunzipSync}=require("node:zlib");
const {setTimeout:delay}=require("node:timers/promises");

function mediaKey(url){
  return "media/"+crypto.createHash("sha256").update(url).digest("hex")+path.extname(new URL(url).pathname).toLowerCase();
}
async function checksum(file){
  const hash=crypto.createHash("sha256");
  for await(const data of fs.createReadStream(file))hash.update(data);
  return hash.digest("hex");
}
function cacheName(row){return row.sha+path.extname(row.name)}
function groupRanges(rows){
  const ranges=[];
  for(const row of rows.sort((a,b)=>a.pack.localeCompare(b.pack)||a.start-b.start)){
    const last=ranges.at(-1),end=row.start+row.size;
    // Merge adjacent selected entries, skipping only the ZIP headers in between.
    if(last && last.pack===row.pack && row.start>=last.end && row.start-last.end<=512 && end-last.start<=64*1024**2){
      last.end=end;last.rows.push(row);
    }else ranges.push({pack:row.pack,start:row.start,end,rows:[row]});
  }
  return ranges;
}
class Assets{
  constructor(index,root,cache,sources,fetch,send){
    if(index.format!==1 || !/^[\w.-]+\/[\w.-]+$/.test(index.repository) ||
       index.repository.split("/").some(part=>[".",".."].includes(part)))throw Error("Invalid media index");
    this.cache=cache;this.fetch=fetch;this.send=send;
    this.base="https://github.com/"+index.repository+"/releases/download/";
    this.packs=index.packs;
    this.rows=new Map();this.bySource=new Map();this.pending=new Map();this.verified=new Set();
    this.queue=[];this.active=0;this.controller=new AbortController();
    fs.mkdirSync(cache,{recursive:true});
    this.offline=fs.existsSync(path.join(cache,"offline"));
    const names=new Map(Array.from(sources,s=>[mediaKey(s),s]));
    for(const [name,[pack,start,size,sha]] of Object.entries(index.files)){
      if(!/^(media\/[a-f0-9]{64}(?:\.\w+)?|app\/art\/[\w./-]+)$/.test(name) || name.includes("..") ||
         !/^v\d+\.\d+(?:\.\d+)?\/[\w-]+\.zip$/.test(pack) || !/^[a-f0-9]{64}$/.test(sha) ||
         ![start,size,index.packs[pack]].every(Number.isSafeInteger) || start<0 || size<=0 || start+size>index.packs[pack])
        throw Error("Invalid asset: "+name);
      const source=name.startsWith("media/")?names.get(name):name.slice(3);
      if(!source)throw Error("Unknown catalog URL: "+name);
      const row={name,source,pack,start,size,sha};
      const installed=path.join(root,name);
      row.builtin=fs.existsSync(installed);
      row.file=row.builtin?installed:path.join(cache,cacheName(row));
      this.rows.set(name,row);this.bySource.set(source,row);
    }
    for(const name of fs.readdirSync(cache))if(/^[a-f0-9]{64}(?:\.\w+)?\.part$/.test(name))fs.rmSync(path.join(cache,name),{force:true});
  }
  async local(row,verify=false){
    if(row.builtin)return true;
    if(!verify && this.verified.has(row.file))return true;
    const stat=await fsp.stat(row.file).catch(()=>null);
    if(!stat)return false;
    if(stat.size===row.size && await checksum(row.file)===row.sha){
      this.verified.add(row.file);return true;
    }
    this.verified.delete(row.file);
    await fsp.rm(row.file,{force:true});
    return false;
  }
  async info(){
    const available=new Map(),files=[];
    let bytes=0;
    for(const item of await fsp.readdir(this.cache)){
      if(!/^[a-f0-9]{64}(?:\.\w+)?$/.test(item))continue;
      const stat=await fsp.stat(path.join(this.cache,item)).catch(()=>null);
      if(stat?.isFile()){available.set(item,stat.size);bytes+=stat.size}
    }
    for(const row of this.rows.values()){
      files.push([row.source,row.size,row.builtin?2:available.get(cacheName(row))===row.size?1:0,cacheName(row)]);
    }
    return {files,bytes,offline:this.offline};
  }
  async transfer(range,signal,progress){
    const {pack,start,end,rows}=range;
    const timeout=AbortSignal.timeout(300000);
    const stop=AbortSignal.any([signal,timeout]);
    const response=await this.fetch(this.base+pack,{
      headers:{Range:"bytes="+start+"-"+(end-1),"Accept-Encoding":"identity"},signal:stop,credentials:"omit"
    });
    if(response.status!==206 || response.headers.get("content-range")!=="bytes "+start+"-"+(end-1)+"/"+this.packs[pack]){
      await response.body?.cancel();throw Error("Range HTTP "+response.status);
    }
    let position=start,i=0,out,hash;
    try{
      for await(const data of response.body){
        stop.throwIfAborted();
        if(position+data.length>end)throw Error("Unexpected response length");
        let p=0;
        while(p<data.length){
          const row=rows[i];
          if(position<row.start){
            const skip=Math.min(data.length-p,row.start-position);position+=skip;p+=skip;continue;
          }
          if(!out){out=await fsp.open(row.file+".part","w");hash=crypto.createHash("sha256")}
          const length=Math.min(data.length-p,row.start+row.size-position);
          const chunk=data.subarray(p,p+length);
          await out.writeFile(chunk);hash.update(chunk);progress(length);
          p+=length;position+=length;
          if(position===row.start+row.size){
            await out.close();out=null;
            if(hash.digest("hex")!==row.sha)throw Error("SHA-256 mismatch");
            await fsp.rename(row.file+".part",row.file);
            this.verified.add(row.file);i++;
          }
        }
      }
      if(position!==end || i!==rows.length)throw Error("Truncated asset");
    }finally{
      if(out)await out.close();
      if(i<rows.length)await fsp.rm(rows[i].file+".part",{force:true});
    }
  }
  pump(){
    while(this.active<5 && this.queue.length){
      const job=this.queue.shift();this.active++;
      job.run().then(job.ok,job.fail).finally(()=>{this.active--;this.pump()});
    }
  }
  async ensure(sources,job){
    const signal=this.controller.signal;
    const unique=this.select(sources),tasks=new Set(),missing=[];
    for(const row of unique){
      signal.throwIfAborted();
      if(await this.local(row))continue;
      if(this.offline)throw Error("Offline");
      missing.push(row);
    }
    const todo=missing.filter(row=>{
      const task=this.pending.get(row.file);
      if(task)tasks.add(task);
      return !task;
    });
    const total=todo.reduce((n,r)=>n+r.size,0);
    let loaded=0,last=0;
    const progress=n=>{
      loaded+=n;
      if(job && (Date.now()-last>100 || loaded===total)){
        this.send({job,loaded,total});last=Date.now();
      }
    };
    if(total)progress(0);
    for(const range of groupRanges(todo)){
      const run=async()=>{
        for(let attempt=0;;attempt++){
          signal.throwIfAborted();
          let count=0;
          try{return await this.transfer(range,signal,n=>{count+=n;progress(n)})}
          catch(e){
            if(signal.aborted || attempt || /^Range HTTP (200|4)/.test(e.message))throw e;
            progress(-count);await delay(400);
          }
        }
      };
      const task=new Promise((ok,fail)=>this.queue.push({run,ok,fail})).finally(()=>{
        for(const row of range.rows)this.pending.delete(row.file);
      });
      for(const row of range.rows)this.pending.set(row.file,task);
      tasks.add(task);
    }
    this.pump();
    const results=await Promise.allSettled(tasks);
    const error=results.find(r=>r.status==="rejected");
    if(error)throw error.reason;
  }
  select(sources){
    if(!Array.isArray(sources) || sources.length>this.rows.size)throw Error("Invalid selection");
    const unique=new Map();
    for(const source of sources){
      const row=this.bySource.get(source);
      if(!row)throw Error("Unknown media");
      unique.set(row.file,row);
    }
    return [...unique.values()];
  }
  async resolve(name){
    const row=this.rows.get(name);
    if(!row)throw Error("Missing index entry");
    await this.ensure([row.source]);
    return row.file;
  }
  cancel(){
    this.controller.abort();this.controller=new AbortController();
  }
  async action(type,arg,job){
    if(type==="info")return this.info();
    if(type==="cancel"){this.cancel();return}
    if(type==="offline"){
      const flag=path.join(this.cache,"offline");
      if(arg===true){await fsp.writeFile(flag,"1");this.cancel()}
      else await fsp.rm(flag,{force:true});
      this.offline=arg===true;return;
    }
    if(type==="get")return this.ensure(arg,job);
    if(this.pending.size)throw Error("Busy");
    if(type==="clean"){
      const keep=new Set(this.select(arg).map(cacheName));
      for(const file of await fsp.readdir(this.cache)){
        if(!/^[a-f0-9]{64}(?:\.\w+)?$/.test(file) || keep.has(file))continue;
        const dest=path.join(this.cache,file);
        if(this.pending.has(dest))continue;
        this.verified.delete(dest);await fsp.rm(dest,{force:true});
      }
      return;
    }
    if(type==="verify"){
      let invalid=0,loaded=0;
      const signal=this.controller.signal;
      const files=new Set(await fsp.readdir(this.cache));
      const rows=[...this.rows.values()].filter(r=>!r.builtin && files.has(cacheName(r)));
      for(const row of rows){
        signal.throwIfAborted();
        if(!await this.local(row,true))invalid++;
        if(++loaded%50===0)this.send({job,loaded,total:rows.length,checking:true});
      }
      return invalid;
    }
    throw Error("Unknown cache operation");
  }
}

function openAssets(file,root,cache,sources,fetch,send){
  const index=JSON.parse(gunzipSync(fs.readFileSync(file)));
  return new Assets(index,root,cache,sources,fetch,send);
}
module.exports={openAssets,Assets,mediaKey,groupRanges};

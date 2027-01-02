const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');
const MB=1024*1024;

function memoryPlan(modCount=0,total=os.totalmem()/MB,available=os.freemem()/MB){
 const target=modCount>=300?10240:modCount>=150?8192:modCount>=50?6144:modCount>=15?4096:3072;
 const reserve=Math.max(1536,total*0.25);
 const ceiling=Math.min(16384,total-reserve,available-1024);
 return Math.max(768,Math.floor(Math.min(target,ceiling)/256)*256);
}

function optionsFor(version,memory,modCount){
 const match=/^1\\.(\\d+)/.exec(version||'');
 const minor=match?Number(match[1]):99;
 const low=memory<3072||modCount>=150;
 const renderDistance=low?6:8;
 const opts={
  graphics:'fast',
  renderDistance,
  renderClouds:'false',
  particles:low?'decreased':'decreased',
  enableVsync:'false',
  maxFps:120,
  entityDistanceScaling:low?0.65:0.75,
  mipmapLevels:2,
  distortionEffectScale:0,
  fovEffectScale:0
 };
 if(minor>=8)opts.ao='true';
 if(minor>=12)opts.biomeBlendRadius=2;
 if(minor>=18)opts.simulationDistance:low?5:6;
 if(minor>=20)opts.prioritizeChunkUpdates:0;
 return opts;
}

function optimizeOptions(gameDir,version,memory,modCount){
 const file=path.join(gameDir,'options.txt');
 let text='';
 try{text=fs.readFileSync(file,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
 const eol=text.includes('\\r\\n')?'\\r\\n':'\\n';
 const lines=text?text.split(/\\r?\\n/):[];
 const opts=optionsFor(version,memory,modCount);
 const remaining=new Set(Object.keys(opts));
 for(let n=0;n<lines.length;n++){
  const colon=lines[n].indexOf(':');
  if(colon<0)continue;
  const key=lines[n].slice(0,colon);
  if(Object.hasOwn(opts,key)){
   lines[n]=key+':'+opts[key];
   remaining.delete(key);
  }
 }
 if(lines.at(-1)==='')lines.pop();
 for(const key of remaining)lines.push(key+':'+opts[key]);
 const result=lines.join(eol)+eol;
 if(result!==text){
  fs.mkdirSync(gameDir,{recursive:true});
  fs.writeFileSync(file,result,'utf8');
 }
}

function launchMemory(settings,instance){
 return settings.autoMemory!==false
  ?memoryPlan((instance.mods||[]).filter(m=>m.enabled!==false).length)
  :Math.max(1024,Math.min(65536,Number(settings.memory)||4096));
}

module.exports={memoryPlan,optionsFor,optimizeOptions,launchMemory};

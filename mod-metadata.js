const fs=require('fs');
const Zip=require('adm-zip');
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function metadata(file){
 try{
  if(fs.statSync(file).size>128*1024*1024)return {};
  const zip=new Zip(file);
  function read(name,max){
   if(typeof name!=='string'||name.length>240||name.includes('\\')||name.split('/').some(x=>!x||x==='.'||x==='..'))return null;
   const e=zip.getEntry(name);if(!e||e.isDirectory||e.header.size>max)return null;
   return e.getData();
  }
  let name='',icon='';
  const fabric=read('fabric.mod.json',65536);
  const quilt=read('quilt.mod.json',65536);
  if(fabric){
   const j=JSON.parse(fabric.toString('utf8'));name=j.name||j.id||'';
   icon=typeof j.icon==='string'?j.icon:j.icon&&Object.entries(j.icon).sort((a,b)=>Number(b[0])-Number(a[0]))[0]?.[1];
  }else if(quilt){
   const j=JSON.parse(quilt.toString('utf8')).quilt_loader||{};name=j.metadata?.name||j.id||'';icon=j.metadata?.icon||'';
  }else{
   const toml=read('META-INF/neoforge.mods.toml',65536)||read('META-INF/mods.toml',65536);
   if(toml){const t=toml.toString('utf8');name=/^\s*displayName\s*=\s*["']([^"'\r\n]+)["']/m.exec(t)?.[1]||'';icon=/^\s*logoFile\s*=\s*["']([^"'\r\n]+)["']/m.exec(t)?.[1]||''}
  }
  const b=read(icon,131072);
  return {name:typeof name==='string'?name.slice(0,120):'',icon:b&&b.length>=24&&b.subarray(0,8).equals(signature)&&b.readUInt32BE(16)<=1024&&b.readUInt32BE(20)<=1024?'data:image/png;base64,'+b.toString('base64'):''};
 }catch{return {}}
}
module.exports={metadata};

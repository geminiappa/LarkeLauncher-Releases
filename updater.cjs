const fs=require('fs');
const path=require('path');
const AdmZip=require('adm-zip');
const {spawn}=require('child_process');
const [zip,target,pid]=process.argv.slice(2);
function alive(){try{process.kill(Number(pid),0);return true}catch{return false}}
(async()=>{
 for(let n=0;n<80&&alive();n++)await new Promise(r=>setTimeout(r,250));
 const z=new AdmZip(zip);
 for(const e of z.getEntries()){
  const name=e.entryName.replace(/\\/g,'/');
  if(!name||name.endsWith('/')||name.startsWith('data/')||name.startsWith('electron/'))continue;
  const dest=path.resolve(target,name);
  if(!dest.startsWith(path.resolve(target)+path.sep))continue;
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,e.getData());
 }
 fs.rmSync(zip,{force:true});spawn(process.execPath,[path.join(target,'main.js')],{detached:true,stdio:'ignore',windowsHide:true}).unref();
})().catch(()=>process.exit(1));
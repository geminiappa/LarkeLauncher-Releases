const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const AdmZip=require('adm-zip');
const {spawn}=require('child_process');
const [zip,pid]=process.argv.slice(2);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function alive(){try{process.kill(Number(pid),0);return true}catch{return false}}
(async()=>{
 if(!zip||!/^\d+$/.test(pid||''))throw Error('Invalid updater arguments');
 for(let n=0;n<120&&alive();n++)await sleep(250);
 const archive=new AdmZip(zip),files=archive.getEntries().filter(e=>!e.isDirectory);
 if(files.length!==1||files[0].entryName.replace(/\\\\/g,'/')!=='LarkeLauncher.exe')throw Error('Unexpected update archive');
 const bytes=files[0].getData();
 if(bytes.length<4096||bytes[0]!==0x4d||bytes[1]!==0x5a||bytes.subarray(bytes.length-56,bytes.length-40).toString('ascii')!=='LARKEPACK0000001')throw Error('Invalid launcher package');
 const hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,20);
 const dir=path.join(path.dirname(zip),'staged',hash),dest=path.join(dir,'LarkeLauncher.exe'),tmp=dest+'.tmp';
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(tmp,bytes);
 fs.renameSync(tmp,dest);
 fs.rmSync(zip,{force:true});
 spawn(dest,[],{detached:true,stdio:'ignore',windowsHide:true,cwd:dir}).unref();
})().catch(error=>{
 try{fs.writeFileSync(path.join(path.dirname(zip||'.'),'update-error.log'),String(error&&error.stack||error))}catch{}
 process.exit(1);
});
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const {execFile}=require('child_process');
const {promisify}=require('util');
const exec=promisify(execFile);
const S=require('./service');
async function sha1(file){
 const h=crypto.createHash('sha1');
 for await(const b of fs.createReadStream(file))h.update(b);
 return h.digest('hex');
}
async function installAssets(v,report){
 const a=v.assetIndex;
 if(!a)return;
 if(!/^[\w.-]+$/.test(a.id))throw Error('Некорректный индекс ресурсов');
 const file=path.join(S.SHARED,'assets','indexes',a.id+'.json');
 if(!fs.existsSync(file)||a.sha1&&await sha1(file)!==a.sha1)await S.download(a.url,file,{sha1:a.sha1});
 const index=JSON.parse(fs.readFileSync(file,'utf8'));
 const unique=new Map();
 for(const x of Object.values(index.objects)){
   if(!/^[a-f0-9]{40}$/.test(x.hash))throw Error('Некорректный ресурс');
   unique.set(x.hash,x);
 }
 const missing=[];
 for(const x of unique.values()){
   const dest=path.join(S.SHARED,'assets','objects',x.hash.slice(0,2),x.hash);
   if(!fs.existsSync(dest)||fs.statSync(dest).size!==x.size||await sha1(dest)!==x.hash)missing.push({hash:x.hash,dest});
 }
 let done=0, cursor=0;
 if(missing.length)report("Ресурсы Minecraft",0,missing.length);
 async function worker(){
 while(cursor<missing.length){
   const pos=cursor;cursor+=32;
   const batch=missing.slice(pos,pos+32),args=['--parallel','--parallel-max','12','--parallel-immediate'];
   for(let j=0;j<batch.length;j++){
     const x=batch[j];S.ensure(path.dirname(x.dest));
     if(j)args.push('--next');
     args.push('--fail','--location','--silent','--show-error','--proto','=https','--proto-redir','=https','--connect-timeout','20','--max-time','180','--output',x.dest+'.part','https://resources.download.minecraft.net/'+x.hash.slice(0,2)+'/'+x.hash);
   }
   try{await exec('curl.exe',args,{windowsHide:true,maxBuffer:1024*1024})}catch{}
   for(const x of batch){
     const tmp=x.dest+'.part';
     if(fs.existsSync(tmp)&&await sha1(tmp)===x.hash)fs.renameSync(tmp,x.dest);
     else {fs.rmSync(tmp,{force:true});await S.download('https://resources.download.minecraft.net/'+x.hash.slice(0,2)+'/'+x.hash,x.dest,{sha1:x.hash})}
     done++;report("Ресурсы Minecraft",done,missing.length);
   }
 }
 }
 await Promise.all(Array.from({length:Math.min(4,Math.ceil(missing.length/32))},worker));

 if(v.logging?.client?.file){
   const f=v.logging.client.file;
   if(/^[\w.-]+$/.test(f.id)){
     const dest=path.join(S.SHARED,'assets','log_configs',f.id);
     if(!fs.existsSync(dest)||await sha1(dest)!==f.sha1)await S.download(f.url,dest,{sha1:f.sha1});
   }
 }
}
module.exports={installAssets};
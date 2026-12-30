const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const {execFile}=require('child_process');
const {promisify}=require('util');
const exec=promisify(execFile);
const S=require('./service');
async function sha1(file){
 const h=crypto.createHash('sha1');for await(const b of fs.createReadStream(file))h.update(b);return h.digest('hex');
}
async function downloadMany(entries,report){
 const missing=[];
 for(const x of entries){
   if(!/^[a-f0-9]{40}$/.test(x.sha1)||new URL(x.url).protocol!=='https:')throw Error('Некорректный файл');
   if(!fs.existsSync(x.dest)||fs.statSync(x.dest).size!==x.size||await sha1(x.dest)!==x.sha1)missing.push(x);
 }
 let cursor=0,done=0,failed=null;
 if(missing.length)report(0,missing.length);
 async function worker(){
  while(cursor<missing.length&&!failed){
   const pos=cursor;cursor+=32;const batch=missing.slice(pos,pos+32);
   try{
    const args=['--parallel','--parallel-max','12','--parallel-immediate'];
    for(let j=0;j<batch.length;j++){
      const x=batch[j];S.ensure(path.dirname(x.dest));if(j)args.push('--next');
      args.push('--fail','--location','--silent','--show-error','--proto','=https','--proto-redir','=https','--connect-timeout','20','--max-time','180','--output',x.dest+'.part',x.url);
    }
    try{await exec('curl.exe',args,{windowsHide:true,maxBuffer:1024*1024})}catch{}
    for(const x of batch){
      const tmp=x.dest+'.part';
      if(fs.existsSync(tmp)&&await sha1(tmp)===x.sha1)fs.renameSync(tmp,x.dest);
      else{fs.rmSync(tmp,{force:true});await S.download(x.url,x.dest,{sha1:x.sha1})}
      done++;report(done,missing.length);
    }
   }catch(e){failed=e}
  }
 }
 await Promise.all(Array.from({length:Math.min(4,Math.ceil(missing.length/32))},worker));
 if(failed)throw failed;
}
module.exports={sha1,downloadMany};
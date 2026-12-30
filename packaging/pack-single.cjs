const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process'),{pipeline}=require('node:stream/promises');
function command(exe,args,cwd){const r=spawnSync(exe,args,{cwd,stdio:'inherit',windowsHide:true});if(r.error||r.status!==0)throw Error(exe+' failed: '+(r.error?.message||r.status))}
async function main(){
 const portable=path.resolve(process.argv[2]||'portable'),output=path.resolve(process.argv[3]||'LarkeLauncher-Windows-x64.zip');
 if(!fs.existsSync(path.join(portable,'LarkeLauncher.exe')))throw Error('Portable launcher missing');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'larke-pack-'));
 try{
  const payload=path.join(tmp,'payload.zip'),exe=path.join(tmp,'LarkeLauncher.exe'),archive=path.join(tmp,'final.zip');
  if(process.platform==='win32')command('tar.exe',['-a','-cf',payload,'-C',portable,'.'],tmp);
  else command('zip',['-q','-r','-6',payload,'.'],portable);
  const sha=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(payload))sha.update(chunk);
  const digest=sha.digest(),trailer=Buffer.alloc(56);trailer.write('LARKEPACK0000001',0,'ascii');
  trailer.writeBigUInt64LE(BigInt(fs.statSync(payload).size),16);digest.copy(trailer,24);
  fs.copyFileSync(path.join(__dirname,'LarkeBootstrap.exe'),exe);
  await pipeline(fs.createReadStream(payload),fs.createWriteStream(exe,{flags:'a'}));fs.appendFileSync(exe,trailer);
  if(process.platform==='win32')command('tar.exe',['-a','-cf',archive,'LarkeLauncher.exe'],tmp);
  else command('zip',['-q','-0',archive,'LarkeLauncher.exe'],tmp);
  fs.copyFileSync(archive,output);console.log('Single executable archive:',output);
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});

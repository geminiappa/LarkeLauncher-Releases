const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
async function main(){
 const {downloadArtifact}=require('@electron/get'),Zip=require('adm-zip'),R=require('resedit');
 const version=require('electron/package.json').version;
 const archive=await downloadArtifact({version,artifactName:'electron',platform:'win32',arch:'x64'});
 const target=path.resolve('portable');fs.rmSync(target,{recursive:true,force:true});fs.rmSync(path.resolve('LarkeLauncher-Windows-x64.zip'),{force:true});
 new Zip(archive).extractAllTo(target,true);
 const exe=path.join(target,'LarkeLauncher.exe');fs.renameSync(path.join(target,'electron.exe'),exe);
 const pe=R.NtExecutable.from(fs.readFileSync(exe),{ignoreCert:true}),res=R.NtExecutableResource.from(pe);
 const groups=R.Resource.IconGroupEntry.fromEntries(res.entries);
 const icon=R.Data.IconFile.from(fs.readFileSync('ui/icon.ico'));
 for(const group of groups)R.Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,icon.icons.map(x=>x.data));
 const vi=R.Resource.VersionInfo.fromEntries(res.entries)[0];
 if(vi){vi.setFileVersion(0,2,3,0);vi.setProductVersion(0,2,3,0);
  for(const lang of vi.getAvailableLanguages())vi.setStringValues(lang,{FileDescription:'LarkeLauncher',ProductName:'LarkeLauncher',CompanyName:'LarkeLauncher'});
  vi.outputToResourceEntries(res.entries)}
 res.outputResource(pe);fs.writeFileSync(exe,Buffer.from(pe.generate()));
 const app=path.join(target,'resources','app');fs.mkdirSync(app,{recursive:true});
 for(const f of ['main.js','preload.js','service.js','network.js','minecraft.js','curl-agent.js','assets.js','bulk.js','runtime.js','optimization.js','mod-metadata.js','larke-account.js','discord-presence.js','updater.cjs','package.json','package-lock.json','ui'])fs.cpSync(f,path.join(app,f),{recursive:true});
 function install(dir){const r=spawnSync('npm',['ci','--omit=dev','--no-audit','--no-fund'],{cwd:dir,stdio:'inherit'});if(r.status!==0)throw Error('npm ci failed')}
 install(app);
 const acc=path.join(app,'account-server');fs.mkdirSync(acc);
 for(const f of ['server.js','store.js','profiles.js','yggdrasil.js','community.js','migrations','public','package.json','package-lock.json'])fs.cpSync(path.join('account-server',f),path.join(acc,f),{recursive:true});
 install(acc);
 console.log('Windows portable ready');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});

const fs=require('fs');
const path=require('path');
const S=require('./service');
const {downloadMany,sha1}=require('./bulk');
const INDEX='https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
async function installRuntime(major,component,report){
 const target=component||({8:'jre-legacy',16:'java-runtime-alpha',17:'java-runtime-gamma',21:'java-runtime-delta',25:'java-runtime-epsilon'})[major];
 if(!target||!/^[a-z0-9-]+$/.test(target))throw Error('Неизвестный компонент Java');
 report('Подготовка Java '+major);
 const index=await S.json(INDEX);
 const entry=index['windows-x64']?.[target]?.find(x=>x.availability.progress===100);
 if(!entry)throw Error('Java '+major+' недоступна для Windows x64');
 const mf=entry.manifest;
 const file=path.join(S.ensure(path.join(S.ROOT,'cache')),'java-'+mf.sha1+'.json');
 if(!fs.existsSync(file)||await sha1(file)!==mf.sha1)await S.download(mf.url,file,{sha1:mf.sha1});
 const manifest=JSON.parse(fs.readFileSync(file,'utf8'));
 const final=path.join(S.ROOT,'java',String(major)),stage=final+'.stage';
 S.ensure(stage);
 const files=[];
 for(const [rel,item] of Object.entries(manifest.files)){
   const dest=S.safe(stage,rel);
   if(item.type==='directory')S.ensure(dest);
   else if(item.type==='file'){
     const d=item.downloads.raw;files.push({dest,url:d.url,sha1:d.sha1,size:d.size});
   }else throw Error('Неподдерживаемый тип файла Java');
 }
 await downloadMany(files,(done,total)=>report('Java '+major,done,total));
 if(!fs.existsSync(path.join(stage,'bin','java.exe')))throw Error('Java не найдена в пакете');
 if(fs.existsSync(final))fs.rmSync(final,{recursive:true,force:true});
 fs.renameSync(stage,final);
 return path.join(final,'bin','java.exe');
}
module.exports={installRuntime};
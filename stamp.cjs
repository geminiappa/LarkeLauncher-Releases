const path=require('path');
(async()=>{
 const {rcedit}=await import('rcedit');
 await rcedit(process.argv[2],{icon:path.join(__dirname,'ui','icon.ico'),'file-version':'0.2.0','product-version':'0.2.0','version-string':{ProductName:'LarkeLauncher',FileDescription:'LarkeLauncher',CompanyName:'LarkeLauncher'}});
})().catch(e=>{console.error(e);process.exitCode=1});
const {spawn}=require('child_process');
const transfer=require('@xmcl/file-transfer');
const {Agent}=require(require.resolve('undici',{paths:[require.resolve('@xmcl/file-transfer')]}));
const agent=transfer.resolveAgent({dispatcher:new Agent({connections:16,connect:{timeout:15000},headersTimeout:30000,bodyTimeout:30000})});
let active=0;const queue=[];
async function acquire(){if(active<12){active++;return}await new Promise(r=>queue.push(r))}
function release(){const next=queue.shift();if(next)next();else active--}
if(process.platform==='win32'){
 agent.dispatch=async function(url,method,headers,destination,handle,progress,signal){
   if(url.protocol!=='https:')throw Error('Требуется HTTPS');
   await acquire();
   try{
     if(signal?.aborted)throw Error('Загрузка отменена');
     const args=['--fail','--location','--silent','--show-error','--proto','=https','--proto-redir','=https','--connect-timeout','20','--max-time','300','--retry','2','--output','-'];
     for(const [k,v] of Object.entries(headers||{}))args.push('--header',k+': '+v);
     args.push(url.toString());
     const child=spawn('curl.exe',args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
     let err='';child.stderr.on('data',b=>err+=b.toString().slice(0,1000));
     const closed=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve)});
     const abort=()=>child.kill();signal?.addEventListener?.('abort',abort,{once:true});
     await handle.truncate(0);let offset=0;
     try{
       for await(const b of child.stdout){let written=0;while(written<b.length){const r=await handle.write(b,written,b.length-written,offset);written+=r.bytesWritten;offset+=r.bytesWritten}}
       const code=await closed;if(code!==0)throw Error('curl '+code+' · '+err.trim());
     }catch(e){child.kill();await closed.catch(()=>{});throw e}
     finally{signal?.removeEventListener?.('abort',abort)}
   }finally{release()}
 };
}
module.exports=agent;
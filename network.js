const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const exec=promisify(execFile);

// Chromium uses the desktop proxy and certificate settings in the packaged app.
function desktopFetch(url,options){
 if(process.type==='browser')return require('electron').net.fetch(url,options);
 return globalThis.fetch(url,options);
}
async function publicCurl(url,options){
 const args=['--silent','--show-error','--location','--proto','=https','--proto-redir','=https',
  '--connect-timeout','12','--max-time','35','--max-filesize','33554432','--write-out','\n%{http_code}'];
 for(const [key,value] of new Headers(options.headers||{})){
  if(['user-agent','accept'].includes(key.toLowerCase()))args.push('--header',key+': '+value);
 }
 args.push('--',String(url));
 const {stdout}=await exec('curl.exe',args,{encoding:'buffer',windowsHide:true,maxBuffer:34*1024*1024,signal:options.signal});
 const status=Number(stdout.subarray(-3).toString('ascii'));
 if(!Number.isInteger(status)||status<200||status>599)throw Error('Invalid HTTP response');
 return new Response([204,205,304].includes(status)?null:stdout.subarray(0,-4),{status});
}
function networkError(url){
 let host='сервер';try{host=new URL(url).hostname}catch{}
 return Error('Не удалось подключиться к '+host+'. Проверьте интернет, прокси или VPN и повторите попытку.');
}
function createFetch({fetchImpl=desktopFetch,curlImpl=publicCurl,platform=process.platform}={}){
 return async function requestFetch(url,options={}){
  try{return await fetchImpl(url,options)}catch(error){
   if(options.signal?.aborted)throw Error('Запрос отменён или время ожидания истекло.');
   const headers=new Headers(options.headers||{});
   const publicGet=(!options.method||options.method.toUpperCase()==='GET')&&!options.body&&
    !headers.has('authorization')&&!headers.has('cookie')&&options.redirect!=='error'&&new URL(url).protocol==='https:';
   if(platform==='win32'&&publicGet){
    try{return await curlImpl(url,options)}catch{}
   }
   throw networkError(url);
  }
 };
}
module.exports={requestFetch:createFetch(),createFetch,networkError};


const {requestFetch}=require('./network');
const http=require('http');
const crypto=require('crypto');
const fs=require('fs');
const path=require('path');
const {spawn}=require('child_process');
const {safeStorage,shell}=require('electron');
const S=require('./service');
const file=path.join(S.ROOT,'larke-account.bin');
const LOCAL='http://127.0.0.1:3210';
const DEFAULT='https://larke-account.onrender.com';
let localProcess=null;
let activeGame=null;
function urlFor(value){
 let u;try{u=new URL(value||LOCAL)}catch{throw Error('Некорректный адрес LarkeAccount')}
 if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw Error('Нужен HTTPS адрес сайта');
 return u.origin;
}
function read(){
 try{return JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))}catch{return null}
}
function account(expected){const a=read();return a&&(!expected||a.url===urlFor(expected))?{signedIn:true,username:a.user.username,url:a.url}:{signedIn:false}}
let avatarCache=null;
async function avatar(expected){
 const a=read();if(!a||a.url!==urlFor(expected))return null;
 try{
  if(a.url===LOCAL)await localReady();
  const r=await requestFetch(a.url+'/api/me',{headers:{Authorization:'Bearer '+a.token},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!r.ok)return null;
  const p=await r.json();if(!/^[a-f0-9]{64}$/.test(p.skinHash||''))return null;
  if(avatarCache?.hash===p.skinHash)return avatarCache.src;
  let img;
  for(let attempt=0;attempt<2;attempt++){
   try{img=await requestFetch(a.url+'/textures/'+p.skinHash+'?launcher='+Date.now(),{signal:AbortSignal.timeout(10000),redirect:'error'});if(img.ok)break}catch{}
  }
  if(!img?.ok)return null;
  const b=Buffer.from(await img.arrayBuffer());
  if(b.length<33||b.length>65536||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.readUInt32BE(16)!==64||b.readUInt32BE(20)!==64)return null;
  const src='data:image/png;base64,'+b.toString('base64');avatarCache={hash:p.skinHash,src};return src;
 }catch{return null}
}
async function verified(expected){
 const a=read();if(!a||a.url!==urlFor(expected))return false;
 try{
  if(a.url===LOCAL)await localReady();
  const r=await requestFetch(a.url+'/api/me',{headers:{Authorization:'Bearer '+a.token},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!r.ok)return false;
  const p=await r.json();return p.verified===true;
 }catch{return false}
}
async function localReady(){
 async function ready(){try{const r=await requestFetch(LOCAL+'/health',{signal:AbortSignal.timeout(1000)});return r.ok&&(await r.text()).includes('LarkeAccount')}catch{return false}}
 if(await ready())return;
 if(!localProcess||localProcess.exitCode!==null){
   const env={...process.env,ELECTRON_RUN_AS_NODE:'1',PORT:'3210',HOST:'127.0.0.1',PUBLIC_URL:LOCAL,ACCOUNT_DATA_DIR:path.join(S.ROOT,'account')};
   delete env.DATABASE_URL;delete env.RENDER;
   localProcess=spawn(process.execPath,[path.join(__dirname,'account-server','server.js')],{env,windowsHide:true,stdio:'ignore'});
   localProcess.on('error',()=>{});localProcess.on('exit',()=>{localProcess=null});
 }
 for(let n=0;n<40;n++){if(await ready())return;await new Promise(r=>setTimeout(r,150))}
 throw Error('Не удалось запустить локальный LarkeAccount');
}
async function site(value){const url=urlFor(value);if(url===LOCAL)await localReady();await shell.openExternal(url);return true}
async function signIn(value){
 const url=urlFor(value);if(url===LOCAL)await localReady();
 if(!safeStorage.isEncryptionAvailable())throw Error('Защищённое хранилище недоступно');
 const state=crypto.randomBytes(32).toString('hex'),verifier=crypto.randomBytes(32).toString('base64url');
 const cc=crypto.createHash('sha256').update(verifier).digest('base64url');
 let resolveCode,rejectCode;
 const codePromise=new Promise((r,j)=>{resolveCode=r;rejectCode=j});
 const server=http.createServer((req,res)=>{
   const u=new URL(req.url,'http://127.0.0.1');
   if(req.method!=='GET'||u.pathname!=='/callback'||u.searchParams.get('state')!==state||! /^[a-f0-9]{64}$/.test(u.searchParams.get('code')||'')){res.writeHead(400);return res.end('Invalid request')}
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'"});
   res.end('<h1>Вход выполнен</h1><p>Можно закрыть эту вкладку.</p>');resolveCode(u.searchParams.get('code'));
 });
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
 const timer=setTimeout(()=>rejectCode(Error('Время входа истекло')),180000);
 try{
   const cb='http://127.0.0.1:'+server.address().port+'/callback';
   const auth=new URL(url+'/authorize');auth.search=new URLSearchParams({redirect_uri:cb,state,code_challenge:cc});
   await shell.openExternal(auth.href);
   const code=await codePromise;
   const r=await requestFetch(url+'/api/desktop/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,verifier}),signal:AbortSignal.timeout(20000)});
   if(!r.ok)throw Error('Не удалось подтвердить вход');
   const a=await r.json();if(!a.token||!a.user?.username)throw Error('Некорректный ответ сервера');
   S.ensure(S.ROOT);avatarCache=null;fs.writeFileSync(file,safeStorage.encryptString(JSON.stringify({...a,url})));
   return account();
 }finally{clearTimeout(timer);server.close()}
}
async function signOut(){
 const a=read();
 if(a){try{await requestFetch(a.url+'/api/logout',{method:'POST',headers:{Authorization:'Bearer '+a.token},signal:AbortSignal.timeout(5000)})}catch{}}
 try{fs.unlinkSync(file)}catch{}
 avatarCache=null;
 return account();
}
async function communityCall(endpoint,method='GET',data){
 const a=read();if(!a)throw Error('Войдите в LarkeAccount');
 const r=await requestFetch(a.url+endpoint,{method,headers:{Authorization:'Bearer '+a.token,...(data?{'Content-Type':'application/json'}:{})},
   ...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(12000),redirect:'error'});
 const result=await r.json();if(!r.ok)throw Error(result.error||'Сессия истекла. Войдите снова.');return result;
}
async function startGame(instance){
 const a=read();if(!a)throw Error('Войдите в LarkeAccount в настройках');
 if(a.url===LOCAL)await localReady();
 const r=await requestFetch(a.url+'/api/game/start',{method:'POST',headers:{Authorization:'Bearer '+a.token,'Content-Type':'application/json'},body:JSON.stringify({instance}),signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Сессия LarkeAccount истекла. Войдите снова.');
 const g=await r.json();if(!g.accessToken||!g.profile?.uuid||!g.profile?.name)throw Error('Некорректный игровой профиль');
 const current={url:a.url,token:g.accessToken};activeGame=current;
 current.timer=setInterval(()=>requestFetch(current.url+'/api/game/heartbeat',{method:'POST',headers:{Authorization:'Bearer '+current.token},signal:AbortSignal.timeout(10000)}).catch(()=>{}),30000);
 current.timer.unref();return {...g,url:a.url};
}
async function endGame(){
 const g=activeGame;if(!g)return;activeGame=null;clearInterval(g.timer);
 try{await requestFetch(g.url+'/api/game/end',{method:'POST',headers:{Authorization:'Bearer '+g.token},signal:AbortSignal.timeout(5000)})}catch{}
}
function stop(){if(localProcess)localProcess.kill()}
module.exports={LOCAL,DEFAULT,urlFor,account,avatar,verified,communityCall,site,signIn,signOut,startGame,endGame,stop};

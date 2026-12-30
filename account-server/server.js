const http=require('http');
const crypto=require('crypto');
const fs=require('fs');
const path=require('path');
const {promisify}=require('util');
const scrypt=promisify(crypto.scrypt);
const {openStore}=require('./store');
const profiles=require('./profiles');
const yggdrasil=require('./yggdrasil');
const community=require('./community');
const token=()=>crypto.randomBytes(32).toString('hex');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const challenge=s=>crypto.createHash('sha256').update(s).digest('base64url');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const port=Number(process.env.PORT||3210);
const base=new URL(process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||'http://127.0.0.1:'+port);
if(base.pathname!=='/'||(!['localhost','127.0.0.1'].includes(base.hostname)&&base.protocol!=='https:'))throw Error('PUBLIC_URL must be an HTTPS origin or localhost');
const origin=base.origin, secure=base.protocol==='https:';
const portalUrl=new URL(process.env.PORTAL_URL||'https://larke-player-portal.onrender.com');
if(portalUrl.protocol!=='https:'&&!(portalUrl.protocol==='http:'&&['localhost','127.0.0.1'].includes(portalUrl.hostname)))throw Error('PORTAL_URL must use HTTPS');
const portalOrigin=portalUrl.origin;
const gh=!!(process.env.GITHUB_CLIENT_ID&&process.env.GITHUB_CLIENT_SECRET);
const limits=new Map();
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim().split('=')).filter(x=>x.length===2))}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function cookie(res,key,value,age){const line=key+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');res.setHeader('Set-Cookie',[...(res.getHeader('Set-Cookie')||[]),line])}
function redirect(res,url){res.writeHead(303,{Location:url});res.end()}
function nextPath(s){return typeof s==='string'&&s.startsWith('/authorize?')&&s.length<1500?s:'/me'}
function desktopParams(p){
 const uri=p.get('redirect_uri')||'',state=p.get('state')||'',cc=p.get('code_challenge')||'';
 const match=/^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/callback$/.exec(uri);
 const loopback=match&&Number(match[1])<=65535;
 if(!(loopback||uri===portalOrigin+'/callback')||!/^[a-f0-9]{64}$/.test(state)||!/^[A-Za-z0-9_-]{43}$/.test(cc))return null;
 return {uri,state,cc};
}
async function body(req){
 let size=0,parts=[];for await(const b of req){size+=b.length;if(size>8192)throw Error('Request too large');parts.push(b)}
 const s=Buffer.concat(parts).toString('utf8');
 return (req.headers['content-type']||'').includes('application/json')?JSON.parse(s||'{}'):Object.fromEntries(new URLSearchParams(s));
}
function throttle(req){
 const ip=process.env.RENDER?(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim():req.socket.remoteAddress;
 const now=Date.now(),v=limits.get(ip)||{n:0,until:now+15*60*1000};if(v.until<now){v.n=0;v.until=now+15*60*1000}v.n++;limits.set(ip,v);
 if(limits.size>10000)for(const [k,x] of limits)if(x.until<now)limits.delete(k);
 return v.n<=30;
}
async function passwordHash(p){const salt=crypto.randomBytes(16).toString('hex');const key=await scrypt(p,salt,64);return salt+':'+key.toString('hex')}
async function passwordOK(p,stored){if(!stored||typeof p!=='string'||p.length>256)return false;const [salt,key]=stored.split(':');return equal((await scrypt(p,salt,64)).toString('hex'),key)}
function page(title,content,csrf,user){
 const mark='<svg class="brand-symbol" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 37 11 37 29 20 38 3 29 3 11Z" fill="#8064e8"/><path d="m3 11 17 9 17-9-17-9Z" fill="#c6b5ff"/><path d="M20 20v18l17-9V11Z" fill="#593bb4"/><path d="m11 13 9 5 9-5-9-5Z" fill="#eee7ff"/></svg>';
 return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+' · Larke</title><link rel="icon" type="image/svg+xml" href="/favicon.svg?v=1"><link rel="stylesheet" href="/style.css">'+(user?'<script defer src="/social.js"></script>':'')+'</head><body><header class="site-header"><div class="header-inner"><a class="brand" href="/">'+mark+'<span>Larke</span></a><nav><a href="/" '+(title==='Главная'?'aria-current="page"':'')+'>Главная</a>'+(user?'<a href="/friends" '+(title==='Друзья'?'aria-current="page"':'')+'>Друзья</a>':'')+'<a href="/developers">Разработчики</a><a href="'+escape(portalOrigin)+'">Портал</a><a class="nav-account" href="'+(user?'/me':'/login')+'">'+(user?escape(user.username):'Войти')+'</a></nav></div></header><main>'+content+'</main><footer><span>LarkeAccount · <a href="https://t.me/LarkaLauncher" target="_blank" rel="noopener noreferrer">Telegram</a></span><span>Независимый проект. Не связан с Mojang Studios или Microsoft.</span></footer></body></html>';
}
function form(kind,csrf,next,error=''){
 const reg=kind==='register',title=reg?'Создать аккаунт':'Вход в аккаунт';
 return '<section class="auth"><div class="eyebrow">LARKE ACCOUNT</div><h1>'+title+'</h1><p>Единый профиль для LarkeLauncher.</p>'+(error?'<div class="error">'+escape(error)+'</div>':'')+
 '<form method="post" action="/'+kind+'"><input type="hidden" name="csrf" value="'+csrf+'"><input type="hidden" name="next" value="'+escape(next)+'"><label>Никнейм<input name="username" required minlength="3" maxlength="24" autocomplete="username"></label><label>Пароль<input name="password" type="password" required minlength="10" maxlength="256" autocomplete="'+(reg?'new-password':'current-password')+'"></label><button>'+title+'</button></form>'+
 (gh?'<a class="secondary" href="/github?next='+encodeURIComponent(next)+'">Продолжить с GitHub</a>':'')+
 '<p>'+(reg?'Уже есть аккаунт?':'Нет аккаунта?')+' <a href="/'+(reg?'login':'register')+'?next='+encodeURIComponent(next)+'">'+(reg?'Войти':'Регистрация')+'</a></p></section>';
}
async function start(){
 const db=await openStore();
 const keys=await profiles.init(db);
 await community.init(db);
 async function session(req,kind){
   const raw=kind==='desktop'?(req.headers.authorization||'').replace(/^Bearer /,''):cookies(req).larke_session;
   if(!raw||!/^[a-f0-9]{64}$/.test(raw))return null;
   const rows=await db.query('SELECT users.id,users.username FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token=? AND sessions.kind=? AND sessions.expires>?',[hash(raw),kind,Date.now()]);
   return rows[0]||null;
 }
 async function makeSession(user,kind){
   const raw=token();await db.query('INSERT INTO sessions (token,user_id,kind,expires) VALUES (?,?,?,?)',[hash(raw),user.id,kind,Date.now()+30*86400000]);return raw;
 }
 async function browserLogin(res,user,next){cookie(res,'larke_session',await makeSession(user,'web'),30*86400);redirect(res,nextPath(next))}
 async function githubStart(res,next,linkUser=null){
   const state=token(),verifier=crypto.randomBytes(32).toString('base64url');
   await db.putTicket(hash(state),{kind:'github',verifier,linkUser,next:nextPath(next)},Date.now()+600000);
   cookie(res,'larke_oauth',state,600);
   const url=new URL('https://github.com/login/oauth/authorize');url.search=new URLSearchParams({client_id:process.env.GITHUB_CLIENT_ID,redirect_uri:origin+'/github/callback',scope:'read:user',state,code_challenge:challenge(verifier),code_challenge_method:'S256'});return redirect(res,url.href);
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; img-src 'self' data:; form-action 'self' "+portalOrigin+" http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'");
  const send=(status,html)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8'});res.end(html)};
  const fail=(status,msg)=>send(status,page('Ошибка','<section class="auth"><h1>'+escape(msg)+'</h1><a href="/">На главную</a></section>'));
  try{
   const u=new URL(req.url,origin),p=u.pathname,c=cookies(req);
   if(p==='/health')return send(200,'LarkeAccount OK');
   if(req.method==='GET'&&['/style.css','/social.js','/world.svg','/favicon.svg','/developer-avatar.png'].includes(p)){
    const types={'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
    res.writeHead(200,{'Content-Type':types[path.extname(p)]});return res.end(fs.readFileSync(path.join(__dirname,'public',p.slice(1))));
   }
   let csrf=c.larke_csrf;if(!/^[a-f0-9]{64}$/.test(csrf||'')){csrf=token();cookie(res,'larke_csrf',csrf,86400)}
   const user=await session(req,'web');
   if(await yggdrasil.handle(req,res,u,{db,keys,origin,user,csrf,c,session,body,throttle,passwordOK}))return;
   const json=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});return res.end(JSON.stringify(obj))};
   if(p==='/api/social'&&req.method==='GET'){
    const a=await session(req,'desktop')||user;if(!a)return json(401,{});
    if(user&&a===user)await community.touch(db,a.id,'web');
    return json(200,await community.social(db,a));
   }
   if(p==='/api/portal/search'&&req.method==='GET'){
    const a=await session(req,'desktop');if(!a)return json(401,{});
    return json(200,{names:await community.search(db,a,u.searchParams.get('q'))});
   }
   if((p==='/api/presence'||p==='/api/portal/presence'||p==='/api/friends')&&req.method==='POST'){
    const a=await session(req,'desktop');if(!a)return json(401,{error:'Войдите в аккаунт'});
    if(p==='/api/presence'||p==='/api/portal/presence'){await community.touch(db,a.id,p==='/api/presence'?'launcher':'portal');return json(200,{ok:true})}
    try{const b=await body(req);await community.action(db,a,b.kind,b.name);return json(200,{ok:true})}
    catch(e){return json(400,{error:e.message})}
   }
   if(p==='/download'&&req.method==='GET'){
    const url=process.env.LAUNCHER_DOWNLOAD_URL||'https://larke-player-portal.onrender.com/download';
    return redirect(res,url);
   }
   if(req.method==='POST'&&p==='/api/desktop/token'){
     const b=await body(req);if(!/^[a-f0-9]{64}$/.test(b.code||'')||!/^[A-Za-z0-9_-]{43,128}$/.test(b.verifier||''))return fail(400,'Некорректный код');
     const ticket=await db.takeTicket(hash(b.code));
     if(!ticket||ticket.kind!=='desktop'||!equal(ticket.cc,challenge(b.verifier)))return fail(401,'Код недействителен');
     const rows=await db.query('SELECT id,username FROM users WHERE id=?',[ticket.user]);if(!rows[0])return fail(401,'Аккаунт не найден');
     const access=await makeSession(rows[0],'desktop');res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({token:access,user:rows[0]}));
   }
   if(p==='/api/me'&&req.method==='GET'){const a=await session(req,'desktop');res.writeHead(a?200:401,{'Content-Type':'application/json'});return res.end(JSON.stringify(a?{...a,...await profiles.info(db,a.id)}:{}))}
   if(p==='/api/logout'&&req.method==='POST'){
     const raw=(req.headers.authorization||'').replace(/^Bearer /,'');if(/^[a-f0-9]{64}$/.test(raw)){
       const a=await session(req,'desktop');if(a)await db.query('DELETE FROM presence WHERE user_id=? AND source=?',[a.id,'launcher']);
       await db.query('DELETE FROM sessions WHERE token=? AND kind=?',[hash(raw),'desktop']);
     }res.writeHead(204);return res.end();
   }
   if(req.method==='POST'){
     if(req.headers.origin&&req.headers.origin!==origin)return fail(403,'Неверный источник запроса');
     const b=await body(req);
     if(!equal(b.csrf,c.larke_csrf))return fail(403,'Обновите страницу и повторите');
     if(p==='/friends/action'){
       if(!user)return redirect(res,'/login');
       try{await community.action(db,user,b.kind,b.name)}catch(e){return fail(400,e.message)}
       return redirect(res,'/friends');
     }
     if(p==='/login'||p==='/register'){
       if(!throttle(req))return fail(429,'Слишком много попыток');
       const name=String(b.username||'').toLowerCase(),pass=b.password,next=nextPath(b.next);
       if(!/^[a-z0-9_]{3,24}$/.test(name)||typeof pass!=='string'||pass.length<10||pass.length>256)return send(400,page('Вход',form(p.slice(1),csrf,next,'Никнейм 3–24 символа a–z, 0–9, _. Пароль от 10 символов.'),csrf,user));
       if(p==='/register'){
         const id=token(),pw=await passwordHash(pass);
         const rows=await db.query('INSERT INTO users (id,username,password,created) VALUES (?,?,?,?) ON CONFLICT DO NOTHING RETURNING id,username',[id,name,pw,Date.now()]);
         if(!rows[0])return send(409,page('Регистрация',form('register',csrf,next,'Никнейм уже занят'),csrf,user));
         return browserLogin(res,rows[0],next);
       }
       const rows=await db.query('SELECT id,username,password FROM users WHERE username=?',[name]);
       if(!rows[0]||!await passwordOK(pass,rows[0].password))return send(401,page('Вход',form('login',csrf,next,'Неверный никнейм или пароль'),csrf,user));
       return browserLogin(res,rows[0],next);
     }
     if(p==='/logout'){if(c.larke_session)await db.query('DELETE FROM sessions WHERE token=? AND kind=?',[hash(c.larke_session),'web']);cookie(res,'larke_session','',0);return redirect(res,'/')}
     if(p==='/github/link'&&gh){if(!user)return fail(401,'Войдите в аккаунт');return githubStart(res,'/me',user.id)}
     if(p==='/authorize'){
       const params=new URLSearchParams(b.params||''),d=desktopParams(params);if(!user||!d)return fail(400,'Неверный запрос входа');
       const code=token();await db.putTicket(hash(code),{kind:'desktop',user:user.id,cc:d.cc},Date.now()+120000);
       const callback=new URL(d.uri);callback.searchParams.set('code',code);callback.searchParams.set('state',d.state);return redirect(res,callback.href);
     }
     return fail(404,'Страница не найдена');
   }
   if(req.method!=='GET')return fail(405,'Метод не поддерживается');
   if(p==='/'){
     return send(200,page('LarkeAccount','<section class="auth"><div class="eyebrow">LARKE ACCOUNT</div><h1>Игровой аккаунт</h1><p>Управление профилем, скином и входом.</p><div class="buttons"><a class="button primary" href="'+(user?'/me':'/login')+'">'+(user?'Мой профиль':'Войти')+'</a><a class="button secondary" href="'+escape(portalOrigin)+'">Портал игроков</a></div></section>',csrf,user));
   }
   if(p==='/friends'){
     if(!user)return redirect(res,'/login');
     return send(200,page('Друзья',await community.friendsPage(db,user,csrf,u.searchParams.get('q')||''),csrf,user));
   }
   if(p==='/login'||p==='/register')return send(200,page('Аккаунт',form(p.slice(1),csrf,nextPath(u.searchParams.get('next'))),csrf,user));
   if(p==='/me'){
     if(!user)return redirect(res,'/login');
     const gameProfile=await profiles.ensureProfile(db,user),profile=await profiles.info(db,user.id);
     await community.touch(db,user.id,'web');
     const own=await community.social(db,user);
     const linked=!!(await db.query('SELECT github_id FROM users WHERE id=?',[user.id]))[0]?.github_id;
     const github=linked?'<p>GitHub подключён.</p>':gh?'<form method="post" action="/github/link"><input type="hidden" name="csrf" value="'+csrf+'"><button>Подключить GitHub</button></form>':'';
     return send(200,page('Профиль','<section class="auth"><div class="eyebrow">ПРОФИЛЬ</div><h1>'+escape(user.username)+'</h1>'+community.player(own.self,true)+profiles.renderProfile(profile,csrf,escape,gameProfile.name)+github+'<form method="post" action="/logout"><input type="hidden" name="csrf" value="'+csrf+'"><button>Выйти</button></form></section>',csrf,user));
   }
   if(p==='/authorize'){
     if(!desktopParams(u.searchParams))return fail(400,'Неверный запрос входа');
     if(!user)return redirect(res,'/login?next='+encodeURIComponent(u.pathname+u.search));
     const destination=u.searchParams.get('redirect_uri')===portalOrigin+'/callback'?'портал Larke':'LarkeLauncher';
     return send(200,page('Подключение','<section class="auth"><div class="eyebrow">ПОДКЛЮЧЕНИЕ</div><h1>Вход в '+destination+'</h1><p>Подключить профиль '+escape(user.username)+' к '+destination+'?</p><form method="post" action="/authorize"><input type="hidden" name="csrf" value="'+csrf+'"><input type="hidden" name="params" value="'+escape(u.searchParams.toString())+'"><button>Разрешить вход</button></form></section>',csrf,user));
   }
   if(p==='/developers'){
     const name=escape(process.env.DEVELOPER_NAME||'ЯПИКС'),github=/^[a-zA-Z0-9-]+$/.test(process.env.DEVELOPER_GITHUB||'')?process.env.DEVELOPER_GITHUB:'geminiappa';
     const links='<div class="developer-links"><a href="'+escape(portalOrigin)+'">Портал</a><a href="https://github.com/'+github+'" target="_blank" rel="noopener noreferrer">GitHub</a><a href="https://t.me/LarkaLauncher" target="_blank" rel="noopener noreferrer">Telegram</a></div>';
     return send(200,page('Разработчики','<section class="about-site"><div class="about-site-head"><img src="/favicon.svg" alt=""><h1>LarkeLauncher</h1></div><h2>По вопросам сотрудничества</h2><div class="developer-tile"><img src="/developer-avatar.png" alt=""><div><strong>'+name+'</strong><p>Cooperation / Design / Managing</p></div></div>'+links+'<h2>Разработчики</h2><div class="developer-tile"><img src="/developer-avatar.png" alt=""><div><strong>'+name+'</strong><p>Client / GUI / Design / Backend</p></div></div><div class="about-site-legal"><p>© LarkaProd, 2026. Все права защищены.</p><p>Программа защищена законодательством об авторском праве. Условия использования и распространения определяются правообладателем.</p><p>Не является официальным продуктом Minecraft. Не одобрено и не связано с Mojang Studios или Microsoft.</p></div></section>',csrf,user));
   }
   if(p==='/github'&&gh){
     return githubStart(res,u.searchParams.get('next'));
   }
   if(p==='/github/callback'&&gh){
     const state=u.searchParams.get('state'),code=u.searchParams.get('code');
     if(!state||!code||!equal(state,c.larke_oauth))return fail(400,'Неверный OAuth state');
     cookie(res,'larke_oauth','',0);
     const ticket=await db.takeTicket(hash(state));if(!ticket||ticket.kind!=='github')return fail(400,'Запрос истёк');
     const tr=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({client_id:process.env.GITHUB_CLIENT_ID,client_secret:process.env.GITHUB_CLIENT_SECRET,code,redirect_uri:origin+'/github/callback',code_verifier:ticket.verifier}),signal:AbortSignal.timeout(15000)});
     const access=(await tr.json()).access_token;if(!access)return fail(401,'GitHub отклонил вход');
     const pr=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+access,'User-Agent':'LarkeAccount',Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
     if(!pr.ok)return fail(401,'GitHub отклонил вход');
     const profile=await pr.json(),gid=String(profile.id);
     if(ticket.linkUser){
       if(!user||user.id!==ticket.linkUser)return fail(403,'Войдите в исходный аккаунт');
       const existing=await db.query('SELECT id FROM users WHERE github_id=?',[gid]);
       if(existing[0]&&existing[0].id!==user.id)return fail(409,'GitHub уже подключён к другому аккаунту');
       const updated=await db.query('UPDATE users SET github_id=? WHERE id=? AND (github_id IS NULL OR github_id=?) RETURNING id',[gid,user.id,gid]);
       if(!updated[0])return fail(409,'К аккаунту уже подключён другой GitHub');
       return redirect(res,'/me');
     }
     let rows=await db.query('SELECT id,username FROM users WHERE github_id=?',[gid]);
     if(!rows[0]){
       const name=('gh_'+String(profile.login).toLowerCase().replace(/[^a-z0-9_]/g,'_')).slice(0,16)+'_'+token().slice(0,6);
       await db.query('INSERT INTO users (id,username,github_id,created) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',[token(),name,gid,Date.now()]);
       rows=await db.query('SELECT id,username FROM users WHERE github_id=?',[gid]);
     }
     if(!rows[0])return fail(500,'Не удалось создать профиль');
     return browserLogin(res,rows[0],ticket.next);
   }
   return fail(404,'Страница не найдена');
  }catch(e){console.error('Request failed:',e.message);if(!res.headersSent)fail(500,'Ошибка сервера');else res.end()}
 });
 const cleanup=setInterval(()=>{db.query('DELETE FROM tickets WHERE expires<?',[Date.now()]).catch(()=>{});db.query('DELETE FROM sessions WHERE expires<?',[Date.now()]).catch(()=>{})},600000);cleanup.unref();
 server.listen(port,process.env.HOST||(process.env.RENDER?'0.0.0.0':'127.0.0.1'),()=>console.log('LarkeAccount listening on '+port));
 const close=()=>{clearInterval(cleanup);server.close(()=>db.close().finally(()=>process.exit(0)))};
 process.on('SIGTERM',close);process.on('SIGINT',close);return server;
}
if(require.main===module)start().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={start,desktopParams,challenge};

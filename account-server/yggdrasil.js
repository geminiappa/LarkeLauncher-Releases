const P=require('./profiles');
const crypto=require('node:crypto');
const hash=P.digest;
const gameToken=/^[a-f0-9]{64}$/;
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));return true}
function empty(res,status=204){res.writeHead(status);res.end();return true}
function error(res,status,message){return json(res,status,{error:'ForbiddenOperationException',errorMessage:message})}
async function createGame(db,user,clientToken){
 const profile=await P.ensureProfile(db,user),token=P.random(),now=Date.now();
 await db.query('INSERT INTO game_sessions (token,user_id,client_token,started,last_seen,ended) VALUES (?,?,?,?,?,0)',[hash(token),user.id,clientToken||crypto.randomUUID().replace(/-/g,''),now,now]);
 return {accessToken:token,clientToken:clientToken||null,profile};
}
async function gameRow(db,token){
 if(!gameToken.test(token||''))return null;
 return (await db.query('SELECT g.user_id,g.client_token,g.started,g.last_seen,p.uuid,p.name FROM game_sessions g JOIN game_profiles p ON p.user_id=g.user_id WHERE g.token=? AND g.ended=0 AND g.last_seen>?',[hash(token),Date.now()-180000]))[0]||null;
}
async function handle(req,res,u,ctx){
 const {db,keys,origin,user,csrf,c,session,body,throttle,passwordOK}=ctx,p=u.pathname;
 if(p==='/profile/name'){
  if(req.method!=='POST'||!user||req.headers.origin&&req.headers.origin!==origin)return error(res,403,'Войдите в профиль');
  const b=await body(req);if(!c.larke_csrf||b.csrf!==c.larke_csrf)return error(res,403,'Обновите страницу');
  if(typeof b.name!=='string'||!/^[a-zA-Z0-9_]{3,16}$/.test(b.name))return error(res,400,'Ник должен содержать 3–16 латинских букв, цифр или _');
  await P.ensureProfile(db,user);
  const active=(await db.query('SELECT token FROM game_sessions WHERE user_id=? AND ended=0 AND last_seen>?',[user.id,Date.now()-180000]))[0];
  if(active)return error(res,409,'Сначала завершите игру');
  try{await db.query('UPDATE game_profiles SET name=?,name_key=? WHERE user_id=?',[b.name,b.name.toLowerCase(),user.id])}catch{return error(res,409,'Ник уже занят')}
  res.writeHead(303,{Location:'/me'});res.end();return true;
 }
 if(p==='/profile/skin'||p==='/profile/skin/delete'){
  if(req.method!=='POST')return empty(res,405);
  if(!user||req.headers.origin&&req.headers.origin!==origin)return error(res,403,'Войдите в профиль');
  if(p.endsWith('/delete')){
   const b=await body(req);if(!c.larke_csrf||b.csrf!==c.larke_csrf)return error(res,403,'Обновите страницу');
   await db.query('DELETE FROM profile_skins WHERE user_id=?',[user.id]);
  }else{
   let f;try{f=await P.multipart(req)}catch{return error(res,400,'Некорректный файл')}
   if(!c.larke_csrf||f.get('csrf')!==c.larke_csrf)return error(res,403,'Обновите страницу');
   const file=f.get('skin'),model=f.get('model');
   if(!file||typeof file==='string'||file.size>65536||!['classic','slim'].includes(model))return error(res,400,'Нужен PNG 64×64');
   let png;try{png=P.cleanPng(Buffer.from(await file.arrayBuffer()))}catch(e){return error(res,400,e.message||'Некорректный PNG')}
   const h=hash(png);
   await db.query('INSERT INTO textures (hash,png) VALUES (?,?) ON CONFLICT DO NOTHING',[h,png.toString('base64')]);
   await db.query('INSERT INTO profile_skins (user_id,hash,model) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET hash=excluded.hash,model=excluded.model',[user.id,h,model]);
  }
  res.writeHead(303,{Location:'/me'});res.end();return true;
 }
 if(p.startsWith('/textures/')){
  const h=p.slice('/textures/'.length);if(req.method!=='GET'||!gameToken.test(h))return empty(res,404);
  const bytes=h===P.fallbackHash?P.fallback:Buffer.from((await db.query('SELECT png FROM textures WHERE hash=?',[h]))[0]?.png||'','base64');
  if(!bytes.length)return empty(res,404);
  res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public, max-age=86400, immutable'});res.end(bytes);return true;
 }
 if(p==='/api/game/start'&&req.method==='POST'){
  const a=await session(req,'desktop');if(!a)return error(res,401,'Войдите в LarkeAccount');
  let name='Minecraft';
  if((req.headers['content-type']||'').includes('application/json')){
   const b=await body(req);if(typeof b.instance==='string'&&b.instance.trim())name=b.instance.trim().slice(0,80).replace(/[\x00-\x1f]/g,'');
  }
  const g=await createGame(db,a);
  await db.query('INSERT INTO game_activity (token,instance_name) VALUES (?,?)',[hash(g.accessToken),name]);
  return json(res,200,{accessToken:g.accessToken,profile:g.profile});
 }
 if((p==='/api/game/heartbeat'||p==='/api/game/end')&&req.method==='POST'){
  const raw=(req.headers.authorization||'').replace(/^Bearer /,''),g=await gameRow(db,raw);
  if(!g)return empty(res,401);
  const now=Date.now();await db.query('UPDATE game_sessions SET last_seen=?,ended=? WHERE token=? AND ended=0',[Math.min(now,Number(g.last_seen)+120000),p.endsWith('/end')?1:0,hash(raw)]);
  return empty(res);
 }
 if(p==='/yggdrasil'||p==='/yggdrasil/'){
  if(req.method!=='GET')return empty(res,405);
  return json(res,200,{meta:{serverName:'LarkeAccount',implementationName:'LarkeAccount',implementationVersion:'1', 'feature.non_email_login':true,links:{homepage:origin,register:origin+'/register'}},
   serverRoutes:{'authserver.mojang.com':origin+'/yggdrasil/authserver','sessionserver.mojang.com':origin+'/yggdrasil/sessionserver','api.mojang.com':origin+'/yggdrasil/api','api.minecraftservices.com':origin+'/yggdrasil/minecraftservices'},
   skinDomains:[new URL(origin).hostname],signaturePublickey:keys.publicKey});
 }
 if(!p.startsWith('/yggdrasil/'))return false;
 const prefix='/yggdrasil/sessionserver/session/minecraft/';
 if(req.method==='GET'&&p.startsWith(prefix+'profile/')){
  const id=p.slice((prefix+'profile/').length);if(!/^[a-f0-9]{32}$/.test(id))return empty(res,204);
  const profile=await P.signedProfile(db,keys,origin,id);return profile?json(res,200,profile):empty(res);
 }
 if(req.method==='GET'&&p===prefix+'hasJoined'){
  const name=u.searchParams.get('username')||'',sid=u.searchParams.get('serverId')||'';
  if(!/^[a-zA-Z0-9_]{3,16}$/.test(name)||sid.length>128)return empty(res);
  const row=(await db.query('SELECT p.uuid FROM game_joins j JOIN game_profiles p ON p.user_id=j.user_id WHERE j.server_id=? AND j.name_key=? AND j.expires>?',[sid,name.toLowerCase(),Date.now()]))[0];
  const profile=row&&await P.signedProfile(db,keys,origin,row.uuid);return profile?json(res,200,profile):empty(res);
 }
 if(req.method==='POST'&&p===prefix+'join'){
  const b=await body(req),g=await gameRow(db,b.accessToken);
  if(!g||b.selectedProfile!==g.uuid||typeof b.serverId!=='string'||!b.serverId||b.serverId.length>128)return error(res,403,'Invalid token.');
  await db.query('INSERT INTO game_joins (server_id,name_key,user_id,expires) VALUES (?,?,?,?) ON CONFLICT(server_id,name_key) DO UPDATE SET user_id=excluded.user_id,expires=excluded.expires',[b.serverId,g.name.toLowerCase(),g.user_id,Date.now()+30000]);
  return empty(res);
 }
 if(req.method==='POST'&&p==='/yggdrasil/api/profiles/minecraft'){
  const names=await body(req);if(!Array.isArray(names)||names.length>100)return error(res,400,'Invalid names');
  const out=[];for(const name of names){if(typeof name!=='string'||!/^[a-zA-Z0-9_]{3,16}$/.test(name))continue;const r=(await db.query('SELECT uuid,name FROM game_profiles WHERE name_key=?',[name.toLowerCase()]))[0];if(r)out.push({id:r.uuid,name:r.name})}return json(res,200,out);
 }
 if(req.method==='POST'&&p.startsWith('/yggdrasil/authserver/')){
  const b=await body(req),op=p.split('/').pop(),g=await gameRow(db,b.accessToken);
  if(op==='invalidate'){if(g)await db.query('UPDATE game_sessions SET ended=1 WHERE token=?',[hash(b.accessToken)]);return empty(res)}
  if(op==='validate')return g&&(!b.clientToken||b.clientToken===g.client_token)?empty(res):error(res,403,'Invalid token.');
  if(op==='authenticate'){
   if(!throttle(req)||typeof b.username!=='string'||typeof b.password!=='string')return error(res,403,'Invalid credentials.');
   const r=(await db.query('SELECT id,username,password FROM users WHERE username=?',[b.username.toLowerCase()]))[0];
   if(!r||!await passwordOK(b.password,r.password))return error(res,403,'Invalid credentials.');
   const ct=typeof b.clientToken==='string'&&b.clientToken.length<=128?b.clientToken:crypto.randomUUID().replace(/-/g,'');
   const a=await createGame(db,r,ct),profile={id:a.profile.uuid,name:a.profile.name};
   return json(res,200,{accessToken:a.accessToken,clientToken:ct,availableProfiles:[profile],selectedProfile:profile,...(b.requestUser?{user:{id:r.id.slice(0,32),properties:[]}}:{})});
  }
  if(op==='refresh'){
   if(!g||b.clientToken&&b.clientToken!==g.client_token)return error(res,403,'Invalid token.');
   const a=await createGame(db,{id:g.user_id,username:g.name},g.client_token);
   await db.query('UPDATE game_sessions SET ended=1 WHERE token=?',[hash(b.accessToken)]);
   return json(res,200,{accessToken:a.accessToken,clientToken:g.client_token,selectedProfile:{id:g.uuid,name:g.name}});
  }
  if(op==='signout'){
   if(!throttle(req)||typeof b.username!=='string'||typeof b.password!=='string')return error(res,403,'Invalid credentials.');
   const r=(await db.query('SELECT id,password FROM users WHERE username=?',[b.username.toLowerCase()]))[0];
   if(!r||!await passwordOK(b.password,r.password))return error(res,403,'Invalid credentials.');
   await db.query('UPDATE game_sessions SET ended=1 WHERE user_id=?',[r.id]);return empty(res);
  }
 }
 return empty(res,404);
}
module.exports={handle};

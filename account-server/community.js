const fs=require('node:fs');
const path=require('node:path');
const P=require('./profiles');
const TTL=180000;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
async function init(db){
 const sql=fs.readFileSync(path.join(__dirname,'migrations','002_community.sql'),'utf8');
 for(const s of sql.split(';').map(x=>x.trim()).filter(Boolean))await db.query(s);
}
async function touch(db,id,source){
 await db.query('INSERT INTO presence (user_id,source,last_seen) VALUES (?,?,?) ON CONFLICT(user_id,source) DO UPDATE SET last_seen=excluded.last_seen',[id,source,Date.now()]);
}
async function status(db,id){
 const g=(await db.query('SELECT a.instance_name FROM game_sessions g LEFT JOIN game_activity a ON a.token=g.token WHERE g.user_id=? AND g.ended=0 AND g.last_seen>? ORDER BY g.last_seen DESC LIMIT 1',[id,Date.now()-TTL]))[0];
 if(g)return {state:'playing',instance:g.instance_name||'Minecraft'};
 const p=(await db.query('SELECT source FROM presence WHERE user_id=? AND last_seen>? ORDER BY last_seen DESC LIMIT 1',[id,Date.now()-TTL]))[0];
 return {state:p?'online':'offline',source:p?.source||''};
}
async function person(db,row){
 const skin=(await db.query('SELECT hash FROM profile_skins WHERE user_id=?',[row.id]))[0];
 return {username:row.username,skinHash:skin?.hash||P.fallbackHash,...await status(db,row.id)};
}
function pair(a,b){return a<b?[a,b]:[b,a]}
async function social(db,user){
 const rows=await db.query('SELECT u.id,u.username FROM friendships f JOIN users u ON u.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=? ORDER BY u.username',[user.id,user.id,user.id]);
 const incoming=await db.query('SELECT u.id,u.username FROM friend_requests r JOIN users u ON u.id=r.sender WHERE r.recipient=? ORDER BY r.created DESC',[user.id]);
 const outgoing=await db.query('SELECT u.id,u.username FROM friend_requests r JOIN users u ON u.id=r.recipient WHERE r.sender=? ORDER BY r.created DESC',[user.id]);
 return {self:await person(db,user),friends:await Promise.all(rows.map(r=>person(db,r))),incoming:incoming.map(r=>r.username),outgoing:outgoing.map(r=>r.username)};
}
async function action(db,user,kind,name){
 if(typeof name!=='string'||!/^[a-z0-9_]{3,24}$/i.test(name))throw Error('Некорректный никнейм');
 const target=(await db.query('SELECT id,username FROM users WHERE username=?',[name.toLowerCase()]))[0];
 if(!target||target.id===user.id)throw Error('Игрок не найден');
 const [a,b]=pair(user.id,target.id);
 const friend=(await db.query('SELECT a FROM friendships WHERE a=? AND b=?',[a,b]))[0];
 if(kind==='request'){
  if(friend)return;
  const count=(await db.query('SELECT COUNT(*) AS n FROM friend_requests WHERE sender=?',[user.id]))[0];
  if(Number(count.n)>=100)throw Error('Слишком много исходящих заявок');
  await db.query('INSERT INTO friend_requests (sender,recipient,created) VALUES (?,?,?) ON CONFLICT DO NOTHING',[user.id,target.id,Date.now()]);
 }else if(kind==='accept'){
  const request=(await db.query('SELECT sender FROM friend_requests WHERE sender=? AND recipient=?',[target.id,user.id]))[0];
  if(!request)throw Error('Заявка не найдена');
  await db.query('INSERT INTO friendships (a,b) VALUES (?,?) ON CONFLICT DO NOTHING',[a,b]);
  await db.query('DELETE FROM friend_requests WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',[a,b,b,a]);
 }else if(kind==='decline'){
  await db.query('DELETE FROM friend_requests WHERE sender=? AND recipient=?',[target.id,user.id]);
 }else if(kind==='cancel'){
  await db.query('DELETE FROM friend_requests WHERE sender=? AND recipient=?',[user.id,target.id]);
 }else if(kind==='remove'){
  await db.query('DELETE FROM friendships WHERE a=? AND b=?',[a,b]);
 }else throw Error('Неизвестное действие');
}
async function search(db,user,q){
 if(typeof q!=='string'||!/^[a-z0-9_]{3,24}$/i.test(q))return [];
 return (await db.query('SELECT username FROM users WHERE username LIKE ? AND id<>? ORDER BY username LIMIT 20',[q.toLowerCase()+'%',user.id])).map(r=>r.username);
}
function statusText(p){return p.state==='playing'?'Играет · '+p.instance:p.state==='online'?'В сети':'Не в сети'}
function avatar(p){
 return '<span class="player-avatar"><img class="face" alt="" src="/textures/'+p.skinHash+'"><img class="hat" alt="" src="/textures/'+p.skinHash+'"></span>';
}
function player(p,self=false){
 return '<div class="player">'+avatar(p)+'<div class="player-info"><strong>'+escape(p.username)+'</strong><span class="presence '+p.state+'" '+(self?'data-self-status':'data-user-status="'+escape(p.username)+'"')+'>'+escape(statusText(p))+'</span></div></div>';
}
function formAction(csrf,kind,name,label){
 return '<form method="post" action="/friends/action"><input type="hidden" name="csrf" value="'+csrf+'"><input type="hidden" name="kind" value="'+kind+'"><input type="hidden" name="name" value="'+escape(name)+'"><button class="small-button">'+escape(label)+'</button></form>';
}
function friendList(data){
 return data.friends.length?data.friends.map(p=>player(p)).join(''):'<p class="empty-note">Друзей пока нет. Найдите игрока в разделе «Друзья».</p>';
}
function home(user,data){
 const action=user?'<a class="button secondary" href="/me">Мой профиль</a>':'<a class="button secondary" href="/register">Создать аккаунт</a>';
 return '<section class="portal-hero"><div class="hero-copy"><div class="eyebrow">LARKE LAUNCHER</div><h1>Твой мир Minecraft</h1><p>Сборки, друзья и игровой профиль в одном месте.</p><div class="buttons"><a class="button primary" href="/download">Скачать для Windows</a>'+action+'</div></div><img class="hero-scene" src="/world.svg" alt=""></section>'+
 '<div class="portal-grid"><section class="surface"><div class="section-title"><h2>Друзья</h2><a href="/friends">Все друзья →</a></div>'+
 (data?'<div class="player-list">'+friendList(data)+'</div>':'<p class="empty-note">Войдите, чтобы видеть друзей и их игровые статусы.</p><a class="button secondary" href="/login">Войти</a>')+
 '</section><section class="surface"><div class="section-title"><h2>Мой статус</h2></div>'+
 (data?player(data.self,true)+'<a class="text-link" href="/me">Открыть профиль →</a>':'<p class="empty-note">Статус игры появится после входа в лаунчер.</p>')+
 '</section></div>';
}
async function friendsPage(db,user,csrf,q){
 const data=await social(db,user);
 let results='';
 if(/^[a-z0-9_]{3,24}$/i.test(q||'')){
  const rows=await db.query('SELECT id,username FROM users WHERE username LIKE ? AND id<>? ORDER BY username LIMIT 20',[q.toLowerCase()+'%',user.id]);
  results=rows.map(r=>'<div class="friend-row"><strong>'+escape(r.username)+'</strong>'+
   (data.friends.some(x=>x.username===r.username)?'<span class="muted">В друзьях</span>':data.outgoing.includes(r.username)?formAction(csrf,'cancel',r.username,'Отменить'):data.incoming.includes(r.username)?formAction(csrf,'accept',r.username,'Принять'):formAction(csrf,'request',r.username,'Добавить'))+'</div>').join('')||'<p class="empty-note">Игроки не найдены.</p>';
 }
 return '<div class="page-heading"><h1>Друзья</h1><p>Игроки и их текущие сборки.</p></div><div class="portal-grid"><section class="surface"><h2>Список друзей</h2><div class="player-list">'+
 (data.friends.length?data.friends.map(p=>'<div class="friend-row">'+player(p)+formAction(csrf,'remove',p.username,'Удалить')+'</div>').join(''):friendList(data))+
 '</div></section><section class="surface"><h2>Найти игрока</h2><form class="search-form" method="get" action="/friends"><input name="q" minlength="3" maxlength="24" placeholder="Никнейм" value="'+escape(q)+'" required><button>Найти</button></form>'+results+
 '<h2>Входящие заявки</h2>'+(data.incoming.map(n=>'<div class="friend-row"><strong>'+escape(n)+'</strong><div class="inline-actions">'+formAction(csrf,'accept',n,'Принять')+formAction(csrf,'decline',n,'Отклонить')+'</div></div>').join('')||'<p class="empty-note">Новых заявок нет.</p>')+
 '</section></div>';
}
module.exports={init,touch,status,social,action,search,statusText,player,home,friendsPage};

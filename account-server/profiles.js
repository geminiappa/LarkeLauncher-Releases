const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const zlib=require('node:zlib');
const {PNG}=require('pngjs');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const random=()=>crypto.randomBytes(32).toString('hex');
function defaultSkin(){
 const p=new PNG({width:64,height:64});
 const box=(x,y,w,h,c)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){const k=(j*64+i)*4;p.data.set([...c,255],k)}};
 const skin=[177,126,91],hair=[66,42,37],shirt=[91,64,170],pants=[51,64,110];
 box(8,0,16,8,hair);box(0,8,32,8,skin);box(0,8,8,8,hair);box(24,8,8,8,hair);box(8,8,8,2,hair);
 box(10,12,2,2,[54,55,89]);box(14,12,2,2,[54,55,89]);
 box(16,16,24,16,shirt);box(40,16,16,16,skin);box(40,16,16,6,shirt);
 box(0,16,16,16,pants);box(16,48,16,16,pants);box(32,48,16,16,skin);box(32,48,16,6,shirt);
 return PNG.sync.write(p);
}
const fallback=defaultSkin(),fallbackHash=digest(fallback);
function cleanPng(buf){
 if(buf.length<33||buf.length>65536||!buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
    buf.readUInt32BE(16)!==64||buf.readUInt32BE(20)!==64||buf[28]!==0||buf[24]!==8)throw Error('Нужен PNG 64×64, 8 бит без чересстрочной развёртки');
 let pos=8,parts=[],ended=false;
 while(pos+12<=buf.length){const n=buf.readUInt32BE(pos),type=buf.toString('ascii',pos+4,pos+8);if(n>buf.length-pos-12)throw Error('Повреждённый PNG');if(type==='IDAT')parts.push(buf.subarray(pos+8,pos+8+n));pos+=n+12;if(type==='IEND'){ended=true;break}}
 if(!ended||!parts.length)throw Error('Повреждённый PNG');
 zlib.inflateSync(Buffer.concat(parts),{maxOutputLength:65536});
 const p=PNG.sync.read(buf,{checkCRC:true});return PNG.sync.write(p);
}
async function init(db){
 const sql=fs.readFileSync(path.join(__dirname,'migrations','001_profiles.sql'),'utf8');
 for(const s of sql.split(';').map(x=>x.trim()).filter(Boolean))await db.query(s);
 let rows=await db.query('SELECT value FROM profile_config WHERE key=?',['signing_key']);
 if(!rows[0]){
  const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  await db.query('INSERT INTO profile_config (key,value) VALUES (?,?) ON CONFLICT DO NOTHING',['signing_key',privateKey]);
  rows=await db.query('SELECT value FROM profile_config WHERE key=?',['signing_key']);
 }
 const privateKey=crypto.createPrivateKey(rows[0].value);
 return {privateKey,publicKey:crypto.createPublicKey(privateKey).export({type:'spki',format:'pem'})};
}
async function ensureProfile(db,user){
 let rows=await db.query('SELECT uuid,name FROM game_profiles WHERE user_id=?',[user.id]);if(rows[0])return rows[0];
 const base=String(user.username).replace(/[^a-zA-Z0-9_]/g,'_').slice(0,16);
 for(let n=0;n<12;n++){
  const name=n===0&&base.length>=3?base:(base.slice(0,9)||'Larke')+'_'+random().slice(0,6);
  await db.query('INSERT INTO game_profiles (user_id,uuid,name,name_key) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',[user.id,crypto.randomUUID().replace(/-/g,''),name,name.toLowerCase()]);
  rows=await db.query('SELECT uuid,name FROM game_profiles WHERE user_id=?',[user.id]);if(rows[0])return rows[0];
 }
 throw Error('Не удалось создать игровой профиль');
}
async function info(db,id){
 const skin=(await db.query('SELECT hash,model FROM profile_skins WHERE user_id=?',[id]))[0];
 const total=(await db.query('SELECT COALESCE(SUM(last_seen-started),0) AS ms FROM game_sessions WHERE user_id=?',[id]))[0];
 return {skinHash:skin?.hash||fallbackHash,model:skin?.model||'classic',hours:Number(total.ms)/3600000,customSkin:!!skin};
}
async function signedProfile(db,keys,origin,uuid){
 const row=(await db.query('SELECT user_id,uuid,name FROM game_profiles WHERE uuid=?',[uuid]))[0];if(!row)return null;
 const skin=(await db.query('SELECT hash,model FROM profile_skins WHERE user_id=?',[row.user_id]))[0];
 const value=Buffer.from(JSON.stringify({timestamp:Date.now(),profileId:row.uuid,profileName:row.name,textures:{SKIN:{url:origin+'/textures/'+(skin?.hash||fallbackHash),...(skin?.model==='slim'?{metadata:{model:'slim'}}:{})}}})).toString('base64');
 const signature=crypto.sign('RSA-SHA1',Buffer.from(value),keys.privateKey).toString('base64');
 return {id:row.uuid,name:row.name,properties:[{name:'textures',value,signature}]};
}
async function multipart(req){
 let size=0,parts=[];for await(const b of req){size+=b.length;if(size>100000)throw Error('Слишком большой файл');parts.push(b)}
 return new Request('http://localhost/',{method:'POST',headers:{'content-type':req.headers['content-type']||''},body:Buffer.concat(parts)}).formData();
}
function renderProfile(p,csrf,escape,gameName){
 const h=Number(p.hours).toFixed(2);
 return '<div class="profile-stats"><strong>'+h+' ч</strong><span>Время в игре Larke</span></div>'+
 '<form method="post" action="/profile/name"><input type="hidden" name="csrf" value="'+csrf+'"><label>Игровой ник<input name="name" value="'+escape(gameName)+'" minlength="3" maxlength="16" required></label><button>Сохранить ник</button></form>'+
 '<div class="skin-preview"><img src="/textures/'+p.skinHash+'" alt="Предпросмотр скина"></div>'+
 '<p>Модель: '+escape(p.model==='slim'?'Slim':'Classic')+'</p>'+
 '<form method="post" action="/profile/skin" enctype="multipart/form-data"><input type="hidden" name="csrf" value="'+csrf+'"><label>Скин PNG 64×64<input type="file" name="skin" accept="image/png" required></label><label>Модель<select name="model"><option value="classic">Classic</option><option value="slim" '+(p.model==='slim'?'selected':'')+'>Slim</option></select></label><button>Сохранить скин</button></form>'+
 (p.customSkin?'<form method="post" action="/profile/skin/delete"><input type="hidden" name="csrf" value="'+csrf+'"><button>Сбросить скин</button></form>':'')+
 '<p>Скин загрузится в Minecraft при запуске через LarkeLauncher. Время считается во время игры через подключённый профиль.</p>';
}
module.exports={init,ensureProfile,info,signedProfile,multipart,cleanPng,renderProfile,digest,fallback,fallbackHash,random};

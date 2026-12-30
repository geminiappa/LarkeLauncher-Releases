const fs=require('fs');
const path=require('path');
async function openStore(){
 let db,pg;
 if(process.env.DATABASE_URL){
   const {Pool}=require('pg');pg=new Pool({connectionString:process.env.DATABASE_URL});
 }else{
   if(process.env.RENDER)throw Error('DATABASE_URL is required on Render');
   const dir=process.env.ACCOUNT_DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(dir,{recursive:true});
   const {DatabaseSync}=require('node:sqlite');db=new DatabaseSync(path.join(dir,'accounts.sqlite'));
   db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
 }
  // PostgreSQL placeholders are numbered independently for each query.
 async function query(sql,args=[]){
   if(pg){let n=0;return (await pg.query(sql.replace(/\?/g,()=>'$'+(++n)),args)).rows}
   return db.prepare(sql).all(...args);
 }
 const schema=[
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT, github_id TEXT UNIQUE, created BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, expires BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS tickets (token TEXT PRIMARY KEY, payload TEXT NOT NULL, expires BIGINT NOT NULL)'
 ];
 for(const s of schema)await query(s);
 return {
   query,
   async putTicket(token,payload,expires){await query('INSERT INTO tickets (token,payload,expires) VALUES (?,?,?)',[token,JSON.stringify(payload),expires])},
   async takeTicket(token){const r=await query('DELETE FROM tickets WHERE token=? AND expires>? RETURNING payload',[token,Date.now()]);return r[0]?JSON.parse(r[0].payload):null},
   async close(){if(pg)await pg.end();else db.close()}
 };
}
module.exports={openStore};
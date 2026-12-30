const net=require('node:net'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const validId=id=>typeof id==='string'&&/^\d{17,20}$/.test(id);
function frame(op,data){
 const body=Buffer.from(JSON.stringify(data)),head=Buffer.alloc(8);head.writeUInt32LE(op,0);head.writeUInt32LE(body.length,4);return Buffer.concat([head,body]);
}
function pipePaths(){
 if(process.platform==='win32')return Array.from({length:10},(_,i)=>'\\\\?\\pipe\\discord-ipc-'+i);
 const dir=process.env.XDG_RUNTIME_DIR||process.env.TMPDIR||process.env.TMP||process.env.TEMP||os.tmpdir();
 return Array.from({length:10},(_,i)=>path.join(dir,'discord-ipc-'+i));
}
class DiscordPresence{
 constructor({paths=pipePaths(),connect=net.createConnection,onStatus=()=>{}}={}){
  this.paths=paths;this.connectSocket=connect;this.onStatus=onStatus;this.id='';this.socket=null;this.ready=false;this.connecting=false;this.generation=0;this.activity=null;this.timer=null;
 }
 status(s){this.onStatus(s)}
 configure(id){
  id=validId(id)?id:'';
  if(id===this.id)return;
  this.stop();this.id=id;
  if(id){this.status('connecting');this.tryConnect();this.timer=setInterval(()=>this.tryConnect(),15000);this.timer.unref?.()}
  else this.status('disabled');
 }
 async tryConnect(){
  if(!this.id||this.socket||this.connecting)return;
  const gen=this.generation;this.connecting=true;
  try{
   for(const name of this.paths){
    if(gen!==this.generation)return;
    const socket=await new Promise(resolve=>{
     const s=this.connectSocket(name);let done=false;
     const finish=x=>{if(done)return;done=true;clearTimeout(t);s.removeListener('connect',ok);s.removeListener('error',bad);resolve(x)};
     const ok=()=>finish(s),bad=()=>{s.destroy();finish(null)};
     const t=setTimeout(bad,800);s.once('connect',ok);s.once('error',bad);
    });
    if(!socket)continue;
    if(gen!==this.generation){socket.destroy();return}
    this.socket=socket;let buf=Buffer.alloc(0);
    const timeout=setTimeout(()=>{if(!this.ready)socket.destroy()},8000);timeout.unref?.();
    socket.on('error',()=>socket.destroy());
    socket.on('close',()=>{clearTimeout(timeout);if(this.socket===socket){this.socket=null;this.ready=false;this.status('disconnected')}});
    socket.on('data',chunk=>{
     buf=Buffer.concat([buf,chunk]);
     while(buf.length>=8){
      const op=buf.readUInt32LE(0),len=buf.readUInt32LE(4);
      if(len>1024*1024){socket.destroy();return}if(buf.length<8+len)return;
      const raw=buf.subarray(8,8+len);buf=buf.subarray(8+len);
      let msg;try{msg=JSON.parse(raw.toString())}catch{socket.destroy();return}
      if(op===3){socket.write(frame(4,msg));continue}
      if(op===2){socket.destroy();return}
      if(op===1&&msg.evt==='READY'){clearTimeout(timeout);this.ready=true;this.status('connected');this.publish()}
      if(op===1&&msg.evt==='ERROR')this.status('error');
     }
    });
    socket.write(frame(0,{v:1,client_id:this.id}));return;
   }
   this.status('disconnected');
  }catch{this.status('disconnected')}finally{if(gen===this.generation)this.connecting=false}
 }
 setActivity(activity){this.activity=activity;if(this.ready)this.publish()}
 publish(){
  if(!this.ready||!this.socket)return;
  this.socket.write(frame(1,{cmd:'SET_ACTIVITY',args:{pid:process.pid,activity:this.activity},nonce:crypto.randomUUID()}));
 }
 stop(){
  this.generation++;if(this.timer)clearInterval(this.timer);this.timer=null;
  if(this.socket){if(this.ready){try{this.socket.write(frame(1,{cmd:'SET_ACTIVITY',args:{pid:process.pid,activity:null},nonce:crypto.randomUUID()}))}catch{}}
   const old=this.socket;old.end();setTimeout(()=>old.destroy(),250).unref?.();this.socket=null}
  this.ready=false;this.id='';this.connecting=false;
 }
}
function activityFor(instance,started){
 return {type:0,details:instance?('Minecraft · '+String(instance)).slice(0,128):'LarkeLauncher',
  state:instance?'Играет в сборку':'В лаунчере',timestamps:{start:Math.floor(started/1000)},
  assets:{large_image:'https://larke-player-portal.onrender.com/discord/large.png',large_text:'LarkeLauncher',
   small_image:'https://larke-player-portal.onrender.com/discord/avatar.png',small_text:'LarkeProd'},
  buttons:[{label:'Портал Larke',url:'https://larke-player-portal.onrender.com'}]};
}
module.exports={DiscordPresence,validId,frame,activityFor,pipePaths};

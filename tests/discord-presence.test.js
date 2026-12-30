const test=require('node:test'),assert=require('node:assert/strict'),net=require('node:net');
const {DiscordPresence,validId,frame,activityFor}=require('../discord-presence');
test('validates application IDs and creates activity',()=>{
 assert.equal(validId('1587926353854988553'),true);assert.equal(validId('bad'),false);
 const a=activityFor('Test pack',1700000000000);assert.match(a.details,/Test pack/);assert.equal(a.timestamps.start,1700000000);
});
test('handshakes and publishes activity over local RPC',async()=>{
 const pipe=process.platform==='win32'?'\\\\.\\pipe\\larke-test-'+process.pid:'/tmp/larke-test-'+process.pid;
 let messages=[],client;
 const server=net.createServer(s=>{
  let b=Buffer.alloc(0);s.on('error',()=>{});s.on('data',c=>{
   b=Buffer.concat([b,c]);while(b.length>=8&&b.length>=8+b.readUInt32LE(4)){
    const op=b.readUInt32LE(0),n=b.readUInt32LE(4),data=JSON.parse(b.subarray(8,8+n));b=b.subarray(8+n);
    messages.push({op,data});if(op===0)s.write(frame(1,{cmd:'DISPATCH',evt:'READY',data:{}}));
   }
  });
 });
 await new Promise((r,j)=>{server.once('error',j);server.listen(pipe,r)});
 try{
  client=new DiscordPresence({paths:[pipe]});client.setActivity(activityFor(null,Date.now()));client.configure('1587926353854988553');
  for(let i=0;i<100&&messages.length<2;i++)await new Promise(r=>setTimeout(r,20));
  assert.equal(messages[0].data.client_id,'1587926353854988553');assert.equal(messages[1].data.cmd,'SET_ACTIVITY');
  assert.match(messages[1].data.args.activity.assets.large_image,/discord\/large.png$/);
 }finally{client?.stop();await new Promise(r=>server.close(r))}
});

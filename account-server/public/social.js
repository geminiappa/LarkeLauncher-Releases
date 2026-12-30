const labels={playing:'Играет',online:'В сети',offline:'Не в сети'};
function statusText(p){return p.state==='playing'?labels.playing+' · '+p.instance:labels[p.state]||labels.offline}
async function refresh(){
 try{
  const r=await fetch('/api/social',{cache:'no-store'});if(!r.ok)return;
  const data=await r.json(),people=new Map(data.friends.map(p=>[p.username,p]));
  for(const el of document.querySelectorAll('[data-user-status],[data-self-status]')){
   const p=el.hasAttribute('data-self-status')?data.self:people.get(el.dataset.userStatus);
   if(!p)continue;
   el.textContent=statusText(p);el.className='presence '+p.state;
  }
 }catch{}
}
refresh();setInterval(refresh,20000);

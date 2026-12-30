let modPickerId=null, pickerSeq=0;
function refreshInstances(){return api('list').then(v=>state.instances=v)}
async function run(fn){try{return await fn()}catch(e){toast(e.message.replace(/^Error invoking remote method '[^']+': Error: /,''),true);return null}}
async function changePage(page){state.page=page;closeModal();render();document.querySelector('#main').scrollTop=0;}
let versionOptions=[],versionValue='';
function createModal(){
 versionOptions=['1.21.1','1.20.1','1.21.4','1.21.5','1.21.8','1.19.2','1.18.2','1.16.5','1.12.2'];versionValue=versionOptions[0];
 modal('Создание сборки','<form id="create-form"><div class="form-grid"><label class="field-label full">'+label('Название сборки')+'<input class="field" name="name" required maxlength="80" placeholder="My Minecraft World"></label>'+
 '<div class="field-label">'+label('Версия Minecraft')+'<div class="version-wrap"><input type="hidden" name="version" value="'+versionValue+'"><button type="button" class="field version-trigger" data-action="version-toggle" aria-expanded="false"><span id="version-value">'+versionValue+'</span><span>⌄</span></button><div id="version-list" class="version-list" hidden></div></div></div>'+
 '<label class="field-label">'+label('Загрузчик')+'<select name="loader" class="field">'+['fabric','vanilla','forge','neoforge','quilt'].map(v=>'<option value="'+v+'">'+v[0].toUpperCase()+v.slice(1)+'</option>').join('')+'</select></label>'+
 '<label class="field-label full">'+label('Версия загрузчика')+'<input class="field" name="loaderVersion" placeholder="'+label('Автоматически')+'"></label></div>'+
 '<div class="modal-foot">'+btn('close-modal','Отмена',null)+'<button type="submit" class="primary">'+icon('plus')+label('Создать')+'</button></div></form>');
 api('versions').then(v=>{if(!document.querySelector('#create-form')||!v.length)return;versionOptions=v.map(x=>x.id);versionValue=versionOptions[0];document.querySelector('[name=version]').value=versionValue;document.querySelector('#version-value').textContent=versionValue;const list=document.querySelector('#version-list');if(list&&!list.hidden)paintVersions(list.querySelector('input')?.value||'')}).catch(()=>{});
}
function paintVersions(query=''){
 const list=document.querySelector('#version-list');if(!list)return;
 const items=versionOptions.filter(v=>v.toLowerCase().includes(query.toLowerCase()));
 list.innerHTML='<input class="version-search" placeholder="'+label('Поиск версии...')+'" value="'+esc(query)+'"><div class="version-items" role="listbox">'+items.map(v=>'<button type="button" role="option" aria-selected="'+(v===versionValue)+'" class="version-option '+(v===versionValue?'selected':'')+'" data-action="version-select" data-value="'+esc(v)+'">'+esc(v)+'</button>').join('')+'</div>';
}
function toggleVersions(){
 const list=document.querySelector('#version-list'),trigger=document.querySelector('.version-trigger');if(!list)return;
 list.hidden=!list.hidden;trigger.setAttribute('aria-expanded',String(!list.hidden));
 if(!list.hidden){paintVersions();list.querySelector('.selected')?.scrollIntoView({block:'nearest'});list.querySelector('input').focus()}
}
function chooseVersion(v){versionValue=v;document.querySelector('[name=version]').value=v;document.querySelector('#version-value').textContent=v;toggleVersions()}
function closePopover(){document.querySelector('#card-popover')?.remove()}
function cardPopover(anchor,items){
 closePopover();const r=anchor.getBoundingClientRect(),el=document.createElement('div');el.id='card-popover';el.className='card-popover';
 el.innerHTML=items.map(([a,ic,n,extra])=>btn(a,n,ic,'popover-item',extra||'')).join('');
 document.body.append(el);const b=el.getBoundingClientRect();el.style.left=Math.max(8,Math.min(innerWidth-b.width-8,r.right-b.width))+'px';el.style.top=Math.max(8,Math.min(innerHeight-b.height-8,r.bottom+4))+'px';
}

function confirmModal(title,desc,action,data){
 modal(title,'<p class="subtle">'+label(desc)+'</p><div class="modal-foot">'+btn('close-modal','Отмена',null)+
 '<button class="danger" data-action="confirm" data-next="'+action+'" data-payload="'+esc(JSON.stringify(data))+'">'+label('Удалить')+'</button></div>');
}
function instanceMenu(id){
 const i=state.instances.find(x=>x.id===id);if(!i)return;
 modal(i.name,'<div class="stack">'+[['detail','puzzle','Дополнения'],['folder','folder','Открыть папку'],['clone','copy','Копировать'],['export','upload','Экспорт .mrpack'],['delete','trash','Удалить']].map(([a,ic,n])=>btn(a,n,ic,'secondary','data-id="'+id+'"')).join('')+'</div>');
}
function addModModal(id){
 const i=state.instances.find(x=>x.id===id); if(!i)return;
 if(i.loader==='vanilla'){toast(t('Загрузчик')+' Fabric / Forge / Quilt / NeoForge',true);return}
 modPickerId=id;
 modal('Добавить мод','<div class="small" style="margin-bottom:12px">Modrinth · '+esc(i.version)+' · '+esc(i.loader)+'</div><div class="toolbar">'+searchBox('picker-search','Поиск модов...')+'</div><div id="picker-results" class="stack"></div>',true);
 loadPicker('');
}
async function loadPicker(query){
 const el=document.querySelector('#picker-results'),i=state.instances.find(x=>x.id===modPickerId);if(!el||!i)return;
 const seq=++pickerSeq;el.innerHTML='<div class="loading"><span class="spin"></span>'+label('Загрузка...')+'</div>';
 try{
   const r=await api('search',{type:'mod',query,version:i.version,loader:i.loader});
   if(seq!==pickerSeq||!el.isConnected)return;
   el.innerHTML=r.hits.length?r.hits.map(h=>'<div class="mod-row"><div style="width:42px;height:42px;border-radius:7px;overflow:hidden;background:var(--raised)">'+(/^https:\/\//.test(h.icon_url||'')?'<img style="width:100%;height:100%" src="'+esc(h.icon_url)+'">':icon('puzzle'))+'</div><div class="grow"><strong>'+esc(h.title)+'</strong><div class="small">'+esc(h.description)+'</div></div>'+
 (i.mods.some(m=>m.projectId===h.project_id&&m.enabled)?'<span class="badge">'+label('Установлено')+'</span>':btn('install-mod','Установить','download','secondary','data-id="'+i.id+'" data-project="'+esc(h.project_id)+'"'))+'</div>').join(''):empty('search','Нет результатов','Попробуйте изменить запрос.');
 }catch(e){if(el.isConnected)el.innerHTML=empty('globe','Каталог недоступен','Проверьте подключение к интернету.');}
}
async function saveSettings(o){state.settings=await api('settings',o);if(o.accountUrl){state.larkeAccount=(await api('bootstrap')).larkeAccount;refreshAvatar()}render();toast(t('Изменения сохранены'))}
async function action(a,d,el){
 const id=d.id;
 switch(a){
 case 'navigate': if(d.page==='settings')state.settingsTab='Основное';if(d.page==='friends')refreshSocial();return changePage(d.page);
 case 'close-modal': return closeModal();
 case 'create': return createModal();
 case 'version-toggle': return toggleVersions();
 case 'version-select': return chooseVersion(d.value);
 case 'task-menu': return cardPopover(el,[['cancel-pack','close','Отменить скачивание','data-id="'+id+'"']]);
 case 'cancel-pack': closePopover();return api('cancelPack',{id});
 case 'account-site': return api('accountSite');
 case 'portal-site': return api('portalSite');
 case 'telegram-site': return api('telegramSite');
 case 'discord-pack': return api('discordPack');
 case 'larke-signin': state.larkeAccount=await api('larkeSignIn');render();refreshAvatar();refreshSocial();return toast(t('Успешно'));
 case 'larke-signout': state.larkeAccount=await api('larkeSignOut');state.social=null;refreshSocial();render();return;
 case 'developer-github': return api('developerGitHub');
 case 'retry': return loadCatalog();
 case 'category': state.category=d.value;document.querySelectorAll('.chip').forEach(x=>x.classList.toggle('active',x.dataset.value===d.value));return loadCatalog();
 case 'import': {const i=await api('importPack');if(i){await refreshInstances();await changePage('library');toast(t('Сборка установлена'))}return}
 case 'install-pack': {const pending=api('installPack',{project:id,title:d.title,icon:d.icon});await changePage('library');await pending;await refreshInstances();render();toast(t('Сборка установлена'));return}
 case 'back-library': return changePage('library');
 case 'detail': await api('scanMods',{id});await refreshInstances();state.detail=id;state.modQuery='';return changePage('detail');
 case 'instance-menu': return cardPopover(el,[['detail','puzzle','Дополнения','data-id="'+id+'"'],['folder','folder','Открыть папку','data-id="'+id+'"'],['clone','copy','Копировать','data-id="'+id+'"'],['export','upload','Экспорт .mrpack','data-id="'+id+'"'],['delete','trash','Удалить','data-id="'+id+'"']]);
 case 'folder': closeModal();return api('openFolder',{id});
 case 'folder-mods': return api('openMods',{id});
 case 'clone': {closeModal();await api('clone',{id});await refreshInstances();render();return toast(t('Успешно'))}
 case 'export': {closeModal();const ok=await api('exportPack',{id});if(ok)toast(t('Успешно'));return}
 case 'delete': return confirmModal('Удалить сборку?','Это удалит файлы сборки, включая миры.','remove',{id});
 case 'confirm': {const p=JSON.parse(d.payload);closeModal();await api(d.next,p);await refreshInstances();render();return toast(t('Успешно'))}
 case 'play': {closeModal();await api('play',{id});state.running=true;return}
 case 'add-mod': return addModModal(id);
 case 'install-mod': {await api('installMod',{id,project:d.project});await refreshInstances();closeModal();render();toast(t('Моды установлены'));return}
 case 'local-mod': {await api('addLocalMods',{id});await refreshInstances();render();return}
 case 'toggle-mod': {await api('toggleMod',{id,filename:d.file});await refreshInstances();render();return}
 case 'remove-mod': return confirmModal('Удалить?','Удалить','removeMod',{id,filename:d.file});
 case 'friend-add': return modal('Добавить друга','<form id="friend-form"><label class="field-label">Никнейм<input class="field" name="name" minlength="3" maxlength="24" required></label><div class="modal-foot"><button class="primary" type="submit">Отправить заявку</button></div></form>');
 case 'friend-accept': case 'friend-decline': case 'friend-cancel': case 'friend-remove': {
  await api('friendAction',{kind:a.slice(7),name:d.name});await refreshSocial();return render();
 }
 case 'account': state.settingsTab='Учётная запись';return changePage('settings');
 case 'settings-tab': state.settingsTab=d.value;return render();
 case 'accent': return saveSettings({accent:d.value});
 case 'choose-java': {const p=await api('chooseJava');if(p)document.querySelector('[name=javaPath]').value=p;return}
 case 'social-add': {
   const friend=d.key==='friends';
   modal(friend?'Друзья':'Список серверов','<form id="social-form" data-key="'+d.key+'"><div class="form-grid"><label class="field-label full">'+label(friend?'Никнейм':'Название')+'<input class="field" name="name" required maxlength="40"></label>'+
   (friend?'':'<label class="field-label full">'+label('Адрес сервера')+'<input class="field" name="address" required placeholder="play.example.org:25565"></label>')+'</div><div class="modal-foot"><button class="primary" type="submit">'+label('Добавить')+'</button></div></form>');return;
 }
 case 'social-remove': {const arr=localList(d.key);arr.splice(+d.index,1);localStorage.setItem(d.key,JSON.stringify(arr));return render()}
 case 'connect': {
   const server=localList('servers')[+d.index];if(!state.instances.length){toast(t('Пока нет сборок'),true);return}
   modal('Подключение','<form id="connect-form" data-address="'+esc(server.address)+'"><label class="field-label">'+label('Название сборки')+'<select class="field" name="id">'+state.instances.map(i=>'<option value="'+i.id+'">'+esc(i.name)+'</option>').join('')+'</select></label><div class="modal-foot"><button class="primary" type="submit">'+label('Подключение')+'</button></div></form>');return;
 }
 }
}
document.addEventListener('click',e=>{
 if(e.target.closest('#card-popover')||!e.target.closest('[data-action="instance-menu"],[data-action="task-menu"]'))closePopover();
 const w=e.target.closest('[data-window]');if(w){api(w.dataset.window);return}
 if(e.target.closest('[data-window-menu]')){run(()=>saveSettings({windowSide:state.settings.windowSide==='left'?'right':'left'}));return}
 const el=e.target.closest('[data-action]');if(el){e.preventDefault();run(()=>action(el.dataset.action,el.dataset,el));return}
 if(e.target.classList.contains('modal-back'))closeModal();
});
const debCatalog=debounce(loadCatalog),debPicker=debounce(loadPicker);
document.addEventListener('input',e=>{
 const v=e.target.value;
 if(e.target.id==='catalog-search'){state.query=v;debCatalog()}
 if(e.target.id==='library-search'){state.libraryQuery=v;document.querySelector('#library-results').innerHTML=libraryRows(state.instances.filter(i=>i.name.toLowerCase().includes(v.toLowerCase())))}
 if(e.target.id==='mod-search'){state.modQuery=v;const i=state.instances.find(x=>x.id===state.detail);if(i)document.querySelector('#mod-results').innerHTML=modRows(i,i.mods.filter(m=>(m.name+' '+m.filename).toLowerCase().includes(v.toLowerCase())))}
 if(e.target.classList.contains('version-search')){const pos=e.target.selectionStart;paintVersions(v);const input=document.querySelector('.version-search');input.focus();input.setSelectionRange(pos,pos)}
 if(e.target.id==='picker-search')debPicker(v);
});
document.addEventListener('change',e=>run(async()=>{
 if(e.target.id==='sort'){state.sort=e.target.value;return loadCatalog()}
 if(e.target.id==='theme')return saveSettings({theme:e.target.value});
 if(e.target.id==='language')return saveSettings({language:e.target.value});
 if(e.target.id==='custom-accent')return saveSettings({accent:e.target.value});
 if(e.target.id==='window-side')return saveSettings({windowSide:e.target.value});
 if(e.target.name==='autoMemory'){const input=document.querySelector('[name=memory]');input.disabled=e.target.checked;input.value=e.target.checked?(state.settings.recommendedMemory||3072):Math.max(1024,Number(input.value)||4096)}
}));
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target, data=Object.fromEntries(new FormData(f));
 run(async()=>{
  if(f.id==='create-form'){const i=await api('create',data);await refreshInstances();closeModal();await changePage('library');toast(t('Сборка создана'));return i}
  if(f.id==='discord-form')return saveSettings({discordAppId:data.discordAppId,discordEnabled:f.elements.discordEnabled.checked});
  if(f.id==='account-url-form')return saveSettings(data);
  if(f.id==='friend-form'){await api('friendAction',{kind:'request',name:data.name});closeModal();await refreshSocial();render();return}
  if(f.id==='settings-form')return saveSettings({...data,autoMemory:f.elements.autoMemory.checked,autoOptimize:f.elements.autoOptimize.checked,
    ...(data.memory?{memory:+data.memory}:{}),width:+data.width,height:+data.height});
  if(f.id==='social-form'){
    if(data.address&&!/^[a-zA-Z0-9._-]+(:\d{1,5})?$/.test(data.address))throw Error('Некорректный адрес сервера');
    const arr=localList(f.dataset.key);arr.push(data);localStorage.setItem(f.dataset.key,JSON.stringify(arr));closeModal();return render();
  }
  if(f.id==='connect-form'){await api('play',{id:data.id,server:f.dataset.address});closeModal();return}
 });
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const v=document.querySelector('#version-list');if(v&&!v.hidden){toggleVersions();e.stopImmediatePropagation()}else{closePopover();closeModal()}}});
window.larke.onEvent(ev=>{
 if(ev.kind==='discordStatus'){state.discordStatus=ev.status;const el=document.querySelector('#discord-status');if(el)el.textContent=t(discordStatusLabel(ev.status))}
 if(ev.kind==='packTask'){
  state.packTasks||={};const old=state.packTasks[ev.id];state.packTasks[ev.id]=ev;
  if(state.page==='library'){if(!old){render()}else{const card=document.querySelector('[data-task-card="'+ev.id+'"]');if(card){card.querySelector('.task-message').textContent=ev.message;card.querySelector('.task-percent').textContent=ev.percent+'%';card.querySelector('.task-progress i').style.width=Math.max(1,ev.percent)+'%'}}}
 }
 if(ev.kind==='packTaskEnd'){if(state.packTasks)delete state.packTasks[ev.id];closePopover();if(state.page==='library')render();if(ev.cancelled)toast(t('Загрузка отменена'))}
 if(ev.kind==='buildTask'){
  state.buildTasks||={};const old=state.buildTasks[ev.id];state.buildTasks[ev.id]=ev;
  if(state.page==='library'){
   const card=document.querySelector('[data-build-card="'+ev.id+'"]');
   if(!old||!card?.querySelector('.task-message'))render();
   else{
    card.querySelector('.task-message').textContent=buildMessage(ev);
    const bar=card.querySelector('.task-progress');bar.classList.toggle('indeterminate',!(ev.total>0));
    bar.querySelector('i').style.width=buildPercent(ev)+'%';
    card.querySelector('.build-count').textContent=ev.total>0?buildPercent(ev)+'%':'';
   }
  }
 }
 if(ev.kind==='buildTaskEnd'){if(state.buildTasks)delete state.buildTasks[ev.id];if(state.page==='library')render()}
 if(ev.kind==='busy'){state.busy=ev.value;const a=document.querySelector('#activity');a.style.display=ev.value&&!ev.inline?'flex':'none';if(ev.value&&!ev.inline)showActivity(t('Загрузка...'))}
 if(ev.kind==='progress')showActivity(ev.message,ev.done,ev.total);
 if(ev.kind==='gameClosed'){state.running=false;if(ev.code!==0)toast('Minecraft · '+(ev.message||ev.code),true)}
});
let socialRequest=0;
async function refreshSocial(){
 const seq=++socialRequest;
 if(!state.larkeAccount?.signedIn){state.social=null;return}
 try{
  const data=await api('social');if(seq!==socialRequest||!state.larkeAccount?.signedIn)return;
  const changed=JSON.stringify(data)!==JSON.stringify(state.social);state.social=data;
  if(changed&&state.page==='friends')render();
 }catch{}
}
setInterval(refreshSocial,30000);
window.addEventListener('focus',refreshSocial);
function showActivity(message,done,total){
 const a=document.querySelector('#activity');a.style.display='flex';
 const count=Number.isFinite(done)&&Number.isFinite(total)&&total>0;
 a.innerHTML='<span class="spin"></span><span class="activity-text"></span>';
 a.querySelector('.activity-text').textContent=String(message||'')+(count?' · '+done+' / '+total:'');
}
let avatarRequest=0;
async function refreshAvatar(){
 const seq=++avatarRequest,account=state.larkeAccount;
 if(!account?.signedIn)return;
 try{
  const avatar=await api('accountAvatar');
  if(seq!==avatarRequest||state.larkeAccount!==account||!avatar||account.avatar===avatar)return;
  account.avatar=avatar;sidebar();
 }catch{}
}
window.addEventListener('focus',refreshAvatar);
setInterval(refreshAvatar,60000);
run(async()=>{const b=await api('bootstrap');Object.assign(state,b);state.instances=b.instances;state.settings=b.settings;render();refreshAvatar();refreshSocial()});

document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement && e.target.closest('.cover,.mod-icon,.skin-avatar'))e.target.remove()},true);

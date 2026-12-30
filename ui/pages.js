function accountAvatar(){
 const src=state.larkeAccount?.avatar;
 if(!src)return '<span class="avatar">'+icon('user')+'</span>';
 return '<span class="avatar skin-avatar"><img class="skin-face" alt="" src="'+esc(src)+'"><img class="skin-hat" alt="" src="'+esc(src)+'"></span>';
}
function modIcon(src){
 const valid=/^(https:\/\/|data:image\/png;base64,)/.test(src||'');
 return '<span class="mod-icon">'+icon('puzzle')+(valid?'<img alt="" src="'+esc(src)+'">':'')+'</span>';
}
function sidebar(){
 const items=[['catalog','grid','Каталог'],['library','library','Библиотека'],['multiplayer','globe','Сетевая игра'],['friends','users','Друзья'],['settings','settings','Настройки']];
 document.querySelector('#sidebar').innerHTML='<div class="brand">'+mark+'<div><div class="brand-name">LarkeLauncher</div></div></div>'+
 '<button class="account" data-action="account">'+accountAvatar()+'<span><span class="small">'+label(state.larkeAccount?.signedIn?'Учётная запись':'Локальный профиль')+'</span><strong>'+esc(state.larkeAccount?.username||'Larke Player')+'</strong></span></button>'+
 '<nav class="nav">'+items.map(([p,i,n],k)=>(k===2||k===4?'<div class="nav-sep"></div>':'')+'<button data-action="navigate" data-page="'+p+'" class="'+(state.page===p||(state.page==='detail'&&p==='library')?'active':'')+'">'+icon(i)+label(n)+'</button>').join('')+'</nav>'+
 '<div class="side-bottom"><button class="portal-link" data-action="portal-site">'+icon('globe')+label('Портал игроков')+'</button><button class="portal-link" data-action="telegram-site">'+icon('telegram')+'Telegram</button><div class="side-version"><span>LarkeLauncher</span><span>v0.2.0</span></div></div>';
 const names={catalog:'Каталог',library:'Библиотека',detail:'Дополнения',multiplayer:'Сетевая игра',friends:'Друзья',settings:'Настройки'};
 document.querySelector('#crumb').textContent='';
}
function catalog(){
 return '<div class="page"><section class="hero"><div class="launcher-scene" aria-hidden="true"><img class="launcher-landscape" src="forest-night.webp" alt=""><img class="launcher-moon" src="moon.svg" alt=""></div><div class="hero-content"><h1>'+label('Каталог сборок')+'</h1>'+btn('create','Создать сборку','plus','primary')+'</div></section>'+
 '<div class="section-head"><h2 class="section-title">'+label('Сборки сообщества')+'</h2><span class="badge">Modrinth</span></div>'+
 '<div class="toolbar">'+searchBox('catalog-search','Поиск сборок...',state.query)+'<select id="sort"><option value="relevance" '+(state.sort==='relevance'?'selected':'')+'>'+label('По релевантности')+'</option><option value="downloads" '+(state.sort==='downloads'?'selected':'')+'>'+label('Популярные')+'</option><option value="updated" '+(state.sort==='updated'?'selected':'')+'>'+label('Недавно обновлены')+'</option></select></div>'+
 '<div class="chips">'+[['','Все'],['adventure','Приключения'],['optimization','Оптимизация'],['technology','Технологии'],['magic','Магия'],['quests','Квесты']].map(([v,n])=>'<button class="chip '+(state.category===v?'active':'')+'" data-action="category" data-value="'+v+'">'+label(n)+'</button>').join('')+'</div><div id="catalog-results" class="loading"><span class="spin"></span>'+label('Загрузка...')+'</div></div>';
}
const countFmt=n=>new Intl.NumberFormat(state.settings.language==='ru'?'ru-RU':'en-US',{notation:'compact',maximumFractionDigits:1}).format(n||0);
function packCard(h){
 return '<article class="card">'+cover(h.icon_url,h.title)+'<div class="card-body"><div class="card-title" title="'+esc(h.title)+'">'+esc(h.title)+'</div><div class="card-desc">'+esc(h.description)+'</div><div class="tags"><span class="tag">'+esc((h.versions||[]).slice().sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).at(-1)||'Minecraft')+'</span>'+((h.display_categories||h.categories||[]).filter(x=>!['fabric','forge','neoforge','quilt'].includes(x)).slice(0,2).map(x=>'<span class="tag">'+esc(x)+'</span>').join(''))+'</div><div class="card-foot">'+icon('download')+countFmt(h.downloads)+'</div></div>'+ib('install-pack','download','Установить сборку','data-id="'+esc(h.project_id)+'" data-title="'+esc(h.title)+'" data-icon="'+esc(h.icon_url||'')+'"')+'</article>';
}
async function loadCatalog(){
 const el=document.querySelector('#catalog-results'); if(!el)return;
 const seq=++catalogSeq;
 el.className='loading';el.innerHTML='<span class="spin"></span>'+label('Загрузка...');
 try{
   const r=await api('search',{type:'modpack',query:state.query,category:state.category,sort:state.sort});
   if(seq!==catalogSeq||!el.isConnected)return;
   el.className=r.hits.length?'cards':'';
   el.innerHTML=r.hits.length?r.hits.map(packCard).join(''):empty('search','Нет результатов','Попробуйте изменить запрос.');
 }catch(e){if(seq===catalogSeq&&el.isConnected){el.className='';el.innerHTML=empty('globe','Каталог недоступен','Проверьте подключение к интернету.',btn('retry','Повторить','arrow'));}}
}
let catalogSeq=0;
function library(){
 const rows=state.instances.filter(i=>i.name.toLowerCase().includes(state.libraryQuery.toLowerCase()));
 return '<div class="page"><div class="page-head"><div><h1>'+label('Моя библиотека')+'</h1></div><div class="actions">'+btn('import','Импорт .mrpack','upload')+btn('create','Создать сборку','plus','primary')+'</div></div>'+
 '<div class="toolbar">'+searchBox('library-search','Поиск по библиотеке...',state.libraryQuery)+'</div><div id="library-results">'+libraryRows(rows)+'</div></div>';
}
function buildPercent(task){return task.total>0?Math.min(100,Math.floor(100*(task.done||0)/task.total)):30}
function buildMessage(task){return (task.message||'')+(task.total>0?' · '+(task.done||0)+' / '+task.total:'')}
function libraryRows(rows){
 const tasks=Object.values(state.packTasks||{});
 if(!rows.length&&!tasks.length)return empty('box','Пока нет сборок','Создайте свою сборку или установите её из каталога.',btn('create','Создать сборку','plus','primary'));
 const taskCards=tasks.map(t=>'<article class="card task-card" data-task-card="'+t.id+'">'+cover(t.icon,t.name)+'<div class="card-body"><div class="card-title">'+esc(t.name)+'</div><div class="task-message">'+esc(t.message)+'</div><div class="task-progress"><i style="width:'+Math.max(1,t.percent)+'%"></i></div></div><div class="task-percent">'+t.percent+'%</div><div class="card-action">'+ib('task-menu','dots','Действия','data-id="'+t.id+'"')+'</div></article>').join('');
 return '<div class="library-list">'+taskCards+rows.map(i=>{
   const task=state.buildTasks?.[i.id];
   return '<article class="card" data-build-card="'+i.id+'">'+cover(i.icon,i.name)+'<div class="card-body"><div class="card-title" title="'+esc(i.name)+'">'+esc(i.name)+'</div>'+
    (task?'<div class="task-message">'+esc(buildMessage(task))+'</div><div class="task-progress '+(task.total>0?'':'indeterminate')+'"><i style="width:'+buildPercent(task)+'%"></i></div>':
    '<div class="card-desc">'+esc(i.description||('Minecraft '+i.version+' · '+i.loader))+'</div><div class="tags"><span class="tag">'+esc(i.version)+'</span><span class="tag">'+esc(i.loader)+'</span><span class="tag">'+i.mods.length+' '+label('Моды')+'</span></div>')+
    '</div><div class="library-actions">'+(task?'<span class="build-count">'+(task.total>0?buildPercent(task)+'%':'')+'</span>':ib('play','play','Играть','data-id="'+i.id+'"')+ib('instance-menu','dots','Действия','data-id="'+i.id+'"'))+'</div></article>';
  }).join('')+'</div>';
}

function detail(){
 const i=state.instances.find(x=>x.id===state.detail); if(!i)return library();
 const mods=i.mods.filter(m=>(m.name+' '+m.filename).toLowerCase().includes(state.modQuery.toLowerCase()));
 return '<div class="page">'+btn('back-library','Назад','back')+'<div class="detail-banner spaced">'+cover(i.icon,i.name)+'<div><h1>'+esc(i.name)+'</h1><div class="tags"><span class="tag">Minecraft '+esc(i.version)+'</span><span class="tag">'+esc(i.loader)+' '+esc(i.loaderVersion)+'</span></div></div></div>'+
 '<div class="page-head"><div><h1>'+label('Дополнения')+'</h1><p>'+label('Моды')+' · '+i.mods.length+'</p></div><div class="actions">'+btn('folder-mods','Открыть папку','folder','secondary','data-id="'+i.id+'"')+btn('local-mod','Локальный .jar','upload','secondary','data-id="'+i.id+'"')+btn('add-mod','Добавить мод','plus','primary','data-id="'+i.id+'"')+'</div></div>'+
 '<div class="toolbar">'+searchBox('mod-search','Поиск модов...',state.modQuery)+'</div><div id="mod-results">'+modRows(i,mods)+'</div></div>';
}
function modRows(i,mods){
 if(!mods.length)return empty('puzzle','Нет модов','Установите мод из Modrinth или добавьте .jar.',btn('add-mod','Добавить мод','plus','primary','data-id="'+i.id+'"'));
 return '<div class="stack">'+mods.map(m=>'<div class="mod-row">'+modIcon(m.icon)+'<div class="grow"><strong>'+esc(m.name)+'</strong><div class="small">'+esc(m.filename)+'</div></div><button class="switch '+(m.enabled?'on':'')+'" data-action="toggle-mod" data-id="'+i.id+'" data-file="'+esc(m.filename)+'" title="On / Off"></button>'+ib('remove-mod','trash','Удалить','data-id="'+i.id+'" data-file="'+esc(m.filename)+'"')+'</div>').join('')+'</div>';
}
function aboutSocials(){
 const links=[['portal-site','globe','Портал игроков'],['developer-github','github','GitHub'],['telegram-site','telegram','Telegram']];
 return '<div class="about-socials">'+links.map(([action,ic,title])=>'<button class="about-social" data-action="'+action+'" title="'+esc(t(title))+'" aria-label="'+esc(t(title))+'">'+icon(ic)+'</button>').join('')+'</div>';
}
function developerCard(){
 return '<div class="about-developer"><img class="developer-picture" src="developer-avatar.png" alt=""><div><strong>ЯПИКС</strong><span>Client / GUI / Design / Backend</span></div><button class="about-social" data-action="developer-github" title="GitHub" aria-label="GitHub">'+icon('github')+'</button></div>';
}
function developerSections(){
 return '<section class="about-section"><h3>'+label('По вопросам сотрудничества')+'</h3><div class="about-line">'+developerCard()+aboutSocials()+'</div></section>'+
 '<section class="about-section"><h3>'+label('Разработчики')+'</h3><div class="about-line">'+developerCard()+'</div></section>';
}
function aboutPage(){
 return '<div class="about-page"><div class="about-heading"><div><img src="site-mark.svg" alt=""><strong>LarkeLauncher</strong></div><span>'+label('Версия')+' <b>0.2.0</b></span></div>'+
 developerSections()+'<div class="about-legal"><p>© LarkaProd, 2026. '+label('Все права защищены.')+'</p>'+
 '<p>'+label('Программа защищена законодательством об авторском праве. Условия использования и распространения определяются правообладателем.')+'</p>'+
 '<p>'+label('LarkeLauncher — независимый проект. Не связан с Mojang Studios или Microsoft.')+'</p></div></div>';
}
function discordStatusLabel(status){return ({connected:'Discord подключён',connecting:'Подключение к Discord',disconnected:'Discord не найден',disabled:'Активность выключена',error:'Ошибка Discord'})[status]||'Discord не найден'}
function settingsPage(){
 const s=state.settings, tab=state.settingsTab;
 let body='';
 if(tab==='Основное')body='<form id="settings-form" class="panel"><div class="form-grid">'+
 '<label class="field-label full"><span class="check-line"><input type="checkbox" name="autoMemory" '+(s.autoMemory!==false?'checked':'')+'> '+label('Автоматический подбор памяти')+'</span><span class="small">'+label('Память подбирается для каждой сборки при запуске. Здесь показана рекомендация для самой тяжёлой сборки.')+'</span></label>'+
 '<label class="field-label full"><span class="check-line"><input type="checkbox" name="autoOptimize" '+(s.autoOptimize!==false?'checked':'')+'> '+label('Автоматическая оптимизация')+'</span><span class="small">'+label('Настройки графики и Java для повышения производительности.')+'</span></label>'+
 '<label class="field-label">'+label('Память (МБ)')+'<input class="field" type="number" name="memory" min="1024" max="65536" step="256" '+(s.autoMemory!==false?'disabled':'')+' value="'+(s.autoMemory!==false?(s.recommendedMemory||3072):s.memory)+'"></label><div></div><label class="field-label">'+label('Ширина')+'<input class="field" type="number" name="width" min="640" max="7680" value="'+s.width+'"></label><label class="field-label">'+label('Высота')+'<input class="field" type="number" name="height" min="480" max="4320" value="'+s.height+'"></label><label class="field-label full">'+label('Путь к java.exe')+'<div class="actions"><input class="field" style="flex:1" name="javaPath" placeholder="'+label('Автоматически')+'" value="'+esc(s.javaPath)+'">'+btn('choose-java','Выбрать','folder')+'</div></label></div><div class="modal-foot"><button class="primary" type="submit">'+label('Сохранить')+'</button></div></form>';
 if(tab==='Внешний вид')body='<div class="panel"><div class="row"><strong>'+label('Тема')+'</strong><select id="theme"><option value="dark" '+(s.theme==='dark'?'selected':'')+'>'+label('Тёмная')+'</option><option value="light" '+(s.theme==='light'?'selected':'')+'>'+label('Светлая')+'</option></select></div><div class="row"><strong>'+label('Цвет акцента')+'</strong><div class="swatches">'+['#a855f7','#287fff','#18a999','#ef6a33','#e34491','#7161f5'].map(c=>'<button class="swatch '+(s.accent===c?'selected':'')+'" data-action="accent" data-value="'+c+'" style="background:'+c+'"></button>').join('')+'<input type="color" id="custom-accent" value="'+s.accent+'"></div></div></div>';
 if(tab==='Внешний вид')body+='<div class="panel"><div class="row"><strong>'+label('Кнопки окна')+'</strong><select id="window-side"><option value="right" '+(s.windowSide!=='left'?'selected':'')+'>'+label('Справа')+'</option><option value="left" '+(s.windowSide==='left'?'selected':'')+'>'+label('Слева')+'</option></select></div></div>';
 if(tab==='Язык')body='<div class="panel"><div class="row"><strong>'+label('Язык')+'</strong><select id="language"><option value="ru" '+(s.language==='ru'?'selected':'')+'>Русский</option><option value="en" '+(s.language==='en'?'selected':'')+'>English</option></select></div></div>';
 if(tab==='Учётная запись')body='<div class="panel"><div class="row"><div><strong>LarkeAccount</strong><span class="small">'+esc(state.larkeAccount?.username||t('Локальный профиль'))+'</span></div><div class="actions">'+btn('account-site','Открыть сайт','globe')+(state.larkeAccount?.signedIn?btn('larke-signout','Выйти',null):btn('larke-signin','Войти через сайт','user','primary'))+'</div></div></div><form id="account-url-form" class="spaced"><label class="field-label">'+label('Адрес LarkeAccount')+'<input class="field" name="accountUrl" value="'+esc(s.accountUrl||'http://127.0.0.1:3210')+'" required></label><div class="modal-foot"><button class="primary" type="submit">'+label('Сохранить')+'</button></div></form>' ;
 if(tab==='Discord')body='<form id="discord-form" class="panel"><div class="discord-preview"><img src="discord/banner.png" alt=""><div><strong>Discord Rich Presence</strong><span class="small">'+label('Активность лаунчера и текущей сборки')+'</span></div></div><div class="form-grid"><label class="field-label full"><span class="check-line"><input type="checkbox" name="discordEnabled" '+(s.discordEnabled?'checked':'')+'> '+label('Показывать активность в Discord')+'</span></label><label class="field-label full">Discord Application ID<input class="field" name="discordAppId" value="'+esc(s.discordAppId||'')+'" pattern="[0-9]{17,20}" inputmode="numeric"></label><div class="small" id="discord-status">'+label(discordStatusLabel(state.discordStatus))+'</div></div><div class="modal-foot">'+btn('discord-pack','Скачать пакет Discord','download')+'<button class="primary" type="submit">'+label('Сохранить')+'</button></div></form>';
 if(tab==='Разработчики')body=developerSections();
 if(tab==='О лаунчере')body=aboutPage();
 return '<div class="page"><div class="page-head"><h1>'+label('Настройки')+'</h1></div><div class="tabs">'+['Основное','Внешний вид','Язык','Учётная запись','Discord','Разработчики','О лаунчере'].map(n=>'<button class="tab '+(tab===n?'active':'')+'" data-action="settings-tab" data-value="'+esc(n)+'">'+label(n)+'</button>').join('')+'</div>'+body+'</div>';
}
function localList(key){try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}}
function friendsView(){
 const data=state.social;
 const head='<div class="page-head"><div><h1>'+label('Друзья')+'</h1></div>'+btn('friend-add','Добавить','plus','primary')+'</div>';
 if(!state.larkeAccount?.signedIn)return '<div class="page">'+head+empty('users','Учётная запись','Войдите в LarkeAccount.',btn('account','Войти','user','primary'))+'</div>';
 if(!data)return '<div class="page">'+head+'<div class="loading"><span class="spin"></span></div></div>';
 const names={online:'В сети',offline:'Не в сети',playing:'Играет'};
 const rows=data.friends.map(p=>{
  const url=state.larkeAccount.url+'/textures/'+p.skinHash;
  const avatar='<span class="avatar skin-avatar"><img class="skin-face" alt="" src="'+esc(url)+'"><img class="skin-hat" alt="" src="'+esc(url)+'"></span>';
  return '<div class="mod-row">'+avatar+'<div class="grow"><strong>'+esc(p.username)+'</strong><div class="small presence-'+p.state+'">'+label(names[p.state]||'Не в сети')+(p.state==='playing'?' · '+esc(p.instance):'')+'</div></div>'+ib('friend-remove','trash','Удалить','data-name="'+esc(p.username)+'"')+'</div>';
 }).join('');
 const requests=data.incoming.map(n=>'<div class="mod-row"><div class="grow"><strong>'+esc(n)+'</strong></div>'+btn('friend-accept','Принять',null,'secondary','data-name="'+esc(n)+'"')+ib('friend-decline','close','Удалить','data-name="'+esc(n)+'"')+'</div>').join('');
 const outgoing=data.outgoing.map(n=>'<div class="mod-row"><div class="grow">'+esc(n)+'</div>'+btn('friend-cancel','Отменить',null,'secondary','data-name="'+esc(n)+'"')+'</div>').join('');
 return '<div class="page">'+head+'<div class="stack">'+(rows||empty('users','Нет друзей','Добавьте никнеймы друзей в локальный список.'))+'</div>'+
  (requests?'<div class="section-head"><h2>Входящие заявки</h2></div><div class="stack">'+requests+'</div>':'')+
  (outgoing?'<div class="section-head"><h2>Исходящие заявки</h2></div><div class="stack">'+outgoing+'</div>':'')+'</div>';
}
function socialPage(friend){
 if(friend)return friendsView();
 const key='servers', arr=localList(key);
 return '<div class="page"><div class="page-head"><div><h1>'+label(friend?'Друзья':'Список серверов')+'</h1><p>'+label(friend?'Локальные контакты':'Сетевая игра')+'</p></div>'+btn('social-add','Добавить','plus','primary','data-key="'+key+'"')+'</div>'+
 (arr.length?'<div class="stack">'+arr.map((v,k)=>'<div class="mod-row">'+icon(friend?'user':'server')+'<div class="grow"><strong>'+esc(v.name)+'</strong><div class="small">'+esc(v.address||'')+'</div></div>'+(friend?'':btn('connect','Подключение','play','secondary','data-index="'+k+'"'))+ib('social-remove','trash','Удалить','data-key="'+key+'" data-index="'+k+'"')+'</div>').join('')+'</div>':empty(friend?'users':'server',friend?'Нет друзей':'Нет серверов',friend?'Добавьте никнеймы друзей в локальный список.':'Добавьте адрес сервера для быстрого подключения.'))+'</div>';
}
function render(){
 document.body.dataset.windowSide=state.settings.windowSide||'right';
 document.documentElement.style.setProperty('--accent',state.settings.accent);
 document.body.classList.toggle('light',state.settings.theme==='light');
 sidebar();
 const main=document.querySelector('#main');
 main.innerHTML=state.page==='catalog'?catalog():state.page==='library'?library():state.page==='detail'?detail():state.page==='settings'?settingsPage():socialPage(state.page==='friends');
 if(state.page==='catalog')loadCatalog();
}

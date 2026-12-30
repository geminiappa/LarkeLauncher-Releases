const paths = {
  grid:'<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
  library:'<path d="M4 5h4v15H4zM10 4l4-1 4 16-4 1zM20 6v14"/>',
  github:'<path d="M9 19c-4 1-4-2-6-2m12 5v-4a4 4 0 0 0-1-3c3 0 6-2 6-6a5 5 0 0 0-1-4c0-1 0-2-1-3-2 0-3 1-4 2a13 13 0 0 0-6 0C7 3 6 3 4 3c-1 2-1 3 0 4a5 5 0 0 0-1 4c0 3 2 5 5 5-1 1-1 2-1 3v3"/>',
  telegram:'<path d="m22 3-4 18-6-5-3 3v-6L21 5 7 15l-5-2z"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-6 5-6 13 0 18 6-5 6-13 0-18"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2zM16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  settings:'<path d="m9 3 1-1h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 4-3-1-2 1-1 3h-4l-1-3-3-1-2 1-2-4 2-2v-3L2 9l2-4 3 1z"/><circle cx="12" cy="12" r="3"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  play:'<path d="m8 4 13 8-13 8z"/>',
  folder:'<path d="M3 6h7l2 3h9v11H3z"/>',
  dots:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  spark:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  back:'<path d="m12 5-7 7 7 7M5 12h16"/>',
  sliders:'<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  box:'<path d="M3 8h18v13H3zM2 4h20v4H2zM9 12h6"/>',
  disk:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 15h18m-5 3h2"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  puzzle:'<path d="M3 5h6a3 3 0 1 1 6 0h6v6a3 3 0 1 0 0 6v4h-7a3 3 0 1 0-6 0H3z"/>',
  server:'<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h1m-1 10h1"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18h2a3 3 0 0 0 2-5c-1-1 0-3 2-3h1c5-5-1-10-7-10z"/><path d="M7 10h1m3-4h1m4 3h1M7 15h1"/>'
};
function icon(n){return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+(paths[n]||paths.cube)+'</svg>'}
const mark='<svg class="brand-mark" viewBox="0 0 42 46" aria-hidden="true"><path fill="#c19aff" d="M21 1 40 11 21 22 2 11z"/><path fill="#9154ef" d="M2 11 21 22v23L2 34z"/><path fill="#5937a5" d="M40 11 21 22v23l19-11z"/><path fill="#e1cbff" d="m21 6 11 6-11 6-11-6z"/><path fill="#b67eff" d="m6 17 10 6v5L6 22z"/></svg>';
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const en={
 'По вопросам сотрудничества':'Cooperation','Разработчики':'Developers','Версия':'Version','Все права защищены.':'All rights reserved.','Программа защищена законодательством об авторском праве. Условия использования и распространения определяются правообладателем.':'This software is protected by copyright law. Its use and distribution are subject to the rights holder’s terms.',
 'Активность лаунчера и текущей сборки':'Launcher and current instance activity','Показывать активность в Discord':'Show Discord activity','Скачать пакет Discord':'Download Discord pack','Discord подключён':'Discord connected','Подключение к Discord':'Connecting to Discord','Discord не найден':'Discord not found','Активность выключена':'Activity disabled','Ошибка Discord':'Discord error',
 'Кнопки окна':'Window buttons','Справа':'Right','Слева':'Left','Разработчики':'Developers','Открыть сайт':'Open website','Войти через сайт':'Sign in via website','Адрес LarkeAccount':'LarkeAccount URL','Поиск версии...':'Search versions...','Отменить скачивание':'Cancel download','Загрузка отменена':'Download cancelled',
 'Дополнения':'Add-ons','Действия':'Actions','Каталог недоступен':'Catalog unavailable','Проверьте подключение к интернету.':'Check your internet connection.','Попробуйте изменить запрос.':'Try a different search.','Удалить?':'Delete?',
 'Портал игроков':'Player portal','LarkeLauncher — независимый проект. Не связан с Mojang Studios или Microsoft.':'LarkeLauncher is independent and is not affiliated with Mojang Studios or Microsoft.','Каталог сборок':'Modpack catalog','Каталог':'Catalog','Библиотека':'Library','Сетевая игра':'Multiplayer','Друзья':'Friends','Настройки':'Settings',
 'Рабочее пространство':'Workspace','Навигация':'Navigation','Локальный профиль':'Local profile','Войти в Microsoft':'Sign in with Microsoft',
 'Хранилище':'Storage','сборок':'instances','Создать сборку':'Create instance','Собери свой мир':'Build your world',
 'Моды, сборки и версии Minecraft в одном месте.':'Mods, modpacks and Minecraft versions in one place.',
 'Лаунчер Minecraft Java':'Minecraft Java launcher','Сборки сообщества':'Community modpacks','Поиск сборок...':'Search modpacks...',
 'Все':'All','Приключения':'Adventure','Оптимизация':'Optimization','Технологии':'Technology','Магия':'Magic','Квесты':'Quests',
 'Популярные':'Popular','По релевантности':'Relevance','Недавно обновлены':'Recently updated','Из библиотеки':'From library',
 'Установить':'Install','Установить сборку':'Install modpack','Установлено':'Installed','Загрузка...':'Loading...',
 'Моя библиотека':'My library','Ваши сборки и игровые профили.':'Your instances and game profiles.',
 'Поиск по библиотеке...':'Search library...','Импорт .mrpack':'Import .mrpack','Пока нет сборок':'No instances yet',
 'Создайте свою сборку или установите её из каталога.':'Create an instance or install one from the catalog.',
 'Создание сборки':'Create instance','Название сборки':'Instance name','Версия Minecraft':'Minecraft version',
 'Загрузчик':'Mod loader','Автоматически':'Automatic','Версия загрузчика':'Loader version','Создать':'Create','Отмена':'Cancel',
 'Открыть':'Open','Играть':'Play','Дополнения':'Add-ons','Моды':'Mods','Добавить мод':'Add mod','Локальный .jar':'Local .jar',
 'Открыть папку':'Open folder','Копировать':'Duplicate','Экспорт .mrpack':'Export .mrpack','Удалить':'Delete',
 'Назад':'Back','Поиск модов...':'Search mods...','Нет модов':'No mods','Установите мод из Modrinth или добавьте .jar.':'Install a mod from Modrinth or add a .jar.',
 'Основное':'General','Внешний вид':'Appearance','Язык':'Language','Учётная запись':'Account','О лаунчере':'About',
 'Автоматический подбор памяти':'Automatic memory allocation',
 'Память подбирается для каждой сборки при запуске. Здесь показана рекомендация для самой тяжёлой сборки.':'Memory is selected per instance at launch. This shows the recommendation for the heaviest instance.',
 'Автоматическая оптимизация':'Automatic optimization',
 'Настройки графики и Java для повышения производительности.':'Graphics and Java settings for improved performance.',
 'Память (МБ)':'Memory (MB)','Ширина':'Width','Высота':'Height','Путь к java.exe':'Path to java.exe',
 'Выбрать':'Browse','Сохранить':'Save','Тёмная':'Dark','Светлая':'Light','Цвет акцента':'Accent color',
 'Тема':'Theme','Выйти':'Sign out','Добавить':'Add','Адрес сервера':'Server address','Название':'Name',
 'Никнейм':'Username','Локальные контакты':'Local contacts','Список серверов':'Server list',
 'Нет серверов':'No servers','Добавьте адрес сервера для быстрого подключения.':'Add a server address for quick connection.',
 'Нет друзей':'No friends','Добавьте никнеймы друзей в локальный список.':'Add usernames to your local list.',
 'Нет результатов':'No results','Повторить':'Retry','Загрузить':'Download','Удалить сборку?':'Delete instance?',
 'Это удалит файлы сборки, включая миры.':'This deletes instance files, including worlds.',
 'Успешно':'Done','Изменения сохранены':'Changes saved','Сборка создана':'Instance created',
 'Сборка установлена':'Modpack installed','Моды установлены':'Mods installed','Версия':'Version',
 'Подключение':'Connect','Сервер':'Server','Локально':'Local','Войти':'Sign in'
};
function t(s){return state.settings.language==='en'?(en[s]||s):s}
function label(s){return esc(t(s))}
function btn(a,txt,ic,cls='secondary',extra=''){return '<button type="button" class="'+cls+'" data-action="'+a+'" '+extra+'>'+(ic?icon(ic):'')+label(txt)+'</button>'}
function ib(a,ic,title,extra=''){return '<button type="button" class="icon-btn" data-action="'+a+'" title="'+label(title)+'" '+extra+'>'+icon(ic)+'</button>'}
function cover(url,seed=''){const ok=/^https:\/\//.test(url||'');return '<div class="cover" style="background:linear-gradient(145deg,'+(['#554486,#252d54','#286b75,#263752','#704477,#302c54','#515c89,#2a304e'][String(seed).length%4])+')">'+icon('cube')+(ok?'<img alt="" src="'+esc(url)+'" loading="lazy">':'')+'</div>'}
function empty(ic,title,desc,actions=''){return '<div class="empty">'+icon(ic)+'<h3>'+label(title)+'</h3><p>'+label(desc)+'</p><div class="actions" style="justify-content:center">'+actions+'</div></div>'}
function searchBox(id,placeholder,value=''){return '<label class="search">'+icon('search')+'<input id="'+id+'" placeholder="'+label(placeholder)+'" value="'+esc(value)+'"></label>'}
function modal(title,body,wide=false){document.querySelector('#modal-root').innerHTML='<div class="modal-back"><div class="modal '+(wide?'wide':'')+'" role="dialog" aria-modal="true"><div class="modal-head"><h2>'+label(title)+'</h2>'+ib('close-modal','close','Отмена')+'</div>'+body+'</div></div>'; }
function closeModal(){document.querySelector('#modal-root').innerHTML=''}
let toastTimer;
function toast(message,error=false){const el=document.querySelector('#toast');el.textContent=message;el.className=error?'error':'';el.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.display='none',4500)}
const api=(n,o={})=>window.larke.call(n,o);
function debounce(fn,ms=350){let timer;return (...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),ms)}}
const state={page:'catalog',instances:[],settings:{language:'ru',accent:'#a855f7',theme:'dark'},account:{},query:'',category:'',sort:'downloads',libraryQuery:'',detail:null,settingsTab:'Основное',busy:false,running:false,modQuery:''};

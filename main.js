const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const S = require('./service');
const M = require('./minecraft');
const A = require('./larke-account');
const {memoryPlan}=require('./optimization');
const {DiscordPresence,validId,activityFor}=require('./discord-presence');
const tasks = new Map();
const APP_VERSION = require('./package.json').version;
const UPDATE_MANIFEST = 'https://raw.githubusercontent.com/geminiappa/LarkeLauncher-Releases/main/package.json';
const UPDATE_ARCHIVE = 'https://larke-single-downloads.onrender.com/LarkeLauncher-Windows-x64.zip';
app.setName('LarkeLauncher');
app.setPath('userData', S.ensure(path.join(S.ROOT,'electron')));
let win, busy = false, running = false, discordStatus='disconnected';
const started=Date.now();
const discord=new DiscordPresence({onStatus:status=>{discordStatus=status;event({kind:'discordStatus',status})}});
const settingsFile = () => path.join(S.ROOT, 'settings.json');
const defaults = { discordEnabled:true, discordAppId:'1587926353854988553', autoMemory:true, autoOptimize:true, memory:4096, width:1280, height:720, javaPath:'', accent:'#a855f7', theme:'dark', language:'ru', windowSide:'right', accountUrl:A.DEFAULT };
function settings() { return {...defaults, ...S.read(settingsFile(),{}), installDir:S.ROOT, discordEnabled:true}; }
function settingsView(s=settings()){
  const count=Math.max(0,...S.list().map(i=>(i.mods||[]).filter(m=>m.enabled!==false).length));
  return {...s,recommendedMemory:memoryPlan(count)};
}
function event(value) { if (win && !win.isDestroyed()) win.webContents.send('larke:event', value); }
let lastProgress=0,lastMessage='';
function report(message, done, total) {
  const now=Date.now();
  if(message===lastMessage&&Number.isFinite(total)&&done<total&&now-lastProgress<90)return;
  lastProgress=now;lastMessage=message;event({kind:'progress', message, done, total});
}
async function job(fn, inline=false) {
  if (busy) throw Error('Дождитесь завершения текущей операции');
  busy = true; event({kind:'busy', value:true, inline});
  try { return await fn(); } finally { busy = false; event({kind:'busy', value:false}); }
}
function createWindow() {
  win = new BrowserWindow({width:1280,height:840,minWidth:900,minHeight:620,frame:false,backgroundColor:'#0b1019',
    title:'LarkeLauncher',icon:path.join(__dirname,'ui','icon.ico'),webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname,'ui','index.html'));
}
function versionParts(v){return String(v||'0').split('.').map(x=>Number(x)||0)}
function newerVersion(remote,local){const a=versionParts(remote),b=versionParts(local);for(let i=0;i<3;i++){if((a[i]||0)!==(b[i]||0))return (a[i]||0)>(b[i]||0)}return false}
async function checkForUpdate(){
 const remote=await S.json(UPDATE_MANIFEST);
 return {current:APP_VERSION,version:remote.version,available:newerVersion(remote.version,APP_VERSION),url:UPDATE_ARCHIVE};
}
async function installUpdate(){
 if(process.platform!=='win32')throw Error('Автоматическое обновление доступно в Windows');
 const zip=path.join(S.ROOT,'updates','LarkeLauncher-Windows-x64.zip');
 event({kind:'updateProgress',message:'Скачивание обновления',percent:0});
 await S.download(UPDATE_ARCHIVE,zip);
 const child=require('child_process').spawn(process.execPath,[path.join(__dirname,'updater.cjs'),zip,String(process.pid)],{detached:true,stdio:'ignore',windowsHide:true,env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}});
 child.unref();setTimeout(()=>app.quit(),300);
 return true;
}
function announcePresence(){if(A.account(settings().accountUrl).signedIn)A.communityCall('/api/presence','POST').catch(()=>{})}
app.whenReady().then(()=>{createWindow();const cfg=settings();discord.setActivity(activityFor(null,started));discord.configure(cfg.discordAppId);announcePresence();const timer=setInterval(announcePresence,45000);timer.unref();setTimeout(async()=>{try{const u=await checkForUpdate();if(u.available){event({kind:'updateAvailable',...u});await installUpdate()}}catch{}},6000)});
app.on('window-all-closed', () => app.quit());
app.on('before-quit',()=>{discord.stop();A.stop()});
async function handleLarkeCall(e, name, o = {}) {
  if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) throw Error('Forbidden');
  switch (name) {
    case 'checkUpdate': return checkForUpdate();
    case 'installUpdate': return installUpdate();
    case 'bootstrap': { const bs=settings(); const la=A.account(bs.accountUrl); return {instances:S.list(), settings:settingsView(bs), account:{}, larkeAccount:la.signedIn?{...la,avatar:await A.avatar(bs.accountUrl),verified:await A.verified(bs.accountUrl)}:la, running, discordStatus}; }
    case 'minimize': win.minimize(); return;
    case 'maximize': win.isMaximized() ? win.unmaximize() : win.maximize(); return;
    case 'close': win.close(); return;
    case 'list': return S.list();
    case 'search': return S.search(o);
    case 'versions': { const m = await M.manifest(); return m.versions.filter(v => o.snapshots || v.type === 'release').map(v => ({id:v.id,type:v.type})); }
    case 'create': return job(async () => {
      if (o.loader && o.loader !== 'vanilla' && !o.loaderVersion) {
        try{o.loaderVersion = await M.resolveLoader(o.version, o.loader, o.loaderVersion)}
        catch(e){
          if(!/подключ|fetch failed|network|сервер/i.test(e?.message||''))throw e;
          o.loaderVersion='';
        }
      }
      return S.create(o);
    });
    case 'clone': return job(() => S.clone(o.id));
    case 'remove': return job(() => S.remove(o.id));
    case 'installPack': return job(async () => {
      const id=require('crypto').randomUUID(), controller=new AbortController();
      tasks.set(id,controller);
      const info={id,name:String(o.title||'Modpack').slice(0,100),icon:/^https:\/\//.test(o.icon||'')?o.icon:''};
      event({kind:'packTask',...info,percent:0,message:'Подготовка к скачиванию...'});
      try { return await S.installPack(o.project,(message,percent)=>{event({kind:'packTask',...info,message,percent:percent||0})},controller.signal,info.icon); }
      catch(e){if(controller.signal.aborted)throw Error('Загрузка отменена');throw e}
      finally{tasks.delete(id);event({kind:'packTaskEnd',id,cancelled:controller.signal.aborted})}
    },true);
    case 'cancelPack': {const c=tasks.get(o.id);if(c)c.abort();return !!c;}
    case 'installMod': return job(() => S.installMod(o.id, o.project, report));
    case 'toggleMod': if (busy) throw Error('Операция выполняется'); return S.toggleMod(o.id,o.filename);
    case 'removeMod': if (busy) throw Error('Операция выполняется'); return S.removeMod(o.id,o.filename);
    case 'scanMods': return S.scanMods(o.id);
    case 'openFolder': { S.get(o.id); return shell.openPath(S.game(o.id)); }
    case 'openMods': { S.get(o.id); return shell.openPath(S.ensure(path.join(S.game(o.id),'mods'))); }
    case 'addLocalMods': return job(async () => {
      S.get(o.id);
      const d = await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Minecraft mods',extensions:['jar']}]});
      if (!d.canceled) for (const f of d.filePaths) {
        const dest = path.join(S.game(o.id),'mods',path.basename(f)); S.ensure(path.dirname(dest));
        if (fs.existsSync(dest)) throw Error('Файл уже существует: ' + path.basename(f));
        fs.copyFileSync(f,dest,fs.constants.COPYFILE_EXCL);
      }
      return S.scanMods(o.id);
    });
    case 'importPack': return job(async () => {
      const d = await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Modrinth modpack',extensions:['mrpack']}]});
      if (!d.canceled) return S.unpackPack(d.filePaths[0], report);
      return null;
    });
    case 'exportPack': return job(async () => {
      const i = S.get(o.id);
      const d = await dialog.showSaveDialog(win,{defaultPath:i.name.replace(/[<>:"/\\|?*]/g,'_') + '.mrpack',filters:[{name:'Modrinth modpack',extensions:['mrpack']}]});
      if (!d.canceled) { S.exportPack(i.id,d.filePath); return true; } return false;
    });
    case 'accountAvatar': return A.avatar(settings().accountUrl);
    case 'social': return A.communityCall('/api/social');
    case 'friendAction': return A.communityCall('/api/friends','POST',{kind:o.kind,name:o.name});
    case 'larkeSignIn': return job(async () => {const url=settings().accountUrl,a=await A.signIn(url);announcePresence();return {...a,avatar:await A.avatar(url),verified:await A.verified(url)}});
    case 'larkeSignOut': return A.signOut();
    case 'accountSite': return A.site(settings().accountUrl);
    case 'telegramSite': return shell.openExternal('https://t.me/LarkaLauncher');
    case 'portalSite': return shell.openExternal('https://larke-player-portal.onrender.com');
    case 'developerGitHub': return shell.openExternal('https://github.com/geminiappa');
    case 'settings': {
      if (typeof o.installDir==='string' && o.installDir.trim()) S.setRoot(o.installDir.trim());
      const s = settings();
      s.discordEnabled=true;
      if (typeof o.discordAppId==='string'){const id=o.discordAppId.trim();if(id&&!validId(id))throw Error('Некорректный Discord Application ID');s.discordAppId=id;}
      if (typeof o.autoMemory==='boolean') s.autoMemory=o.autoMemory;
      if (typeof o.autoOptimize==='boolean') s.autoOptimize=o.autoOptimize;
      if (Number.isFinite(+o.memory)) s.memory = Math.min(65536,Math.max(1024,Math.round(+o.memory)));
      if (Number.isFinite(+o.width)) s.width = Math.min(7680,Math.max(640,Math.round(+o.width)));
      if (Number.isFinite(+o.height)) s.height = Math.min(4320,Math.max(480,Math.round(+o.height)));
      if (typeof o.accountUrl === 'string') s.accountUrl = A.urlFor(o.accountUrl);
      if (typeof o.javaPath === 'string') s.javaPath = o.javaPath.trim();
      if (/^#[0-9a-f]{6}$/i.test(o.accent)) s.accent = o.accent;
      if (['dark','light'].includes(o.theme)) s.theme = o.theme;
      if (['ru','en'].includes(o.language)) s.language = o.language;
      if (['left','right'].includes(o.windowSide)) s.windowSide = o.windowSide;
      S.write(settingsFile(),s);discord.configure(s.discordAppId); return settingsView(s);
    }
    case 'chooseJava': { const d = await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Java',extensions:['exe']}]}); return d.canceled ? '' : d.filePaths[0]; }
    case 'chooseInstallFolder': { const d=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']}); return d.canceled?'':d.filePaths[0]; }
    case 'play': return job(async () => {
      if (running) throw Error('Minecraft уже запущен');
      if (o.server && !/^[a-zA-Z0-9._-]+(:[0-9]{1,5})?$/.test(o.server)) throw Error('Некорректный адрес');
      if(!A.account(settings().accountUrl).signedIn)throw Error('Войдите в LarkeAccount в настройках');
      let lastBuild=0,lastStage='';
      const buildReport=(message,done,total)=>{
        const now=Date.now();
        if(message===lastStage&&total>0&&done<total&&now-lastBuild<90)return;
        lastBuild=now;lastStage=message;event({kind:'buildTask',id:o.id,message,done,total});
      };
      try{
      buildReport('Подготовка сборки');
      const prepared=await M.prepare(o.id,settings(),buildReport),injector=await M.ensureInjector(buildReport);
      const game=await A.startGame(S.get(o.id).name);
      try {
        const p=await M.launchGame(o.id,settings(),prepared,injector,game,game.url,ev=>{
          if(ev.kind==='gameClosed'){running=false;discord.setActivity(activityFor(null,started));A.endGame();event(ev)}
        },o.server);
        running=true;discord.setActivity(activityFor(S.get(o.id).name,Date.now()));return p;
      }catch(e){await A.endGame();throw e}
      }finally{event({kind:'buildTaskEnd',id:o.id})}
    },true);
    case 'prepare': return job(async () => { await M.prepare(o.id,settings(),report); return true; });
    default: throw Error('Неизвестная операция');
  }
}
ipcMain.handle('larke:call',async (...args)=>{
 try{return await handleLarkeCall(...args)}catch(error){
  if(/fetch failed/i.test(error?.message||''))throw Error('Не удалось подключиться к серверу. Проверьте интернет, прокси или VPN и повторите попытку.');
  throw error;
 }
});

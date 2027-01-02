const {requestFetch}=require('./network');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Zip = require('adm-zip');
const {metadata:modMetadata}=require('./mod-metadata');
const BASE = path.basename(__dirname) === 'app' && path.basename(path.dirname(__dirname)) === 'resources' ? path.dirname(path.dirname(__dirname)) : __dirname;
const DEFAULT_ROOT = process.env.LARKE_DATA_DIR || path.join(BASE, 'data');
const LOCATION_FILE = path.join(process.env.LOCALAPPDATA || process.env.APPDATA || BASE, 'LarkeLauncher', 'install-location.json');
function loadRoot(){
 try{
  const value=JSON.parse(fs.readFileSync(LOCATION_FILE,'utf8')).root;
  if(typeof value==='string'&&path.isAbsolute(value))return path.resolve(value);
 }catch{}
 return DEFAULT_ROOT;
}
let ROOT = loadRoot();
let SHARED = path.join(ROOT, 'minecraft');
let INSTANCES = path.join(ROOT, 'instances');
function setRoot(next){
 if(typeof next!=='string'||!path.isAbsolute(next))throw Error('Выберите абсолютный путь к папке данных');
 const target=path.resolve(next), old=path.resolve(ROOT);
 if(target===old)return ROOT;
 if(target.startsWith(old+path.sep)||old.startsWith(target+path.sep))throw Error('Выберите отдельную папку, не вложенную в текущую');
 ensure(target);
 if(fs.existsSync(old)){
  for(const name of ['instances','minecraft','java','cache']){
   const from=path.join(old,name),to=path.join(target,name);
   if(fs.existsSync(from)&&!fs.existsSync(to))fs.cpSync(from,to,{recursive:true});
  }
  const oldSettings=path.join(old,'settings.json'),newSettings=path.join(target,'settings.json');
  if(fs.existsSync(oldSettings)&&!fs.existsSync(newSettings))fs.copyFileSync(oldSettings,newSettings);
 }
 ROOT=target;SHARED=path.join(ROOT,'minecraft');INSTANCES=path.join(ROOT,'instances');
 const record=JSON.stringify({root:ROOT},null,2),locationDir=path.dirname(LOCATION_FILE);
 ensure(locationDir);
 const temp=LOCATION_FILE+'.tmp';fs.writeFileSync(temp,record,'utf8');fs.renameSync(temp,LOCATION_FILE);
 return ROOT;
}
const API = 'https://api.modrinth.com/v2';
const headers = { 'User-Agent': 'LarkeLauncher/0.1.0 (desktop Minecraft launcher)' };
function ensure(p) { fs.mkdirSync(p, { recursive: true }); return p; }
function read(p, fallback) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; } }
function write(p, value) { ensure(path.dirname(p)); const t = p + '.tmp'; fs.writeFileSync(t, JSON.stringify(value, null, 2)); fs.renameSync(t, p); }
function safe(root, rel) {
  if (typeof rel !== 'string' || !rel || /[\\:\0]/.test(rel) || rel.split('/').some(x => !x || x === '.' || x === '..')) throw Error('Недопустимый путь');
  const p = path.resolve(root, rel);
  if (!p.startsWith(path.resolve(root) + path.sep)) throw Error('Недопустимый путь');
  return p;
}
async function request(url, opts = {}) {
  const r = await requestFetch(url, { ...opts, headers: { ...headers, ...opts.headers }, signal: opts.signal || AbortSignal.timeout(90000) });
  if (!r.ok) throw Error('HTTP ' + r.status + ' · ' + new URL(url).hostname);
  return r;
}
async function json(url, signal) { return (await request(url, {signal})).json(); }
async function download(url, dest, hashes = {}, signal) {
  if (new URL(url).protocol !== 'https:') throw Error('Требуется HTTPS');
  ensure(path.dirname(dest));
  const part = dest + '.part';
  try {
    if (process.platform === 'win32') {
      const {execFile} = require('child_process');
      const {promisify} = require('util');
      await promisify(execFile)('curl.exe', ['--fail','--location','--silent','--show-error','--proto','=https','--proto-redir','=https','--max-time','900','--max-filesize','536870912','--user-agent',headers['User-Agent'],'--output',part,url], {windowsHide:true,maxBuffer:1024*1024,signal});
    } else {
      const r = await request(url, {signal});
      const bytes = Buffer.from(await r.arrayBuffer());
      if (bytes.length > 512 * 1024 * 1024) throw Error('Файл слишком большой');
      fs.writeFileSync(part, bytes);
    }
    const algorithms = Object.keys(hashes).filter(a => hashes[a] && ['sha1','sha256','sha512','md5'].includes(a));
    const sums = algorithms.map(a => [a,crypto.createHash(a)]);
    for await (const chunk of fs.createReadStream(part)) for (const [,sum] of sums) sum.update(chunk);
    for (const [a,sum] of sums) if (sum.digest('hex') !== hashes[a].toLowerCase()) throw Error('Контрольная сумма не совпала');
    fs.renameSync(part,dest);
  } finally { fs.rmSync(part,{force:true}); }
}
function instanceDir(id) { if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Неверный ID'); return path.join(INSTANCES, id); }
function get(id) { const i = read(path.join(instanceDir(id), 'instance.json'), null); if (!i) throw Error('Сборка не найдена'); return i; }
function save(i) { write(path.join(instanceDir(i.id), 'instance.json'), i); return i; }
function list() { ensure(INSTANCES); return fs.readdirSync(INSTANCES).map(id => { try { return get(id); } catch { return null; } }).filter(Boolean).sort((a,b) => b.created.localeCompare(a.created)); }
function create(o) {
  const name = String(o.name || '').trim().slice(0, 80);
  const version = String(o.version || '');
  const loader = String(o.loader || 'vanilla').toLowerCase();
  if (!name || !/^[a-zA-Z0-9._+-]{1,48}$/.test(version) || !['vanilla','fabric','quilt','forge','neoforge'].includes(loader)) throw Error('Проверьте параметры сборки');
  const i = { id: crypto.randomUUID(), name, version, loader, loaderVersion: String(o.loaderVersion || ''), description: String(o.description || '').slice(0,300), icon: o.icon && /^https:\/\//.test(o.icon) ? o.icon : '', created: new Date().toISOString(), mods: [], files: [] };
  ensure(path.join(instanceDir(i.id), 'game')); return save(i);
}
function game(id) { return path.join(instanceDir(id), 'game'); }
function clone(id) {
  const i = get(id), copy = create({ ...i, name: i.name + ' — копия' });
  fs.cpSync(game(id), game(copy.id), { recursive: true });
  return save({ ...copy, mods: i.mods, files: i.files });
}
function remove(id) { get(id); fs.rmSync(instanceDir(id), { recursive: true, force: true }); }
async function search(o) {
  const facets = [['project_type:' + (o.type === 'mod' ? 'mod' : 'modpack')]];
  if (o.version) facets.push(['versions:' + o.version]);
  if (o.loader && o.loader !== 'vanilla') facets.push(['categories:' + o.loader]);
  if (o.category) facets.push(['categories:' + o.category]);
  const q = new URLSearchParams({ query: String(o.query || '').slice(0,100), facets: JSON.stringify(facets), limit: '30', index: ['relevance','downloads','updated'].includes(o.sort) ? o.sort : 'relevance' });
  return json(API + '/search?' + q);
}
async function versions(id, i, signal) {
  const q = new URLSearchParams();
  if (i && i.version) q.set('game_versions', JSON.stringify([i.version]));
  if (i && i.loader && i.loader !== 'vanilla') q.set('loaders', JSON.stringify([i.loader]));
  return json(API + '/project/' + encodeURIComponent(id) + '/version?' + q, signal);
}
function primary(v) { return v.files.find(f => f.primary) || v.files[0]; }
async function installMod(id, project, report) {
  const i = get(id);
  if (i.loader === 'vanilla') throw Error('Для модов создайте сборку с загрузчиком');
  const seen = new Set(), planned = [];
  async function visit(pid, vid) {
    if (seen.has(pid)) return; seen.add(pid);
    if (i.mods.some(m => m.projectId === pid && m.enabled !== false)) return;
    let v;
    if (vid) v = await json(API + '/version/' + encodeURIComponent(vid));
    else { const available = await versions(pid, i); v = available.find(x => x.version_type === 'release') || available[0]; }
    if (!v || !v.game_versions.includes(i.version) || !v.loaders.includes(i.loader)) throw Error('Нет совместимой версии для ' + pid);
    for (const dep of v.dependencies || []) if (dep.dependency_type === 'required') {
      let dp = dep.project_id;
      if (!dp && dep.version_id) dp = (await json(API + '/version/' + encodeURIComponent(dep.version_id))).project_id;
      if (dp) await visit(dp, dep.version_id);
    }
    planned.push(v);
  }
  await visit(project);
  // AppleSkin exposes its Mod Menu settings through Cloth Config.
  // Modrinth marks it optional, but without it Mod Menu logs a broken integration.
  if(project === 'EsAfCjCV' && i.loader === 'fabric') await visit('9s6osm5g');
  const added = [];
  let completed=0;
  for (const v of planned) {
    const existing = i.mods.find(m => m.projectId === v.project_id);
    if (existing && !existing.enabled) { toggleMod(id, existing.filename); Object.assign(existing, {enabled:true}); completed++; continue; }
    const f = primary(v); if (!f || !/^[^/\\:]+\.jar$/i.test(f.filename)) throw Error('Некорректный файл мода');
    report('Загрузка ' + f.filename,completed,planned.length);
    const dest = safe(path.join(game(id), 'mods'), f.filename);
    await download(f.url, dest, f.hashes);
    let projectInfo={};try{projectInfo=await json(API+'/project/'+encodeURIComponent(v.project_id))}catch{}
    const m = { icon:/^https:\/\//.test(projectInfo.icon_url||'')?projectInfo.icon_url:'', projectId: v.project_id, versionId: v.id, name: v.name, filename: f.filename, url: f.url, hashes: f.hashes, enabled: true };
    i.mods.push(m); save(i); added.push(m); completed++; report('Загрузка модов',completed,planned.length);
  }
  return added;
}
function toggleMod(id, filename) {
  const i = get(id), m = i.mods.find(x => x.filename === filename); if (!m) throw Error('Мод не найден');
  const base = safe(path.join(game(id), 'mods'), m.filename);
  fs.renameSync(m.enabled ? base : base + '.disabled', m.enabled ? base + '.disabled' : base);
  m.enabled = !m.enabled; return save(i);
}
function removeMod(id, filename) {
  const i = get(id), m = i.mods.find(x => x.filename === filename); if (!m) throw Error('Мод не найден');
  const base = safe(path.join(game(id), 'mods'), m.filename);
  fs.rmSync(m.enabled ? base : base + '.disabled', { force: true });
  i.mods = i.mods.filter(x => x !== m); return save(i);
}
function scanMods(id) {
  const i = get(id), dir = ensure(path.join(game(id), 'mods'));
  for (const f of fs.readdirSync(dir)) {
    const enabled = !f.endsWith('.disabled'), name = enabled ? f : f.slice(0,-9);
    if (name.endsWith('.jar') && !i.mods.some(m => m.filename === name)) i.mods.push({ filename: name, name, enabled });
  }
  i.mods = i.mods.filter(m => fs.existsSync(path.join(dir, m.filename + (m.enabled ? '' : '.disabled'))));
  for(const m of i.mods){
    if(m.metadataScanned)continue;
    const file=path.join(dir,m.filename+(m.enabled?'':'.disabled'));
    const meta=modMetadata(file);
    if(!m.projectId&&meta.name&&m.name===m.filename)m.name=meta.name;
    if(!m.icon&&meta.icon)m.icon=meta.icon;
    m.metadataScanned=true;
  }
  return save(i);
}
async function unpackPack(file, report, signal) {
  const zip = new Zip(file), index = JSON.parse(zip.readAsText('modrinth.index.json'));
  if (index.game !== 'minecraft' || !index.dependencies || !index.dependencies.minecraft) throw Error('Это не сборка Modrinth');
  const dep = index.dependencies, loader = ['fabric-loader','quilt-loader','neoforge','forge'].find(x => dep[x]);
  const i = create({ name: index.name, description: index.summary, version: dep.minecraft, loader: loader ? loader.replace('-loader','') : 'vanilla', loaderVersion: loader ? dep[loader] : '' });
  try {
    const entries = (index.files || []).filter(f => !f.env || f.env.client !== 'unsupported');
    let cursor = 0, completed = 0;
    const errors = [];
    async function worker() {
      while (cursor < entries.length && !errors.length && !signal?.aborted) {
        const f = entries[cursor++];
        try {
          const dest = safe(game(i.id), f.path);
          const url = (f.downloads || []).find(u => /^https:\/\//.test(u)); if (!url) throw Error('Нет ссылки на файл');
          await download(url, dest, f.hashes, signal); completed++;
          report('Загрузка сборки · ' + completed + ' / ' + entries.length, 15 + Math.floor(80 * completed / Math.max(1,entries.length)));
          i.files.push({ path:f.path, downloads:f.downloads, hashes:f.hashes, fileSize:f.fileSize });
          if (f.path.startsWith('mods/') && f.path.endsWith('.jar')) {
            const filename = path.basename(f.path); i.mods.push({ filename, name:filename, enabled:true, url, hashes:f.hashes });
          }
        } catch (e) { errors.push(e); }
      }
    }
    await Promise.all(Array.from({length:Math.min(6,entries.length)}, worker));
    if (signal?.aborted) throw Error('Загрузка отменена');
    if (errors.length) throw errors[0];
    for (const e of zip.getEntries()) {
      if (e.isDirectory) continue;
      const prefix = ['overrides/','client-overrides/'].find(p => e.entryName.startsWith(p)); if (!prefix) continue;
      const rel = e.entryName.slice(prefix.length), dest = safe(game(i.id), rel);
      if (e.header.size > 256 * 1024 * 1024) throw Error('Слишком большой файл в архиве');
      ensure(path.dirname(dest)); fs.writeFileSync(dest, e.getData());
    }
    save(i); return scanMods(i.id);
  } catch (e) { remove(i.id); throw e; }
}
async function installPack(project, report, signal, icon) {
  const vs = await versions(project, null, signal); const v = vs.find(x => x.version_type === 'release') || vs[0]; if (!v) throw Error('Нет версий сборки');
  const f = primary(v); if (!f) throw Error('Нет файла сборки');
  const tmp = path.join(ensure(path.join(ROOT, 'cache')), crypto.randomUUID() + '.mrpack');
  let timer;
  try { report('Подготовка к скачиванию', 0);
    timer=setInterval(()=>{try{report('Загрузка сборки',Math.min(14,Math.floor(fs.statSync(tmp+'.part').size/Math.max(1,f.size||1)*15)))}catch{}},400);
    await download(f.url, tmp, f.hashes, signal); clearInterval(timer); report('Распаковка сборки',15);
    const i = await unpackPack(tmp, report, signal);
    if (typeof icon === 'string' && icon.startsWith('https://')) { i.icon = icon; save(i); }
    return i; }
  finally { clearInterval(timer); fs.rmSync(tmp, { force: true }); }
}
function exportPack(id, dest) {
  const i = get(id), zip = new Zip(), files = [], known = new Set();
  for (const f of i.files || []) {
    if (!fs.existsSync(safe(game(id), f.path))) continue;
    const bytes = fs.readFileSync(safe(game(id), f.path));
    if (f.hashes && f.hashes.sha512 && crypto.createHash('sha512').update(bytes).digest('hex') === f.hashes.sha512) { files.push(f); known.add(f.path); }
  }
  for (const m of i.mods) {
    const rel = 'mods/' + m.filename;
    if (known.has(rel) || !m.enabled || !m.url || !m.hashes || !m.hashes.sha512) continue;
    files.push({ path: rel, downloads: [m.url], hashes: m.hashes, fileSize: fs.statSync(safe(game(id), rel)).size }); known.add(rel);
  }
  const deps = { minecraft: i.version };
  if (i.loader !== 'vanilla' && i.loaderVersion) deps[({fabric:'fabric-loader',quilt:'quilt-loader'})[i.loader] || i.loader] = i.loaderVersion;
  zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify({ formatVersion: 1, game: 'minecraft', versionId: '1.0.0', name: i.name, summary: i.description, files, dependencies: deps }, null, 2)));
  const base = game(id);
  function walk(dir, prefix) {
    for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
      if (e.isSymbolicLink()) continue;
      const rel = prefix ? prefix + '/' + e.name : e.name, full = path.join(dir,e.name);
      if (e.isDirectory()) { if (!['saves','logs','screenshots','crash-reports'].includes(rel)) walk(full,rel); }
      else if (!known.has(rel) && !rel.endsWith('.disabled')) zip.addFile('overrides/' + rel, fs.readFileSync(full));
    }
  }
  walk(base,''); zip.writeZip(dest);
}
module.exports = { get ROOT(){return ROOT}, get SHARED(){return SHARED}, get INSTANCES(){return INSTANCES}, DEFAULT_ROOT, LOCATION_FILE, setRoot, ensure, read, write, safe, request, json, download, instanceDir, get, save, list, create, game, clone, remove, search, versions, installMod, toggleMod, removeMod, scanMods, unpackPack, installPack, exportPack };

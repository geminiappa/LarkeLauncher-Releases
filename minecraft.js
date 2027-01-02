const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Zip = require('adm-zip');
const S = require('./service');
const { Version, launch, MinecraftFolder } = require('@xmcl/core');
const I = require('@xmcl/installer');
const agent = require('./curl-agent');
const { installAssets } = require('./assets');
const { installRuntime } = require('./runtime');
const {launchMemory,optimizeOptions}=require('./optimization');
let cachedManifest = null;
async function manifest() {
  if (!cachedManifest) cachedManifest = await S.json('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
  return cachedManifest;
}
async function retryNetwork(fn, attempts=2){
 let last;
 for(let n=0;n<attempts;n++){
  try{return await fn()}catch(e){last=e;if(n+1<attempts)await new Promise(r=>setTimeout(r,700))}
 }
 throw last;
}
async function resolveLoader(version, loader, requested) {
  if (loader === 'vanilla') return '';
  if (requested) {
    if (!/^[\w.+-]{1,80}$/.test(requested)) throw Error('Неверная версия загрузчика');
    return requested;
  }
  if (loader === 'fabric') {
    const a = await retryNetwork(()=>S.json('https://meta.fabricmc.net/v2/versions/loader/' + encodeURIComponent(version)));
    return (a.find(x => x.loader.stable) || a[0])?.loader.version || fail();
  }
  if (loader === 'quilt') {
    const a = await retryNetwork(()=>S.json('https://meta.quiltmc.org/v3/versions/loader/' + encodeURIComponent(version)));
    return (a.find(x => !x.loader.version.includes('beta')) || a[0])?.loader.version || fail();
  }
  const url = loader === 'forge' ? 'https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml' : 'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml';
  const xml = await (await retryNetwork(()=>S.request(url))).text();
  const all = [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map(x => x[1]);
  const prefix = loader === 'forge' ? version + '-' : version.replace(/^1\./, '') + '.';
  const candidates = all.filter(x => x.startsWith(prefix) && !/beta|alpha|rc/i.test(x));
  const result = candidates.at(-1); if (!result) return fail();
  return loader === 'forge' ? result.slice(prefix.length) : result;
}
function fail() { throw Error('Загрузчик для этой версии недоступен'); }
function findJava(dir) {
  if (!fs.existsSync(dir)) return '';
  for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
    const p = path.join(dir,e.name);
    if (e.isFile() && e.name.toLowerCase() === 'java.exe' && path.basename(dir).toLowerCase() === 'bin') return p;
    if (e.isDirectory()) { const r = findJava(p); if (r) return r; }
  }
  return '';
}
async function javaFor(major, settings, report, component) {
  if (settings.javaPath) {
    const j = await I.resolveJava(settings.javaPath);
    if (!j || j.majorVersion < major) throw Error('Укажите Java ' + major + ' или новее');
    return settings.javaPath;
  }
  const dir = path.join(S.ROOT, 'java', String(major));
  let exe = findJava(dir); if (exe) return exe;
  if (process.platform === 'win32' && process.arch === 'x64' && component) return installRuntime(major, component, report);
  report('Подготовка Java ' + major);
  const meta = await S.json('https://api.adoptium.net/v3/assets/latest/' + major + '/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse');
  const pkg = meta[0]?.binary?.package; if (!pkg) throw Error('Не найдена Java ' + major);
  const tmp = path.join(S.ensure(path.join(S.ROOT, 'cache')), crypto.randomUUID() + '.zip');
  const stage = dir + '.stage';
  try {
    await S.download(pkg.link, tmp, {sha256:pkg.checksum});
    const zip = new Zip(tmp);
    for (const e of zip.getEntries()) {
      if (e.isDirectory) continue;
      const out = S.safe(stage, e.entryName);
      S.ensure(path.dirname(out)); fs.writeFileSync(out, e.getData());
    }
    exe = findJava(stage); if (!exe) throw Error('Java отсутствует в архиве');
    const relative = path.relative(stage, exe);
    fs.rmSync(dir, {recursive:true,force:true}); fs.renameSync(stage, dir);
    return path.join(dir, relative);
  } finally { fs.rmSync(tmp,{force:true}); fs.rmSync(stage,{recursive:true,force:true}); }
}
async function prepare(id, settings, report) {
  const i = S.get(id), list = await manifest(), v = list.versions.find(x => x.id === i.version);
  if (!v) throw Error('Версия Minecraft отсутствует в манифесте');
  const meta = await S.json(v.url);
  const major = meta.javaVersion?.majorVersion || 8;
  const javaPath = await javaFor(major, settings, report, meta.javaVersion?.component);
  const folder = MinecraftFolder.from(S.SHARED);
  S.ensure(S.SHARED);
  report('Установка Minecraft ' + i.version);
  await I.installVersion(v, folder, {agent});
  let profile = i.version;
  if (i.loader !== 'vanilla') {
    const lv = await resolveLoader(i.version, i.loader, i.loaderVersion);
    if (!i.loaderVersion) { i.loaderVersion = lv; S.save(i); }
    report('Установка ' + i.loader + ' ' + lv);
    if (i.loader === 'fabric' || i.loader === 'quilt') {
      const url = i.loader === 'fabric'
        ? 'https://meta.fabricmc.net/v2/versions/loader/' + encodeURIComponent(i.version) + '/' + encodeURIComponent(lv) + '/profile/json'
        : 'https://meta.quiltmc.org/v3/versions/loader/' + encodeURIComponent(i.version) + '/' + encodeURIComponent(lv) + '/profile/json';
      const p = await S.json(url);
      if (!/^[\w.+-]+$/.test(p.id)) throw Error('Некорректный профиль');
      profile = p.id;
      const file = folder.getVersionJson(profile); S.ensure(path.dirname(file)); fs.writeFileSync(file, JSON.stringify(p));
    } else if (i.loader === 'forge') {
      profile = await I.installForge({mcversion:i.version, version:lv}, folder, {agent, java:javaPath, mavenHost:'https://maven.minecraftforge.net/'});
    } else {
      profile = await I.installNeoForged('neoforge', lv, folder, {java:javaPath, mavenHost:'https://maven.neoforged.net/releases/'});
    }
  }
  report('Загрузка библиотек и ресурсов');
  const resolved = await Version.parse(S.SHARED, profile);
  await I.installLibraries(resolved, {agent});
  if (process.platform === 'win32') await installAssets(resolved, report);
  else await I.installAssets(resolved, {agent});
  return {profile, javaPath, resolved};
}
async function ensureInjector(report) {
  const file=path.join(S.ROOT,'authlib','authlib-injector-1.2.8.jar');
  const sha='9c7f4343e6c82034958ffb48c14a2cb0c85928be7283103ce17da00c6d5a7b10';
  if(fs.existsSync(file)&&crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')===sha)return file;
  report('Загрузка authlib-injector');
  await S.download('https://github.com/yushijinhun/authlib-injector/releases/download/v1.2.8/authlib-injector-1.2.8.jar',file,{sha256:sha});
  return file;
}
async function launchGame(id, settings, p, injector, game, accountUrl, onExit, server) {
  const instance=S.get(id),memory=launchMemory(settings,instance);
  if(settings.autoOptimize!==false)optimizeOptions(S.game(id),instance.version,memory,instance.mods.filter(m=>m.enabled!==false).length);
  const process = await launch({
    gamePath:S.game(id), resourcePath:S.SHARED, javaPath:p.javaPath, version:p.resolved,
    gameProfile:{name:game.profile.name,id:game.profile.uuid}, accessToken:game.accessToken, userType:'mojang',
    extraJVMArgs:['-javaagent:'+injector+'='+accountUrl+'/yggdrasil',
      ...(settings.autoOptimize!==false?['-XX:+UseG1GC','-XX:+ParallelRefProcEnabled','-XX:MaxGCPauseMillis=100','-XX:+DisableExplicitGC']:[])],
    launcherName:'LarkeLauncher', launcherBrand:'LarkeLauncher',
    minMemory:Math.min(2048,Math.max(512,Math.floor(memory/2/256)*256)), maxMemory:memory,
    ...(server ? {server:{ip:server.split(':')[0],port:Number(server.split(':')[1]||25565)}} : {}),
    resolution:{width:settings.width || 1280,height:settings.height || 720}
  });
  process.stdout?.on('data', b => onExit({kind:'log', message:b.toString().slice(-3000)}));
  process.stderr?.on('data', b => onExit({kind:'log', message:b.toString().slice(-3000)}));
  process.on('close', code => onExit({kind:'gameClosed', code}));
  process.on('error', e => onExit({kind:'gameClosed', code:1, message:e.message}));
  return {pid:process.pid};
}
module.exports = { manifest, resolveLoader, prepare, ensureInjector, launchGame };

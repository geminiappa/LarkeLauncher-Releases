$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$target = Join-Path $root 'portable'
if (Test-Path -LiteralPath $target) { throw 'Папка portable уже существует. Выберите другое имя или сохраните её отдельно перед сборкой.' }
$dist = Join-Path $root 'node_modules\electron\dist'
if (!(Test-Path -LiteralPath (Join-Path $dist 'electron.exe'))) { throw 'Сначала установите Electron через node node_modules/electron/install.js' }
Copy-Item -LiteralPath $dist -Destination $target -Recurse
Rename-Item -LiteralPath (Join-Path $target 'electron.exe') -NewName 'LarkeLauncher.exe'
& node (Join-Path $root 'stamp.cjs') (Join-Path $target 'LarkeLauncher.exe')
if ($LASTEXITCODE -ne 0) { throw 'Не удалось установить иконку' }
$appDir = Join-Path $target 'resources\app'
New-Item -ItemType Directory -Path $appDir -Force | Out-Null
foreach ($name in @('main.js','preload.js','service.js','minecraft.js','curl-agent.js','assets.js','bulk.js','runtime.js','optimization.js','mod-metadata.js','larke-account.js','package.json','package-lock.json','ui')) {
  Copy-Item -LiteralPath (Join-Path $root $name) -Destination $appDir -Recurse
}
Push-Location $appDir
try {
  & npm.cmd ci --omit=dev --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'npm ci завершился с ошибкой' }
} finally { Pop-Location }
$accountDir = Join-Path $appDir 'account-server'
New-Item -ItemType Directory -Path $accountDir -Force | Out-Null
foreach ($name in @('server.js','store.js','profiles.js','yggdrasil.js','community.js','migrations','package.json','package-lock.json','public')) {
  Copy-Item -LiteralPath (Join-Path $root ('account-server\' + $name)) -Destination $accountDir -Recurse
}
& npm.cmd ci --prefix $accountDir --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Не удалось установить зависимости LarkeAccount' }
Write-Host "Готово: $target\LarkeLauncher.exe"

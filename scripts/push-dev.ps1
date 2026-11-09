# Push Code App to Surgicorp - Dev only.
# Testing/Prod: promote via solution / pipeline (do not pac code push there from this repo).

$ErrorActionPreference = "Stop"

$pacCandidates = @(
  "$env:LOCALAPPDATA\Microsoft\PowerAppsCli\Microsoft.PowerApps.CLI.1.50.1\tools\pac.exe",
  (Get-Command pac -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
)

$pac = $pacCandidates | Where-Object { $_ -and (Test-Path $_) -and $_ -notmatch '\\npm\\' } | Select-Object -First 1
if (-not $pac) {
  throw "No se encontró pac.exe de Power Platform CLI. Instálalo o actualiza la ruta en scripts/push-dev.ps1"
}

$devEnvId = "839302dd-fab3-ec48-bc3d-9bbd6ae09fee"
$configPath = Join-Path $PSScriptRoot "..\power.config.json"
$config = Get-Content $configPath -Raw | ConvertFrom-Json

if ($config.environmentId -ne $devEnvId) {
  throw "power.config.json.environmentId debe ser Dev ($devEnvId). Valor actual: $($config.environmentId)"
}

if ([string]::IsNullOrWhiteSpace($config.appId)) {
  throw "power.config.json.appId está vacío. Debe ser la Code App de Dev."
}

Write-Host "Seleccionando Surgicorp - Dev ($devEnvId)..."
& $pac env select --environment $devEnvId
if ($LASTEXITCODE -ne 0) { throw "pac env select falló" }

Write-Host "Build..."
npm run build
if ($LASTEXITCODE -ne 0) { throw "npm run build falló" }

Write-Host "Push a Dev (appId=$($config.appId))..."
& $pac code push
if ($LASTEXITCODE -ne 0) { throw "pac code push falló" }

Write-Host "Listo. Play Dev: https://apps.powerapps.com/play/e/$devEnvId/a/$($config.appId)"

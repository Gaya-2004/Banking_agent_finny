# share_local.ps1 - run Finny on this laptop and share it through two trycloudflare links.
#
# Starts, each in its own window:  backend (port 3001), ADK agent (port 8002),
# Expo web / Metro (port 8081).  Then opens a Cloudflare quick tunnel in front of the
# backend and another in front of the web app, and prints the two public links.
# The links are random, change on every run, and die when you press Enter here.
#
# Needs cloudflared.exe on PATH or in %USERPROFILE%\tools\ (no install / admin needed):
#   https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
#
# Usage (from the repo root, normal PowerShell):   .\share_local.ps1

param(
  [string]$Cloudflared = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $Cloudflared) {
  $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($cmd) { $Cloudflared = $cmd.Source }
  else { $Cloudflared = Join-Path $env:USERPROFILE "tools\cloudflared.exe" }
}
if (-not (Test-Path $Cloudflared)) {
  throw "cloudflared not found at $Cloudflared - download it from https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe into $env:USERPROFILE\tools\"
}

$logDir = Join-Path $env:TEMP "finny-share"
New-Item -ItemType Directory -Force $logDir | Out-Null

function Wait-Http($url, $seconds, $label) {
  for ($i = 0; $i -lt $seconds; $i++) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 $url
      if ($r.StatusCode -eq 200) { return $true }
    } catch { }
    Start-Sleep -Seconds 1
  }
  Write-Warning "$label did not answer at $url within $seconds s - check its window"
  return $false
}

# Opens a quick tunnel to a local port and returns @{ Url; Process }.
function Start-Tunnel($port, $name) {
  $log = Join-Path $logDir "$name.log"
  if (Test-Path $log) { Remove-Item $log -Force }
  $p = Start-Process -FilePath $Cloudflared `
    -ArgumentList "tunnel", "--url", "http://localhost:$port", "--no-autoupdate" `
    -RedirectStandardError $log -NoNewWindow -PassThru
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $log) {
      $m = Select-String -Path $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -First 1
      if ($m) { return @{ Url = $m.Matches[0].Value; Process = $p } }
    }
  }
  throw "No trycloudflare link for port $port after 60 s - see $log"
}

Write-Host "Starting backend (port 3001) ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; npm start"

Write-Host "Starting ADK agent (port 8002) ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\adk'; python -m uvicorn main:app --host 127.0.0.1 --port 8002"

$backend = Start-Tunnel 3001 "backend"
Write-Host "Backend link : $($backend.Url)"
Wait-Http "http://localhost:3001/health" 60 "backend" | Out-Null

# The web bundle inlines EXPO_PUBLIC_BACKEND_URL at build time, so Metro must start
# AFTER the backend link is known. Setting it in the environment overrides frontend\.env.
Write-Host "Starting Expo web (port 8081) with backend = $($backend.Url) ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; `$env:EXPO_PUBLIC_BACKEND_URL='$($backend.Url)'; npx expo start --offline --clear --port 8081"

$web = Start-Tunnel 8081 "web"
Wait-Http "http://localhost:8081/status" 180 "Metro" | Out-Null

Write-Host ""
Write-Host "==============================================================="
Write-Host "  Share this link :  $($web.Url)"
Write-Host "  Backend link    :  $($backend.Url)"
Write-Host "==============================================================="
Write-Host "First open takes about a minute while Metro builds the web bundle."
Write-Host "Anyone with the link can use the app while this window stays open."
Write-Host ""
Read-Host "Press Enter to close both tunnels (the backend, ADK and Metro windows stay open)"

foreach ($t in @($web, $backend)) {
  try { Stop-Process -Id $t.Process.Id -Force -ErrorAction SilentlyContinue } catch { }
}
Write-Host "Tunnels closed."

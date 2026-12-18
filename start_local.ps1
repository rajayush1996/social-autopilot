$ErrorActionPreference = 'Stop'

$RootDir = $PSScriptRoot
$BackendDir = Join-Path $RootDir 'backend'
$FrontendDir = Join-Path $RootDir 'frontend'

Write-Host "Starting OmniSync Local Development Environment..." -ForegroundColor Cyan

# Terminal 1: Dev DB (:5433) & Redis (:6380) SSH Tunnel
Start-Process powershell -ArgumentList @(
  '-NoExit',
  '-Command',
  "Set-Location '$BackendDir'; Write-Host 'Terminal 1: DB & Redis Tunnel' -ForegroundColor Yellow; npm run tunnel:dev"
)

Start-Sleep -Seconds 2

# Terminal 2: Express Backend (:5000)
Start-Process powershell -ArgumentList @(
  '-NoExit',
  '-Command',
  "Set-Location '$BackendDir'; Write-Host 'Terminal 2: Backend Server (http://localhost:5000)' -ForegroundColor Green; npm run dev"
)

# Terminal 3: Next.js Frontend (:3000)
Start-Process powershell -ArgumentList @(
  '-NoExit',
  '-Command',
  "Set-Location '$FrontendDir'; Write-Host 'Terminal 3: Frontend App (http://localhost:3000)' -ForegroundColor Cyan; npm run dev"
)

Write-Host "Launched 3 PowerShell windows: Tunnel, Backend (:5000), Frontend (:3000)." -ForegroundColor Green

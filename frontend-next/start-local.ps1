# Start Smoothie's original frontend, Next.js trial and FastAPI together.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$vite = Join-Path $root 'frontend'
$next = $PSScriptRoot
$python = Join-Path $backend '.venv\Scripts\python.exe'
$logDir = Join-Path $next '.local-logs'
$ports = @(3000, 5173, 8010)

function Invoke-Checked([string]$Directory, [string]$Command, [string[]]$Arguments) {
    Push-Location -LiteralPath $Directory
    try {
        & $Command @Arguments
        if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE in $Directory" }
    } finally { Pop-Location }
}

function Wait-Http([string]$Url, [string]$Name) {
    $deadline = (Get-Date).AddSeconds(120)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
            if ($response.StatusCode -eq 200) { Write-Host "$Name ready: $Url"; return }
        } catch { Start-Sleep -Seconds 2 }
    }
    throw "$Name did not become ready. See $logDir for server logs."
}

if (-not (Test-Path -LiteralPath (Join-Path $backend '.env'))) { throw 'Create backend/.env before starting the project.' }
Get-Command pnpm -ErrorAction Stop | Out-Null
if (-not (Test-Path -LiteralPath $python)) { Invoke-Checked $backend 'python' @('-m', 'venv', '.venv') }

# Install before clearing ports; a failed network download cannot stop existing servers.
Invoke-Checked $backend $python @('-m', 'pip', 'install', '-r', 'requirements.txt')
Invoke-Checked $vite 'pnpm' @('install', '--lockfile=false')
Invoke-Checked $next 'pnpm' @('install')

# Stop only processes currently listening on Smoothie's three development ports.
$listeners = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in $ports })
foreach ($ownerId in ($listeners.OwningProcess | Sort-Object -Unique)) {
    if ($ownerId -le 4) { throw "Refusing to stop system process $ownerId" }
    $process = Get-Process -Id $ownerId -ErrorAction SilentlyContinue
    if ($process) { Write-Host "Stopping $($process.ProcessName) (PID $ownerId) on a Smoothie port"; Stop-Process -Id $ownerId -Force }
}
Start-Sleep -Seconds 1
$remaining = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in $ports })
if ($remaining.Count) { throw "Smoothie ports still occupied: $($remaining.LocalPort -join ', ')" }

Invoke-Checked $backend $python @('-m', 'alembic', 'upgrade', 'head')
Invoke-Checked $backend $python @('-m', 'app.seed.seed')
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','app.main:app','--reload','--host','127.0.0.1','--port','8010') -WorkingDirectory $backend -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'backend.log') -RedirectStandardError (Join-Path $logDir 'backend.err.log')
Wait-Http 'http://127.0.0.1:8010/api/health' 'FastAPI'
Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c','pnpm run dev --strictPort') -WorkingDirectory $vite -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'vite.log') -RedirectStandardError (Join-Path $logDir 'vite.err.log')
Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c','pnpm run dev') -WorkingDirectory $next -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'next.log') -RedirectStandardError (Join-Path $logDir 'next.err.log')
Wait-Http 'http://localhost:5173' 'Vite'
Wait-Http 'http://localhost:3000' 'Next.js'
Wait-Http 'http://localhost:5173/api/health' 'Vite API proxy'
Wait-Http 'http://localhost:3000/api/health' 'Next.js API proxy'
Write-Host "All three services are running. Logs: $logDir"

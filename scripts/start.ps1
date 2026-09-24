param([switch]$Background)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$postgres = if ($env:POSTGRES_HOME) { $env:POSTGRES_HOME } else { 'C:\Program Files\PostgreSQL\17' }
$env:PATH = "$postgres\bin;$env:PATH"
if (-not (Test-Path "$root\back\.env")) { throw 'Preencha back/.env usando back/.env.example como referencia.' }
if (-not (Test-Path "$root\back\build\edustream.exe")) { throw 'Execute scripts/build.ps1 primeiro.' }
if ($Background) {
 $pidFile = Join-Path $root 'back/runtime/server.pid'
 if (Test-Path $pidFile) {
  $existing = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
  if ($existing -and $existing.Path -eq (Join-Path $root 'back/build/edustream.exe')) {
   Write-Host "EduStream ja esta em execucao (PID $($existing.Id)): http://localhost:8080"
   return
  }
 }
 $p = Start-Process -FilePath "$root\back\build\edustream.exe" -WorkingDirectory "$root\back" -WindowStyle Hidden -RedirectStandardOutput "$root\back\runtime\server.log" -RedirectStandardError "$root\back\runtime\server-error.log" -PassThru
 Start-Sleep -Milliseconds 600
 if ($p.HasExited) { throw 'Servidor nao iniciou. Consulte back/runtime/server-error.log.' }
 $p.Id | Set-Content "$root\back\runtime\server.pid"
 Write-Host "EduStream iniciado (PID $($p.Id)): http://localhost:8080"
} else { Push-Location "$root\back"; try { & .\build\edustream.exe } finally { Pop-Location } }

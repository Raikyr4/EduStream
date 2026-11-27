# Starts the Aplicacao EduStream Transmissor on the professor's computer.
# It opens http://localhost:8090/transmissor.html; the professor starts/ends the
# lesson there and the local GStreamer pipeline sends the stream to the server.
param([switch]$Background, [string]$Server)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$exe = Join-Path $root 'transmissor\build\edustream-transmissor.exe'
if (-not (Test-Path $exe)) { throw 'Execute scripts/build.ps1 primeiro.' }
if ($Server) { $env:EDUSTREAM_SERVER = $Server }
New-Item -ItemType Directory -Force "$root\transmissor\runtime" | Out-Null
if ($Background) {
 $pidFile = Join-Path $root 'transmissor/runtime/transmissor.pid'
 if (Test-Path $pidFile) {
  $existing = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
  if ($existing -and $existing.Path -eq $exe) { Write-Host "Transmissor ja esta em execucao (PID $($existing.Id)): http://localhost:8090"; return }
 }
 $p = Start-Process -FilePath $exe -WorkingDirectory "$root\transmissor" -WindowStyle Hidden -RedirectStandardOutput "$root\transmissor\runtime\transmissor.log" -RedirectStandardError "$root\transmissor\runtime\transmissor-error.log" -PassThru
 Start-Sleep -Milliseconds 600
 if ($p.HasExited) { throw 'Transmissor nao iniciou. Consulte transmissor/runtime/transmissor-error.log.' }
 $p.Id | Set-Content "$root\transmissor\runtime\transmissor.pid"
 Write-Host "EduStream Transmissor iniciado (PID $($p.Id)): http://localhost:8090"
} else { Push-Location "$root\transmissor"; try { & $exe } finally { Pop-Location } }

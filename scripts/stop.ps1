$root = Split-Path $PSScriptRoot -Parent
$pidFile = Join-Path $root 'back/runtime/server.pid'
if (Test-Path $pidFile) {
 $serverProcess = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
 if ($serverProcess -and $serverProcess.Path -eq (Join-Path $root 'back/build/edustream.exe')) { Stop-Process -Id $serverProcess.Id; Write-Host 'EduStream encerrado.' }
 Remove-Item -LiteralPath $pidFile
}

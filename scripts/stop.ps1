# Stops the processes started with -Background (server and/or transmitter).
$root = Split-Path $PSScriptRoot -Parent
foreach ($item in @(@('back/runtime/server.pid', 'back\build\edustream.exe', 'Servidor EduStream'), @('transmissor/runtime/transmissor.pid', 'transmissor\build\edustream-transmissor.exe', 'EduStream Transmissor'))) {
 $pidFile = Join-Path $root $item[0]
 if (Test-Path $pidFile) {
  $process = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
  if ($process -and $process.Path -eq (Join-Path $root $item[1])) { Stop-Process -Id $process.Id; Write-Host "$($item[2]) encerrado." }
  Remove-Item -LiteralPath $pidFile
 }
}

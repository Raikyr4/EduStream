# Dependencies stay inside this project; no global compiler/GStreamer changes.
# An official GStreamer installation (C:\Program Files\gstreamer) is reused when present.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
 New-Item -ItemType Directory -Force .tools | Out-Null
 $version = '20260922'
 if (-not (Test-Path ".tools/llvm-mingw-$version-ucrt-x86_64/bin/clang++.exe")) {
  & curl.exe -L --fail --show-error "https://github.com/mstorsjo/llvm-mingw/releases/download/$version/llvm-mingw-$version-ucrt-x86_64.zip" -o .tools/llvm.zip
  if ($LASTEXITCODE -ne 0) { throw 'Falha no download do compilador.' }
  & tar.exe -xf .tools/llvm.zip -C .tools
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao extrair compilador.' }
 }
 $gst = @('C:/Program Files/gstreamer/1.0/msvc_x86_64/bin', 'C:/Program Files/gstreamer/1.0/mingw_x86_64/bin') | Where-Object { Test-Path "$_/gst-launch-1.0.exe" } | Select-Object -First 1
 if (-not $gst) {
  if (-not (Test-Path '.tools/gstreamer/bin/gst-launch-1.0.exe')) {
   & python -m pip install --target .tools/gst-python 'gstreamer-bundle==1.28.7'
   if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar GStreamer local.' }
   New-Item -ItemType Directory -Force .tools/gstreamer/bin,.tools/gstreamer/lib/gstreamer-1.0,.tools/gstreamer/libexec/gstreamer-1.0 | Out-Null
   Get-ChildItem .tools/gst-python -Directory -Filter 'gstreamer_*' | ForEach-Object {
    if(Test-Path "$($_.FullName)/bin") { Copy-Item "$($_.FullName)/bin/*" .tools/gstreamer/bin -Recurse -Force }
    if(Test-Path "$($_.FullName)/lib/gstreamer-1.0") { Copy-Item "$($_.FullName)/lib/gstreamer-1.0/*" .tools/gstreamer/lib/gstreamer-1.0 -Recurse -Force }
    if(Test-Path "$($_.FullName)/libexec") { Copy-Item "$($_.FullName)/libexec/*" .tools/gstreamer/libexec -Recurse -Force }
   }
  }
  $gst = "$($root.Replace('\','/'))/.tools/gstreamer/bin"
 }
 Write-Host "GStreamer: $gst"
 if (-not (Test-Path back/.env)) {
  $secret = Read-Host 'Senha do PostgreSQL (usuario postgres)' -AsSecureString
  $credential = New-Object System.Net.NetworkCredential('', $secret)
  $config = "PGHOST=127.0.0.1`nPGPORT=5432`nPGDATABASE=postgres`nPGUSER=postgres`nPGPASSWORD=$($credential.Password)`nPORT=8080`nHOST=0.0.0.0`nSRT_PORT=9000`nSRT_PORTS=10`nGSTREAMER_BIN=$gst`n"
  [IO.File]::WriteAllText((Join-Path $root 'back/.env'), $config)
 }
 if (-not (Test-Path transmissor/.env)) {
  $config = "EDUSTREAM_SERVER=http://127.0.0.1:8080`nTRANSMITTER_PORT=8090`nTRANSMITTER_OPEN_BROWSER=true`nGSTREAMER_BIN=$gst`n"
  [IO.File]::WriteAllText((Join-Path $root 'transmissor/.env'), $config)
 }
 Write-Host 'Ambiente preparado. Execute .\scripts\build.ps1'
} finally { Pop-Location }

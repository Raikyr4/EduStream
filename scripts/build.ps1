$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$postgres = if ($env:POSTGRES_HOME) { $env:POSTGRES_HOME } else { 'C:\Program Files\PostgreSQL\17' }
Push-Location $root
try {
 $compiler = Get-ChildItem -Path "$root\.tools\llvm-mingw-*\bin\clang++.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
 if (-not $compiler) { throw 'Execute scripts/setup.ps1 para instalar o compilador local.' }
 New-Item -ItemType Directory -Force back/build | Out-Null
 & $compiler.FullName -std=c++17 -O2 -static -Iback/vendor "-I$postgres/include" back/src/main.cpp "$postgres/lib/libpq.lib" -lws2_32 -lcrypt32 -lbcrypt -o back/build/edustream.exe
 if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o backend.' }
 Push-Location front
 try { & npm.cmd ci; if ($LASTEXITCODE -ne 0) { throw 'Falha no npm ci.' }; & npm.cmd run build; if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o frontend.' } } finally { Pop-Location }
 Write-Host 'Build concluido. Execute .\scripts\start.ps1'
} finally { Pop-Location }

$ErrorActionPreference='Stop'
$root = Join-Path $PSScriptRoot '..\tools'
New-Item -ItemType Directory -Path $root -Force | Out-Null
$bin='C:\msys64\mingw64\bin'
foreach ($app in 'ffmpeg.exe','ffprobe.exe') {
 $p=Join-Path $bin $app
 Copy-Item -LiteralPath $p -Destination $root
 foreach ($entry in (& 'C:\msys64\usr\bin\ldd.exe' $p)){
   if ($entry -match '=> /mingw64/bin/([^/\\ ]+\.dll) ') {
    Copy-Item -LiteralPath (Join-Path $bin $Matches[1]) -Destination $root
   }
 }
}
& (Join-Path $root 'ffmpeg.exe') -version | Select-Object -First 1
& (Join-Path $root 'ffprobe.exe') -version | Select-Object -First 1
Get-ChildItem $root | Measure-Object -Property Length -Sum

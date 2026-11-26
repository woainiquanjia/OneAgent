$ErrorActionPreference = 'Stop'
$src = 'D:\aigant\evopanel\dist\index.html'
$dst = 'D:\aigant-userdata\evopanel\web-update\index.html'
if (-not (Test-Path -LiteralPath $src)) { throw "Missing build output: $src" }
$need = (-not (Test-Path -LiteralPath $dst)) -or ((Get-FileHash -LiteralPath $src).Hash -ne (Get-FileHash -LiteralPath $dst).Hash)
if ($need) {
  Remove-Item -LiteralPath (Join-Path $env:TEMP 'aigant-sync-desktop-ui.lock') -Force -ErrorAction SilentlyContinue
  & 'D:\aigant\sync-desktop-ui.ps1' -SkipBuild
} else {
  Write-Output 'Already synchronized'
}
$h1 = (Get-FileHash -LiteralPath $src).Hash
$h2 = (Get-FileHash -LiteralPath $dst).Hash
Write-Output "dist index:   $h1"
Write-Output "web-update:   $h2"
if ($h1 -ne $h2) { throw 'Publish verification failed: index hash mismatch' }
$entry = Get-Content -LiteralPath $dst -Raw
if ($entry -match 'assets/main-([A-Za-z0-9_-]+)\.js') {
  $mainName = $Matches[0]
  Write-Output "entry bundle: $mainName"
  $mainPath = Join-Path 'D:\aigant-userdata\evopanel\web-update' $mainName
  $js = Get-Content -LiteralPath $mainPath -Raw
  foreach ($marker in @('throwOnError', 'uploadedPath', 'image_attachment')) {
    Write-Output ("marker {0}: {1}" -f $marker, $js.Contains($marker))
  }
} else {
  throw 'Cannot locate main bundle in published index.html'
}
Write-Output 'PUBLISH_OK'

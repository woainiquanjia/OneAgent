param([switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
# Single-instance guard: publishing must not run twice concurrently (WebView2
# keeps loaded assets open; a second writer hits "file in use").
$lockFile = Join-Path $env:TEMP 'aigant-sync-desktop-ui.lock'
if (Test-Path -LiteralPath $lockFile) {
  throw 'Another Aigant UI sync is already running. Wait for it to finish, then retry.'
}
New-Item -ItemType File -Path $lockFile -Force | Out-Null
try {
$projectRoot = $PSScriptRoot
$panel = Join-Path $projectRoot 'evopanel'
$source = Join-Path $panel 'dist'
$destination = 'D:\aigant-userdata\evopanel\web-update'
if (-not $SkipBuild) {
  Push-Location $panel
  try {
    & node 'D:\aigant-build-tools\node_modules\npm\bin\npm-cli.js' run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed; existing desktop UI was not changed.' }
  } finally { Pop-Location }
}
if (!(Test-Path (Join-Path $source 'index.html'))) { throw 'Missing built index.html' }
$assets = @(Get-ChildItem -LiteralPath $source -Recurse -File)
if ($assets.Count -lt 2) { throw 'Incomplete frontend build' }
New-Item -ItemType Directory -Path $destination -Force | Out-Null
function Copy-WithRetry {
  param([string]$From, [string]$To, [int]$Retries = 5)
  for ($attempt = 1; $attempt -le $Retries; $attempt += 1) {
    try {
      Copy-Item -LiteralPath $From -Destination $To -Force -ErrorAction Stop
      return
    } catch {
      if ($attempt -eq $Retries) { throw }
      Start-Sleep -Milliseconds (1000 * [Math]::Pow(2, $attempt - 1))
    }
  }
}
# Publish hashed assets first; the entry document is switched only after verification.
foreach ($asset in $assets) {
  $relative = $asset.FullName.Substring($source.Length + 1)
  if ($relative -eq 'index.html') { continue }
  $target = Join-Path $destination $relative
  New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
  # WebView2 may keep an unchanged hashed asset open while Aigant is running.
  # Avoid rewriting identical files so publishing does not require killing the app.
  if ((Test-Path -LiteralPath $target) -and ((Get-FileHash -LiteralPath $asset.FullName).Hash -eq (Get-FileHash -LiteralPath $target).Hash)) { continue }
  Copy-WithRetry -From $asset.FullName -To $target
  if ((Get-FileHash -LiteralPath $asset.FullName).Hash -ne (Get-FileHash -LiteralPath $target).Hash) { throw "Asset verification failed: $relative" }
}
$entry = Join-Path $destination 'index.html'
if (Test-Path $entry) { Copy-WithRetry -From $entry -To (Join-Path $destination 'index.previous.html') }
Copy-WithRetry -From (Join-Path $source 'index.html') -To $entry
if ((Get-FileHash -LiteralPath (Join-Path $source 'index.html')).Hash -ne (Get-FileHash -LiteralPath $entry).Hash) { throw 'Entry verification failed' }
@{ syncedAt = (Get-Date).ToUniversalTime().ToString('o'); source = $source; files = $assets.Count; indexSha256 = (Get-FileHash -LiteralPath $entry).Hash } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $destination 'aigant-build.json') -Encoding UTF8
Write-Output "Aigant UI synchronized and verified: $($assets.Count) files. Reopen Aigant to load the new UI."
} finally {
  Remove-Item -LiteralPath $lockFile -Force -ErrorAction SilentlyContinue
}
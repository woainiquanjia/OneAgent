$ErrorActionPreference = 'Stop'
$root = 'D:\aigant-userdata\evopanel\web-update'
$html = Get-Content -LiteralPath (Join-Path $root 'index.html') -Raw
$names = [System.Collections.Generic.HashSet[string]]::new()
foreach ($m in [regex]::Matches($html, 'assets/[A-Za-z0-9_.-]+\.js')) { [void]$names.Add($m.Value) }
$queue = [System.Collections.Generic.Queue[string]]::new()
foreach ($n in $names) { $queue.Enqueue($n) }
$markers = @('throwOnError', 'uploadedPath', 'image_attachment', 'optimisticUserAttachments', 'restored draft and attachments')
$found = @{}
while ($queue.Count -gt 0) {
  $rel = $queue.Dequeue()
  $path = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $path)) { throw "Missing referenced chunk: $rel" }
  $c = Get-Content -LiteralPath $path -Raw
  foreach ($marker in $markers) {
    if ($c.Contains($marker)) { $found[$marker] = $rel }
  }
  foreach ($m in [regex]::Matches($c, 'assets/[A-Za-z0-9_.-]+\.js')) {
    if ($names.Add($m.Value)) { $queue.Enqueue($m.Value) }
  }
}
Write-Output "reachable chunks checked: $($names.Count)"
foreach ($marker in $markers) {
  if ($found.ContainsKey($marker)) { Write-Output "OK $marker -> $($found[$marker])" } else { Write-Output "MISS $marker" }
}
if ($found.Count -ne $markers.Count) { throw 'Published live bundle graph does not contain all fix markers' }
Write-Output 'LIVE_BUNDLE_FIX_OK'

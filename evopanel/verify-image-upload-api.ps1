$ErrorActionPreference = 'Stop'
$base = 'http://127.0.0.1:8070'
$tid = '396ce412-3cfe-4b0d-96f6-bce8510cdc3b'
$png = [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
$tmp = Join-Path $env:TEMP 'oneagent-image-upload-smoke.png'
[IO.File]::WriteAllBytes($tmp, $png)
Add-Type -AssemblyName System.Net.Http
$client = [System.Net.Http.HttpClient]::new()
try {
  $form = [System.Net.Http.MultipartFormDataContent]::new()
  $bytes = [System.Net.Http.ByteArrayContent]::new($png)
  $bytes.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('image/png')
  $form.Add($bytes, 'files', 'oneagent-image-upload-smoke.png')
  $resp = $client.PostAsync("$base/api/threads/$tid/uploads", $form).GetAwaiter().GetResult()
  $body = $resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  Write-Output "upload status: $([int]$resp.StatusCode)"
  Write-Output "upload body: $body"
  if (-not $resp.IsSuccessStatusCode) { throw 'Upload smoke test failed' }
  $json = $body | ConvertFrom-Json
  if ($json.files.Count -ne 1) { throw 'Unexpected upload result count' }
  $path = [string]$json.files[0].path
  if (-not (Test-Path -LiteralPath $path)) { throw "Uploaded file missing on disk: $path" }
  $onDisk = [IO.File]::ReadAllBytes($path)
  if ($onDisk.Length -ne $png.Length) { throw 'Uploaded bytes differ from source' }
  Write-Output "durable path readable: $path ($($onDisk.Length) bytes)"
  $encoded = [uri]::EscapeDataString($path)
  $fileResp = $client.GetAsync("$base/api/workspaces/serve-file?path=$encoded&thread_id=$tid").GetAwaiter().GetResult()
  $served = $fileResp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
  Write-Output "preview status: $([int]$fileResp.StatusCode), bytes: $($served.Length)"
  if (-not $fileResp.IsSuccessStatusCode -or $served.Length -ne $png.Length) { throw 'Preview read failed' }
  $del = $client.DeleteAsync("$base/api/threads/$tid/uploads/oneagent-image-upload-smoke.png").GetAwaiter().GetResult()
  Write-Output "cleanup status: $([int]$del.StatusCode)"
  Write-Output 'UPLOAD_API_SMOKE_OK'
} finally {
  $client.Dispose()
  Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
}

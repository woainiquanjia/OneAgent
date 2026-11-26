$ErrorActionPreference='Stop'
$env:EVOFLOW_CONFIG_DIR='D:\aigant-userdata'
$env:EVOFLOW_PROFILE='aigant'
$env:EVOPANEL_BACKEND_PORT='8070'
$env:EVOPANEL_BACKEND_PORT_MIN='8070'
$env:EVOPANEL_BACKEND_PORT_MAX='8110'
$buildExe='D:\aigant-build-tools\cargo-target\debug\aigant.exe'
$exe=Join-Path (Split-Path -Parent $buildExe) 'OneAgent.exe'
if (!(Test-Path -LiteralPath $buildExe)) { throw 'OneAgent desktop build is missing.' }
if (!(Test-Path -LiteralPath $exe) -or (Get-Item -LiteralPath $exe).LastWriteTimeUtc -lt (Get-Item -LiteralPath $buildExe).LastWriteTimeUtc) {
    Copy-Item -LiteralPath $buildExe -Destination $exe -Force
}
$stagedUi='D:\aigant-build-tools\autostart-frontend-stage'
$webUi='D:\aigant-userdata\evopanel\web-update'
$stagedMarker=Join-Path $stagedUi '.autostart-ui-applied'
if ((Test-Path -LiteralPath $stagedUi -PathType Container) -and -not (Test-Path -LiteralPath $stagedMarker) -and -not (Get-Process -Name OneAgent -ErrorAction SilentlyContinue)) {
    & robocopy $stagedUi $webUi /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw 'OneAgent 界面更新失败，请检查文件权限。' }
    [IO.File]::WriteAllText($stagedMarker, 'applied')
}
$packagedBackend = 'D:\aigant\backend\dist\oneagnet-autostart\oneagnet-gateway.exe'
if (!(Test-Path -LiteralPath $packagedBackend -PathType Leaf)) { throw 'Oneagnet 后端程序缺失，请检查安装文件。' }
$env:EVOPANEL_BACKEND_EXE_PATH=$packagedBackend
$env:EVOFLOW_BACKEND_DIR='D:\aigant\backend'
$env:EVOPANEL_APP_SERVER_PYTHON='D:\aigant\backend\.venv\Scripts\python.exe'
$bundledNode=Join-Path $PSScriptRoot 'evopanel\kws-sidecar\runtime\node.exe'
if (Test-Path -LiteralPath $bundledNode -PathType Leaf) {
    $env:EVOFLOW_NODE_COMMAND=$bundledNode
}
# WebView2 运行时放行自动播放：开机提示音/语音在无用户手势时也能播放
# （与 tauri.conf.json 的 additionalBrowserArgs 等效，但无需重新编译 Rust）。
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--autoplay-policy=no-user-gesture-required'
if (!(Test-Path $exe)) { throw 'Aigant desktop executable is missing.' }
Start-Process -FilePath $exe -WorkingDirectory $PSScriptRoot

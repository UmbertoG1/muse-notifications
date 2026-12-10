$dir = "C:\Users\Umberto\muse-notifications"
$pidFile = Join-Path $dir "server.pid"
if (Test-Path $pidFile) {
  $srvPid = Get-Content $pidFile
  Stop-Process -Id $srvPid -ErrorAction SilentlyContinue
  Remove-Item $pidFile
  Write-Output "Servidor de status parado."
} else {
  Write-Output "Servidor nao estava rodando (sem server.pid)."
}

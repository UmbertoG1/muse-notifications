$dir = "C:\Users\Umberto\muse-notifications"
$py = Join-Path $dir "muse_status_server.py"
$log = Join-Path $dir "server.log"
$err = Join-Path $dir "server-error.log"
Start-Process -FilePath "python" -ArgumentList "`"$py`"" -WorkingDirectory $dir -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $err
Write-Output "Servidor de status iniciado (porta 8767)."

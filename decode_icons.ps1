$base = 'C:\Users\Umberto\muse-notifications\extension'
@('icons\icon16', 'icons\icon32', 'icons\icon48', 'icons\icon128', 'mascote') | ForEach-Object {
  $png = "$base\$_" + '.png'
  $b64 = "$base\$_" + '.b64'
  [IO.File]::WriteAllBytes($png, [Convert]::FromBase64String([IO.File]::ReadAllText($b64)))
  Remove-Item $b64
  Write-Output "$_ = $((Get-Item $png).Length) bytes"
}

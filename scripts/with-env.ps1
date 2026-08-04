# Charge .env.local dans l'environnement du processus courant, puis exécute la commande passée.
# Usage : powershell -File scripts/with-env.ps1 supabase db push
# Évite d'écrire un secret sur la ligne de commande ou dans l'historique.

$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env.local'

if (-not (Test-Path $envFile)) {
  Write-Error "Fichier .env.local introuvable. Copier .env.example et le remplir."
  exit 1
}

Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') {
    $value = ($matches[2] -replace '\s+#.*$', '').Trim().Trim('"').Trim("'")
    if ($value) { Set-Item -Path "env:$($matches[1])" -Value $value }
  }
}

if ($args.Count -eq 0) {
  Write-Host "Environnement chargé. Aucune commande fournie."
  exit 0
}

Set-Location $root
& $args[0] @($args[1..($args.Count - 1)])
exit $LASTEXITCODE

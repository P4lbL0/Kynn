# Régénère src/lib/types/database.ts depuis le schéma distant.
#   npm run db:types

$root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'with-env.ps1') supabase gen types typescript --linked --schema public `
  | Out-File -FilePath (Join-Path $root 'src/lib/types/database.ts') -Encoding utf8

if ($LASTEXITCODE -eq 0) { Write-Host "Types régénérés." }
exit $LASTEXITCODE

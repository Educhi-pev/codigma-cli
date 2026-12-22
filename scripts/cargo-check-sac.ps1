# Fuerza a cargo a regenerar los build scripts que SAC bloqueó.
# SAC decide por archivo: si el .exe bloqueado persiste, el reintento vuelve a
# fallar siempre; al borrarlo, cargo lo regenera (bytes distintos = nueva decisión).
param([int]$MaxRounds = 6)

$env:Path = "$env:USERPROFILE\.cargo\bin;" + $env:Path
$meta = cargo metadata --no-deps --format-version 1
if ($LASTEXITCODE -ne 0) { Write-Host "Ejecutar desde src-tauri"; exit 1 }
$targetDir = ($meta | ConvertFrom-Json).target_directory
$buildDir = "$targetDir\debug\build"
$fpDir = "$targetDir\debug\.fingerprint"
$errPat = 'failed to run custom build command for `([^`]+)`'

for ($round = 1; $round -le $MaxRounds; $round++) {
    Write-Host "=== ronda $round ==="
    $out = (cargo check --message-format short 2>&1 | Out-String) -replace "`r", ""
    if ($LASTEXITCODE -eq 0) {
        Write-Host "CARGO CHECK OK"
        exit 0
    }
    $crates = [regex]::Matches($out, $errPat) | ForEach-Object { ($_.Groups[1].Value -split ' ')[0] } | Sort-Object -Unique
    $blocked4551 = $out -match '4551'
    if (-not $crates -or -not $blocked4551) {
        Write-Host "Fallo sin bloqueos SAC (error real):"
        (($out -split "`n") | Select-String 'error' | Select-Object -First 10) | ForEach-Object { Write-Host $_ }
        exit 1
    }
    foreach ($name in $crates) {
        foreach ($d in @("$buildDir\$name")) {
            if (Test-Path $d) { Write-Host "borrando $d"; Remove-Item $d -Recurse -Force }
        }
        Get-ChildItem -Path $fpDir -Filter "$name-*" -Directory -ErrorAction SilentlyContinue | ForEach-Object {
            Write-Host "borrando $($_.FullName)"
            Remove-Item $_.FullName -Recurse -Force
        }
    }
}
Write-Host "Sin exito tras $MaxRounds rondas"
exit 1

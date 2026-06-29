# Builds a clean, runtime-only CrazyGames package in dist-crazygames/.
#
# Ships only what the game needs at runtime. Everything else is excluded:
# docs/, tests/, supabase/, scripts/, *.md, wrangler.jsonc, .gitignore,
# auth-callback.html (auth disabled), leaderboard.html (no leaderboard),
# and darkenn-social-preview.png (referenced only by absolute og:image URL).
#
# Usage (from anywhere):  powershell -File scripts/build-crazygames.ps1

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot          # project root (parent of scripts/)
$dist = Join-Path $root "dist-crazygames"

$files = @("index.html", "styles.css", "favicon.ico", "favicon-32x32.png", "apple-touch-icon.png")
$dirs  = @("src", "assets")

if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item -ItemType Directory -Path $dist | Out-Null

foreach ($f in $files) {
  $p = Join-Path $root $f
  if (Test-Path $p) { Copy-Item $p -Destination $dist }
  else { Write-Warning "missing runtime file: $f" }
}
foreach ($d in $dirs) {
  $p = Join-Path $root $d
  if (Test-Path $p) { Copy-Item $p -Destination $dist -Recurse }
  else { Write-Warning "missing runtime dir: $d" }
}

$measure = Get-ChildItem $dist -Recurse -File | Measure-Object -Property Length -Sum
$mb = [math]::Round($measure.Sum / 1MB, 2)
Write-Output ("Built dist-crazygames/  -  {0} files, {1} MB" -f $measure.Count, $mb)
if ($mb -gt 50) { Write-Warning "Build exceeds the 50 MB CrazyGames Basic Launch limit!" }
elseif ($mb -gt 20) { Write-Warning "Build over 20 MB - still OK, but not eligible for the mobile homepage (<= 20 MB)." }

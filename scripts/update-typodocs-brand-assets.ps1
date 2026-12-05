$ErrorActionPreference = "Stop"

# Copies the TypoDocs logo pack from the existing D:\linkditpad\logos folder
# into the checked-out repository, then commits and pushes the icon assets.
$RepoRoot = (Get-Location).Path
$SourceRoot = "D:\linkditpad\logos"
$TargetRoot = Join-Path $RepoRoot "src-tauri\icons"

if (-not (Test-Path (Join-Path $RepoRoot ".git"))) {
  throw "Run this script from the root of your linkdit-pad repository."
}
if (-not (Test-Path $SourceRoot)) {
  throw "Logo folder not found: $SourceRoot"
}

$Files = @(
  @{ Source = "16 x 16 px.png"; Target = "16 × 16 px.png" },
  @{ Source = "20 x 20 px.png"; Target = "20 × 20 px.png" },
  @{ Source = "24.24.png"; Target = "24 x 24 px.png" },
  @{ Source = "32 x 32 px.png"; Target = "32 × 32 px.png" },
  @{ Source = "40 x 40 px.png"; Target = "40 × 40 px.png" },
  @{ Source = "48 x 48 px.png"; Target = "48 × 48 px.png" },
  @{ Source = "64.64.png"; Target = "64 x 64 px.png" },
  @{ Source = "96 x 96 px.png"; Target = "96 × 96 px.png" },
  @{ Source = "128 x 128 px.png"; Target = "128 × 128 px.png" },
  @{ Source = "256 .256.png"; Target = "256x256 px.png" },
  @{ Source = "512 x 512 px.png"; Target = "512 × 512 px.png" },
  @{ Source = "1024 x 1024 px.png"; Target = "1024 × 1024 px.png" },
  @{ Source = "icon.ico"; Target = "icon.ico" }
)

$Missing = @($Files | Where-Object { -not (Test-Path (Join-Path $SourceRoot $_.Source)) })
if ($Missing.Count -gt 0) {
  $Names = ($Missing | ForEach-Object { $_.Source }) -join ", "
  throw "Missing logo files in $SourceRoot : $Names"
}

if ((git branch --show-current) -ne "master") {
  throw "Switch to master before running this script so the updated app can be pulled normally."
}
if ((git status --porcelain).Length -gt 0) {
  throw "Your working tree has local changes. Commit or stash them before running this script."
}

New-Item -ItemType Directory -Force -Path $TargetRoot | Out-Null
foreach ($File in $Files) {
  Copy-Item -LiteralPath (Join-Path $SourceRoot $File.Source) -Destination (Join-Path $TargetRoot $File.Target) -Force
}

git add -- "src-tauri/icons"
git commit -m "Update TypoDocs application icons"
if ($LASTEXITCODE -ne 0) { throw "Git commit failed." }

git push origin master
if ($LASTEXITCODE -ne 0) { throw "Git push failed. Check your GitHub authentication and retry." }

Write-Host "TypoDocs icon assets committed and pushed successfully." -ForegroundColor Green

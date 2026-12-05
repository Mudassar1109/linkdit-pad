$ErrorActionPreference = "Stop"

$RepoRoot = (Get-Location).Path
$SourceRoot = "D:\linkditpad\logos"
$TargetRoot = Join-Path $RepoRoot "src-tauri\icons"

if (-not (Test-Path (Join-Path $RepoRoot ".git"))) {
  throw "Run this script from the repository root."
}
if (-not (Test-Path $SourceRoot)) {
  throw "Logo folder not found: $SourceRoot"
}
if ((git branch --show-current) -ne "master") {
  throw "Switch to master before running this script."
}
if ((git status --porcelain).Length -gt 0) {
  throw "Working tree is not clean. Run git status and resolve local changes first."
}

$Files = @(
  @{ Source = "16 x 16 px.png"; Target = "icon-16.png" },
  @{ Source = "20 x 20 px.png"; Target = "icon-20.png" },
  @{ Source = "24.24.png"; Target = "icon-24.png" },
  @{ Source = "32 x 32 px.png"; Target = "icon-32.png" },
  @{ Source = "40 x 40 px.png"; Target = "icon-40.png" },
  @{ Source = "48 x 48 px.png"; Target = "icon-48.png" },
  @{ Source = "64.64.png"; Target = "icon-64.png" },
  @{ Source = "96 x 96 px.png"; Target = "icon-96.png" },
  @{ Source = "128 x 128 px.png"; Target = "icon-128.png" },
  @{ Source = "256 .256.png"; Target = "icon-256.png" },
  @{ Source = "512 x 512 px.png"; Target = "icon-512.png" },
  @{ Source = "1024 x 1024 px.png"; Target = "icon-1024.png" },
  @{ Source = "icon.ico"; Target = "icon.ico" }
)

$Missing = @($Files | Where-Object { -not (Test-Path (Join-Path $SourceRoot $_.Source)) })
if ($Missing.Count -gt 0) {
  $Names = ($Missing | ForEach-Object { $_.Source }) -join ", "
  throw "Missing source logo files: $Names"
}

New-Item -ItemType Directory -Force -Path $TargetRoot | Out-Null
foreach ($File in $Files) {
  Copy-Item -LiteralPath (Join-Path $SourceRoot $File.Source) -Destination (Join-Path $TargetRoot $File.Target) -Force
}

git add -- "src-tauri/icons"
git commit -m "Add TypoDocs icons with stable filenames"
if ($LASTEXITCODE -ne 0) { throw "Git commit failed." }

git push origin master
if ($LASTEXITCODE -ne 0) { throw "Git push failed. Check GitHub authentication." }

Write-Host "TypoDocs icons committed and pushed successfully." -ForegroundColor Green

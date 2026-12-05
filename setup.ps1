<#
.SYNOPSIS
    Premiere AI Agent - Automated Windows Setup
.DESCRIPTION
    Installs all dependencies, builds the UXP plugin, and configures Premiere Pro.
.NOTES
    Run as Administrator for best results (required for some Premiere preferences).
#>

param(
    [switch]$SkipNodeInstall,
    [switch]$SkipUxpTool,
    [switch]$DevMode
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition

Write-Host "🎬 Premiere AI Agent - Windows Setup" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan

# 1. Check Node.js
if (-not $SkipNodeInstall) {
    Write-Host "`n📦 Checking Node.js..." -ForegroundColor Yellow
    if (Get-Command node -ErrorAction SilentlyContinue) {
        $nodeVersion = node --version
        Write-Host "  ✅ Node.js $nodeVersion found" -ForegroundColor Green
    } else {
        Write-Host "  ⚠️ Node.js not found. Installing via winget..." -ForegroundColor Yellow
        winget install OpenJS.NodeJS --silent --accept-source-agreements --accept-package-agreements
        refreshenv
        Write-Host "  ✅ Node.js installed" -ForegroundColor Green
    }
}

# 2. Install UXP Developer Tool
if (-not $SkipUxpTool) {
    Write-Host "`n🔧 Installing UXP Developer Tool..." -ForegroundColor Yellow
    try {
        npm install -g @adobe/uxp-developer-tool
        Write-Host "  ✅ UXP Developer Tool installed" -ForegroundColor Green
    } catch {
        Write-Host "  ⚠️ Failed to install UXP tool globally. Trying npx..." -ForegroundColor Yellow
    }
}

# 3. Install backend dependencies
Write-Host "`n📥 Installing backend dependencies..." -ForegroundColor Yellow
Push-Location "$scriptDir\server"
npm install
Pop-Location
Write-Host "  ✅ Backend dependencies installed" -ForegroundColor Green

# 4. Install UXP plugin dependencies
Write-Host "`n📥 Installing UXP plugin dependencies..." -ForegroundColor Yellow
Push-Location "$scriptDir\uxp-plugin"
npm install
Pop-Location
Write-Host "  ✅ UXP plugin dependencies installed" -ForegroundColor Green

# 5. Create .env from example
Write-Host "`n⚙️ Configuring environment..." -ForegroundColor Yellow
$envPath = "$scriptDir\server\.env"
$examplePath = "$scriptDir\server\.env.example"
if (-not (Test-Path $envPath)) {
    Copy-Item $examplePath $envPath
    Write-Host "  📝 Created .env from example. EDIT IT with your API key!" -ForegroundColor Yellow
    Write-Host "     $envPath" -ForegroundColor Gray
} else {
    Write-Host "  ✅ .env already exists" -ForegroundColor Green
}

# 6. Build UXP plugin
Write-Host "`n🔨 Building UXP plugin..." -ForegroundColor Yellow
Push-Location "$scriptDir\uxp-plugin"
if ($DevMode) {
    Write-Host "  Dev mode: skipping build (use 'npm run watch' instead)" -ForegroundColor Cyan
} else {
    try {
        npm run build
        $ccxFile = Get-ChildItem "$scriptDir\uxp-plugin\dist\*.ccx" | Select-Object -First 1
        if ($ccxFile) {
            Write-Host "  ✅ Built: $($ccxFile.FullName)" -ForegroundColor Green
        }
    } catch {
        Write-Host "  ⚠️ Build failed. Check errors above." -ForegroundColor Red
    }
}
Pop-Location

# 7. Premiere Pro configuration hints
Write-Host "`n🎨 Premiere Pro Configuration:" -ForegroundColor Yellow
Write-Host "  1. Open Premiere Pro 24.0+" -ForegroundColor Gray
Write-Host "  2. Edit → Preferences → Extensions → Check 'Allow unsigned extensions'" -ForegroundColor Gray
Write-Host "  3. Window → Extensions → (hamburger menu) → Install Extension..." -ForegroundColor Gray
Write-Host "  4. Select: $scriptDir\uxp-plugin\dist\*.ccx" -ForegroundColor Gray
Write-Host "  5. Window → Extensions → AI Agent" -ForegroundColor Gray

# 8. Start server instructions
Write-Host "`n🚀 To Run:" -ForegroundColor Cyan
Write-Host "  Terminal 1 (Backend):" -ForegroundColor Gray
Write-Host "    cd $scriptDir\server" -ForegroundColor Gray
Write-Host "    npm start" -ForegroundColor Gray
Write-Host "  Terminal 2 (UXP Dev Mode):" -ForegroundColor Gray
Write-Host "    cd $scriptDir\uxp-plugin" -ForegroundColor Gray
Write-Host "    npm run watch" -ForegroundColor Gray

Write-Host "`n✅ Setup complete!" -ForegroundColor Green
Write-Host "`n📚 Read the full guide: $scriptDir\README.md" -ForegroundColor Cyan
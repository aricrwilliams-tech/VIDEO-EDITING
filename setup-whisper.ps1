<#
.SYNOPSIS
    Install faster-whisper (local STT) for Premiere AI Agent on Windows
.DESCRIPTION
    Installs Python, faster-whisper, and dependencies for local speech-to-text.
    This enables FREE, OFFLINE transcription - no API keys needed!
.NOTES
    Requires: Windows 10/11, Administrator rights for Python install
    GPU: NVIDIA GPU with CUDA recommended for speed (CPU works but slower)
#>

param(
    [switch]$UseCuda,
    [switch]$SkipPython
)

$ErrorActionPreference = 'Stop'

Write-Host "🎙️ Installing faster-whisper for Local Transcription" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Check/Install Python
if (-not $SkipPython) {
    Write-Host "`n🐍 Checking Python..." -ForegroundColor Yellow
    if (Get-Command python -ErrorAction SilentlyContinue) {
        $pyVersion = python --version
        Write-Host "  ✅ $pyVersion found" -ForegroundColor Green
    } else {
        Write-Host "  ⚠️ Python not found. Installing via winget..." -ForegroundColor Yellow
        winget install Python.Python.3.11 --silent --accept-source-agreements --accept-package-agreements
        refreshenv
        Write-Host "  ✅ Python installed" -ForegroundColor Green
    }
}

# 2. Upgrade pip
Write-Host "`n📦 Upgrading pip..." -ForegroundColor Yellow
python -m pip install --upgrade pip --quiet
Write-Host "  ✅ pip upgraded" -ForegroundColor Green

# 3. Install PyTorch (with CUDA if available)
Write-Host "`n🔥 Installing PyTorch..." -ForegroundColor Yellow
if ($UseCuda -and (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) {
    Write-Host "  🎮 CUDA detected - installing GPU version" -ForegroundColor Cyan
    python -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121 --quiet
} else {
    Write-Host "  💻 Installing CPU version (use -UseCuda for GPU)" -ForegroundColor Yellow
    python -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu --quiet
}
Write-Host "  ✅ PyTorch installed" -ForegroundColor Green

# 4. Install faster-whisper
Write-Host "`n⚡ Installing faster-whisper..." -ForegroundColor Yellow
python -m pip install faster-whisper --quiet
Write-Host "  ✅ faster-whisper installed" -ForegroundColor Green

# 5. Install CTranslate2 (backend for faster-whisper)
Write-Host "`n🚀 Installing CTranslate2..." -ForegroundColor Yellow
if ($UseCuda) {
    python -m pip install ctranslate2 --quiet
} else {
    python -m pip install ctranslate2 --quiet
}
Write-Host "  ✅ CTranslate2 installed" -ForegroundColor Green

# 6. Test installation
Write-Host "`n🧪 Testing installation..." -ForegroundColor Yellow
try {
    $testResult = python -c "from faster_whisper import WhisperModel; print('✅ faster-whisper imports OK')"
    Write-Host "  $testResult" -ForegroundColor Green

    # Download model (this will cache it)
    Write-Host "`n📥 Downloading Whisper large-v3 model (first run only)..." -ForegroundColor Yellow
    Write-Host "  This may take a few minutes (~3GB download)..." -ForegroundColor Gray
    python -c "from faster_whisper import WhisperModel; m = WhisperModel('large-v3', device='cpu'); print('✅ Model loaded successfully')"
    Write-Host "  ✅ Model ready!" -ForegroundColor Green
}
catch {
    Write-Host "  ❌ Test failed: $_" -ForegroundColor Red
    exit 1
}

# 7. Verify CLI works
Write-Host "`n🔍 Verifying CLI..." -ForegroundColor Yellow
python -m faster_whisper.transcribe --help 2>&1 | Select-Object -First 5 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }

Write-Host "`n✅ faster-whisper installation complete!" -ForegroundColor Green
Write-Host "`n📝 Usage with Premiere AI Agent:" -ForegroundColor Cyan
Write-Host "  1. Start backend: cd server && npm start" -ForegroundColor Gray
Write-Host "  2. In Premiere AI Agent panel: Click 'Transcribe Track'" -ForegroundColor Gray
Write-Host "  3. Uses provider: 'local-whisper' (default)" -ForegroundColor Gray
Write-Host "`n💡 Model Options (change in transcribe call):" -ForegroundColor Yellow
Write-Host "  - tiny.en    : Fastest, English only, ~39MB" -ForegroundColor Gray
Write-Host "  - base.en    : Fast, English only, ~74MB" -ForegroundColor Gray
Write-Host "  - small.en   : Good balance, English only, ~244MB" -ForegroundColor Gray
Write-Host "  - medium.en  : Better accuracy, English only, ~769MB" -ForegroundColor Gray
Write-Host "  - large-v3   : Best accuracy, multilingual, ~3GB (default)" -ForegroundColor Gray
Write-Host "`n🎮 For GPU acceleration: Re-run with -UseCuda flag" -ForegroundColor Yellow
# Premiere AI Agent - Complete Installation Guide

**Supports:** Windows 10/11, macOS 12+, Linux (Ubuntu 22.04+, Fedora 38+, Arch)

---

## 📋 Prerequisites Overview

| Component | Windows | macOS | Linux |
|-----------|---------|-------|-------|
| **Premiere Pro** | 24.0+ | 24.0+ | ❌ Not supported |
| **After Effects** | 24.0+ | 24.0+ | ❌ Not supported |
| **Node.js** | 18+ | 18+ | 18+ |
| **Python** | 3.10+ | 3.10+ | 3.10+ |
| **Git** | Latest | Latest | Latest |
| **Anthropic API Key** | Required | Required | Required |
| **NVIDIA GPU** | Recommended (CUDA) | Metal (Apple Silicon) | Recommended (CUDA) |

> **Note:** Premiere Pro & After Effects only run on Windows/macOS. The backend server can run on Linux for headless/remote use.

---

## 🪟 WINDOWS 10/11 INSTALLATION

### Method 1: Automated (Recommended)

```powershell
# 1. Open PowerShell as ADMINISTRATOR
# Right-click Start → "Terminal (Admin)" or "PowerShell (Admin)"

# 2. Navigate to project folder
cd C:\Users\YOUR_USERNAME\premiere-ai-agent

# 3. Run master setup (installs Node, Python, Whisper, UXP tool, builds plugins)
.\setup-all.ps1 -UseCuda

# 4. Add your API key
notepad server\.env
# Edit: ANTHROPIC_API_KEY=sk-ant-your-key-here

# 5. Start backend
cd server
npm start

# 6. In NEW terminals, start dev servers:
# Terminal 2 (Premiere):
cd C:\Users\YOUR_USERNAME\premiere-ai-agent\uxp-plugin
npm run watch

# Terminal 3 (After Effects):
cd C:\Users\YOUR_USERNAME\premiere-ai-agent\ae-uxp-plugin
npm run watch
```

### Method 2: Manual Step-by-Step

#### Step 1: Install Git
```powershell
winget install Git.Git
# Restart terminal after install
```

#### Step 2: Install Node.js 18+
```powershell
# Option A: winget (recommended)
winget install OpenJS.NodeJS.LTS

# Option B: Chocolatey
choco install nodejs-lts

# Option C: Download from nodejs.org
# Verify:
node --version  # Should show v18.x.x or higher
npm --version
```

#### Step 3: Install Python 3.10+
```powershell
# Option A: winget
winget install Python.Python.3.11

# Option B: Chocolatey
choco install python --version=3.11.0

# Option C: Download from python.org
# ✅ CHECK "Add Python to PATH" during install
# Verify:
python --version
pip --version
```

#### Step 4: Install Adobe UXP Developer Tool
```powershell
npm install -g @adobe/uxp-developer-tool
# Verify:
uxp-dev-tool --version
```

#### Step 5: Install NVIDIA CUDA Toolkit (for GPU Whisper)
```powershell
# Only if you have NVIDIA GPU (GTX 10-series or newer)
# 1. Download from: https://developer.nvidia.com/cuda-toolkit-archive
# 2. Install CUDA 12.x (matches PyTorch index)
# 3. Verify:
nvidia-smi
nvcc --version
```

#### Step 6: Install faster-whisper (Local Transcription)
```powershell
cd C:\Users\YOUR_USERNAME\premiere-ai-agent
.\setup-whisper.ps1 -UseCuda
# Or without GPU:
.\setup-whisper.ps1

# This installs:
# - PyTorch (CUDA or CPU)
# - faster-whisper (CTranslate2)
# - Downloads large-v3 model (~3GB) on first use
```

#### Step 7: Clone & Configure Project
```powershell
# If not already cloned:
git clone https://github.com/aricrwilliams-tech/VIDEO-EDITING.git premiere-ai-agent
cd premiere-ai-agent

# Create environment file
copy server\.env.example server\.env
notepad server\.env
# Add: ANTHROPIC_API_KEY=sk-ant-your-key-here
# Optional: OPENAI_API_KEY=sk-your-key (cloud Whisper fallback)
```

#### Step 8: Install Dependencies
```powershell
# Backend
cd server
npm install

# Premiere UXP Plugin
cd ..\uxp-plugin
npm install

# After Effects UXP Plugin
cd ..\ae-uxp-plugin
npm install
```

#### Step 9: Build UXP Plugins
```powershell
# Premiere
cd C:\Users\YOUR_USERNAME\premiere-ai-agent\uxp-plugin
npm run build
# Output: dist/premiere-ai-agent-*.ccx

# After Effects
cd C:\Users\YOUR_USERNAME\premiere-ai-agent\ae-uxp-plugin
npm run build
# Output: dist/ae-ai-agent-*.ccx
```

#### Step 10: Install Plugins in Adobe Apps

**Premiere Pro:**
1. Open Premiere Pro 24.0+
2. `Edit` → `Preferences` → `Extensions` → ✅ **"Allow unsigned extensions"**
3. `Window` → `Extensions` → Hamburger menu (☰) → `Install Extension...`
4. Select: `C:\Users\YOUR_USERNAME\premiere-ai-agent\uxp-plugin\dist\*.ccx`
5. `Window` → `Extensions` → **AI Agent** (or `Ctrl+Shift+A`)

**After Effects:**
1. Open After Effects 24.0+
2. `Edit` → `Preferences` → `Scripting & Expressions` → ✅ **"Allow Scripts to Write Files and Access Network"**
3. `Window` → `Extensions` → Hamburger menu (☰) → `Install Extension...`
4. Select: `C:\Users\YOUR_USERNAME\premiere-ai-agent\ae-uxp-plugin\dist\*.ccx`
5. `Window` → `Extensions` → **AE AI Agent** (or `Ctrl+Shift+E`)

---

## 🍎 MACOS 12+ (MONTEREY, VENTURA, SONOMA, SEQUOIA)

### Method 1: Automated (Homebrew)

```bash
# 1. Open Terminal

# 2. Install Homebrew (if not installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 3. Run setup script (create this file first - see below)
chmod +x setup-mac.sh
./setup-mac.sh
```

### Method 2: Manual Step-by-Step

#### Step 1: Install Homebrew & Core Tools
```bash
# Homebrew (if needed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Add to PATH (Apple Silicon)
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
eval "$(/opt/homebrew/bin/brew shellenv)"

# Core tools
brew install git node@20 python@3.11
```

#### Step 2: Install Adobe UXP Developer Tool
```bash
npm install -g @adobe/uxp-developer-tool
```

#### Step 3: Install faster-whisper (Apple Silicon Optimized)
```bash
# Use Metal Performance Shaders (MPS) for acceleration
pip3 install --upgrade pip
pip3 install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
pip3 install faster-whisper

# For MPS support (Apple Silicon):
# PyTorch 2.0+ has native MPS support
python3 -c "import torch; print('MPS available:', torch.backends.mps.is_available())"
```

#### Step 4: Clone & Configure
```bash
git clone https://github.com/aricrwilliams-tech/VIDEO-EDITING.git premiere-ai-agent
cd premiere-ai-agent

cp server/.env.example server/.env
# Edit with your editor (nano, vim, code)
nano server/.env
# ANTHROPIC_API_KEY=sk-ant-your-key-here
```

#### Step 5: Install Dependencies
```bash
# Backend
cd server && npm install

# Premiere UXP
cd ../uxp-plugin && npm install

# AE UXP
cd ../ae-uxp-plugin && npm install
```

#### Step 6: Build Plugins
```bash
# Premiere
cd ~/premiere-ai-agent/uxp-plugin
npm run build

# After Effects
cd ~/premiere-ai-agent/ae-uxp-plugin
npm run build
```

#### Step 7: Install in Adobe Apps

**Premiere Pro:**
1. Premiere Pro → `Preferences` → `Extensions` → ✅ **"Allow unsigned extensions"**
2. `Window` → `Extensions` → ☰ → `Install Extension...`
3. Select: `~/premiere-ai-agent/uxp-plugin/dist/*.ccx`
4. `Window` → `Extensions` → **AI Agent** (`Cmd+Shift+A`)

**After Effects:**
1. After Effects → `Preferences` → `Scripting & Expressions` → ✅ **"Allow Scripts to Write Files and Access Network"**
2. `Window` → `Extensions` → ☰ → `Install Extension...`
3. Select: `~/premiere-ai-agent/ae-uxp-plugin/dist/*.ccx`
4. `Window` → `Extensions` → **AE AI Agent** (`Cmd+Shift+E`)

#### Step 8: macOS Security Permissions
```bash
# If plugins won't load, grant Terminal/Node full disk access:
# System Settings → Privacy & Security → Full Disk Access
# Add: Terminal, Node, Adobe Premiere Pro, Adobe After Effects

# For unsigned extensions, you may need:
sudo spctl --master-disable
# (Re-enable after: sudo spctl --master-enable)
```

---

## 🐧 LINUX (UBUNTU 22.04+, FEDORA 38+, ARCH, DEBIAN 12+)

> **Important:** Premiere Pro & After Effects **do not run natively on Linux**.
> You can run the **backend server** on Linux for remote/headless use,
> but UXP panels require Windows or macOS with Adobe apps.

### Option A: Backend Only (Headless Server)

#### Ubuntu/Debian
```bash
# 1. Update & install dependencies
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl wget build-essential \
    python3 python3-pip python3-venv \
    nodejs npm \
    ffmpeg \
    libnvidia-compute-*  # If NVIDIA GPU

# 2. Install Node.js 18+ (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 3. Install Python 3.10+
sudo apt install -y python3.11 python3.11-venv python3.11-dev

# 4. Install UXP Developer Tool (for building plugins)
sudo npm install -g @adobe/uxp-developer-tool

# 5. Install faster-whisper
python3 -m venv ~/.venv/whisper
source ~/.venv/whisper/bin/activate
pip install --upgrade pip
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121  # CUDA
# Or CPU only:
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
pip install faster-whisper

# 6. Clone project
git clone https://github.com/aricrwilliams-tech/VIDEO-EDITING.git premiere-ai-agent
cd premiere-ai-agent

# 7. Configure
cp server/.env.example server/.env
nano server/.env
# ANTHROPIC_API_KEY=sk-ant-your-key-here

# 8. Install backend deps
cd server && npm install

# 9. Run backend
npm start
# Server runs on http://localhost:3001
```

#### Fedora/RHEL
```bash
sudo dnf update -y
sudo dnf install -y git curl nodejs npm python3 python3-pip ffmpeg
sudo npm install -g @adobe/uxp-developer-tool

# Python venv for whisper
python3 -m venv ~/.venv/whisper
source ~/.venv/whisper/bin/activate
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121
pip install faster-whisper
```

#### Arch Linux
```bash
sudo pacman -S git nodejs npm python python-pip ffmpeg base-devel
sudo npm install -g @adobe/uxp-developer-tool

python -m venv ~/.venv/whisper
source ~/.venv/whisper/bin/activate
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121
pip install faster-whisper
```

### Option B: Run Adobe Apps via Wine (Experimental)
```bash
# Not recommended for production - unstable
# Use VM or dual-boot instead

# If attempting:
sudo apt install wine winetricks
winetricks -q vcrun2019 corefonts
# Install Premiere/AF via Wine - many issues expected
```

### Option C: Docker (Recommended for Linux)
```bash
# 1. Install Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker

# 2. Install Docker Compose
sudo apt install docker-compose-plugin

# 3. Configure
cd premiere-ai-agent
cp .env.docker.example .env
nano .env
# ANTHROPIC_API_KEY=sk-ant-your-key-here

# 4. Start all services (backend + voicemode + redis)
docker compose up -d

# 5. For GPU support (NVIDIA):
# docker compose --profile production up -d
# Requires: nvidia-container-toolkit
# sudo apt install nvidia-container-toolkit
# sudo systemctl restart docker
```

---

## 🐳 DOCKER (ALL PLATFORMS)

### Quick Start
```bash
# 1. Install Docker Desktop (Win/Mac) or Docker Engine (Linux)
# https://docs.docker.com/get-docker/

# 2. Clone & configure
git clone https://github.com/aricrwilliams-tech/VIDEO-EDITING.git
cd VIDEO-EDITING

cp .env.docker.example .env
# Edit .env with your API keys

# 3. Start services
docker compose up -d

# Services:
# - Backend API: http://localhost:3001
# - Voice Bridge: http://localhost:3002
# - voicemode MCP: http://localhost:8765
# - Kokoro TTS: http://localhost:8880
# - Whisper STT: http://localhost:2022
# - Redis: localhost:6379 (with --profile production)

# 4. View logs
docker compose logs -f backend
```

### GPU Support (NVIDIA)
```bash
# Linux only - requires nvidia-container-toolkit
distribution=$(. /etc/os-release;echo $ID$VERSION_ID)
curl -s -L https://nvidia.github.io/libnvidia-container/gpgkey | sudo apt-key add -
curl -s -L https://nvidia.github.io/libnvidia-container/$distribution/libnvidia-container.list | sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list
sudo apt update && sudo apt install -y nvidia-container-toolkit
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker

# Test:
docker run --rm --gpus all nvidia/cuda:12.0-base nvidia-smi

# Run with GPU:
docker compose --profile production up -d
```

---

## 🔧 VERIFICATION CHECKLIST

After installation, verify each component:

### Backend Server
```bash
# Should return JSON with status: "ok"
curl http://localhost:3001/api/health

# Should return available presets
curl http://localhost:3001/api/presets
```

### Local Whisper
```bash
# Test transcription (Windows)
python -m faster_whisper.transcribe --help

# Test transcription (Mac/Linux)
source ~/.venv/whisper/bin/activate
python -m faster_whisper.transcribe --help
```

### UXP Plugins Built
```bash
# Check .ccx files exist
ls uxp-plugin/dist/*.ccx
ls ae-uxp-plugin/dist/*.ccx
```

### voicemode (Optional)
```bash
# Start voicemode MCP server
voicemode serve

# Test TTS
curl -X POST http://localhost:8880/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"model":"tts-1","voice":"af_sky","input":"Hello world"}'
```

---

## 🚀 STARTING THE FULL STACK

### Development Mode (Hot Reload)
```bash
# Terminal 1: Backend
cd server && npm run dev

# Terminal 2: Premiere UXP
cd uxp-plugin && npm run watch

# Terminal 3: AE UXP
cd ae-uxp-plugin && npm run watch

# Terminal 4: Voice Bridge (optional)
cd server && npm run voice

# Terminal 5: voicemode (optional)
voicemode serve
```

### Production Mode
```bash
# Terminal 1: Backend
cd server && npm start

# Terminal 2: voicemode
voicemode serve
```

---

## 🛠️ TROUBLESHOOTING

### "Cannot find module" / Build Errors
```bash
# Clear caches and reinstall
rm -rf node_modules package-lock.json
npm cache clean --force
npm install

# UXP plugins
cd uxp-plugin && rm -rf node_modules dist && npm install && npm run build
cd ../ae-uxp-plugin && rm -rf node_modules dist && npm install && npm run build
```

### Premiere/AE Won't Load Plugin
- ✅ Check "Allow unsigned extensions" (Premiere)
- ✅ Check "Allow Scripts to Write Files" (AE)
- ✅ Restart Adobe app after install
- ✅ Check Console for errors: `Window` → `Extensions` → ☰ → `Show Console`

### Whisper Not Working
```bash
# Reinstall with correct PyTorch
pip uninstall torch torchaudio faster-whisper -y
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121  # CUDA
# Or CPU:
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
pip install faster-whisper

# Test:
python -c "from faster_whisper import WhisperModel; m=WhisperModel('tiny.en'); print('OK')"
```

### Port Already in Use
```bash
# Find and kill process on port 3001
# Windows:
netstat -ano | findstr :3001
taskkill /PID <PID> /F

# Mac/Linux:
lsof -i :3001
kill -9 <PID>
```

### Permission Denied (Mac/Linux)
```bash
# Fix npm permissions
mkdir ~/.npm-global
npm config set prefix '~/.npm-global'
echo 'export PATH=~/.npm-global/bin:$PATH' >> ~/.bashrc
source ~/.bashrc

# Or use nvm (recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 20
nvm use 20
```

### GPU Not Detected
```bash
# Check NVIDIA driver
nvidia-smi

# Check CUDA
nvcc --version

# Reinstall PyTorch with matching CUDA
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121
```

---

## 📞 SUPPORT

- **GitHub Issues**: https://github.com/aricrwilliams-tech/VIDEO-EDITING/issues
- **Discussions**: https://github.com/aricrwilliams-tech/VIDEO-EDITING/discussions
- **Documentation**: See `README.md`, `ARCHITECTURE.md`, `GITHUB_DEPLOY.md`

---

## 📝 QUICK REFERENCE COMMANDS

| Task | Command |
|------|---------|
| Start backend | `cd server && npm start` |
| Dev backend | `cd server && npm run dev` |
| Build Premiere plugin | `cd uxp-plugin && npm run build` |
| Build AE plugin | `cd ae-uxp-plugin && npm run build` |
| Watch Premiere | `cd uxp-plugin && npm run watch` |
| Watch AE | `cd ae-uxp-plugin && npm run watch` |
| Start voice bridge | `cd server && npm run voice` |
| Start voicemode | `voicemode serve` |
| Test Whisper | `python -m faster_whisper.transcribe --help` |
| Docker up | `docker compose up -d` |
| Docker logs | `docker compose logs -f backend` |
| Health check | `curl http://localhost:3001/api/health` |

---

**Last Updated:** December 2024
**Version:** 0.1.0
**Maintainer:** Aric Williams (aricrwilliams-tech)
#!/bin/bash
# Premiere AI Agent - Linux Automated Setup (Backend Only)
# Run: chmod +x setup-linux.sh && ./setup-linux.sh
# Note: Premiere Pro & After Effects don't run natively on Linux.
# This installs the backend server for remote/headless use.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${CYAN}🐧 Premiere AI Agent - Linux Backend Setup${NC}"
echo -e "${CYAN}============================================${NC}"
echo -e "${YELLOW}⚠️  Note: Premiere Pro & After Effects don't run natively on Linux.${NC}"
echo -e "${YELLOW}   This installs the backend server for remote use.${NC}"
echo ""

# Detect distro
if [ -f /etc/os-release ]; then
    . /etc/os-release
    DISTRO=$ID
    VERSION=$VERSION_ID
else
    echo -e "${RED}❌ Cannot detect Linux distribution${NC}"
    exit 1
fi

echo -e "${CYAN}Detected: $PRETTY_NAME${NC}"

# Install dependencies based on distro
install_deps() {
    case $DISTRO in
        ubuntu|debian|pop|linuxmint|elementary|zorin)
            echo -e "${YELLOW}📦 Installing dependencies (apt)...${NC}"
            sudo apt update && sudo apt upgrade -y
            sudo apt install -y \
                git curl wget build-essential \
                python3 python3-pip python3-venv python3-dev \
                nodejs npm \
                ffmpeg \
                libnvidia-compute-* 2>/dev/null || true
            # Node.js 20 via NodeSource
            curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
            sudo apt install -y nodejs
            ;;
        fedora|rhel|centos|rocky|almalinux)
            echo -e "${YELLOW}📦 Installing dependencies (dnf)...${NC}"
            sudo dnf update -y
            sudo dnf install -y \
                git curl wget gcc gcc-c++ make \
                python3 python3-pip python3-devel \
                nodejs npm \
                ffmpeg \
                nvidia-driver 2>/dev/null || true
            ;;
        arch|manjaro|endeavouros|garuda)
            echo -e "${YELLOW}📦 Installing dependencies (pacman)...${NC}"
            sudo pacman -Syu --noconfirm
            sudo pacman -S --noconfirm \
                git curl wget base-devel \
                python python-pip \
                nodejs npm \
                ffmpeg \
                nvidia 2>/dev/null || true
            ;;
        opensuse*)
            echo -e "${YELLOW}📦 Installing dependencies (zypper)...${NC}"
            sudo zypper refresh
            sudo zypper install -y \
                git curl wget gcc gcc-c++ make \
                python3 python3-pip python3-devel \
                nodejs npm \
                ffmpeg \
                nvidia-computeG06 2>/dev/null || true
            ;;
        *)
            echo -e "${RED}❌ Unsupported distribution: $DISTRO${NC}"
            echo "Please install manually: git, nodejs 18+, python 3.10+, npm, ffmpeg"
            exit 1
            ;;
    esac
}

install_deps

# Verify installations
echo -e "${CYAN}🔍 Verifying installations...${NC}"
echo "Git: $(git --version)"
echo "Node: $(node --version)"
echo "NPM: $(npm --version)"
echo "Python: $(python3 --version)"
echo "FFmpeg: $(ffmpeg -version | head -1)"

# Install UXP Developer Tool (for building plugins on Linux)
echo -e "${YELLOW}🔧 Installing UXP Developer Tool...${NC}"
sudo npm install -g @adobe/uxp-developer-tool
echo -e "${GREEN}✅ UXP Developer Tool installed${NC}"

# Setup Python virtual environment for Whisper
echo -e "${YELLOW}🐍 Setting up Python environment for Whisper...${NC}"
python3 -m venv ~/.venv/whisper
source ~/.venv/whisper/bin/activate

# Upgrade pip
pip install --upgrade pip

# Detect GPU for PyTorch
if command -v nvidia-smi &> /dev/null; then
    echo -e "${YELLOW}🎮 NVIDIA GPU detected - installing CUDA PyTorch${NC}"
    pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121
else
    echo -e "${YELLOW}💻 No NVIDIA GPU - installing CPU PyTorch${NC}"
    pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
fi

# Install faster-whisper
echo -e "${YELLOW}⚡ Installing faster-whisper...${NC}"
pip install faster-whisper

# Test Whisper
echo -e "${YELLOW}🧪 Testing Whisper installation...${NC}"
python -c "from faster_whisper import WhisperModel; m=WhisperModel('tiny.en', device='cpu'); print('✅ Whisper works!')"

# Install project dependencies
echo -e "${YELLOW}📥 Installing project dependencies...${NC}"

# Backend
cd "$SCRIPT_DIR/server"
npm install
echo -e "${GREEN}✅ Backend dependencies installed${NC}"

# Premiere UXP Plugin (for building .ccx files)
cd "$SCRIPT_DIR/uxp-plugin"
npm install
echo -e "${GREEN}✅ Premiere UXP dependencies installed${NC}"

# AE UXP Plugin
cd "$SCRIPT_DIR/ae-uxp-plugin"
npm install
echo -e "${GREEN}✅ After Effects UXP dependencies installed${NC}"

# Create .env if not exists
if [ ! -f "$SCRIPT_DIR/server/.env" ]; then
    echo -e "${YELLOW}⚙️ Creating .env file...${NC}"
    cp "$SCRIPT_DIR/server/.env.example" "$SCRIPT_DIR/server/.env"
    echo -e "${RED}⚠️  IMPORTANT: Edit $SCRIPT_DIR/server/.env and add your ANTHROPIC_API_KEY${NC}"
else
    echo -e "${GREEN}✅ .env already exists${NC}"
fi

# Build plugins (optional)
read -p "Build UXP plugins for distribution? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}🔨 Building Premiere UXP plugin...${NC}"
    cd "$SCRIPT_DIR/uxp-plugin"
    npm run build
    echo -e "${GREEN}✅ Premiere plugin built${NC}"

    echo -e "${YELLOW}🔨 Building After Effects UXP plugin...${NC}"
    cd "$SCRIPT_DIR/ae-uxp-plugin"
    npm run build
    echo -e "${GREEN}✅ After Effects plugin built${NC}"
fi

# Docker option
read -p "Set up Docker for production deployment? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}🐳 Setting up Docker...${NC}"
    if ! command -v docker &> /dev/null; then
        curl -fsSL https://get.docker.com | sh
        sudo usermod -aG docker $USER
        echo -e "${YELLOW}⚠️  Log out and back in for Docker group to take effect${NC}"
    fi
    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        sudo apt install -y docker-compose-plugin 2>/dev/null || true
    fi
    echo -e "${GREEN}✅ Docker ready${NC}"
fi

# Summary
echo -e "${CYAN}"
echo "========================================="
echo "✅ Linux Backend Setup Complete!"
echo "========================================="
echo -e "${NC}"
echo -e "${GREEN}Next Steps:${NC}"
echo "1. Edit API key: nano $SCRIPT_DIR/server/.env"
echo "2. Start backend: cd $SCRIPT_DIR/server && npm start"
echo "3. Or use Docker: cd $SCRIPT_DIR && docker compose up -d"
echo ""
echo -e "${CYAN}🌐 Backend will be available at:${NC}"
echo "   http://localhost:3001/api/health"
echo "   http://localhost:3001/api/presets"
echo ""
echo -e "${CYAN}🎤 For voice control (optional):${NC}"
echo "   uvx voice-mode-install --yes"
echo "   voicemode serve"
echo ""
echo -e "${YELLOW}⚠️  Remember:${NC}"
echo "   - Premiere Pro & AE don't run on Linux natively"
echo "   - Build .ccx files here, install on Windows/Mac"
echo "   - Use Docker for production deployment"
echo "   - GPU acceleration requires NVIDIA drivers + CUDA"
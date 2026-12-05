#!/bin/bash
# Premiere AI Agent - macOS Automated Setup
# Run: chmod +x setup-mac.sh && ./setup-mac.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}🎬 Premiere + AE AI Agent - macOS Setup${NC}"
echo -e "${CYAN}=========================================${NC}"

# Check for Homebrew
if ! command -v brew &> /dev/null; then
    echo -e "${YELLOW}📦 Installing Homebrew...${NC}"
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

    # Add to PATH for Apple Silicon
    if [[ $(uname -m) == "arm64" ]]; then
        echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
        eval "$(/opt/homebrew/bin/brew shellenv)"
    fi
else
    echo -e "${GREEN}✅ Homebrew already installed${NC}"
fi

# Update Homebrew
echo -e "${YELLOW}🔄 Updating Homebrew...${NC}"
brew update

# Install core dependencies
echo -e "${YELLOW}📦 Installing core dependencies...${NC}"
brew install git node@20 python@3.11

# Link node@20
brew link --force --overwrite node@20

# Verify installations
echo -e "${CYAN}🔍 Verifying installations...${NC}"
echo "Git: $(git --version)"
echo "Node: $(node --version)"
echo "NPM: $(npm --version)"
echo "Python: $(python3 --version)"

# Install UXP Developer Tool
echo -e "${YELLOW}🔧 Installing UXP Developer Tool...${NC}"
npm install -g @adobe/uxp-developer-tool
echo -e "${GREEN}✅ UXP Developer Tool installed${NC}"

# Setup Python virtual environment for Whisper
echo -e "${YELLOW}🐍 Setting up Python environment for Whisper...${NC}"
python3 -m venv ~/.venv/whisper
source ~/.venv/whisper/bin/activate

# Upgrade pip
pip install --upgrade pip

# Install PyTorch with MPS support (Apple Silicon)
echo -e "${YELLOW}🔥 Installing PyTorch with MPS support...${NC}"
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu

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

# Premiere UXP Plugin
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

# Build plugins (optional - can use npm run watch for dev)
read -p "Build UXP plugins now? (y/N): " -n 1 -r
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

# Summary
echo -e "${CYAN}"
echo "========================================="
echo "✅ macOS Setup Complete!"
echo "========================================="
echo -e "${NC}"
echo -e "${GREEN}Next Steps:${NC}"
echo "1. Edit API key: nano $SCRIPT_DIR/server/.env"
echo "2. Start backend: cd $SCRIPT_DIR/server && npm start"
echo "3. Dev mode Premiere: cd $SCRIPT_DIR/uxp-plugin && npm run watch"
echo "4. Dev mode AE: cd $SCRIPT_DIR/ae-uxp-plugin && npm run watch"
echo "5. Install .ccx plugins in Adobe apps:"
echo "   Premiere: Window → Extensions → Install Extension → $SCRIPT_DIR/uxp-plugin/dist/*.ccx"
echo "   AE: Window → Extensions → Install Extension → $SCRIPT_DIR/ae-uxp-plugin/dist/*.ccx"
echo ""
echo -e "${YELLOW}⚠️  Adobe Preferences Required:${NC}"
echo "   Premiere: Preferences → Extensions → ✅ 'Allow unsigned extensions'"
echo "   AE: Preferences → Scripting & Expressions → ✅ 'Allow Scripts to Write Files'"
echo ""
echo -e "${CYAN}🎤 For voice control (optional):${NC}"
echo "   brew install uv"
echo "   uvx voice-mode-install --yes"
echo "   voicemode whisper service install"
echo "   voicemode kokoro install"
echo "   voicemode serve"
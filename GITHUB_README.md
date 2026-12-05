# Premiere AI Agent

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![Premiere Pro](https://img.shields.io/badge/Premiere_Pro-24.0%2B-purple.svg)](https://adobe.com/products/premiere)
[![After Effects](https://img.shields.io/badge/After_Effects-24.0%2B-purple.svg)](https://adobe.com/products/aftereffects)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)](https://typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![UXP](https://img.shields.io/badge/UXP-5.0-orange.svg)](https://developer.adobe.com/uxp/)

**AI-powered video editing for Premiere Pro & After Effects — natural language, transcription, voice control, and 28 Cole Bennett style presets.**

---

## 🎬 Demo

| Feature | Command |
|---------|---------|
| **Transcribe & Clean** | `"Transcribe A1, remove all 'um' and 'uh', delete silence > 0.5s"` |
| **Cole Bennett Glitch** | `"Apply cole-bennett-glitch to layer 1, intensity 0.8"` |
| **Beat-Sync RGB Split** | `"RGB split on beat, camera shake on the drop"` |
| **Voice Control** | *"Hey agent, add glitch transition at the chorus"* |
| **Round-Trip** | `"Edit in Premiere, send best takes to AE for glitch effects"` |

---

## ✨ Features

### 🎙️ **Transcription & Text-Based Editing** (Premiere)
- **Local Whisper** — Free, offline, no API costs (`faster-whisper` + CUDA)
- **Word-level timestamps** — Precise caption alignment
- **Speaker diarization** — Auto-label Speaker 1, Speaker 2...
- **Filler word removal** — "Remove um, uh, like, you know" with ripple delete
- **Silence deletion** — "Cut gaps > 0.5s" automatically
- **Search & extract** — "Find 'pricing discussion' → create subclips"

### ⚡ **After Effects Presets** (28 Cole Bennett Style)
| Category | Presets |
|----------|---------|
| **Glitch/Digital** | `cole-bennett-glitch`, `datamosh`, `pixel-sort` |
| **RGB/Color** | `rgb-split`, `chromatic-aberration`, `color-channel-offset` |
| **Shake/Motion** | `camera-shake`, `earthquake`, `handheld`, `whip-pan` |
| **Flash/Strobe** | `strobe`, `white-flash`, `lightning-flash` |
| **VHS/Retro** | `vhs-look`, `crt-monitor`, `film-grain` |
| **Speed** | `speed-ramp`, `freeze-frame`, `reverse-clip` |
| **Text** | `typewriter`, `glitch-text`, `kinetic-text`, `bounce-text` |
| **Transitions** | `zoom-transition`, `spin-transition`, `slide-transition`, `morph-transition` |

- **Beat-sync** — Audio reactive via expressions
- **Expressions** — `wiggle`, `ease`, `bounce` built-in
- **Adjustment layers** — Non-destructive application

### 🎤 **Voice Control** (via voicemode)
- **Wake words**: "Hey agent", "Okay premiere", "Agent"
- **Push-to-talk**: Hold `Ctrl+Space`
- **Continuous listening** — Background voice bridge
- **TTS confirmation** — "Executed 3 operations"

### 🔄 **Round-Trip Workflows**
Seamless Premiere ↔ After Effects coordination:
```
"Transcribe interview in Premiere, remove filler, cut silence.
 Send best takes to AE: glitch on hooks, RGB split on beat, kinetic typography."
```

---

## 🚀 Quick Start

### Prerequisites
- **Premiere Pro 24.0+** / **After Effects 24.0+**
- **Node.js 18+**
- **Python 3.10+** (for local Whisper)
- **Anthropic API Key** (Claude 3.5 Sonnet)
- **NVIDIA GPU** (recommended for Whisper speed)

### Automated Setup (Windows)

```powershell
# 1. Clone
git clone https://github.com/YOUR_USERNAME/premiere-ai-agent.git
cd premiere-ai-agent

# 2. Run setup (Admin PowerShell)
.\setup-all.ps1 -UseCuda

# 3. Add API key
notepad server\.env
# ANTHROPIC_API_KEY=sk-ant-your-key

# 4. Start services
# Terminal 1
cd server && npm start

# Terminal 2 (Premiere dev)
cd uxp-plugin && npm run watch

# Terminal 3 (AE dev)
cd ae-uxp-plugin && npm run watch

# 5. Install .ccx plugins in Adobe apps
# Window → Extensions → Install Extension
```

### Manual Setup

<details>
<summary>Click to expand</summary>

```bash
# Backend
cd server
npm install
cp .env.example .env
# Edit .env with ANTHROPIC_API_KEY
npm start

# Premiere UXP Plugin
cd ../uxp-plugin
npm install
npm run build  # or npm run watch for dev
# Install dist/*.ccx in Premiere

# After Effects UXP Plugin
cd ../ae-uxp-plugin
npm install
npm run build  # or npm run watch for dev
# Install dist/*.ccx in After Effects

# Local Whisper (optional but recommended)
cd ..
.\setup-whisper.ps1 -UseCuda
```

</details>

---

## 💻 Usage

### Premiere Pro Panel (Ctrl+Shift+A)

1. **Transcribe**: Select audio track → Click "Transcribe Track"
2. **Edit via text**: Type commands in chat:
   - `"Remove all filler words from captions"`
   - `"Delete silence longer than 0.5s"`
   - `"Find 'the drop' and mark it"`
3. **Traditional editing**: `"Cut 2s from V1 clips, add cross-dissolve"`

### After Effects Panel (Ctrl+Shift+E)

1. **Quick presets**: Click preset buttons (glitch, RGB split, shake, etc.)
2. **Custom**: Type preset name → "Apply Custom Preset"
3. **Natural language**: `"Add camera shake intensity 0.8 for 2 seconds"`
4. **Layer ops**: `"Precompose layers 1-3 as 'Verse 1'"`

### Voice Control

```bash
# Terminal 4: Voice Bridge
cd server && npm run voice

# Terminal 5: voicemode MCP
voicemode serve
```

Then in panel: Hold `Ctrl+Space` or say *"Hey agent, transcribe A1"*

---

## 🏗️ Architecture

```
┌─────────────┐     HTTP/WS      ┌─────────────┐     UXP API      ┌─────────────┐
│   React     │ ◄──────────────► │  Node.js    │ ◄─────────────► │  Premiere   │
│   Panels    │   Edit Plans     │  Backend    │   Commands      │   Pro       │
│  (PR + AE)  │   + STT Jobs     │  (LLM +     │   + Caption     │  (Running)  │
└─────────────┘                  │   STT +     │   Track Ops     └─────────────┘
                                 │   Voice)    │
                                 └─────────────┘
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                   ▼
            ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
            │ faster-whisper │   │  voicemode  │     │  Anthropic  │
            │  (Local STT)   │     │  (Voice I/O) │     │  (Claude)   │
            └─────────────┘     └─────────────┘     └─────────────┘
```

---

## 📁 Project Structure

```
premiere-ai-agent/
├── .github/                    # GitHub workflows (CI/CD)
├── server/                     # Node.js Backend
│   ├── index.js               # Main API (Premiere + AE + STT)
│   ├── voice-bridge.js        # voicemode integration
│   ├── package.json
│   └── .env.example
├── uxp-plugin/                # Premiere Pro UXP Plugin
│   ├── manifest.json          # UXP v5 manifest
│   └── src/
│       ├── main.ts            # Premiere operations
│       └── App.tsx            # React UI (Spectrum)
├── ae-uxp-plugin/             # After Effects UXP Plugin
│   ├── manifest.json
│   └── src/
│       ├── main.ts            # AE operations + 28 presets
│       └── App.tsx            # React UI with preset grid
├── setup-all.ps1              # Master Windows setup
├── setup-whisper.ps1          # Local Whisper installer
├── test-plan.js               # Test LLM plans
├── architecture.md            # Technical docs
├── README.md                  # This file
├── LICENSE                    # MIT License
├── CONTRIBUTING.md            # Contribution guide
└── .gitignore
```

---

## 🔧 Configuration

### Environment Variables (`server/.env`)

```env
# Required
ANTHROPIC_API_KEY=sk-ant-xxxxx

# Optional
OPENAI_API_KEY=sk-xxxxx          # Cloud Whisper fallback
PORT=3001                        # Backend port
LOG_LEVEL=debug                  # Logging level
```

### Adobe Preferences

**Premiere Pro:**
- Edit → Preferences → Extensions → ✅ "Allow unsigned extensions"

**After Effects:**
- Edit → Preferences → Scripting & Expressions → ✅ "Allow Scripts to Write Files and Access Network"

---

## 🎯 Example Prompts

### Premiere Editing
```text
"Cut 2 seconds from start of every clip on V1"
"Add cross-dissolve transitions between all clips on V1"
"Lower music track A2 by 6dB when dialogue on A1 is present"
"Color grade all clips: teal/orange look, contrast +20"
"Export 1080p H.264 to Desktop/final.mp4"
```

### Transcription & Text Editing
```text
"Transcribe dialogue on A1 with speaker diarization"
"Remove all 'um', 'uh', 'like', 'you know' from captions"
"Delete silence longer than 0.5 seconds from captions"
"Find 'the pricing section' in captions and extract as subclip"
"Mark all occurrences of 'deadline' in captions"
```

### After Effects Effects
```text
"Apply cole-bennett-glitch to layer 1, intensity 0.8"
"Add RGB split on beat to selected layer"
"Camera shake intensity 0.8 for 2 seconds"
"White flash at 0:30, then zoom transition to next clip"
"Create text 'DROP THE BEAT' with typewriter effect"
"Precompose layers 1-3 as 'Chorus'"
```

### Combined Workflows
```text
"Edit interview in Premiere: transcribe A1, remove filler, cut silence > 0.5s.
 Then send to AE: glitch on hooks, RGB split on beat, kinetic typography for lyrics."
```

---

## 💰 Cost Analysis

| Component | Cost | Notes |
|-----------|------|-------|
| **Local Transcription** | **FREE** | faster-whisper, offline, unlimited |
| **Claude 3.5 Sonnet API** | ~$3-5/mo | Heavy usage estimate |
| **voicemode (Voice I/O)** | **FREE** | Local STT/TTS |
| **Cole Bennett Presets** | **FREE** | Included |
| **Total Ongoing** | **~$3-5/month** | Just LLM API |

---

## 🖥️ Hardware Recommendations

| Spec | Minimum | Recommended | Your GTX 1660 Ti |
|------|---------|-------------|------------------|
| **GPU VRAM** | 4 GB | 8 GB+ | ✅ 6 GB (CUDA works!) |
| **RAM** | 16 GB | 32 GB+ | ✅ 64 GB |
| **CPU** | 4 cores | 8+ cores | ✅ 6C/12T |
| **Storage** | 512 GB SSD | 1 TB+ NVMe | ⚠️ Use external for media |

---

## 🤝 Contributing

We welcome contributions! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Quick Ideas
- 🎨 Add new Cole Bennett preset
- 🌐 Add DaVinci Resolve support
- 📊 Build web dashboard
- 🎙️ Improve voice recognition
- 📝 Improve documentation

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

## 🙏 Acknowledgments

- **faster-whisper** by SYSTRAN — Local STT engine
- **voicemode** — Voice I/O infrastructure
- **Anthropic** — Claude 3.5 Sonnet for planning
- **Adobe UXP Team** — Modern plugin platform
- **Cole Bennett** — Visual inspiration for presets

---

## 📞 Support

- 🐛 **Bug Reports**: [GitHub Issues](https://github.com/YOUR_USERNAME/premiere-ai-agent/issues)
- 💡 **Feature Requests**: [GitHub Discussions](https://github.com/YOUR_USERNAME/premiere-ai-agent/discussions)
- 📖 **Documentation**: [Wiki](https://github.com/YOUR_USERNAME/premiere-ai-agent/wiki)

---

**Built for creators who'd rather direct than click.** 🎬

*Star ⭐ this repo if it helps your workflow!*
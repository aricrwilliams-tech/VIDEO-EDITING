# Contributing to Premiere AI Agent

Thank you for your interest in contributing! This project aims to make video editing accessible through AI.

## 🚀 Quick Start for Contributors

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes
4. Run tests: `npm test` (when available)
5. Commit: `git commit -m 'Add amazing feature'`
6. Push: `git push origin feature/amazing-feature`
7. Open a Pull Request

## 📋 Development Setup

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/premiere-ai-agent.git
cd premiere-ai-agent

# Install all dependencies
cd server && npm install
cd ../uxp-plugin && npm install
cd ../ae-uxp-plugin && npm install

# Start dev servers
# Terminal 1: Backend
cd server && npm run dev

# Terminal 2: Premiere UXP
cd uxp-plugin && npm run watch

# Terminal 3: AE UXP
cd ae-uxp-plugin && npm run watch
```

## 🎯 Areas for Contribution

### High Priority
- [ ] **DaVinci Resolve support** - Python API integration
- [ ] **More AE presets** - Community requested effects
- [ ] **Web dashboard** - Monitor jobs, manage projects
- [ ] **Batch processing** - Multiple sequences/projects

### Medium Priority
- [ ] **Custom preset builder UI** - Visual preset creator
- [ ] **Premiere 25+ caption word API** - When available
- [ ] **AE native UXP effect params** - Better parameter access
- [ ] **Multi-language transcription** - Better diarization

### Good First Issues
- [ ] Add new Cole Bennett preset
- [ ] Improve error messages
- [ ] Add keyboard shortcuts
- [ ] Documentation improvements
- [ ] Test coverage

## 📝 Code Style

### TypeScript/React (UXP Plugins)
- Use functional components with hooks
- Follow Adobe Spectrum design system
- Type all props and state
- ESLint + Prettier (config in each plugin)

### JavaScript/Node (Backend)
- ES Modules (`type: "module"`)
- Async/await over promises
- Zod schemas for validation
- Structured logging

### Python (Whisper)
- Type hints where possible
- Follow PEP 8

## 🧪 Testing

```bash
# Test plan generation (no Adobe apps needed)
cd premiere-ai-agent
node test-plan.js

# Test transcription (requires faster-whisper)
cd server
npm run test:transcribe  # When implemented
```

## 🐛 Bug Reports

Please include:
1. **Environment**: OS, Premiere/AE version, Node version
2. **Steps to reproduce**
3. **Expected vs actual behavior**
4. **Console logs** (from panel and backend)
5. **Screenshots** if UI related

## 💡 Feature Requests

Open an issue with:
1. **Use case** - Why do you need this?
2. **Proposed solution** - How should it work?
3. **Alternatives considered**
4. **Priority** - Nice to have / Critical

## 📚 Adding New Presets (AE)

1. Add preset to `EFFECT_PRESETS` in `ae-uxp-plugin/src/main.ts`
2. Follow existing pattern:
```typescript
'preset-name': {
  name: 'Display Name',
  effects: [
    { name: 'Effect Name', params: { 'Param': value } }
  ]
}
```
3. Add to `PRESET_CATEGORIES` in `ae-uxp-plugin/src/App.tsx`
4. Test in After Effects
5. Submit PR

## 🎙️ Adding New Transcription Providers

1. Add function in `server/index.js`:
```typescript
async function transcribeWithNewProvider(audioPath, options) { ... }
```
2. Add to `processTranscriptionJob` switch
3. Update schema if needed
4. Document in README

## 🔒 Security

- Never commit API keys
- Use environment variables
- Report security issues privately

## 📄 License

By contributing, you agree your contributions will be licensed under MIT.

---

**Questions?** Open a Discussion or Issue!
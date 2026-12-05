# GitHub Deployment Guide

Follow these steps to push the Premiere AI Agent to your GitHub repository.

---

## 📋 Prerequisites

1. **GitHub account** — Create one at [github.com](https://github.com)
2. **Git installed** — `winget install Git.Git` or download from [git-scm.com](https://git-scm.com)
3. **GitHub CLI (optional)** — `winget install GitHub.cli` for easier auth

---

## 🚀 Step-by-Step Deployment

### 1. Create GitHub Repository

**Option A: Via Web (Recommended)**
1. Go to https://github.com/new
2. Repository name: `premiere-ai-agent`
3. Description: `AI-powered video editing for Premiere Pro & After Effects`
4. **Public** (recommended for open source) or **Private**
5. **DO NOT** initialize with README, .gitignore, or license (we have our own)
6. Click **Create repository**

**Option B: Via GitHub CLI**
```bash
gh repo create premiere-ai-agent --public --description "AI-powered video editing for Premiere Pro & After Effects"
```

---

### 2. Initialize Local Git Repository

```powershell
# Navigate to project
cd C:/Users/caket/premiere-ai-agent

# Initialize git
git init

# Add all files
git add .

# Create initial commit
git commit -m "feat: Initial release - Premiere + AE AI Agent with transcription, voice control, and Cole Bennett presets"

# Set main branch
git branch -M main
```

---

### 3. Connect to GitHub & Push

**Option A: HTTPS (with Personal Access Token)**
```bash
# Add remote (replace YOUR_USERNAME)
git remote add origin https://github.com/YOUR_USERNAME/premiere-ai-agent.git

# Push (will prompt for username/PAT)
git push -u origin main
```

**Option B: SSH (Recommended)**
```bash
# Generate SSH key if needed
ssh-keygen -t ed25519 -C "your@email.com"

# Add to SSH agent
ssh-add ~/.ssh/id_ed25519

# Copy public key to GitHub: https://github.com/settings/keys
cat ~/.ssh/id_ed25519.pub

# Add remote with SSH
git remote add origin git@github.com:YOUR_USERNAME/premiere-ai-agent.git

# Push
git push -u origin main
```

**Option C: GitHub CLI (Easiest)**
```bash
# Authenticate
gh auth login

# Create repo and push
gh repo create premiere-ai-agent --public --source=. --push
```

---

### 4. Configure Repository Settings

After pushing, configure these in GitHub:

#### Branch Protection (Settings → Branches)
```
Branch: main
✅ Require pull request reviews
✅ Require status checks to pass
  ✅ lint-and-test
  ✅ build-plugins
✅ Require branches to be up to date
✅ Include administrators
```

#### Secrets (Settings → Secrets and variables → Actions)
```
ANTHROPIC_API_KEY = sk-ant-your-key-here
# Optional for CI testing
OPENAI_API_KEY = sk-your-key-here
```

#### Environments (Settings → Environments)
Create `production` environment for release workflow.

---

### 5. Enable GitHub Features

- **Issues**: ✅ Enabled
- **Discussions**: ✅ Enabled (Settings → General → Features)
- **Wiki**: ✅ Enabled
- **Projects**: ✅ Enabled
- **Sponsorships**: Optional

---

### 6. Create First Release

```bash
# Tag a version
git tag -a v0.1.0 -m "Release v0.1.0: Initial public release"
git push origin v0.1.0
```

This triggers the release workflow which:
1. Builds both UXP plugins
2. Creates GitHub Release with `.ccx` files attached
3. Publishes Docker image to GHCR

---

## 🐳 Docker Deployment (Optional)

### Build & Run Locally
```bash
# Copy env file
cp .env.docker.example .env
# Edit .env with your keys

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f backend
```

### Production Deploy
```bash
# With Redis for job queue
docker-compose --profile production up -d

# Scale backend
docker-compose up -d --scale backend=3
```

---

## 📦 Repository Structure After Deploy

```
https://github.com/YOUR_USERNAME/premiere-ai-agent
├── .github/workflows/ci.yml     # CI/CD pipeline
├── server/                      # Backend API
├── uxp-plugin/                  # Premiere Panel
├── ae-uxp-plugin/               # AE Panel
├── docker-compose.yml           # Local dev stack
├── Dockerfile                   # Production image
├── README.md                    # GitHub README (GITHUB_README.md)
├── LICENSE                      # MIT License
├── CONTRIBUTING.md              # Contribution guide
└── GITHUB_DEPLOY.md             # This file
```

---

## 🔄 Ongoing Development

### Feature Branch Workflow
```bash
# New feature
git checkout -b feature/amazing-feature
# ... make changes ...
git commit -m "feat: Add amazing feature"
git push origin feature/amazing-feature
# Open PR on GitHub
```

### Release Process
```bash
# Update version in package.json files
# Create changelog entry
git tag -a v0.2.0 -m "Release v0.2.0: New presets, bug fixes"
git push origin v0.2.0
# GitHub Actions builds & releases automatically
```

---

## 🎯 Post-Deployment Checklist

- [ ] Repository public/private as intended
- [ ] Branch protection enabled
- [ ] Secrets configured for CI
- [ ] First release created (v0.1.0)
- [ ] README renders correctly on GitHub
- [ ] Issues/Discussions enabled
- [ ] Docker image builds on GHCR
- [ ] UXP plugins attach to releases
- [ ] Documentation links work

---

## 🆘 Troubleshooting

### Push Rejected (Large Files)
```bash
# Check for large files
git ls-files | xargs ls -la | sort -k5 -nr | head -20

# If .ccx files are large, use Git LFS
git lfs install
git lfs track "*.ccx"
git add .gitattributes
git commit -m "Add Git LFS for plugin binaries"
```

### Authentication Failed
```bash
# HTTPS: Use Personal Access Token (not password)
# Generate at: https://github.com/settings/tokens
# Scope: repo, workflow

# SSH: Verify key added to GitHub
ssh -T git@github.com
```

### CI Failing
- Check Actions tab for logs
- Common: Missing secrets, TypeScript errors
- Run locally: `cd server && npm run lint`

---

## 📞 Need Help?

- **GitHub Docs**: https://docs.github.com
- **GitHub CLI**: `gh --help`
- **Project Issues**: Open issue on your repo

---

**Happy coding! 🎬✨**
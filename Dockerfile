# Premiere AI Agent - Docker Image
# Multi-stage build for minimal production image

# ===== BASE STAGE =====
FROM node:20-alpine AS base

# Install system dependencies
RUN apk add --no-cache \
    python3 \
    py3-pip \
    ffmpeg \
    git \
    curl

# Install faster-whisper (CPU version for Docker)
RUN pip3 install --no-cache-dir \
    faster-whisper \
    torch \
    torchaudio \
    --index-url https://download.pytorch.org/whl/cpu

# Create app user
RUN addgroup -g 1000 -S appgroup && \
    adduser -u 1000 -S appuser -G appgroup

WORKDIR /app

# ===== DEPENDENCIES STAGE =====
FROM base AS deps

# Copy package files
COPY server/package*.json ./server/
COPY uxp-plugin/package*.json ./uxp-plugin/
COPY ae-uxp-plugin/package*.json ./ae-uxp-plugin/

# Install dependencies
RUN cd server && npm ci --only=production
RUN cd uxp-plugin && npm ci --only=production
RUN cd ae-uxp-plugin && npm ci --only=production

# ===== BUILD STAGE =====
FROM base AS builder

COPY --from=deps /app/server/node_modules ./server/node_modules
COPY --from=deps /app/uxp-plugin/node_modules ./uxp-plugin/node_modules
COPY --from=deps /app/ae-uxp-plugin/node_modules ./ae-uxp-plugin/node_modules

COPY . .

# Build UXP plugins (requires UXP dev tool)
RUN cd uxp-plugin && npm run build 2>/dev/null || echo "UXP build skipped in Docker"
RUN cd ae-uxp-plugin && npm run build 2>/dev/null || echo "UXP build skipped in Docker"

# ===== PRODUCTION STAGE =====
FROM base AS production

# Copy built files
COPY --from=deps /app/server/node_modules ./server/node_modules
COPY server/package*.json ./server/
COPY server/index.js ./server/
COPY server/voice-bridge.js ./server/
COPY server/.env.example ./server/

# Copy built plugins (if they exist)
COPY --from=builder /app/uxp-plugin/dist ./uxp-plugin/dist
COPY --from=builder /app/ae-uxp-plugin/dist ./ae-uxp-plugin/dist

# Create necessary directories
RUN mkdir -p /app/data /app/logs /app/tmp && \
    chown -R appuser:appgroup /app

USER appuser

WORKDIR /app/server

# Expose ports
EXPOSE 3001 3002 3003

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:3001/api/health || exit 1

# Start server
CMD ["node", "index.js"]
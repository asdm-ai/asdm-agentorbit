# Stage 1: Build — leverage pnpm store cache
FROM node:22-alpine AS builder

RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

WORKDIR /app

# 1. Copy dependency declaration files first (leverage Docker layer cache)
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY server/package.json ./server/

# 2. Install dependencies (--frozen-lockfile ensures consistency)
RUN pnpm install --frozen-lockfile

# 3. Copy source code and build
COPY server/ ./server/

WORKDIR /app/server
RUN pnpm build

# Stage 2: Production
FROM node:22-alpine

RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

# Install su-exec for dropping privileges in entrypoint
RUN apk add --no-cache su-exec

WORKDIR /app

# Copy dependency declaration files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY server/package.json ./server/

# Install production dependencies only
RUN pnpm install --prod --frozen-lockfile

# Copy built server
COPY --from=builder /app/server/dist ./server/dist

# Copy K8s templates and config files (required at runtime)
COPY server/config ./server/config

# Copy entrypoint script
COPY server/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

WORKDIR /app/server

# Create non-root user and data directories (no build-time DOCKER_GID needed)
# Docker group membership is handled at runtime by docker-entrypoint.sh
RUN addgroup -g 1001 -S nodejs && \
    adduser -u 1001 -G nodejs -S -H -D nodejs && \
    mkdir -p data uploads && \
    chown -R nodejs:nodejs /app

# Entrypoint runs as root to allow group modification, then drops to nodejs
ENTRYPOINT ["docker-entrypoint.sh"]

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=15s \
  CMD node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]

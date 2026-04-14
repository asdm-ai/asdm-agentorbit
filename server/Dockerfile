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

WORKDIR /app/server

# Docker GID build argument (must match host Docker group GID for socket access)
ARG DOCKER_GID=988

# Create non-root user with Docker group membership and data directories
# Handle GID conflict: if GID already exists, reuse that group as docker group
RUN EXISTING_GROUP=$(getent group ${DOCKER_GID} | cut -d: -f1) && \
    if [ -n "$EXISTING_GROUP" ]; then \
      DOCKER_GROUP_NAME="$EXISTING_GROUP"; \
    else \
      addgroup -g ${DOCKER_GID} -S docker && DOCKER_GROUP_NAME="docker"; \
    fi && \
    addgroup -g 1001 -S nodejs && \
    adduser -u 1001 -G nodejs -S -H -D nodejs && \
    addgroup nodejs ${DOCKER_GROUP_NAME} && \
    mkdir -p data uploads && \
    chown -R nodejs:nodejs /app

USER nodejs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=15s \
  CMD node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]

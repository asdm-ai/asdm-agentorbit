# Stage 1: Build
FROM node:22-alpine AS builder

# Install pnpm
RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

WORKDIR /app

# Copy workspace config files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY server/package.json ./server/

# Install dependencies
RUN pnpm install

# Copy server source
COPY server/ ./server/

# Build
WORKDIR /app/server
RUN pnpm build

# Stage 2: Production
FROM node:22-alpine

# Install pnpm for production
RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

WORKDIR /app

# Copy workspace config files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY server/package.json ./server/

# Install production dependencies only
RUN pnpm install --prod

# Copy built server
COPY --from=builder /app/server/dist ./server/dist

WORKDIR /app/server

# Create uploads directory and non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    mkdir -p uploads && \
    chown -R nodejs:nodejs /app
USER nodejs

EXPOSE 3001

CMD ["node", "dist/index.js"]

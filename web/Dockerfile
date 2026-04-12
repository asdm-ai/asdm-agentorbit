# Stage 1: Build
FROM node:22-alpine AS builder

ARG BASE_PATH=/

RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

WORKDIR /app

# Copy dependency declaration files first (leverage Docker layer cache)
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY web/package.json ./web/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy web source
COPY web/ ./web/

# Build with base path
WORKDIR /app/web
RUN VITE_BASE_PATH=${BASE_PATH} pnpm build

# Stage 2: Production
FROM nginx:alpine

# Create non-root user for nginx
RUN addgroup -S nginx-app && adduser -S nginx-app -G nginx-app && \
    chown -R nginx-app:nginx-app /usr/share/nginx/html && \
    chown -R nginx-app:nginx-app /var/cache/nginx && \
    chown -R nginx-app:nginx-app /var/log/nginx && \
    touch /var/run/nginx.pid && \
    chown -R nginx-app:nginx-app /var/run/nginx.pid

# Copy built files and nginx config
COPY --from=builder /app/web/dist /usr/share/nginx/html
COPY web/nginx.conf /etc/nginx/conf.d/default.conf

USER nginx-app

EXPOSE 5183

HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=10s \
  CMD wget -qO- http://localhost:5183/ > /dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]

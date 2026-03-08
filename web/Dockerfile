# Stage 1: Build
FROM node:22-alpine AS builder

# Build argument for base path (e.g., '/_digidev' for subpath deployment)
ARG BASE_PATH=/

# Install pnpm
RUN corepack enable && corepack prepare pnpm@8.15.0 --activate

WORKDIR /app

# Copy workspace config files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY web/package.json ./web/

# Install dependencies
RUN pnpm install

# Copy web source
COPY web/ ./web/

# Build with base path
WORKDIR /app/web
RUN VITE_BASE_PATH=${BASE_PATH} pnpm build

# Stage 2: Production
FROM nginx:alpine

COPY --from=builder /app/web/dist /usr/share/nginx/html
COPY web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 5183

CMD ["nginx", "-g", "daemon off;"]

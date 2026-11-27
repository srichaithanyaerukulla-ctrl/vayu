# ─── Stage 1: Build Frontend & Server Bundle ──────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies (layer cache)
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps

# Copy source
COPY . .

# Build Vite client + esbuild server bundle (dist/server.mjs)
RUN npm run build

# ─── Stage 2: Production Container ───────────────────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Install production dependencies only
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps --omit=dev

# Copy compiled bundles from builder
COPY --from=builder /app/dist ./dist

# Copy optional environment file template
COPY .env.example ./.env.example

EXPOSE 3000

# Run standalone bundled server
CMD ["node", "dist/server.mjs"]

# syntax=docker/dockerfile:1
#
# Build context is the REPOSITORY ROOT — this is an npm workspaces monorepo and the
# only package-lock.json lives there.
#
#   docker build -f web/Dockerfile -t fleet-web .
#
# Requires `output: 'standalone'` in next.config.js, which emits a self-contained
# server bundle so the runtime stage carries no node_modules tree of its own.

FROM node:18-alpine AS base
WORKDIR /app

# ── Dependencies ─────────────────────────────────────────────────────────────
# Every workspace manifest must be present for `npm ci` to resolve the lockfile.
FROM base AS deps
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY web/package.json ./web/
COPY mobile/package.json ./mobile/
RUN npm ci --workspace=web

# ── Build ────────────────────────────────────────────────────────────────────
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY web ./web
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* values are inlined at build time, so the API URL must be supplied
# here rather than at container start.
ARG NEXT_PUBLIC_API_URL=http://localhost:3000/api
ARG NEXT_PUBLIC_ENVIRONMENT=production
ARG NEXT_PUBLIC_SENTRY_DSN=
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_ENVIRONMENT=$NEXT_PUBLIC_ENVIRONMENT
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
WORKDIR /app/web
RUN npm run build

# ── Runtime ──────────────────────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3001
ENV HOSTNAME=0.0.0.0

# In a monorepo the standalone output preserves the workspace layout, so server.js
# sits at .next/standalone/web/server.js.
COPY --from=build --chown=node:node /app/web/.next/standalone ./
COPY --from=build --chown=node:node /app/web/.next/static ./web/.next/static
# No web/public directory exists yet; add a COPY for it if static assets are added.

USER node

EXPOSE 3001

CMD ["node", "web/server.js"]

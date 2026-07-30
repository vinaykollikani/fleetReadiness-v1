# syntax=docker/dockerfile:1
#
# Build context is the REPOSITORY ROOT. Two reasons:
#   1. This is an npm workspaces monorepo — the only package-lock.json is at the root.
#   2. Migrations and seeds live in /database, outside backend/.
#
#   docker build -f backend/Dockerfile -t fleet-backend .

FROM node:18-alpine AS base
WORKDIR /app

# ── Production dependencies ──────────────────────────────────────────────────
# Every workspace manifest must be present for `npm ci` to resolve the lockfile,
# even though only backend's dependencies are installed.
FROM base AS deps
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY web/package.json ./web/
COPY mobile/package.json ./mobile/
RUN npm ci --omit=dev --workspace=backend

# ── Compile TypeScript ───────────────────────────────────────────────────────
FROM base AS build
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY web/package.json ./web/
COPY mobile/package.json ./mobile/
RUN npm ci --workspace=backend
COPY backend/tsconfig.json ./backend/
COPY backend/src ./backend/src
RUN npm run build --workspace=backend

# ── Runtime ──────────────────────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production

# npm workspaces hoists every dependency to the root node_modules — there is no
# per-workspace node_modules to copy.
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
# knexfile and migrations aren't compiled into dist/, but `npm run db:migrate` needs
# them. ts-node is a devDependency, so migrations run as a separate release task
# (e.g. `npm ci && npm run db:migrate` in a job container), not from this image.
COPY --chown=node:node backend/knexfile.ts ./backend/
COPY --chown=node:node backend/package.json ./backend/
COPY --chown=node:node database ./database
COPY --chown=node:node package.json ./

WORKDIR /app/backend

# Run unprivileged. node:alpine ships a `node` user for exactly this.
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

CMD ["node", "dist/index.js"]

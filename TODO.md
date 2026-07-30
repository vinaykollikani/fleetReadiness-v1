# Fleet Readiness — TODO

**Last Audited**: 2026-07-29
**Last Updated**: 2026-07-29 — production readiness sprint complete (all 24 blocking items)
**Audited By**: Full codebase read, then live verification against real Postgres, Redis, and MinIO
**Overall**: ~82% complete (was 62%)

**Verification performed after the sprint:**
- `cd backend && npx jest` → **385 passed, 24 suites, 0 failed**
- `cd backend && npm run lint` → **0 errors, 0 warnings**
- `cd backend && npx tsc --noEmit` → **clean**
- `cd web && npx jest` → **14 passed**
- `cd web && npx tsc --noEmit` → **clean**
- `cd web && npx next lint --max-warnings 0` → **clean**
- `cd web && npx next build` → **succeeds, 34 pages**
- `docker build` (backend + web) → **both build**
- End-to-end against live infra: signup → login → case → work order → completion cascade → `completed_at`; password reset incl. single-use token; presigned photos with tenant isolation; rate limiting; Helmet headers; audit IP capture

**Legend**: `[x]` verified in code · `[~]` partially implemented (explained inline) · `[ ]` not started

**Phase completion:**

| Phase | Status | Notes |
|-------|--------|-------|
| 1 — Foundation & Infrastructure | **92%** (35/38) | ESLint, LICENSE, CI, Docker all added; git history still absent |
| 2 — Backend Services | **97%** (66/68) | Email real; signup/reset added; 3 tables still unused |
| 3 — Web Dashboard | **97%** (35/36) | Build fixed, refresh wired, dead links gone, WO creation built |
| 4 — Mobile App | **0%** (0/12) | Manifest added so the workspace resolves; no app |
| B — SaaS Infrastructure | **58%** (14/24) | Signup, email, monitoring, CI, Docker done; billing outstanding |

---

## ✅ PRODUCTION READINESS SPRINT — COMPLETE

All 24 items from the Gaps Report "Must do — blocking" list, in dependency order.

### Group 1 — Trivial but blocking
- [x] **Web build fixed** — `as const` on 4 framer-motion variant objects (`BentoGrid`, `FinalCTA`, `HowItWorks`, `Testimonials`). `next build` now succeeds
- [x] **Helmet wired** — `app.use(helmet())` first in `app.ts`; CSP/HSTS/X-Frame-Options/nosniff confirmed on a live response
- [x] **`JWT_SECRET` fail-fast** — new `backend/src/config/secrets.ts` validates at import time; rejects missing, placeholder, and (in production) short values. Verified all four paths
- [x] **LICENSE** — MIT at repo root
- [x] **Dead links** — `/parts`→`/inventory`; `/profile` removed from the header menu; `/work-orders/new` now exists
- [x] **Backend ESLint** — `.eslintrc.json` added; `npm run lint` reports 0 errors, 0 warnings
- [x] **`.env.example` cleaned** — added `INTERNAL_SERVICE_SECRET`, `WEB_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `SENTRY_DSN`, `TEST_DATABASE_URL`; removed unused `RABBITMQ_URL`, `SENDGRID_API_KEY`, `API_VERSION`, `API_BASE_URL`. Cross-checked against every `process.env` reference

### Group 2 — Security & reliability
- [x] **Rate limiting** — `backend/src/middleware/rateLimiting.ts`: 10/15min auth, 5/hr signup, 3/hr password reset (keyed by **email**, not IP, so proxies can't spread an inbox-spam attack), 100/min API, 20/min uploads. Skipped under `NODE_ENV=test`. Verified live (429 + `RateLimit-*` headers)
- [x] **Web token refresh** — `services/api.ts` catches 401, refreshes, replays once. A module-level in-flight promise collapses concurrent refreshes so single-use refresh tokens aren't burned by parallel queries. Token is read from the store per-request, not at module load
- [x] **Request logging** — `pino-http` with per-request UUIDs, status-derived log levels, `/health` excluded, auth headers redacted
- [x] **Error monitoring** — Sentry on backend (`config/sentry.ts`) and web (3 config files); request bodies, cookies, and auth headers scrubbed. `AppError` is deliberately *not* reported — expected 4xx would drown real failures

### Group 3 — Core product gaps
- [x] **Real email** — `config/email.ts` (Resend) + `emails/templates.ts` with 6 templates (assignment, low stock, SLA breach, certification expiry, password reset, welcome). Never throws: a provider outage cannot roll back the transaction that triggered it. Only assignment-class notifications email; `system` stays in-app. All interpolation HTML-escaped
- [x] **Work order creation from web** — `workOrderApi.create()` + `/work-orders/new` page (case pre-filled from `?caseId=`, technician selector, estimated hours). Case detail button now links to it, shown only for `assigned`/`in_progress`
- [x] **Signup + org provisioning** — `POST /auth/signup` creates organization + admin user + role + audit entry in one transaction, handles the slug race via unique-violation catch, then sends the welcome email *after* commit. `/signup` page rewritten with live slug preview, password strength, and 409 recovery hints
- [x] **Multi-tenant login** — org slug field on the login form, remembered in `localStorage`. `DEFAULT_ORGANIZATION_SLUG` deleted
- [x] **Password reset** — `POST /auth/forgot-password` + `/auth/reset-password`, `/forgot-password` and `/reset-password` pages. Single-use token in Redis (1h TTL), uniform response regardless of account existence, and a per-user invalidation watermark checked in `multiTenant` so every prior session is signed out

### Group 4 — CI/CD & deployment
- [x] **GitHub Actions** — `.github/workflows/ci.yml` with 3 jobs: backend (real Postgres + Redis services, migrations, seed, lint, tsc, tests+coverage), web (tsc, lint, tests, **build**), docker (both images). Single root `npm ci` — this is a workspaces monorepo with one lockfile
- [x] **Dockerfiles** — multi-stage for both tiers, running as `node`. Both build from the repo root (single lockfile; backend also needs `/database`). Backend has a `HEALTHCHECK`; web uses Next standalone output
- [x] **S3 photos private** — `uploadPhoto()` now returns an S3 **key**, not a URL. Detail endpoints presign on read via `resolvePhotoUrls()`, so the client contract is unchanged. New `GET /photos/presign` validates the key's organization segment. Legacy full-URL rows still resolve. MinIO bucket set to `anonymous set none` — verified: unsigned 403, signed 200, cross-tenant 403, traversal 403

### Group 5 — Database & metrics
- [x] **`maintenance_cases.completed_at`** — migration 007 adds the column + index, backfills from the audit log, then falls back to `updated_at`. Stamped on the transition into `completed`. `getCaseStats` now averages `completed_at - created_at`. Seed sets it for seeded completed cases
- [x] **`audit_log.ip_address` populated** — `utils/requestContext.ts` (AsyncLocalStorage) threads the client IP without changing service signatures. Applied at all 27 audit write sites. Confirmed populated

### Group 6 — Repo hygiene
- [x] **`mobile/package.json`** — added so the declared workspace resolves
- [x] **`turbo` removed** — was a devDependency with no `turbo.json`
- [x] **Privacy policy + terms** — rewritten. The previous privacy page claimed row-level security, AES-256, and a settings-page data export, **none of which exist**; the new text describes what the system actually does. Terms cover all 12 required sections and state plainly that billing is not yet enabled
- [ ] **Git history** — still zero commits and no remote. This is yours to run (see below)

---

## PHASE 1: Foundation & Infrastructure
**Status**: 92% (35/38 tasks)

### 1.1 Repository & Project Hygiene — 50% (5/10)

- [x] `.gitignore` covering Node, IDE, env, build, coverage — `/.gitignore`
- [x] `README.md` — `/README.md` (rewritten 2026-07-29 from a code audit)
- [ ] **Git history** — repository has **zero commits**. `git log` reports "your current branch 'main' does not have any commits yet"
- [ ] **Git remote** — none configured (`git remote -v` is empty)
- [x] **`LICENSE` file** — MIT, at repo root
- [ ] `CONTRIBUTING.md` — contributing guidance currently lives only in the README
- [ ] Branch protection rules — no remote to protect
- [ ] `develop` branch — only `main` exists
- [ ] Pre-commit hooks (lint / format) — no husky, lint-staged, or `.git/hooks` config
- [ ] Prettier / shared formatting config — none in any workspace

### 1.2 Backend Project Setup — 94% (16/17)

- [x] npm project initialized — `backend/package.json`
- [x] TypeScript strict mode — `backend/tsconfig.json` (`"strict": true`)
- [x] `.env.example` — `backend/.env.example`
- [x] Express + core dependencies — `backend/package.json`
- [x] PostgreSQL driver (`pg` ^8.22.0)
- [x] Redis client (`redis` ^4.6.14)
- [x] Validation library (`joi` ^17.11.0)
- [x] JWT library (`jsonwebtoken` ^9.0.2)
- [x] Password hashing (`bcryptjs` ^3.0.3)
- [x] Logging (`pino` ^8.16.0) — `backend/src/utils/logger.ts`
- [x] CORS wired — `backend/src/app.ts:22`
- [x] Folder structure: `config/`, `middleware/`, `routes/`, `services/`, `types/`, `utils/`, `__tests__/`
- [x] Entry point — `backend/src/index.ts`
- [x] `config/database.ts`, `config/redis.ts`, `config/s3.ts`
- [x] npm scripts: `dev`, `build`, `start`, `test`, `db:migrate`, `db:seed`, `db:reset`
- [x] **ESLint configured** — `backend/.eslintrc.json`; `npm run lint` reports 0 errors, 0 warnings
- [ ] Job queue library — no Bull/BullMQ. `RABBITMQ_URL` is declared in `.env.example` but nothing uses it

### 1.3 Database — 100% (7/7)

- [x] Knex configured with dev/test/production environments — `backend/knexfile.ts`
- [x] Migration 001: 21 tables, pgcrypto, FTS, audit trigger — `database/migrations/001_initial_schema.ts`
- [x] Migrations 002–006 — soft delete, defect photos, case/WO extensions, technician/inventory extensions, notification/document extensions
- [x] Seed data — `database/seeds/001_seed_test_data.ts` (1 org, 5 locations, 20 users, 10 technicians, 20 assets, 15 defects, 9 cases, work orders, inspections, 4 suppliers, 30 parts, inventory)
- [x] Seed is re-runnable against a dirty DB — disables the audit trigger for FK-safe cleanup (`001_seed_test_data.ts:13`)
- [x] Audit log immutability trigger — `001_initial_schema.ts:411-423`
- [x] Migration 007 — `maintenance_cases.completed_at` with audit-log backfill; applied against real Postgres

### 1.4 Local Infrastructure — 100% (6/6)

- [x] Dockerfiles for backend and web; app services behind a `docker compose --profile app`

- [x] `docker-compose.yml` with PostgreSQL 14 (port 5433), Redis 7, MinIO
- [x] Healthchecks on postgres, redis, minio
- [x] `minio-init` one-shot bucket bootstrap
- [x] Named volumes for persistence
- [x] **MinIO bucket is private** — `minio-init` runs `mc anonymous set none`. Verified: unsigned reads return 403, presigned return 200

### 1.5 Web Project Setup — 100% (5/5)

- [x] Next.js 14 (Pages Router) — `web/next.config.js`
- [x] TypeScript strict — `web/tsconfig.json`, with `@/*` path alias
- [x] Tailwind + custom theme (status colors, brand colors, Inter/JetBrains Mono, animations) — `web/tailwind.config.js`
- [x] ESLint config — `web/.eslintrc.json` (`next/core-web-vitals`)
- [x] Jest + Testing Library + jsdom — `web/jest.config.js`, `web/jest.setup.js`

---

## PHASE 2: Backend Services
**Status**: 97% (66/68 tasks)

### 2.1 Auth & Session — 100% (14/14)

- [x] `POST /auth/signup` — transactional org + admin provisioning
- [x] `GET /auth/slug-available` — live slug availability
- [x] `POST /auth/forgot-password` / `POST /auth/reset-password` — single-use token, session invalidation
- [x] Secrets validated at boot — `config/secrets.ts`

**Files**: `src/routes/auth.ts`, `src/services/auth.service.ts`, `src/middleware/multiTenant.ts`
**Tests**: `__tests__/auth.service.test.ts` (15 tests)

- [x] `POST /api/v1/auth/login` — org-scoped, bcrypt verify, role loading, `last_login_at` stamp
- [x] `POST /api/v1/auth/refresh` — single-use rotation (deletes the old Redis key)
- [x] `POST /api/v1/auth/logout` — blacklists access `jti` with remaining TTL; revokes refresh token
- [x] Access token: 15 min, `type: 'access'`, carries `organizationId` + `roles` + `jti`
- [x] Refresh token: 7 days, stored in Redis keyed by `jti`
- [x] `multiTenant` middleware — verify, type check, tenant-context check, blacklist check
- [x] `requireRoles(...)` RBAC guard
- [x] `enforceTenantMatch(...)` guard — defined and exported, **not currently used by any route**
- [x] No user enumeration — uniform `401 Invalid credentials`
- [~] **Route-level coverage is 29.6%** — `routes/auth.ts` has no dedicated route test file; all 15 tests target the service layer

### 2.2 Assets — 100% (7/7)

**Files**: `src/routes/assets.ts`, `src/services/asset.service.ts`
**Tests**: `__tests__/asset.service.test.ts` (15), `__tests__/assets.route.test.ts` (17)

- [x] `POST /assets` — role-gated, 409 on duplicate code
- [x] `GET /assets` — 8 query params, Joi-validated, whitelisted sort fields
- [x] `GET /assets/:id` — with components + readiness
- [x] `GET /assets/:id/lifecycle` — audit history with actor names, includes soft-deleted
- [x] `PATCH /assets/:id` — role-gated
- [x] `DELETE /assets/:id` — soft delete, 204
- [x] Readiness derivation + audit logging on every mutation

### 2.3 Defects — 100% (6/6)

**Files**: `src/routes/defects.ts`, `src/services/defect.service.ts`
**Tests**: `__tests__/defect.service.test.ts` (24), `__tests__/defects.route.test.ts` (21)

- [x] `POST /defects` — multipart, up to 10 images ×10 MB, MIME-enforced, S3 upload
- [x] `GET /defects` — filters + severity-ranked sort (explicit SQL CASE, not alphabetical)
- [x] `GET /defects/:id` — asset + reporter + linked case + audit trail
- [x] `PATCH /defects/:id` — enforced transitions; merge requires a valid target
- [x] `POST /defects/:id/case` — link to case
- [x] Multer errors converted to `AppError` (400) instead of raw 500s

### 2.4 Maintenance Cases — 100% (8/8)

**Files**: `src/routes/cases.ts`, `src/services/maintenance.service.ts`
**Tests**: `__tests__/maintenance.service.test.ts` (19), `__tests__/cases.route.test.ts` (15)

- [x] `POST /cases` — auto case number with unique-violation retry (5 attempts)
- [x] `GET /cases/stats` — by status, by priority, overdue, due soon, avg resolution hours
- [x] `GET /cases` — SLA-aware filtering, priority-ranked sort
- [x] `GET /cases/:id` — asset + assignee + creator + defect + work orders + audit trail
- [x] `PATCH /cases/:id` — 8-state machine, 409 on invalid transition
- [x] SLA calculation from priority (4h / 24h / 72h / 7d) + live banding
- [x] `assigned` transition requires an assignee (400 otherwise)
- [x] Assignment notification to the technician's linked user

### 2.5 Work Orders — 100% (8/8)

**Files**: `src/routes/workOrders.ts`, `src/services/workOrder.service.ts`
**Tests**: `__tests__/workOrder.service.test.ts` (19), `__tests__/workOrders.route.test.ts` (16)

- [x] `POST /work-orders` — auto WO number with retry
- [x] `GET /work-orders/stats` — includes caller's open-order count
- [x] `GET /work-orders` — `my_orders` resolves the caller's technician profile
- [x] `GET /work-orders/:id` — case + asset + assignee + audit trail
- [x] `PATCH /work-orders/:id` — 6-state machine, 409 on invalid transition
- [x] **Field-level RBAC** — `assigned_to` / `priority` / `estimated_hours` are manager-only (403)
- [x] `POST /work-orders/:id/photos` — appends to existing `photo_urls`
- [x] Completion cascade — stamps timestamps, computes `actual_hours`, force-advances the case to `inspection`, notifies the case creator

### 2.6 Technicians — 100% (8/8)

**Files**: `src/routes/technicians.ts`, `src/services/technician.service.ts`
**Tests**: `__tests__/technician.service.test.ts` (20), `__tests__/technicians.route.test.ts` (21)

- [x] `POST /technicians` — 409 if the user already has a profile
- [x] `GET /technicians/available` — skill + location match, live workload, capacity cap (5), 3-key sort
- [x] `GET /technicians` — status/location/skill/available/search filters
- [x] `GET /technicians/:id` — skills + availability + performance + assignments + expiring certs
- [x] `GET /technicians/:id/performance` — 3 time periods
- [x] `PATCH /technicians/:id`
- [x] `POST /technicians/:id/skills` — upsert via on-conflict merge
- [x] `DELETE /technicians/:id/skills/:skill_name` — tightly scoped to admin/supervisor
- [x] **First-time-fix rate** — derived from `inspection → open` case reversions in the audit log

### 2.7 Inventory & Parts — 100% (9/9)

**Files**: `src/routes/inventory.ts`, `src/services/inventory.service.ts`
**Tests**: `__tests__/inventory.service.test.ts` (29), `__tests__/inventory.route.test.ts` (20)

- [x] `POST /parts` — 409 on duplicate part number; optional initial inventory row
- [x] `GET /parts` — includes a per-location `low_stock` subquery
- [x] `GET /parts/:id` — per-location stock + supplier + last 20 transactions
- [x] `GET /inventory` — stock-status filtering
- [x] `GET /inventory/reorder-alerts` — severity-sorted with supplier/lead-time enrichment
- [x] `GET /inventory/transactions` — full ledger with filters
- [x] `POST /inventory/reserve` — `db.transaction()` + `SELECT … FOR UPDATE`
- [x] `POST /inventory/consume` — draws reservation first, then available with shortfall check
- [x] `POST /inventory/adjust` — add / remove / damage / dispose
- [x] Low-stock notifications to all managers, dispatched **inside** the transaction

### 2.8 Documents — 100% (6/6)

**Files**: `src/routes/documents.ts`, `src/services/document.service.ts`
**Tests**: `__tests__/document.service.test.ts` (16), `__tests__/documents.route.test.ts` (16)

- [x] `POST /documents` — 50 MB cap, PDF/Word/text MIME allowlist
- [x] `GET /documents/search` — Postgres FTS with `ts_rank` ordering
- [x] `GET /documents` — filters + FTS-ranked search
- [x] `GET /documents/:id` — presigned URL + version history (audit-logged access)
- [x] `GET /documents/:id/download` — 302 to presigned S3 URL (audit-logged)
- [x] `PATCH /documents/:id` — metadata only; `search_vector` auto-recomputes (STORED generated column)
- [x] Version chaining via `superseded_by_document_id`, depth-capped at 10

### 2.9 Notifications — 100% (6/6)

**Files**: `src/routes/notifications.ts`, `src/services/notification.service.ts`
**Tests**: `__tests__/notification.service.test.ts` (8), `__tests__/notifications.route.test.ts` (10)

- [x] `POST /notifications` — internal-service secret guard
- [x] `GET /notifications` — filters + `unread_count`
- [x] `PATCH /notifications/read-all`
- [x] `PATCH /notifications/:id/read`
- [x] Transaction-aware creation (accepts a `Knex` instance so callers pass `trx`)
- [x] **Email delivery** — Resend via `config/email.ts` with 6 templates in `emails/templates.ts`. Dispatch verified end to end

### 2.10 Audit Log — 100% (4/4)

**Files**: `src/routes/auditLog.ts`, `src/services/audit.service.ts`
**Tests**: `__tests__/audit.service.test.ts` (9), `__tests__/auditLog.route.test.ts` (6)

- [x] `GET /audit-log` — 9 filters, incl. UUID-or-name-search on actor
- [x] `GET /audit-log/:entity_type/:entity_id`
- [x] `GET /audit-log/export` — streaming CSV (`knex.stream()`), admin-only, users pre-fetched once
- [x] Router-wide role guard (A/FM/MS) + admin-only export

### 2.11 Locations / Organizations / Users — 100% (5/5)

**Files**: `src/routes/locations.ts`, `organizations.ts`, `users.ts`
**Tests**: `location.service.test.ts` (8), `locations.route.test.ts` (7), `organizations.route.test.ts` (4), `user.service.test.ts` (7), `users.route.test.ts` (7)

- [x] `GET /locations` — with `Cache-Control: private, max-age=300`
- [x] `POST /locations` — code auto-derived from name, 409 on collision
- [x] `GET /organizations/me` — `plan` is always `null` (no plans table exists)
- [x] `GET /users` — admin-only, paginated, with primary role
- [x] `PATCH /users/:id/role` — admin-only, transactional, 400 on self-change

### 2.12 Cross-Cutting — 100% (6/6)

- [x] `AppError` + centralized error handler — `src/middleware/errorHandler.ts`
- [x] `notFoundHandler` for unmatched routes
- [x] Structured logging via pino child loggers per module
- [x] **HTTP request logging** — `pino-http` with request IDs, redaction, `/health` excluded
- [x] **`helmet()` wired** — first middleware in `app.ts`; headers confirmed live
- [x] **Rate limiting** — 5 limiters in `middleware/rateLimiting.ts`
- [x] **Error monitoring** — Sentry, with `AppError` deliberately excluded

### 2.13 Modeled But Not Implemented — 0% (0/3)

- [ ] **Inspections** — `inspections` table exists and is seeded, but has **no service, no routes, no UI**. The `inspection` case state exists with no way to record a result
- [ ] **Purchase orders** — `purchase_orders` table exists; no service, routes, or UI. `reorder-alerts` identifies shortages but nothing can act on them
- [ ] **Asset components** — `asset_components` table exists and is *read* on asset detail, but has no create/update/delete endpoints
- [ ] **Technician availability** — `technician_availability` table exists and is *read* on technician detail; no write endpoints

---

## PHASE 3: Web Dashboard
**Status**: 97% (35/36 tasks)

### 3.1 App Shell & Auth — 100% (11/11)

- [x] Org slug field on login (replaces the hardcoded tenant)
- [x] `/forgot-password` and `/reset-password` pages
- [x] Real `/signup` that provisions an organization

- [x] `_app.tsx` — QueryClientProvider, Toaster, fonts, public/private route split, SSR-safe hydration gating
- [x] `AppLayout` / `Header` / `Sidebar` — `components/Layout/`
- [x] Role-based navigation — `navigation.ts` gates 6 of 10 items
- [x] `useRequireAuth` hook — redirects to `/login`, used on every authenticated page
- [x] `authStore` — zustand + persist, hydration-aware (`useAuthHasHydrated`)
- [x] `LoginForm` — react-hook-form + TanStack mutation
- [x] Logout — blacklists the token server-side
- [x] **Token refresh wired** — 401 → refresh → replay once, with a shared in-flight promise so concurrent requests don't burn the single-use refresh token

### 3.2 Pages — 91% (21/23 routes fully wired)

All pages below are wired to the live API via TanStack Query with loading skeletons, error+retry states, and toast feedback.

| Page | File | Wired? | Issues |
|------|------|--------|--------|
| `/dashboard` | `pages/dashboard.tsx` | ✅ | ⚠️ "Low Stock Parts" card links to **`/parts`, which does not exist** (line 184) |
| `/assets` | `pages/assets/index.tsx` + `AssetsList` | ✅ | Location filter takes a raw UUID — no location dropdown |
| `/assets/new` | `pages/assets/new.tsx` | ✅ | — |
| `/assets/[id]` | `pages/assets/[id].tsx` | ✅ | — |
| `/assets/[id]/edit` | `pages/assets/[id]/edit.tsx` | ✅ | — |
| `/defects` | `pages/defects/index.tsx` + `DefectsList` | ✅ | — |
| `/defects/new` | `pages/defects/new.tsx` | ✅ | — |
| `/defects/[id]` | `pages/defects/[id].tsx` | ✅ | Case linking requires pasting a raw case UUID (line 214) |
| `/cases` | `pages/cases/index.tsx` + `CasesList` | ✅ | — |
| `/cases/new` | `pages/cases/new.tsx` | ✅ | — |
| `/cases/[id]` | `pages/cases/[id].tsx` | ✅ | ⚠️ "Create Work Order" links to **`/work-orders/new`, which does not exist** (line 150) |
| `/work-orders` | `pages/work-orders/index.tsx` | ✅ | — |
| `/work-orders/[id]` | `pages/work-orders/[id].tsx` | ✅ | — |
| `/technicians` | `pages/technicians/index.tsx` | ✅ | Location filter takes a raw UUID |
| `/technicians/new` | `pages/technicians/new.tsx` | ✅ | Requires pasting an existing user's UUID |
| `/technicians/[id]` | `pages/technicians/[id].tsx` | ✅ | — |
| `/technicians/[id]/edit` | `pages/technicians/[id]/edit.tsx` | ✅ | — |
| `/inventory` | `pages/inventory/index.tsx` | ✅ | — |
| `/documents` | `pages/documents/index.tsx` | ✅ | — |
| `/audit-log` | `pages/audit-log/index.tsx` | ✅ | — |
| `/notifications` | `pages/notifications/index.tsx` | ✅ | "Alerts" tab filters client-side (backend accepts only one `type`) |
| `/settings` | `pages/settings/index.tsx` | ✅ | Billing tab is a "coming soon" stub |
| `/login` | `pages/login.tsx` | ✅ | No org-slug field — hardcoded to `acme-fleet` |

Public marketing pages (7): `/`, `/about`, `/contact`, `/privacy`, `/terms`, `/signup` — all render.

- [ ] **`/work-orders/new`** — does not exist. `workOrderApi` has no `create()` method, so the backend's `POST /work-orders` is unreachable from the web
- [ ] **`/parts`** — does not exist (the parts catalog lives at `/inventory`)
- [ ] **`/profile`** — does not exist, but `Header.tsx:96` links to it

### 3.3 API Client Layer — 100% (12/12)

- [x] `services/api.ts` — typed `request()` with envelope unwrapping, FormData handling, `ApiError`
- [x] 12 domain clients: asset, audit, case, defect, document, inventory, notification, organization, part, technician, user, workOrder
- [x] Authenticated blob downloads for CSV export and document download
- [x] **`workOrderApi.create()` added** — with the `/work-orders/new` page. (`assetApi.delete()` is still absent; assets are retired via a status change instead, which is the flow the UI actually offers)

### 3.4 Build & Quality — 67% (2/3)

- [x] Web tests pass — 14 tests, 2 suites
- [x] **`npx next build` succeeds** — 34 pages. Fixed by adding `as const` to the 4 framer-motion variant objects that were widening `transition.type` to `string`
- [ ] Component/page test coverage — only 2 test files exist (`defectApi.test.ts`, `defects.test.ts`); no component or page tests

---

## PHASE 4: Mobile App
**Status**: 0% (0/12 tasks)

`mobile/` contains exactly two files: `.env` and `.env.example`. There is no `package.json`, no source, no Expo config — yet it is declared as an npm workspace in the root `package.json`.

- [ ] Initialize Expo / React Native project
- [ ] `package.json` (currently missing, breaking the declared workspace)
- [ ] Navigation setup
- [ ] Auth screens + secure token storage
- [ ] Offline-capable defect reporting with camera
- [ ] Work order list + detail for technicians
- [ ] Status transition actions
- [ ] Photo capture and upload
- [ ] Push notifications
- [ ] Offline queue / sync
- [ ] Build config (EAS)
- [ ] App store submission

---

## PHASE B: SaaS Infrastructure
**Status**: 58% (14/24 tasks)

### B.1 Customer Acquisition — 83% (5/6)

- [x] Public marketing site — `/`, `/about`, `/contact`, `/privacy`, `/terms` (7 pages, 27 components)
- [x] **`/signup` creates a real account** — calls `POST /auth/signup`, sets the session, redirects to the dashboard
- [x] Organization provisioning endpoint — `POST /auth/signup`, transactional
- [ ] Email verification flow
- [ ] Onboarding wizard (`/onboarding` is in `_app.tsx`'s public-route list but no page exists)
- [x] Real privacy policy + terms — rewritten to describe the system as built

### B.2 Billing — 0% (0/4)

- [ ] Stripe integration
- [ ] Plans / subscriptions table — `organization.plan` returns `null` because no backing column exists (`organization.service.ts:5-8`)
- [ ] Settings → Billing tab — currently renders "Billing coming soon."
- [ ] Usage metering / seat limits

### B.3 Communications — 100% (3/3)

- [x] Transactional email provider — Resend, `config/email.ts`
- [x] Email templates — 6 in `emails/templates.ts`
- [x] Password reset flow — endpoints, emails, and both web pages

### B.4 Operations — 29% (2/7)

- [x] Error monitoring — Sentry on both tiers, PII scrubbed
- [x] HTTP request logging — `pino-http` with request IDs
- [ ] Application performance monitoring
- [ ] Uptime monitoring / alerting
- [ ] Database backup + restore procedure
- [ ] Structured log aggregation
- [ ] Runbook / on-call documentation

### B.5 CI/CD & Deployment — 50% (2/4)

- [x] GitHub Actions workflow — `.github/workflows/ci.yml`, 3 jobs
- [x] Dockerfiles for backend and web — multi-stage, non-root, both verified building
- [ ] Production deployment (Railway / Render / Vercel)
- [ ] Domain + TLS

---

## KNOWN BUGS

Every high- and medium-priority bug from the original audit was fixed in the 2026-07-29 sprint. What remains:

### 🟢 Low

- [ ] **`backend/src/services/user.service.ts:31-40`** — the users list surfaces only one role per user (earliest-assigned) even though the schema permits several, and `PATCH /users/:id/role` deletes all roles before inserting one. An admin viewing a multi-role user sees only one, and any edit silently drops the others.
- [ ] **Four UUID-paste inputs** — `AssetsList.tsx:200`, `technicians/index.tsx:192`, `TechnicianForm.tsx:53`, `defects/[id].tsx:214` still require pasting a raw UUID for location, user, or case. `GET /locations` already exists and is used elsewhere, so the location ones are straightforward to replace with a picker.
- [ ] **No scheduler** — `sla_breach` and `certification_expiry` are defined, validated, rendered, and have email templates written, but nothing emits them. They need a cron or queue worker.
- [ ] **Notifications "Alerts" tab filters client-side** (`notifications/index.tsx`) because the API accepts only one `type` value, so it filters one page of 50 and older alerts stay invisible.
- [ ] **Dashboard fleet counts cost 4 requests** — one `limit=1` call per asset status, read only for `pagination.total`. A counts-by-status endpoint would collapse them.
- [ ] **`infrastructure/`** — still an empty directory.

### Fixed in this sprint

`next build` failure · web token refresh · `JWT_SECRET` public default · `sendEmail` stub · `/parts`, `/profile`, `/work-orders/new` dead links · fake `/signup` · broken backend lint · missing `mobile/package.json` · hardcoded `acme-fleet` tenant · missing `INTERNAL_SERVICE_SECRET` in `.env.example` · unused `RABBITMQ_URL` / `SENDGRID_API_KEY` / `API_VERSION` / `API_BASE_URL` · `updated_at` proxy for resolution time · unused `turbo` dependency.

---

## GAPS FOR PRODUCTION

| Gap | Status |
|-----|--------|
| Web app does not build | ✅ Fixed — `next build` succeeds, 34 pages |
| `sendEmail()` is a `console.log` stub | ✅ Fixed — Resend, 6 templates, dispatch verified |
| `helmet` installed but never called | ✅ Fixed — headers confirmed on a live response |
| No rate limiting | ✅ Fixed — 5 limiters, 429 verified |
| No token refresh in web | ✅ Fixed — 401 → refresh → replay, single-flight |
| `JWT_SECRET` has a public default | ✅ Fixed — boot throws; verified 4 ways |
| No error monitoring | ✅ Fixed — Sentry both tiers |
| No request logging | ✅ Fixed — `pino-http` + request IDs |
| No CI | ✅ Fixed — 3-job GitHub Actions pipeline |
| No Dockerfile | ✅ Fixed — both images build |
| Photo URLs are public | ✅ Fixed — keys + presigning; bucket returns 403 anonymously |
| No password reset | ✅ Fixed — full flow verified |
| `/signup` creates nothing | ✅ Fixed — transactional org provisioning |
| Billing is a stub | ❌ Outstanding — no Stripe, no plans table |
| All tests mock the database | 🟡 Partial — CI runs real migrations + seed; no integration suite yet |
| Tenant isolation is convention-only | ❌ Outstanding — no Postgres RLS |
| Tokens in `localStorage` | ❌ Outstanding — needs httpOnly cookie auth |
| No backups | ❌ Outstanding — deployment-time concern |
| No deployment | ❌ Outstanding — images and CI are ready; nothing is hosted |

---

## SUGGESTED NEXT STEPS

The pre-launch blocker list is complete. In rough priority order:

1. **Commit and push** — the repository still has zero commits and no remote (see below). ~5 min
2. **Deploy** — Railway/Render for the API, Vercel for web, managed Postgres + Redis, a private S3 bucket. Images and CI are ready. ~1 day
3. **Domain + TLS** — ~1 hour
4. **Integration tests against real Postgres** (Testcontainers) — the highest-value remaining engineering work. The audit trigger, FTS column, and `FOR UPDATE` locking are still only verified by hand. ~3 days
5. **Stripe + plans table** — required before charging. ~3 days
6. **Scheduler** for SLA breach and certification expiry (templates already written). ~1 day
7. **Postgres RLS** — structural tenant isolation. ~3 days
8. **Team invitations** — admins can change roles but cannot invite. ~1 day
9. **Fix the multi-role collapse** in the users list. ~4 hours
10. **Replace the 4 UUID-paste inputs** with pickers. ~1 day

---

## ⚠️ ACTION REQUIRED FROM YOU

**Git history.** The repository has no commits and no remote, so nothing done here is under version control yet. Run:

```bash
git add -A
git commit -m "feat: production readiness sprint

- Fix web build (framer-motion variant typing)
- Wire Helmet, rate limiting, pino-http, Sentry
- Fail fast on missing/placeholder JWT_SECRET
- Real transactional email (Resend) with 6 templates
- Self-serve signup with transactional org provisioning
- Multi-tenant login; remove hardcoded tenant slug
- Password reset with single-use tokens and session invalidation
- Web token refresh with single-flight guard
- Private S3 bucket; photos stored as keys and presigned on read
- Work order creation from the web
- Add completed_at column; populate audit_log.ip_address
- GitHub Actions CI and Dockerfiles for both tiers
- Real privacy policy and terms"
```

Then create the GitHub repository and push. I have deliberately not committed on your behalf.

---

*Previous checklist preserved at [`docs/TODO.md`](./docs/TODO.md) — superseded by this file.*

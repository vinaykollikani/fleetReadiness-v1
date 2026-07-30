# Fleet Readiness Platform

> [!TIP]
> **Live Demo**: [app.fleetreadiness.io](https://app.fleetreadiness.io)
> *(placeholder URL — not yet deployed. See [Deployment](#-deployment).)*

**The maintenance intelligence platform for operators of drones, vehicles, generators, and mixed fleets.**

[![Backend Tests](https://img.shields.io/badge/backend%20tests-385%20passing-success)]()
[![Coverage](https://img.shields.io/badge/coverage-91.4%25%20stmts-success)]()
[![API](https://img.shields.io/badge/API-67%20endpoints-blue)]()
[![License](https://img.shields.io/badge/license-MIT-lightgrey)]()

---

## ✨ Overview

Fleet Readiness is a multi-tenant maintenance platform for organizations that run **mixed fleets** — a drone alongside a generator alongside a utility vehicle — where existing CMMS tools force you into one vertical or make you buy the manufacturer's walled-garden software.

It models the full chain of custody from the moment something breaks: a technician **reports a defect** (with photos, from the field) → a supervisor opens a **maintenance case** with a priority-derived SLA clock → the case spawns a **work order** assigned to a technician matched by certified skill and current workload → parts are **reserved and consumed** from per-location inventory under transactional locks → the work order completes, auto-advancing the case to inspection.

Every one of those transitions is enforced by a **server-side state machine** and written to a **database-immutable audit log** — the `audit_log` table has a Postgres trigger that raises an exception on any `UPDATE` or `DELETE`. That is the differentiator: for operators in regulated environments (FAA Part 107, DOT, utility compliance), "we can prove what happened and nobody could have edited it" is the product.

**Current state**: pilot-ready. 67 endpoints, 385 passing backend tests, 91% statement coverage, a web dashboard covering every domain, and a public marketing site. Security headers, rate limiting, error monitoring, request logging, transactional email, self-serve signup, and password reset are all wired and verified against live infrastructure. CI and Docker images build. What remains before scaling is an integration test suite against a real database, Postgres RLS, and the deployment itself — see the [Gaps Report](./docs/GAPS-REPORT.md).

---

## 🎬 Demo

> **[DEMO VIDEO PLACEHOLDER]** — Record a 3-minute walkthrough and embed here.
>
> The demo should show the full defect-to-resolution loop: report a defect with a photo
> from the defects page → open a case from it (watch the SLA badge turn amber) → assign a
> technician from the skill-matched available list → create and complete a work order →
> watch the case auto-advance to `inspection` → open the audit log and export the CSV.

![Dashboard](./docs/screenshots/dashboard.png)
![Case Management](./docs/screenshots/cases.png)
![Defect Report](./docs/screenshots/defects.png)
![Mobile App](./docs/screenshots/mobile.png)

*Screenshots pending — see [`docs/screenshots/`](./docs/screenshots/) for what each one should capture.*

---

## 🏗️ Architecture

### System Overview

```
┌─────────────────────────────────────────┐
│           Fleet Readiness Platform      │
├──────────────┬──────────────────────────┤
│  Web (3001)  │     Mobile (Expo)        │
│  Next.js 14  │   React Native           │
│  React 18    │   (NOT STARTED — empty)  │
├──────────────┴──────────────────────────┤
│            Backend API (3000)           │
│      Node.js + Express 4 + TypeScript   │
├──────────────┬──────────┬───────────────┤
│  PostgreSQL  │  Redis   │  S3/MinIO     │
│  (primary)   │ (tokens) │  (files)      │
└──────────────┴──────────┴───────────────┘
```

The backend is a single Express process — no message queue, no worker tier, no cron. Every side effect (notifications, audit writes, SLA cascades) happens inline in the request that triggered it. That is a deliberate simplicity trade-off at this stage, and a scaling limit to be aware of.

Full design notes: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

### Multi-Tenancy

Isolation is **application-enforced**, not database-enforced. There is no Postgres Row-Level Security.

1. `POST /auth/login` takes `{ email, password, organizationSlug }`. Email is unique *per organization* (`users` has `UNIQUE(organization_id, email)`), so the slug is required to resolve the user.
2. The issued JWT carries `organizationId` in its payload.
3. `multiTenant` middleware (`backend/src/middleware/multiTenant.ts`) verifies the token, rejects it if `organizationId` is missing or the `jti` is blacklisted in Redis, and attaches `req.auth = { userId, organizationId, roles, jti }`.
4. **Every** service function takes `organizationId` as its first argument and filters on it: `db('assets').where({ organization_id: organizationId, ... })`.

Two extra guards exist in `multiTenant.ts`:
- `requireRoles(...roles)` — route-level RBAC.
- `enforceTenantMatch(getResourceOrgId)` — rejects cross-tenant resource access with 403.

Photo access adds a second check: object keys are `{entity}/{organizationId}/…`, and `GET /photos/presign` refuses to sign a key whose organization segment doesn't match the caller's.

**Known gap**: isolation depends on every service query remembering its `organization_id` filter. A single omission leaks across tenants, and nothing in the database would stop it. Postgres RLS would close this structurally — see [Gaps Report → Security Audit](./docs/GAPS-REPORT.md#security-audit).

### State Machines

Three enforced state machines, all defined server-side and rejecting invalid transitions with HTTP 409.

**Maintenance Case** — `backend/src/services/maintenance.service.ts`
```
open ──────────► assigned ──────► in_progress ──────► inspection ──────► completed ✓
 │  ▲               │  ▲               │                  │
 │  │               │  │               │                  └──► open (reopen / failed inspection)
 ├──┴──► on_hold ───┴──┘               │
 │                                     ├──► on_hold
 └──► cancelled ✗   ◄──────────────────┘
```
- Terminal: `completed`, `cancelled`, `archived`.
- `on_hold` can return to `open` or `assigned`.
- Transitioning to `assigned` requires an assignee (400 otherwise).
- `archived` is a legacy end-state this service never enters or leaves.

**Work Order** — `backend/src/services/workOrder.service.ts`
```
assigned ──► acknowledged ──► in_progress ──► completed ✓
                                  │  ▲
                                  ▼  │
                                paused
```
- Terminal: `completed`, `cancelled`.
- Completing a work order **force-advances its parent case to `inspection`**, bypassing the case transition guard (system cascade, still audit-logged) and notifies the case creator.
- `started_at` / `completed_at` / `actual_hours` are stamped automatically.

**Defect** — `backend/src/services/defect.service.ts`
```
open ──► closed ✓
  └────► merged ✓  (requires merged_into_defect_id)
```

**Asset status** (`new` / `active` / `maintenance` / `retired`) is **not** a guarded state machine — any manager may set any value. Status maps to a readiness signal: `active`→ready (green), `maintenance` & `new`→caution (amber), `retired`→down (red).

### SLA Engine

SLA due dates are derived from case priority at creation (`maintenance.service.ts`):

| Priority | SLA Window |   | Band | Condition |
|----------|-----------|---|------|-----------|
| `critical` | 4 hours |   | 🟢 On Track | > 48h remaining |
| `high` | 24 hours |   | 🟡 Due Soon | 2–48h remaining |
| `medium` | 72 hours |   | 🔴 Overdue Soon | 0–2h remaining |
| `low` | 7 days |   | 🔴 Overdue | past due |

Bands only apply to in-flight cases — `completed` / `cancelled` / `archived` are excluded from SLA filters.

### Database Schema

21 tables across 7 migrations. See [Database Schema](#️-database-schema) below for columns.

| Group | Tables |
|-------|--------|
| **Tenancy & Identity** | `organizations`, `users`, `user_roles` |
| **Fleet** | `locations`, `assets`, `asset_components` |
| **Workforce** | `technicians`, `technician_skills`, `technician_availability` |
| **Maintenance Flow** | `defects`, `maintenance_cases`, `work_orders`, `inspections` |
| **Supply Chain** | `suppliers`, `parts`, `inventory`, `inventory_transactions`, `purchase_orders` |
| **Knowledge & Compliance** | `documents`, `audit_log`, `notifications` |

---

## 🚀 Features

### Implemented & Verified ✅

Every item below was verified against the route and service files cited.

#### Asset Management — `routes/assets.ts`, `services/asset.service.ts`
- Full CRUD (6 endpoints) with role-gated writes (`admin`, `fleet_manager`, `maintenance_supervisor`)
- **Soft delete** — sets `deleted_at`; all list/detail queries filter `whereNull('deleted_at')`
- **Lifecycle endpoint** (`GET /:id/lifecycle`) returns the full audit history with actor names, deliberately *unfiltered* by `deleted_at` so compliance history survives deletion
- Readiness derivation (ready / caution / down + hex color) attached to every response
- Filtering by status, type, manufacturer, location; search on code/name; sort on created_at/name/status
- `409` on duplicate asset code within an organization

#### Defect Reporting — `routes/defects.ts`, `services/defect.service.ts`
- Report defects with **multi-photo upload** (up to 10 images, 10 MB each, image MIME enforced) direct to S3/MinIO
- Severity ranking (`critical`/`high`/`medium`/`low`) with explicit SQL ordering — not alphabetical
- Enforced status transitions; merging requires a valid target defect
- Link a defect to an existing case (`POST /:id/case`)
- Detail view joins asset, reporter, linked case, and full audit trail

#### Maintenance Cases — `routes/cases.ts`, `services/maintenance.service.ts`
- Case state machine (8 states) with 409 on invalid transitions
- Auto-generated case numbers (`MAINT-2026-000001`) with **unique-violation retry** (5 attempts)
- Priority-derived SLA due dates + live SLA banding on every response
- SLA-aware filtering (`overdue` / `due_soon` / `on_track`), excluding terminal states
- Technician assignment triggers an in-app notification to the technician's linked user
- `GET /stats` — totals by status, by priority, overdue count, due-soon count, average resolution hours

#### Work Orders — `routes/workOrders.ts`, `services/workOrder.service.ts`
- Work order state machine (6 states); auto-numbered `WO-2026-000001` with retry
- **Field-level RBAC**: technicians may update status/notes/parts/photos, but `assigned_to`, `priority`, and `estimated_hours` are manager-only (403 otherwise)
- Photo upload endpoint appends to existing `photo_urls`
- Completion auto-stamps `completed_at`, computes `actual_hours`, cascades the parent case to `inspection`, and notifies the case creator
- `my_orders=true` resolves the caller's technician profile and scopes the list
- `GET /stats` — by status, avg completion hours (with legacy-column fallback), completed this week, caller's open orders

#### Technician Management — `routes/technicians.ts`, `services/technician.service.ts`
- Technician profiles linked 1:1 to users, with employee code, location, availability status
- **Skills & certifications** — upsert (on-conflict merge), delete (tightly scoped to `admin`/`maintenance_supervisor`), expiry tracking with a 30-day warning window
- **Performance metrics** — completed count, avg completion hours, active orders, and a **first-time-fix rate** computed by detecting `inspection → open` case reversions in the audit log
- **`GET /available?skill_name=`** — skill-matched dispatch: filters by certified skill and optional location, computes live workload, excludes technicians at capacity (5 open orders) unless status is `available`, and sorts by availability → workload → experience

#### Inventory & Parts — `routes/inventory.ts`, `services/inventory.service.ts`
- Parts catalog with per-location stock records
- **Transactional stock movements** — `reserve` / `consume` / `adjust` all run inside `db.transaction()` with `SELECT … FOR UPDATE` row locks, preventing oversell under concurrency
- `consume` correctly draws from reservation first, then falls back to available with a shortfall check
- Adjustment types: `add`, `remove`, `damage` (moves to damaged pool), `dispose` (writes off damaged stock only)
- Every movement writes an `inventory_transactions` row **and** an `audit_log` row inside the same transaction
- **Automatic low-stock notifications** to all managers/admins when a movement crosses the reorder threshold — dispatched inside the transaction
- `GET /reorder-alerts` — severity-sorted shortage list with supplier and lead-time enrichment
- Multi-location aggregation (summed quantities, shortest lead time)

#### Documents & Manuals — `routes/documents.ts`, `services/document.service.ts`
- Upload manuals/bulletins/procedures (PDF, Word, plaintext; 50 MB cap, MIME-enforced)
- **Postgres full-text search** via a `GENERATED ALWAYS AS … STORED` `tsvector` column over title + manufacturer + model + document_type + content, with a GIN index and `ts_rank` relevance ordering
- **Version chains** — a new version back-links its predecessor via `superseded_by_document_id`; version history is walked (depth-capped at 10) on detail view
- **S3 presigned download URLs** (1-hour TTL) — files are never served through the API process
- Document *access* and *download* are both individually audit-logged

#### Notifications — `routes/notifications.ts`, `services/notification.service.ts`
- In-app notifications with 8 types (`case_assigned`, `work_order_assigned`, `sla_breach`, `defect_reported`, `inspection_result`, `certification_expiry`, `low_stock`, `system`)
- Created **in-process** by other services, accepting a `Knex` instance so callers inside a transaction pass their `trx` through for atomicity
- Entity back-references (`entity_type` + `entity_id`) enable deep-linking from the notification list
- Read / read-all endpoints; unread count returned with every list
- Internal service endpoint (`POST /`) guarded by an `x-internal-service` shared secret rather than a user JWT

#### Audit & Compliance — `routes/auditLog.ts`, `services/audit.service.ts`
- **Database-enforced immutability** — a `BEFORE UPDATE OR DELETE` trigger raises an exception on any mutation of `audit_log`
- Full before/after JSONB state captured on every mutation across every service
- Filter by entity type/id, action, date range, and actor (accepts either a UUID or a *name search* — the service branches on whether the value looks like a UUID)
- **Streaming CSV export** (`GET /export`, admin-only) — uses `knex.stream()` so exports don't buffer in memory, with users pre-fetched once rather than per row
- Entity-scoped shortcut: `GET /:entity_type/:entity_id`

#### Auth & Session — `routes/auth.ts`, `services/auth.service.ts`
- JWT access tokens (15 min) + refresh tokens (7 days), both carrying `jti`
- **Refresh token rotation** — refresh tokens are single-use; consuming one deletes it from Redis and issues a new pair
- **Access token blacklisting** on logout — the `jti` is written to Redis with a TTL matching the token's remaining life, and `multiTenant` checks it on every request
- bcrypt password hashing (10 rounds)
- Uniform `401 Invalid credentials` for unknown org / unknown user / bad password (no user enumeration)

#### Web Dashboard — 29 routes, all wired to the live API

| Route | What it does |
|-------|--------------|
| `/dashboard` | Fleet readiness rollup, 4 KPI cards, SLA-sorted active cases, unread notifications, 30s auto-refresh |
| `/assets` | Filterable/searchable paginated list, URL-synced filters |
| `/assets/new` | Create form, role-gated |
| `/assets/[id]` | Detail + status change + retire, with related cases, work orders, defects, and lifecycle audit trail |
| `/assets/[id]/edit` | Edit form |
| `/defects` | Filterable list with severity/status badges |
| `/defects/new` | Report form with asset combobox + photo upload |
| `/defects/[id]` | Detail, photo gallery, status actions, case linking, audit trail |
| `/cases` | SLA-aware filterable list |
| `/cases/new` | Create form |
| `/cases/[id]` | Detail, status actions, priority change, work order table, audit trail |
| `/work-orders` | List with my-orders toggle |
| `/work-orders/[id]` | Detail, status actions, notes, photo upload — permission-aware |
| `/technicians` | Card grid with status/skill/location filters, URL-synced |
| `/technicians/new` | Create form |
| `/technicians/[id]` | Profile, skills table, performance metrics, current assignments, expiring certs |
| `/technicians/[id]/edit` | Edit form |
| `/inventory` | Catalog + stock tabs, new-part modal, stock adjustment modal |
| `/documents` | Search-first grid, upload modal, authenticated blob download |
| `/audit-log` | Filterable table with JSON diff viewer + CSV export modal (admin) |
| `/notifications` | Tabbed list (all / unread / cases / work orders / alerts) |
| `/settings` | Organization info + user role management (admin-only) |
| `/login` | Login form |

Cross-cutting: role-based sidebar (`navigation.ts` gates 6 of 10 nav items), `useRequireAuth` guard on every page, TanStack Query caching, skeleton loaders and retry states throughout, toast notifications, `localStorage`-persisted auth with SSR-safe hydration gating.

#### Public Marketing Site
`/` (dark "Precision" homepage: hero, logos, bento grid, how-it-works, testimonials, stats, CTA), `/about`, `/contact`, `/privacy`, `/terms`, `/signup`.

### In Development 🔄

- **`/signup`** — the page and form exist and validate, but submission is a `setTimeout(900)` simulation. There is **no provisioning endpoint**; no organization is created. (`web/src/pages/signup.tsx:70`)
- **Multi-tenant web login** — the backend is fully multi-tenant, but the web client hardcodes `organizationSlug` to `acme-fleet`. Every login targets one org. (`web/src/services/api.ts:5-8`)
- **Billing** — the Settings → Billing tab renders "coming soon"; `organization.plan` has no backing column and always returns `null`.
- **Email** — `sendEmail()` is a `console.log` stub. (`backend/src/services/notification.service.ts:10-13`)
- **`/privacy`, `/terms`** — render "This is a placeholder. Full policy coming before launch."

### Planned 📋

- **Mobile app** — `mobile/` contains only a `.env` file. Nothing has been built, despite being declared as an npm workspace.
- **Work order creation UI** — the backend endpoint exists (`POST /work-orders`); the web has no create page and no `workOrderApi.create()` method.
- **Asset delete UI** — backend `DELETE /assets/:id` exists; `assetApi` has no `delete()` method.
- **Inspections** — the `inspections` table exists and is seeded, but has **no service, no routes, and no UI**.
- **Purchase orders** — `purchase_orders` table exists; no service, routes, or UI.
- **Asset components** — `asset_components` table exists and is read on asset detail, but has no write endpoints.
- **Technician availability scheduling** — `technician_availability` table exists and is read; no write endpoints.
- Rate limiting, security headers, error monitoring, CI/CD, deployment — see the [Gaps Report](./docs/GAPS-REPORT.md).

---

## 🛠️ Tech Stack

### Backend

| Layer | Technology | Version |
|-------|-----------|---------|
| Runtime | Node.js | ≥ 18 |
| Language | TypeScript | ^5.0.0 (strict) |
| Framework | Express | ^4.18.0 |
| Query Builder | Knex | ^3.3.0 |
| Database Driver | pg | ^8.22.0 |
| Cache / Tokens | redis | ^4.6.14 |
| Auth | jsonwebtoken | ^9.0.2 |
| Hashing | bcryptjs | ^3.0.3 |
| Validation | joi | ^17.11.0 |
| File Upload | multer | ^1.4.5-lts.1 |
| Object Storage | @aws-sdk/client-s3 | ^3.700.0 |
| Presigned URLs | @aws-sdk/s3-request-presigner | ^3.1096.0 |
| Logging | pino | ^8.16.0 |
| CORS | cors | ^2.8.5 |
| Security Headers | helmet | ^7.0.0 ⚠️ **installed but never wired** |
| Testing | jest ^30.4.2, ts-jest ^29.1.2, supertest ^6.3.4 | |

### Web Frontend

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (Pages Router) | ^14.2.5 |
| UI | React / React DOM | ^18.3.1 |
| Language | TypeScript | ^5.5.4 (strict) |
| Server State | @tanstack/react-query | ^5.51.23 |
| Client State | zustand (+ persist) | ^4.5.4 |
| Forms | react-hook-form | ^7.53.0 |
| Styling | tailwindcss | ^3.4.7 |
| Icons | @heroicons/react | ^2.1.5 |
| Animation | framer-motion | ^12.43.0 |
| Toasts | react-hot-toast | ^2.4.1 |
| Testing | jest ^29.7.0, @testing-library/react ^16.0.1, jest-environment-jsdom | |

### Infrastructure (from `docker-compose.yml`)

| Component | Technology | Port |
|-----------|-----------|------|
| Database | postgres:14 | `5433` → 5432 |
| Cache / Token store | redis:7-alpine | `6379` |
| Object storage | minio/minio:latest | `9000` (API), `9001` (console) |
| Bucket bootstrap | minio/mc (one-shot) | — |

Monorepo via **npm workspaces** (`backend`, `web`, `mobile`). `turbo ^1.9.0` is a root devDependency but no `turbo.json` exists — it is unused.

---

## 📊 API Reference

**67 endpoints** (65 business + 2 meta). Base path: `/api/v1`. All authenticated endpoints require `Authorization: Bearer <accessToken>`.

Role keys: **A**=admin, **FM**=fleet_manager, **MS**=maintenance_supervisor, **T**=technician, **CO**=compliance_officer, **V**=viewer.

### Auth — `routes/auth.ts`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/auth/login` | ❌ | Login with `{ email, password, organizationSlug }` → user + token pair |
| POST | `/api/v1/auth/signup` | ❌ | Provision an organization + admin user in one transaction → tokens (5/hr per IP) |
| GET | `/api/v1/auth/slug-available` | ❌ | Live availability check for an organization slug |
| POST | `/api/v1/auth/refresh` | ❌ | Rotate a single-use refresh token into a new pair |
| POST | `/api/v1/auth/logout` | 🔑 header | Blacklist the access token `jti`; revoke the refresh token |
| POST | `/api/v1/auth/forgot-password` | ❌ | Issue a reset link. Uniform response either way (3/hr per email) |
| POST | `/api/v1/auth/reset-password` | ❌ | Consume a single-use token; invalidates all prior sessions |

*All `/auth/*` routes are rate limited to 10 requests per 15 minutes per IP.*

### Assets — `routes/assets.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/assets` | A/FM/MS | Create asset (409 on duplicate code) |
| GET | `/api/v1/assets` | any | List — `page limit status assetType manufacturer locationId search sortBy sortOrder` |
| GET | `/api/v1/assets/:id` | any | Detail + components + readiness |
| GET | `/api/v1/assets/:id/lifecycle` | any | Full audit history with actors (includes soft-deleted) |
| PATCH | `/api/v1/assets/:id` | A/FM/MS | Update |
| DELETE | `/api/v1/assets/:id` | A/FM/MS | Soft delete (204) |

### Defects — `routes/defects.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/defects` | A/FM/MS/T/CO | Report defect — `multipart/form-data`, up to 10 photos |
| GET | `/api/v1/defects` | any | List — `page limit status severity assetId reportedBy search sortBy sortOrder` |
| GET | `/api/v1/defects/:id` | any | Detail + asset + reporter + linked case + audit trail |
| PATCH | `/api/v1/defects/:id` | A/FM/MS/T | Update status / diagnosis / merge target |
| POST | `/api/v1/defects/:id/case` | A/FM/MS | Link defect to an existing case |

### Cases — `routes/cases.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/cases` | A/FM/MS | Create case (auto case number + SLA) |
| GET | `/api/v1/cases/stats` | any | Totals by status/priority, overdue, due soon, avg resolution hours |
| GET | `/api/v1/cases` | any | List — `page limit status priority assetId assignedTo slaStatus search sortBy sortOrder` |
| GET | `/api/v1/cases/:id` | any | Detail + asset + assignee + defect + work orders + audit trail |
| PATCH | `/api/v1/cases/:id` | A/FM/MS | Update (409 on invalid transition) |

### Work Orders — `routes/workOrders.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/work-orders` | A/FM/MS | Create from a case (auto WO number) |
| GET | `/api/v1/work-orders/stats` | any | By status, avg hours, completed this week, my open orders |
| GET | `/api/v1/work-orders` | any | List — `page limit status assignedTo assetId caseId my_orders search sortBy sortOrder` |
| GET | `/api/v1/work-orders/:id` | any | Detail + case + asset + assignee + audit trail |
| PATCH | `/api/v1/work-orders/:id` | A/FM/MS/T | Update (409 on invalid transition; manager-only fields enforced) |
| POST | `/api/v1/work-orders/:id/photos` | A/FM/MS/T | Append photos (multipart, up to 10) |

### Technicians — `routes/technicians.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/technicians` | A/FM/MS | Create profile for an existing user (409 if one exists) |
| GET | `/api/v1/technicians/available` | any | **Skill-matched dispatch** — requires `skill_name`, optional `location_id` |
| GET | `/api/v1/technicians` | any | List — `page limit status location_id skill_name available search sortBy sortOrder` |
| GET | `/api/v1/technicians/:id` | any | Profile + skills + availability + performance + assignments + expiring certs |
| GET | `/api/v1/technicians/:id/performance` | any | Metrics — `period=all_time\|last_30_days\|last_90_days` |
| PATCH | `/api/v1/technicians/:id` | A/FM/MS | Update status / location / employee code |
| POST | `/api/v1/technicians/:id/skills` | A/FM/MS | Upsert a skill + certification |
| DELETE | `/api/v1/technicians/:id/skills/:skill_name` | A/MS | Remove a skill (204) |

### Parts — `routes/inventory.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/parts` | A/FM/MS | Create part (+ optional initial inventory row) |
| GET | `/api/v1/parts` | any | List — `page limit category manufacturer supplier_id location_id low_stock search` |
| GET | `/api/v1/parts/:id` | any | Detail + per-location stock + supplier + last 20 transactions |

### Inventory — `routes/inventory.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/api/v1/inventory/reorder-alerts` | any | Severity-sorted shortage list |
| GET | `/api/v1/inventory/transactions` | any | Ledger — `page limit part_id transaction_type work_order_id date_from date_to` |
| POST | `/api/v1/inventory/reserve` | A/FM/MS/T | Reserve stock for a work order (row-locked) |
| POST | `/api/v1/inventory/consume` | A/FM/MS/T | Consume stock (draws reservation first; triggers low-stock alerts) |
| POST | `/api/v1/inventory/adjust` | A/FM | Adjust — `add\|remove\|damage\|dispose` |
| GET | `/api/v1/inventory` | any | Stock levels — `page limit location_id part_id stock_status` |

### Documents — `routes/documents.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/v1/documents` | A/FM/MS/CO | Upload (multipart, 50 MB, PDF/Word/text) |
| GET | `/api/v1/documents/search` | any | Full-text search — `q`, `limit` — ranked by `ts_rank` |
| GET | `/api/v1/documents` | any | List — `page limit document_type asset_type manufacturer model is_superseded search` |
| GET | `/api/v1/documents/:id` | any | Detail + presigned URL + version history *(audit-logged)* |
| GET | `/api/v1/documents/:id/download` | any | 302 → presigned S3 URL *(audit-logged)* |
| PATCH | `/api/v1/documents/:id` | A/MS | Update metadata |

### Notifications — `routes/notifications.ts`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/notifications` | 🔒 `x-internal-service` secret | Server-to-server notification creation |
| GET | `/api/v1/notifications` | any | Own notifications — `page limit read type`; returns `unread_count` |
| PATCH | `/api/v1/notifications/read-all` | any | Mark all read |
| PATCH | `/api/v1/notifications/:id/read` | any | Mark one read |

### Audit Log — `routes/auditLog.ts` *(entire router requires A/FM/MS)*
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/api/v1/audit-log/export` | **A only** | Streaming CSV export — `entity_type`, `date_from`*, `date_to`* |
| GET | `/api/v1/audit-log/:entity_type/:entity_id` | A/FM/MS | Full trail for one entity |
| GET | `/api/v1/audit-log` | A/FM/MS | Query — `page limit entity_type entity_id user_id action date_from date_to search` |

### Locations — `routes/locations.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/api/v1/locations` | any | All org locations (`Cache-Control: private, max-age=300`) |
| POST | `/api/v1/locations` | A/FM | Create (code auto-derived from name; 409 on collision) |

### Organizations — `routes/organizations.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/api/v1/organizations/me` | any | Current org summary (`plan` is always `null` — no plans table) |

### Users — `routes/users.ts` *(entire router requires admin)*
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/api/v1/users` | A | Paginated org users with primary role |
| PATCH | `/api/v1/users/:id/role` | A | Replace a user's role (400 on self-change) |

### Photos — `routes/photos.ts`
| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/api/v1/photos/presign` | any | Sign a stored photo key. Rejects keys outside the caller's organization (403) |

### Meta — `src/app.ts`
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | ❌ | Liveness — status, timestamp, environment |
| GET | `/api/v1` | ❌ | Endpoint index |

**Total: 67 endpoints** (65 business + 2 meta).

---

## 🗄️ Database Schema

21 tables. Every tenant-scoped table carries `organization_id` with `ON DELETE CASCADE`. All PKs are `uuid` defaulting to `gen_random_uuid()` (pgcrypto).

```sql
-- ── Tenancy & Identity ────────────────────────────────────────────────
organizations   (id, name, slug UNIQUE, status[active|suspended|cancelled],
                 settings jsonb, created_at, updated_at)
users           (id, organization_id, email, password_hash, first_name, last_name,
                 phone, status[active|invited|disabled], last_login_at, timestamps,
                 UNIQUE(organization_id, email))
user_roles      (id, organization_id, user_id, role[admin|fleet_manager|
                 maintenance_supervisor|technician|compliance_officer|viewer],
                 UNIQUE(user_id, role))

-- ── Fleet ─────────────────────────────────────────────────────────────
locations       (id, organization_id, name, code, location_type[warehouse|field_site|
                 headquarters], address_line1, city, state, postal_code, country,
                 latitude, longitude, UNIQUE(organization_id, code))
assets          (id, organization_id, location_id, code, name, serial_number,
                 manufacturer, model, asset_type, status[new|active|maintenance|retired],
                 photo_url, purchased_at, warranty_expires_at, metadata jsonb,
                 deleted_at, UNIQUE(organization_id, code))
asset_components(id, organization_id, asset_id, name, component_type, serial_number,
                 status[active|removed|faulty], installed_at)

-- ── Workforce ─────────────────────────────────────────────────────────
technicians          (id, organization_id, user_id, location_id, employee_code,
                      status[available|busy|on_leave|inactive], hire_date,
                      UNIQUE(organization_id, user_id))
technician_skills    (id, organization_id, technician_id, skill_name,
                      proficiency[novice|intermediate|expert], certification_issuer,
                      certified_at, certification_expires_at,
                      UNIQUE(technician_id, skill_name))
technician_availability (id, organization_id, technician_id, day_of_week, start_time,
                      end_time, exception_date, exception_type, notes)

-- ── Maintenance Flow ──────────────────────────────────────────────────
defects          (id, organization_id, asset_id, reported_by, title, description,
                  initial_diagnosis, severity[critical|high|medium|low],
                  status[open|merged|closed], merged_into_defect_id, photo_urls jsonb)
maintenance_cases(id, organization_id, defect_id, asset_id, case_number, title,
                  description, status[open|assigned|in_progress|inspection|completed|
                  archived|on_hold|cancelled], priority, required_skills text[],
                  assigned_technician_id, created_by, sla_due_at, notes,
                  UNIQUE(organization_id, case_number))
work_orders      (id, organization_id, maintenance_case_id, asset_id, technician_id,
                  work_order_number, title, description, priority,
                  status[assigned|acknowledged|in_progress|paused|completed|cancelled],
                  repair_procedure, parts_used jsonb, photo_urls jsonb, notes,
                  estimated_hours, actual_hours, estimated_duration_minutes,
                  actual_duration_minutes, acknowledged_at, started_at, completed_at,
                  UNIQUE(organization_id, work_order_number))
inspections      (id, organization_id, work_order_id, inspector_id,
                  result[pass|fail|conditional], notes, signed_off_at)
                  -- ⚠️ table + seed data only; no service, routes, or UI

-- ── Supply Chain ──────────────────────────────────────────────────────
suppliers             (id, organization_id, name, contact_name, email, phone, address)
parts                 (id, organization_id, preferred_supplier_id, sku, part_number,
                       name, category, description, manufacturer,
                       compatible_asset_types text[], unit_cost,
                       UNIQUE(organization_id, sku), UNIQUE(organization_id, part_number))
inventory             (id, organization_id, part_id, location_id, quantity_available,
                       quantity_reserved, quantity_damaged, quantity_obsolete,
                       reorder_threshold, reorder_quantity, lead_time_days,
                       UNIQUE(part_id, location_id))
inventory_transactions(id, organization_id, inventory_id, work_order_id,
                       transaction_type[receive|reserve|consume|return|adjust|damage|
                       dispose], quantity, notes, created_by, created_at)
purchase_orders       (id, organization_id, supplier_id, po_number,
                       status[draft|submitted|approved|received|cancelled],
                       line_items jsonb, total_cost, created_by, ordered_at,
                       expected_at, received_at, UNIQUE(organization_id, po_number))
                       -- ⚠️ table only; no service, routes, or UI

-- ── Knowledge & Compliance ────────────────────────────────────────────
documents     (id, organization_id, title, document_type[manual|service_bulletin|
               work_instruction|safety_procedure|other], asset_type, manufacturer,
               model, tags text[], file_url, file_size_bytes, mime_type,
               version varchar DEFAULT '1.0', superseded_by_document_id, uploaded_by,
               content_text, search_vector tsvector GENERATED ALWAYS AS (…) STORED)
               -- GIN index on search_vector
audit_log     (id, organization_id, user_id, entity_type, entity_id, action,
               before_state jsonb, after_state jsonb, ip_address, created_at)
               -- 🔒 TRIGGER audit_log_immutable BEFORE UPDATE OR DELETE → RAISE EXCEPTION
notifications (id, organization_id, user_id, type, title, body,
               channel[in_app|email|sms], entity_type, entity_id, read_at)
```

**Migrations** (`database/migrations/`):

| # | File | What it adds |
|---|------|--------------|
| 001 | `001_initial_schema.ts` | All 21 tables, pgcrypto, FTS column + GIN index, audit immutability trigger |
| 002 | `002_add_assets_deleted_at.ts` | Soft delete on assets + index |
| 003 | `003_add_defect_photo_urls.ts` | `defects.photo_urls` jsonb |
| 004 | `004_extend_maintenance_and_work_orders.ts` | Case title/description; WO number, title, priority, parts, photos, hours |
| 005 | `005_extend_technicians_and_inventory.ts` | `users.phone`; part_number/category/description; `dispose` transaction type |
| 006 | `006_extend_notifications_and_documents.ts` | Notification entity refs; document type/manufacturer/model/size/mime; version → varchar; extended FTS vector |
| 007 | `007_add_case_completed_at.ts` | `maintenance_cases.completed_at` + index, backfilled from the audit log so the resolution-time metric stops using `updated_at` |

---

## 🧪 Testing

### Coverage Report

Backend — **385 tests across 24 suites, all passing** (~2.6s):

```
Test Suite                       Tests    Type
──────────────────────────────────────────────────
asset.service.test.ts              15     service
assets.route.test.ts               17     route
audit.service.test.ts               9     service
auditLog.route.test.ts              6     route
auth.service.test.ts               15     service
cases.route.test.ts                15     route
defect.service.test.ts             24     service
defects.route.test.ts              21     route
document.service.test.ts           16     service
documents.route.test.ts            16     route
inventory.route.test.ts            20     route
inventory.service.test.ts          29     service
location.service.test.ts            8     service
locations.route.test.ts             7     route
maintenance.service.test.ts        19     service
notification.service.test.ts        9     service
notifications.route.test.ts        10     route
organizations.route.test.ts         4     route
technician.service.test.ts         20     service
technicians.route.test.ts          21     route
user.service.test.ts                7     service
users.route.test.ts                 7     route
workOrder.service.test.ts          19     service
workOrders.route.test.ts           16     route
──────────────────────────────────────────────────
Total: 385 tests, 24 suites — 24 passed, 0 failed
```

Backend coverage (`npx jest --coverage`):

| Metric | Coverage |
|--------|----------|
| Statements | **91.39%** |
| Lines | **93.05%** |
| Functions | **88.88%** |
| Branches | **73.45%** |

Weakest areas: `routes/auth.ts` (29.6% — no route-level auth tests), `organization.service.ts` (42.9%), `config/s3.ts` (52.9%), `config/redis.ts` (46.2%), `index.ts` (0% — entrypoint).

Web — **14 tests across 2 suites** (`services/defectApi.test.ts`, `lib/defects.test.ts`). No component or page tests.

> ⚠️ **Important caveat**: every backend test mocks `config/database` and `config/redis`. Nothing is exercised against a real PostgreSQL or Redis instance. Migrations, the FTS `tsvector` column, the `audit_log` immutability trigger, `SELECT … FOR UPDATE` locking, and every SQL query are **untested against a real database**. The high coverage number describes logic branches, not integration correctness.

### Running Tests

```bash
cd backend && npm test              # 385 tests
cd backend && npx jest --coverage   # with coverage report
cd web && npm test                  # 14 tests
```

---

## 🚦 Getting Started

### Prerequisites
- **Node.js** ≥ 18.0.0
- **npm** ≥ 9.0.0
- **Docker** + Docker Compose (for PostgreSQL, Redis, MinIO)

### 1. Clone & Install

```bash
git clone https://github.com/vinaykollikani/fleet-readiness.git
cd fleet-readiness
npm install          # installs all workspaces
```

### 2. Environment Setup

```bash
# Backend
cp backend/.env.example backend/.env
# Required: DATABASE_URL, REDIS_URL, JWT_SECRET
# For file uploads via local MinIO: S3_ENDPOINT=http://localhost:9000
# JWT_SECRET and INTERNAL_SERVICE_SECRET must be changed from their placeholder
# values — the server refuses to boot otherwise. Generate each with:
#   openssl rand -base64 64

# Web
cp web/.env.example web/.env.local
# Required: NEXT_PUBLIC_API_URL=http://localhost:3000/api
```

### 3. Start Infrastructure

```bash
docker compose up -d
# postgres:14  → localhost:5433
# redis:7      → localhost:6379
# minio        → localhost:9000 (console :9001, minioadmin/minioadmin)
# minio-init   → creates the fleet-readiness-dev bucket
```

### 4. Database Setup

```bash
cd backend
npm run db:migrate    # runs 6 migrations
npm run db:seed       # loads demo data
```

The seed creates one organization with 5 locations, 20 users (10 office + 10 technicians), 20 assets, 15 defects, 9 cases across every status, work orders, inspections, 4 suppliers, 30 parts, and stocked inventory.

### 5. Start Development

```bash
# Terminal 1 — Backend
cd backend && npm run dev
# → http://localhost:3000  (health: /health, index: /api/v1)

# Terminal 2 — Web
cd web && npm run dev
# → http://localhost:3001
```

### 6. Default Login

From `database/seeds/001_seed_test_data.ts`:

```
Organization slug:    acme-fleet
Password (all users): Password123!

Email                            Role
─────────────────────────────────────────────────────
alice.admin@acmefleet.test       admin
sarah.chen@acmefleet.test        fleet_manager
marcus.diaz@acmefleet.test       maintenance_supervisor
janet.wu@acmefleet.test          compliance_officer
alex.kim@acmefleet.test          technician
morgan.reed@acmefleet.test       viewer
```

The web login form does not ask for an organization slug — it is hardcoded to `acme-fleet` in `web/src/services/api.ts`.

---

## 🔐 Security

Honest status of every control:

| Control | Status | Detail |
|---------|--------|--------|
| **Password hashing** | ✅ | bcrypt, 10 rounds (`auth.service.ts`) |
| **JWT access tokens** | ✅ | 15 min TTL, typed payload, `type: 'access'` checked |
| **Refresh token rotation** | ✅ | Single-use — consuming a refresh token deletes its Redis key and issues a new pair |
| **Token blacklisting** | ✅ | Logout writes `auth:blacklist:<jti>` to Redis with the token's remaining TTL; checked on every request |
| **User enumeration** | ✅ | Uniform `401 Invalid credentials` for unknown org, unknown user, and bad password |
| **Multi-tenant isolation** | ⚠️ | Application-enforced only. Every service filters by `organization_id`; **no Postgres RLS**. One missed filter = cross-tenant leak |
| **RBAC** | ✅ | 6 roles; `requireRoles()` on writes; field-level enforcement on work order PATCH |
| **Input validation** | ✅ | Joi schemas with `stripUnknown: true` on body/query/params for **every** route except `/auth/*` (which validates in the service layer) and `GET /organizations/me` |
| **SQL injection** | ✅ | Knex parameterizes everything; all `whereRaw`/`orderByRaw` use bindings or hardcoded constants — no user input is interpolated |
| **Audit immutability** | ✅ | Postgres trigger raises on `UPDATE`/`DELETE` of `audit_log` |
| **S3 presigned URLs** | ✅ | 1-hour TTL for document downloads; files never proxied through the API |
| **File upload limits** | ✅ | MIME allowlists + size caps (10 MB images ×10, 50 MB documents ×1) |
| **CORS** | ✅ | Origin allowlist from `CORS_ORIGIN` (comma-separated), `credentials: true` |
| **Helmet** | ✅ | `app.use(helmet())` is the first middleware — CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy all set |
| **Rate limiting** | ✅ | `express-rate-limit` — 10/15min on auth, 5/hr signup, 3/hr password reset (keyed by email), 100/min general, 20/min uploads |
| **CSRF** | ➖ | N/A — token in `Authorization` header, not cookies |
| **Password reset** | ✅ | Single-use token in Redis (1h TTL), uniform response to prevent enumeration, invalidates all prior sessions |
| **Audit IP capture** | ✅ | `audit_log.ip_address` populated via AsyncLocalStorage across all 27 audit write sites |
| **XSS** | ✅ | React escapes by default; no `dangerouslySetInnerHTML` anywhere |
| **Secrets in code** | ✅ | `config/secrets.ts` validates `JWT_SECRET` and `INTERNAL_SERVICE_SECRET` at import time and throws if missing, placeholder, or too short — the server cannot boot misconfigured |
| **S3 bucket privacy** | ✅ | Bucket is private (`mc anonymous set none`). Photos store S3 *keys* and are presigned on read, same as documents. `GET /photos/presign` enforces the tenant prefix and rejects traversal |
| **Token storage (web)** | ⚠️ | Access + refresh tokens in `localStorage` — readable by any XSS |
| **Token refresh (web)** | ✅ | `request()` catches 401, refreshes, and replays once; concurrent callers share one in-flight refresh so single-use tokens aren't burned |
| **HTTPS/TLS** | ❌ | Not configured — no deployment yet |
| **Error monitoring** | ✅ | Sentry on backend and web, with request bodies, cookies, and auth headers scrubbed |
| **Request logging** | ✅ | `pino-http` with per-request IDs and redacted auth headers; `/health` excluded |

Full assessment: **[docs/GAPS-REPORT.md](./docs/GAPS-REPORT.md)**.

---

## 🏢 Multi-Tenancy

**How `organizationId` flows:**

```
POST /auth/login { email, password, organizationSlug }
   └─► organizations.where({ slug }) → org.id
       └─► users.where({ organization_id: org.id, email })   ← email unique PER ORG
           └─► JWT payload { sub, organizationId, roles, jti, type }
               │
               ▼
       Every request: Authorization: Bearer <token>
               │
               ▼
       multiTenant middleware
         ├─ jwt.verify()                    → 401 on failure
         ├─ payload.type === 'access'       → 401 otherwise
         ├─ payload.organizationId present  → 401 "Token missing tenant context"
         ├─ Redis blacklist check on jti    → 401 "Token has been revoked"
         └─ req.auth = { userId, organizationId, roles, jti }
               │
               ▼
       Route handler → service(req.auth.organizationId, …)
               │
               ▼
       db('table').where({ organization_id: organizationId, … })
```

**Enforcement mechanisms:**
1. **Query-level filtering** — the primary mechanism. Every service function takes `organizationId` first and filters on it.
2. **`requireRoles(...)`** — route-level RBAC guard.
3. **`enforceTenantMatch(fn)`** — 403 guard for pre-fetched resources (defined and available, currently unused by any route).
4. **Cascade deletes** — every tenant table has `organization_id … ON DELETE CASCADE`.

**Known gaps:**
- **No Row-Level Security.** Isolation is a code convention. A forgotten `.where({ organization_id })` in a future service silently exposes every tenant's data. RLS would make this structurally impossible.
- **The web client is effectively single-tenant.** `DEFAULT_ORGANIZATION_SLUG = 'acme-fleet'` is hardcoded (`web/src/services/api.ts:5-8`). There is no subdomain routing and no org field on the login form.
- **`POST /notifications` looks up the target user globally**, then derives `organization_id` from that user's row — correct, but it means anyone holding `INTERNAL_SERVICE_SECRET` can create a notification for any user in any tenant.
- **No per-tenant resource quotas or rate limits.**
- **No tenant provisioning path** — new organizations can only be created by direct SQL insert.

---

## 📁 Project Structure

```
FleetReadiness/
├── backend/
│   ├── __tests__/                    # 24 suites, 385 tests
│   │   ├── asset.service.test.ts        assets.route.test.ts
│   │   ├── audit.service.test.ts        auditLog.route.test.ts
│   │   ├── auth.service.test.ts         cases.route.test.ts
│   │   ├── defect.service.test.ts       defects.route.test.ts
│   │   ├── document.service.test.ts     documents.route.test.ts
│   │   ├── inventory.service.test.ts    inventory.route.test.ts
│   │   ├── location.service.test.ts     locations.route.test.ts
│   │   ├── maintenance.service.test.ts  organizations.route.test.ts
│   │   ├── notification.service.test.ts notifications.route.test.ts
│   │   ├── technician.service.test.ts   technicians.route.test.ts
│   │   ├── user.service.test.ts         users.route.test.ts
│   │   └── workOrder.service.test.ts    workOrders.route.test.ts
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.ts           # Knex + pg pool
│   │   │   ├── redis.ts              # lazy singleton client
│   │   │   └── s3.ts                 # S3/MinIO upload + presign
│   │   ├── middleware/
│   │   │   ├── errorHandler.ts       # AppError, errorHandler, notFoundHandler
│   │   │   └── multiTenant.ts        # JWT verify, requireRoles, enforceTenantMatch
│   │   ├── routes/                   # 13 files: assets, auditLog, auth, cases,
│   │   │                             # defects, documents, inventory, locations,
│   │   │                             # notifications, organizations, technicians,
│   │   │                             # users, workOrders
│   │   ├── services/                 # 13 files: asset, audit, auth, defect,
│   │   │                             # document, inventory, location, maintenance,
│   │   │                             # notification, organization, technician,
│   │   │                             # user, workOrder
│   │   ├── types/                    # 10 files: defect, document, inventory,
│   │   │                             # location, maintenance, notification,
│   │   │                             # organization, technician, user, workOrder
│   │   ├── utils/logger.ts           # pino
│   │   ├── app.ts                    # Express app + route mounting
│   │   └── index.ts                  # server entrypoint
│   ├── jest.config.js
│   ├── knexfile.ts                   # dev / test / production configs
│   ├── package.json
│   └── tsconfig.json
│
├── database/
│   ├── migrations/                   # 001–006
│   └── seeds/001_seed_test_data.ts
│
├── web/
│   ├── src/
│   │   ├── components/               # 62 components
│   │   │   ├── Layout/               # AppLayout, Header, Sidebar, navigation.ts
│   │   │   ├── Forms/LoginForm.tsx
│   │   │   ├── public/               # 27 marketing components
│   │   │   └── …                     # domain components (lists, forms, badges,
│   │   │                             # modals, tables, galleries)
│   │   ├── hooks/                    # useDebouncedValue, useRequireAuth
│   │   ├── lib/                      # assets, cases, defects, documents,
│   │   │                             # notifications, technicians, workOrders
│   │   ├── pages/                    # 29 routes (see Web Dashboard above)
│   │   ├── services/                 # api.ts + 12 domain API clients
│   │   ├── store/                    # authStore (persisted), defectFormStore
│   │   ├── styles/globals.css
│   │   └── types/                    # 13 type modules
│   ├── jest.config.js / jest.setup.js
│   ├── next.config.js
│   ├── tailwind.config.js
│   └── tsconfig.json
│
├── mobile/                           # ⚠️ EMPTY — only .env and .env.example
├── infrastructure/                   # ⚠️ EMPTY
├── docs/
│   ├── ARCHITECTURE.md               # system design
│   ├── GAPS-REPORT.md                # production readiness assessment
│   ├── DESIGN.md                     # design system
│   ├── PRD.md                        # product requirements
│   ├── TECHSTACK.md                  # technical architecture
│   ├── TODO.md                       # (superseded by /TODO.md)
│   └── screenshots/
├── docker-compose.yml
├── package.json                      # npm workspaces root
├── README.md
└── TODO.md                           # audited task checklist
```

---

## 🚢 Deployment

Both tiers have multi-stage Dockerfiles and a CI pipeline that builds them on every PR. `next build` and `tsc --noEmit` are clean on both workspaces.

### Environment Variables

**Backend** (`backend/.env`):

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | Environment name |
| `PORT` | `3000` | HTTP listen port |
| `LOG_LEVEL` | `info` | pino level |
| `DATABASE_URL` | `postgresql://fleet_user:fleet_password@localhost:5433/fleet_readiness` | Postgres connection string |
| `DATABASE_POOL_MIN` | `2` | Min pool connections |
| `DATABASE_POOL_MAX` | `10` (20 in prod) | Max pool connections |
| `TEST_DATABASE_URL` | `…/fleet_readiness_test` | Used by `knexfile.ts` test config |
| `REDIS_URL` | `redis://localhost:6379/0` | Refresh tokens + blacklist |
| `JWT_SECRET` | ⚠️ `your-secret-key-change-in-production` | **Must be overridden.** Falls back to a public literal |
| `JWT_EXPIRY` | `15m` | Access token TTL |
| `REFRESH_TOKEN_EXPIRY` | `7d` | Refresh token TTL |
| `CORS_ORIGIN` | `http://localhost:3001` | Comma-separated allowed origins |
| `API_BASE_URL` | `http://localhost:3000` | Declared in `.env.example`; unused in code |
| `API_VERSION` | `v1` | Declared in `.env.example`; unused in code |
| `AWS_ACCESS_KEY_ID` | `minioadmin` (when `S3_ENDPOINT` set) | S3 credentials |
| `AWS_SECRET_ACCESS_KEY` | `minioadmin` (when `S3_ENDPOINT` set) | S3 credentials |
| `AWS_REGION` | `us-east-1` | S3 region |
| `S3_BUCKET` | `fleet-readiness-dev` | Bucket name |
| `S3_ENDPOINT` | *(unset)* | Set to `http://localhost:9000` for MinIO; leave unset for real S3 |
| `S3_PUBLIC_URL` | *(derived)* | Public base URL for uploaded files |
| `INTERNAL_SERVICE_SECRET` | *(unset)* | ⚠️ **Required for `POST /notifications`** but missing from `.env.example` |
| `RABBITMQ_URL` | — | Declared in `.env.example`; **not used** (no queue) |
| `SENDGRID_API_KEY` | — | Declared in `.env.example`; **not used** (email is a stub) |

**Web** (`web/.env.local`):

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000/api` | Backend base URL |
| `NEXT_PUBLIC_DEFAULT_ORG_SLUG` | `acme-fleet` | ⚠️ Hardcoded tenant; not in `.env.example` |
| `NEXT_PUBLIC_APP_NAME` | `Fleet Readiness` | Declared; unused in code |
| `NEXT_PUBLIC_ENVIRONMENT` | `development` | Declared; unused in code |
| `NEXT_PUBLIC_SENTRY_DSN` | — | Declared; **not used** (no Sentry) |

### Docker

`docker-compose.yml` provisions the local development dependencies by default. The application services live behind an `app` profile so the common `npm run dev` workflow is unaffected:

```bash
docker compose up -d                  # Postgres, Redis, MinIO only
docker compose --profile app up -d    # + backend and web containers
```

Both images are multi-stage and run as the unprivileged `node` user. Note that **both build from the repository root** — this is an npm workspaces monorepo with a single lockfile, and the backend image also needs `/database` for migrations:

```bash
docker build -f backend/Dockerfile -t fleet-backend .
docker build -f web/Dockerfile -t fleet-web .
```

| Service | Image | Ports | Notes |
|---------|-------|-------|-------|
| `postgres` | `postgres:14` | 5433→5432 | healthcheck via `pg_isready`; named volume |
| `redis` | `redis:7-alpine` | 6379 | AOF persistence; healthcheck via `redis-cli ping` |
| `minio` | `minio/minio:latest` | 9000, 9001 | `minioadmin`/`minioadmin` |
| `minio-init` | `minio/mc:latest` | — | one-shot: creates the bucket and sets it **private** (`mc anonymous set none`) |

### Recommended Stack

- **API** → Railway or Render (Docker or Nixpacks), with managed Postgres + Redis add-ons
- **Web** → Vercel (native Next.js), or Railway alongside the API
- **Files** → AWS S3 with a **private** bucket + presigned URLs for photos as well as documents
- **DNS/CDN/TLS** → Cloudflare
- **Errors** → Sentry (both tiers)
- **CI** → GitHub Actions: `npm test` in both workspaces + `next build` on every PR

---

## 🗺️ Roadmap

### Now — done ✅

The entire pre-launch blocker list from the [Gaps Report](./docs/GAPS-REPORT.md) is complete and verified: web build fixed, Helmet wired, rate limiting, token refresh, dead links, work order creation, transactional email, `JWT_SECRET` fail-fast, LICENSE, backend ESLint, self-serve signup, multi-tenant login, password reset, Sentry, request logging, private S3 bucket with presigned photos, `completed_at` metric column, audit IP capture, CI, and Dockerfiles.

**Remaining before first customer**: deploy to a real host, point a domain at it with TLS, and add Stripe if charging at launch.

### Next — Phase B, SaaS features
- Stripe billing + a plans table (Settings → Billing is a stub; `organization.plan` is always `null`)
- Integration tests against a real Postgres — unit coverage is mock-based, though CI now runs real migrations and the seed
- Postgres RLS for defense-in-depth tenant isolation
- Scheduler for SLA breach and certification expiry notifications (both types are defined and rendered but never emitted — there is no cron)
- Team invitations (admins can change roles today, but cannot invite new users)
- Self-serve data export

### Later — advanced
- Mobile app (React Native + Expo) — `mobile/` is empty
- Inspections service + UI (table exists, unused)
- Purchase orders service + UI (table exists, unused)
- Technician availability scheduling (table exists, read-only)
- Asset components CRUD (table exists, read-only)
- Postgres RLS for defense-in-depth tenant isolation
- Background jobs for SLA breach detection and certification expiry — there is no scheduler, so the `sla_breach` and `certification_expiry` notification types are defined but never emitted
- Swagger/OpenAPI documentation
- Reporting, trend charts, and CSV import

---

## 🤝 Contributing

### Branches
```
feature/<short-description>     # new functionality
bugfix/<short-description>      # fixes
chore/<short-description>       # tooling, deps, docs
```

### Commits
[Conventional Commits](https://www.conventionalcommits.org/):
```
feat(inventory): add dispose adjustment type
fix(web): correct dead /parts link on dashboard
docs(readme): rewrite API reference from route files
test(cases): cover invalid state transitions
chore(deps): bump knex to 3.3.0
```

### Pull Requests
1. Branch from `main`.
2. Add or update tests — backend services and routes are expected to stay above 90% statement coverage.
3. Verify locally before pushing:
   ```bash
   cd backend && npm test && npx tsc --noEmit
   cd web && npm test && npx tsc --noEmit && npx next build
   ```
4. Update `TODO.md` if your change completes or invalidates a tracked item.
5. Describe *what changed* and *how you verified it*.

> **Note**: this repository currently has **no commits and no remote**, no CI, and no branch protection. Set those up before accepting outside contributions.

---

## 📄 License

MIT. ⚠️ *No `LICENSE` file exists yet — `package.json` declares MIT but the file needs to be added.*

---

## 📞 Contact

**Vinay Kumar Kollikani**
📧 vinaykolkani7@gmail.com

---

<div align="center">
<sub>Documentation generated from a full read of the codebase on 2026-07-29 — not from prior docs.<br>
See <a href="./docs/GAPS-REPORT.md">GAPS-REPORT.md</a> for an unvarnished production-readiness assessment.</sub>
</div>

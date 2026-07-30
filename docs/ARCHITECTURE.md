# Architecture

**Fleet Readiness Platform — system design**
*Last verified against the codebase: 2026-07-29*

---

## 1. Shape of the System

```
                    ┌──────────────────────────────┐
                    │        Browser (SPA)         │
                    │   Next.js 14 · Pages Router  │
                    │   TanStack Query + zustand   │
                    └──────────────┬───────────────┘
                                   │ HTTPS · Bearer JWT
                                   ▼
                    ┌──────────────────────────────┐
                    │      Express API :3000       │
                    │  ┌────────────────────────┐  │
                    │  │ cors → json → routes   │  │
                    │  │        ↓               │  │
                    │  │ multiTenant (JWT)      │  │
                    │  │        ↓               │  │
                    │  │ requireRoles (RBAC)    │  │
                    │  │        ↓               │  │
                    │  │ validate (Joi)         │  │
                    │  │        ↓               │  │
                    │  │ service layer          │  │
                    │  │        ↓               │  │
                    │  │ errorHandler           │  │
                    │  └────────────────────────┘  │
                    └───┬──────────┬───────────┬───┘
                        │          │           │
              ┌─────────▼──┐  ┌────▼─────┐  ┌──▼──────────┐
              │ PostgreSQL │  │  Redis   │  │  S3 / MinIO │
              │  21 tables │  │  tokens  │  │   photos +  │
              │  + trigger │  │ blacklist│  │  documents  │
              │  + FTS/GIN │  └──────────┘  └─────────────┘
              └────────────┘
```

**One process, no workers.** There is no message queue, no cron, no background job runner. Every side effect — audit writes, notification creation, the case-advance cascade when a work order completes — executes synchronously inside the HTTP request that triggered it.

This is a deliberate simplicity trade-off and it holds well at current scale, because the expensive operations (S3 uploads, CSV export) are either awaited by the client anyway or streamed. It has two consequences worth stating plainly:

1. Two notification types (`sla_breach`, `certification_expiry`) are defined and rendered but **can never fire**, because nothing runs on a timer.
2. A slow S3 upload blocks the request thread for its duration.

---

## 2. Layering

Strict three-layer separation, consistently applied across all 13 domains:

| Layer | Directory | Responsibility | Knows about |
|-------|-----------|----------------|-------------|
| **Route** | `src/routes/` | HTTP concerns: Joi schemas, role guards, multipart handling, status codes, response shaping | Express, services |
| **Service** | `src/services/` | Business logic, state machines, transactions, audit writes, cross-service calls | Knex, other services |
| **Config** | `src/config/` | External clients: Postgres pool, Redis, S3 | Third-party SDKs |

The boundary is respected in both directions. Services never touch `req`/`res`; routes never build queries. One instructive exception proves the rule: `audit.service.ts:107` exposes `getAuditLogExportQuery()` returning an **un-executed Knex query builder**, so the route layer can `.stream()` it — keeping HTTP streaming and CSV formatting out of the service while leaving query construction in it.

### Error Handling

A single `AppError` class (`middleware/errorHandler.ts`) carries a `statusCode`. Services throw it; routes propagate via `next(err)`; one centralized handler converts it to `{ error: message }`. Anything that isn't an `AppError` becomes a generic 500 with the detail logged server-side — so internal failures never leak stack traces or SQL to clients.

Multipart uploads get special treatment: `defects.ts:35-43`, `workOrders.ts:79-87`, and `documents.ts:38-46` each wrap multer so its errors (wrong MIME, too large, too many files) become `AppError(…, 400)` rather than surfacing as raw 500s.

---

## 3. Authentication & Session Model

### Token Design

Two token types, both HS256-signed with the same secret, distinguished by a `type` claim that is explicitly verified — preventing a refresh token from being presented as an access token.

```
Access token (15 min)                Refresh token (7 days)
{                                    {
  sub: userId,                         sub: userId,
  organizationId: orgId,               organizationId: orgId,
  roles: ['fleet_manager'],            jti: uuid,
  jti: uuid,                           type: 'refresh'
  type: 'access'                     }
}                                    → stored in Redis: auth:refresh:<jti> = userId (TTL 7d)
```

### Redis Key Design

| Key | Value | TTL | Purpose |
|-----|-------|-----|---------|
| `auth:refresh:<jti>` | `userId` | refresh expiry | Presence = the token is still valid |
| `auth:blacklist:<jti>` | `'1'` | access token's *remaining* life | Presence = revoked |

The blacklist TTL is computed from the token's own `exp` claim (`auth.service.ts:199`), so entries expire exactly when the token would have anyway — the blacklist can never grow unboundedly.

### Rotation

`POST /auth/refresh` is **single-use**: it validates the token, confirms the Redis key matches the subject, **deletes the key**, re-reads the user's current roles from the database, and issues a fresh pair. A replayed refresh token finds no key and gets 401. Re-reading roles means a permission change takes effect within one refresh cycle rather than requiring a re-login.

### Verification Chain

`multiTenant` middleware runs four checks in order before any handler sees the request:

```
Bearer header present?      → 401 Missing or invalid Authorization header
jwt.verify() succeeds?      → 401 Invalid or expired token
payload.type === 'access'?  → 401 Invalid token type
payload.organizationId?     → 401 Token missing tenant context
jti in Redis blacklist?     → 401 Token has been revoked
                            ↓
req.auth = { userId, organizationId, roles, jti }
```

---

## 4. Multi-Tenancy

**Model**: shared database, shared schema, application-enforced row filtering.

Every tenant-scoped table carries `organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE`, indexed. Every service function takes `organizationId` as its first parameter and filters on it:

```ts
export async function getCaseById(organizationId: string, caseId: string) {
  const c = await db('maintenance_cases')
    .where({ organization_id: organizationId, id: caseId })
    .first();
  if (!c) throw new AppError('Case not found', 404);
  …
}
```

Note the 404 rather than 403 — a cross-tenant lookup is indistinguishable from a nonexistent record, which avoids confirming that another tenant's ID exists.

### Identity is tenant-scoped

`users` has `UNIQUE(organization_id, email)`, **not** a global unique email. The same person can hold accounts in multiple organizations with one address. This is why login requires `organizationSlug` — email alone cannot resolve a user.

### Available guards

| Guard | Location | Status |
|-------|----------|--------|
| Query-level `organization_id` filter | every service | ✅ primary mechanism, consistently applied |
| `requireRoles(...)` | `multiTenant.ts:87` | ✅ used on all write routes |
| `enforceTenantMatch(fn)` | `multiTenant.ts:75` | ⚠️ defined and exported, **used by no route** |
| Postgres RLS | — | ❌ not implemented |

### The structural weakness

Isolation is a **convention**, not a constraint. This audit found no missing filters in current code, but nothing prevents a future query from omitting one, and no test would catch it — every backend test mocks the database. Enabling RLS with a session-scoped `app.current_organization_id` would make cross-tenant reads impossible at the storage layer rather than merely unlikely at the application layer.

A second, present-tense limitation: the **web client is single-tenant**. `web/src/services/api.ts:8` hardcodes `organizationSlug` to `acme-fleet` pending subdomain resolution. The backend supports many tenants; the frontend can reach exactly one.

---

## 5. Domain Model & Workflow

### The core loop

```
   ASSET
     │  something breaks
     ▼
   DEFECT ─────────► reported by a technician, with photos
     │               severity: critical | high | medium | low
     │
     ▼  supervisor triages
   MAINTENANCE CASE ─► auto-numbered MAINT-2026-000001
     │                 SLA clock starts, derived from priority
     │                 assigned to a skill-matched technician
     ▼
   WORK ORDER ──────► auto-numbered WO-2026-000001
     │                technician acknowledges → starts → completes
     │                parts reserved and consumed from inventory
     │                photos and notes attached
     ▼  on completion (system cascade)
   CASE → inspection ─► notify case creator
     │
     ▼
   COMPLETED  ·  every step written to an immutable audit log
```

### State machines

Three enforced machines, all rejecting invalid transitions with **409 Conflict**. Transition tables are exported constants, making them testable in isolation.

**Case** (`maintenance.service.ts:21-30`) — 8 states:
```ts
open:        ['assigned', 'on_hold', 'cancelled'],
assigned:    ['in_progress', 'on_hold', 'cancelled'],
on_hold:     ['open', 'assigned'],
in_progress: ['inspection', 'on_hold', 'cancelled'],
inspection:  ['completed', 'open'],        // 'open' = failed inspection / reopen
completed:   [], cancelled: [], archived: []
```
Two extra rules beyond the table: moving to `assigned` requires an assignee (400 otherwise), and any referenced technician must belong to the org (404).

**Work Order** (`workOrder.service.ts:20-27`) — 6 states, strictly linear with one pause loop:
```ts
assigned → acknowledged → in_progress ⇄ paused
                              ↓
                          completed
```

**Defect** (`defect.service.ts:27-31`) — 3 states:
```ts
open → closed | merged     (merged requires a valid merged_into_defect_id)
```

**Asset status is deliberately not a state machine** — `new`/`active`/`maintenance`/`retired` can be set freely by managers, because physical asset state doesn't follow a workflow. It maps to a readiness signal for display: `active`→ready, `maintenance`/`new`→caution, `retired`→down.

### The one intentional bypass

When a work order completes, `forceCaseToInspection()` (`maintenance.service.ts:355`) advances the parent case **without consulting the transition table**. The rationale is documented in the code: this is a system-triggered cascade, not a user request. It still writes a full audit entry, so the bypass is visible in the record rather than silent.

### SLA derivation

```
priority → window        band (hours remaining)
critical → 4 h           > 48   🟢 On Track
high     → 24 h          2–48   🟡 Due Soon
medium   → 72 h          0–2    🔴 Overdue Soon
low      → 168 h         ≤ 0    🔴 Overdue
```

`sla_due_at` is computed once at case creation and stored. Banding is computed on read (`getSlaStatus()`), so badges stay live without a background job. SLA filters exclude terminal states — a completed case has no meaningful "overdue" reading.

---

## 6. Data Integrity Mechanisms

### Audit log immutability (database-enforced)

```sql
CREATE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_log rows are immutable and cannot be updated or deleted';
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
```

This is the compliance keystone: not "the application doesn't offer a way to edit audit rows," but "the database refuses." A compromised application account cannot rewrite history.

Every mutation across every service writes `{ entity_type, entity_id, action, before_state, after_state }` as JSONB. Even *reads* of sensitive resources are logged — `document.service.ts:137` records `document_accessed` and line 154 records `document_downloaded`.

The trigger is strict enough that the **seed file must disable it** (`001_seed_test_data.ts:13`) to clear a dirty dev database, since cascading deletes from `organizations` touch audit rows.

### Transactional inventory

The strongest correctness work in the codebase. Every stock movement:

```ts
return db.transaction(async (trx) => {
  const inventory = await trx('inventory')
    .where({ organization_id, part_id, location_id })
    .forUpdate()                       // ← row lock held to commit
    .first();

  if (inventory.quantity_available < input.quantity) {
    throw new AppError(`Insufficient stock: ${inventory.quantity_available} available`, 400);
  }

  const [updated] = await trx('inventory').where({ id }).update({ … }).returning('*');
  await trx('inventory_transactions').insert({ … });   // ledger
  await trx('audit_log').insert({ … });                // audit
  await notifyLowStockIfNeeded(trx, organizationId, updated);  // notifications, same trx
  return updated;
});
```

`SELECT … FOR UPDATE` serializes concurrent operations on the same part+location, so two technicians consuming the last unit cannot both succeed. Stock update, ledger entry, audit entry, and any low-stock notifications all commit or roll back together.

`consume` has a subtlety worth noting: it draws from `quantity_reserved` first (since `available` was already decremented at reservation time), only falling back to `available` for any shortfall — with its own sufficiency check on the combined pool.

### Sequence generation under contention

Case and work order numbers (`MAINT-2026-000001`, `WO-2026-000001`) are generated by counting existing rows for the year, then inserting. That's a read-then-write race, so both services wrap it in a retry loop keyed on the Postgres unique-violation code:

```ts
for (let attempt = 1; attempt <= 5; attempt += 1) {
  const sequence = currentCount + attempt;
  try { return await insert(`MAINT-${year}-${pad(sequence)}`); }
  catch (err) { if (isUniqueViolation(err) && attempt < 5) continue; throw err; }
}
```

The unique constraint is the actual guarantee; the retry converts a collision into a transparent second attempt.

### jsonb array serialization

A recurring correctness detail, documented at each site: knex/pg serialize a bare JS array as a **Postgres array literal** (`{a,b}`), which is not valid JSON for a `jsonb` column. Every jsonb array write therefore uses `JSON.stringify()` explicitly — `defect.service.ts:106`, `workOrder.service.ts:113-114`, `workOrder.service.ts:284-285`.

---

## 7. Search

Document search uses Postgres full-text search with a **stored generated column**:

```sql
ALTER TABLE documents ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('english',
      coalesce(title,'') || ' ' || coalesce(manufacturer,'') || ' ' ||
      coalesce(model,'') || ' ' || coalesce(document_type,'') || ' ' ||
      coalesce(content_text,''))
  ) STORED;
CREATE INDEX documents_search_vector_idx ON documents USING GIN (search_vector);
```

Postgres maintains the vector automatically on every write, so it cannot drift out of sync the way an application-maintained column would. Queries use `plainto_tsquery` for matching and `ts_rank` for ordering.

Migration 006 shows the maintenance cost of this choice: extending the formula required dropping and recreating the column, since a generated column's expression is immutable. The migration comments explain the trade-off was accepted deliberately over the staleness risk of app-maintained vectors.

Non-document search is simpler and intentionally so — `ILIKE` with subqueries against related tables (e.g. case search matches case number, title, *and* asset code via a subquery on `assets`).

---

## 8. Sorting Semantics

A small but telling detail. `severity` and `priority` have no alphabetical order matching their urgency (`critical` < `high` < `low` < `medium` alphabetically — meaningless). Both services rank explicitly in SQL:

```ts
const SEVERITY_RANK_SQL =
  "CASE severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 " +
  "WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END";
```

Sort fields are also whitelisted against an `as const` tuple before reaching the query builder, so `sortBy` can never inject a column name:

```ts
const ALLOWED_SORT_FIELDS = ['created_at', 'severity', 'status'] as const;
const sortBy = ALLOWED_SORT_FIELDS.includes(params.sortBy as F) ? params.sortBy : 'created_at';
```

---

## 9. N+1 Avoidance

List endpoints consistently use a **collect-ids → batch-fetch → map** pattern rather than per-row queries:

```ts
const technicianIds = [...new Set(rows.map(r => r.assigned_technician_id).filter(Boolean))];
const technicians = technicianIds.length
  ? await db('technicians').whereIn('technicians.id', technicianIds)
      .join('users', 'users.id', 'technicians.user_id')
      .select('technicians.id', 'users.first_name', 'users.last_name')
  : [];
const byId = new Map(technicians.map(t => [t.id, t]));
const data = rows.map(row => ({ ...row, assignee: byId.get(row.assigned_technician_id) ?? null }));
```

A page of 20 cases costs 4 queries (count, page, technicians, assets) rather than 41. Detail endpoints use `Promise.all` to parallelize independent lookups. The CSV export applies the same idea at stream scale: users are fetched **once** before streaming rather than per row (`auditLog.ts:69`).

---

## 10. Route Ordering

Express matches routes in registration order, so static segments that could be swallowed by a parameterized matcher are registered first — with comments marking why:

| Router | Registered before | Reason |
|--------|-------------------|--------|
| `cases.ts` | `GET /stats` before `GET /:id` | `/stats` would match `:id` |
| `workOrders.ts` | `GET /stats` before `GET /:id` | same |
| `technicians.ts` | `GET /available` before `GET /:id` | same |
| `inventory.ts` | `/reorder-alerts`, `/transactions` before `/` | documented at line 142 |
| `documents.ts` | `GET /search` before `GET /:id` | same |
| `auditLog.ts` | `/export` before `/:entity_type/:entity_id` | documented at line 55 |
| `notifications.ts` | `/read-all` before `/:id/read` | same |

`notifications.ts` also does something subtler: `POST /` (the internal-service endpoint) is registered **before** `router.use(multiTenant)`, so it authenticates by shared secret instead of a user JWT while every other route on the same router requires one.

---

## 11. Frontend Architecture

### State split

Two distinct concerns, two tools:

| Kind | Tool | Where |
|------|------|-------|
| Server state | TanStack Query | every page — caching, refetch, loading/error states |
| Session state | zustand + `persist` | `store/authStore.ts` |
| Ephemeral form state | `useState` / react-hook-form | components |

### The SSR hydration problem

The auth store persists to `localStorage`, which does not exist during server rendering. A naive `isAuthenticated` check on first client render would be `false` even for a logged-in user, bouncing them to `/login`.

`useAuthHasHydrated()` (`authStore.ts:41-54`) solves this, and its implementation carries a hard-won comment: the hook must start `false` **unconditionally** and only touch `useAuthStore.persist` inside an effect, because during SSR zustand's storage factory throws internally and `.persist` isn't the real API yet — reading it during the server or lazy-init render crashes the page.

Both `_app.tsx` and `useRequireAuth` gate every redirect and layout decision on this flag.

### API client

`services/api.ts` provides one typed `request<T>()` handling:
- Envelope unwrapping — most endpoints return `{ data: T }`, but list endpoints return `{ data, pagination }` *as* the payload. A `raw: true` flag distinguishes them.
- FormData detection — `Content-Type` is deliberately omitted for uploads so the browser can set the multipart boundary.
- `ApiError` with a status code, used for user-facing toast messages.

Twelve domain clients build on it. Two endpoints need special handling because they require a Bearer header and therefore cannot be plain `<a href>` links — CSV export and document download both fetch authenticated and save the resulting blob client-side.

**Missing**: no 401 interception and no refresh call. See [GAPS-REPORT.md → C2](./GAPS-REPORT.md#c2-web-sessions-silently-die-after-15-minutes).

### Authorization in the UI

Role checks appear at three levels, all cosmetic — the server is the real authority:
1. **Navigation** — `navigation.ts` gates 6 of 10 sidebar items.
2. **Page** — e.g. `/settings` and `/audit-log` redirect non-admins to `/dashboard`.
3. **Control** — buttons and forms hide or disable for insufficient roles.

---

## 12. File Storage

Two upload paths with deliberately different security postures:

| | Photos (defects, work orders) | Documents (manuals, procedures) |
|---|---|---|
| Key format | `{entity}/{orgId}/{uuid}-{filename}` | `documents/{orgId}/{uuid}-{filename}` |
| Limits | 10 files × 10 MB, `image/*` | 1 file × 50 MB, PDF/Word/text |
| Retrieval | **direct public URL**, stored in jsonb | **presigned URL**, 1-hour TTL |
| Access audit | ✗ | ✓ both access and download |

Object keys are org-prefixed, which makes per-tenant lifecycle rules and bucket policies straightforward later. `S3_ENDPOINT` switches the client between real S3 and local MinIO (`forcePathStyle: true` for MinIO compatibility).

The asymmetry in retrieval is a real gap, not a design decision: photo URLs are permanent and unauthenticated. See [GAPS-REPORT.md → I9](./GAPS-REPORT.md#i9-uploaded-photos-are-publicly-readable).

---

## 13. Notifications

Notifications are created **in-process**, not over HTTP. `createNotification()` takes a `Knex` instance as its first argument specifically so callers already inside `db.transaction()` can pass their `trx`:

```ts
export async function createNotification(knex: Knex, input: CreateNotificationInput): Promise<void>
```

`inventory.service.ts:304` uses exactly this — low-stock alerts commit atomically with the stock movement that triggered them.

An HTTP endpoint (`POST /notifications`) exists for genuine server-to-server callers, guarded by the `x-internal-service` shared secret rather than a user JWT.

**Triggers currently wired:**

| Event | Recipient | Type |
|-------|-----------|------|
| Case assigned | the technician's linked user | `case_assigned` |
| Work order created with assignee | the technician's linked user | `work_order_assigned` |
| Work order completed | the case creator | `inspection_result` |
| Stock crosses reorder threshold | all managers + admins | `low_stock` |

Note the id-space subtlety, commented at `maintenance.service.ts:331`: `notifications.user_id` points at a **user**, but a case's assignee is a **technician id**, so the technician's `user_id` must be resolved first. Work-order completion doesn't need that hop, because `maintenance_cases.created_by` is already a user id.

**Never triggered**: `sla_breach`, `certification_expiry`, `defect_reported`, `system` — all defined and rendered, none emitted, because there is no scheduler.

---

## 14. Testing Architecture

384 tests across 24 suites, split evenly between service-layer and route-layer coverage.

**Route tests** mount the real Express app via supertest with `config/database` and `config/redis` mocked, and sign real JWTs to exercise the actual middleware chain:

```ts
jest.mock('../src/config/database');
jest.mock('../src/config/redis');

function signAccessToken(roles: string[]) {
  return jwt.sign({ sub: USER_ID, organizationId: ORG_ID, roles, jti: 'jti-1', type: 'access' },
                  JWT_SECRET, { expiresIn: '15m' });
}
```

This genuinely validates authentication, role guards, Joi validation, status codes, and error mapping.

**The structural limitation**: because the database is mocked at the config boundary, no test ever executes SQL. Migrations, the audit trigger, the FTS generated column, `FOR UPDATE` locking semantics, and every query's validity against the real schema are unverified. The 91.39% statement coverage is accurate and meaningful for *logic*, and says nothing about *persistence*. See [GAPS-REPORT.md → C6](./GAPS-REPORT.md#c6-every-test-mocks-the-database).

---

## 15. Deliberate Trade-offs

Decisions that look like gaps but are documented choices:

| Decision | Rationale (from code comments) |
|----------|-------------------------------|
| Notifications called in-process, not via HTTP | Avoids HTTP overhead and enables transactional atomicity — `notification.service.ts:15-19` |
| `estimated_duration_minutes` kept alongside `estimated_hours` | Additive migration; older rows and queries still depend on minutes — `004_extend…:17-18` |
| Case `avg_resolution_hours` uses `updated_at` | No `completed_at` column exists; `updated_at` reflects the completing transition — `maintenance.service.ts:399-401` |
| `low_stock` answered per-location, not org-wide | Precise and pagination-safe, unlike summing across locations — `inventory.service.ts:104-105` |
| `location_id` required on reserve/consume/adjust (stricter than spec) | A part stocked at multiple locations makes an unqualified movement ambiguous — `inventory.ts:56-57` |
| Users list shows one role per user | Flat table rendering; earliest-assigned wins — `user.service.ts:31-33` |
| Asset lifecycle ignores `deleted_at` | Compliance requires history to survive deletion — `asset.service.ts:219-220` |
| `parts.sku` defaults to `part_number` | `sku` predates `part_number` and remains the DB's required identifier — `inventory.service.ts:43-45` |
| Document version chain stored forward | The schema tracks `superseded_by_document_id` on the *old* row, so linking updates the predecessor — `document.service.ts:43-45` |

These comments are the codebase's strongest maintainability signal: they explain *why*, not *what*, and each one answers a question a future reader would otherwise have to reverse-engineer.

---

## 16. Scaling Limits (in the order they'd bite)

1. **No horizontal scale path for scheduled work** — there is no scheduler at all, so SLA breach detection must be added before it can be scaled.
2. **Synchronous S3 uploads block request threads** — a 10-photo defect report holds a connection for the full upload duration. Move to presigned direct-to-S3 uploads.
3. **Sequence generation counts rows per insert** — `COUNT(*)` over a year of cases on every case creation degrades linearly. Replace with a Postgres sequence or a per-org counter table.
4. **Offset pagination** — `LIMIT/OFFSET` degrades on deep pages. Cursor pagination for the audit log first, since it grows fastest.
5. **Single Express process** — no clustering configured. `PM2`/`cluster` or multiple container replicas needed; the app is stateless apart from Redis, so this is straightforward.
6. **Audit log has no partitioning or retention policy** — it grows monotonically, is never pruned (the trigger forbids deletion), and is queried with filters on `created_at`. Time-based partitioning will eventually be required.
7. **No read replicas** — all reads hit the primary. Reporting queries (`/stats`, audit export) would benefit from a replica.
8. **No caching layer beyond Redis token storage** — `GET /locations` sets a 5-minute client `Cache-Control` header; nothing else is cached server-side.

---

## 17. Directory Map

```
backend/src/
├── app.ts              Express app: cors → json → 14 route mounts → error handlers
├── index.ts            dotenv + listen
├── config/
│   ├── database.ts     Knex pg pool (min 2 / max 10)
│   ├── redis.ts        lazy singleton with connect-promise memoization
│   └── s3.ts           upload + presign; MinIO-compatible via S3_ENDPOINT
├── middleware/
│   ├── errorHandler.ts AppError · errorHandler · notFoundHandler
│   └── multiTenant.ts  JWT verify · requireRoles · enforceTenantMatch
├── routes/             13 files — HTTP + Joi + role guards
├── services/           13 files — business logic + transactions + audit
├── types/              10 files — domain types shared by routes and services
└── utils/logger.ts     pino root logger (services use .child({ module }))

database/
├── migrations/         001 (21 tables + trigger + FTS) … 006
└── seeds/              001_seed_test_data.ts

web/src/
├── pages/              29 routes (Pages Router)
├── components/         62 components (Layout · Forms · public · domain)
├── services/           api.ts + 12 domain clients
├── store/              authStore (persisted) · defectFormStore
├── hooks/              useRequireAuth · useDebouncedValue
├── lib/                display metadata + formatters per domain
└── types/              13 modules mirroring backend response shapes
```

---

## 18. Related Documents

| Document | Contents |
|----------|----------|
| [`../README.md`](../README.md) | Feature list, full API reference, schema, setup |
| [`../TODO.md`](../TODO.md) | Audited task checklist with file citations |
| [`GAPS-REPORT.md`](./GAPS-REPORT.md) | Production readiness assessment |
| [`PRD.md`](./PRD.md) | Product requirements |
| [`DESIGN.md`](./DESIGN.md) | Design system |
| [`TECHSTACK.md`](./TECHSTACK.md) | Original technical architecture plan |

---

*Written from a complete read of the codebase on 2026-07-29. Every claim cites a file and, where useful, a line number.*

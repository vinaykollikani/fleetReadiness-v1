# `dashboard.png`

**Route**: `/dashboard`
**Source**: `web/src/pages/dashboard.tsx`
**Viewport**: 1440 × 900 @ 2×
**Sign in as**: `alice.admin@acmefleet.test` (admin — shows all 10 sidebar items)

---

## Why this is the lead screenshot

It is the only view that shows the whole product at once: fleet health, SLA pressure, work in flight, and supply risk. A visitor should understand what the platform does within about three seconds of looking at it.

---

## What must be visible

Capture the full page from the sidebar through the bottom of the two-column row.

**Sidebar** — all 10 items (Dashboard, Assets, Defects, Cases, Work Orders, Technicians, Inventory, Documents, Audit Log, Settings), with Dashboard highlighted as active. This only renders in full for an `admin`; a technician sees 4 items.

**Fleet Readiness panel** (top) — three cards with colored status dots and percentages:
- 🟢 Ready · 🟡 Caution · 🔴 Down

With the default seed, the 20 assets distribute as roughly 12 active, 4 maintenance, 4 new, 0 retired — so Down reads `0`. Consider retiring one asset first (see below) so all three bands are non-zero and the color system is legible.

**KPI row** — four cards: Cases Open, Work Orders Active, Overdue Cases (red), Low Stock Parts (amber). The seeded data produces non-zero values in the first three.

**Active Cases table** — SLA-sorted, showing case number, asset code, priority badge, status badge, and a colored SLA badge. Ensure at least one row shows a red/amber SLA badge — that's the single most product-defining element on the page.

**Recent Notifications panel** — right column.

---

## Setup for the strongest capture

The seed creates **no notifications**, so the right panel will read "No unread notifications" unless you generate some. Two minutes of setup fixes this:

1. **Generate notifications** — open any case in `assigned` status, then assign it to a technician (Cases → open a case → Update Status → Assign). This fires a `case_assigned` notification. Repeat for 2–3 cases with different technicians.

2. **Make an SLA badge red** — the seed sets `sla_due_at` to `now + 3…11 days`, so everything reads green. Either create a new case with `critical` priority (4-hour SLA → immediately amber), or backdate one directly:
   ```sql
   UPDATE maintenance_cases
   SET sla_due_at = NOW() - INTERVAL '2 hours'
   WHERE case_number = 'CASE-0002';
   ```

3. **Make Down non-zero** — retire one asset via `/assets/[id]` → set status to Retired.

4. **Trigger a low-stock alert** (optional) — the seed stocks every part above its reorder threshold, so Low Stock Parts reads `0`. Consume stock via `/inventory` → Stock tab → Adjust → Remove, dropping one part to at or below its threshold of 5.

---

## Framing

- Include the sidebar — it communicates product scope.
- Include the header with the org name and user menu.
- Crop at the bottom of the Active Cases / Notifications row; the page ends there.
- Do not capture mid-refresh. The page refetches every 30 seconds; wait for a settled state with no skeleton pulses.

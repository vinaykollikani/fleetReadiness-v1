# `cases.png`

**Route**: `/cases/[id]` — the **detail** page, not the list
**Source**: `web/src/pages/cases/[id].tsx`
**Viewport**: 1440 × 900 @ 2×
**Sign in as**: `marcus.diaz@acmefleet.test` (maintenance_supervisor) or `alice.admin@acmefleet.test`

---

## Why the detail page, not the list

The list is a table — visually interchangeable with any CRUD app. The detail page is where the product's actual thesis is visible: a case is not a ticket, it is a linked record connecting an asset, a defect, an assignee, an SLA clock, work orders, and an immutable audit trail. That relational density is the differentiator.

---

## Which case to open

Pick one in **`in_progress`** or **`inspection`** status — those have the richest detail:
- They have an assigned technician (so the Assigned-to field is populated).
- They have at least one work order (so the Work Orders table is not empty).
- The "Create Work Order" button renders (it only appears for `in_progress` / `inspection` / `completed`).

From the seed, `CASE-0004` is `in_progress` / `critical`, and `CASE-0005` is `inspection` / `medium`. `CASE-0004` is the stronger choice — critical priority renders the most visually urgent badges.

---

## What must be visible

**Header row** — case number (`CASE-0004`), priority badge, status badge, all inline.

**Left column (3/5 width):**
- Title + description card, with a 2×2 detail grid: Asset (as a blue link), Created by + date, Assigned to, SLA Deadline (rendered as a colored `SLABadge`).
- **"Reported from Defect" card** — only renders when `defect_id` is set. All seeded cases link to a defect, so this should appear. It shows the defect title and a severity badge. This card is important: it visualizes the defect → case chain.
- **Work Orders table** — WO number, status badge, started, completed.
- **Audit Trail** — the compliance element. Should show at least 2–3 entries.

**Right column (2/5 width):**
- Update Status card with the current status badge and the transition action controls.
- Priority card with a dropdown and Save button.

---

## Setup

The seed creates cases with audit history only if you have interacted with them — seeded rows are inserted directly and generate **no audit entries**. To populate the Audit Trail card:

1. Open the case.
2. Make 2–3 changes through the UI — change priority, reassign the technician, advance the status.
3. Each write produces a `case_updated` audit row with before/after state.

Without this the Audit Trail card renders empty, which undersells the strongest feature on the page.

---

## Framing

- Full width including the sidebar, with Cases highlighted as active.
- Capture from the "← Back to Cases" link down through the Audit Trail card.
- If the page is taller than 900px, prefer a full-page capture over a crop — showing both columns end-to-end is the point.
- Ensure the SLA badge is amber or red rather than green; urgency is what makes the screenshot legible at a glance (see `dashboard.md` for how to backdate `sla_due_at`).

---

## ⚠️ Note

The **"Create Work Order" button links to `/work-orders/new`, which does not exist** (`cases/[id].tsx:150`). It renders fine and is safe to include in a screenshot — just don't click it during a screen recording. See [`../GAPS-REPORT.md#i6`](../GAPS-REPORT.md).

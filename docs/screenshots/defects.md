# `defects.png`

**Route**: `/defects/[id]` — the **detail** page
**Source**: `web/src/pages/defects/[id].tsx`
**Viewport**: 1440 × 900 @ 2×
**Sign in as**: `marcus.diaz@acmefleet.test` (maintenance_supervisor) — needs review + case-link permissions

---

## Why this screen

Defect reporting is the entry point of the entire workflow and the only screen showing **field-captured photo evidence**. For an operator evaluating the product, "my technician photographed the crack and it's attached to the permanent record" is the moment it becomes concrete.

---

## What must be visible

**Header** — defect title, severity badge (color-coded: critical `#ef4444`, high `#f97316`, medium `#f59e0b`, low `#64748b`), status badge.

**Detail fields** — asset (linked), reporter name, reported date, description, initial diagnosis.

**📸 Photo gallery** — the critical element. Rendered by `components/PhotoGallery.tsx`. **The seed creates no photos**, so this requires setup (below). A screenshot of this page without photos misses its whole purpose.

**Linked case card** — shows the case number and status when the defect has been escalated.

**Status actions** — the transition controls (open → closed / merged).

**Audit trail** — chronological entries.

---

## Setup — required

The seeded defects have `photo_urls: []`. To produce a photo-bearing defect you must create one through the UI:

1. Ensure MinIO is running and the backend points at it:
   ```bash
   docker compose up -d
   # backend/.env must contain:
   #   S3_ENDPOINT=http://localhost:9000
   ```
   Without `S3_ENDPOINT`, the backend targets real AWS S3 and the upload fails with a 502.

2. Go to `/defects/new`.

3. Fill the form:
   - **Asset** — search the combobox for `AST-` and pick one (e.g. `AST-006`, a Skydio drone).
   - **Title** — something concrete and visual: *"Cracked propeller blade — port side rotor"*.
   - **Severity** — `critical` or `high`, for the strongest badge color.
   - **Description** — a realistic field report, 2–3 sentences.

4. **Attach 2–3 photos.** Use real equipment images if you have them; otherwise any images work, but generic stock photos weaken the screenshot considerably. Photos of actual drone/generator/vehicle components are worth sourcing.

5. Submit, then open the created defect.

6. **Populate the audit trail** — edit the initial diagnosis, then link the defect to a case. Each write adds an audit entry.

7. **Populate the linked-case card** — use the "Link to case" control. ⚠️ It requires pasting a raw case UUID (`defects/[id].tsx:214`); copy one from the URL of any case detail page.

---

## Framing

- Full width with the sidebar, Defects highlighted as active.
- The photo gallery must be in frame — if the page is tall, prioritize a crop that includes the header, severity badge, and gallery over one that includes the full audit trail.
- Two to three photos read better than one; a single image looks incidental, a grid looks like a system of record.
- Verify the images are fully loaded before capturing — they load from MinIO on `localhost:9000` and can pop in late.

---

## Alternative framing

If you cannot source good photos, capture `/defects/new` mid-report instead — form filled in, asset selected, photo thumbnails staged for upload. It tells the "field technician reports a problem" story without needing polished imagery.

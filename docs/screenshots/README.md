# Screenshots

Place captured `.png` files in this directory. The root [`README.md`](../../README.md) already references four of them:

```markdown
![Dashboard](./docs/screenshots/dashboard.png)
![Case Management](./docs/screenshots/cases.png)
![Defect Report](./docs/screenshots/defects.png)
![Mobile App](./docs/screenshots/mobile.png)
```

Each `.md` file here describes what its corresponding `.png` should show. Delete the `.md` once the real screenshot exists.

---

## Before capturing

```bash
docker compose up -d
cd backend && npm run db:reset && npm run dev    # terminal 1
cd web && npm run dev                            # terminal 2
```

Sign in at `http://localhost:3001/login`:

```
Email:    alice.admin@acmefleet.test
Password: Password123!
```

*(The organization slug is hardcoded to `acme-fleet` — there is no org field on the form.)*

Use `alice.admin@acmefleet.test` for anything showing the audit log, settings, or the full sidebar — it is the only seeded account with the `admin` role.

---

## Capture standards

| Setting | Value |
|---------|-------|
| Viewport | 1440 × 900 (desktop), 390 × 844 (mobile) |
| DPR | 2× (retina) |
| Format | PNG |
| Browser chrome | Excluded — capture the viewport only |
| Theme | Light (the app has no dark mode) |

**Before every capture:**
- Hide or dismiss any `react-hot-toast` notification.
- Wait for skeleton loaders to resolve — the dashboard auto-refreshes every 30s, so let a cycle complete.
- Confirm no empty states are showing where seeded data should appear.
- Check that no real personal data is visible. All seeded accounts use `@acmefleet.test` addresses, which are safe.

---

## Files to produce

| File | Route | Spec |
|------|-------|------|
| `dashboard.png` | `/dashboard` | [dashboard.md](./dashboard.md) |
| `cases.png` | `/cases/[id]` | [cases.md](./cases.md) |
| `defects.png` | `/defects/[id]` | [defects.md](./defects.md) |
| `mobile.png` | — | [mobile.md](./mobile.md) ⚠️ blocked |

### Optional extras

Worth capturing for a pitch deck or docs site, though not referenced by the README:

| File | Route | Why it's compelling |
|------|-------|---------------------|
| `audit-log.png` | `/audit-log` | The compliance differentiator — filters + JSON diff viewer |
| `inventory.png` | `/inventory` | Stock tab showing low-stock badges |
| `technician.png` | `/technicians/[id]` | Performance metrics incl. first-time-fix rate |
| `work-order.png` | `/work-orders/[id]` | Status actions + photo gallery |
| `landing.png` | `/` | The dark "Precision" marketing homepage |

---

## ⚠️ Known blockers

- **`mobile.png` cannot be produced.** `mobile/` contains only a `.env` file — no app exists. See [mobile.md](./mobile.md).
- **Some screens require setup before they show data.** The seed creates no notifications and no documents. See the individual specs for the steps that generate them.

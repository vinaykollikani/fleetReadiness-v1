# `mobile.png`

> ## ⚠️ BLOCKED — the mobile app does not exist
>
> `mobile/` contains exactly two files: `.env` and `.env.example`.
> There is no `package.json`, no source code, no Expo configuration.
> **This screenshot cannot be produced.**

---

## Current state

```
mobile/
├── .env             # API_URL, API_TIMEOUT, LOG_LEVEL, ENV
└── .env.example     # identical
```

The directory is also declared as an npm workspace in the root `package.json`, but `npm ls --workspaces` resolves only `backend` and `web` — npm skips it because there is no manifest.

---

## Options until it exists

**Option A — remove the reference (recommended).**
Delete this line from the root `README.md`:
```markdown
![Mobile App](./docs/screenshots/mobile.png)
```
A broken image in the README is worse than no image. The README's [Planned 📋](../../README.md#planned-) section already discloses that the mobile app is unbuilt, so removing the placeholder costs nothing in honesty.

**Option B — substitute a responsive web capture.**
The web dashboard uses Tailwind responsive classes throughout (`sm:` / `lg:` breakpoints) and degrades reasonably on a phone viewport. Capture `/work-orders` or `/defects/new` at 390 × 844 and rename the file `responsive.png`, with the README caption changed to *"Responsive web — technician view"*.

Do **not** label a web capture as the mobile app. It would misrepresent what has been built, which is exactly what this documentation set exists to avoid.

**Option C — build it.**
See [`../../TODO.md`](../../TODO.md) → Phase 4 for the 12-task breakdown.

---

## Spec — for when the app exists

The most compelling mobile screen is the **technician work order view**, because it is the one genuinely mobile-native workflow: a technician standing in front of a broken machine, updating status and capturing photos.

| Property | Value |
|----------|-------|
| Device frame | iPhone 15 Pro (393 × 852) or Pixel 8 |
| Screen | Work order detail |
| Signed in as | `alex.kim@acmefleet.test` (technician) |

Should show: work order number, asset name and code, status badge, the transition action button (*Acknowledge* / *Start Work* / *Complete*), a notes field, and camera-captured photo thumbnails.

Optionally show an **offline indicator** — offline-first defect capture is the strongest argument for a native app over responsive web, since field sites frequently have no connectivity.

Use a device frame (mockup bezel) rather than a bare screenshot; it reads unmistakably as mobile at README thumbnail size.

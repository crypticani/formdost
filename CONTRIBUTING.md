# Contributing to FormDost

Thank you for helping keep FormDost accurate and up to date. All exam listings and state certificate portal links are stored as plain JSON files, so you can contribute via a simple Pull Request.

## 1. Adding or Updating an Exam

1. Create or edit a `.json` file in `data/exams/` (for example, `data/exams/ibps-po-2026.json`).
2. Use only **official** government / conducting-body URLs (`official_notification_pdf`, `apply_online`, `official_portal`).
3. Follow the required schema:
   - `id`: lowercase alphanumeric slug with hyphens (must be unique and match your filename)
   - `title`: full exam title
   - `conducting_body`: official organization name
   - `category`: one of `UPSC`, `SSC`, `Banking`, `Railway`, `Defence`, `State PSC`, `PSU`, `Teaching`
   - `state`: `"All India"` or the specific State/UT name
   - `vacancies`: non-negative integer
   - `qualification`: concise eligibility summary
   - `age_limit`: `{ "min": 18, "max": 30, "cutoff_date": "YYYY-MM-DD" }`
   - `dates`: `{ "notification": "YYYY-MM-DD", "apply_start": "YYYY-MM-DD", "apply_end": "YYYY-MM-DD", "exam_date": "YYYY-MM-DD" }` (`exam_date` may be `"TBA"`)
   - `links`: `{ "official_notification_pdf": "https://...", "apply_online": "https://...", "official_portal": "https://..." }`
   - `status`: `"active"`, `"upcoming"`, or `"archived"`

4. Validate your JSON locally before opening a PR:

```bash
node scripts/validate.mjs
```

## 2. Updating a State Certificate Portal

1. Open `data/certificates/states.json`.
2. Locate the state or union territory in the `states` array.
3. Update `portal_name` or `portal_url` with the official `.gov.in` / `.nic.in` portal URL.

## 3. Verifying the Full Build

```bash
npm install
npm run build
```

All Pull Requests must pass `node scripts/validate.mjs` and `astro build` with zero errors.

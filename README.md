# FormDost

Static, zero-clutter directory for Indian competitive exams with direct official links, eligibility details, and browser-local form utilities.

100% browser-local tools. Zero ads. Zero tracking.

## Tech Stack

- [Astro](https://astro.build/) (`output: 'static'` for GitHub Pages)
- [Tailwind CSS](https://tailwindcss.com/)
- [Zod](https://zod.dev/) (build-time JSON schema validation)
- [pdf-lib](https://pdf-lib.js.org/) (client-side PDF utilities)

## Project Structure

```text
├── data/exams/          # Exam JSON records validated at build time
├── scripts/validate.mjs # Zod schema validator for data/exams/*.json
├── src/
│   ├── layouts/
│   │   └── BaseLayout.astro
│   └── pages/
│       ├── index.astro        # Exam directory & client-side filters
│       ├── calendar.astro     # Exam schedule & deadlines
│       ├── certificates.astro # Document checklists
│       └── tools.astro        # Browser-local photo/PDF tools
├── astro.config.mjs
├── tailwind.config.mjs
└── package.json
```

## Development

```bash
npm install
npm run dev
```

## Validation & Build

Validate all exam JSON files and build the static site into `dist/`:

```bash
npm run build
```

To run only the exam data validator:

```bash
node scripts/validate.mjs
```

## Adding an Exam

Add a new `.json` file in `data/exams/` matching the schema enforced by `scripts/validate.mjs`:

- `id`: lowercase alphanumeric slug with hyphens
- `title`, `conducting_body`, `state`, `qualification`
- `category`: `UPSC` | `SSC` | `Banking` | `Railway` | `Defence` | `State PSC` | `PSU` | `Teaching`
- `vacancies`: non-negative integer
- `age_limit`: `{ min, max, cutoff_date }` (`YYYY-MM-DD`)
- `dates`: `{ notification, apply_start, apply_end, exam_date }` (`YYYY-MM-DD`, `exam_date` may also be `"TBA"`)
- `links`: `{ official_notification_pdf, apply_online, official_portal }` (valid URLs)
- `status`: `active` | `upcoming` | `archived`

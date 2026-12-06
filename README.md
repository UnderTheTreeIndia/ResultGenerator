# Under The Tree — Result Cum Certificate System

A Next.js app that takes student marks (CSV/Excel), generates branded PDF Result Cum Certificates, stores them in Supabase, and exposes a public verification page per certificate.

- **Marks visibility on the certificate**: subject names with subject-wise grades only, plus an overall grade letter. **No marks, totals, average, or percentage are ever rendered** on the PDF or the public verify page.
- **The marks sheet is the only input.** There is no student registry: name, class, section and an optional `enrollment` column come straight from the sheet. Students without an enrollment number get a certificate without one.
- Branded with the UTT logo (page watermark + header) and the Chief Mentor's signature.

## Stack

- Next.js 16.2.4 (App Router) · React 19 · TypeScript · Tailwind CSS v3
- Supabase (Postgres + Storage)
- Puppeteer-core + `@sparticuz/chromium` for headless PDF
- `xlsx` + `papaparse` for spreadsheet parsing
- `iron-session` for the single-password admin gate
- `archiver` for ZIP downloads

## Project layout

```
app/
  page.tsx                            landing
  admin/                              gated by middleware
    page.tsx                          dashboard + upload + generate
    login/page.tsx
    students/page.tsx                 registry import + browse
    batches/[batch_id]/page.tsx
  api/
    auth/                             login + logout
    admin/{upload,generate,batches/[id]/zip}/route.ts
    certificate/[id]/route.ts         redirect to PDF
    verify/[certificate_id]/route.ts  public JSON
  verify/[certificate_id]/page.tsx    public page
components/                           AdminWorkflow, LogoutButton
lib/
  env.ts                              zod-validated env
  supabase/{server,admin,browser}.ts
  auth/session.ts                     iron-session helper
  parse/                              normalize, validate, csv, excel
  grading/                            grade band, totals, 42 bilingual remarks
  certificate/                        id minting, HTML render, Puppeteer
supabase/                             schema.sql, storage-policies.sql, migrations/
scripts/                              make-sample-template.ts, render-smoke.ts
samples/                              sample-template.{csv,xlsx} + reference originals
docs/DEPLOYMENT.md                    Supabase + Vercel walk-through
proxy.ts                              Next 16 proxy (was `middleware.ts`)
```

## Local quickstart

```bash
npm install
cp .env.example .env.local
# Fill in Supabase credentials, ADMIN_PASSWORD, and a 32-byte SESSION_SECRET:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run gen:sample          # writes samples/sample-template.{csv,xlsx}
npm run render:smoke        # writes tmp/cert.{html,pdf} via local Chrome
npm run dev                 # http://localhost:3000
```

The first time, log in at `/admin/login`, then **Dashboard → Upload marks template** with `samples/sample-template.csv` and click Generate.

## Workflows

### Admin

1. **Login** at `/admin/login` (single shared password).
2. **Upload marks** at `/admin` — columns `name`, `class`, `section`, `exam_type`, an optional `enrollment` (also accepted as `Enrollment No` / `Enrolment Number`), and one column per subject. Invalid rows are listed but excluded. Per-row marks can be edited inline.
3. **Generate** — the client chunks rows in batches of 15 and posts to `/api/admin/generate`. PDFs are rendered, uploaded to the `certificates` storage bucket, and a row is inserted into `results`.
4. **Download ZIP** at `/admin/batches/{batch_id}` or via the deep link shown on completion.
5. **Certificates** at `/admin/results` — search all certificates; edit, re-issue (rebuild the PDF, same ID/link/QR), delete, or share on WhatsApp, one at a time or in bulk.
6. **Reports** at `/admin/reports` — per-class grade distribution, subject averages and students needing attention; print or save as PDF.
7. **Marks sheet template** — download a blank sheet or one pre-filled with a class's students and subjects from the dashboard. Rows with no marks are skipped on upload.

### Public verification

Parents enter the certificate ID on the home page (or scan the QR code) to reach `/verify/UTT-2025-Cclass-XXXXXX`, where they can view, download and share the certificate. There is deliberately no lookup by name. The page exposes only display-safe fields; marks are stripped server-side from the response.

## Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for a step-by-step Supabase + Vercel walk-through.

## Hardening TODOs

- Rate-limit `/api/auth` (none in v1).
- Optional: replace single-password gate with Supabase Auth for multiple admins.
- Optional: Google Sheets import (deferred from spec).

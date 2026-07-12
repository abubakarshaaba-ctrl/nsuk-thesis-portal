# NSUK Thesis Topic Portal

A simple web platform for students to submit thesis topics and check their status, and for
the department to manage supervisor assignments, approvals, and export records to Excel.

Repo: https://github.com/abubakarshaaba-ctrl/ghidi

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/abubakarshaaba-ctrl/ghidi)

## Features

- **Student side (no login):**
  - Live stat cards: total topics submitted, approved count, supervisors assigned.
  - Submit surname, first name, other name, registration number, and thesis topic.
  - Resubmitting with the same registration number updates the previous entry, as long as it
    has not yet been approved.
  - Check status by registration number: shows the thesis topic, approval status, and
    assigned supervisor's name and phone number.
- **Admin side (`/admin.html`, no login):**
  - View, search, and edit all submissions.
  - Assign/edit supervisor's name and phone number.
  - Approve / un-approve a thesis topic.
  - Delete a record.
  - Export all records to an `.xlsx` file.
  - Import an edited `.xlsx` export to update existing records by registration number.

## ⚠️ Security note

Per your instructions, **no login is required anywhere, including the admin panel**. This
means anyone who knows or guesses the `/admin.html` URL can edit supervisor assignments,
approve theses, or delete records. There is no authentication layer at all.

If you change your mind later, the easiest upgrade path is to add a single shared password
check in front of the `/api/admin/*` routes in [server/index.js](server/index.js) — ask and
this can be added in a few minutes.

## Project structure

```
server/
  index.js         Express app entry point
  db.js            PostgreSQL connection + schema bootstrap
  routes/
    public.js      Student-facing endpoints (submit, check status)
    admin.js        Admin endpoints (list, update, delete, export/import xlsx)
public/
  index.html        Student page (submit / check status)
  admin.html         Admin page (manage records)
  css/style.css      Shared NSUK green & gold theme
  js/main.js         Student page logic
  js/admin.js        Admin page logic
db/schema.sql        Table definition (created automatically on startup)
```

## Setup

1. **Install dependencies**
   ```
   npm install
   ```

2. **Set up a PostgreSQL database.** Any hosted Postgres works: [Render](https://render.com),
   [Railway](https://railway.app), [Supabase](https://supabase.com), or [Neon](https://neon.tech)
   all have free tiers. Create a database and copy its connection string.

3. **Configure environment variables**
   ```
   cp .env.example .env
   ```
   Edit `.env`:
   ```
   DATABASE_URL=postgres://user:password@host:5432/dbname
   DB_SSL=true
   PORT=3000
   ```
   Set `DB_SSL=false` only for a local Postgres install without SSL.

4. **Run it**
   ```
   npm start
   ```
   The table is created automatically on first run. Visit:
   - `http://localhost:3000/` — student submission & status check
   - `http://localhost:3000/admin.html` — admin management panel

## Deploying (public URL)

**Why not GitHub Pages?** GitHub Pages only serves static HTML/CSS/JS — it cannot run the
Node.js server or connect to PostgreSQL that this app needs to actually save submissions. The
code lives on GitHub either way; a small host is needed to *run* it.

This repo includes a [render.yaml](render.yaml) Blueprint, so deploying is one click:

1. Click the **Deploy to Render** button at the top of this README.
2. Sign in to Render with your GitHub account (free, no credit card required for the free
   tier) and approve access to the `ghidi` repo.
3. Render provisions both the free web service (named `ghidi` in [render.yaml](render.yaml))
   and a free PostgreSQL database automatically, wires up `DATABASE_URL`/`DB_SSL` for you, and
   gives you a public URL: `https://ghidi.onrender.com` (if that exact name is already taken
   on Render, it will assign a close variant such as `ghidi-1`).
4. The database table is created automatically the first time the app boots.

Note: Render's free web service spins down after inactivity, so the first request after a
quiet period takes ~30-50 seconds to wake up.

Alternatively, deploy manually to Render, Railway, Fly.io, or any Node host:

1. Create a new **Web Service**, connect the GitHub repo.
2. Build command: `npm install`. Start command: `npm start`.
3. Add `DATABASE_URL` (and `DB_SSL=true`) environment variables pointing at your Postgres
   instance.

## Customizing the branding

The header uses the university logo at `public/assets/logo.png`. Replace that file with an
updated logo (keep the filename, or update the `src` in `index.html` / `admin.html`) if it
ever changes.

Colors, fonts, and spacing live in [public/css/style.css](public/css/style.css) under the
`:root` CSS variables (`--green-dark`, `--green`, `--gold`, etc.) if you want to adjust the
theme.

# GA_Horizon

GA_Horizon is a lightweight Grand Archive season companion focused on Malaysia. It helps try-hard players and organisers track weekly events, store championships, regional tournaments, and venue details in a clean, mobile-friendly dashboard.

## Website

Live site: https://grand-horizon-five.vercel.app/

## Purpose

The site is designed to keep event information easy to scan and quick to use in practice:

- weekly store events and championships
- season tracking across the active tournament window
- regional event listings with a separate visual treatment
- official venue data and Google Maps navigation links
- basic season status metadata, including the current season guide
- per-store championship detail pages with prize structure, entry fee, and registration links, where available

## Current status

The project is now database-backed: Supabase stores season, store, venue, and event data, with the front end reading from it directly. `supabase-config.js` also ships a static `fallbackEvents` array so the site still renders something reasonable if Supabase is ever unreachable.

`security-hardening.sql` defines the intended public read policies and revokes public write privileges. Apply it to the database before relying on those protections; the anon key embedded in `supabase-config.js` is public configuration, not a secret.

The main page displays:

- a database-driven season banner with the season logo, name, status, and guide
- a season dropdown when two or more seasons exist
- the newest active season by default, or the valid `?season=<slug>` selection
- seasonal events, filterable by search, state, country, and date status, with venue confirmation in a secondary filter, a clear-filters action, and a live result count
- TBD-date events shown until confirmed
- store cards with prominent dates, two-line venue addresses, map directions, and links through to each store's detail page
- fallback events and an offline notice when live event data is unavailable
- separate styling for regional tournaments
Past-dated events are hidden for active seasons only. Archived seasons show all
events, including past-dated ones. TBD-date events are always retained.

## Store detail pages

Every store (41 total) has a detail page at `stores/<Store Name>/index.html`. Rather than 41 separate static files, each is a small wrapper that sets a `slug` and loads one shared template (`stores/_template/render.js` + `style.css`), which queries the `store_detail_summary` Supabase view for that store's data.

Optional per-event fields — `format`, `entry_fee`, `registration_window`, `round1_time`, `registration_url`, `external_url`, `poster_url`, `prize_structure`, `highlights` — are nullable. A store's page shows whatever has been filled in and falls back to a plain "details coming soon" note for fields that have not. This means updating a store's info is a database edit, not an HTML edit, and pages upgrade automatically as organisers share their poster/prize details. Available registration, Omnidex, and directions links share one action row; dated events also offer an `.ics` download.

The Weatherlight Enterprise is currently the only fully-populated example (real prize structure, entry fee, registration form, and poster image), migrated in from what was previously a one-off hardcoded page.

## Project structure

- `index.html` — the main GA_Horizon event dashboard
- `README.md` — project overview and usage notes
- `PRD Shore Champs Malaysia.csv` — original source event data for the PRD season board (now superseded by Supabase as the live source of truth)
- `favicon.jpg` — site icon used for the browser tab
- `supabase-config.js` — Supabase connection config and static fallback event data
- `index.js` / `weekly.js` — external dashboard and weekly-page scripts
- `vercel.json` — deployment security headers
- `security-hardening.sql` / `verify-public-access.sql` — manual database hardening and verification
- `prd-season-supabase.sql` — initial schema, PRD data, and initial list view
- `migration.sql` — optional event detail fields and detail-view definition
- `cbl-season.sql` / `regionals-fix-and-kl-details.sql` — later season records and view refreshes
- `stores/_template/` — shared `render.js` and `style.css` used by every store detail page
- `stores/<Store Name>/index.html` — one lightweight wrapper per store (41 total), pointing the shared template at that store's slug

## Season launch and archive workflow

Run the SQL files in this order when launching a season:

1. `cbl-season.sql` inserts or updates the season record. Add verified store,
   venue, and event rows to that file before running it.
2. `archive-prd-season.sql` archives PRD. It is listed second so the CBL season
   record exists before PRD becomes archived.
3. `security-hardening.sql` reapplies the restricted views, RLS policies, and
   write revocations after the season scripts.

The dashboard loads season metadata from `seasons`, accepts
`?season=<slug>`, and remembers the selected season via `replaceState` when
switching. Detail-page links carry the season slug and query
`store_detail_summary` for that same season.

To prepare a new season:

- confirm the exact season name, slug, dates, guide URL, and logo URL
- provide every store championship as store name, date, address, and Google Maps URL
- confirm regional names, dates, addresses, and map links
- add CBL SQL store/venue/event upserts using explicit existing slugs
- create thin wrapper pages for any genuinely new stores

## Security hardening

For an already-populated database, run only `security-hardening.sql`; do not rerun
the seed/data scripts as part of this step. Then run `verify-public-access.sql`
in the Supabase SQL editor. Both scripts are repeatable. The views use
PostgreSQL 15+ `security_invoker` so underlying table RLS applies to the caller;
the trade-off is that `anon` and `authenticated` also need `SELECT` grants on
the referenced base tables. The migration grants those reads while restricting
their rows and revoking all table write privileges.
`weekly_schedules` is optional: if the table is absent, the migration skips its
policy and summary view, and the verification script reports that it is absent.

Deploy `vercel.json` with the site. Its CSP permits the pinned Supabase CDN,
Google Fonts, same-origin API requests, the configured Supabase project, and
HTTPS images. Existing inline CSS requires `'unsafe-inline'` in `style-src`;
inline scripts have been moved to external files.

## Notes for future expansion

The project is intentionally structured to support future features such as:

- more detailed season qualification tracking
- stronger venue validation workflows
- a separate life-counter or streaming overlay tool

A synced life counter would require a realtime backend or shared state service, since a static page alone cannot keep two separate devices synchronized.
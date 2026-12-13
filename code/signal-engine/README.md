# GTM Signal Engine

> **Public edition.** Demo mode works with no keys. The SEO API address is a placeholder; set `SEO_PIPELINE_BASE_URL` to your own. No real keys or contact data are in this repo.

A portfolio project: discovers companies showing buying-intent signals, resolves them into
deduplicated company records, enriches them, scores them against a configurable ICP, generates
an evidence-grounded "why now" explanation, and presents qualified accounts in a dashboard.

Built to demonstrate GTM engineering end to end — ingestion, normalization, entity resolution,
caching, deterministic scoring, AI reasoning kept separate from qualification logic,
observability, and error isolation — not just a UI wrapped around an LLM call.

## Problem

GTM/RevOps teams want a list of companies worth reaching out to *right now*, with a reason why —
not a static list scored once and left to rot. That requires continuously pulling public signals
(funding, hiring, launches, leadership changes), figuring out which signals are about the same
company, enriching each company with firmographic data, scoring it against an ICP, and explaining
the "why now" in a way a rep can actually use — without an LLM inventing facts that aren't there.

## Architecture

```
                    ┌─────────────────────────────────────────────┐
                    │              Trigger.dev (cron)              │
                    │   every 6h, free tier — proven to work live,  │
                    │   left un-deployed (activate when ready)      │
                    └───────────────────────┬───────────────────────┘
                                             │ calls
                                             ▼
     11 SignalSource adapters (see table below), each isolated —
     one failing never blocks the others                lib/jobs/pipeline.ts
                                             │           one run_id, records the whole batch
                                             ▼
                             1. normalize()          → NormalizedSignal
                             2. resolveCompany()      → dedupe vs. companies table
                             3. enrichCompanyCached() → cache-first, mock/Apollo
                             4. scoreCompany()        → deterministic, explainable
                             5. generateWhyNow()      → AI, evidence-grounded, qualified only
                             6. persist to Supabase   → companies/signals/scores/why_now_analyses
                                                       → job_runs observability row
                                             │
                                             ▼
                    ┌─────────────────────────────────────────────┐
                    │     Next.js UI (lib/data-access.ts reads)     │
                    │  /dashboard  /accounts  /accounts/[id]        │
                    │  /icp (config + research)  /admin (job runs)  │
                    └─────────────────────────────────────────────┘
```

Each stage is an isolated module with a typed interface so a provider can be swapped without
touching business logic:

- `SignalSource` (`lib/ingestion/sources/*`) — one adapter per source, each fails independently.
- `EnrichmentProvider` (`lib/enrichment/*`) — mock (default, free) or Apollo (opt-in, paid, live-verified).
- `AIProvider` (`lib/ai/*`) — demo template (default, free), an OpenRouter free-model fallback
  chain, the Claude Code CLI (your own subscription's included usage, $0 marginal), OpenAI, or
  Anthropic.
- Scoring (`lib/scoring/engine.ts`) is deterministic and has **no AI in it at all** — the model
  only explains an already-qualified account, it never decides qualification.

See [docs/architecture.md](docs/architecture.md) for the module-by-module breakdown,
[docs/data-model.md](docs/data-model.md) for the schema, and
[docs/scoring.md](docs/scoring.md) for exactly how every point is computed.

## Signal sources

| Source | What it finds | Cost |
|---|---|---|
| RSS/Atom (TechCrunch, Crunchbase News, SaaStr) | funding/launch news from 3 fixed outlets | free |
| Reddit search | community mentions of hiring/funding/launches | free (rate-limited by Reddit) |
| Web scrape (SEO Pipeline → Firecrawl → plain fetch waterfall) | watched company blogs | free |
| ATS job boards (Greenhouse/Ashby/Lever/Workable/SmartRecruiters) | real open GTM/SDR/RevOps roles at a company watchlist | free |
| RemoteOK | real open GTM/SDR/RevOps roles at **any** company posting one — discovers new companies, not just a watchlist | free |
| Google SERP (via the SEO Pipeline API) | broad intent-phrase web search: funding, leadership appointments, geographic expansion, partnership/tech-adoption announcements | free |
| Google News RSS | same intent phrases, independent redundant path | free |
| Hacker News "Who is hiring?" (monthly thread) | go-to-market roles posted by the people hiring, at companies no watchlist would have named — only posts following the `Company \| Role \| Location` convention are read | free |
| Hacker News (Algolia search) | launches, hiring threads, funding announcements | free |
| SEC EDGAR (Form D filings) | official private-funding-round filings — real structured company names, no extraction guessing, but genuinely noisy (most Form D filers are investment SPVs, not operating companies; filtered by name pattern, not eliminated) | free |
| Product Hunt | today's product launches, scraped from the public leaderboard — no OAuth app/token needed | free |

**Considered and not built: G2 negative reviews.** Checked live whether a company's dissatisfaction
with its current vendor could be sourced from G2's public review pages — it can't, reliably.
Review snippets almost never reveal which company the reviewer works at; that mapping is
literally what G2 sells as paid "buyer intent" data. Rather than fake a low-confidence version,
this signal type isn't sourced at all right now.

## Stack

| Layer | Choice | Cost |
|---|---|---|
| Frontend/backend | Next.js 15 (App Router) + TypeScript + Tailwind | free |
| Database | Supabase (Postgres), free tier — live-verified | free |
| Background jobs | Trigger.dev v4, free tier — live-verified, not deployed | free |
| Signals | 11 sources, see table above | free |
| Enrichment | mock (default) or Apollo (opt-in, live-verified: real firmographic data, ~$0.01/company) | free by default |
| AI | provider abstraction — demo template by default, OpenRouter fallback chain live-verified at $0 | free by default |
| Tests | Vitest | free |

## Direct account search

The dashboard's "Direct Account Search" box (`components/QuickIngestBar.tsx`) lets you type a
company name and get a real, on-demand answer instead of waiting for the next scheduled run. It
asks nine sources about that one company and reports honestly when nothing turned up rather than
manufacturing a result:

- Google (via the SEO Pipeline), Google News, Hacker News, Reddit, and that company's ATS job
  board — the same kind of public mention/hiring data any scraper could find.
- **Certificate Transparency logs** (`lib/ingestion/sources/cert-transparency.ts`, via the free
  public [crt.sh](https://crt.sh) search) — every publicly-trusted TLS certificate is logged the
  moment it's issued, so a company standing up a new `app.`, `beta.`, or product subdomain shows
  up here, often weeks before any announcement exists for a news/search source to find. Filtered
  to single-level subdomains issued in the last 120 days, with the handful that exist on every
  domain (`www`, `mail`, `ns1`...) dropped as noise.
- **Page-change monitoring** (`lib/monitoring/page-watch.ts`) — the source a competitor can't copy
  by scraping once. It snapshots a company's pricing, careers and team/about pages, and on every
  later scan reports what lines were added or removed. The first scan of a company only records a
  baseline (and says nothing); the value builds the longer a company is watched. Needs the
  `page_snapshots` table (migration `0003`) to remember anything between runs; without Supabase it
  only remembers within one server process. A failed fetch is treated as "no information", never as
  a change, and a missing page that redirects to the homepage is ignored.
- **GitHub activity** (`lib/ingestion/sources/github-activity.ts`) — new public, non-fork repos
  from the company's own GitHub org in the last 90 days: engineering effort going into something
  new before it's marketed. The org is only accepted if its listed website or display name matches
  the company, so a stranger's `linear` or `ramp` account is never mistaken for the real one.
  Optional `GITHUB_TOKEN` raises the API limit from 60 to 5,000 requests/hour.
- **Real tech-stack detection** (`lib/enrichment/tech-detect.ts`, `dns-stack.ts`) — two independent
  public views of the company: its homepage (response headers and scripts) and its DNS records
  (where email is hosted, which services are allowed to send mail as the company, which tools it
  has verified the domain with — often HubSpot, Marketo, SendGrid, Atlassian, DocuSign). This feeds the company's real `technologies`
  field, so the ICP's "required technologies" scoring checks something actually observed instead
  of a guess. It only sees what a public homepage exposes — a CRM or data warehouse used
  internally is invisible to this and is never guessed at.

**Watching, not just searching.** On every scheduled run (and every "Run Pipeline Now" click)
the pipeline also re-checks up to `MONITOR_MAX_COMPANIES` (default 10, most recently updated first)
companies it already knows with the three "keep coming back" sources above — new subdomains, new
repos, changed pages. Companies from a one-off search become part of that watchlist automatically.

**Getting the right website.** Guessing `name.com` is wrong often enough ("Linear" → linear.com is a
different company), so the website-based sources only run against a domain that was either typed
explicitly — `Linear (linear.app)` — or whose homepage names the company in its title. If neither
holds, those sources are skipped rather than pointed at the wrong site.

**No people data.** The app deliberately doesn't list individual contacts: names and emails can't be
verified from public signals, and guessed ones aren't worth the harm of being wrong about a real person.

## ICP research

`/icp` has a "research from a company name" panel: it searches the web for the company (via the
free SEO Pipeline SERP endpoint), finds its real domain, then finds its customer/case-study/
pricing pages (sitemap-driven discovery, falling back to guessing common paths only if the
sitemap has nothing relevant), scrapes them, and drafts an ICP into the form for you to review —
it never saves automatically. With no `AI_PROVIDER` key set it falls back to an honest keyword
heuristic (industries/technologies only, everything else left blank rather than guessed); set
`AI_PROVIDER` for a fuller AI-synthesized draft. See `lib/icp-research.ts`.

## Demo mode — three usable layers

1. **`npm run dev` with zero configuration.** The UI reads directly from
   `lib/demo/seed-data.ts` (six fictional companies, run through the *real* scoring engine and
   the *real* demo AI provider) whenever Supabase isn't configured. Nothing to set up.
2. **`npm run pipeline` with zero configuration.** Runs the full
   ingest → normalize → resolve → enrich → score → why-now pipeline against the same seed
   signals (`DEMO_MODE=true`, the default) and prints the result — a dry run, since there's
   nowhere to persist to yet. Proves the engineering works end to end.
3. **With a free Supabase project configured**, both of the above start persisting real rows,
   `npm run seed` populates it with the curated demo dataset, and setting `DEMO_MODE=false`
   switches ingestion from seed data to the 11 live sources.

## Setup

```bash
npm install
cp .env.example .env   # defaults already work — DEMO_MODE=true, no keys required
npm run dev             # http://localhost:3000
```

To move past demo mode:

1. Create a free project at [supabase.com](https://supabase.com/dashboard).
2. Run every file in `supabase/migrations/` (0001, 0002, 0003) against it, in order (SQL editor, or `supabase db
   push` once linked).
3. Copy the project URL + anon key + service role key into `.env`.
4. `npm run seed` to populate it with the demo dataset, or `DEMO_MODE=false npm run pipeline`
   to run a live ingestion pass.
5. Optional: `npx trigger.dev@latest dev` (free tier) to run `trigger/jobs.ts` on its schedule
   instead of calling `npm run pipeline` by hand.

## Staying current without you

A scan does five things, in this order, and each is built to keep working when parts of it fail:

1. **Looks up** what you typed, plus the next few companies on the built-in watchlist that haven't been
   picked up yet (`lib/watchlist.ts` — ~50 well-known B2B software companies, so a fresh deploy has real
   accounts to show instead of an empty page). Add your own with `WATCHLIST_EXTRA="Acme (acme.com); Foo"`,
   or switch the built-ins off with `WATCHLIST_BUILTIN=false`.
2. **Re-checks** companies already held, *least recently checked first*, so a capped run rotates through
   the whole list over successive runs.
3. **Sweeps** the broad sources (news, forums, job boards, filings).
4. **Remembers.** Each company is scored on *everything* ever found about it, not just this run — last
   week's funding round still counts when today's run only finds a page edit — and a signal found again
   keeps its original first-seen date, so old news never looks fresh.
5. **Reports only what's new.** Page changes, new subdomains and new repos appear on `/changes`; accounts
   that just crossed the qualification line are flagged. A second scan right after the first reports
   nothing new.

Every scan has a time budget (48s) and stops starting new work when it's spent, so it finishes cleanly
inside a serverless time limit; the next scan carries on.

**Scheduled runs.** `vercel.json` registers a daily Vercel Cron call to `/api/cron`. Set `CRON_SECRET`
in Vercel and the call is authorised automatically; without it the route refuses everyone in production.
(Vercel's free plan allows daily cron. For more frequent runs, call the same route from a GitHub Actions
schedule with the same `Authorization: Bearer $CRON_SECRET` header.)

**Alerts.** Set `SLACK_WEBHOOK_URL` and a scan posts a short digest — newly qualified accounts and
changes noticed — but only when there is something new, so it never trains anyone to mute it.

**Export.** `/api/export` returns the accounts list as CSV (text that could be read as a spreadsheet
formula is neutralised, since signal titles come from third-party pages).

**Scoring** rewards signals that *converge*: funding plus hiring plus a changed pricing page is a company
building a sales motion, so each extra distinct kind of signal in the last 45 days adds strength
(see [docs/scoring.md](docs/scoring.md)).

**Before you have an ideal customer saved**, a live deploy ranks on signals alone (`lib/scoring/default-icp.ts`):
strength and recency, no size/industry/location, because those need a paid data provider and would
otherwise read "unknown" for everyone. (With unknowns given partial credit, the best possible score was
59.5 against a bar of 60, so nothing could ever qualify.) Save a real profile on the Ideal customer page
to bring the rest back.

**Seeding a fresh deploy faster.** Each scan from the site picks up 4 new watchlist companies (the time limit
is tight). To load the whole built-in list in one go, run this on your own computer, with your Supabase keys
in `.env` (no time limit there; a `GITHUB_TOKEN` avoids GitHub's anonymous rate limit):
`WATCHLIST_BATCH=50 DEMO_MODE=false npm run pipeline 60`

## Access control

Browsing accounts is public. Anything that writes data or spends compute — running a scan, looking
up a company, editing the ideal customer — needs the owner session, set by one password
(`ADMIN_PASSWORD`). Middleware blocks those pages and API routes, and each handler re-checks. With no
`ADMIN_PASSWORD`: everything is open on a developer's machine, and the owner controls are switched
off entirely in production, so a public deploy can never be triggered by strangers by accident.

## Deploying to Vercel

1. Create a Supabase project and run all three migrations (see "To move past demo mode" above).
2. Import this repo into Vercel as a new project — framework preset (Next.js) is auto-detected,
   no build config changes needed.
3. Before the first deploy, add these as Environment Variables in the Vercel project
   (Settings → Environment Variables, for all environments):
   - `DEMO_MODE=false`
   - `ADMIN_PASSWORD` — pick a long one; it unlocks scans, lookups and ICP edits
   - `CRON_SECRET` — any long random string; lets the daily scheduled scan in `vercel.json` run
   - optional: `SLACK_WEBHOOK_URL` for the digest, `GITHUB_TOKEN` for a higher GitHub rate limit
   - `NEXT_PUBLIC_SUPABASE_URL` — from Supabase Project Settings → API
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the `anon`/`public` key (the long `eyJ...` JWT, not the
     newer `sb_publishable_...` key — this codebase expects the classic format)
   - `SUPABASE_SERVICE_ROLE_KEY` — the `service_role`/`secret` key, same JWT format. Treat this
     one as a master password to your database — never commit it or paste it anywhere public.
4. Deploy. Connecting the repo doesn't always trigger a first build automatically — if the
   Vercel dashboard shows "No Production Deployment," push any commit to `main` (or use
   Deployments → the manual deploy option, if your dashboard shows one) to trigger it.
5. Once live, sign in (Owner sign in, top right) and press "Run a scan" on the overview to populate
   real data — a fresh deploy starts with an empty database.
6. Optional: for signals to refresh automatically instead of only on a manual click, deploy
   `trigger/jobs.ts` to Trigger.dev (see step 5 under "To move past demo mode" above) and add
   `TRIGGER_SECRET_KEY`/`TRIGGER_PROJECT_ID` to Vercel's env vars too.

## Environment variables

See [.env.example](.env.example) — every variable is documented inline. Nothing is required to
run in demo mode; everything else is opt-in.

## Local development

```bash
npm run dev          # Next.js dev server
npm run pipeline      # run the ingestion pipeline once (CLI)
npm run seed           # populate a configured Supabase project with demo data
npm run test           # vitest, single run
npm run test:watch     # vitest, watch mode
npm run build           # production build
```

## Example workflow

1. `npm run pipeline` — all 11 signal sources (or seed signals, in demo mode) are fetched,
   normalized, and grouped by company via entity resolution.
2. Each company is enriched (cache-first — a repeat run for the same domain costs nothing and
   makes no network call).
3. `scoreCompany()` produces a `total_score` and a fully-explainable `reasons[]` array from the
   active ICP config's weights — no AI involved.
4. Companies at or above `qualification_threshold` get a `generateWhyNow()` call: the AI
   provider is handed only the evidence collected for that company and told never to cite a
   source URL it wasn't given; anything it invents is filtered out before being trusted.
5. A `job_runs` row records processed/created/skipped counts and any per-company errors — one
   company failing (a timed-out enrichment call, a malformed AI response) never aborts the rest
   of the batch.
6. `/accounts` lists everything sorted by score; `/accounts/[id]` shows the full breakdown.

## Trade-offs

- **Company name/domain extraction from headlines is heuristic**, not NER — good enough for a
  portfolio project's signal volume, not production-grade at scale. A real deployment would swap
  in a proper extraction model behind the same `normalizeSignal()` function.
- **Entity resolution is O(companies) per signal** (linear scan + Jaro-Winkler), fine at hundreds
  of companies, would need an index/blocking strategy at tens of thousands.
- **The enrichment cache is a single Supabase table**, not a dedicated cache layer — appropriate
  at this scale, would move to Redis/Upstash if enrichment volume grew.
- **Grouping newly-discovered companies within one pipeline run** matches on exact lowercased
  name only (not fuzzy) — two differently-spelled mentions of a brand-new company in the same
  run could become two company rows until the next run's fuzzy match against the `companies`
  table catches up.
- **SEC EDGAR Form D is genuinely noisy, not just an extraction problem** — live-checked, and
  the clear majority of Form D filers are investment SPVs and fund vehicles filing for their own
  fund, not operating companies raising a round. Filtered by name pattern in
  `lib/ingestion/sources/sec-edgar.ts`, which removes most of it but not all — the remaining
  signal-to-noise ratio is lower than the other sources.

## Future improvements

- Real NER-based company extraction instead of headline heuristics.
- A feedback loop: when a rep marks an account "disqualified", feed that back into scoring
  weight suggestions.
- Slack/email digest of newly-qualified accounts instead of requiring a dashboard visit.
- Per-source signal-volume and enrichment-cost dashboards on `/admin`.
- A blocking/indexing strategy for entity resolution at higher company volume.

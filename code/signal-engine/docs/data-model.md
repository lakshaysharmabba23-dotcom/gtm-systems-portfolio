# Data Model

Schema source of truth: [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql).
TypeScript types: [`lib/types.ts`](../lib/types.ts).

## Tables

### `icp_configs`
One row per ICP profile (the app uses the most-recently-updated row as "active"). Holds the
target/excluded lists, employee/funding ranges, and the `weights` jsonb used by
`scoreCompany()` — see [scoring.md](scoring.md).

### `companies`
The entity-resolved, deduplicated company list. `domain` is unique; `status` tracks where the
account is in the outbound process (`new` → `qualified`/`disqualified` → `reviewing` →
`contacted`). `is_demo` marks rows seeded from `lib/demo/seed-data.ts` so they're never mixed
with live-pipeline data in reporting.

### `company_aliases`
Audit trail for entity resolution: every time a signal's company name/domain resolved to an
*existing* company via fuzzy or exact-name matching (not a fresh domain match), a row here
records `match_method` and `match_confidence` — lets you later review "why did we think these
were the same company."

### `signals`
Raw signal records after normalization, always linked to a `company_id` once resolved.
`unique (source_url, company_name)` prevents the same article/posting from being ingested twice
across repeated pipeline runs.

### `enrichment_cache`
Cache-first enrichment storage: `unique (domain, provider)`, `expires_at` for TTL. Checked before
any `EnrichmentProvider` call; written after every call with `cost_usd` so spend is auditable per
provider.

### `scores`
One row per scoring run for a company (kept historical — scores aren't overwritten in place, so
you can see how an account's score moved over time as new signals arrived). `reasons` jsonb is
the full explainability array described in [scoring.md](scoring.md).

### `why_now_analyses`
The AI-generated explanation for a qualified account, linked to the `scores` row that qualified
it. `evidence` jsonb only ever contains items whose `source_url` was in the evidence the model
was given — enforced in `lib/ai/why-now.ts` before this row is ever written.

### `job_runs`
Observability: one row per pipeline execution, with `records_processed/created/skipped` and an
`errors` jsonb array. See [architecture.md](architecture.md#observability).

## Entity relationships

```
icp_configs (1) ──────┐
                       │ icp_config_id (nullable)
companies (1) ── (N) signals
companies (1) ── (N) company_aliases
companies (1) ── (N) scores ── (0..1) why_now_analyses
companies (1) ── (N) enrichment_cache   [via domain, not a FK — cache is domain-scoped, not company-scoped]
```

`enrichment_cache` is keyed by `domain`, not `company_id`, deliberately — two different signals
for two not-yet-resolved company records on the same domain should still share one cache entry.

# Architecture

## Module boundaries

Every stage of the pipeline is its own module behind a typed interface (`lib/types.ts`), so
business logic never imports a specific provider directly:

| Concern | Module | Interface |
|---|---|---|
| Ingestion | `lib/ingestion/sources/*.ts` | `SignalSource` |
| Normalization | `lib/ingestion/normalize.ts` | pure function, no interface needed (one implementation) |
| Entity resolution | `lib/ingestion/entity-resolution.ts` | pure function |
| Enrichment | `lib/enrichment/*.ts` | `EnrichmentProvider` |
| Caching | `lib/enrichment/cache.ts` | wraps any `EnrichmentProvider` |
| Scoring | `lib/scoring/engine.ts` | pure function, deliberately has no AI dependency |
| AI reasoning | `lib/ai/*.ts` | `AIProvider` |
| Orchestration | `lib/jobs/pipeline.ts` | calls the above in order |
| Observability | `lib/jobs/run-tracker.ts` | `job_runs` table |
| Persistence | `lib/supabase.ts` + Supabase JS client | — |
| UI reads | `lib/data-access.ts` | the only module pages import from |

## Why AI is isolated from qualification

`lib/scoring/engine.ts` never imports anything from `lib/ai/`. Qualification (whether an account
crosses `qualification_threshold`) is 100% deterministic and reproducible — the same company and
signals always produce the same score. The AI only runs *after* a company already qualifies, and
its only job is to explain, in `generateWhyNow()`, using evidence it was explicitly handed. This
keeps "why is this account here" always answerable by reading `lib/scoring/engine.ts`, never by
guessing what an LLM might have done.

## Provider abstraction pattern

`EnrichmentProvider` and `AIProvider` follow the same shape: an interface with one method, a free
default implementation, one or more paid implementations gated behind an env var, and a factory
(`lib/enrichment/index.ts`, `lib/ai/index.ts`) that picks the implementation from env and falls
back to the free default with a console warning if a paid provider is selected but misconfigured.
Nothing downstream of the factory branches on provider name — `lib/jobs/pipeline.ts` and
`lib/ai/why-now.ts` call `.enrichCompany()` / `.complete()` without knowing which implementation
answered.

## Error isolation

Three layers of isolation, matching the spec's requirement that one company's failure never
aborts a batch:

1. **Per-source** (`lib/ingestion/sources/*.ts`): each source's internal loop wraps each item
   fetch in try/catch; a single feed/query failing logs a warning and continues with the rest.
2. **Per-call retry** (`lib/jobs/retry.ts`): every enrichment and AI call in the pipeline is
   wrapped in `withRetry()` — exponential backoff, configurable attempt count — before it's
   allowed to fail.
3. **Per-company** (`lib/jobs/pipeline.ts`): the whole enrich → score → why-now sequence for one
   company is inside a single try/catch; a failure after retries increments `records_skipped`
   and appends to the run's `errors[]`, and the loop moves to the next company.

## Observability

Every pipeline run gets one `job_runs` row (or in-memory record, when Supabase isn't configured)
via `startJobRun()` / `finishJobRun()` in `lib/jobs/run-tracker.ts`: `run_id`, `job`,
`started_at`/`finished_at`, `status`, and the processed/created/skipped counts plus `errors[]`
described above. `/admin` renders the most recent runs.

## Demo mode

`DEMO_MODE` (default `true`) swaps `gatherNormalizedSignals()` in `lib/jobs/pipeline.ts` from
live network fetches to the bundled seed signals in `lib/demo/seed-data.ts` — everything
downstream (resolution, enrichment, scoring, why-now, persistence) runs identically either way.
Separately, `lib/data-access.ts` falls back to `buildDemoDataset()` for every UI read whenever
Supabase isn't configured at all, so the dashboard has something to show before any setup.

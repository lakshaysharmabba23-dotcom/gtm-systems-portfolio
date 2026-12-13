# Waterfall Enrichment Engine 🌊⚡

> **Public edition.** All people and companies in the sample data and mock providers are fictional. Add your own provider keys in `.env` to use real providers.

A production-grade B2B waterfall enrichment engine designed for GTM systems engineering, API orchestration, multi-tier caching, email verification, cost optimization, and observability.

Built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **Supabase / PostgreSQL**, **Trigger.dev**, and **Vitest**.

---

## Table of Contents
1. [Overview & Core Value](#what-the-project-does)
2. [Why Waterfall Enrichment Exists](#why-waterfall-enrichment-exists)
3. [Architecture Overview](#architecture-overview)
4. [Database Schema](#database-schema)
5. [Local Setup & Quickstart](#local-setup--quickstart)
6. [Environment Variables](#environment-variables)
7. [Running the Demo & Batch Pipeline](#running-the-demo--batch-pipeline)
8. [Running Tests](#running-tests)
9. [Adding a New Enrichment Provider](#adding-a-new-enrichment-provider)
10. [Adding a New Verification Provider](#adding-a-new-verification-provider)
11. [Trade-offs & Engineering Decisions](#trade-offs--engineering-decisions)
12. [Future Improvements](#future-improvements)

---

## What the Project Does

The **Waterfall Enrichment Engine** takes raw B2B contact and company records, detects missing fields, inspects cached attributes with TTL expiration, executes cascade queries across multiple enrichment providers based on configurable field-level policies, merges discovered data deterministically, verifies email deliverability, and records full audit telemetry and vendor costs.

### Key Capabilities:
- **Field-Level Waterfall**: Cascades only missing fields. If Provider A finds `email` and `title`, Provider B is only queried for remaining missing fields (e.g. `phone`). Never discards partial results.
- **Early Termination**: Stops issuing API requests the moment all required target fields are satisfied, eliminating unnecessary vendor spend.
- **Multi-Tier Caching & Provenance**: Checks existing non-expired contact attributes before issuing API requests. Stamps every field with its source, confidence score, verification status, and timestamp.
- **Email Deliverability Verification**: Automatically verifies discovered emails (`deliverable`, `risky`, `undeliverable`, `unknown`).
- **Cost Guardrails**: Enforces `max_cost_per_contact` and `max_run_budget` ceilings to prevent runaway vendor fees.
- **Dual-Mode Data Layer**: Supports production PostgreSQL via Supabase migrations while running 100% locally out-of-the-box in `DEMO_MODE=true` with an in-memory repository.
- **Observability & Analytics**: Tracks provider SLA, average latency, request volume, error rates, and costs avoided.

---

## Why Waterfall Enrichment Exists

No single B2B data vendor has complete coverage:
- **Provider A (e.g. Apollo)** may excel at email addresses and company domains for SMBs ($0.01–$0.03).
- **Provider B (e.g. LeadMagic / Firmographic)** excels at direct dials and verified phone numbers ($0.02–$0.03).
- **Provider C (e.g. Prospeo / Executive)** has superior coverage for enterprise executive LinkedIn profiles ($0.04+).

If a company queries every vendor monolithically, cost multiplies 3x–5x and duplicate/conflicting data is overwritten haphazardly. The Waterfall Enrichment Engine solves this by cascading providers in order of cost and specialty, stopping as soon as requirements are fulfilled.

---

## Architecture Overview

```mermaid
flowchart TD
    A[Raw Prospect Record] --> B[Zod Validation & Normalization]
    B --> C{Cache Lookup in DB}
    C -->|All Fields Active| D[Return Cached Record - $0.00 Cost]
    C -->|Missing / Expired Fields| E[Evaluate Waterfall Policy for Missing Fields]
    E --> F{Budget Cap Check}
    F -->|Budget Exceeded| G[Halt Cascade - Return Partial]
    F -->|Budget OK| H[Execute Candidate Provider for Missing Fields]
    H --> I[Log Request Latency & Cost Telemetry]
    I --> J[Deterministic Field Merge: Verified > Conf > Fresh]
    J --> K{All Required Fields Satisfied?}
    K -->|No| L{More Providers in Policy?}
    L -->|Yes| M[Query Next Provider for Remaining Fields]
    M --> H
    L -->|No| N[Proceed to Verification]
    K -->|Yes| N[Early Stop Triggered]
    N --> O[Email Deliverability Verification]
    O --> P[Store Contact & Flexible Attributes with Provenance]
```

Detailed design documents:
- [docs/architecture.md](docs/architecture.md): Deep-dive system design and data flow.
- [docs/provider-system.md](docs/provider-system.md): Provider interface and adapter guide.
- [docs/caching.md](docs/caching.md): Cache TTL and cost avoidance mechanics.
- [docs/cost-optimization.md](docs/cost-optimization.md): Cost tracking and budget cap enforcement.
- [docs/reliability.md](docs/reliability.md): Error taxonomy, retries, and backoff.

---

## Database Schema

Migrations located in `supabase/migrations/0001_init.sql`:

1. **`companies`**: Firmographic account entities (`domain`, `name`, `industry`, `employee_count`, `linkedin_url`).
2. **`contacts`**: Master contact profile (`first_name`, `last_name`, `company`, `company_domain`, `email`, `phone`, `title`, `linkedin_url`).
3. **`contact_attributes`**: Flexible lineage table tracking every attribute discovered (`field`, `value`, `source`, `confidence`, `verified`, `expires_at`).
4. **`waterfall_policies`**: Configurable routing rules mapping fields to priority provider arrays.
5. **`enrichment_runs`**: High-level execution records (`total_contacts`, `cache_hits`, `total_cost`, `cost_avoided`, `status`).
6. **`enrichment_run_items`**: Contact-level run status and audit tracking.
7. **`provider_requests`**: Comprehensive observability log recording every vendor API call (`provider`, `operation`, `status`, `cost`, `latency_ms`).
8. **`verification_results`**: Email deliverability validation records.

---

## Local Setup & Quickstart

### Prerequisites
- Node.js 18+ (tested on Node v24)
- npm 10+

### Installation
```bash
# Clone the repository
git clone https://github.com/your-username/waterfall-enrichment-engine.git
cd waterfall-enrichment-engine

# Install dependencies
npm install

# Seed sample contacts and pre-cached attributes
npm run seed

# Run the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

```env
# Set to true to run locally with zero external API keys or DB setup
DEMO_MODE=true

# Optional: Supabase configuration (for cloud persistence)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Optional: Trigger.dev background worker
TRIGGER_SECRET_KEY=
TRIGGER_PROJECT_ID=

# Optional: Real Provider API Keys
APOLLO_API_KEY=
LEADMAGIC_API_KEY=
PROSPEO_API_KEY=
```

---

## Running the Demo & Batch Pipeline

### 1. Interactive Web Dashboard
Run `npm run dev` and navigate to:
- **`/dashboard`**: Real-time KPI cards, provider telemetry, latency comparison, and recent runs.
- **`/import`**: Upload a custom CSV or click **"Load 100 Fictional Contacts Seed"** to map columns, configure target fields, set budget limits, and execute batch enrichment.
- **`/runs/[id]`**: Inspect run items, progress, cache hits, and contact breakdowns.
- **`/contacts/[id]`**: Inspect field provenance (confidence bars, verification chips, expiration TTL, and provider call timelines).
- **`/policies`**: View routing graphs and test contacts in the **Interactive Sandbox Simulator**.

### 2. Terminal Pipeline Runner
Execute an on-demand batch of 50 contacts directly from the CLI:
```bash
npm run pipeline
```

---

## Running Tests

The test suite contains **13 distinct test suites** covering all aspects of the engine:

```bash
npm run test
```

Test coverage:
1. `tests/01_provider_abstraction.test.ts`: Normalized `EnrichmentResult` output and field support.
2. `tests/02_waterfall_ordering.test.ts`: Strict priority execution based on policy.
3. `tests/03_field_level_waterfall.test.ts`: Early termination when all required fields are satisfied.
4. `tests/04_partial_provider_results.test.ts`: Partial result retention and remaining-fields-only querying.
5. `tests/05_field_merging.test.ts`: Deterministic merge rules (verified > unverified, confidence, timestamp).
6. `tests/06_cache_hit.test.ts`: Zero-call resolution and avoided cost calculation.
7. `tests/07_cache_expiration.test.ts`: TTL expiry handling and stale data refresh.
8. `tests/08_verification.test.ts`: Email deliverability categorization (`deliverable`, `risky`, `undeliverable`).
9. `tests/09_retry_behavior.test.ts`: Transient error recovery vs non-transient auth error circuit breaking.
10. `tests/10_rate_limits.test.ts`: Exponential backoff on HTTP 429 rate limits.
11. `tests/11_cost_limits.test.ts`: `max_cost_per_contact` and `max_run_budget` enforcement.
12. `tests/12_malformed_input.test.ts`: Graceful handling of empty or corrupted CSV rows.
13. `tests/13_batch_processing.test.ts`: Multi-contact concurrency batching and run rollups.

---

## Adding a New Enrichment Provider

1. Create an adapter class inheriting from `BaseEnrichmentProvider`:
```typescript
// lib/providers/my-vendor.ts
import { BaseEnrichmentProvider } from "./base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "../types";

export class MyVendorProvider extends BaseEnrichmentProvider {
  readonly id = "my_vendor";
  readonly name = "My Vendor";
  readonly supportedFields: EnrichmentField[] = ["email", "phone"];
  readonly costPerCall = 0.02;

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();
    // Call vendor API ...
    return this.createResult("success", [{ field: "email", value: "lead@acme.com", confidence: 0.95 }], this.costPerCall, Date.now() - start);
  }
}
```

2. Register the provider in `lib/providers/registry.ts`:
```typescript
this.register(new MyVendorProvider());
```

---

## Adding a New Verification Provider

1. Implement the `VerificationProvider` interface:
```typescript
export interface VerificationProvider {
  readonly id: string;
  readonly name: string;
  verify(query: VerificationQuery): Promise<EmailVerificationResponse>;
}
```

2. Instantiate and pass to `WaterfallEngine`:
```typescript
const engine = new WaterfallEngine(repository, providerRegistry, myCustomVerifier);
```

---

## Trade-offs & Engineering Decisions

1. **Dual-Mode Repository Pattern vs Pure Remote DB**:
   - *Decision*: Implemented an in-memory repository matching the Supabase interface when `DEMO_MODE=true`.
   - *Rationale*: Allows anyone to clone and run the project locally or in a video demonstration without setting up a remote Supabase project, while shipping production-ready PostgreSQL migrations.
2. **Synchronous Batch Slicing vs Pure Queue Worker**:
   - *Decision*: Implemented both Trigger.dev cloud tasks and a local concurrency batch runner.
   - *Rationale*: Trigger.dev provides robust cloud job queues for large enterprise CSVs, while the local runner enables instant feedback during development and automated tests.
3. **Field-Level Granularity vs Provider-Level Batching**:
   - *Decision*: Orchestrated waterfall at the field level per contact.
   - *Rationale*: Maximizes cost savings and prevents redundant vendor queries at the cost of slightly more complex state management.

---

## Future Improvements
- **Live CRM Sync**: Webhook synchronization to push newly enriched contacts directly into Salesforce or HubSpot.
- **Domain Catch-All Verifier**: Integration with SMTP MX-record handshakes for custom email verification.
- **Provider Accuracy Scoring**: Automated feedback loops updating provider confidence scores dynamically based on bounce rates.

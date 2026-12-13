# Architecture & System Design

The **Waterfall Enrichment Engine** is an enterprise-grade GTM engineering platform engineered to maximize data discovery rates for B2B contacts while minimizing API costs through field-level routing, multi-tier caching, provenance tracking, and real-time budget guardrails.

---

## 1. High-Level System Architecture

```mermaid
flowchart TD
    subgraph Ingestion["Ingestion Layer"]
        A[CSV Upload / Webhook API] --> B[Zod Validation & Normalization]
    end

    subgraph CacheLayer["Multi-Tier Cache & Provenance Engine"]
        B --> C{Cache Lookup in DB}
        C -->|All Fields Active & Valid| D[Assemble Contact - $0 Cost]
        C -->|Missing / Expired Fields| E[Identify Missing Target Fields]
    end

    subgraph BudgetGuardrails["Cost & Budget Engine"]
        E --> F{Budget Check}
        F -->|Max Cost / Contact Exceeded| G[Halt Enrichment - Return Partial]
        F -->|Max Run Budget Exceeded| H[Pause Batch Processing]
        F -->|Budget OK| I[Query Active Waterfall Policy]
    end

    subgraph WaterfallOrchestration["Field-Level Waterfall Orchestration"]
        I --> J[Select Provider for Field 1]
        J --> K[Execute Provider with Retry & Circuit Breaker]
        K --> L[Log Provider Request Telemetry]
        L --> M[Deterministic Field Merger]
        M --> N{Remaining Fields Missing?}
        N -->|Yes| O[Query Next Provider in Policy]
        O --> K
        N -->|No| P[Early Termination - Stop Waterfall]
    end

    subgraph VerificationLayer["Verification Tier"]
        P --> Q{Email Discovered / Updated?}
        Q -->|Yes| R[Email Verification Provider]
        Q -->|No| S[Skip Verification]
        R --> T[Store Deliverability & Confidence]
    end

    subgraph Persistence["Storage & Observability"]
        T --> U[contacts & contact_attributes]
        S --> U
        U --> V[Trigger.dev Event / Dashboard Telemetry]
    end
```

---

## 2. Core Architectural Pillars

### 2.1 Field-Level Cascade Routing
Traditional data pipelines treat enrichment as a single vendor call. If an initial vendor lacks a phone number, naive workflows either re-query a full record from another vendor (incurring double costs) or abandon the missing field. 

The **Waterfall Enrichment Engine** decomposes enrichment requests into individual fields (`email`, `phone`, `title`, `linkedin_url`, `company_domain`). Each field is mapped to an ordered priority list of providers. As soon as a field is resolved with acceptable confidence, subsequent providers for that field are omitted. When all target fields are fulfilled, the entire cascade terminates early.

### 2.2 Provenance-Preserving Contact Model
Enriched data is normalized into two complementary structures:
1. `contacts`: Master flat record containing current high-confidence field values for immediate downstream consumption by CRM/ESP systems.
2. `contact_attributes`: Flexible, multi-attribute lineage table tracking every historical and active discovery. Every attribute retains:
   - `source`: Vendor identifier (e.g. `mock_a`, `mock_b`, `apollo`).
   - `confidence`: Normalized float between `0.00` and `1.00`.
   - `verified`: Boolean deliverability confirmation.
   - `expires_at`: TTL timestamp enabling automated staleness detection.

### 2.3 Deterministic Merge Strategy
The engine enforces deterministic arbitration rules when resolving conflicting field values across providers:
1. **Verification Priority**: A verified attribute cannot be overwritten by an unverified attribute, regardless of provider claimed confidence.
2. **Confidence Arbitration**: If verification states match, higher confidence wins.
3. **Temporal Freshness**: If confidence scores match within 0.001 tolerance, the newer attribute wins.

### 2.4 Reliability Engineering & Error Taxonomy
Every provider call is executed inside `ReliabilityManager.executeWithRetry`:
- `NO_DATA`: Non-transient; logged as zero fields found; waterfall advances to next vendor.
- `RATE_LIMITED` (429): Transient; retried with exponential backoff and jitter.
- `TIMEOUT`: Transient; retried up to configured retry limit.
- `PROVIDER_ERROR` (500): Transient; retried according to policy.
- `AUTH_ERROR` (401/403): Non-transient; immediately halts retries for that provider to prevent burning request limits.
- `INVALID_INPUT`: Fails fast without issuing external API queries.

---

## 3. Dual-Mode Storage Architecture
To satisfy portfolio demonstration needs without requiring paid cloud infrastructure:
- **Production Mode**: Connects to Supabase / PostgreSQL using `@supabase/supabase-js` with Row-Level Security, foreign key constraints, and relational indexes.
- **Local Demo Mode (`DEMO_MODE=true`)**: Transparently activates an in-memory repository implementing `IEnrichmentRepository`. The system runs out of the box with zero external configuration or database spinning.

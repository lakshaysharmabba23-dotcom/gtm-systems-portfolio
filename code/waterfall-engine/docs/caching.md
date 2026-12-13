# Intelligent Caching & Provenance Engine

Caching is the primary cost-saving mechanism in high-volume GTM data pipelines. The Waterfall Enrichment Engine implements field-level cache inspection before issuing external vendor requests.

---

## 1. Cache Inspection Lifecycle

```mermaid
sequenceDiagram
    participant Engine as Waterfall Engine
    participant Repo as DB / Cache Store
    participant Vendor as External Provider

    Engine->>Repo: getCachedAttributes(contactId, requestedFields, now)
    Repo-->>Engine: Return non-expired attributes [email, title]
    Note over Engine: Missing fields: [phone, linkedin_url]
    Note over Engine: Cost avoided: 2 * $0.015 = $0.03
    Engine->>Vendor: Query Provider B for [phone, linkedin_url] ONLY
    Vendor-->>Engine: Returns phone
    Engine->>Repo: Save phone attribute with TTL (60 days)
```

---

## 2. Cache Expiry (TTL) Strategy

Cached attributes support field-specific TTL expirations stored in `expires_at`:
- **Job Title & Company**: 90 Days (prospect roles shift every 12–18 months on average).
- **Direct Phone**: 60 Days.
- **Email Address**: 30 Days (deliverability states decay due to inbox deactivation).

Expired attributes are filtered out by `getCachedAttributes(contactId, fields, asOfDate)`. When an attribute is expired:
1. It is treated as missing.
2. The waterfall queries active providers for fresh data.
3. Upon retrieval, the updated value is merged and given a new expiration window.

---

## 3. Cost Avoidance Calculation

Every cache hit saves API calls and budget. The engine tracks:
- `cache_hits`: Number of contacts whose required fields were partially or fully satisfied by cache.
- `api_calls_avoided`: Total count of vendor invocations that did not execute due to cache hits.
- `cost_avoided`: Dollar savings computed based on avoided vendor fee baseline ($0.015/field avg).

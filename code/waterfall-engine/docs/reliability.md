# Reliability Engineering & Observability

Reliability in data enrichment requires graceful degradation: one broken provider or malformed input must never crash a batch of 10,000 records.

---

## 1. Error Taxonomy & Handling Matrix

| Error Code | Classification | Action | Retry Policy |
| :--- | :--- | :--- | :--- |
| `NO_DATA` | Expected Absence | Log event, advance cascade to next vendor in policy | No retry |
| `RATE_LIMITED` (429) | Transient Resource Limit | Log warning, execute exponential backoff | Retried 2x (factor: 2) |
| `TIMEOUT` | Transient Network Delay | Log warning, abort socket, retry | Retried 2x (initial: 50ms) |
| `PROVIDER_ERROR` (500) | Remote System Failure | Log error, execute fallback provider | Retried 1x |
| `AUTH_ERROR` (401/403) | Configuration Failure | Log critical alarm, skip provider for run | Zero retries (circuit break) |
| `INVALID_INPUT` | Malformed Schema | Flag record invalid, preserve batch continuity | Zero retries |

---

## 2. Provider Request Audit Telemetry

Every external invocation is recorded to `provider_requests`:
- `provider`: Vendor identifier (`mock_a`, `apollo`, etc.).
- `operation`: Exact function executed (`enrich_email_title`).
- `contact_id`: Foreign key reference to target lead.
- `fields_requested`: Array of fields requested.
- `fields_returned`: Array of fields successfully extracted.
- `status`: Outcome code.
- `cost`: Dollar cost charged for the call.
- `latency_ms`: Round-trip execution latency in milliseconds.
- `error_code`: Machine-readable error identifier if failed.

This telemetry powers the real-time analytics table on the `/dashboard` UI, providing vendor SLA and accuracy comparisons.

# Cost Optimization & Budget Guardrails

Enterprise GTM enrichment pipelines easily run into runaway costs when processing tens of thousands of records across multiple vendors. The engine implements comprehensive cost control mechanisms.

---

## 1. Cost Hierarchy & Pricing Model

Each provider adapter exposes an explicit `costPerCall`:
- `MockProviderA` (`mock_a`): **$0.01**
- `MockProviderB` (`mock_b`): **$0.02**
- `MockProviderC` (`mock_c`): **$0.04**
- `ApolloProvider` (`apollo`): **$0.03**
- `LeadMagicProvider` (`leadmagic`): **$0.025**
- `ProspeoProvider` (`prospeo`): **$0.02**

---

## 2. Field-Level Waterfall Cost Savings

### Example Comparison on 10,000 Contacts:
1. **Monolithic Provider Approach**:
   - Every contact calls Provider A ($0.01), Provider B ($0.02), and Provider C ($0.04).
   - Cost: 10,000 * ($0.01 + $0.02 + $0.04) = **$700.00**.
2. **Waterfall Enrichment Engine Approach**:
   - Provider A satisfies 70% of emails and titles.
   - Provider B is only called for remaining contacts needing phones (30% * 10,000 = 3,000 contacts).
   - Provider C is only called for remaining contacts needing executive LinkedIn URLs (10% * 10,000 = 1,000 contacts).
   - Plus 20% cache hit rate from previous campaigns.
   - Cost: (8,000 * $0.01) + (2,400 * $0.02) + (800 * $0.04) = $80 + $48 + $32 = **$160.00**.
   - **Net Savings: $540.00 (77% cost reduction)**.

---

## 3. Hard Budget Ceilings

### `max_cost_per_contact`
- Guardrail protecting against over-spending on elusive individual leads.
- Before calling the next provider in the policy cascade, the engine evaluates:
  `if (accumulatedCost + nextProvider.costPerCall > maxCostPerContact) break;`
- Contact is flagged as `budget_exceeded` and partial results are preserved.

### `max_run_budget`
- Atomic budget cap across the entire batch run.
- When total batch spend reaches `max_run_budget`, remaining queue items are aborted safely without corrupting completed records.

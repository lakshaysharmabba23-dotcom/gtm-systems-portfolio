# Scoring

Source of truth: [`lib/scoring/engine.ts`](../lib/scoring/engine.ts). No AI is involved anywhere
in this file — every point is traceable to a rule here, never a model's opinion. See
[architecture.md](architecture.md#why-ai-is-isolated-from-qualification) for why that separation
matters.

## The seven factors

Each factor produces a 0-100 raw score, then contributes
`(raw_score / 100) * icp.weights[factor]` points toward `total_score`. The default weights (set
in `icp_configs` and editable on `/icp`) sum to 100, so `total_score` lands on a 0-100 scale.

| Factor | What it measures | Unknown-data handling |
|---|---|---|
| `industry` | Company industry in `target_industries`; explicit `excluded_industries` score 0 | partial credit (40) |
| `employee` | `employee_count` within `[min_employees, max_employees]`, linear falloff outside it | partial credit (50) |
| `geography` | Country/region in `target_geographies` | partial credit (50) |
| `funding` | `total_funding_usd` at/above `min_funding_usd`, linear ratio below it | partial credit (40) |
| `technology` | Fraction of `required_technologies` the company uses | — (no partial-credit case; 0 techs known scores via the same fraction, i.e. 0) |
| `signal_strength` | The strongest signal type for the company (table below), plus a bonus when different kinds converge | 0 if no signals |
| `signal_recency` | Age of the most recent signal: ≤7d → 100, ≤30d → 70, ≤90d → 40, older → 15 | 0 if no signals |

A missing/unconfigured ICP constraint (e.g. no `min_funding_usd` set) always scores 100 for that
factor — an unset constraint means "don't filter on this," not "penalize everything."

## Signal strength table

```
funding             90
hiring              70
expansion           65
leadership_change   60
tech_adoption       55
product_launch       50
news_mention         30
other                20
```

When a company has multiple signals, `signal_strength` starts from the *strongest* one, not an
average — one funding announcement is a stronger buying signal than five news mentions.

**Convergence bonus.** Different kinds of signal landing close together are a pattern, not a
coincidence: funding, plus hiring, plus a changed pricing page describes a company building a
sales motion. Each additional *distinct* kind of signal in the last 45 days adds 10 points of
strength, capped at +20 (and the factor itself caps at 100). News mentions and `other` don't count
as independent evidence, and five signals of the same kind add nothing. The bonus is spelled out in
the factor's explanation on the account page, so it is never a hidden adjustment.

## Output shape

```ts
{
  fit_score,      // sum of industry + employee + geography + funding + technology points
  intent_score,   // signal_strength points alone
  recency_score,  // signal_recency points alone
  total_score,    // fit_score + intent_score + recency_score (always reconciles exactly)
  qualified,      // total_score >= icp.qualification_threshold
  reasons: [{ factor, points, max_points, explanation }, ...]  // one per factor, always
}
```

Every `reasons[]` entry carries a human-readable `explanation` string — this is what renders in
the Score Breakdown table on `/accounts/[id]`, so "why did this account get an 82" is always
answerable without reading code.

## Changing weights

Weights live in `icp_configs.weights` (jsonb) and are edited on `/icp`. They don't have to sum to
exactly 100 — if they don't, `total_score` simply won't be on a clean 0-100 scale, which is why
the ICP page shows a reminder. `qualification_threshold` is compared against whatever scale your
weights produce.

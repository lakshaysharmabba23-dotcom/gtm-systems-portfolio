# Buying Signal Engine

*Finding companies | Status: Built and tested, not deployed*

Watches public sources for signs a company may be ready to buy, such as funding, hiring and launches, then scores each one and explains why now.

**What goes in:** Public news, job boards, filings, launch sites, and a list of companies to watch.
**What comes out:** A ranked list of qualified companies, each with a score, the evidence behind it, and a one-line why-now.
**Built with:** Next.js 15, TypeScript, Tailwind, Supabase, Trigger.dev v4, Vitest. Optional Apollo for company data. Optional AI through free OpenRouter models.

## Numbers (counted from the files)
- **11** public signal sources
- **128** test cases, counted in the test files
- **9** database tables

## How it works
1. **Collect.** 11 sources feed in: funding news, SEC Form D filings, Product Hunt, Hacker News, job boards, Reddit and more. One failing source never blocks the others.
2. **Normalize and merge.** Signals about the same company are matched and de-duplicated into one company record.
3. **Enrich.** Company details are filled in, cache first, so the same company is never paid for twice.
4. **Score.** A fixed set of rules scores each company against your ideal customer. No AI is involved in the score.
5. **Explain.** Only for qualified companies, an AI writes a short why-now. It may use only the evidence on file.
6. **Watch.** It keeps re-checking known companies for new web addresses, new code repositories and changed pricing or careers pages.

## Where it helps if you sell to new startups
Fit: **Yes**. This is the one that finds startups. It looks for funding, filings and launches, which is how you spot companies that just raised or are about to launch. Funding news, SEC Form D filings, Product Hunt launches and hiring signals all point at newly funded or pre-launch companies.

## What is not done
- The scheduled job is proven to run, but the README says it was left un-deployed on purpose. A first full live scan is still to be run.
- Without a paid data provider, company size and industry are unknown, so the default score ranks on signal strength and recency only.
- SEC Form D filings are noisy: most filers are investment vehicles, not startups.
- A G2 bad-review signal was considered and not built, because reviews do not reliably say which company wrote them.

## Code
[Public repository](https://github.com/lakshaysharmabba23-dotcom/linkedin-content-intelligence-agent-PUBLIC-RELEASE-/tree/main/code/signal-engine)

Open the interactive page: `systems/signal-engine.html`

# Waterfall Enrichment Engine

*Contact enrichment | Status: Built with sample providers*

Fills in missing contact details by asking data providers cheapest-first, stops as soon as it has what it needs, checks the email, and keeps spend under a cap.

**What goes in:** Contact or company records with gaps.
**What comes out:** Completed records where every field shows its source, confidence and check status, plus a cost log.
**Built with:** Next.js 15, TypeScript, Tailwind, Supabase (PostgreSQL), Trigger.dev, Zod, Vitest.

## Numbers (counted from the files)
- **21** test cases, counted in the test files
- **8** database tables
- **14** test files

## How it works
1. **Clean the input.** Records are validated and normalized.
2. **Check the cache.** Fields already known and still fresh are reused at no cost.
3. **Ask only for what is missing.** Providers run cheapest-first. A provider is asked only for fields still missing.
4. **Stop early.** The moment every required field is found, no more requests are made.
5. **Respect the cap.** A per-contact and per-run spending limit halts the cascade. Partial results are kept, never thrown away.
6. **Verify and record.** Emails are checked as deliverable, risky, undeliverable or unknown. Every field stores where it came from.

## Where it helps if you sell to new startups
Fit: **Partly**. After you find a funded startup, this finds the founder's contact details without paying for every vendor on every record. It enriches companies you already know about. It does not discover them.

## What is not done
- It runs on sample providers in demo mode. Real provider adapters exist, but none is connected to a paid account yet.
- A guessed contact detail is marked low-confidence and is never shown as verified. This fix is on a newer branch that is not merged into main yet.
- Not deployed.

## Code
[Public repository](https://github.com/lakshaysharmabba23-dotcom/linkedin-content-intelligence-agent-PUBLIC-RELEASE-/tree/main/code/waterfall-engine)

Open the interactive page: `systems/waterfall-engine.html`

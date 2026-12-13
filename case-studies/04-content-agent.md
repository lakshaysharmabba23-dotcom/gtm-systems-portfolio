# LinkedIn Content Agent

*Content | Status: Working*

Researches a topic, writes a LinkedIn post in plain words, fact-checks it, and waits for a person to approve it.

**What goes in:** A topic, an audience and a goal.
**What comes out:** A draft post with its sources, a list of named checks, and a record of what was approved.
**Built with:** Next.js, TypeScript, Supabase, Trigger.dev, Zod, Vitest, Vercel, GitHub Actions. AI models on Modal and NVIDIA, swappable.

## Numbers (counted from the files)
- **96** automated tests, all passing
- **8** starter writing patterns
- **11** database tables

## How it works
1. **Learns what works.** Example posts are turned into reusable patterns: openings, structures, endings.
2. **Researches the topic.** Searches the web and the last 30 days of Hacker News, and keeps the real source links.
3. **Writes in plain words.** Follows simple writing rules and a saved voice profile. No source tags leak into the post.
4. **Checks the draft.** Flags copied text, cliches, and any number that is not in the research.
5. **A person decides.** You edit, approve or reject. Nothing posts by itself.
6. **Learns from results.** You type in how each post did. After 3 posts per pattern, it picks patterns by what worked.

## Where it helps if you sell to new startups
Fit: **Partly**. Indirect. It helps a newly funded startup publish credible founder content while the team is small. It does not find companies. It helps a company you already found look credible online.

## What is not done
- The demo runs on sample data. There are no real posting results recorded yet, so I make no claims about reach.
- Finding patterns in new posts is still done by hand.
- Built and used by one person so far.

## Code
[Public repository](https://github.com/lakshaysharmabba23-dotcom/linkedin-content-intelligence-agent-PUBLIC-RELEASE-/tree/main/code/content-agent)

Open the interactive page: `systems/content-agent.html`

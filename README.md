# GTM Systems Portfolio

One place that lays out every GTM system I have built: what each one does, real numbers from the files, honest status, and a demo you can use right in the browser.

**Start at `index.html`** (or the live site once hosted). Open a system to see how it works and try it.

| # | System | What it does | Status |
|---|---|---|---|
| 01 | Buying Signal Engine | Finding companies | Built and tested, not deployed |
| 02 | Waterfall Enrichment Engine | Contact enrichment | Built with sample providers |
| 03 | Outbound Campaign Factory | Outbound writing | Working, sample data public |
| 04 | LinkedIn Content Agent | Content | Working |

## Not on this site, on purpose
The Vyain website and the 8 GTM workflows plan are not shown. They are a brand site and a plan, not built systems.

## Look and motion
An editorial design of its own: warm paper, large serif type (Instrument Serif), mono labels, hairline rules and one blue. Motion: page curtain between pages, masked headline reveals, a signal line in the hero, a work index that previews each system on hover, scroll-driven marquee, count-up figures and smooth scrolling (Lenis and GSAP, both bundled in `assets/vendor/`). Reduced-motion settings switch the motion off.

## What the demos are
Each system page has a demo that runs in your browser with no server and no keys:
- **Fact checker** (Content Agent): the real number-check and copied-text rules.
- **Scoring** (Signal Engine): the real deterministic scoring, on six fictional companies.
- **Waterfall** (Enrichment Engine): the real rules (ask only for what is missing, cheapest first, stop early, respect the cap) on fictional contacts and providers.
- **Campaign anatomy** (Campaign Factory): the 8 files made per company and the contact-list clean-up, on fictional data.

All sample data is fictional and labelled as such. Nothing here is a fake result: numbers on each page were counted from the files (tests, tables, campaigns, sources).

## Why the other repositories are not copied in
All four systems have a public repository with fictional sample data only. Keys and my real contact lists are not in any public repo.

## Folder map
```
index.html              the overview
systems/*.html          one page per system, with its demo
case-studies/*.md       the same content as plain text, readable on GitHub
assets/                 styles, fonts, images, demo scripts
build.py                generates the pages from one data file
docs/PLAN.md            how this portfolio is planned and what is next
docs/REPO-NAMES.md      clearer names for the source repositories
```

## Edit it
All text lives in `build.py` (the `SYSTEMS` list). Change the text, then run:
```bash
python3 build.py
```
No packages needed. To preview locally: `python3 -m http.server 8000` and open http://localhost:8000.

## Host it free (GitHub Pages)
1. Repo **Settings**, then **Pages**.
2. Source: **Deploy from a branch**, branch **main**, folder **/ (root)**, then Save.
3. After about a minute the site is at `https://<your-username>.github.io/<repo-name>/`.

## Add a new system
Add one block to `SYSTEMS` in `build.py` (copy an existing one), run `python3 build.py`, commit. If it has a demo, add a small script in `assets/demos/` and register it in `build.py`.

## How this repository is organised
One public repository holds everything that is safe to show.

- The portfolio site is at the top level (`index.html`, `systems/`, `assets/`, `case-studies/`).
- The code of each system is in `code/`: `content-agent`, `signal-engine`, `waterfall-engine`, `campaign-factory`.
- These are public editions. They use sample data and placeholders only. My working copies, with real keys and real contact lists, are in private repositories.

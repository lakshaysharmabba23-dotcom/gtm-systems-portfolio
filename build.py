#!/usr/bin/env python3
"""Generates the portfolio: index.html, systems/*.html and case-studies/*.md.
Edit the SYSTEMS data below, then run:  python3 build.py
Add --artifact for one self-contained build (CSS and scripts inlined) in dist-artifact/.
"""
import html, os, re, sys, json

ROOT = os.path.dirname(os.path.abspath(__file__))
ARTIFACT = "--artifact" in sys.argv
OUT = os.path.join(ROOT, "dist-artifact") if ARTIFACT else ROOT
GFONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Instrument+Sans:wght@400..700&family=DM+Mono:wght@400;500&display=swap">'
NAME = "Lakshay Sharma"
SITE = "Lakshay GTM Portfolio"
GITHUB = "https://github.com/lakshaysharmabba23-dotcom"
LINKEDIN = "https://www.linkedin.com/in/lakshay--sharma/"
MONO = GITHUB + "/linkedin-content-intelligence-agent-PUBLIC-RELEASE-/tree/main/code/"
PUBLIC_REPO = MONO + "content-agent"
PRIVATE = "Private repository."

STATUS = {"ok": "st ok", "warn": "st warn", "plan": "st"}

SYSTEMS = [
 dict(
  slug="content-agent", num="01", name="LinkedIn Content Agent", wf="Content",
  status=("Working", "ok"),
  tagline="Researches a topic, writes a LinkedIn post in plain words, fact-checks it, and waits for a person to approve it.",
  inp="A topic, an audience and a goal.",
  out="A draft post with its sources, a list of named checks, and a record of what was approved.",
  tools="Next.js, TypeScript, Supabase, Trigger.dev, Zod, Vitest, Vercel, GitHub Actions. AI models on Modal and NVIDIA, swappable.",
  nums=[("96", "automated tests, all passing"), ("8", "starter writing patterns"), ("11", "database tables")],
  steps=[
   ("Learns what works", "Example posts are turned into reusable patterns: openings, structures, endings."),
   ("Researches the topic", "Searches the web and the last 30 days of Hacker News, and keeps the real source links."),
   ("Writes in plain words", "Follows simple writing rules and a saved voice profile. No source tags leak into the post."),
   ("Checks the draft", "Flags copied text, cliches, and any number that is not in the research."),
   ("A person decides", "You edit, approve or reject. Nothing posts by itself."),
   ("Learns from results", "You type in how each post did. After 3 posts per pattern, it picks patterns by what worked."),
  ],
  helps="Indirect. It helps a newly funded startup publish credible founder content while the team is small.",
  fit=("Partly", "It does not find companies. It helps a company you already found look credible online."),
  notes=[
   "The demo runs on sample data. There are no real posting results recorded yet, so I make no claims about reach.",
   "Finding patterns in new posts is still done by hand.",
   "Built and used by one person so far.",
  ],
  code=("Public repository", PUBLIC_REPO),
  demo=("Try the fact checker", "This is the same rule the real critic uses. Edit the draft and watch which numbers are backed by the sources. The invented 47% gets flagged.", "factcheck"),
 ),
 dict(
  slug="signal-engine", num="02", name="Buying Signal Engine", wf="Finding companies",
  status=("Built and tested, not deployed", "warn"),
  tagline="Watches public sources for signs a company may be ready to buy, such as funding, hiring and launches, then scores each one and explains why now.",
  inp="Public news, job boards, filings, launch sites, and a list of companies to watch.",
  out="A ranked list of qualified companies, each with a score, the evidence behind it, and a one-line why-now.",
  tools="Next.js 15, TypeScript, Tailwind, Supabase, Trigger.dev v4, Vitest. Optional Apollo for company data. Optional AI through free OpenRouter models.",
  nums=[("11", "public signal sources"), ("128", "test cases, counted in the test files"), ("9", "database tables")],
  steps=[
   ("Collect", "11 sources feed in: funding news, SEC Form D filings, Product Hunt, Hacker News, job boards, Reddit and more. One failing source never blocks the others."),
   ("Normalize and merge", "Signals about the same company are matched and de-duplicated into one company record."),
   ("Enrich", "Company details are filled in, cache first, so the same company is never paid for twice."),
   ("Score", "A fixed set of rules scores each company against your ideal customer. No AI is involved in the score."),
   ("Explain", "Only for qualified companies, an AI writes a short why-now. It may use only the evidence on file."),
   ("Watch", "It keeps re-checking known companies for new web addresses, new code repositories and changed pricing or careers pages."),
  ],
  helps="This is the one that finds startups. It looks for funding, filings and launches, which is how you spot companies that just raised or are about to launch.",
  fit=("Yes", "Funding news, SEC Form D filings, Product Hunt launches and hiring signals all point at newly funded or pre-launch companies."),
  notes=[
   "The scheduled job is proven to run, but the README says it was left un-deployed on purpose. A first full live scan is still to be run.",
   "Without a paid data provider, company size and industry are unknown, so the default score ranks on signal strength and recency only.",
   "SEC Form D filings are noisy: most filers are investment vehicles, not startups.",
   "A G2 bad-review signal was considered and not built, because reviews do not reliably say which company wrote them.",
  ],
  code=("Public repository", MONO + "signal-engine"),
  demo=("Try the scoring", "These six companies are fictional. The scoring rules are the real ones, ported to run in your browser. Move the sliders and see who qualifies, and why.", "scoring"),
 ),
 dict(
  slug="waterfall-engine", num="03", name="Waterfall Enrichment Engine", wf="Contact enrichment",
  status=("Built with sample providers", "warn"),
  tagline="Fills in missing contact details by asking data providers cheapest-first, stops as soon as it has what it needs, checks the email, and keeps spend under a cap.",
  inp="Contact or company records with gaps.",
  out="Completed records where every field shows its source, confidence and check status, plus a cost log.",
  tools="Next.js 15, TypeScript, Tailwind, Supabase (PostgreSQL), Trigger.dev, Zod, Vitest.",
  nums=[("21", "test cases, counted in the test files"), ("8", "database tables"), ("14", "test files")],
  steps=[
   ("Clean the input", "Records are validated and normalized."),
   ("Check the cache", "Fields already known and still fresh are reused at no cost."),
   ("Ask only for what is missing", "Providers run cheapest-first. A provider is asked only for fields still missing."),
   ("Stop early", "The moment every required field is found, no more requests are made."),
   ("Respect the cap", "A per-contact and per-run spending limit halts the cascade. Partial results are kept, never thrown away."),
   ("Verify and record", "Emails are checked as deliverable, risky, undeliverable or unknown. Every field stores where it came from."),
  ],
  helps="After you find a funded startup, this finds the founder's contact details without paying for every vendor on every record.",
  fit=("Partly", "It enriches companies you already know about. It does not discover them."),
  notes=[
   "It runs on sample providers in demo mode. Real provider adapters exist, but none is connected to a paid account yet.",
   "A guessed contact detail is marked low-confidence and is never shown as verified. This fix is on a newer branch that is not merged into main yet.",
   "Not deployed.",
  ],
  code=("Public repository", MONO + "waterfall-engine"),
  demo=("Try the waterfall", "The providers and contacts are fictional. The rules are the engine's: ask only for what is missing, cheapest first, stop early, respect the cap.", "waterfall"),
 ),
 dict(
  slug="campaign-factory", num="04", name="Outbound Campaign Factory", wf="Outbound writing",
  status=("Working, sample data public", "ok"),
  tagline="For each target company, builds the research, market size, buyer profile, three angles, emails and a one-page campaign, then keeps the contact list clean and ready to send.",
  inp="A target company's public information and a list of contacts.",
  out="A folder of 8 files per company, a shareable campaign page, a personal message for each person, and a contact list split into ready and needs-a-decision.",
  tools="Python scripts, CSV files, HTML pages and JSON. No framework.",
  nums=[("242", "campaign folders, each with a campaign page and outreach messages"), ("532", "people in the contact roster"), ("422", "of them ready to send, 110 need a decision")],
  steps=[
   ("Research the company", "What they sell, pricing and customers. Every claim carries a source link."),
   ("Size the market", "The market size is shown with its arithmetic, plus three scored segments and two competitors."),
   ("Pick the buyer", "One buyer, their pains, and what the pain costs them."),
   ("Choose an angle", "Three candidate angles are written, then one is chosen and defended."),
   ("Write and check", "Three emails and a campaign page, checked by a script for length and banned phrases."),
   ("Keep the list clean", "New leads are de-duplicated, checked against a do-not-contact list, enriched, verified and split."),
  ],
  helps="Turns a list of companies into researched, personal outreach for each one. Pairs with the Signal Engine, which finds the companies.",
  fit=("Partly", "It does the outreach side for any list, including newly funded startups. It does not find them itself."),
  notes=[
   "The public repository has the code and fictional sample people. My real roster and outreach drafts stay private. The example below is fictional.",
   "Sending is manual. Nothing is emailed automatically.",
   "Some counts in its own README are out of date (it says 141 campaigns; the folder holds 242). The numbers on this page were counted from the files.",
  ],
  code=("Public repository", MONO + "campaign-factory"),
  demo=("See how one campaign is built", "A fictional company, Northwind Metrics, shows the 8 files made for each target. Then step through how a messy contact list becomes a clean one.", "campaign"),
 ),
]

# Order follows the working story: find the company, fill in the contact, write the message, publish content.
ORDER = ["signal-engine", "waterfall-engine", "campaign-factory", "content-agent"]
SYSTEMS.sort(key=lambda s: ORDER.index(s["slug"]))
for _i, _s in enumerate(SYSTEMS):
    _s["num"] = f"{_i + 1:02d}"
VERB = {"signal-engine": "Find", "waterfall-engine": "Fill in", "campaign-factory": "Write", "content-agent": "Publish"}
JOB = {"signal-engine": "Finds companies that may be ready to buy, and says why now.",
       "waterfall-engine": "Fills in contact details, cheapest source first.",
       "campaign-factory": "Researches each company and writes the outreach.",
       "content-agent": "Writes and fact-checks LinkedIn posts. A person approves."}
PROOF = {"signal-engine": "128 tests, 11 sources", "waterfall-engine": "21 tests, 8 tables", "campaign-factory": "242 campaigns", "content-agent": "96 tests, 11 tables"}
SHORT = {"signal-engine": "Built, not deployed", "waterfall-engine": "Sample providers", "campaign-factory": "Working, sample data public", "content-agent": "Working"}
SOURCES = ["Hacker News", "Google News", "TechCrunch", "Crunchbase News", "SaaStr", "Reddit", "RemoteOK", "SEC Form D", "Product Hunt", "Certificate logs", "Greenhouse jobs"]
STEPS = ["Collect", "Normalize and merge", "Enrich", "Score", "Explain", "Watch"]

def e(s): return html.escape(s, quote=True)
ARW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M8 6h10v10"/></svg>'

_si = [0]
def lines(parts, tag="h2", cls="h2 ln-wrap", label=None):
    """Masked line-by-line headline. Each part is the inner html of one line."""
    inner = "".join(f'<span class="ln"><span style="--i:{i}">{p}</span></span>' for i, p in enumerate(parts))
    plain = label or re.sub(r"<[^>]+>", "", " ".join(parts))
    return f'<{tag} class="{cls}" aria-label="{e(plain)}">{inner}</{tag}>'

def head(title, depth, desc):
    p = "../" * depth
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><meta name="theme-color" content="#efece4"><meta name="claude:search" content="Portfolio of four GTM (go-to-market) systems: finding companies that just raised or are about to launch, enriching contacts, writing outreach and LinkedIn posts. Each system has its own case study and a working demo. Editorial design: warm paper, large serif type, hairline rules.">
<link rel="stylesheet" href="{p}assets/style.css"></head><body>
<script>(function(){{var d=document.documentElement;d.classList.add('js');setTimeout(function(){{if(!window.__pf)d.classList.remove('js')}},5000)}})()</script>
<div class="curtain" aria-hidden="true"></div><div class="edge" aria-hidden="true"><i></i></div>
<a class="skip" href="#main">Skip to content</a>"""

def header(depth):
    p = "../" * depth
    home = (p + "index.html") if depth else ""
    links = [("Work", "work"), ("Method", "method"), ("Fit", "fit"), ("Status", "status"), ("Contact", "contact")]
    nav = "".join(f'<a href="{home}#{i}"><sup>{k + 1:02d}</sup>{l}</a>' for k, (l, i) in enumerate(links))
    return f'<header class="hd"><a class="brand" href="{home or "#top"}" aria-label="{SITE}, home">{SITE}</a><nav aria-label="Primary">{nav}</nav></header>'

def footer(depth, full=False):
    p = "../" * depth
    scripts = "".join(f'<script src="{p}assets/{f}"></script>' for f in ["vendor/gsap.min.js", "vendor/ScrollTrigger.min.js", "vendor/lenis.min.js", "site.js"])
    home = (p + "index.html") if depth else ""
    fb = f'<div class="fb mono"><span>&copy; 2026 {NAME}</span><span>Sample data is fictional and labelled</span><a href="{home}#top">Back to top &uarr;</a></div>'
    if full:
        body = f"""<section class="end" id="contact"><p class="mono">Contact</p>{lines(["Want to see", "one <em>running?</em>"])}
<p class="lede rv">I can walk through any system live, or share more. Say hello on LinkedIn and I will set up a live walkthrough.</p>
<a class="big rv" href="{LINKEDIN}" target="_blank" rel="noopener">Connect with me {ARW}</a>{fb}</section>"""
    else:
        body = f'<section class="end" style="padding-top:clamp(50px,7vw,100px)"><a class="big" href="{LINKEDIN}" target="_blank" rel="noopener">Connect with me {ARW}</a>{fb}</section>'
    return body + scripts

def st(s, label=None):
    return f'<span class="{STATUS[s["status"][1]]}">{e(label or s["status"][0])}</span>'

def peek_panel(s):
    lis = "".join(f'<li style="--k:{k}">{e(a)}</li>' for k, (a, _) in enumerate(s["steps"]))
    return f'<div class="pk"><h4><span>{s["num"]} &middot; {e(s["name"])}</span><span>{e(SHORT[s["slug"]])}</span></h4><ol>{lis}</ol></div>'

def trace_svg():
    xs = [150, 470, 790, 1110]
    d = "M0,70"
    for x in xs:
        d += f" H{x - 26} l8,-34 l10,64 l8,-30"
    d += " H1200"
    out = f'<svg class="trace" viewBox="0 0 1200 150" role="img" aria-label="A signal line passing through four stages: find, fill in, write, publish." preserveAspectRatio="xMidYMid meet"><path class="base" d="M0,70 H1200"/><path class="pulse" pathLength="1" d="{d}"/>'
    for x, s in zip(xs, SYSTEMS):
        out += f'<a href="systems/{s["slug"]}.html"><circle class="nd" cx="{x}" cy="70" r="7"/><text class="no" x="{x}" y="118" text-anchor="middle">{s["num"]}</text><text x="{x}" y="138" text-anchor="middle">{VERB[s["slug"]]}</text></a>'
    out += f'<circle class="dot" r="4.5"><animateMotion dur="9s" begin="2.6s" repeatCount="indefinite" path="{d}"/></circle></svg>'
    return out

def fit_svg():
    nodes = [(110, 70, "Public sources", "mute"), (330, 70, "Signal Engine", ""), (550, 70, "Waterfall Engine", ""), (770, 70, "Campaign Factory", ""), (990, 70, "Person reviews, sends", "win"),
             (550, 230, "Topic + examples", "mute"), (770, 230, "Content Agent", ""), (990, 230, "Person approves, posts", "win")]
    links = [(0, 1), (1, 2), (2, 3), (3, 4), (5, 6), (6, 7)]
    w = 176
    svg = '<svg class="fh" viewBox="0 0 1100 300" role="img" aria-label="Three systems chain together: public sources feed the Signal Engine, then the Waterfall Engine, then the Campaign Factory, then a person reviews and sends. Separately, the Content Agent turns a topic into a draft that a person approves and posts.">'
    svg += '<text class="cap" x="22" y="26">Find, fill in, write</text><text class="cap" x="462" y="186">Stay credible</text>'
    paths = []
    for a, b in links:
        A, B = nodes[a], nodes[b]
        x1, x2, y = A[0] + w // 2, B[0] - w // 2, A[1]
        d = f"M{x1},{y} H{x2}"
        paths.append(d)
        svg += f'<path class="l" pathLength="1" d="{d}"/><path class="ar" d="M{x2 - 7},{y - 5} L{x2},{y} L{x2 - 7},{y + 5}"/>'
    for x, y, t, c in nodes:
        svg += f'<g class="nd {c}"><rect x="{x - w // 2}" y="{y - 24}" width="{w}" height="48" rx="2"/><text x="{x}" y="{y + 4}">{t}</text></g>'
    for k, d in enumerate(paths):
        b = (k % 4) * 1.1
        svg += f'<circle class="dot" r="4" opacity="0"><animateMotion dur="5.2s" begin="{b:.1f}s" repeatCount="indefinite" path="{d}" keyPoints="0;1;1" keyTimes="0;.22;1" calcMode="linear"/><animate attributeName="opacity" dur="5.2s" begin="{b:.1f}s" repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;.02;.2;.22;1"/></circle>'
    return svg + "</svg>"

def index():
    rows = ""
    pks = ""
    for i, s in enumerate(SYSTEMS):
        rows += (f'<a class="row rv" href="systems/{s["slug"]}.html" data-i="{i}" style="--d:{i * .06:.2f}s"><span class="n">{s["num"]}</span><div><h3>{e(s["name"])}</h3><p class="t">{e(JOB[s["slug"]])}</p></div>'
                 f'<span class="k">{VERB[s["slug"]]}<br><span class="mute">{e(s["wf"])}</span></span><span class="p">{e(PROOF[s["slug"]])}<br>{st(s, SHORT[s["slug"]])}</span><span class="arr">{ARW}</span></a>')
        pks += peek_panel(s)
    srcs = "".join(f"<span>{e(x)}</span>" for x in SOURCES) * 2
    stp = "".join(f"<span>{e(x)}</span>" for x in STEPS) * 3
    figs = [("245", "automated tests passing, across three systems"), ("242", "outreach campaigns built"), ("11", "public signal sources watched"), ("4", "systems, each with a case study")]
    figs_html = "".join(f'<div class="fig rv" style="--d:{k * .08:.2f}s"><b data-count="{v}">{v}</b><span class="mono mute">{l}</span></div>' for k, (v, l) in enumerate(figs))
    principles = [
        ("Count it, do not claim it.", "Every number on this site was counted from the files: tests, tables, campaigns, sources. No system here has real revenue results, and none is claimed."),
        ("A person decides.", "Posts wait for approval. Outreach is sent by hand. Nothing goes out on its own."),
        ("Spend as little as possible.", "The Waterfall Engine asks the cheapest provider first and stops the moment it has what it needs. The Signal Engine scores with fixed rules, not AI, so a score can always be explained."),
        ("Say what is not done.", "Every case study ends with its honest notes: what is sample data, what is not deployed, what is still manual."),
    ]
    pr = "".join(f'<div class="pr rv"><span class="n">{k + 1:02d}</span><div><h3>{e(a)}</h3><p>{e(b)}</p></div></div>' for k, (a, b) in enumerate(principles))
    sr = '<div class="sr th mono"><span>System</span><span>Status</span><span>Evidence</span><span>Not done</span></div>'
    for s in SYSTEMS:
        ev = "; ".join(f"{v} {l}" for v, l in s["nums"])
        sr += (f'<a class="sr rv" href="systems/{s["slug"]}.html"><div><b>{e(s["name"])}</b></div><div data-l="Status">{st(s, SHORT[s["slug"]])}</div><div data-l="Evidence">{e(ev)}</div><div data-l="Not done">{e(s["notes"][0])}</div></a>')
    fv = "<ol class='fv'><li>Public sources</li><li>Signal Engine</li><li>Waterfall Engine</li><li>Campaign Factory</li><li>A person reviews and sends</li><li class='sp'>The Content Agent, on its own</li><li>Topic and example posts</li><li>Content Agent</li><li>A person approves and posts</li></ol>"
    pts = [("Find", "The Signal Engine watches public sources for funding, filings, launches and hiring."), ("Fill in", "The Waterfall Engine finds contact details, cheapest source first."), ("Write", "The Campaign Factory researches each company and writes the outreach."), ("Publish", "The Content Agent drafts LinkedIn posts. A person approves every one.")]
    pts_html = "".join(f'<div class="rv"><h4>{a}</h4><p>{b}</p></div>' for a, b in pts)
    return head(SITE, 0, "Four GTM systems: find companies, fill in contacts, write what to say, and keep content credible. Open any one to see how it works and try it.") + header(0) + f"""
<main id="main">
<section class="hero" id="top"><span class="cue" aria-hidden="true">Scroll</span>
<p class="mono rv">Portfolio &middot; GTM systems &middot; 2026</p>
<h1 class="mega" aria-label="I build the machines behind go-to-market."><span class="ln"><span style="--i:0">I build the</span></span><span class="ln"><span style="--i:1"><em>machines</em> behind</span></span><span class="ln"><span style="--i:2">go-to-market.</span></span></h1>
<div class="hero-foot"><p class="lede rv" style="--d:.5s">Four working systems that <em>find</em> companies, <em>fill in</em> who to contact, <em>write</em> what to say, and keep content <em>honest</em>. Each one opens into a case study you can try.</p>
<div class="meta mono rv" style="--d:.6s"><span>04 systems</span><span>01 public repository</span><span>Counted from the files</span></div></div>
{trace_svg()}</section>
<div class="figs">{figs_html}</div>
<section class="mq" aria-hidden="true"><p class="mono mute">The Signal Engine watches eleven sources, in six steps</p><div class="tk">{srcs}</div><div class="tk">{stp}</div></section>

<section class="sec work" id="work"><div class="sec-h mono"><span>Selected work</span><span>04 systems</span></div><div class="list">{rows}</div></section>
<div class="peek" aria-hidden="true">{pks}</div>

<section class="sec method" id="method">{lines(["How", "<em>I work.</em>"])}<div>{pr}</div></section>

<section class="sec fit" id="fit"><p class="mono mute">How they fit</p>{lines(["One flow,", "<em>four tools.</em>"])}
<p class="lede rv">Three of the systems chain together: find a company, find the person, write to them. The fourth keeps content credible. Today they are separate tools. They are not joined into one automatic pipeline.</p>
{fit_svg()}{fv}<div class="fit-pts">{pts_html}</div></section>

<section class="sec" id="status"><div class="sec-h mono"><span>Plain status</span><span>What is real, and what is not</span></div><div class="tbl">{sr}</div>
<p class="claim rv">No results are claimed. <em>Every number is counted.</em></p></section>
</main>
""" + footer(0, True) + "</body></html>"

def demo_markup(kind):
    if kind == "factcheck":
        return """<div class="two"><div><label>Sources (the research)</label><textarea id="fc-src"></textarea></div><div><label>Draft post</label><textarea id="fc-draft"></textarea></div></div>
<div class="btns"><button class="btn" id="fc-bad">Load draft with an invented number</button><button class="btn" id="fc-good">Load a clean draft</button><button class="btn" id="fc-copy">Load a draft that copies the source</button></div>
<div class="out" id="fc-out"></div><ul class="res" id="fc-res"></ul>"""
    if kind == "scoring":
        lab = 'style="text-transform:none;letter-spacing:0;font:400 15px var(--sans);color:#efece4"'
        return f"""<div class="two"><div><label>Target industries</label><div style="display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 18px"><label {lab}><input type="checkbox" class="sc-ind" value="SaaS" checked> SaaS</label><label {lab}><input type="checkbox" class="sc-ind" value="Fintech" checked> Fintech</label><label {lab}><input type="checkbox" class="sc-ind" value="Healthcare"> Healthcare</label></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div><label>Min staff</label><input type="number" id="sc-min" value="20"></div><div><label>Max staff</label><input type="number" id="sc-max" value="200"></div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px"><div><label>Location</label><select id="sc-geo"><option value="any">Anywhere</option><option value="US">US only</option></select></div><div><label>Minimum funding</label><select id="sc-fund"><option value="0">None</option><option value="5000000">$5M</option><option value="20000000">$20M</option></select></div></div>
<div style="margin-top:18px"><label>Qualify at score <b id="sc-thr-v">65</b></label><input type="range" id="sc-thr" min="20" max="100" value="65"></div></div>
<div><label>How many points each factor is worth</label><div id="sc-sliders"></div></div></div>
<div id="sc-list"></div><p class="hint" style="margin-top:16px">Bars: white is company fit, mid grey is buying intent, dark grey is how recent the signal is.</p>"""
    if kind == "waterfall":
        lab = 'style="text-transform:none;letter-spacing:0;font:400 15px var(--sans);color:#efece4"'
        return f"""<div class="two"><div><label>Fields the record must have</label><div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:6px"><label {lab}><input type="checkbox" class="wf-req" value="email" checked> email</label><label {lab}><input type="checkbox" class="wf-req" value="title" checked> job title</label><label {lab}><input type="checkbox" class="wf-req" value="phone"> phone</label><label {lab}><input type="checkbox" class="wf-req" value="linkedin"> LinkedIn</label></div></div>
<div><label>Spending cap per contact: <b id="wf-capv">$0.08</b></label><input type="range" id="wf-cap" min="0.02" max="0.10" step="0.01" value="0.08"><label {lab} style="margin-top:14px;text-transform:none;letter-spacing:0;font:400 15px var(--sans);color:#efece4"><input type="checkbox" id="wf-cache" checked> Reuse data already in the cache</label></div></div>
<div class="scroll"><div id="wf-out"></div></div><p class="out" id="wf-sum" style="margin-top:20px"></p><p class="hint">Provider A costs $0.02, B $0.03, C $0.05. Asking all three for every contact would cost $0.10 each.</p>"""
    if kind == "campaign":
        return """<label style="margin-top:22px">The 8 files made for one target company (fictional)</label><div class="tabs" id="cp-tabs"></div><pre class="f" id="cp-file"></pre>
<h3 style="margin-top:44px;font-size:2rem">Then the contact list: from messy to ready</h3><p class="hint" id="cp-sd"></p><p style="margin-top:10px;font-weight:500" id="cp-st"></p>
<div class="scroll"><table class="t" id="cp-tb"></table></div><div class="btns"><button class="btn on" id="cp-next">Next step</button><button class="btn" id="cp-reset">Start over</button></div>"""
    return ""

DEMO_JS = {"factcheck": "factcheck.js", "scoring": "scoring.js", "waterfall": "waterfall.js", "campaign": "campaign.js"}
INIT = {"factcheck": "initFactCheck(document.querySelector('.demo'))", "scoring": "initScoring(document.querySelector('.demo'))",
        "waterfall": "initWaterfall(document.querySelector('.demo'))", "campaign": "initCampaign(document.querySelector('.demo'))"}

def system_page(i):
    s = SYSTEMS[i]
    prev_s, next_s = SYSTEMS[i - 1], SYSTEMS[(i + 1) % len(SYSTEMS)]
    nums = "".join(f'<div class="nm rv"><b data-count="{e(v)}">{e(v)}</b><span>{e(l)}</span></div>' for v, l in s["nums"])
    steps = "".join(f'<div class="sp rv"><div><b>{e(a)}</b><p>{e(b)}</p></div></div>' for a, b in s["steps"])
    notes = "".join(f"<li>{e(n)}</li>" for n in s["notes"])
    code_label, code_url = s["code"]
    code_html = f'<a class="btn" href="{code_url}">View the code on GitHub {ARW}</a>' if code_url else f'<span>{e(PRIVATE)}</span>'
    code_short = f'<a href="{code_url}" style="text-decoration:underline">Public on GitHub</a>' if code_url else "Private repository"
    t, hint, kind = s["demo"]
    demo = f'<div class="demo"><span class="tag">Try it</span><h3>{e(t)}</h3><p class="hint">{e(hint)}</p>{demo_markup(kind)}</div>'
    scripts = f'<script src="../assets/demos/{DEMO_JS[kind]}"></script><script>{INIT[kind]}</script>'
    shots = ""
    if s["slug"] == "content-agent":
        shots = """<div class="shots rv"><figure><img src="../assets/img/content-agent-06-studio-generated.png" alt="Post Studio" loading="lazy"><figcaption>Post Studio: draft, sources and named checks</figcaption></figure>
<figure><img src="../assets/img/content-agent-02-drafts.png" alt="Drafts" loading="lazy"><figcaption>Drafts: every saved post, ready to copy</figcaption></figure>
<figure><img src="../assets/img/content-agent-08-analytics.png" alt="Analytics" loading="lazy"><figcaption>Analytics: results you type in, never estimated</figcaption></figure></div>
<p class="small">Screens show demo mode with fictional sample data.</p>"""
    fit_word, fit_why = s["fit"]
    fit_cls = {"Yes": "st ok", "Partly": "st warn"}.get(fit_word, "st")
    home = "../index.html"
    return head(f"{s['name']} | {SITE}", 1, s["tagline"]) + header(1) + f"""
<main id="main">
<section class="sh" id="top"><div class="crumb mono"><a href="{home}#work">&larr; All work</a><span>{s['num']} / 04</span></div><span class="numeral" aria-hidden="true">{s['num']}</span>
{lines([e(" ".join(s["name"].split(" ")[:-1])), e(s["name"].split(" ")[-1])], "h1", "ln-wrap", s["name"])}
<p class="lede rv">{e(s['tagline'])}</p>
<dl class="dl mono rv"><div><dt>Status</dt><dd>{st(s)}</dd></div><div><dt>Job</dt><dd>{VERB[s['slug']]} &middot; {e(s['wf'])}</dd></div><div><dt>Proof</dt><dd>{e(PROOF[s['slug']])}</dd></div><div><dt>Code</dt><dd>{code_short}</dd></div></dl></section>
<div class="cs"><nav class="toc" aria-label="On this page"><a href="#overview">Overview</a><a href="#numbers">Numbers</a><a href="#try">Try it</a><a href="#how">How it works</a><a href="#notes">Not done</a></nav>
<div>
<section class="blk" id="overview"><h2 class="rv">Overview</h2><dl class="def rv"><div><dt class="mono">What goes in</dt><dd>{e(s['inp'])}</dd></div><div><dt class="mono">What comes out</dt><dd>{e(s['out'])}</dd></div><div><dt class="mono">Built with</dt><dd>{e(s['tools'])}</dd></div>
<div><dt class="mono">If you sell to new startups</dt><dd>{e(s['helps'])}<p class="why"><span class="{fit_cls}">Fit: {e(fit_word)}</span> &nbsp;{e(fit_why)}</p></dd></div></dl></section>
<section class="blk" id="numbers"><h2 class="rv">Numbers, counted from the files</h2><div class="nums">{nums}</div></section>
<section class="blk" id="try"><h2 class="rv">Run it here</h2>{demo}{shots}</section>
<section class="blk" id="how"><h2 class="rv">How it works</h2><div class="stp">{steps}</div></section>
<section class="blk" id="notes"><h2 class="rv">What is not done</h2><ul class="nt rv">{notes}</ul><div class="codebar rv">{code_html}</div></section>
</div></div>
<nav class="pn" aria-label="Other systems"><a href="{prev_s['slug']}.html"><small>Previous</small>&larr; {e(prev_s['name'])}</a><a href="{next_s['slug']}.html"><small>Next</small>{e(next_s['name'])} &rarr;</a></nav>
</main>""" + footer(1) + scripts + "</body></html>"

def case_study(s):
    steps = "\n".join(f"{n+1}. **{a}.** {b}" for n, (a, b) in enumerate(s["steps"]))
    nums = "\n".join(f"- **{v}** {l}" for v, l in s["nums"])
    notes = "\n".join(f"- {n}" for n in s["notes"])
    code = f"[{s['code'][0]}]({s['code'][1]})" if s["code"][1] else PRIVATE
    return f"""# {s['name']}

*{s['wf']} | Status: {s['status'][0]}*

{s['tagline']}

**What goes in:** {s['inp']}
**What comes out:** {s['out']}
**Built with:** {s['tools']}

## Numbers (counted from the files)
{nums}

## How it works
{steps}

## Where it helps if you sell to new startups
Fit: **{s['fit'][0]}**. {s['helps']} {s['fit'][1]}

## What is not done
{notes}

## Code
{code}

Open the interactive page: `systems/{s['slug']}.html`
"""

def finalize(page, main_page):
    """Artifact mode: inline CSS and scripts, use Google Fonts, and strip the document wrapper from the main page."""
    css = open(os.path.join(ROOT, "assets", "style.css")).read()
    css = re.sub(r"@font-face\{[^}]*\}", "", css)
    page = re.sub(r'<link rel="stylesheet" href="(?:\.\./)?assets/style\.css">', lambda m: GFONTS + "<style>" + css + "</style>", page)
    def inline(m):
        return "<script>" + open(os.path.join(ROOT, m.group(1))).read() + "</script>"
    page = re.sub(r'<script src="(?:\.\./)?(assets/[^"]+)"></script>', inline, page)
    if main_page:
        head_inner = re.search(r"<head>(.*)</head>", page, re.S).group(1)
        body_inner = re.search(r"<body>(.*)</body>", page, re.S).group(1)
        head_inner = re.sub(r'<meta charset="utf-8">|<meta name="viewport"[^>]*>', "", head_inner)
        page = head_inner + body_inner
    return page

def main():
    os.makedirs(os.path.join(OUT, "systems"), exist_ok=True)
    pages = {"index.html": (index(), True)}
    for i, s in enumerate(SYSTEMS):
        pages[os.path.join("systems", s["slug"] + ".html")] = (system_page(i), False)
    for path, (page, is_main) in pages.items():
        open(os.path.join(OUT, path), "w").write(finalize(page, is_main) if ARTIFACT else page)
    if not ARTIFACT:
        cs = os.path.join(ROOT, "case-studies")
        os.makedirs(cs, exist_ok=True)
        for f in os.listdir(cs):
            if f.endswith(".md"): os.remove(os.path.join(cs, f))
        for s in SYSTEMS:
            open(os.path.join(cs, f"{s['num']}-{s['slug']}.md"), "w").write(case_study(s))
    print("built", len(pages), "pages into", os.path.relpath(OUT, ROOT) or ".")

if __name__ == "__main__":
    main()

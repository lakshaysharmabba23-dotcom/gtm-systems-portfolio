#!/usr/bin/env python3
r"""One entry point: dump names + companies in, get the three CSVs back in sync.

    All_People_Master.csv      the roster of record. Every person ever added, nothing
                               ever removed. This is the ONLY file you edit by hand.
    1_READY_to_send.csv    \   regenerated views of the master. Never edit these
    2_NEEDS_your_input.csv /   directly - a rebuild overwrites them.

Usage
    python3 pipeline.py add new_leads.csv            ingest -> enrich -> merge -> rebuild
    python3 pipeline.py add new_leads.csv --dry-run  show what it would do, spend nothing
    python3 pipeline.py add new_leads.csv --no-enrich  merge without calling any API
    python3 pipeline.py rebuild                      regenerate the two views, free
    python3 pipeline.py status                       counts, no writes

The input file needs a name and a company. Anything else it finds it uses. Recognised
headers (case-insensitive): full name / name, first name, last name, company, domain /
website, linkedin / profile url, title / job title, email, phone.

Why the master is the source of truth: the two working files used to BE the dataset and
got rebuilt from their own union, so any row that de-duplicated badly vanished for good.
Thirteen people were lost that way. Now a rebuild can only ever reshuffle the master, and
every write asserts the count first.
"""
import csv, os, re, shutil, sys, datetime, collections
from concurrent.futures import ThreadPoolExecutor

BASE   = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE, "lib"))  # enrich_api, split_outreach live in lib/
MASTER = os.path.join(BASE, "All_People_Master.csv")
READY  = os.path.join(BASE, "1_READY_to_send.csv")
NEEDS  = os.path.join(BASE, "2_NEEDS_your_input.csv")
DNC    = os.path.join(BASE, "do_not_contact.csv")

MASTER_COLS = ["company","company_domain","contacts_at_company",
               "full_name","first_name","last_name","title","role_type","location","linkedin_url",
               "email","email_source","email_status","has_email",
               "phone","phone_2","phone_source","has_phone",
               "campaign_status","status","needs_action","duplicate_flag","needs_enrichment",
               "campaign_folder","date_added","headline_short","notes","source"]
VIEW_COLS  = ["status","duplicate_flag","first_name","last_name","full_name","title",
              "company_name","company_domain","linkedin_url","email","email_source",
              "phone","phone_2","phone_source","campaign_folder"]
NEEDS_COLS = ["needs_action"] + VIEW_COLS

# A duplicate_flag opening with one of these means do not send yet. Full phrases on
# purpose: the old bare "LINKEDIN" matched "LINKEDIN URL RESOLVED ..." and parked good
# contacts. Anything opening "RESOLVED:" is never blocking, whatever follows.
BLOCKING = ("EMAIL DOMAIN MISMATCH","EMAIL ON ANOTHER COMPANY","EMAIL SUSPECT",
            "COMPANY MISMATCH","COMPANY MAY BE STALE","COMPANY UNCONFIRMED",
            "EMPLOYER MISMATCH","NAME MISMATCH","NAME COLLISION","LINKEDIN WRONG PERSON",
            "DUPLICATE ROW","PERSONAL EMAIL","NO EMAIL FOUND","ROLE UNVERIFIED","WARNING")

DRY       = "--dry-run"   in sys.argv
NO_ENRICH = "--no-enrich" in sys.argv

# ---------------------------------------------------------------- helpers
def nli(u):
    u = str(u or "").strip().lower().rstrip("/")
    if not u or u == "nan": return ""
    u = re.sub(r"^https?://", "", u)
    u = re.sub(r"^([a-z]{2,3}\.)?www\.", "", u)
    u = re.sub(r"^[a-z]{2,3}\.linkedin\.com", "linkedin.com", u)
    return u.split("?")[0]

_SUF = re.compile(r"\b(inc|llc|ltd|limited|corp|corporation|co|company|pvt|private|"
                  r"technologies|technology|labs|group|solutions|the)\b")
def ncomp(name):
    s = re.sub(r"[^a-z0-9 ]", " ", str(name or "").lower())
    return re.sub(r"\s+", " ", _SUF.sub(" ", s)).strip()

def clean(v):
    v = str(v or "").strip()
    return "" if v.lower() in ("nan", "none") else v

def keys_for(r):
    """Every identity a person can be matched on, most reliable first."""
    out = []
    li = nli(r.get("linkedin_url"))
    if li: out.append(li)
    em = clean(r.get("email")).lower()
    if em: out.append("em:" + em)
    nm = clean(r.get("full_name")).lower()
    if nm: out.append("nm:%s|%s" % (nm, ncomp(r.get("company") or r.get("company_name"))))
    return out

def load_master():
    if not os.path.exists(MASTER): return []
    with open(MASTER, newline="", encoding="utf-8") as fh:
        return [{c: clean(r.get(c)) for c in MASTER_COLS} for r in csv.DictReader(fh)]

def load_dnc():
    """Suppressed people. Removed from the roster and blocked from ever being re-added -
    without this an import of the same source list would quietly resurrect and re-enrich them."""
    if not os.path.exists(DNC): return set(), []
    with open(DNC, newline="", encoding="utf-8") as fh:
        rows = [{c: clean(r.get(c)) for c in MASTER_COLS} for r in csv.DictReader(fh)]
    keys = set()
    for r in rows: keys.update(keys_for(r))
    return keys, rows

def backup(paths):
    d = os.path.join(BASE, "archive", "backups_" + datetime.date.today().strftime("%Y%m%d"))
    os.makedirs(d, exist_ok=True)
    stamp = datetime.datetime.now().strftime("%H%M%S")
    for p in paths:
        if os.path.exists(p):
            shutil.copy2(p, os.path.join(d, f"{os.path.basename(p)}.{stamp}.bak"))

# ---------------------------------------------------------------- routing
def route(r):
    """Which view this person belongs in, and why. Empty reason means READY."""
    if (r.get("status") or "").upper() == "DO_NOT_CONTACT":
        flag = r.get("duplicate_flag") or ""
        return "DO NOT CONTACT - " + (flag.split(" - ")[0] if flag else "see duplicate_flag")
    if r.get("campaign_status", "").startswith("ARCHIVE_ONLY"):
        return ("RECOVERED FROM ARCHIVE - was dropped from the live lists by an earlier bug. "
                "Confirm they were not contacted already, then clear campaign_status.")
    if not r.get("email"):
        return "NO EMAIL FOUND - Enrich and Prospeo both missed. Needs a manual look or another source."
    flag = (r.get("duplicate_flag") or "").strip()
    if flag.upper().startswith("RESOLVED:"):
        return ""
    if flag.upper().startswith(BLOCKING):
        return flag.split(" - ")[0] + " - verify before sending, detail in duplicate_flag"
    return ""

def group(rows):
    """Company blocks, unbroken. Most sendable contacts first, READY first inside a block."""
    order = {"READY": 0, "NEEDS_EMAIL": 1, "NEEDS_REVIEW": 2, "DO_NOT_CONTACT": 3}
    by = collections.defaultdict(list)
    for r in rows:
        by[(r.get("company_domain") or ncomp(r.get("company")) or "zz").lower()].append(r)
    def ckey(item):
        dom, ppl = item
        return (-sum(1 for p in ppl if not route(p)), -len(ppl),
                (ppl[0].get("company") or dom).lower())
    out = []
    for dom, ppl in sorted(by.items(), key=ckey):
        ppl.sort(key=lambda p: (order.get(p.get("status"), 9), (p.get("full_name") or "").lower()))
        out.extend(ppl)
    return out

def write_master(rows):
    size = collections.Counter((r.get("company_domain") or ncomp(r.get("company")) or "zz").lower()
                               for r in rows)
    for r in rows:
        r["contacts_at_company"] = size[(r.get("company_domain") or ncomp(r.get("company")) or "zz").lower()]
        r["has_email"]        = "yes" if r.get("email") else "no"
        r["has_phone"]        = "yes" if (r.get("phone") or r.get("phone_2")) else "no"
        r["needs_enrichment"] = "no" if r.get("email") else "yes"
    rows = group(rows)
    with open(MASTER, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=MASTER_COLS, extrasaction="ignore")
        w.writeheader(); w.writerows(rows)
    return rows

def rebuild_views(rows):
    """The two working files are pure projections of the master. Nothing is invented here."""
    ready, needs = [], []
    for r in rows:
        v = {c: r.get(c, "") for c in VIEW_COLS}
        v["company_name"] = r.get("company", "")
        why = route(r)
        (needs.append({**v, "needs_action": why}) if why else ready.append(v))
    with open(READY, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=VIEW_COLS, extrasaction="ignore")
        w.writeheader(); w.writerows(ready)
    with open(NEEDS, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=NEEDS_COLS, extrasaction="ignore")
        w.writeheader(); w.writerows(needs)
    assert len(ready) + len(needs) == len(rows), "a row went missing between master and views"
    return ready, needs

# ---------------------------------------------------------------- ingest
ALIASES = {
    "full_name": ("full name","full_name","name","contact","person"),
    "first_name": ("first name","first_name","first","given name"),
    "last_name": ("last name","last_name","last","surname","family name"),
    "company": ("company","company name","company_name","organisation","organization","employer","account"),
    "company_domain": ("domain","company domain","company_domain","website","company url","company_url","site"),
    "linkedin_url": ("linkedin","linkedin url","linkedin_url","profile url","profile_url","linkedin profile"),
    "title": ("title","job title","job_title","role","position","headline"),
    "email": ("email","email address","email_address","enriched email","work email"),
    "phone": ("phone","mobile","phone number","phone_number"),
    "location": ("location","city","country","region"),
}
def read_input(path):
    with open(path, newline="", encoding="utf-8-sig") as fh:
        raw = list(csv.DictReader(fh))
    if not raw: sys.exit(f"{path} has no rows")
    lower = {(k or "").strip().lower(): k for k in raw[0].keys()}
    cmap = {}
    for field, names in ALIASES.items():
        for n in names:
            if n in lower: cmap[field] = lower[n]; break
    if "full_name" not in cmap and not ("first_name" in cmap and "last_name" in cmap):
        sys.exit(f"{path}: need a name column. Saw: {list(raw[0].keys())}")
    if "company" not in cmap:
        sys.exit(f"{path}: need a company column. Saw: {list(raw[0].keys())}")
    out = []
    for r in raw:
        rec = {c: "" for c in MASTER_COLS}
        for field, src in cmap.items():
            rec[field] = clean(r.get(src))
        if not rec["full_name"]:
            rec["full_name"] = " ".join(x for x in (rec["first_name"], rec["last_name"]) if x)
        if not rec["first_name"] and rec["full_name"]:
            parts = rec["full_name"].split()
            rec["first_name"] = parts[0]
            rec["last_name"]  = " ".join(parts[1:])
        rec["company_domain"] = re.sub(r"^https?://(www\.)?", "", rec["company_domain"]).strip("/").lower()
        if not rec["full_name"] or not rec["company"]: continue
        rec["date_added"] = datetime.date.today().isoformat()
        rec["source"]     = os.path.basename(path)
        out.append(rec)
    return out

# ---------------------------------------------------------------- enrich
def enrich(new_rows):
    import enrich_api as api
    log = []
    def do_domain(r):
        if r.get("company_domain"): return
        d, how = api.find_domain(r)
        if d:
            r["company_domain"] = d
            log.append((r["full_name"], "domain", how, d))
        else:
            log.append((r["full_name"], "domain", "MISS", ""))
    def do_email(r):
        if r.get("email"): return
        dom = r.get("company_domain", "")
        eff = api.DOMAIN_OVERRIDE.get(dom, dom)
        if api.EK and eff and api.mx_ok(eff):
            e, msg = api.enrich_email(r.get("first_name",""), r.get("last_name",""), eff)
            if e:
                r["email"] = e; r["email_source"] = f"enrich.so ({eff})"
                log.append((r["full_name"], "email", "enrich.so", e)); return
            log.append((r["full_name"], "email", "enrich.so MISS", msg))
        e, ph = api.prospeo(r, True)
        if e:
            r["email"] = e; r["email_source"] = "prospeo (enrich-person)"
            log.append((r["full_name"], "email", "prospeo", e))
        else:
            log.append((r["full_name"], "email", "prospeo MISS", ""))
        if ph and not r.get("phone"):
            r["phone"] = ph; r["phone_source"] = "prospeo mobile"
    def do_phone(r):
        if r.get("phone"): return
        got = api.enrich_phones(r.get("email",""), r.get("linkedin_url","")) if api.EK else []
        if got:
            r["phone"] = got[0]; r["phone_source"] = "enrich.so reverse-lookup/phones"
            if len(got) > 1: r["phone_2"] = got[1]
            log.append((r["full_name"], "phone", "enrich.so", got[0])); return
        _, p = api.prospeo(r, True)
        if p:
            r["phone"] = p; r["phone_source"] = "prospeo mobile"
            log.append((r["full_name"], "phone", "prospeo", p))
        else:
            log.append((r["full_name"], "phone", "MISS", ""))
    # 5 workers, same as the proven script - the 8 GB machine does not want more
    for step in (do_domain, do_email, do_phone):
        with ThreadPoolExecutor(max_workers=5) as ex:
            list(ex.map(step, new_rows))
    return log

# ---------------------------------------------------------------- commands
def cmd_add(path):
    master = load_master()
    before = len(master)
    index  = {}
    for i, r in enumerate(master):
        for k in keys_for(r): index.setdefault(k, i)

    incoming = read_input(path)
    dnc_keys, _ = load_dnc()
    suppressed = [r for r in incoming if any(k in dnc_keys for k in keys_for(r))]
    incoming   = [r for r in incoming if not any(k in dnc_keys for k in keys_for(r))]

    new, dupes = [], []
    for rec in incoming:
        hit = next((index[k] for k in keys_for(rec) if k in index), None)
        if hit is None:
            new.append(rec)
            for k in keys_for(rec): index.setdefault(k, len(master) + len(new) - 1)
        else:
            dupes.append((rec, hit))

    print(f"input {len(incoming)+len(suppressed)} rows | suppressed {len(suppressed)} | "
          f"already on the master {len(dupes)} | new {len(new)}")
    for r in suppressed:
        print(f"    suppressed: {r['full_name']} ({r['company']}) - on do_not_contact.csv")
    for rec, i in dupes[:10]:
        print(f"    dup: {rec['full_name']} -> already there as {master[i]['full_name']} ({master[i]['company']})")
    if len(dupes) > 10: print(f"    ... and {len(dupes)-10} more")

    if DRY:
        for r in new[:25]: print(f"    new: {r['full_name']:<26} {r['company'][:26]:<26} {r['company_domain']}")
        if len(new) > 25: print(f"    ... and {len(new)-25} more")
        print(f"\n[dry run] would enrich {sum(1 for r in new if not r['email'])} rows and write {before + len(new)} to the master")
        return

    if new and not NO_ENRICH:
        print(f"\nenriching {len(new)} new people (domain -> email -> phone, cheap tier first)...")
        for name, kind, src, val in enrich(new):
            print(f"    {name[:24]:<24} {kind:<6} {src:<28} {val}")

    for r in new:
        r["status"] = "READY" if r.get("email") else "NEEDS_EMAIL"
        r["campaign_status"] = "added " + datetime.date.today().isoformat()

    # existing people: fill blanks from the incoming file, never overwrite
    filled = 0
    for rec, i in dupes:
        for c in ("email","email_source","phone","phone_2","phone_source","title",
                  "company_domain","linkedin_url","location","role_type"):
            if rec.get(c) and not master[i].get(c):
                master[i][c] = rec[c]; filled += 1

    backup([MASTER, READY, NEEDS])
    rows = write_master(master + new)
    assert len(rows) >= before, f"master shrank: {before} -> {len(rows)}"
    ready, needs = rebuild_views(rows)
    print(f"\nmaster {before} -> {len(rows)} (+{len(new)}), {filled} blank fields filled on existing rows")
    print(f"1_READY_to_send.csv     {len(ready):>4}")
    print(f"2_NEEDS_your_input.csv  {len(needs):>4}")

def cmd_rebuild():
    rows = load_master()
    if not rows: sys.exit("master is empty or missing")
    backup([MASTER, READY, NEEDS])
    rows = write_master(rows)
    ready, needs = rebuild_views(rows)
    print(f"master {len(rows)} -> READY {len(ready)} + NEEDS {len(needs)}")
    c = collections.Counter(r["needs_action"].split(" - ")[0] for r in needs)
    for k, v in c.most_common(): print(f"    {v:>3}  {k}")

def cmd_status():
    rows = load_master()
    print(f"All_People_Master.csv      {len(rows):>4} people")
    print(f"  with email               {sum(1 for r in rows if r['email']):>4}")
    print(f"  with phone               {sum(1 for r in rows if r['phone'] or r['phone_2']):>4}")
    for p, lbl in ((READY, "1_READY_to_send.csv"), (NEEDS, "2_NEEDS_your_input.csv")):
        n = sum(1 for _ in csv.DictReader(open(p, encoding="utf-8"))) if os.path.exists(p) else 0
        print(f"{lbl:<26} {n:>4}")
    _, dnc_rows = load_dnc()
    print(f"{'do_not_contact.csv':<26} {len(dnc_rows):>4}  (removed, blocked from re-import)")
    c = collections.Counter(route(r).split(" - ")[0] for r in rows if route(r))
    print("\nwhy people are parked in NEEDS:")
    for k, v in c.most_common(): print(f"    {v:>3}  {k}")

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "add":
        args = [a for a in sys.argv[2:] if not a.startswith("--")]
        if not args: sys.exit("usage: python3 pipeline.py add <file.csv> [--dry-run] [--no-enrich]")
        cmd_add(args[0])
    elif cmd == "rebuild": cmd_rebuild()
    elif cmd == "status":  cmd_status()
    else: sys.exit(__doc__)

#!/usr/bin/env python3
"""Fill email + phone on Outreach_Master.csv rows, Enrich first then Prospeo.

Unlike build_outreach_master.py this NEVER rewrites the whole file: it preserves
the existing header (including duplicate_flag, which the other script drops) and
row order, touches only the rows you select, and only spends credits on cells
that are actually empty.

Keys load automatically from ./.env (falling back to
~/Downloads/gtm-job-scraper/personal-use/.env), so no export is needed.

Usage:
  python3 enrich_campaign_contacts.py --domains twelvelabs.io,trylibra.ai
Reads and rewrites 1_READY_to_send.csv + 2_NEEDS_your_input.csv (there is no master).
  python3 enrich_campaign_contacts.py --all-missing      # every row lacking email
  add --dry-run to see what would be called without spending anything
"""
import csv, json, os, sys, shutil, subprocess, urllib.request, urllib.error, urllib.parse
from concurrent.futures import ThreadPoolExecutor

BASE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE, "lib"))  # enrich_api, split_outreach live in lib/
import split_outreach as SPLIT          # the two CSVs are the dataset; no master file
def _load_env():
    """Keys are read from .env automatically so no export is ever needed.
    Search order: this folder, then the shared personal-use .env. An existing
    environment variable always wins over a file."""
    for path in (os.path.join(BASE, ".env"),
                 os.path.expanduser("~/Downloads/gtm-job-scraper/personal-use/.env")):
        try:
            with open(path, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    k, v = line.split("=", 1)
                    k = k.strip().removeprefix("export ").strip()
                    v = v.strip().strip('"').strip("'")
                    if v and not os.environ.get(k):
                        os.environ[k] = v
        except OSError:
            pass
_load_env()

EK = os.environ.get("ENRICH_API_KEY", "")
PK = os.environ.get("PROSPEO_API_KEY", "")
DRY = "--dry-run" in sys.argv
DOMAIN_OVERRIDE = {"cheerioai.com": "cheerio.in",   # brand domain has no MX
                   "meesho.io": "meesho.com"}       # meesho.io is the careers site, mail is on .com

def arg(flag):
    for a in sys.argv:
        if a.startswith(flag + "="):
            return a.split("=", 1)[1]
    if flag in sys.argv:
        i = sys.argv.index(flag)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return ""

def post(url, headers, payload, timeout=90):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(),
        headers={**headers, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read().decode())
        except Exception: return e.code, {}
    except Exception as e:
        return 0, {"_err": str(e)}

_mx = {}
def mx_ok(dom):
    if not dom: return False
    if dom in _mx: return _mx[dom]
    try:
        out = subprocess.run(["dig", "+short", "+time=8", "+tries=3", "@8.8.8.8", "MX", dom],
                             capture_output=True, text=True, timeout=40).stdout.strip()
        bad = ("timed out" in out) or ("no servers could be reached" in out)
        ok = True if bad else bool(out)   # inconclusive lookup must not gate a paid call
    except Exception:
        ok = True
    _mx[dom] = ok
    return ok

# ---------- tier 1: Enrich ----------
def enrich_email(first, last, dom):
    if not (first and dom): return "", "no name or domain"
    st, d = post("https://dev.enrich.so/api/v3/email-finder",
                 {"accept": "application/json", "x-api-key": EK},
                 {"firstName": first, "lastName": last, "domain": dom})
    data = d.get("data") or {}
    if st == 200 and data.get("found"):
        return (data.get("email") or "").strip(), (data.get("message") or "found")
    return "", (data.get("message") or f"http {st}")

def enrich_phones(email, linkedin):
    """GET reverse-lookup/phones. Charged per hit only; misses are free."""
    q = {}
    if email: q["email"] = email
    if linkedin: q["linkedin"] = linkedin
    if not q: return []
    url = "https://dev.enrich.so/api/v3/reverse-lookup/phones?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, method="GET",
        headers={"accept": "application/json", "x-api-key": EK, "User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            d = json.loads(r.read().decode())
    except Exception:
        return []
    out = []
    for p in ((d.get("data") or {}).get("phones") or []):
        n = p if isinstance(p, str) else (
            (p.get("number") or p.get("phone") or p.get("e164")
             or p.get("phone_number") or p.get("international") or "") if isinstance(p, dict) else "")
        n = str(n).strip()
        if n and n not in out: out.append(n)
    return out

# ---------- tier 2: Prospeo ----------
def prospeo(row, want_mobile):
    pd = {}
    li = row.get("linkedin_url") or ""
    if li and "ACoA" not in li: pd["linkedin_url"] = li
    if row.get("first_name"): pd["first_name"] = row["first_name"]
    if row.get("last_name"): pd["last_name"] = row["last_name"]
    if row.get("company_name"): pd["company_name"] = row["company_name"]
    dom = row.get("company_domain") or ""
    if dom: pd["company_website"] = DOMAIN_OVERRIDE.get(dom, dom)
    if not pd: return "", ""
    st, d = post("https://api.prospeo.io/enrich-person", {"X-KEY": PK},
                 {"enrich_mobile": bool(want_mobile), "data": pd})
    if st != 200 or d.get("error"): return "", ""
    p = d.get("person") or {}
    email = ((p.get("email") or {}) or {}).get("email") or ""
    mob = p.get("mobile") or {}
    phone = ""
    if mob.get("revealed") or str(mob.get("status", "")).upper() == "VERIFIED":
        phone = (mob.get("mobile_international") or mob.get("mobile")
                 or mob.get("mobile_national") or "")
    return (email or "").strip(), (phone or "").strip()

# ---------- select rows ----------
rows = SPLIT.load(SPLIT.READY) + SPLIT.load(SPLIT.NEEDS)
seen = set(); _u = []
for _r in rows:
    _k = (_r.get("linkedin_url") or "").split("?")[0].rstrip("/").lower() or _r["full_name"].lower()
    if _k in seen: continue
    seen.add(_k); _u.append(_r)
rows = _u

doms = [d.strip().lower() for d in (arg("--domains") or "").split(",") if d.strip()]
targets = []
for r in rows:
    if (r.get("status") or "").strip().upper() == "DO_NOT_CONTACT":
        continue
    dom = (r.get("company_domain") or "").strip().lower()
    if doms and dom not in doms:
        continue
    if not doms and "--all-missing" not in sys.argv:
        continue
    if (r.get("email") or "").strip() and (r.get("phone") or "").strip():
        continue                      # already fully enriched, spend nothing
    targets.append(r)

print(f"file rows={len(rows)}  selected={len(targets)}  dry_run={DRY}")
for r in targets:
    print(f"  - {r['full_name']:<24} {r['company_domain']:<18} "
          f"email={'yes' if (r.get('email') or '').strip() else 'MISSING'} "
          f"phone={'yes' if (r.get('phone') or '').strip() else 'MISSING'}")
if DRY or not targets:
    sys.exit(0)
if not PK:
    sys.exit("ERROR: PROSPEO_API_KEY must be set (it is the fallback tier, nothing works without it)")
if not EK:
    print("WARNING: ENRICH_API_KEY is empty. Tier 1 (Enrich) will be skipped and every\n"
          "         lookup goes straight to Prospeo. Set ENRICH_API_KEY to restore the waterfall.")

log = []
def do_email(r):
    if (r.get("email") or "").strip(): return
    dom = (r.get("company_domain") or "").strip()
    eff = DOMAIN_OVERRIDE.get(dom, dom)
    if not EK:
        log.append((r["full_name"], "email", "enrich.so SKIP", "no ENRICH_API_KEY"))
    elif mx_ok(eff):
        e, msg = enrich_email(r.get("first_name",""), r.get("last_name",""), eff)
        if e:
            r["email"] = e; r["email_source"] = f"enrich.so ({eff})"
            log.append((r["full_name"], "email", "enrich.so", e)); return
        log.append((r["full_name"], "email", "enrich.so MISS", msg))
    elif EK:
        log.append((r["full_name"], "email", "enrich.so SKIP", "no MX on domain"))
    e, ph = prospeo(r, True)                       # tier 2 fallback
    if e:
        r["email"] = e; r["email_source"] = "prospeo (enrich-person)"
        log.append((r["full_name"], "email", "prospeo", e))
    if ph and not (r.get("phone") or "").strip():
        r["phone"] = ph; r["phone_source"] = "prospeo mobile"
        log.append((r["full_name"], "phone", "prospeo", ph))

with ThreadPoolExecutor(max_workers=5) as ex:
    list(ex.map(do_email, targets))

def do_phone(r):
    if (r.get("phone") or "").strip(): return
    got = enrich_phones((r.get("email") or "").strip(), r.get("linkedin_url", "")) if EK else []
    if got:
        r["phone"] = got[0]; r["phone_source"] = "enrich.so reverse-lookup/phones"
        if len(got) > 1 and not (r.get("phone_2") or "").strip():
            r["phone_2"] = got[1]
        log.append((r["full_name"], "phone", "enrich.so", got[0])); return
    log.append((r["full_name"], "phone", "enrich.so SKIP" if not EK else "enrich.so MISS",
                "no ENRICH_API_KEY" if not EK else ""))
    _, p = prospeo(r, True)                        # tier 2 fallback
    if p:
        r["phone"] = p; r["phone_source"] = "prospeo mobile"
        log.append((r["full_name"], "phone", "prospeo", p))
    else:
        log.append((r["full_name"], "phone", "prospeo MISS", ""))

with ThreadPoolExecutor(max_workers=5) as ex:
    list(ex.map(do_phone, targets))

for r in targets:
    if (r.get("status") or "").strip().upper() != "DO_NOT_CONTACT":
        r["status"] = "READY" if (r.get("email") or "").strip() else "NEEDS_EMAIL"

# Write both working files back through the splitter. It re-applies the company
# grouping rule, recomputes which file each person belongs in now that statuses have
# changed, and snapshots the previous versions into archive/.
_tmp = os.path.join(BASE, ".enrich_union.tmp.csv")
with open(_tmp, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=SPLIT.COLS, extrasaction="ignore")
    w.writeheader(); w.writerows(rows)
_ready, _needs = SPLIT.rebuild(_tmp)
os.remove(_tmp)

print("\n--- call log ---")
for name, kind, src, val in log:
    print(f"  {name:<24} {kind:<6} {src:<24} {val}")
print(f"\nselected {len(targets)} | email now {sum(1 for r in targets if (r.get('email') or '').strip())} "
      f"| phone now {sum(1 for r in targets if (r.get('phone') or '').strip())}")
print(f"1_READY_to_send.csv {len(_ready)} rows | 2_NEEDS_your_input.csv {len(_needs)} rows")

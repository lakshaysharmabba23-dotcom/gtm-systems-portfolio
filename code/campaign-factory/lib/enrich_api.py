#!/usr/bin/env python3
"""Shared enrichment waterfall: domain -> email -> phone, cheap tier first.

Lifted from the proven paths in enrich_campaign_contacts.py so there is one copy of the
API logic rather than a new one per script. Keys load from ./.env automatically.
Nothing here writes to disk or spends a credit unless you call it.
"""
import json, os, re, subprocess, urllib.error, urllib.parse, urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))

def _load_env():
    for path in (os.path.join(BASE, ".env"),
                 os.path.expanduser("~/Downloads/gtm-job-scraper/personal-use/.env")):
        try:
            with open(path, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line or line.startswith("#") or "=" not in line: continue
                    k, v = line.split("=", 1)
                    k = k.strip().removeprefix("export ").strip()
                    v = v.strip().strip('"').strip("'")
                    if v and not os.environ.get(k): os.environ[k] = v
        except OSError:
            pass
_load_env()

EK = os.environ.get("ENRICH_API_KEY", "")
PK = os.environ.get("PROSPEO_API_KEY", "")

# Brand domain does not take mail; the real mailbox lives elsewhere.
DOMAIN_OVERRIDE = {"cheerioai.com": "cheerio.in", "meesho.io": "meesho.com", "decimal.app": "getdecimal.ai"}
FREE_MAIL = {"gmail.com","yahoo.com","hotmail.com","outlook.com","icloud.com","aol.com",
             "protonmail.com","live.com","me.com","msn.com"}
_SUFFIX = re.compile(r"\b(inc|llc|ltd|limited|corp|corporation|co|company|pvt|private|"
                     r"technologies|technology|labs|group|solutions|the|and)\b")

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
    """True if the domain can receive mail. An inconclusive lookup must not gate a paid call."""
    if not dom: return False
    if dom in _mx: return _mx[dom]
    try:
        out = subprocess.run(["dig","+short","+time=8","+tries=3","@8.8.8.8","MX",dom],
                             capture_output=True, text=True, timeout=40).stdout.strip()
        bad = ("timed out" in out) or ("no servers could be reached" in out)
        ok = True if bad else bool(out)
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
    """Charged per hit only; misses are free."""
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
            (p.get("number") or p.get("phone") or p.get("e164") or p.get("phone_number")
             or p.get("international") or "") if isinstance(p, dict) else "")
        n = str(n).strip()
        if n and n not in out: out.append(n)
    return out

# ---------- tier 2: Prospeo ----------
def prospeo(row, want_mobile=True):
    """Returns (email, mobile). Also the only source that can hand back a company website."""
    pd = {}
    li = row.get("linkedin_url") or ""
    if li and "ACoA" not in li: pd["linkedin_url"] = li
    if row.get("first_name"): pd["first_name"] = row["first_name"]
    if row.get("last_name"):  pd["last_name"]  = row["last_name"]
    comp = row.get("company") or row.get("company_name") or ""
    if comp: pd["company_name"] = comp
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

def prospeo_domain(row):
    """Prospeo often returns the employer website even when it withholds the email."""
    pd = {}
    li = row.get("linkedin_url") or ""
    if li and "ACoA" not in li: pd["linkedin_url"] = li
    if row.get("first_name"): pd["first_name"] = row["first_name"]
    if row.get("last_name"):  pd["last_name"]  = row["last_name"]
    comp = row.get("company") or row.get("company_name") or ""
    if comp: pd["company_name"] = comp
    if not pd: return ""
    st, d = post("https://api.prospeo.io/enrich-person", {"X-KEY": PK},
                 {"enrich_mobile": False, "data": pd})
    if st != 200 or d.get("error"): return ""
    comp = (d.get("person") or {}).get("company") or {}
    url = comp.get("website") or comp.get("domain") or ""
    return re.sub(r"^https?://(www\.)?", "", str(url)).strip("/").lower()

# ---------- domain discovery (free tier first) ----------
def guess_domains(company):
    """Cheap slug guesses, checked against MX before any paid call."""
    s = re.sub(r"[^a-z0-9 ]", " ", (company or "").lower())
    s = _SUFFIX.sub(" ", s)
    slug = re.sub(r"\s+", "", s).strip()
    if not slug or len(slug) < 3: return []
    return [f"{slug}.{tld}" for tld in ("com", "io", "ai", "co")]

def find_domain(row):
    """Free slug+MX first, Prospeo only if that misses. Returns (domain, source)."""
    em = (row.get("email") or "").strip().lower()
    if "@" in em:
        d = em.split("@")[1]
        if d not in FREE_MAIL: return d, "derived from email"
    for cand in guess_domains(row.get("company") or row.get("company_name")):
        if mx_ok(cand): return cand, "slug guess + MX"
    if PK:
        d = prospeo_domain(row)
        if d and d not in FREE_MAIL: return d, "prospeo company website"
    return "", "not found"

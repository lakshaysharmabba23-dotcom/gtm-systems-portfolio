#!/usr/bin/env python3
"""Rebuild the two working CSVs from the union of the two working CSVs.

There is no master file. These two ARE the dataset:
  1_READY_to_send.csv     - verified, has an email, nothing blocking. Send from this.
  2_NEEDS_your_input.csv  - everything that needs a human decision, with the reason
                            spelled out in the first column.

A row moves between the files by itself as its status changes, so run this after any
edit or enrichment pass. Both files keep the company grouping rule: every person from
one company in one unbroken block, companies with the most sendable contacts first,
READY before NEEDS_EMAIL inside each company.
"""
import csv, os, sys, collections, shutil

BASE = os.path.dirname(os.path.abspath(__file__))
READY = os.path.join(BASE, "1_READY_to_send.csv")
NEEDS = os.path.join(BASE, "2_NEEDS_your_input.csv")
COLS = ["status","duplicate_flag","first_name","last_name","full_name","title","company_name",
        "company_domain","linkedin_url","email","email_source","phone","phone_2",
        "phone_source","campaign_folder"]
NEEDS_COLS = ["needs_action"] + COLS

# A duplicate_flag starting with any of these means do not send yet.
BLOCKING = ("EMAIL DOMAIN MISMATCH","EMAIL ON ANOTHER COMPANY","COMPANY MISMATCH",
            "COMPANY MAY BE STALE","NAME MISMATCH","LINKEDIN","DUPLICATE ROW","PERSONAL EMAIL",
            "COMPANY UNCONFIRMED")

def load(path):
    if not os.path.exists(path): return []
    with open(path, newline="", encoding="utf-8") as f:
        return [ {c: r.get(c,"") for c in COLS} for r in csv.DictReader(f) ]

def reason(r):
    flag = (r.get("duplicate_flag") or "").strip()
    st   = (r.get("status") or "").strip().upper()
    if st == "DO_NOT_CONTACT":
        return "DO NOT CONTACT - " + (flag.split(" - ")[0] if flag else "flagged, see duplicate_flag")
    if not (r.get("email") or "").strip():
        return "NO EMAIL FOUND - both Enrich and Prospeo missed. Needs a manual look or a different source."
    if flag.startswith(BLOCKING):
        return flag.split(" - ")[0] + " - verify before sending, detail in duplicate_flag"
    return ""

def group(rows):
    order = {"READY":0,"NEEDS_EMAIL":1,"DO_NOT_CONTACT":2}
    by = collections.defaultdict(list)
    for r in rows:
        by[(r.get("company_domain") or r.get("company_name") or "").strip().lower()].append(r)
    def ckey(item):
        dom, people = item
        return (-sum(1 for p in people if p.get("status")=="READY"), -len(people),
                (people[0].get("company_name") or dom).lower())
    out=[]
    for dom, people in sorted(by.items(), key=ckey):
        people.sort(key=lambda p:(order.get(p.get("status"),9),(p.get("full_name") or "").lower()))
        out.extend(people)
    return out

def rebuild(seed=None):
    rows = load(seed) if seed else (load(READY) + load(NEEDS))
    seen=set(); uniq=[]
    for r in rows:                                   # union, de-duplicated on linkedin_url
        k=(r.get("linkedin_url") or "").split("?")[0].rstrip("/").lower() or r["full_name"].lower()
        if k in seen: continue
        seen.add(k); uniq.append(r)
    ready, needs = [], []
    for r in uniq:
        why = reason(r)
        if why: needs.append({**r, "needs_action": why})
        else:   ready.append(r)
    ready, needs = group(ready), group(needs)
    arch=os.path.join(BASE,"archive"); os.makedirs(arch,exist_ok=True)
    for p in (READY, NEEDS):
        if os.path.exists(p): shutil.copy2(p, os.path.join(arch, os.path.basename(p)+".prev"))
    with open(READY,"w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=COLS,extrasaction="ignore"); w.writeheader(); w.writerows(ready)
    with open(NEEDS,"w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=NEEDS_COLS,extrasaction="ignore"); w.writeheader(); w.writerows(needs)
    return ready, needs

if __name__ == "__main__":
    seed = sys.argv[1] if len(sys.argv)>1 and os.path.exists(sys.argv[1]) else None
    ready, needs = rebuild(seed)
    print(f"1_READY_to_send.csv     {len(ready):>4} rows")
    print(f"2_NEEDS_your_input.csv  {len(needs):>4} rows")
    c=collections.Counter(r["needs_action"].split(" - ")[0] for r in needs)
    for k,v in c.most_common(): print(f"    {v:>3}  {k}")

# The lead pipeline

Three CSVs, one direction of flow. **`All_People_Master.csv` is the roster of record** — the
only contact file edited by hand. The other two are regenerated from it.

```
   your dump (names + companies)
             |
             v
   python3 pipeline.py add leads.csv
             |  de-dupe -> enrich (domain -> email -> phone) -> append
             v
   All_People_Master.csv          <- source of truth, nothing is ever removed
             |
             +--> 1_READY_to_send.csv       has an email, nothing blocking
             +--> 2_NEEDS_your_input.csv    reason in the leading needs_action column
```

## Commands

```bash
cd ~/Downloads/GTM\ Stategy

python3 pipeline.py add leads.csv --dry-run    # what it would do. Free, writes nothing.
python3 pipeline.py add leads.csv              # the real run
python3 pipeline.py add leads.csv --no-enrich  # merge only, no API calls
python3 pipeline.py rebuild                    # regenerate both views from the master. Free.
python3 pipeline.py status                     # counts and why people are parked
```

## Input format

Any CSV with **a name column and a company column**. Everything else is optional and used if
present. Headers are matched case-insensitively, so all of these work: `Name` / `Full Name` /
`First Name`+`Last Name`, `Company` / `Company Name` / `Employer`, `Domain` / `Website`,
`LinkedIn` / `Profile URL`, `Title` / `Job Title`, `Email`, `Phone`, `Location`.

```csv
Name,Company,Title
Jane Doe,Clay,GTM Engineer
```

## What `add` actually does

1. **De-duplicates** against the master on LinkedIn URL, then email, then name + company.
   A person already on the list is never enriched again; their blank fields are filled from
   your file, and existing values are never overwritten.
2. **Enriches only the new rows**, cheapest tier first:
   - domain — derived from an email, else a slug guess checked against MX (free), else Prospeo
   - email — Enrich `email-finder`, falling back to Prospeo `enrich-person`
   - phone — Enrich `reverse-lookup/phones` (charged on hits only), falling back to Prospeo
3. **Appends to the master**, recomputes company blocks, and regenerates both views.
4. **Asserts** the master never shrinks and that `READY + NEEDS == master` before writing.

Keys load from `./.env` automatically. Never hardcode them; this folder is inside a git repo.

## Routing

A person lands in `2_NEEDS_your_input.csv` when any of these is true, otherwise `READY`:

| Reason | Meaning |
| --- | --- |
| `NO EMAIL FOUND` | Enrich and Prospeo both missed |
| `RECOVERED FROM ARCHIVE` | was dropped from the live lists by the old splitter bug — confirm they were not already contacted, then clear `campaign_status` |
| a blocking `duplicate_flag` | domain/company/name mismatch, personal address, suspect email, etc. |

## Suppression

`do_not_contact.csv` holds people removed from the roster entirely. They are not in the master,
not in either view, and `pipeline.py add` **drops them from any future import before de-duping
or enriching** — otherwise re-importing the same source list would quietly resurrect them and
spend credits again. To suppress someone, move their row from the master into that file and run
`pipeline.py rebuild`. To un-suppress, move the row back.

A `duplicate_flag` starting with `RESOLVED:` is never blocking. Blocking prefixes are full
phrases on purpose: the old splitter matched a bare `"LINKEDIN"` and parked every contact whose
flag read `LINKEDIN URL RESOLVED ...`.

## Superseded — do not run

- **`split_outreach.py`** — rebuilt the two files from their own union and silently dropped rows
  that de-duplicated badly. It cost 33 enriched contacts on 2026-09-07 and is how 13 people went
  missing. `pipeline.py rebuild` replaces it.
- **`build_outreach_master.py`** (in `archive/`) — reorders everything, drops `duplicate_flag`,
  re-bills phone lookups across the whole file.
- **`enrich_campaign_contacts.py`** still works for a targeted top-up by domain, but it does not
  know about the master. Run `python3 pipeline.py rebuild` after it.

## Files

| File | Role |
| --- | --- |
| `All_People_Master.csv` | roster of record, 28 columns |
| `1_READY_to_send.csv` | view — sendable |
| `2_NEEDS_your_input.csv` | view — needs a decision |
| `do_not_contact.csv` | suppressed — removed and blocked from re-import |
| `GTM_Experience_Checklist.csv` | manual LinkedIn experience pass, GTM-titled first |
| `pipeline.py` | the only entry point |
| `enrich_api.py` | shared waterfall — domain, email, phone |
| `archive/` | dated backups; every write snapshots here first |

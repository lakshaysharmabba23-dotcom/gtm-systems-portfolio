# Outbound Campaign Factory

A small Python tool that keeps one list of people clean and in sync. You drop in names and companies. It removes duplicates, fills in missing details, blocks anyone on a do-not-contact list, and writes two files you can act on.

**Public edition.** The people in this repo are made up (`.example` addresses). The real list and the per-company campaign research live in a private repo.

## How it works
1. `All_People_Master.csv` is the one list you edit.
2. `python3 pipeline.py add leads.csv` merges new people in (add `--dry-run` to preview).
3. `python3 pipeline.py rebuild` writes the two views:
   - `1_READY_to_send.csv`: has a verified email, nothing blocking.
   - `2_NEEDS_your_input.csv`: needs a human decision, with the reason in the first column.
4. `python3 pipeline.py status` shows counts and why people are parked.
5. `python3 tidy.py --check` confirms the folder layout is clean.

Enrichment (finding emails and phones) is optional. Copy `.env.example` to `.env` and add your own keys. Without keys, everything else still runs.

More detail in `docs/PIPELINE.md`. Needs Python 3 and nothing else to install.

## License
MIT

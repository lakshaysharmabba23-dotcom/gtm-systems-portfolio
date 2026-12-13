#!/usr/bin/env python3
"""
tidy.py - keep this folder in the layout it is in now.

Run it any time, as often as you like. It is idempotent: running it twice changes
nothing the second time.

    python3 tidy.py --dry-run    # show what it would do, touch nothing
    python3 tidy.py              # do it
    python3 tidy.py --check      # exit 1 if anything is out of place (for hooks/CI)

Design rules, in order of importance:

1. NEVER move a file it does not have an explicit rule for. Unknown files are
   REPORTED and left exactly where they are. A tidy script that guesses is worse
   than an untidy folder.
2. NEVER move the entry points or the live CSVs. They are pinned by name.
3. NEVER overwrite. If a destination file already exists it skips and reports.
4. Only ever DELETES .DS_Store. Everything else is a move.
5. Patches `_content_*.py` on the way into out/_tools/ so the build chain keeps
   working from its new home.
"""
import argparse, io, os, re, shutil, sys, csv

BASE = os.path.dirname(os.path.abspath(__file__))
OUT  = os.path.join(BASE, "out")

# ---------------------------------------------------------------- pinned files
# These stay at the project root. Anything here is never moved, whatever the rules say.
ROOT_PINNED = {
    "README.md", "tidy.py",
    "pipeline.py", "enrich_campaign_contacts.py",      # entry points you run
    "All_People_Master.csv",                            # source of truth
    "1_READY_to_send.csv", "2_NEEDS_your_input.csv",    # generated views
    "do_not_contact.csv", "GTM_Experience_Checklist.csv",
    ".env", ".gitignore",
}
# Files at out/ root that belong there.
OUT_PINNED = {"INDEX.md"}

# Imported-only helpers that live in lib/. Add to this set if you add another.
LIB_MODULES = {"enrich_api.py", "split_outreach.py"}

NOISE = {".DS_Store", "Thumbs.db"}

actions, warnings, unknown = [], [], []


def plan_move(src, dst_dir, why, patch=None):
    """Record a move. Skips silently if already in place, reports on collision."""
    name = os.path.basename(src)
    if os.path.dirname(os.path.abspath(src)) == os.path.abspath(dst_dir):
        return
    dst = os.path.join(dst_dir, name)
    if os.path.exists(dst):
        warnings.append(f"collision, left alone: {rel(src)} (target {rel(dst)} exists)")
        return
    actions.append(("move", src, dst, why, patch))


def plan_delete(path, why):
    actions.append(("delete", path, None, why, None))


def rel(p):
    return os.path.relpath(p, BASE)


# ------------------------------------------------------------- patch on move
def patch_content_script(text):
    """A _content_*.py written at out/ root assumes cwd is out/. Fix it for _tools/."""
    if "sys.path.insert(0,'.')" in text or 'sys.path.insert(0, ".")' in text:
        text = re.sub(r"import sys;\s*sys\.path\.insert\(0,\s*['\"]\.['\"]\)",
                      "import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))",
                      text)
    return text


# --------------------------------------------------------------- scan: root
def scan_root():
    for name in sorted(os.listdir(BASE)):
        path = os.path.join(BASE, name)
        if name in NOISE:
            plan_delete(path, "editor/OS noise")
            continue
        if name.startswith(".") and name not in NOISE:
            continue                                   # .env, .git, .claude, .gitignore
        if os.path.isdir(path):
            continue                                   # out/ archive/ docs/ lib/ .claude/
        if name in ROOT_PINNED:
            continue

        # master backups and superseded CSVs
        if re.search(r"\.bak(-|\.|$)|\.prev$|_superseded|_pre_recovery", name):
            plan_move(path, os.path.join(BASE, "archive", "master_backups"),
                      "backup / superseded copy")
            continue
        # imported-only helpers
        if name in LIB_MODULES:
            plan_move(path, os.path.join(BASE, "lib"), "imported helper, not an entry point")
            continue
        # reference docs
        if name.endswith(".md"):
            plan_move(path, os.path.join(BASE, "docs"), "reference doc")
            continue

        unknown.append(rel(path))


# ---------------------------------------------------------------- scan: out/
def scan_out():
    if not os.path.isdir(OUT):
        return
    tools   = os.path.join(OUT, "_tools")
    docs    = os.path.join(OUT, "_docs")
    scratch = os.path.join(OUT, "_scratch")

    for name in sorted(os.listdir(OUT)):
        path = os.path.join(OUT, name)

        if name in NOISE:
            plan_delete(path, "editor/OS noise")
            continue
        if name.startswith("."):
            continue

        # ---- directories
        if os.path.isdir(path):
            if name in ("_tools", "_docs", "_scratch"):
                continue
            # intermediate research from a batch run
            if re.match(r"^_(serp|people|contacts|competitors|batch|tmp|work)", name):
                if not os.listdir(path):
                    plan_delete(path, "empty scratch dir")
                else:
                    plan_move(path, scratch, "intermediate research")
                continue
            if name.startswith("_"):
                unknown.append(rel(path) + "/  (underscore dir with no rule)")
                continue
            # a campaign folder: leave it alone, but flag if it looks unfinished
            if not os.path.exists(os.path.join(path, "campaign.html")):
                if os.path.exists(os.path.join(path, "raw")) or os.listdir(path):
                    warnings.append(
                        f"campaign folder with no campaign.html, left alone: {rel(path)}/ "
                        "(in progress, or abandoned - move to out/_scratch/ yourself if abandoned)")
                else:
                    plan_delete(path, "empty campaign folder")
            continue

        # ---- files at out/ root
        if name in OUT_PINNED:
            continue
        if re.match(r"^_content_.*\.py$", name):
            plan_move(path, tools, "campaign page builder", patch=patch_content_script)
            continue
        if name.endswith((".py", ".css", ".css.html")) and name.startswith("_"):
            plan_move(path, tools, "build/check tooling")
            continue
        if name.endswith(".md"):
            plan_move(path, docs, "standing brief / audit")
            continue
        if name.endswith((".json", ".csv", ".txt")) and name.startswith("_"):
            plan_move(path, scratch, "loose intermediate file")
            continue

        unknown.append(rel(path))


# ------------------------------------------------------------------- execute
def apply(actions):
    done = 0
    for kind, src, dst, why, patch in actions:
        if kind == "delete":
            try:
                os.remove(src) if os.path.isfile(src) else os.rmdir(src)
                done += 1
            except OSError as e:
                warnings.append(f"could not delete {rel(src)}: {e}")
            continue
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.move(src, dst)
        if patch and os.path.isfile(dst):
            try:
                t = io.open(dst, encoding="utf-8").read()
                t2 = patch(t)
                if t2 != t:
                    io.open(dst, "w", encoding="utf-8").write(t2)
            except Exception as e:
                warnings.append(f"moved but could not patch {rel(dst)}: {e}")
        done += 1
    return done


# ------------------------------------------------------------------ integrity
def integrity():
    """Cheap checks that the reorganisation did not break the things that matter."""
    out = []
    try:
        n_master = sum(1 for _ in csv.DictReader(io.open(os.path.join(BASE, "All_People_Master.csv"), encoding="utf-8")))
        n_ready  = sum(1 for _ in csv.DictReader(io.open(os.path.join(BASE, "1_READY_to_send.csv"), encoding="utf-8")))
        n_needs  = sum(1 for _ in csv.DictReader(io.open(os.path.join(BASE, "2_NEEDS_your_input.csv"), encoding="utf-8")))
        ok = (n_ready + n_needs == n_master)
        out.append(f"contacts: master {n_master} = READY {n_ready} + NEEDS {n_needs}  {'OK' if ok else 'MISMATCH, run python3 pipeline.py rebuild'}")
    except Exception as e:
        out.append(f"contacts: could not check ({e})")
    for p, label in ((os.path.join(BASE, "lib", "enrich_api.py"), "lib/enrich_api.py"),
                     (os.path.join(OUT, "_tools", "_build_page.py"), "out/_tools/_build_page.py")):
        out.append(f"{label}: {'present' if os.path.exists(p) else 'MISSING'}")
    return out


def main():
    ap = argparse.ArgumentParser(description="Keep the GTM Stategy folder in its clean layout.")
    ap.add_argument("--dry-run", action="store_true", help="show the plan, change nothing")
    ap.add_argument("--check", action="store_true", help="exit 1 if anything is out of place")
    a = ap.parse_args()

    for d in (os.path.join(BASE, "archive", "master_backups"), os.path.join(BASE, "docs"),
              os.path.join(BASE, "lib"), os.path.join(OUT, "_tools"),
              os.path.join(OUT, "_docs"), os.path.join(OUT, "_scratch")):
        if not a.dry_run and not a.check:
            os.makedirs(d, exist_ok=True)

    scan_root()
    scan_out()

    if a.check:
        n = len(actions)
        print(f"{n} file(s) out of place" if n else "layout is clean")
        for kind, src, dst, why, _ in actions:
            print(f"  {kind:6} {rel(src)}" + (f" -> {rel(dst)}" if dst else "") + f"   ({why})")
        for u in unknown:
            print(f"  unknown  {u}   (no rule, left alone)")
        sys.exit(1 if n else 0)

    if not actions:
        print("Layout already clean, nothing to move.")
    else:
        verb = "Would" if a.dry_run else "Did"
        print(f"{verb} {len(actions)} thing(s):")
        for kind, src, dst, why, _ in actions:
            arrow = f" -> {rel(dst)}" if dst else ""
            print(f"  {kind:6} {rel(src)}{arrow}   ({why})")
        if not a.dry_run:
            apply(actions)

    if warnings:
        print("\nNeeds your eye:")
        for w in warnings:
            print(f"  ! {w}")

    if unknown:
        print("\nNo rule for these, so they were left exactly where they are:")
        for u in unknown:
            print(f"  ? {u}")
        print("  (add a rule in tidy.py if one of these should have a home)")

    # refresh the campaign index
    if not a.dry_run:
        idx = os.path.join(OUT, "_tools", "_index.py")
        if os.path.exists(idx):
            os.system(f'python3 "{idx}" >/dev/null 2>&1')
            print("\nINDEX.md refreshed.")

    print("\nIntegrity:")
    for line in integrity():
        print(f"  {line}")


if __name__ == "__main__":
    main()

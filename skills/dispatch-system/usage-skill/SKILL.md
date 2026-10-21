---
name: dispatch
description: Track and work dispatched jobs in a date-organized `.ai/dispatch/` registry where each job's state is a yaml block in its own file. Use to pick the next job, read a job, claim it, create a job, change its status/labels, mark it done, show the honest board, resolve audit gaps, or tidy the folder. Triggers on: create a dispatch job, set a job status, mark a job done, show the dispatch board, what should I work on next, find a dispatch job, read a job brief, claim a job, audit the dispatch queue, organize the dispatch folder. NOT for writing a job's verdict prose (that goes in the job's own ## Verdict section).
---

# The dispatch job-state skill

You operate a **folder-is-the-registry** job tracker. Each job is `<dispatch>/<YYYY-MM>/<JOB_ID>.md`
with a ` ```yaml ` state block at its top. The folder (recursively, across date-buckets) IS the
registry; the generated views are projections. Full protocol: `.ai/dispatch/CLAUDE.md`.

`<cmd>` = `{{CMD}}` — run from the repo root. Positional arguments, no quoting rules.
`<cmd>help` lists every command; `<cmd>doctor` checks the install. Never call the Python tool directly.

## The model you enforce
- **One job = one file with one yaml state block.** That block is the ONLY state edit surface.
- **`created_at` is canonical** — stamped once, never changed; it picks the job's date-bucket.
- **`status: done` needs `evidence:`** — artifact paths checked to exist on disk — plus a `## Verdict`.
- **State edits go through `<cmd>set`, never a hand-regex** — it validates the transition, round-trips
  through yaml, and reverts if the edit would corrupt the block.

## Working loop
```
<cmd>next                                  # ranked pickable jobs (unmet prerequisites excluded)
<cmd>next --category fix --priority P1 --limit 5      # any filter combination
<cmd>find WORD --status blocked            # search ids + brief text; filters: --status --category --priority --owner
<cmd>read JOB_ID                           # gate summary + the whole brief
<cmd>read JOB_ID --section Verdict         # one `## ` section (prefix match)
<cmd>where JOB_ID                          # repo-relative path of the brief
<cmd>claim JOB_ID your-agent-name          # owner, then status active (each step validated)
... do the work, tick acceptance boxes only with proof, write the job's own ## Verdict ...
<cmd>set JOB_ID evidence "a.json,b.md"     # proof paths (must exist)
<cmd>set JOB_ID results_ref ".ai/dispatch/<bucket>/JOB_ID.md#verdict"
<cmd>set JOB_ID status done
```
Pick from `next`, not by scanning the folder. Never take another agent's active job.

## CREATE / CHANGE
```
<cmd>new JOB_ID                            # uppercase letters/digits/underscores; fills today's bucket
<cmd>set JOB_ID status blocked             # ready | active | blocked | done | dead
<cmd>set JOB_ID depends_on "[OTHER_JOB]"   # gates; unknown ids and cycles are rejected
<cmd>set JOB_ID category research          # research|fix|build|ops|charter
<cmd>set JOB_ID priority P1                # P0|P1|P2|P3
```
Fill the brief after `new` (Goal / Task / Done when). Do NOT hand-write a yaml block.

## BOARD and gaps
```
<cmd>audit                                 # honest queue + gaps, each with its own fix command
<cmd>verify                                # dependency graph + audit (run at handoff)
```
- `MISSING_STATE` → `<cmd>set J status <s>` (or `new` if brand new).
- `CLAIMED_DONE_NO_PROOF` → fix the `evidence:` path, or set status back.
- `VERDICT_NO_STATUS` → a `## Verdict` exists but status isn't terminal → `set J status done`.
- `STALE_<n>d` → an `active` job untouched >14d → finish / block / kill it.
- `STALE_BLOCKED` → every prerequisite is done → `set J status ready` after reviewing.

## TIDY and verify the tool
```
<cmd>organize     # move files into their created_at bucket (git-mv aware, idempotent)
<cmd>selftest     # the tool's own teeth + any scripts/dispatch/test_*.py
<cmd>doctor       # environment, hook, Stop hook, package scripts
```

## Guardrails
- A job's VERDICT prose goes in its own `## Verdict` section with `results_ref:` pointing at it —
  NOT in a shared log and NOT in the yaml block.
- Never hand-edit a generated view or a yaml block. Never change `created_at`.
- Code must not build `DISPATCH_DIR / f"{id}.md"`; use `<cmd>where` or `dispatch_state.find_job(id)`.
- A file in the dispatch tree that is not a job goes in `.dispatch_not_a_job`.

# dispatch-system — portable job-state tracker (v2)

A drop-in **job registry** where the folder IS the source of truth. Each job is a markdown file with a
small ` ```yaml ` state block at its top; the tool scans them into generated views, detects gaps
structurally, validates every state change, and keeps everything honest. Jobs are bucketed by canonical
`created_at` (`<dispatch>/YYYY-MM/<JOB>.md`) so the registry stays navigable at hundreds of jobs.

```
node install.mjs <target-project>     # install or upgrade; idempotent; verifies itself
node tests/e2e.mjs                    # regression suite for the installer + launcher
```

## Shape
- **store** — `<dispatch>/<bucket>/<JOB_ID>.md`, yaml block = the only edit surface.
- **projection** — `_DISPATCH_STATE.md` (diffable) + `_dispatch.parquet` (query), regenerated.
- **guard** — `validate_queue.py` checks every `set`/`claim`; warn-only git + Claude Stop hooks re-render.
- **entry point** — `scripts/dispatch.mjs`, exposed as `pnpm dispatch:<command>` (or
  `node scripts/dispatch.mjs <command>`). Agents never call Python or PowerShell directly.

## Layout of this skill
```
install.mjs              one-shot installer/upgrader
SKILL.md                 agent instructions: install, verify, report
tool/dispatch_state.py   engine (skill-owned, overwritten on upgrade)
tool/dispatch.mjs        launcher (skill-owned): lock, python discovery, validation hook, doctor
tool/validate_queue.py   transition + graph rules (project-owned after install; extend it)
usage-skill/SKILL.md     the `dispatch` skill installed into the target's .claude/skills
templates/               protocol doc, sidecar, AGENTS pointer, pyproject, Stop-hook settings
tests/e2e.mjs            end-to-end tests
```

## Commands (`<p>` = `pnpm dispatch:` or `node scripts/dispatch.mjs `)
```
<p>next [--category C] [--priority P] [--owner O] [--text T] [--limit N]   ranked pickable jobs
<p>find [TEXT] [--status S] [--category C] [--priority P] [--owner O]      list matching jobs
<p>read JOB [--section NAME]      gate summary + brief, or one `## ` section
<p>where JOB                      repo-relative path of the brief (any bucket)
<p>claim JOB OWNER                owner, then status active (each step validated)
<p>set JOB FIELD VALUE            the only sanctioned state edit
<p>new JOB_ID                     stub with canonical created_at in today's bucket
<p>audit | verify                 board + gaps | graph validation + board
<p>organize | render | migrate    bucket files | rewrite views | seed state blocks
<p>selftest | doctor | setup      engine + project tests | check install | create .venv
<p>install-git-hook | stop-hook   warn-only hook management
```

## What changed from v1 (merged from the tokens_ingest and strap deployments)
- **One launcher** instead of per-project script strings; one lock with wait + stale-lock recovery;
  works on Windows, macOS and Linux; `doctor` verifies hook, Stop hook, scripts and Python in one call.
- **Agent ergonomics** (strap): `next` filters, `find`, `read --section`, `claim`.
- **Path helpers** (tokens_ingest): `where`, `find_job`/`job_path`, `week` buckets, `dispatch_dir` parameters.
- **Validated transitions**: unmet prerequisites, ownerless `active`, owner takeover, done-without-proof,
  unknown dependencies and cycles are rejected before the yaml is touched.
- **Safer defaults**: a `dead` prerequisite no longer satisfies a gate (`DISPATCH_DEAD_SATISFIES=1` restores it);
  hooks stage nothing unless installed with `--stage-views`; the old evidence "force-add" rescue and the
  project-specific `strategy:doctor` hook block were removed (project-specific; the rescue force-added
  gitignored files and only understood the flat layout).
- **Fixes**: rendering an empty queue crashed; fix-hints now print the real command prefix.

## Gaps it detects
`MISSING_STATE` · `CLAIMED_DONE_NO_PROOF` · `DONE_NO_EVIDENCE` · `VERDICT_NO_STATUS` · `STALE_BLOCKED` ·
`BLOCKED_NO_GATE` · `STALE_<n>d` · `BAD_STATUS|CATEGORY|PRIORITY|CADENCE`.

## Not included on purpose
`tokens_ingest`'s `rewrite_refs.py` / `repair_results_ref_anchors.py` (one-off path rewriting after a bulk
re-bucket), `programme:*`, `notes:*`, `loop:*`, `pnpm cmds`: project-specific. Add `rewrite_refs.py` to a project
when you re-bucket jobs that other documents link to by path.

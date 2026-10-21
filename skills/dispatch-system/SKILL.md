---
name: dispatch-system
description: Install, upgrade or repair the portable dispatch job tracker in a project, in one command. Use when the owner wants honest machine-tracked job state in ANOTHER project (or to upgrade/re-scaffold an existing one) — folder-is-the-registry with yaml state blocks, date-bucketed folders, validated state transitions, a single `pnpm dispatch:<command>` launcher (next with filters, find, read, where, claim, set, new, audit, verify), generated views, warn-only git hook and Claude Stop hook. Run `node install.mjs <target>`; it is idempotent and self-verifying.
---

# Install the dispatch system (one command)

```
node <this-skill-dir>/install.mjs <target-project-dir>        # default target: current directory
```
Flags: `--bucket year|month|week|day` (default month) · `--stage-views` (hook may `git add` the markdown
view; default stages nothing) · `--no-hook` · `--no-claude` (skip `.claude/settings.json`) ·
`--refresh-docs` (overwrite project-owned docs with the latest templates) · `--dry-run`.

Do not hand-copy files. The installer is the contract; it is safe to re-run at any time (= upgrade).

## What it does (so you can explain and verify it)
1. **Skill-owned, overwritten each run** — `scripts/dispatch/dispatch_state.py` (engine) and
   `scripts/dispatch.mjs` (launcher: one lock for mutating commands, Python discovery, transition
   validation, `doctor`).
2. **Project-owned, created only if absent** — `scripts/dispatch/validate_queue.py` (transition + graph
   rules: extend it with project policy), `.ai/dispatch/CLAUDE.md` (protocol), `.ai/dispatch/.dispatch_not_a_job`,
   `.claude/skills/dispatch/SKILL.md` (usage skill), an `AGENTS.md`/`CLAUDE.md` pointer section.
   Tests: any `scripts/dispatch/test_*.py` is run by `selftest`.
3. **Command surface** — merges `dispatch:*` scripts into `package.json` (keeps customised ones, replaces
   legacy direct-python wrappers). Prefix is `pnpm dispatch:` when the project uses/has pnpm (adds
   `packageManager` if needed), else `node scripts/dispatch.mjs `; fix-hints print that prefix.
4. **Python env** — reuses any interpreter that already imports pyyaml/pandas/pyarrow (`DISPATCH_PYTHON`,
   `.venv`, PATH); otherwise `uv sync` against `pyproject.toml` (created if absent) or venv + pip.
   If that fails the installer finishes everything else and exits 2 with the exact command to run.
5. **Existing jobs** — bare `*.md` job files get state blocks (`migrate`) and are bucketed by `created_at`
   (`organize`). Migration infers status from prose and is noisy: the installer exits 2 and tells you to
   spot-check; fix wrong rows with `set`, never by editing yaml.
6. **Hooks** — warn-only git pre-commit block (never blocks, stages nothing by default) and a Claude
   `Stop` hook running `stop-hook` (fail-open). `.gitignore` gets the parquet, `.local/`, `.venv/`.
7. **Verification** — renders views, runs `selftest`, `doctor`, `audit`.

Exit codes: **0** installed and verified · **1** a step failed (read the message) · **2** installed but
needs owner action (printed under `OWNER ACTION NEEDED`).

## Report back
State: command prefix, jobs tracked, buckets created, status counts, remaining audit gaps, anything under
`OWNER ACTION NEEDED`. Do not claim done if `doctor` fails or the audit still shows `unknown`/`BAD_STATUS`.

## Daily use (what agents get)
`<prefix>next [--category C --priority P --owner O --text T --limit N]` · `find TEXT [--status S ...]` ·
`read JOB [--section NAME]` · `where JOB` · `claim JOB OWNER` · `set JOB FIELD VALUE` · `new JOB_ID` ·
`audit` · `verify` · `organize` · `render` · `selftest` · `doctor` · `setup` · `help`.
Details live in the installed `.ai/dispatch/CLAUDE.md` and `.claude/skills/dispatch/SKILL.md`.

## Policy knobs (environment)
`DISPATCH_DEAD_SATISFIES=1` (a `dead` prerequisite satisfies a gate; default only `done` does) ·
`DISPATCH_BUCKET` · `DISPATCH_DIR` · `DISPATCH_PYTHON` · `DISPATCH_CMD`.

## Non-negotiables (carry into the target)
- `created_at` is canonical: seeded once, never re-derived; it picks the bucket.
- Never hand-regex a yaml block or edit a generated view; use `set`. Hooks are warn-only.
- A job's verdict prose lives in its own `## Verdict`; `done` needs existing `evidence:` files, a verdict,
  `results_ref`, and no unchecked acceptance boxes (enforced in `validate_queue.py`).
- Code must not build `DISPATCH_DIR / f"{id}.md"`: use `where` or `dispatch_state.find_job(id)`.

## Verifying the skill itself
`node tests/e2e.mjs` — installs into throwaway repos (fresh and legacy-flat) and drives the whole workflow,
including rejected transitions and idempotent re-install.

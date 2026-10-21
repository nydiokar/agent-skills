## Dispatch queue

Job state is machine-tracked in `.ai/dispatch/` (protocol: `.ai/dispatch/CLAUDE.md`). Run the queue only
through `{{CMD}}<command>` from the repo root: `next` (filters `--category --priority --owner --text --limit`),
`find`, `read JOB [--section NAME]`, `where`, `claim JOB OWNER`, `set JOB FIELD VALUE`, `new`, `audit`,
`verify`; `{{CMD}}help` lists all. Never hand-edit a job's yaml block or the generated views. Before marking
a job `done`: tick acceptance boxes with proof, write its `## Verdict`, set `evidence` and `results_ref`.
Run `{{CMD}}verify` at handoff.

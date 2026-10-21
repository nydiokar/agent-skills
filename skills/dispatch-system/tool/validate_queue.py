"""Dependency graph and state-transition checks for the dispatch queue.

Project-owned after install: extend `check_transition` / `validate` with project rules (required
brief sections, milestone burndowns). The launcher calls `--transition JOB FIELD VALUE` before every
`set`/`claim`, and no arguments for `verify`.
"""

from __future__ import annotations

import argparse
import re

import yaml

import dispatch_state as dispatch

EDITABLE_FIELDS: set[str] = {
    "status", "owner", "depends_on", "results_ref", "evidence",
    "category", "priority", "cadence", "hours_spent", "feature_family",
}
OWNER_GATE_PREFIX: str = "owner-go:"
UNCHECKED_BOX: re.Pattern[str] = re.compile(r"(?m)^- \[ \]")


def dependency_errors(graph: dict[str, list[str]]) -> list[str]:
    """Cycles and unknown prerequisites. `owner-go:` entries are literal owner gates, not job ids."""
    errors: list[str] = []
    visited: set[str] = set()
    visiting: set[str] = set()

    def visit(job_id: str) -> None:
        if job_id in visiting:
            errors.append(f"Dependency cycle at {job_id}")
            return
        if job_id in visited:
            return
        visiting.add(job_id)
        for dependency in graph[job_id]:
            if dependency in graph:
                visit(dependency)
            elif not dependency.startswith(OWNER_GATE_PREFIX):
                errors.append(f"{job_id}: unknown dependency {dependency}")
        visiting.remove(job_id)
        visited.add(job_id)

    for job_id in graph:
        visit(job_id)
    return errors


def own_verdict_ref(job: dispatch.JobState) -> str:
    return f"{dispatch.DISPATCH_DIR.relative_to(dispatch.REPO_ROOT).as_posix()}/{job.file}#verdict"


def missing_evidence(job: dispatch.JobState) -> bool:
    return not job.evidence or any(not (dispatch.REPO_ROOT / path).is_file() for path in job.evidence)


def done_errors(job: dispatch.JobState) -> list[str]:
    """Everything a job must have before it may be `done`."""
    errors: list[str] = []
    brief: str = (dispatch.DISPATCH_DIR / job.file).read_text(encoding="utf-8")
    if missing_evidence(job):
        errors.append("Done requires existing evidence files (not directories)")
    if not dispatch._has_verdict_heading(dispatch.DISPATCH_DIR / job.file):
        errors.append("Done requires a written ## Verdict")
    if not job.results_ref:
        errors.append("Done requires results_ref pointing to the verdict")
    elif job.results_ref != own_verdict_ref(job):
        errors.append(f"results_ref must be {own_verdict_ref(job)}")
    if UNCHECKED_BOX.search(brief):
        errors.append("Done requires every acceptance checkbox to be resolved")
    return errors


def validate(jobs: list[dispatch.JobState]) -> list[str]:
    """Whole-queue invariants checked by `verify`. Graph integrity only: legacy jobs predate the
    transition rules, so owner/proof requirements are enforced on change (`check_transition`)."""
    errors: list[str] = []
    ids: list[str] = [job.job_id for job in jobs]
    if len(set(ids)) != len(ids):
        errors.append("Duplicate job IDs")
    errors.extend(dependency_errors({job.job_id: job.depends_on for job in jobs}))
    status_map: dict[str, str] = {job.job_id: job.status for job in jobs}
    for job in jobs:
        gates: list[str] = dispatch._unsatisfied_blockers(job, status_map)
        if job.status == "done" and gates:
            errors.append(f"{job.job_id}: done with unmet gates {gates}")
    return errors


def check_transition(jobs: list[dispatch.JobState], job_id: str, field: str, value: str) -> list[str]:
    lookup: dict[str, dispatch.JobState] = {job.job_id: job for job in jobs}
    if job_id not in lookup:
        return [f"Unknown job {job_id}"]
    if field not in EDITABLE_FIELDS:
        return [f"Immutable or unknown field {field}"]
    job: dispatch.JobState = lookup[job_id]
    errors: list[str] = []
    vocabulary: dict[str, set[str]] = {
        "category": dispatch.VALID_CATEGORY,
        "priority": dispatch.VALID_PRIORITY,
        "cadence": dispatch.VALID_CADENCE,
    }
    if field in vocabulary and value not in vocabulary[field]:
        errors.append(f"Invalid {field}: {value}")
    if field == "owner" and job.status == "active" and job.owner and value != job.owner:
        errors.append("Cannot take another owner's active job; coordinate an explicit handoff first")
    if field == "status":
        if value not in dispatch.VALID_STATUS:
            return [f"Invalid status {value}"]
        if value in {"active", "done"}:
            gates: list[str] = dispatch._unsatisfied_blockers(job, {item.job_id: item.status for item in jobs})
            if gates:
                errors.append(f"Unmet prerequisites: {gates}")
        if value == "active" and not job.owner:
            errors.append("Set owner before marking active")
        if value == "done":
            errors.extend(done_errors(job))
    if field == "depends_on":
        try:
            dependencies: list[str] = dispatch._as_list(yaml.safe_load(value))
        except yaml.YAMLError:
            return ["Dependency value is not valid YAML"]
        for dependency in dependencies:
            if dependency == job_id:
                errors.append("A job cannot depend on itself")
            elif dependency not in lookup and not dependency.startswith(OWNER_GATE_PREFIX):
                errors.append(f"Unknown dependency {dependency}")
        errors.extend(dependency_errors({
            item.job_id: dependencies if item.job_id == job_id else item.depends_on for item in jobs
        }))
        removed_gate: bool = any(d.startswith(OWNER_GATE_PREFIX) for d in job.depends_on if d not in dependencies)
        if removed_gate and (not job.evidence or not dispatch._has_verdict_heading(dispatch.DISPATCH_DIR / job.file)):
            errors.append("Removing an owner gate requires approval evidence and a written verdict; never infer approval")
    return errors


def main() -> int:
    parser: argparse.ArgumentParser = argparse.ArgumentParser()
    parser.add_argument("--transition", nargs=3, metavar=("JOB", "FIELD", "VALUE"))
    arguments: argparse.Namespace = parser.parse_args()
    jobs: list[dispatch.JobState] = dispatch.scan()
    errors: list[str] = check_transition(jobs, *arguments.transition) if arguments.transition else validate(jobs)
    for error in errors:
        print(error)
    if not errors and not arguments.transition:
        print(f"Dispatch checks passed ({len(jobs)} jobs).")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())

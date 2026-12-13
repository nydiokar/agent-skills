---
name: skill-name-here
description: REPLACE ME. One or two sentences describing exactly WHEN to use this skill and the trigger phrases a user would say. Agents reads this to decide when to invoke the skill — write it for discovery, not as a summary. Example "Use when the user wants to X; triggers on: do X, set up X, fix the X." Third-person description of what this does and when to use it. Include key terms and triggers. Maximum 1024 characters.
version: 1.0.0
author: Nydiokar
license: MIT
tags: [Tag One, Tag Two, Tag Three]
dependencies: [package1>=1.0.0, package2>=2.0.0]
---


# <Skill title> — <one-line what it does>

> Copy this directory to `skills/<your-skill>/`, rename, and replace everything.
> The frontmatter `name:` above MUST equal your skill's directory name, or the selftest fails.

## When to use
Describe the situation this skill is for. Be concrete.

## What it does
The actual instructions the agent follows. Numbered steps are good.

1. ...
2. ...
3. Verify, then report.

## Guardrails
- Non-negotiables, failure modes, when to STOP and ask the owner.

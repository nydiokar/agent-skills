#!/usr/bin/env node
// End-to-end check of the installer + launcher in throwaway git repos.
//   node tests/e2e.mjs            (needs node, git, and Python with pyyaml/pandas/pyarrow:
//                                  set DISPATCH_PYTHON, or let the installer create .venv)
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const installer = join(skillDir, 'install.mjs');
let failures = 0;

function check(name, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${condition ? '' : `\n      ${detail}`}`);
  if (!condition) failures += 1;
}

function exec(cwd, file, args) {
  const result = spawnSync(file, args, { cwd, encoding: 'utf8', windowsHide: true });
  return { code: result.status ?? 1, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

const install = (cwd, extra = []) => exec(cwd, 'node', [installer, '.', ...extra]);
const dispatch = (cwd, ...args) => exec(cwd, 'node', [join(cwd, 'scripts', 'dispatch.mjs'), ...args]);

function newRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'dispatch-e2e-'));
  exec(dir, 'git', ['init', '-q', '.']);
  return dir;
}

// ── scenario 1: greenfield project ─────────────────────────────────────────────────────────────
const fresh = newRepo();
let result = install(fresh);
check('fresh install exits 0', result.code === 0, result.out.slice(-600));
check('launcher, tool, protocol doc, Stop hook exist',
  ['scripts/dispatch.mjs', 'scripts/dispatch/dispatch_state.py', '.ai/dispatch/CLAUDE.md', '.claude/settings.json']
    .every((f) => existsSync(join(fresh, f))));
check('git hook installed', existsSync(join(fresh, '.git/hooks/pre-commit')));

check('new job', dispatch(fresh, 'new', 'ALPHA').code === 0);
check('new rejects lowercase id', dispatch(fresh, 'new', 'alpha').code !== 0);
check('set category', dispatch(fresh, 'set', 'ALPHA', 'category', 'fix').code === 0);
check('set rejects bad priority', dispatch(fresh, 'set', 'ALPHA', 'priority', 'URGENT').code !== 0);
check('active without owner rejected', dispatch(fresh, 'set', 'ALPHA', 'status', 'active').code !== 0);
check('claim sets owner and active', dispatch(fresh, 'claim', 'ALPHA', 'agent-a').code === 0);
check('another owner cannot take an active job', dispatch(fresh, 'set', 'ALPHA', 'owner', 'agent-b').code !== 0);
check('done without proof rejected', dispatch(fresh, 'set', 'ALPHA', 'status', 'done').code !== 0);

dispatch(fresh, 'new', 'BETA');
check('depends_on cycle rejected', (dispatch(fresh, 'set', 'BETA', 'depends_on', '[ALPHA]'), dispatch(fresh, 'set', 'ALPHA', 'depends_on', '[BETA]').code !== 0));
check('unknown dependency rejected', dispatch(fresh, 'set', 'BETA', 'depends_on', '[NOPE]').code !== 0);

result = dispatch(fresh, 'next', '--category', 'fix');
check('next filter lists ALPHA', result.code === 0 && result.out.includes('ALPHA') && !result.out.includes('BETA  '), result.out);
result = dispatch(fresh, 'find', 'alpha', '--status', 'active');
check('find by text and status', result.out.includes('ALPHA') && result.out.includes('1 of 2'), result.out);
result = dispatch(fresh, 'read', 'ALPHA', '--section', 'Task');
check('read one section', result.code === 0 && result.out.includes('## Task') && !result.out.includes('## Done when'), result.out);
check('where prints bucketed path', /\.ai\/dispatch\/[^/]+\/ALPHA\.md/.test(dispatch(fresh, 'where', 'ALPHA').out));
check('read unknown job fails', dispatch(fresh, 'read', 'NOPE').code !== 0);

const proof = join(fresh, 'proof.txt');
writeFileSync(proof, 'ok\n');
const alphaPath = dispatch(fresh, 'where', 'ALPHA').out.trim();
const alphaFile = join(fresh, alphaPath);
writeFileSync(alphaFile, `${readFileSync(alphaFile, 'utf8')}\n## Verdict\n\nPassed.\n`);
check('set evidence', dispatch(fresh, 'set', 'ALPHA', 'evidence', 'proof.txt').code === 0);
check('set results_ref', dispatch(fresh, 'set', 'ALPHA', 'results_ref', `${alphaPath}#verdict`).code === 0);
check('done with proof and verdict accepted', dispatch(fresh, 'set', 'ALPHA', 'status', 'done').code === 0);
check('verify passes', dispatch(fresh, 'verify').code === 0);
check('doctor healthy', dispatch(fresh, 'doctor').code === 0);

result = install(fresh);
check('second install exits 0 and rewrites nothing', result.code === 0 && !/^\s+wrote /m.test(result.out), result.out.slice(-900));

// ── scenario 2: legacy flat jobs + custom scripts ──────────────────────────────────────────────
const legacy = newRepo();
mkdirSync(join(legacy, '.ai', 'dispatch'), { recursive: true });
writeFileSync(join(legacy, '.ai/dispatch/OLD_A.md'), '# Old A\n\nStatus: DONE.\n');
writeFileSync(join(legacy, '.ai/dispatch/OLD_B.md'), '# Old B\n\nTODO.\n');
writeFileSync(join(legacy, 'package.json'), JSON.stringify({ name: 'legacy', scripts: { 'dispatch:next': 'custom', 'dispatch:audit': 'python scripts/dispatch/dispatch_state.py --audit' } }));
result = install(legacy);
check('legacy install flags the spot-check (exit 2) but completes', result.code === 2 && /SPOT-CHECK/.test(result.out), result.out.slice(-600));
check('flat jobs moved into a bucket', !existsSync(join(legacy, '.ai/dispatch/OLD_A.md')) && /\.ai\/dispatch\/[^/]+\/OLD_A\.md/.test(dispatch(legacy, 'where', 'OLD_A').out));
const scripts = JSON.parse(readFileSync(join(legacy, 'package.json'), 'utf8')).scripts;
check('custom script kept, legacy python wrapper replaced',
  scripts['dispatch:next'] === 'custom' && scripts['dispatch:audit'] === 'node scripts/dispatch.mjs audit');
result = install(legacy);
check('legacy re-install is a no-op (exit 0)', result.code === 0, result.out.slice(-600));

for (const dir of [fresh, legacy]) rmSync(dir, { recursive: true, force: true });
console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);

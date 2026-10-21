#!/usr/bin/env node
// One-shot, idempotent installer for the dispatch-system skill.
//   node <skill>/install.mjs [target-dir] [--bucket year|month|week|day] [--stage-views]
//                            [--no-hook] [--no-claude] [--refresh-docs] [--dry-run]
// Skill-owned files (tool, launcher) are overwritten on every run = upgrade. Project-owned files
// (protocol doc, validate_queue.py, usage skill, pointer, .dispatch_not_a_job) are created only when
// absent, unless --refresh-docs. Exit 0 = installed and verified, 1 = a step failed, 2 = needs owner action.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillDir = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name) => { const i = argv.indexOf(name); return i === -1 ? undefined : argv[i + 1]; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !['--bucket'].includes(argv[i - 1]));
const target = resolve(positional[0] ?? process.cwd());
const dryRun = flag('--dry-run');
const refreshDocs = flag('--refresh-docs');
const bucket = option('--bucket');

if (bucket && !['year', 'month', 'week', 'day'].includes(bucket)) {
  console.error('--bucket must be year|month|week|day');
  process.exit(1);
}
if (!existsSync(target)) {
  console.error(`Target does not exist: ${target}`);
  process.exit(1);
}

const report = [];
const pending = [];
const note = (status, what) => { report.push(`  ${status.padEnd(9)} ${what}`); };
const rel = (p) => relative(target, p).split('\\').join('/');
const read = (p) => readFileSync(p, 'utf8');
const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

function write(path, content, label) {
  if (!dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  note(dryRun ? 'would' : 'wrote', label ?? rel(path));
}

function installOwned(from, to) {
  const next = read(from);
  if (existsSync(to) && read(to) === next) return note('current', rel(to));
  write(to, next, `${rel(to)} ${existsSync(to) ? '(upgraded)' : ''}`.trim());
}

function installProject(from, to, render = (s) => s) {
  const next = render(read(from));
  if (!existsSync(to)) return write(to, next);
  if (refreshDocs && read(to) !== next) return write(to, next, `${rel(to)} (refreshed)`);
  note('kept', `${rel(to)} (project-owned)`);
}

function run(file, args, { allowFail = false, quiet = false } = {}) {
  if (dryRun) { note('would run', `${file} ${args.join(' ')}`); return { status: 0 }; }
  const result = spawnSync(file, args, { cwd: target, encoding: 'utf8', windowsHide: true, shell: false });
  if (!quiet && result.stdout) process.stdout.write(result.stdout.split('\n').map((l) => `    | ${l}`).join('\n') + '\n');
  if (!quiet && result.stderr) process.stderr.write(result.stderr.split('\n').map((l) => `    ! ${l}`).join('\n') + '\n');
  if (result.error || (result.status !== 0 && !allowFail)) {
    throw new Error(`${file} ${args.join(' ')} failed (${result.error?.message ?? `exit ${result.status}`})`);
  }
  return result;
}

const hasCommand = (cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8', windowsHide: true }).status === 0;

// ── package manager and command prefix ─────────────────────────────────────────────────────────
const pkgPath = join(target, 'package.json');
const pkg = existsSync(pkgPath) ? JSON.parse(read(pkgPath)) : null;
const otherLock = existsSync(join(target, 'package-lock.json')) || existsSync(join(target, 'yarn.lock'));
const pnpmPinned = existsSync(join(target, 'pnpm-lock.yaml')) || String(pkg?.packageManager ?? '').startsWith('pnpm');
const usePnpm = pnpmPinned || (!otherLock && !pkg?.packageManager && hasCommand('pnpm'));
const cmdPrefix = usePnpm ? 'pnpm dispatch:' : 'node scripts/dispatch.mjs ';
const renderCmd = (text) => text.replaceAll('{{CMD}}', cmdPrefix);
const launcher = join(target, 'scripts', 'dispatch.mjs');

function mergePackageJson() {
  const scripts = {
    dispatch: 'node scripts/dispatch.mjs',
    ...Object.fromEntries(
      ['help', 'next', 'find', 'read', 'where', 'claim', 'set', 'new', 'audit', 'verify', 'render', 'organize',
        'selftest', 'install-git-hook', 'stop-hook', 'doctor', 'setup'].map((c) => [`dispatch:${c}`, `node scripts/dispatch.mjs ${c}`]),
    ),
  };
  const next = pkg ?? { name: 'workspace', private: true, type: 'module' };
  next.scripts ??= {};
  const kept = [];
  for (const [name, value] of Object.entries(scripts)) {
    const current = next.scripts[name];
    // Replace missing entries and legacy direct-python wrappers; keep anything the project customised.
    if (current === undefined || /dispatch_state\.py/.test(current)) next.scripts[name] = value;
    else if (current !== value) kept.push(name);
  }
  if (usePnpm && !next.packageManager && !pnpmPinned) {
    const version = spawnSync('pnpm', ['--version'], { encoding: 'utf8', windowsHide: true }).stdout.trim();
    if (version) next.packageManager = `pnpm@${version}`;
  }
  const original = pkg ? read(pkgPath) : '';
  const eol = original ? eolOf(original) : '\n';
  const text = JSON.stringify(next, null, 2).replace(/\n/g, eol) + eol;
  if (text === original) note('current', 'package.json dispatch:* scripts');
  else write(pkgPath, text, 'package.json (dispatch:* scripts merged)');
  if (kept.length) note('kept', `custom package.json scripts: ${kept.join(', ')}`);
}

function mergeClaudeSettings() {
  const path = join(target, '.claude', 'settings.json');
  const original = existsSync(path) ? read(path) : '';
  const settings = original ? JSON.parse(original) : {};
  settings.hooks ??= {};
  settings.hooks.Stop ??= [];
  if (JSON.stringify(settings.hooks.Stop).includes('dispatch.mjs')) return note('current', '.claude/settings.json Stop hook');
  settings.hooks.Stop.push(JSON.parse(read(join(skillDir, 'templates', 'claude-settings.json'))).hooks.Stop[0]);
  const eol = original ? eolOf(original) : '\n';
  write(path, JSON.stringify(settings, null, 2).replace(/\n/g, eol) + eol, '.claude/settings.json (Stop hook added)');
}

function ensureGitignore() {
  const path = join(target, '.gitignore');
  const original = existsSync(path) ? read(path) : '';
  const wanted = ['.ai/dispatch/_dispatch.parquet', '.local/', '.venv/', '__pycache__/'];
  const lines = new Set(original.split(/\r?\n/).map((l) => l.trim()));
  const missing = wanted.filter((w) => !lines.has(w) && !lines.has(`/${w}`));
  if (!missing.length) return note('current', '.gitignore entries');
  const eol = original ? eolOf(original) : '\n';
  const prefix = original && !original.endsWith('\n') ? eol : '';
  write(path, `${original}${prefix}# dispatch-system${eol}${missing.join(eol)}${eol}`, `.gitignore (+${missing.join(', ')})`);
}

function addAgentsPointer() {
  const pointer = renderCmd(read(join(skillDir, 'templates', 'agents-pointer.md')));
  const path = ['AGENTS.md', 'CLAUDE.md'].map((n) => join(target, n)).find(existsSync) ?? join(target, 'AGENTS.md');
  const original = existsSync(path) ? read(path) : '';
  if (/## Dispatch queue/.test(original) || /dispatch:[a-z<]/.test(original)) return note('current', `${rel(path)} dispatch pointer`);
  const eol = original ? eolOf(original) : '\n';
  const joiner = original ? `${eol}${original.endsWith('\n') ? '' : eol}` : '';
  write(path, `${original}${joiner}${pointer.replace(/\n/g, eol)}`, `${rel(path)} (dispatch pointer appended)`);
}

/** Job-like markdown files with no yaml state block yet (the ones `migrate` must seed). */
function bareJobFiles(dispatchDir) {
  if (!existsSync(dispatchDir)) return 0;
  const skip = new Set(['CLAUDE.md', 'AGENTS.md', 'AGENT.md', 'README.md', 'DISPATCH_LOG.md', '_DISPATCH_STATE.md']);
  const sidecar = join(dispatchDir, '.dispatch_not_a_job');
  const excluded = new Set(existsSync(sidecar) ? read(sidecar).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : []);
  let count = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!['_archive', '__pycache__', '.git'].includes(entry.name)) walk(join(dir, entry.name));
      } else if (entry.name.endsWith('.md') && !skip.has(entry.name) && !excluded.has(entry.name)
        && !/^```yaml/m.test(read(join(dir, entry.name)))) {
        count += 1;
      }
    }
  };
  walk(dispatchDir);
  return count;
}

// ── main ───────────────────────────────────────────────────────────────────────────────────────
try {
  console.log(`dispatch-system install -> ${target}${dryRun ? '  (dry run)' : ''}`);
  const dispatchDir = join(target, '.ai', 'dispatch');
  const bareJobs = bareJobFiles(dispatchDir);

  installOwned(join(skillDir, 'tool', 'dispatch_state.py'), join(target, 'scripts', 'dispatch', 'dispatch_state.py'));
  installOwned(join(skillDir, 'tool', 'dispatch.mjs'), launcher);
  installProject(join(skillDir, 'tool', 'validate_queue.py'), join(target, 'scripts', 'dispatch', 'validate_queue.py'));
  installProject(join(skillDir, 'templates', 'CLAUDE.md'), join(dispatchDir, 'CLAUDE.md'), renderCmd);
  installProject(join(skillDir, 'templates', '.dispatch_not_a_job'), join(dispatchDir, '.dispatch_not_a_job'));
  installProject(join(skillDir, 'usage-skill', 'SKILL.md'), join(target, '.claude', 'skills', 'dispatch', 'SKILL.md'), renderCmd);
  mergePackageJson();
  ensureGitignore();
  if (!existsSync(join(target, 'pyproject.toml'))) {
    installProject(join(skillDir, 'templates', 'pyproject.dispatch.toml'), join(target, 'pyproject.toml'));
  }
  if (!flag('--no-claude')) mergeClaudeSettings();
  addAgentsPointer();

  // Python environment: reuse any interpreter that already has the deps, else create .venv.
  if (dryRun || run('node', [launcher, 'env-ok'], { allowFail: true, quiet: true }).status !== 0) {
    const setup = run('node', [launcher, 'setup'], { allowFail: true });
    if (setup.status !== 0) {
      pending.push('Python deps missing: run `uv add pyyaml pandas pyarrow` (or create .venv and pip install them), then re-run this installer.');
    } else note('ran', 'dispatch:setup (Python environment)');
  } else note('current', 'Python environment (pyyaml/pandas/pyarrow importable)');

  if (!pending.length) {
    const env = bucket ? { ...process.env, DISPATCH_BUCKET: bucket } : process.env;
    const runDispatch = (args, options) => {
      if (dryRun) { note('would run', `dispatch ${args.join(' ')}`); return { status: 0 }; }
      const result = spawnSync('node', [launcher, ...args], { cwd: target, encoding: 'utf8', windowsHide: true, env });
      if (!options?.quiet && result.stdout) process.stdout.write(result.stdout.split('\n').map((l) => `    | ${l}`).join('\n') + '\n');
      if (result.status !== 0 && !options?.allowFail) throw new Error(`dispatch ${args.join(' ')} failed:\n${result.stdout}${result.stderr}`);
      return result;
    };
    mkdirSync(dispatchDir, { recursive: true });
    if (bareJobs > 0) {
      note('found', `${bareJobs} job file(s) without a state block: migrating, then bucketing by created_at`);
      runDispatch(['migrate']);
      runDispatch(['organize']);
      pending.push('SPOT-CHECK the migrate output above: fix any `unknown`/wrong status via `set` (inference from prose is noisy).');
    }
    runDispatch(['render'], { quiet: true });
    if (!flag('--no-hook') && existsSync(join(target, '.git'))) {
      runDispatch(['install-git-hook', ...(flag('--stage-views') ? ['--stage-views'] : [])]);
    } else note('skipped', 'git hook (--no-hook or not a git repo)');
    note('check', 'selftest');
    runDispatch(['selftest'], { quiet: true });
    note('check', 'doctor');
    if (runDispatch(['doctor'], { allowFail: true }).status !== 0) pending.push('`doctor` reported problems above; fix them or re-run the installer.');
    runDispatch(['audit'], { allowFail: true }); // gaps in imported jobs are reported, not install failures
  }
} catch (error) {
  console.error(`\nINSTALL FAILED: ${error.message}`);
  console.log(report.join('\n'));
  process.exit(1);
}

console.log(`\ncommand prefix: ${cmdPrefix}   (try: ${cmdPrefix}help)`);
console.log(report.join('\n'));
if (pending.length) {
  console.log('\nOWNER ACTION NEEDED:');
  for (const item of pending) console.log(`  - ${item}`);
  process.exit(2);
}
console.log('\nDispatch installed and verified.');

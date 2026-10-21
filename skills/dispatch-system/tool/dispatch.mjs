#!/usr/bin/env node
// dispatch-system launcher: the ONE way agents run the queue (`pnpm dispatch:<command> [args]`).
// Skill-owned file: overwritten on upgrade. Project policy lives in scripts/dispatch/validate_queue.py
// (optional) and scripts/dispatch/test_*.py (optional); this launcher picks both up when present.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, closeSync, writeSync, readFileSync, unlinkSync, statSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const toolDir = join(root, 'scripts', 'dispatch');
const tool = join(toolDir, 'dispatch_state.py');
const checker = join(toolDir, 'validate_queue.py');
const lockPath = join(root, '.local', 'dispatch.lock');
const LOCK_WAIT_MS = 30_000;
const LOCK_STALE_MS = 10 * 60_000;
const PY_DEPS = ['pyyaml', 'pandas', 'pyarrow'];
const isWindows = process.platform === 'win32';

const USAGE = `dispatch commands (${'<prefix>'}<command>):
  next [--category C] [--priority P] [--owner O] [--text T] [--limit N]   ranked pickable jobs
  find [TEXT] [--status S] [--category C] [--priority P] [--owner O]      list matching jobs
  read JOB [--section NAME]                                               gate summary + brief (or one ## section)
  where JOB                                                               repo-relative path of the brief
  audit                                                                   queue board + gaps with fix hints
  verify                                                                  validate_queue (if present) + audit
  claim JOB OWNER                                                         set owner, then status active
  set JOB FIELD VALUE                                                     validated state change
  new JOB_ID                                                              create brief stub in today's bucket
  organize | render | migrate | selftest | install-git-hook | stop-hook   maintenance
  doctor                                                                  check the install end to end
  setup                                                                   create the Python environment`;

const READ_ONLY = new Set(['next', 'find', 'read', 'where', 'audit', 'verify', 'doctor', 'env-ok', 'help']);

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function commandPrefix() {
  if (process.env.DISPATCH_CMD) return process.env.DISPATCH_CMD;
  if (existsSync(join(root, 'pnpm-lock.yaml'))) return 'pnpm dispatch:';
  try {
    if (String(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).packageManager ?? '').startsWith('pnpm')) return 'pnpm dispatch:';
  } catch { /* no package.json */ }
  return 'node scripts/dispatch.mjs ';
}

function probe(file, args) {
  const result = spawnSync(file, args, { cwd: root, encoding: 'utf8', windowsHide: true });
  return result.error ? null : result;
}

function hasPythonDeps(file, prefixArgs = []) {
  const result = probe(file, [...prefixArgs, '-c', 'import yaml, pandas, pyarrow']);
  return result !== null && result.status === 0;
}

let cachedPython;
function findPython() {
  if (cachedPython !== undefined) return cachedPython;
  const candidates = [
    process.env.DISPATCH_PYTHON,
    join(root, '.venv', 'Scripts', 'python.exe'),
    join(root, '.venv', 'bin', 'python'),
  ].filter(Boolean);
  cachedPython = candidates.find((c) => existsSync(c)) ?? null;
  if (cachedPython === null) {
    for (const [file, prefix] of [['python3', []], ['python', []], ['py', ['-3']]]) {
      if (hasPythonDeps(file, prefix)) { cachedPython = file; break; }
    }
  }
  return cachedPython;
}

function run(file, args, extraEnv = {}) {
  const result = spawnSync(file, args, {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
    env: {
      ...process.env,
      PYTHONUTF8: '1',
      OPENBLAS_NUM_THREADS: '1',
      OMP_NUM_THREADS: '1',
      DISPATCH_CMD: commandPrefix(),
      ...extraEnv,
    },
  });
  if (result.error) fail(`Cannot start ${file}: ${result.error.message}`);
  return result.status ?? 1;
}

function py(script, args) {
  const python = findPython();
  if (python === null) fail(`Dispatch Python environment missing. Run: ${commandPrefix()}setup`);
  return run(python, [script, ...args]);
}

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function lockIsStale() {
  try {
    const pid = Number.parseInt(readFileSync(lockPath, 'utf8'), 10);
    if (Number.isInteger(pid) && !processAlive(pid)) return true;
    return Date.now() - statSync(lockPath).mtimeMs > LOCK_STALE_MS;
  } catch {
    return true;
  }
}

function acquireLock() {
  mkdirSync(dirname(lockPath), { recursive: true });
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      const fd = openSync(lockPath, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (lockIsStale()) {
        try { unlinkSync(lockPath); } catch { /* another process took it */ }
        continue;
      }
      if (Date.now() > deadline) fail(`Another dispatch command holds ${lockPath}. Retry after it finishes.`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    }
  }
}

function releaseLock() {
  try { unlinkSync(lockPath); } catch { /* already gone */ }
}

function need(args, count, usage) {
  if (args.length < count) fail(`Usage: ${commandPrefix()}${usage}`);
}

function checkTransition(job, field, value) {
  if (!existsSync(checker)) return 0;
  return py(checker, ['--transition', job, field, value]);
}

function setField(job, field, value) {
  if (checkTransition(job, field, value) !== 0) return fail('Dispatch state transition rejected.');
  return py(tool, ['--set', job, field, value]);
}

function runProjectTests() {
  if (!existsSync(toolDir)) return 0;
  for (const name of readdirSync(toolDir).filter((n) => /^test_.*\.py$/.test(n)).sort()) {
    if (py(join(toolDir, name), []) !== 0) return fail(`Project dispatch tests failed: ${name}`);
  }
  return 0;
}

function setupEnvironment() {
  const projectSetup = join(root, 'scripts', 'setup-dispatch.ps1');
  if (isWindows && existsSync(projectSetup)) {
    return run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', projectSetup]);
  }
  const hasUv = probe('uv', ['--version'])?.status === 0;
  if (hasUv && existsSync(join(root, 'pyproject.toml'))) return run('uv', ['sync']);
  const venvPython = isWindows ? join(root, '.venv', 'Scripts', 'python.exe') : join(root, '.venv', 'bin', 'python');
  if (!existsSync(venvPython)) {
    const code = hasUv ? run('uv', ['venv', '.venv']) : run(isWindows ? 'py' : 'python3', [...(isWindows ? ['-3'] : []), '-m', 'venv', '.venv']);
    if (code !== 0) return code;
  }
  return hasUv
    ? run('uv', ['pip', 'install', '--python', venvPython, ...PY_DEPS])
    : run(venvPython, ['-m', 'pip', 'install', ...PY_DEPS]);
}

function doctor() {
  const prefix = commandPrefix();
  const problems = [];
  const ok = (label) => console.log(`  ok    ${label}`);
  const bad = (label, fix) => { console.log(`  FAIL  ${label}  -> ${fix}`); problems.push(label); };
  existsSync(tool) ? ok('tool scripts/dispatch/dispatch_state.py') : bad('tool missing', 're-run the dispatch-system installer');
  const python = findPython();
  python && hasPythonDeps(python) ? ok(`python + ${PY_DEPS.join('/')} (${python})`) : bad('python deps missing', `${prefix}setup`);
  existsSync(join(root, '.ai', 'dispatch', 'CLAUDE.md')) ? ok('protocol doc .ai/dispatch/CLAUDE.md') : bad('protocol doc missing', 're-run the installer');
  try {
    const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {};
    scripts['dispatch:next'] && scripts['dispatch:set'] ? ok('package.json dispatch:* scripts') : bad('package.json lacks dispatch:* scripts', 're-run the installer');
  } catch {
    commandPrefix().startsWith('node') ? ok('no package.json (using node scripts/dispatch.mjs directly)') : bad('package.json unreadable', 're-run the installer');
  }
  const hook = join(root, '.git', 'hooks', 'pre-commit');
  existsSync(hook) && readFileSync(hook, 'utf8').includes('dispatch-state pre-commit') ? ok('git pre-commit block (warn-only)') : bad('git hook not installed', `${prefix}install-git-hook`);
  try {
    JSON.stringify(JSON.parse(readFileSync(join(root, '.claude', 'settings.json'), 'utf8')).hooks.Stop).includes('dispatch.mjs') ? ok('.claude Stop hook') : bad('.claude Stop hook missing', 're-run the installer');
  } catch {
    bad('.claude/settings.json Stop hook missing', 're-run the installer');
  }
  console.log(problems.length ? `\n${problems.length} problem(s).` : '\ndispatch install healthy.');
  return problems.length ? 1 : 0;
}

function dispatch(command, args) {
  switch (command) {
    case 'next':
      return py(tool, ['--next', ...args]);
    case 'find': {
      // Leading bare words are the text query: `find firmware --status blocked`.
      const firstFlag = args.findIndex((a) => a.startsWith('--'));
      const words = firstFlag === -1 ? args : args.slice(0, firstFlag);
      const flags = firstFlag === -1 ? [] : args.slice(firstFlag);
      return py(tool, ['--find', ...(words.length ? ['--text', words.join(' ')] : []), ...flags]);
    }
    case 'read':
      need(args, 1, 'read JOB [--section NAME]');
      return py(tool, ['--read', args[0], ...args.slice(1)]);
    case 'where':
      need(args, 1, 'where JOB');
      return py(tool, ['--where', args[0]]);
    case 'audit':
      return py(tool, ['--audit']);
    case 'verify':
      if (existsSync(checker) && py(checker, []) !== 0) return fail('Dispatch dependency/brief validation failed.');
      return py(tool, ['--audit']);
    case 'set':
      need(args, 3, 'set JOB FIELD VALUE');
      return setField(args[0], args[1], args.slice(2).join(' '));
    case 'claim':
      need(args, 2, 'claim JOB OWNER');
      if (setField(args[0], 'owner', args[1]) !== 0) return 1;
      if (setField(args[0], 'status', 'active') !== 0) {
        console.error(`Owner of ${args[0]} is now ${args[1]} but the job is NOT active; resolve the rejection above, then retry.`);
        return 1;
      }
      return 0;
    case 'new':
      need(args, 1, 'new JOB_ID');
      if (!/^[A-Z][A-Z0-9_]*$/.test(args[0])) return fail('JOB_ID must contain only uppercase letters, digits and underscores.');
      return py(tool, ['--new', args[0]]);
    case 'selftest':
      if (py(tool, ['--selftest']) !== 0) return fail('Dispatch selftest failed.');
      if (runProjectTests() !== 0) return 1;
      return py(tool, ['--render']); // selftest exercises render; restore projections from real jobs
    case 'organize':
    case 'render':
    case 'migrate':
      return py(tool, [`--${command}`]);
    case 'install-git-hook':
      return py(tool, ['--install-git-hook', ...args]);
    case 'stop-hook':
      if (findPython() !== null) py(tool, ['--stop-hook']);
      return 0; // fail-open: never blocks a commit or session end
    case 'doctor':
      return doctor();
    case 'env-ok': {
      const python = findPython();
      return python !== null && hasPythonDeps(python) ? 0 : 1;
    }
    case 'setup':
      return setupEnvironment();
    default:
      return fail(`Unknown dispatch command '${command}'.\n${USAGE.replace('<prefix>', commandPrefix())}`);
  }
}

const [command, ...args] = process.argv.slice(2);
if (!command || command === 'help' || command === '--help') {
  console.log(USAGE.replace('<prefix>', commandPrefix()));
  process.exit(0);
}

const mutating = !READ_ONLY.has(command) && command !== 'setup';
if (mutating) acquireLock();
process.on('exit', () => { if (mutating) releaseLock(); });
process.exit(dispatch(command, args));

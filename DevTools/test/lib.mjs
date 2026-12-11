// Shared by check.mjs, game.mjs and compare_ce.mjs: where things are, starting and stopping a test game, running a
// child process, the source checks that need no game. Node built-ins only; runs on macOS, Windows and Linux.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const AMC = path.resolve(HERE, '../..');
export const GAME_ROOT = path.resolve(AMC, '../..');
export const RTH = path.resolve(AMC, '../RimTestHarness');
export const RUNNER = path.join(RTH, 'runner', 'runner.js');
export const IS_WIN = process.platform === 'win32';
export const PORT = 18620;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** `--name=value` arguments as {name: value} (`--name` alone is true); anything else is collected under `_`. */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (const a of argv) {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/s);
    if (m) out[m[1]] = m[2] === undefined ? true : m[2];
    else out._.push(a);
  }
  return out;
}

export const listArg = (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

/** True while a RimWorld game of this install is running (its own executable, not a script that names its path). */
export function isGameRunning() {
  if (IS_WIN) {
    try {
      const out = execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
      return /"RimWorld(Win64)?\.exe"/i.test(out);
    } catch { return false; }
  }
  const exe = process.platform === 'darwin'
    ? path.join(GAME_ROOT, 'RimWorld.app', 'Contents', 'MacOS', 'RimWorld')
    : path.join(GAME_ROOT, 'RimWorld');
  try {
    execFileSync('pgrep', ['-f', `^${exe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`], { stdio: 'ignore' });
    return true;
  } catch { return false; }
}

/** Waits until no game runs; false if one is still there after `seconds`. */
export async function waitNoGame(seconds = 120) {
  for (let i = 0; i < seconds / 5 && isGameRunning(); i++) await sleep(5000);
  return !isGameRunning();
}

/**
 * Runs a child process. `capture`: its stdout is returned (and echoed when `echo`); otherwise it goes to the terminal.
 * `onLine` gets every complete stdout line as it arrives. Returns {status, stdout}; never throws for a non-zero exit.
 */
export function run(cmd, args, { cwd = AMC, capture = false, echo = false, onLine = null, env = undefined, input = undefined } = {}) {
  return new Promise((resolve) => {
    const piped = capture || onLine;
    const child = spawn(cmd, args, {
      cwd,
      env: env ? { ...process.env, ...env } : process.env,
      stdio: [input === undefined ? 'ignore' : 'pipe', piped ? 'pipe' : 'inherit', 'inherit'],
      windowsHide: true,
    });
    children.add(child);
    child.on('close', () => children.delete(child));
    if (input !== undefined) child.stdin.end(input);
    let stdout = '';
    let pending = '';
    if (piped) {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (d) => {
        stdout += d;
        if (echo) process.stdout.write(d);
        if (onLine) {
          pending += d;
          const lines = pending.split('\n');
          pending = lines.pop();
          for (const l of lines) onLine(l);
        }
      });
    }
    child.on('error', (e) => resolve({ status: 127, stdout, error: e }));
    child.on('exit', (code, signal) => {
      if (onLine && pending) onLine(pending);
      resolve({ status: code ?? (signal ? 130 : 1), stdout });
    });
  });
}

export const runNode = (args, opts) => run(process.execPath, args, opts);

const children = new Set();
/** Ends every child process this script still has running (for an interrupted run). */
export function killChildren() { for (const c of children) c.kill('SIGTERM'); }

/**
 * Starts a game with `mods` (comma-separated package ids) on `port`, save data in the new folder `savedata`; returns
 * when its quicktest map is playable. `windowed`: "1600x900" for a window, else headless. Throws if the launch fails.
 */
export async function launchGame({ mods, savedata, port = PORT, extra = '', windowed = '' }) {
  if (!(await waitNoGame())) throw new Error('a RimWorld game of this install is still running');
  fs.rmSync(savedata, { recursive: true, force: true });
  fs.mkdirSync(savedata, { recursive: true });
  const args = [RUNNER, 'launch', `--mods=${mods}`, `--port=${port}`, `--savedata=${savedata}`];
  if (extra) args.push(`--extra=${extra}`);
  if (windowed) args.push(`--windowed=${windowed}`);
  const r = await runNode(args, { cwd: path.dirname(RUNNER), capture: true });
  if (r.status !== 0) throw new Error(`the game did not start (runner exit ${r.status}): ${r.stdout.slice(-500)}`);
}

/** Quits the game whose save data is `savedata` (asks first, kills it if it is still there after a minute). */
export async function quitGame(savedata) {
  const ask = (cmd) => runNode([RUNNER, cmd, `--savedata=${savedata}`], { cwd: path.dirname(RUNNER), capture: true });
  await ask('quit');
  for (let i = 0; i < 30 && isGameRunning(); i++) await sleep(2000);
  if (isGameRunning()) await ask('stop');
  for (let i = 0; i < 30 && isGameRunning(); i++) await sleep(2000);
}

/** One harness command against the game on `port`; the parsed reply. */
export async function call(port, cmd, body = {}, timeoutMs = 30000) {
  const res = await fetch(`http://127.0.0.1:${port}/${cmd}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`${cmd} failed: ${json.error}`);
  return json.result;
}

/** Builds the loader and both payloads with the build checks (Build.bat on Windows, Source/build.sh elsewhere). */
export async function build() {
  const r = IS_WIN
    ? await run('cmd.exe', ['/c', 'Source\\AbsolutelyMoreCannons\\Build.bat'], { input: '\r\n' })
    : await run('bash', ['Source/build.sh']);
  return r.status === 0;
}

/** Files under Assemblies/ and Payload/ that differ from the last commit (after a build: DLLs still to commit). */
export function changedDlls() {
  const r = spawnSync('git', ['-C', AMC, 'status', '--porcelain', '--', 'Assemblies', 'Payload'], { encoding: 'utf8' });
  return (r.stdout || '').split('\n').filter(Boolean);
}

export const UNIT_TESTS = ['Source/AMC.Kernel.Tests', 'Source/AMC.Loader.Tests', 'Source/AMC.Translator.Tests', 'Source/OpenTopGeometry.Tests'];

/** Runs one unit test project; passes when it exits 0 and prints ALL PASS. */
export async function unitTest(project) {
  const r = await run('dotnet', ['run', '--project', project], { capture: true });
  const ok = r.status === 0 && /\bALL PASS\b/.test(r.stdout);
  if (!ok) process.stdout.write(r.stdout);
  else console.log(`${project}: ${r.stdout.trim().split('\n').pop()}`);
  return ok;
}

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'obj' && e.name !== 'bin') walk(p, ext, out); } else if (e.name.endsWith(ext)) out.push(p);
  }
  return out;
}

/**
 * The rules that keep one source tree working with and without Combat Extended; returns the broken ones as lines.
 *   - Shared/ names CombatExtended only in Backend.cs, and has no #if outside it;
 *   - Standalone/ declares or imports no CombatExtended namespace;
 *   - Patches/ (loaded in both modes, never translated) names no Combat Extended class.
 */
export function sourceRuleBreaks() {
  const src = path.join(AMC, 'Source', 'AbsolutelyMoreCannons');
  const rel = (p) => path.relative(AMC, p).split(path.sep).join('/');
  const hits = [];
  const scan = (files, re, what, skip = () => false) => {
    for (const f of files) {
      if (skip(f)) continue;
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (re.test(line)) hits.push(`${what}: ${rel(f)}:${i + 1}: ${line.trim().slice(0, 140)}`);
      });
    }
  };
  const shared = walk(path.join(src, 'Shared'), '.cs');
  const isBackend = (f) => path.basename(f) === 'Backend.cs' && path.dirname(f) === path.join(src, 'Shared');
  scan(shared, /CombatExtended/, 'Shared/ names CombatExtended outside Backend.cs', isBackend);
  scan(shared, /^\s*#\s*if\b/, 'Shared/ has #if outside Backend.cs', isBackend);
  scan(walk(path.join(src, 'Standalone'), '.cs'), /^\s*(namespace|using)\s+CombatExtended\b/, 'Standalone/ uses a CombatExtended namespace');
  scan(walk(path.join(AMC, 'Patches'), '.xml'), /CombatExtended\.|ProjectileImpactFX\./, 'Patches/ XML names a Combat Extended class');
  return hits;
}

/** A plain-text table: rows of cells, the first row the header. */
export function table(rows) {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i] ?? '').length)));
  return rows.map((r) => r.map((c, i) => String(c ?? '').padEnd(w[i])).join('  ').trimEnd()).join('\n');
}

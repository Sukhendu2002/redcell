// Installs the npm package in an empty folder and uses it like a newcomer would.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const { version } = JSON.parse(readFileSync('node/package.json', 'utf8'));
assert.match(readFileSync('package.blood', 'utf8'), new RegExp(`\n    version: "${version}"\n`));
assert.equal(execFileSync('./redcell', ['version'], { encoding: 'utf8' }), version + '\n');

execFileSync('./scripts/package.sh', { stdio: 'ignore' });
assert.deepEqual(readdirSync('dist').sort(), ['SHA256SUMS', `redcell-${version}-${process.platform}-${process.arch}.tar.gz`, `redcell-${version}-npm.tgz`]);

const dir = mkdtempSync(tmpdir() + '/redcell-test-');
writeFileSync(dir + '/package.json', '{"type":"module"}');
execFileSync('npm', ['install', '--offline', '--silent', '--no-audit', '--no-fund', `${process.cwd()}/dist/redcell-${version}-npm.tgz`], { cwd: dir });
const command = dir + '/node_modules/.bin/redcell';
assert.equal(execFileSync(command, ['version'], { encoding: 'utf8' }), version + '\n');
assert.match(execFileSync(command, { encoding: 'utf8' }), /redcell mcp/);
const wrong = spawnSync(command, ['nope'], { encoding: 'utf8' });
assert.equal(wrong.status, 1);
assert.match(wrong.stderr, /no command called nope/);
if (process.platform === 'linux') {
  const none = spawnSync('./redcell', ['mcp'], { encoding: 'utf8', env: { PATH: '/nowhere' } });
  assert.match(none.stderr, /no Chrome found\. Install Google Chrome, or set REDCELL_CHROME/);
}

// In CI, Chrome is in a usual place, so Red Cell has to find it by itself.
const env = { ...process.env };
if (process.env.CI) delete env.REDCELL_CHROME;
writeFileSync(dir + '/use.mjs', "import { connect } from 'redcell'; const page = connect(); await page.goto('data:text/html,<h1>Installed</h1>'); console.log(await page.evaluate('document.body.innerText')); await page.close();");
assert.equal(execFileSync('node', ['use.mjs'], { cwd: dir, encoding: 'utf8', env }), 'Installed\n');

// Stopping the command stops Red Cell too, even while its input is still open.
const running = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
for (const signal of ['SIGTERM', 'SIGINT']) {
  const p = spawn(command, ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'], env });
  p.stdin.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
  await new Promise(done => p.stdout.once('data', done));
  const mine = execFileSync('ps', ['-Aww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n').map(line => line.trim().split(/\s+/));
  const family = new Set([String(p.pid)]);
  for (let i = 0; i < 3; i++) for (const [pid, parent] of mine) if (family.has(parent)) family.add(pid);
  p.kill(signal);
  const deadline = Date.now() + 5000;
  while ([...family].some(running) && Date.now() < deadline) await new Promise(done => setTimeout(done, 50));
  assert.deepEqual([...family].filter(running), [], `left behind after ${signal}`);
}
rmSync(dir, { recursive: true });
rmSync('dist', { recursive: true });
console.log('PASS npm package');

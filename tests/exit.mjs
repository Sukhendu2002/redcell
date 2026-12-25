// However Red Cell is stopped, its Chrome and temporary profile must go too.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const processes = () => execFileSync('ps', ['-Aww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n');

for (const how of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGKILL', 'closed input']) {
  const redcell = spawn('./redcell', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
  redcell.stdin.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
  await new Promise(done => redcell.stdout.once('data', done));
  const chrome = processes().find(line => line.trim().split(/\s+/)[1] === String(redcell.pid) && line.includes('--user-data-dir='));
  const profile = /--user-data-dir=(\/tmp\/redcell-\d+)/.exec(chrome)[1];
  assert.ok(existsSync(profile));

  if (how === 'closed input') redcell.stdin.end(); else redcell.kill(how);
  const left = () => [...processes().filter(line => line.includes(profile)).map(line => line.slice(0, 90)), ...(existsSync(profile) ? [profile] : [])];
  const deadline = Date.now() + 5000;
  while (left().length && Date.now() < deadline) await new Promise(done => setTimeout(done, 50));
  assert.deepEqual(left(), [], `left behind after ${how}`);
}
// Commands can come from a file, and end with it.
const dir = mkdtempSync(tmpdir() + '/redcell-test-');
writeFileSync(dir + '/in', '{"jsonrpc":"2.0","id":1,"method":"ping"}\n{"jsonrpc":"2.0","id":2,"method":"ping"}\n');
for (const input of [dir + '/in', '/dev/null']) {
  const out = execFileSync('./redcell', ['mcp'], { stdio: [openSync(input), 'pipe', 'inherit'], encoding: 'utf8', timeout: 20000 });
  assert.equal(out.split('\n').length - 1, input === '/dev/null' ? 0 : 2, `all of ${input} is answered`);
}
rmSync(dir, { recursive: true });

// If Chrome dies between commands, the next one says so.
const orphan = spawn('./redcell', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
const ask = line => new Promise(done => { orphan.stdout.once('data', data => done(String(data))); orphan.stdin.write(line + '\n'); });
await ask('{"jsonrpc":"2.0","id":1,"method":"ping"}');
process.kill(+processes().find(line => line.trim().split(/\s+/)[1] === String(orphan.pid) && line.includes('--user-data-dir=')).trim().split(/\s+/)[0], 'SIGKILL');
await new Promise(done => setTimeout(done, 300));
assert.match(await ask('{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"snapshot"}}'), /the browser has closed/);
orphan.stdin.end();
await new Promise(done => orphan.on('exit', done));
console.log('PASS exit: nothing left behind');

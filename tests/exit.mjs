// However Red Cell is stopped, its Chrome and temporary profile must go too.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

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
console.log('PASS exit: nothing left behind');

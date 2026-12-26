// However Red Cell is stopped, its Chrome and temporary profile must go too.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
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
// If Chrome can't start, no profile is left either.
const profiles = () => readdirSync('/tmp').filter(name => /^redcell-\d+$/.test(name));
const before = profiles();
const failed = spawnSync('./redcell', ['mcp'], { env: { ...process.env, REDCELL_CHROME: '/no/chrome' }, encoding: 'utf8' });
assert.match(failed.stderr, /could not start the browser: \/no\/chrome: No such file/);
assert.deepEqual(profiles().filter(name => !before.includes(name)), []);

// Agents can share one browser. None sees another's login, and an agent that is killed leaves no tabs.
const host = spawn('./redcell', ['serve'], { stdio: ['ignore', 'pipe', 'inherit'] });
const address = String(await new Promise(done => host.stdout.once('data', done))).trim();
const hosted = /--user-data-dir=(\/tmp\/redcell-\d+)/.exec(processes().find(line => line.trim().split(/\s+/)[1] === String(host.pid) && line.includes('--user-data-dir=')))[1];
const agent = () => {
  const p = spawn('./redcell', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, REDCELL_BROWSER: address } });
  return { p, run: (name, args) => new Promise(done => {
    let text = '';
    const read = data => { text += data; if (text.endsWith('\n')) { p.stdout.off('data', read); done(JSON.parse(text).result.content[0].text); } };
    p.stdout.on('data', read);
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n');
  }) };
};
const site = createServer((_, answer) => answer.setHeader('content-type', 'text/html').end('<h1>Shared</h1><button onclick="this.textContent=\'Done\'">Go</button>'));
await new Promise(done => site.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${site.address().port}/`;
const agents = [agent(), agent(), agent()];
await Promise.all(agents.map(async ({ run }, i) => {
  assert.match(await run('open', { url }), /# Shared/);
  await run('evaluate', { expression: `document.cookie = 'who=${i}'` });
  assert.equal(await run('click', { target: 'role:button:Go' }), 'ok');
}));
for (const [i, { run }] of agents.entries()) {
  assert.equal(await run('evaluate', { expression: 'document.cookie' }), `"who=${i}"`);
  assert.equal((await run('tabs', {})).split('\n').length, 1, "other agents' tabs aren't listed");
}
const browser = new WebSocket(address);
await new Promise(done => { browser.onopen = done; });
const pages = () => new Promise(done => {
  browser.onmessage = m => done(JSON.parse(m.data).result.targetInfos.filter(t => t.url === url).length);
  browser.send('{"id":1,"method":"Target.getTargets"}');
});
assert.equal(await pages(), 3);
agents[0].p.kill('SIGKILL');
agents[1].p.stdin.end();
await new Promise(done => setTimeout(done, 500));
assert.equal(await pages(), 1, 'only the last agent has a tab');
assert.match(await agents[2].run('snapshot', {}), /Done/);
browser.close();
site.close();
host.kill();
await new Promise(done => setTimeout(done, 1000));
assert.match(await agents[2].run('snapshot', {}), /the browser/);
agents[2].p.stdin.end();
assert.ok(!existsSync(hosted) && !processes().some(line => line.includes(hosted)), 'the shared browser goes with its host');
console.log('PASS exit: nothing left behind');

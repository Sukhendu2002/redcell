// Saved logins: signing in once is enough, and the agent never sees what was saved.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';

const dir = mkdtempSync(tmpdir() + '/redcell-test-');
const folder = dir + '/logins';

const token = 'SECRET-1 "ü" </script>';
let hits = 0;
const site = createServer((request, answer) => {
  hits++;
  const who = /who=(\w+)/.exec(request.headers.cookie ?? '')?.[1];
  answer.setHeader('content-type', 'text/html; charset=utf-8');
  if (request.url === '/login') answer.setHeader('set-cookie', ['who=mira; HttpOnly; Path=/; Max-Age=9999', 'visit=short; Path=/']);
  const store = `<script>localStorage.token = ${JSON.stringify(token).replace('/', '\\/')}; localStorage.broken = '\\ud800'</script>`;
  // With its own icon, the only request a page makes is for itself.
  answer.end(`<link rel=icon href="data:,"><h1>${who ? 'Hello ' + who : 'Sign in'}</h1><input aria-label=Note>${request.url === '/login' ? store : ''}`);
});
await new Promise(done => site.listen(0, '127.0.0.1', done));
const one = `http://127.0.0.1:${site.address().port}/`;
const two = `http://localhost:${site.address().port}/`;

const pause = () => new Promise(done => setTimeout(done, 300));

function agent(env = { REDCELL_LOGINS: folder }) {
  const p = spawn('./redcell', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, ...env } });
  const waiting = new Map();
  p.on('exit', code => assert.equal(waiting.size, 0, `redcell stopped (${code}) without answering`));
  let id = 0;
  createInterface({ input: p.stdout }).on('line', line => { const m = JSON.parse(line); waiting.get(m.id)(m.result); waiting.delete(m.id); });
  const ask = (method, params) => new Promise(done => { waiting.set(++id, done); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const run = async (name, args = {}) => {
    const result = await ask('tools/call', { name, arguments: args });
    const text = result.content.map(item => item.text).join('\n');
    return result.isError ? 'ERROR ' + text : text;
  };
  return { ask, run, close: () => new Promise(done => { p.on('exit', done); p.stdin.end(); }) };
}

const first = agent();
assert.ok((await first.ask('tools/list')).tools.some(tool => tool.name === 'login'));
assert.equal(await first.run('login'), 'No logins are saved.');
assert.match(await first.run('login', { save: 'empty' }), /^ERROR this session has no cookies or stored data/);
await first.run('open', { url: two + 'login' });
await first.run('open', { url: one + 'login' });
await first.run('fill', { target: 'label:Note', text: 'half done' });
const before = hits;
const said = await first.run('login', { save: 'shop' });
assert.equal(said, 'Saved shop. Cookies: 4. Sites with stored data: 2.');
await pause();
assert.equal(hits, before, 'saving asks the sites for nothing');
// The page the agent was on is as it was.
assert.equal(await first.run('evaluate', { expression: "document.querySelector('input').value + document.visibilityState" }), '"half donevisible"');
assert.equal((await first.run('tabs')).split('\n').length, 1);
assert.match(await first.run('open', { url: one, new_tab: true }), /# Hello mira/);
assert.match(await first.run('tabs'), /^1 .*\n2 .*\(current\)$/);
// A session only saves its own logins, and nothing can be saved over a login by mistake.
await first.run('open', { url: 'about:blank', session: 'other' });
assert.match(await first.run('login', { save: 'shop' }), /^ERROR this session has no cookies/);
await first.close();

const file = folder + '/shop.json';
assert.equal(statSync(file).mode & 0o777, 0o600, 'only this user can read it');
const saved = JSON.parse(readFileSync(file, 'utf8'));
assert.equal(saved.cookies.length, 4);
const who = saved.cookies.find(cookie => cookie.name === 'who' && cookie.domain === '127.0.0.1');
assert.ok(who.httpOnly && who.expires > Date.now() / 1000 && who.sameSite === 'Lax');
assert.deepEqual(saved.origins.find(site => site.origin === one.slice(0, -1)).localStorage, [{ name: 'token', value: token }]);

const second = agent();
assert.match(await second.run('open', { url: one }), /# Sign in/);
const quiet = hits;
assert.equal(await second.run('login', { load: 'shop' }), 'Loaded shop. Open a page to use it.');
await pause();
assert.equal(hits, quiet, 'loading asks the sites for nothing');
assert.match(await second.run('open', { url: one }), /# Hello mira/);
assert.equal(JSON.parse(await second.run('evaluate', { expression: 'localStorage.token' })), token);
assert.match(await second.run('open', { url: two }), /# Hello mira/);
// What was loaded can be saved again, even for a site that wasn't opened since.
const third = agent();
await third.run('login', { load: 'shop' });
assert.equal(await third.run('login', { save: 'copy' }), said.replace('shop', 'copy'));
await third.close();
assert.equal(await second.run('login'), 'Saved logins: copy, shop');
assert.match(await second.run('open', { url: one, session: 'other' }), /# Sign in/, 'a login stays in its session');

// Names stay in the folder, and mistakes are explained without showing any contents.
for (const name of ['../shop', 'a/b', '.', 'a.b', 'x'.repeat(65)]) assert.match(await second.run('login', { load: name }), /^ERROR a login's name can only have/);
assert.equal(await second.run('login', { load: 'nope' }), 'ERROR there is no saved login called nope. The saved ones are copy, shop');
assert.match(await second.run('login', { save: 'a', load: 'b' }), /^ERROR save and load/);
for (const bad of ['SECRET-2', '{"cookies":[{"name":"SECRET-2"}]}', '{"cookies":[{"name":"a;b","value":"SECRET-2","domain":"x.com","path":"/"}]}', Buffer.from([0xff, 0xfe])]) {
  writeFileSync(folder + '/bad.json', bad);
  const text = await second.run('login', { load: 'bad' });
  assert.match(text, /^ERROR /);
  assert.doesNotMatch(text, /SECRET/);
}
// An agent can't open the file as a page.
for (const url of ['file://' + file, 'FILE://' + file, ' file://' + file, 'fi\tle://' + file, 'view-source:file://' + file]) assert.match(await second.run('open', { url }), /^ERROR only http and https/);
// Playwright leaves some fields out, and adds others.
writeFileSync(folder + '/playwright.json', JSON.stringify({ cookies: [{ name: 'who', value: 'pat', domain: '127.0.0.1', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' }], origins: [{ origin: one.slice(0, -1), localStorage: [{ name: 'token', value: 't' }], indexedDB: [] }] }));
await second.run('open', { url: 'about:blank', session: 'pat' });
await second.run('login', { load: 'playwright' });
assert.match(await second.run('open', { url: one }), /# Hello pat/);
await second.close();

// Nothing is offered or kept unless a folder was chosen.
const plain = agent({ REDCELL_LOGINS: '' });
assert.ok(!(await plain.ask('tools/list')).tools.some(tool => tool.name === 'login'));
assert.match(await plain.run('login', { save: 'x' }), /^ERROR logins aren't kept here.*REDCELL_LOGINS/);
await plain.close();
assert.ok(!existsSync(folder + '/x.json'));

site.close();
rmSync(dir, { recursive: true });
console.log('PASS logins');

// Checks every MCP tool, and what each one tells the agent.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';

const pages = {
  '/': `<title>Home</title><a href=/slow>Slow page</a> <a href=/other target=_blank>Other tab</a>
    <button onclick="answer=confirm('Sure?')">Ask</button> <button onclick="history.pushState(0,'','/step2')">Next step</button>
    <button onclick="this.textContent='Done'">Plain</button>
    <label>Size <select onchange="if(value==='Large')location='/large'"><option>Small<option>Large</select></label>
    <label>City <input oninput="hint.textContent=value.length+' letters'"></label><p id=hint></p>
    <button onclick="setTimeout(()=>later.hidden=false,200)">Reveal</button><p id=later hidden>Here now</p>`,
  '/form': `<title>Form</title><form action=/sent><label>Word <input name=w></label></form><p id=keys></p>
    <button onclick="this.textContent=prompt('Name?','Ada')">Rename</button><a href=/empty>Empty reply</a> <a href=/file>File</a> <a href="javascript:void 0">Script link</a><script>onkeydown=e=>keys.textContent+=[e.key,e.code,e.keyCode]+' '</script>`,
  '/slow': '<title>Slow</title><h1>Worth the wait</h1>',
  '/large': '<title>Large</title><h1>Large size</h1>',
  '/long': '<title>Long</title>' + '<p>line</p>'.repeat(2000),
};
const server = createServer((request, response) => {
  if (request.url === '/empty') return response.writeHead(204).end();
  if (request.url === '/file') return response.writeHead(200, { 'content-disposition': 'attachment' }).end('data');
  response.setHeader('content-type', 'text/html');
  setTimeout(() => response.end(pages[request.url] ?? '<title>Other</title>'), request.url === '/slow' ? 500 : 0);
}).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
const home = `http://127.0.0.1:${server.address().port}/`;

const redcell = spawn('./redcell', ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
const waiting = new Map();
let id = 0;
createInterface({ input: redcell.stdout }).on('line', line => {
  const message = JSON.parse(line);
  waiting.get(message.id)(message.result);
});
const send = (method, params = {}) => new Promise(done => {
  waiting.set(++id, done);
  redcell.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
});
const tool = async (name, args = {}) => {
  const { content, isError = false } = await send('tools/call', { name, arguments: args });
  return { isError, first: content[0], text: content.map(item => item.text).join('\n') };
};
const works = async (name, args) => {
  const reply = await tool(name, args);
  assert.equal(reply.isError, false, `${name}: ${reply.text}`);
  return reply.text;
};
const refuses = async (name, args, why) => {
  const reply = await tool(name, args);
  assert.equal(reply.isError, true, `${name} should have failed`);
  assert.match(reply.text, why);
};

const about = await send('initialize', { protocolVersion: '2025-06-18' });
assert.match(about.instructions, /role:button:Save/);
const { tools } = await send('tools/list');
assert.deepEqual(tools.map(t => t.name), ['open', 'back', 'snapshot', 'click', 'fill', 'type', 'press', 'select', 'wait', 'screenshot', 'evaluate']);

// Nothing changed, so there is nothing to report.
assert.match(await works('open', { url: home }), /# Home/);
assert.equal(await works('click', { target: 'role:button:Plain' }), 'ok');

// Refs work the way the snapshot prints them.
const ref = /(e\d+) button Done/.exec(await works('snapshot'))[1];
assert.equal(await works('click', { target: ref }), 'ok');
assert.equal(await works('click', { target: '@' + ref }), 'ok');

// A click waits for the page it opens, and says where the agent ended up.
assert.equal(await works('click', { target: 'text:Slow page' }), `ok\nNow at "Slow" ${home}slow`);
assert.match(await works('snapshot'), /Worth the wait/);
assert.match(await works('back'), /# Home/);
assert.equal(await works('click', { target: 'role:button:Next step' }), `ok\nNow at "Home" ${home}step2`);

// Dialogs and new tabs are reported once.
assert.equal(await works('click', { target: 'role:button:Ask' }), 'ok\nCancelled a dialog: Sure? To say OK, repeat this with accept set to true.');
assert.equal(await works('evaluate', { expression: 'window.answer' }), 'false');
assert.equal(await works('click', { target: 'role:button:Ask', accept: true }), 'ok\nSaid OK to a dialog: Sure?');
assert.equal(await works('evaluate', { expression: 'window.answer' }), 'true');
// Saying OK lasts for one action.
assert.match(await works('click', { target: 'role:button:Ask' }), /Cancelled/);
assert.match(await works('click', { target: 'text:Other tab' }), /opened .*\/other in a new tab/);
assert.equal(await works('fill', { target: 'label:City', text: 'Oslo' }), 'ok');

assert.equal(await works('type', { target: 'label:City', text: 'Bergen' }), 'ok');
assert.match(await works('snapshot'), /= Bergen\n6 letters/);
await works('click', { target: 'role:button:Reveal' });
assert.equal(await works('wait', { target: 'text:Here now' }), 'ok');
await works('evaluate', { expression: "setTimeout(() => later.remove(), 100); 1" });
assert.equal(await works('wait', { target: '#later', gone: true }), 'ok');
assert.equal(await works('select', { target: 'label:Size', option: 'Large' }), `ok\nNow at "Large" ${home}large`);

// The snapshot already shows the address, so it isn't repeated.
assert.doesNotMatch(await works('open', { url: home + 'form' }), /Now at/);
// Links that never open a page don't leave the agent waiting.
for (const link of ['Empty reply', 'File', 'Script link']) {
  const before = performance.now();
  assert.equal(await works('click', { target: 'text:' + link }), 'ok', link);
  assert.ok(performance.now() - before < 2000, `${link} is quick`);
}
await works('click', { target: 'role:button:Rename', accept: true });
assert.match(await works('snapshot'), /button Ada/);
await works('fill', { target: 'label:Word', text: 'plum' });
for (const key of ['Escape', 'ArrowLeft', 'x']) assert.equal(await works('press', { key }), 'ok');
assert.match(await works('snapshot'), /= pluxm\nEscape,Escape,27 ArrowLeft,ArrowLeft,37 x,KeyX,88/);
assert.equal(await works('press', { key: 'Enter' }), `ok\nNow at "Other" ${home}sent?w=pluxm`);

const { first } = await tool('screenshot');
assert.equal(first.type, 'image');
assert.equal(first.mimeType, 'image/png');
assert.equal(Buffer.from(first.data, 'base64').subarray(1, 4).toString(), 'PNG');

// Evaluate returns JSON alone, with anything else in a second item.
assert.equal((await tool('evaluate', { expression: '[1, 2]' })).first.text, '[1,2]');
assert.match(await works('open', { url: home + 'long' }), /cut short/);

const start = performance.now();
await refuses('click', {}, /click needs "target"/);
await refuses('select', { target: 'select' }, /select needs "option"/);
await refuses('fill', { target: '#x' }, /fill needs "text"/);
await refuses('press', { key: 'Return' }, /unknown key Return.*Enter/);
await refuses('fly', {}, /no tool called fly/);
await refuses('click', { target: 'e999' }, /take a new snapshot/);
assert.ok(performance.now() - start < 2000, 'bad arguments fail at once');

redcell.stdin.end();
await new Promise(done => redcell.on('exit', done));
server.closeAllConnections();
server.close();
console.log(`PASS mcp: ${tools.length} tools`);

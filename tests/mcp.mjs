// Checks every MCP tool, and what each one tells the agent.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';

const pages = {
  '/': `<title>Home</title><a href=/slow>Worth the wait</a> <a href=/other target=_blank>Other tab</a>
    <button onclick="answer=confirm('Sure?')">Ask</button> <button onclick="history.pushState(0,'','/step2')">Next step</button>
    <button onclick="this.textContent='Done'">Plain</button>
    <label>Size <select onchange="if(value==='Large')location='/large'"><option>Small<option>Large</select></label>
    <label>City <input oninput="hint.textContent=value.length+' letters'"></label><p id=hint></p>
    <button onclick="setTimeout(()=>later.hidden=false,200)">Reveal</button><p id=later hidden>Here now</p>`,
  '/form': `<title>Form</title><form action=/sent><label>Word <input name=w></label></form><p id=keys></p>
    <button onclick="this.textContent=prompt('Name?','Ada')">Rename</button><a href=/empty>Empty reply</a> <a href=/file>File</a> <a href="javascript:void 0">Script link</a><script>onkeydown=e=>keys.textContent+=[e.key,e.code,e.keyCode]+' '</script>`,
  '/slow': '<title>Slow</title><h1>Worth the wait</h1>',
  '/large': '<title>Large</title><h1>Large size</h1>',
  '/long': '<title>Long</title>' + Array.from({ length: 2000 }, (_, i) => `<p>Line ${i} of the report</p>`).join('') + '<button>The end</button>',
  // Below the fold: an iframe on this site, one on another port and one on another site, each with one inside it.
  '/frames': () => `<title>Frames</title><h1>Top</h1><button>Outside</button><div style="height:1500px"></div>
    ${[home, otherPort, otherSite].map(site => `<iframe title=Box style="margin:20px;border:7px solid;width:500px;height:300px" src="${site}box"></iframe>`).join('')}
    <iframe style="display:none" src="/box"></iframe><iframe width=1 height=1 src="/box"></iframe>`,
  '/box': () => `<title>Box</title><div style="height:400px"></div><label>Word <input></label>
    <select aria-label=Pick><option>One<option>Two</select><button onclick="this.textContent=event.isTrusted+' '+document.querySelector('input').value">Send</button>
    <iframe width=300 height=100 src="${home}leaf"></iframe>`,
  '/leaf': '<title>Leaf</title><button onclick="this.textContent=\'clicked \'+event.isTrusted">Leaf button</button>',
  '/around': () => `<title>Around</title><script>document.write('<iframe src="'+location.search.slice(1)+'link"></iframe>')</script>`,
  // Things found on real sites.
  '/real': `<title>Real</title><style>@keyframes k{to{opacity:.9}} nav{animation:k linear;animation-timeline:scroll(self)} .p{cursor:pointer}</style>
    <nav><button onclick="this.textContent='Went'">Scroll linked</button></nav>
    <a href=/1><div title=upvote>&nbsp;</div></a> | <a href=/2><img alt=Logo></a> (<a href=/3><svg><title>Star</title></svg></a>) <a href=/some/page></a>
    <div class=p onclick="this.textContent='Picked'"><b>Pick</b> me</div><div class=p><a href=/4>Inner link</a></div><label class=p>Agree <input type=checkbox></label>
    <a title=Forward onclick="this.title='Gone'"></a><a name=anchor></a><x-card><button>Slotted</button> and text</x-card>
    <script>document.querySelector('x-card').attachShadow({mode:'open'}).innerHTML='<h2>Card</h2><slot></slot><slot name=none>Default</slot>'</script>
    <input type=search aria-label=Find><p>${'long words '.repeat(100)}the end of it</p>`,
  '/blank': `<script>setTimeout(()=>location='/filled',700)</script>`,
  '/filled': '<title>Filled</title><h1>Here at last</h1>',
  '/tabs': `<title>Tabs</title><a href=/leaf target=_blank>Plain</a> <a href=/closer target=_blank rel=opener>Closer</a>
    <button onclick="window.open('/noisy')">Noisy</button><p id=told>nothing</p><button onclick="told.textContent='pressed'">Press</button>`,
  '/closer': `<title>Closer</title><button onclick="opener.told.textContent='told by the tab';window.close()">Finish</button><button onclick="setTimeout(()=>window.close(),300)">Finish later</button>`,
  '/noisy': '<title>Noisy</title><script>alert("early");document.title="Noise over"</script><h1>Quiet now</h1>',
  '/list': '<title>List</title>' + ['First', 'Second'].map(name => `<h3>${name}</h3><p>Status<p>Open<p>Number<p>Opened by ${name}`).join(''),
  '/hangs': '<title>Hangs</title><h1>Ready to read</h1><img src=/never>',
  '/link': '<title>Link</title><a href=/slow>Next</a>',
  '/covered': () => `<title>Covered</title><script>document.write('<iframe src="'+location.search.slice(1)+'leaf" style="position:absolute;left:0;top:0"></iframe>')</script>
    <div id=cover onpointerdown="document.title='hit'" style="position:absolute;left:0;top:0;width:900px;height:600px"></div>`,
};
const asked = [];
const handle = (request, response) => {
  asked.push(request.url);
  if (request.url === '/empty') return response.writeHead(204).end();
  if (request.url === '/never') return;
  if (request.url === '/file') return response.writeHead(200, { 'content-disposition': 'attachment' }).end('data');
  response.setHeader('content-type', 'text/html');
  const page = pages[request.url.split('?')[0]] ?? '<title>Other</title>';
  setTimeout(() => response.end(typeof page === 'function' ? page() : page), request.url === '/slow' ? 500 : 0);
};
const servers = [createServer(handle), createServer(handle)];
for (const server of servers) await new Promise(done => server.listen(0, '127.0.0.1', done));
const [port, port2] = servers.map(server => server.address().port);
const home = `http://127.0.0.1:${port}/`, otherPort = `http://127.0.0.1:${port2}/`, otherSite = `http://localhost:${port}/`;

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
  assert.doesNotMatch(reply.text, /\n +at /, 'no stack trace');
};

const about = await send('initialize', { protocolVersion: '2025-06-18' });
assert.match(about.instructions, /role:button:Save/);
const { tools } = await send('tools/list');
assert.deepEqual(tools.map(t => t.name), ['open', 'back', 'snapshot', 'click', 'fill', 'type', 'press', 'select', 'wait', 'tabs', 'screenshot', 'evaluate']);

// Nothing changed, so there is nothing to report.
assert.match(await works('open', { url: home }), /# Home/);
assert.equal(await works('click', { target: 'role:button:Plain' }), 'ok');

// Refs work the way the snapshot prints them.
const ref = /(e\d+) button Done/.exec(await works('snapshot'))[1];
assert.equal(await works('click', { target: ref }), 'ok');
assert.equal(await works('click', { target: '@' + ref }), 'ok');

// A click waits for the page it opens, and says where the agent ended up.
assert.equal(await works('click', { target: 'text:Worth the wait' }), `ok\nNow at "Slow" ${home}slow`);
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
assert.match(await works('click', { target: 'text:Other tab' }), /opened tab 2: .*\/other\b/);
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
for (const link of ['Empty reply', 'Script link']) {
  const before = performance.now();
  assert.equal(await works('click', { target: 'text:' + link }), 'ok', link);
  assert.ok(performance.now() - before < 2000, `${link} is quick`);
}
// A download is blocked and reported, and no part of it is kept.
let said = await works('click', { target: 'text:File' });
for (let i = 0; i < 20 && said === 'ok'; i++) said = await works('wait', { target: 'text:File' });
assert.equal(said, `ok\nBlocked a download: file.txt from ${home}file Red Cell can't download files yet.`);
const chrome = execFileSync('ps', ['-Aww', '-o', 'ppid=,command='], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n').find(line => line.trim().startsWith(redcell.pid + ' ') && line.includes('--user-data-dir='));
const downloads = /--user-data-dir=(\S+)/.exec(chrome)[1] + '/downloads';
await new Promise(done => setTimeout(done, 300));
assert.deepEqual(existsSync(downloads) ? readdirSync(downloads) : [], [], 'nothing is downloaded');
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

// The page keeps running between commands: a dialog is answered at once, and reported with the next command.
await works('open', { url: home + 'form' });
await works('evaluate', { expression: "setTimeout(() => { const ok = confirm('Late?'); fetch('/after-dialog?' + ok) }, 100); 1" });
await new Promise(done => setTimeout(done, 1000));
assert.ok(asked.includes('/after-dialog?false'), 'the page went on without a command');
assert.match(await works('snapshot'), /Cancelled a dialog: Late\?/);
// A page that never stops asking doesn't bury the agent.
await works('evaluate', { expression: "window.asking = setInterval(() => confirm('Again?'), 5); 1" });
await new Promise(done => setTimeout(done, 1000));
const flood = (await works('evaluate', { expression: 'clearInterval(asking)' })).split('Again?').length - 1;
assert.ok(flood > 5 && flood <= 20, `${flood} dialogs reported`);

// Tabs: a page's own, and ones the agent opens.
await works('open', { url: home + 'tabs' });
const tabList = async () => (await works('tabs')).split('\n');
const tabNumber = text => /opened tab (\d+)/.exec(text)[1] | 0;
while ((await tabList()).length > 1) await works('tabs', { tab: +/^(\d+)/.exec((await tabList()).find(line => !line.endsWith('(current)')))[1], close: true });
const [first1] = await tabList();
assert.match(first1, new RegExp(`^1 "Tabs" ${home}tabs \\(current\\)$`));
const plain = tabNumber(await works('click', { target: 'text:Plain' }));
assert.match(await works('snapshot'), /^# Tabs/, 'the agent stays where it was');
assert.match(await works('tabs', { tab: plain }), /^# Leaf\n[^]*button Leaf button/);
assert.equal(await works('click', { target: 'role:button:Leaf' }), 'ok');
assert.match(await works('snapshot'), /clicked true/);
assert.deepEqual(await tabList(), [`1 "Tabs" ${home}tabs`, `${plain} "Leaf" ${home}leaf (current)`]);
assert.match(await works('tabs', { tab: 1 }), /^# Tabs/);
assert.equal(await works('click', { target: 'role:button:Press' }), 'ok');
assert.match(await works('snapshot'), /pressed/);
// An alert in one tab doesn't stop the one that opened it.
const noisy = await works('click', { target: 'role:button:Noisy' });
assert.match(await works('snapshot'), /^# Tabs/);
assert.match(await works('tabs', { tab: tabNumber(noisy) }), /^# Noise over\n[^]*Quiet now/);
await refuses('tabs', { tab: 99 }, /no tab 99.*1, \d/);
// Closing the current tab goes back to the one that opened it, and says so.
assert.match(await works('tabs', { tab: tabNumber(noisy), close: true }), /^# Tabs/);
let closer = tabNumber(await works('click', { target: 'text:Closer' }));
await works('tabs', { tab: closer });
const finish = /(e\d+) button Finish\n/.exec(await works('snapshot'))[1];
assert.match(await works('click', { target: finish }), new RegExp(`^ok\\nTab ${closer} closed\\. Now on tab 1: ${home}tabs`));
assert.match(await works('snapshot'), /^# Tabs[^]*told by the tab/);
// A tab that closes between commands never leaves the next click to land on another page.
closer = tabNumber(await works('click', { target: 'text:Closer' }));
await works('tabs', { tab: closer });
await works('click', { target: 'text:Finish later' });
await new Promise(done => setTimeout(done, 800));
await refuses('click', { target: 'role:button:Press' }, new RegExp(`Tab ${closer} closed before this, so this wasn't done\\.\\nTab ${closer} closed. Now on tab 1`));
assert.match(await works('snapshot'), /told by the tab/);
assert.equal(await works('click', { target: 'role:button:Press' }), 'ok');
// The agent can open its own, and closing the last one leaves an empty tab to go on from.
assert.match(await works('open', { url: home + 'large', new_tab: true }), /^# Large/);
assert.match(await works('tabs', { tab: 1 }), /^# Tabs[^]*pressed/);
while ((await tabList()).length > 1) await works('tabs', { tab: +/^(\d+)/.exec((await tabList()).at(-1))[1], close: true });
await works('tabs', { tab: 1, close: true });
assert.equal((await tabList()).length, 1);
assert.match(await works('open', { url: home + 'large' }), /^# Large/);

// Sessions keep logins apart. A page's pop-up shares its session, and so does an agent's new tab.
const who = 'document.cookie + "/" + localStorage.who';
const signIn = name => works('evaluate', { expression: `document.cookie = 'who=${name}'; localStorage.who = '${name}'; 1` });
await works('open', { url: home + 'large' });
await signIn('ann');
await works('open', { url: home + 'large', session: 'bob', new_tab: true });
assert.equal((await tabList()).length, 2, 'a new session opens one tab');
assert.equal(await works('evaluate', { expression: who }), '"/undefined"');
await signIn('bob');
await works('evaluate', { expression: "window.open('/large'); 1" });
await works('snapshot');
const bobs = (await tabList()).filter(line => /^\d+ \[bob\] "/.test(line));
assert.equal(bobs.length, 2);
await works('tabs', { tab: +/^\d+/.exec(bobs[1])[0] });
assert.match(await works('evaluate', { expression: who }), /who=bob\/bob/);
await works('open', { url: home + 'large', new_tab: true });
assert.match(await works('evaluate', { expression: who }), /who=bob\/bob/);
await works('open', { url: home + 'large', session: 'main' });
assert.match(await works('evaluate', { expression: who }), /who=ann\/ann/);
assert.equal((await tabList()).filter(line => /^\d+ \[main\] /.test(line)).length, 1, 'the tab main had is used again');
// The login outlives the session's tabs.
for (const line of (await tabList()).filter(line => line.includes('[bob]'))) await works('tabs', { tab: +/^\d+/.exec(line)[0], close: true });
await works('open', { url: home + 'large', session: 'bob' });
assert.match(await works('evaluate', { expression: who }), /who=bob\/bob/);
// When a tab closes by itself, the agent hears whose login it has now.
await works('evaluate', { expression: "window.open('/large'); 1" });
await works('snapshot');
await works('tabs', { tab: +/^\d+/.exec((await tabList()).at(-1))[0] });
await works('evaluate', { expression: 'setTimeout(() => window.close(), 50); 1' });
await new Promise(done => setTimeout(done, 400));
assert.match(await works('snapshot'), /closed\. Now on tab \d+ \[bob\]: /);

// A crashed page can be left behind for a new tab, which works in full.
// Chrome calls this page load aborted, and reports the crash a little later.
await refuses('open', { url: 'chrome://crash' }, /ERR_ABORTED|crashed/);
await refuses('snapshot', {}, /crashed. Open a page in a new tab/);
assert.match(await works('tabs'), /\(current\)/);
assert.match(await works('open', { url: home + 'form', new_tab: true }), /^# Form/);
await works('evaluate', { expression: "setTimeout(() => { confirm('Still there?'); fetch('/after-crash') }, 100); 1" });
await new Promise(done => setTimeout(done, 800));
assert.ok(asked.includes('/after-crash'), 'the new tab is looked after between commands');

// A long page comes in parts, and any part can be read.
const start1 = await works('open', { url: home + 'long' });
assert.ok(start1.length < 11000, `the first part is ${start1.length} long`);
const parts = +/part 1 of (\d+)\. .*part 2 .*part \1 /.exec(start1)[1];
const all = [start1];
for (let part = 2; part <= parts; part++) all.push(await works('snapshot', { part }));
for (let i = 0; i < 2000; i++) assert.equal(all.join('\n').split(`\nLine ${i} of`).length, 2, `line ${i} appears once`);
assert.equal(await works('click', { target: /(e\d+) button The end$/.exec(all.at(-1))[1] }), 'ok');
await refuses('snapshot', { part: parts + 1 }, /only \d+ parts/);
await refuses('snapshot', { part: 'two' }, /number/);

// A search finds lines anywhere on a long page, with the lines around them.
assert.equal(await works('snapshot', { find: 'line 1234 OF' }), `# Long\n${home}long\n…\n` + [1232, 1233, 1234, 1235, 1236].map(i => `Line ${i} of the report`).join('\n') + '\n…');
assert.match(await works('snapshot', { find: 'no such words' }), /^Nothing on the page contains "no such words"/);

// Each match comes with the heading it's under, so it isn't mistaken for part of the next one.
await works('open', { url: home + 'list' });
assert.equal(await works('snapshot', { find: 'opened by first' }), `# List\n${home}list\n### First\n…\nOpen\nNumber\nOpened by First\n### Second\nStatus\n…`);

const real = await works('open', { url: home + 'real' });
for (const line of ['link upvote', 'link Logo', 'link Star', 'link /some/page', 'clickable Pick me', 'link Inner link', 'checkbox Agree', 'clickable Forward', 'button Slotted']) assert.match(real, new RegExp(`\\ne\\d+ ${line}\\n`));
assert.doesNotMatch(real, /\n[|()]\n|clickable (Inner|Agree)/);
assert.match(real, /the end of it/);
assert.match(real, /## Card\n.*Slotted\nand text\nDefault\n/);
assert.doesNotMatch(real, /anchor/);
assert.match(await works('open', { url: home + 'blank' }), /Here at last/);
await works('open', { url: home + 'real' });
for (const name of ['Scroll linked', 'Pick me']) assert.equal(await works('click', { target: new RegExp(`(e\\d+) \\w+ ${name}`).exec(real)[1] }), 'ok');
assert.match(await works('snapshot'), /button Went[^]*clickable Picked/);
assert.equal(await works('fill', { target: 'role:searchbox:Find', text: 'x' }), 'ok');
let since = performance.now();
await refuses('click', { target: '#missing' }, /not found/);
assert.ok(performance.now() - since < 12000, 'a missing element is reported soon');
since = performance.now();
assert.match(await works('open', { url: home + 'hangs' }), /Ready to read[^]*The page is still loading/);
assert.ok(performance.now() - since < 17000, 'a page that never finishes loading can still be used');

// Every kind of iframe works like the rest of the page.
await works('open', { url: home + 'frames' });
let view = '';
for (let i = 0; i < 40 && view.split('button Leaf button').length < 4; i++) view = await works('snapshot');
assert.equal(view.split('iframe Box').length, 4, view);
const boxes = [...view.matchAll(/Inside iframe (f\d+): Box\n(\S+)/g)];
assert.deepEqual(boxes.map(m => m[2]).sort(), [home, otherPort, otherSite].map(site => site + 'box').sort(), 'hidden and tiny iframes are left out');
for (const [, frame] of boxes) {
  const ref = what => new RegExp(`(${frame}e\\d+) ${what}`).exec(view)[1];
  assert.equal(await works('fill', { target: ref('textbox Word'), text: 'old' }), 'ok');
  assert.equal(await works('type', { target: ref('textbox Word'), text: 'plum' }), 'ok');
  assert.equal(await works('press', { key: 's' }), 'ok');
  assert.equal(await works('select', { target: ref('select Pick'), option: 'Two' }), 'ok');
  assert.equal(await works('click', { target: ref('button Send') }), 'ok');
}
for (const [, ref] of view.matchAll(/(f\d+e\d+) button Leaf button/g)) assert.equal(await works('click', { target: ref }), 'ok');
assert.equal(await works('click', { target: 'role:button:Outside' }), 'ok');
view = await works('snapshot');
assert.equal(view.split('button true plums').length, 4, view);
assert.equal(view.split('select Pick = Two').length, 4, view);
assert.equal(view.split('button clicked true').length, 4, view);

// Something over an iframe is never clicked by mistake, and a click that loads the iframe's next page waits for it.
for (const site of [home, otherSite]) {
  let inner = '';
  await works('open', { url: home + 'covered?' + site });
  for (let i = 0; i < 40 && !inner.includes('button Leaf'); i++) inner = await works('snapshot');
  await works('evaluate', { expression: 'setTimeout(() => cover.remove(), 500)' });
  assert.equal(await works('click', { target: 'f1e1' }), 'ok');
  assert.match(await works('snapshot'), /^# Covered\n[^]*button clicked true/);
  await works('open', { url: home + 'around?' + site });
  for (let i = 0; i < 40 && !inner.includes('link Next'); i++) inner = await works('snapshot');
  assert.equal(await works('wait', { target: 'f1e1' }), 'ok');
  assert.equal(await works('click', { target: 'f1e1' }), 'ok');
  assert.match(await works('snapshot'), /Worth the wait/);
  await refuses('click', { target: 'f1e1' }, /take a new snapshot/);
}
await works('open', { url: home + 'frames' });
await works('snapshot');
await refuses('click', { target: 'f99e1' }, /take a new snapshot/);
const gone = /(f\d+e\d+) button Send|(f\d+e\d+) button true/.exec(view).slice(1).find(Boolean);
await works('evaluate', { expression: "document.querySelectorAll('iframe').forEach(f => f.remove())" });
await refuses('click', { target: gone }, /take a new snapshot/);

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
for (const server of servers) { server.closeAllConnections(); server.close(); }
console.log(`PASS mcp: ${tools.length} tools`);

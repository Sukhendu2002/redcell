// Proof that a Node.js package can drive the Blood program over stdio, the way esbuild works.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
export function connect(bin) {
  const p = spawn(bin, ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = new Map(); let id = 0;
  createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); waiting.get(m.id)?.(m); waiting.delete(m.id); });
  const call = (name, args = {}) => new Promise((ok, no) => {
    waiting.set(++id, m => m.result?.isError || m.error ? no(new Error(m.error?.message ?? m.result.content[0].text)) : ok(m.result.content[0].text));
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n');
  });
  return { goto: url => call('open', { url }), click: target => call('click', { target }), fill: (target, text) => call('fill', { target, text }),
    evaluate: async expression => JSON.parse(await call('evaluate', { expression })), close: () => new Promise(r => { p.on('exit', r); p.stdin.end(); }) };
}
if (process.argv[2]) {
  const page = connect(process.argv[2]);
  await page.goto('data:text/html,<input id=q><button onclick="window.n=(window.n||0)+1">hi</button>');
  await page.fill('#q', 'from Node ✓');
  let t = performance.now(); for (let i = 0; i < 1000; i++) await page.evaluate(i + '+1');
  const e = performance.now() - t; t = performance.now();
  for (let i = 0; i < 1000; i++) await page.click('button');
  const c = performance.now() - t; let err = ''; try { await page.evaluate('nope()'); } catch (x) { err = x.message.slice(0, 60); }
  console.log({ value: await page.evaluate('q.value'), clicks: await page.evaluate('n'), evaluate_ms_1000: e, click_ms_1000: c, err });
  await page.close();
}

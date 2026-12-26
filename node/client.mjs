// Drives the `redcell` program from Node.js, over its MCP server on stdio.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { program } from './program.mjs';
// `bin` is only needed for a copy of Red Cell you built yourself.
export function connect(bin = program()) {
  const p = spawn(bin, ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = new Map(); let id = 0;
  createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); waiting.get(m.id)?.(m); waiting.delete(m.id); });
  const call = (name, args = {}) => new Promise((ok, no) => {
    waiting.set(++id, m => m.result?.isError || m.error ? no(new Error(m.error?.message ?? m.result.content[0].text)) : ok(m.result.content[0].text));
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n');
  });
  return { goto: url => call('open', { url }), click: target => call('click', { target }), fill: (target, text) => call('fill', { target, text }),
    evaluate: async expression => JSON.parse(await call('evaluate', { expression })), close: () => new Promise(r => { p.on('exit', r); p.stdin.end(); }) };
}

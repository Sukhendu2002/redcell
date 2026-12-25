// Checks the Node.js client: values, 1,000 clicks and errors.
import assert from 'node:assert/strict';
import { connect } from '../node/client.mjs';

const page = connect('./redcell');
await page.goto('data:text/html,<input id=q><button onclick="window.n=(window.n||0)+1">hi</button>');
await page.fill('#q', 'from Node ✓');
let start = performance.now();
for (let i = 0; i < 1000; i++) assert.equal(await page.evaluate(i + '+1'), i + 1);
const evaluate = performance.now() - start;
start = performance.now();
for (let i = 0; i < 1000; i++) await page.click('button');
const click = performance.now() - start;
assert.equal(await page.evaluate('q.value'), 'from Node ✓');
assert.equal(await page.evaluate('n'), 1000);
await assert.rejects(page.evaluate('nope()'), /ReferenceError/);
await page.close();
console.log(`PASS node client: ${(evaluate / 1000).toFixed(2)} ms per evaluate, ${(click / 1000).toFixed(2)} ms per click`);

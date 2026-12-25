// Adds 50 todos to a React page. Needs `tests/site` served on 127.0.0.1:8123.
import assert from 'node:assert/strict';
import { connect } from '../node/client.mjs';

const page = connect('./redcell');
await page.goto('http://127.0.0.1:8123/react.html');
for (let i = 0; i < 50; i++) {
  await page.fill('#t', 'todo ' + i);
  await page.click('button');
}
await new Promise(done => setTimeout(done, 50));
const state = await page.evaluate("[document.querySelectorAll('li').length, document.querySelector('li:last-child').textContent, t.value]");
assert.deepEqual(state, [50, 'todo 49', '']);
await page.close();
console.log('PASS react: 50 todos');

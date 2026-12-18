import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');

test('one screen-snip capture runs at a time so a single selection cannot start several price checks', () => {
  assert.match(main, /let snipCheckInFlight = false;/);
  const start = main.indexOf('async function openSnipCheck()');
  const end = main.indexOf('function closePrice()', start);
  assert.ok(start > 0 && end > start, 'openSnipCheck body is present');
  const body = main.slice(start, end);
  assert.match(body, /if \(snipCheckInFlight\) \{[\s\S]*?return;[\s\S]*?\}/);
  assert.match(body, /snipCheckInFlight = true;/);
  assert.match(body, /finally \{[\s\S]*?snipCheckInFlight = false;[\s\S]*?\}/);
  assert.match(body, /snip-busy/);
});

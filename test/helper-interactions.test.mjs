import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const tasks = fs.readFileSync(new URL('../src/renderer/js/tasks.js', import.meta.url), 'utf8');
const styles = fs.readFileSync(new URL('../src/renderer/styles/tasks.css', import.meta.url), 'utf8');
const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');

test('Helper minimize collapses to its header and stays clickable to reopen', () => {
  assert.match(tasks, /let collapsed = false;/);
  assert.match(tasks, /classList\.toggle\('is-collapsed', collapsed\)/);
  assert.match(tasks, /collapsed = true;[\s\S]*?syncCollapsed\(\);[\s\S]*?fit\(\);/);
  assert.match(tasks, /if \(!collapsed \|\| event\.target\.closest\('button'\)\) return;/);
  assert.match(styles, /\.tasks-shell\.is-collapsed \.tasks-tools/);
  assert.match(styles, /\.tasks-shell\.is-collapsed \.tasks-list/);
  assert.match(styles, /\.tasks-shell\.is-collapsed \.tasks-head \{[\s\S]*?-webkit-app-region: no-drag;/);
  assert.match(main, /Math\.max\(48, Math\.min\(640, value\)\)/);
});

test('every non-divider Helper step can be toggled manually and refreshes the real campaign state', () => {
  assert.match(tasks, /const item = event\.target\.closest\('\[data-task-id\]'\)/);
  assert.match(tasks, /const nextDone = !item\.classList\.contains\('is-done'\)/);
  assert.match(tasks, /campaignToggle\(\{ objectiveId: item\.dataset\.taskId, done: nextDone \}\)/);
  assert.match(tasks, /campaignState\(\)/);
  assert.match(tasks, /step\.done \? 'Click to mark not done' : 'Click to mark done'/);
  assert.match(styles, /\.tasks-item\[data-task-id\] \{ cursor: pointer; \}/);
});

test('not-done guide text is brass-tinted while done text stays muted and struck through', () => {
  assert.match(styles, /\.tasks-text \{ color: color-mix\(in srgb, var\(--brass-bright\) 72%, var\(--title\)\); \}/);
  assert.match(styles, /\.tasks-item\.is-optional \.tasks-text \{ color: color-mix\(in srgb, var\(--brass-bright\) 64%, var\(--title\)\); \}/);
  assert.match(styles, /\.tasks-item\.is-done \.tasks-text \{ color: var\(--muted\); text-decoration: line-through;/);
});

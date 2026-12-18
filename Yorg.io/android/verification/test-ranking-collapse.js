const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const file = process.argv[2];
if (!file) throw new Error('Usage: node test-ranking-collapse.js INDEX_HTML [baseline]');
const html = fs.readFileSync(file, 'utf8');
const isBaseline = process.argv[3] === 'baseline';

if (isBaseline) {
  assert.match(html, /@media\s*\(max-width:650px\)\s*\{#leaderboard\{display:none/);
  console.log('PASS: baseline hides the in-game leaderboard below 650px');
  process.exit(0);
}

assert.match(html, /<div id=leaderboardPanel[^>]*>[\s\S]*?<button id=leaderboardToggle type=button aria-controls=leaderboard aria-expanded=true>收起排行榜<\/button>[\s\S]*?<div id=leaderboard class=noselect><\/div>/);
assert.doesNotMatch(html, /@media\s*\(max-width:650px\)\s*\{#leaderboard\{display:none/);
assert.match(html, /#leaderboardPanel\.collapsed #leaderboard\{display:none!important\}/);
assert.match(html, /#leaderboardToggle\{[^}]*min-width:44px;min-height:44px/);
assert.match(html, /#leaderboardToggle:focus-visible\{outline:2px solid/);
assert.match(html, /@media \(max-width:650px\)\{#leaderboardPanel\{[^}]*max-width:calc\(100vw - 16px\)\}#leaderboard\{max-height:42vh;overflow:auto\}/);

const marker = '  <script>\n    (function () {\n      var panel = document.getElementById("leaderboardPanel");';
const start = html.indexOf(marker);
assert.notEqual(start, -1, 'toggle script exists');
const end = html.indexOf('  </script>', start);
assert.notEqual(end, -1, 'toggle script closes');
const script = html.slice(start + '  <script>'.length, end);

const attrs = { 'aria-expanded': 'true' };
const listeners = {};
const classes = new Set();
const panel = { classList: {
  toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
  contains(name) { return classes.has(name); }
} };
const toggle = {
  textContent: '收起排行榜',
  addEventListener(type, fn) { listeners[type] = fn; },
  getAttribute(name) { return attrs[name] ?? null; },
  setAttribute(name, value) { attrs[name] = value; }
};
const document = { getElementById(id) { return id === 'leaderboardPanel' ? panel : id === 'leaderboardToggle' ? toggle : null; } };
vm.runInNewContext(script, { document });
assert.equal(attrs['aria-expanded'], 'true');
assert.equal(toggle.textContent, '收起排行榜');
assert.equal(panel.classList.contains('collapsed'), false);
assert.equal(typeof listeners.click, 'function');
listeners.click();
assert.equal(attrs['aria-expanded'], 'false');
assert.equal(toggle.textContent, '展开排行榜');
assert.equal(panel.classList.contains('collapsed'), true);
listeners.click();
assert.equal(attrs['aria-expanded'], 'true');
assert.equal(toggle.textContent, '收起排行榜');
assert.equal(panel.classList.contains('collapsed'), false);
console.log('PASS: initial expanded state; click collapses and expands; accessible state and labels stay synchronized');
console.log('PASS: mobile control has a 44px target, visible keyboard focus, and a bounded scrollable list');

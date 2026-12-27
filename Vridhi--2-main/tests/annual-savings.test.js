#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'modules', 'annual-savings', 'annual-savings.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appCore = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const renderer = appCore.indexOf('function repRows()');
const moduleScript = html.search(/<script src="modules\/annual-savings\/annual-savings\.js\?v=\d+"><\/script>/);
const appCoreTag = html.search(/<script src="modules\/app-core\/app\.js\?v=\d+"><\/script>/);
const bodyEnd = html.indexOf('</body>');
assert.ok(renderer >= 0 && appCoreTag >= 0 && moduleScript > appCoreTag && bodyEnd > moduleScript, 'Annual Savings module loads after the report renderer');
assert.ok(!html.includes('<script id="vr-sav">'), 'Annual Savings logic is no longer duplicated inline');

const assets = [
  { type: 'fund', cat: 'Equity', add: 100, madd: 10, fi: { act: true, yp: true, n: 12 } },
  { type: 'fund', cat: 'Debt', add: 500, madd: 25, fi: { act: true, yp: false, n: 8 } },
  { type: 'gratuity', cat: 'Gratuity', add: 999, madd: 99, fi: { act: true, yp: true, n: 12 } },
  { type: 'fund', cat: 'Paused', add: 100, madd: 10, fi: { act: false, yp: true, n: 12 } }
];
const listeners = {};
const ordered = ['Equity', 'Debt'];
const window = {
  RCOLS: { catOrder: categories => categories.slice().reverse() },
  repNone: () => '<div>Please select at least one investment.</div>'
};
const context = {
  window,
  RCOLS: window.RCOLS,
  S: {
    start: 2026,
    assets,
    members: [{ name: 'Self' }]
  },
  CATS: ['Debt', 'Equity'],
  UI: { rk: 'a', rq: '', rd: 1 },
  document: { addEventListener(name, callback) { listeners[name] = callback; } },
  repSel: () => ({ idx: [0, 1, 2, 3], none: false }),
  calc: () => ({
    ri: 1,
    rows: [
      { age: [30], add: 0 },
      { age: [31], add: 0 },
      { age: [32], add: 0 }
    ]
  }),
  fyInfo: asset => asset.fi,
  f: value => '₹ ' + String(value),
  rf: value => String(value),
  esc: value => String(value),
  escn: value => String(value),
  rvTog: () => '',
  rsDrops: () => ''
};
vm.createContext(context);
vm.runInContext(source, context);

const data = window.repSavData();
assert.deepStrictEqual(Array.from(data.cats), ordered, 'Categories follow the saved custom ordering');
assert.strictEqual(data.rows[0].fy, 'FY 2026-27', 'Annual rows use April-to-March financial years');
assert.strictEqual(data.rows[0].age, '31', 'Age is displayed at the end of the financial year');
assert.strictEqual(data.rows[0].by.Equity, 220, 'Yearly and monthly contributions are combined');
assert.strictEqual(data.rows[0].by.Debt, 200, 'Monthly-only contributions are counted for active months');
assert.strictEqual(data.rows[0].tot, 420, 'Year total sums contributions across categories');
assert.strictEqual(data.rows[0].ret, true, 'Retirement year is marked');
assert.strictEqual(data.rows[0].by.Gratuity, undefined, 'Gratuity and paused holdings are excluded');
const markup = window.repSavRows();
assert.ok(markup.includes('Annual savings schedule') && markup.includes('Retired'), 'Report table includes its title and retirement marker');
assert.ok(markup.includes('Age<br><span class="rt-sub">Self</span>') &&
  markup.includes('<td class="rt-num">') && markup.includes('<td class="rt-num"><b>'),
  'Savings schedule uses a muted age sub-label and right-aligns numeric columns');
assert.ok(markup.includes('<td>220</td>') && !markup.includes('₹'), 'Annual savings amounts omit currency symbols');
assert.ok(listeners.click, 'CSV export click handler is registered');
assert.strictEqual(typeof window.repSav, 'function', 'Report renderer interface remains available');

// GP-H02 regression: custom category with quote/event payload must be escaped inside data-rk
const htmlEsc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const evilCat = 'A" onclick="x';
const xssWindow = { repNone: () => '' };
const xssContext = {
  window: xssWindow,
  S: { start: 2026, assets: [{ type: 'fund', cat: evilCat, add: 100, madd: 0 }], members: [{ name: 'Self' }] },
  CATS: [evilCat],
  UI: { rk: 'a', rq: '', rd: 1 },
  document: { addEventListener() {} },
  repSel: () => ({ idx: [0], none: false }),
  calc: () => ({ ri: 0, rows: [{ age: [30], add: 0 }, { age: [31], add: 100 }] }),
  fyInfo: () => ({ act: true, yp: true, n: 12 }),
  f: value => String(value),
  rf: value => String(value),
  esc: htmlEsc,
  escn: htmlEsc,
  rvTog: () => '',
  rsDrops: () => ''
};
vm.createContext(xssContext);
vm.runInContext(source, xssContext);
const xssMarkup = xssWindow.repSavRows('table');
assert.ok(xssMarkup.includes('data-rk="c:A&quot; onclick=&quot;x"'), 'data-rk escapes double quotes in custom category names');
assert.ok(!xssMarkup.includes('onclick="'), 'repSavRows output contains no raw onclick=" attribute breakout');

// GP-M01 regression: reject Object.prototype keys in cleanCats and use Object.create(null) / hasOwnProperty downstream
const cleanCatsMatch = appCore.match(/function cleanCats\(a\)\{[^\n]+\}/);
assert.ok(cleanCatsMatch, 'cleanCats() is present in app.js');
const ccSandbox = { CATS0: ['Equity', 'Fixed income', 'Retirement', 'Gold / Metal', 'Cash', 'Other'] };
vm.createContext(ccSandbox);
vm.runInContext(cleanCatsMatch[0], ccSandbox);
const cleaned = ccSandbox.cleanCats([
  { n: 'toString', c: '#112233' },
  { n: '__proto__', c: '#112233' },
  { n: 'constructor', c: '#112233' },
  { n: 'valueOf', c: '#112233' },
  { n: 'Real estate', c: '#112233' }
]);
assert.deepStrictEqual(JSON.parse(JSON.stringify(cleaned)), [{ n: 'Real estate', c: '#112233' }], 'cleanCats rejects Object.prototype keys and preserves valid categories');

const protoWindow = { repNone: () => '' };
const protoContext = {
  window: protoWindow,
  S: { start: 2026, assets: [{ type: 'fund', cat: 'toString', add: 100000, madd: 0 }], members: [{ name: 'Self' }] },
  CATS: ['toString'],
  UI: { rk: 'a', rq: '', rd: 1 },
  document: { addEventListener() {} },
  repSel: () => ({ idx: [0], none: false }),
  calc: () => ({ ri: 0, rows: [{ age: [30], add: 0 }, { age: [31], add: 100000 }] }),
  fyInfo: () => ({ act: true, yp: true, n: 0 }),
  f: value => String(value),
  rf: value => String(value),
  esc: value => String(value),
  escn: value => String(value),
  rvTog: () => '',
  rsDrops: () => ''
};
vm.createContext(protoContext);
vm.runInContext(source, protoContext);
const protoData = protoWindow.repSavData();
assert.strictEqual(Object.getPrototypeOf(protoData.rows[0].by), null, 'annual-savings per-row category map has null prototype');
assert.strictEqual(protoData.rows[0].by.toString, 100000, 'annual-savings sums toString category numerically instead of string-concatenating');

const rfSource = fs.readFileSync(path.join(root, 'modules', 'report-filters', 'report-filters.js'), 'utf8');
const rfWindow = {};
const rfCtx = {
  window: rfWindow,
  S: { assets: [{ id: 1, name: 'X', cat: 'toString' }] },
  UI: { msd: null, rsel: null },
  CATS: ['toString'],
  CC: {},
  repSel: () => ({ all: true, none: false, idx: [0] }),
  esc: value => String(value),
  escn: value => String(value),
  document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } }
};
rfCtx.window = rfCtx;
vm.createContext(rfCtx);
vm.runInContext(rfSource, rfCtx);
const dropHtml = rfCtx.rsDrops();
assert.ok(dropHtml.includes('background:var(--mu)') && !dropHtml.includes('function toString'), 'report-filters guards CC lookup with hasOwnProperty');

console.log('  ok   Annual Savings Schedule module preserves report calculations and interfaces');

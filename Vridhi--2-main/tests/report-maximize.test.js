#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'modules', 'report-maximize', 'report-maximize.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const landingStyles = fs.readFileSync(path.join(root, 'modules', 'landing', 'landing.css'), 'utf8');
const yearByYearStyles = fs.readFileSync(path.join(root, 'modules', 'retirement-planner', 'year-by-year.css'), 'utf8');
const plannerUI = ['ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js', 'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'].map(f => fs.readFileSync(path.join(root, 'modules', 'retirement-planner', f), 'utf8')).join('\n');
const baseStyles = fs.readFileSync(path.join(root, 'modules', 'app-shell', 'base.css'), 'utf8');
const maxStyles = fs.readFileSync(path.join(root, 'modules', 'report-maximize', 'report-maximize.css'), 'utf8');
const moduleScript = html.indexOf('<script src="modules/report-maximize/report-maximize.js?v=137"></script>');
const reportMarkup = html.indexOf('<script id="vr-rep-max">');
const bodyEnd = html.indexOf('</body>');
assert.ok(moduleScript >= 0 && bodyEnd > moduleScript, 'Report maximize module loads before the document ends');
assert.ok(reportMarkup < 0, 'Report maximize logic is no longer duplicated inline');
assert.ok(landingStyles.includes('#rp-max') && landingStyles.includes('#fh-max') && landingStyles.includes('#hy-max'), 'Existing maximize controls remain styled');
assert.ok(source.includes("m.querySelector('[data-rpx]')"), 'Report maximize control targets the report card header');
assert.match(yearByYearStyles, /\.hz-wrap\{[^}]*overflow-x:auto!important/);
assert.match(yearByYearStyles, /\.hz-wrap\{[^}]*max-height:calc\(100dvh - 190px\)!important;overflow-y:auto!important/);
assert.match(yearByYearStyles, /\.hz-t\.rt\{font-size:12px;width:100%;min-width:0\}/);
assert.match(yearByYearStyles, /\.hz-t thead th\{[^}]*position:sticky;top:0!important;z-index:3/);
assert.match(yearByYearStyles, /body\[data-fz\]:not\(\[data-fz="0"\]\) main#m:not\(\.vr-rmax\) #hz-rows \.hz-wrap \.hz-t :is\(th,td\):nth-child\(1\)\{left:0/);
assert.match(yearByYearStyles, /body\[data-fz\]:not\(\[data-fz="0"\]\) main#m:not\(\.vr-rmax\) #hz-rows \.hz-wrap \.hz-t :is\(th,td\):nth-child\(2\)\{left:44px/);
assert.match(yearByYearStyles, /th\.hz-w,html body \.hz-t\.rt td\.hz-w\{[^}]*min-width:140px;max-width:240px/);
assert.ok(plannerUI.includes('data-hzcb') &&
  plannerUI.includes('data-hzca') &&
  plannerUI.includes('data-hzg') &&
  plannerUI.includes('id="hzp"'),
  'Year-by-year report offers working Columns dropdown and Phase filter controls');
assert.ok(!baseStyles.includes('.rt th{top:auto!important}'), 'base.css does not globally disable sticky .rt header top:0');
assert.ok(maxStyles.includes('html body main#m.vr-rmax #rr.mw table.rt th{position:sticky;top:0!important;z-index:3}'), 'report-maximize.css pins maximized #rr.mw table.rt headers');
assert.ok(maxStyles.includes('@media print') && maxStyles.includes('max-height:none!important;overflow:visible!important'), 'Print/PDF mode expands .rt report wrappers cleanly');
for (const [name, cssText] of [['base.css', baseStyles], ['year-by-year.css', yearByYearStyles], ['report-maximize.css', maxStyles]]) {
  const clean = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const open = (clean.match(/\{/g) || []).length;
  const close = (clean.match(/\}/g) || []).length;
  assert.strictEqual(open, close, name + ' has balanced CSS braces');
}

const listeners = {};
const stored = new Map([['vr-rep-max', '0']]);
let rafCallback;
const rpr = {
  children: [],
  appendChild(button) { this.children.push(button); },
  contains(button) { return this.children.includes(button); }
};
const mainClasses = {};
const main = {
  classList: { toggle(name, value) { mainClasses[name] = value; }, remove(name) { delete mainClasses[name]; }, contains(name) { return !!mainClasses[name]; } },
  querySelector(selector) { return selector === '[data-rpx]' ? rpr : null; },
  style: { getPropertyValue() { return ''; }, setProperty() {} }
};
class MutationObserver {
  constructor(callback) { this.callback = callback; }
  observe() {}
}
const document = {
  body: {},
  addEventListener(name, callback) { listeners[name] = callback; },
  createElement() {
    return {
      dataset: {},
      setAttribute() {},
      className: '',
      id: '',
      type: '',
      innerHTML: ''
    };
  },
  getElementById(id) { return id === 'm' ? main : rpr.children.find(button => button.id === id) || null; },
  querySelector() { return null; }
};
const context = {
  document,
  MutationObserver,
  localStorage: {
    getItem(key) { return stored.get(key) || null; },
    setItem(key, value) { stored.set(key, value); }
  },
  getComputedStyle() { return { backgroundColor: 'rgb(255, 255, 255)' }; },
  requestAnimationFrame(callback) { rafCallback = callback; return 1; }
};
vm.createContext(context);
vm.runInContext(source, context);

assert.ok(listeners.click && listeners.keydown && listeners.close, 'Maximize controls retain click, Escape, and dialog-close handling');
assert.strictEqual(typeof rafCallback, 'function', 'Initial report synchronization is queued');
assert.strictEqual(stored.get('vr-rep-max'), '0', 'Existing maximize preference is read without being overwritten on startup');
rafCallback();
assert.strictEqual(rpr.children.length, 1, 'Goal Planner report card header receives a maximize control');
assert.strictEqual(rpr.children[0].id, 'rp-max', 'The control is inserted beside the Copy as CSV icon in the report card');
assert.strictEqual(Boolean(mainClasses['vr-rmax']), false, 'The Goal Planner report view starts restored when its preference is off');

let prevented = false, stopped = false;
const button = { id: 'rp-max' };
listeners.click({
  target: { closest: selector => selector.includes(button.id) ? button : null },
  preventDefault() { prevented = true; },
  stopPropagation() { stopped = true; }
});
assert.ok(prevented && stopped, 'Maximize click is handled without triggering surrounding controls');
assert.strictEqual(stored.get('vr-rep-max'), '1', 'Click toggles and persists the shared maximize preference');
assert.strictEqual(mainClasses['vr-rmax'], true, 'Goal Planner report view maximizes from its card header control');
assert.strictEqual(rpr.children.length, 1, 'Toggling keeps a single maximize control in the card header');

console.log('  ok   report maximize module preserves preference and event handling');

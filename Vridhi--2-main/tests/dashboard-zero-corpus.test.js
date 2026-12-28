#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const engSrc = fs.readFileSync(path.join(root, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(root, 'modules', 'i18n', 'i18n.js'), 'utf8');
const lines = appSrc.split('\n');

const sliceLines = (startPrefix, endPrefix) => {
  const s = lines.findIndex((l) => l.startsWith(startPrefix));
  const e = lines.findIndex((l, i) => i > s && l.startsWith(endPrefix));
  assert.ok(s >= 0 && e > s, `Located ${startPrefix} .. ${endPrefix} in app.js`);
  return lines.slice(s, e).join('\n');
};

const addInfoLine = lines.findIndex((l) => l.startsWith('function addInfo('));
const addInfoBlock = lines.slice(addInfoLine, lines.findIndex((l, i) => i > addInfoLine && l.startsWith('let MSG='))).join('\n');
const ymLine = lines.find((l) => l.startsWith('const ym='));
const dtLine = lines.find((l) => l.startsWith('const dt='));
const yrsLeftLine = lines.find((l) => l.startsWith('const yrsLeft='));
const dzGoalBlock = sliceLines('const dzGoal=', 'function d1(');
const d1Block = sliceLines('function d1(', 'function d3(');
const runTrackBlock = sliceLines('function runTrack(', 'const aw=');
const d2Block = sliceLines('function d2(', 'function gpProfileBanner(');
const dashBlock = sliceLines('function dash(', 'function dzFill(');

const EMPTY_GROW = 'No savings yet. Add a holding or a contribution to see your projected growth.';

let S = null;
const UI = { tab: 'Dashboard', ab: 'now' };

const ctx = {
  window: {},
  Math, Number, String, Array, Object, Date, JSON,
  MSN: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  CC: { Equity: '#1f6feb', 'Fixed income': '#2f9e44', Retirement: '#0d9488', 'Gold / Metal': '#f08c00', Cash: '#d6336c', Other: '#868e96', 'Policy payouts': '#0891b2' },
  VRPolicy: { applyToRows() {}, hasPayouts: () => false, receivedBy: () => 0, receivedByYear: () => ({ m: {}, lump: {}, first: '' }) },
  cr: (n) => {
    const v = +n || 0;
    return v >= 1e7 ? '₹ ' + (v / 1e7).toFixed(2) + ' Cr' : v >= 1e5 ? '₹ ' + (v / 1e5).toFixed(2) + ' L' : '₹ ' + Math.round(v).toLocaleString('en-IN');
  },
  f: (n) => '₹ ' + Math.round(+n || 0).toLocaleString('en-IN'),
  mfmt: (ym) => ym,
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  DLC: () => 'en-IN',
  UN: (u, d) => d,
  UI,
  effYrs: (x) => x.yrs || 0,
  matOf: () => null,
  d3: () => '',
  runSvg: () => '',
  rlText: () => '60 Years',
  retNote: () => 'Each additional working year gives your portfolio more time to compound.',
  gpEmpty: () => '<div id="gp-empty">Welcome</div>',
  get S() { return S; }
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(engSrc, ctx);
vm.runInContext(`
  const PC = window.VRCalcCore;
  const mIx = PC.mIx;
  window.vrReportCalc = () => PC.calculate(S, { stage: () => 'Career', policy: VRPolicy, yearsOf: PC.yrsOf });
`, ctx);
vm.runInContext([
  addInfoBlock, ymLine, dtLine, yrsLeftLine,
  sliceLines('function ctx()', 'const rlText='),
  dzGoalBlock, d1Block, runTrackBlock, d2Block, dashBlock
].join('\n'), ctx);

function makeState(assets, ret = 60, goal = 50000000) {
  return {
    start: 2026, end: 2060, ret, retP: ret, goal,
    members: [{ id: 1, name: 'Client', role: 'Self', age: 50 }],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    policies: [], assets
  };
}

function renderAll(assets, opts = {}) {
  S = makeState(assets, opts.ret || 60, opts.goal || 50000000);
  if (opts.ab) UI.ab = opts.ab;
  const c = vm.runInContext('ctx()', ctx);
  const d1Html = vm.runInContext('d1', ctx)(c);
  const d2Html = vm.runInContext('d2', ctx)(c);
  const dashHtml = vm.runInContext('dash()', ctx);
  return { c, d1Html, d2Html, dashHtml };
}

function assertCleanNumbers(html, label) {
  assert.ok(!/\bInfinity\b/.test(html), `${label}: must not contain Infinity`);
  assert.ok(!/\bNaN\b/.test(html), `${label}: must not contain NaN`);
}

function growthText(d2Html) {
  const m = d2Html.match(/<p class="dz-ik">Projected growth<\/p><p>([^<]+)<\/p>/);
  assert.ok(m, 'Projected growth card found in d2 HTML');
  return m[1];
}

function corpusSub(d1Html) {
  const m = d1Html.match(/<p class="dz-ey">Current Corpus<\/p><p class="dz-kv">[^<]*<\/p><p class="dz-kc[^"]*">([^<]+)<\/p>/);
  assert.ok(m, 'Current Corpus subtitle found in d1 HTML');
  return m[1];
}

// 1. No holdings -> welcome screen
{
  S = makeState([]);
  const html = vm.runInContext('dash()', ctx);
  assert.strictEqual(html, '<div id="gp-empty">Welcome</div>', 'No holdings renders empty welcome screen');
  assertCleanNumbers(html, 'No holdings');
}
console.log('  ok   No holdings renders empty welcome screen');

// 2. ₹0 holding with NO contribution
{
  const { c, d1Html, d2Html } = renderAll([
    { id: 1, name: 'Empty', cat: 'Equity', value: 0, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  assert.strictEqual(c.r0.tot, 0);
  assert.strictEqual(c.rr.tot, 0);
  assert.strictEqual(corpusSub(d1Html), 'No savings yet');
  assert.ok(d1Html.includes('<p class="dz-kc">No savings yet</p>'), 'Empty state does not apply green dz-o tint');
  assert.strictEqual(growthText(d2Html), EMPTY_GROW);
  assert.ok(!d1Html.includes('asset group'), 'Must not mention asset group when corpus is 0');
  assert.ok(!growthText(d2Html).includes('×'), 'No × multiple when corpus is 0');
  assert.ok(d2Html.includes('No savings or contributions are planned yet; start investing regularly to work toward your target.'), 'Funding risk uses empty-state wording');
  assert.ok(!d2Html.includes('extending working years'), 'Funding risk must not suggest extending working years at ₹0');
  assert.ok(d2Html.includes('Add savings or a planned contribution to estimate when your target will be reached.'), 'Timing impact uses empty-state wording');
  assert.ok(!d2Html.includes('current savings pace'), 'Timing impact must not mention current savings pace at ₹0');
  assert.ok(d2Html.includes('No funded holdings yet. Add a holding with a balance above ₹ 0 to see your allocation.'), 'Allocation card shows Today empty-state message');
  assert.ok(d2Html.includes('aria-label="Asset allocation donut chart: no funded holdings yet"'), 'Allocation donut aria-label has no trailing colon');
  assert.ok(d2Html.includes('<p class="dz-sn">no savings yet</p>'), 'Donut center says no savings yet');
  assert.ok(!d2Html.includes('1 holdings'), 'Must not show "1 holdings"');
  assertCleanNumbers(d1Html + d2Html, '₹0 no contribution');

  const retAlloc = renderAll([
    { id: 1, name: 'Empty', cat: 'Equity', value: 0, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ], { ab: 'ret' });
  assert.ok(retAlloc.d2Html.includes('No projected balance by age 60. Add a holding or contribution to see projected allocation.'), 'Allocation card shows At retirement empty-state message');
  UI.ab = 'now';
}
console.log('  ok   ₹0 holding with no contributions shows empty-state wording across all Dashboard cards');

// 3. ₹0 holding with MONTHLY contribution
{
  const { c, d1Html, d2Html } = renderAll([
    { id: 1, name: 'SIP', cat: 'Equity', value: 0, add: 0, madd: 20000, amon: 4, ret: 0.08, yrs: 10, cmp: 'monthly', edate: '2026-12-28', mfrom: '2027-01', mto: '2036-03' }
  ]);
  assert.strictEqual(c.r0.tot, 0);
  assert.ok(c.rr.tot > 2200000, 'Projected corpus reflects monthly contributions');
  assert.strictEqual(corpusSub(d1Html), 'No current savings');
  const g = growthText(d2Html);
  assert.ok(g.startsWith('Planned contributions of '), `Expected planned-contribution growth text, got: ${g}`);
  assert.ok(!g.includes('×'), 'Monthly zero-start growth text must not contain ×');
  assertCleanNumbers(d1Html + d2Html, '₹0 monthly contribution');
}
console.log('  ok   ₹0 holding with monthly contribution shows planned-contribution growth without ×');

// 4. ₹0 holding with YEARLY contribution
{
  const { c, d1Html, d2Html } = renderAll([
    { id: 1, name: 'PPF', cat: 'Fixed income', value: 0, add: 150000, madd: 0, amon: 4, ret: 0.071, yrs: 10, cmp: 'ppf', edate: '2026-12-28', yfrom: '2027-04', yto: '2035-12' }
  ]);
  assert.strictEqual(c.r0.tot, 0);
  assert.ok(c.rr.tot > 1300000, 'Projected corpus reflects yearly contributions');
  assert.strictEqual(corpusSub(d1Html), 'No current savings');
  const g = growthText(d2Html);
  assert.ok(g.startsWith('Planned contributions of '), `Expected planned-contribution growth text, got: ${g}`);
  assert.ok(!g.includes('×'), 'Yearly zero-start growth text must not contain ×');
  assertCleanNumbers(d1Html + d2Html, '₹0 yearly contribution');
}
console.log('  ok   ₹0 holding with yearly contribution shows planned-contribution growth without ×');

// 5. One funded holding + one ₹0 holding in a different category -> "Across 1 asset group"
{
  const { c, d1Html, d2Html } = renderAll([
    { id: 1, name: 'MF', cat: 'Equity', value: 1000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' },
    { id: 2, name: 'FD', cat: 'Fixed income', value: 0, add: 0, madd: 0, amon: 4, ret: 0.07, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  assert.strictEqual(c.r0.tot, 1000000);
  assert.strictEqual(corpusSub(d1Html), 'Across 1 asset group');
  assert.ok(d1Html.includes('dz-kc dz-o'), 'Funded corpus retains green dz-o tint');
  assert.ok(d2Html.includes('<p class="dz-sn">1 holding</p>'), 'Donut center counts only funded holdings with singular grammar');
  assert.ok(!d2Html.includes('2 holdings') && !d2Html.includes('1 holdings'), 'Donut center avoids wrong count/pluralization');
  const g = growthText(d2Html);
  assert.ok(g.includes('Portfolio grows ') && g.includes('× from today'), `Funded growth text unchanged: ${g}`);
  assertCleanNumbers(d1Html + d2Html, '1 funded + 1 empty');
}
console.log('  ok   One funded + one ₹0 holding in different categories shows "Across 1 asset group" and "1 holding"');

// 6. Add, edit, and delete lifecycle
{
  // Add second funded category -> "Across 2 asset groups"
  const r1 = renderAll([
    { id: 1, name: 'MF', cat: 'Equity', value: 1000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' },
    { id: 2, name: 'FD', cat: 'Fixed income', value: 500000, add: 0, madd: 0, amon: 4, ret: 0.07, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  assert.strictEqual(corpusSub(r1.d1Html), 'Across 2 asset groups');
  assert.ok(r1.d2Html.includes('<p class="dz-sn">2 holdings</p>'), 'Donut center shows plural 2 holdings');

  // Edit second holding back to ₹0 -> "Across 1 asset group"
  const r2 = renderAll([
    { id: 1, name: 'MF', cat: 'Equity', value: 1000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' },
    { id: 2, name: 'FD', cat: 'Fixed income', value: 0, add: 0, madd: 0, amon: 4, ret: 0.07, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  assert.strictEqual(corpusSub(r2.d1Html), 'Across 1 asset group');

  // Delete funded holding (only ₹0 holding left) -> "No savings yet"
  const r3 = renderAll([
    { id: 2, name: 'FD', cat: 'Fixed income', value: 0, add: 0, madd: 0, amon: 4, ret: 0.07, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  assert.strictEqual(corpusSub(r3.d1Html), 'No savings yet');
  assert.strictEqual(growthText(r3.d2Html), EMPTY_GROW);
}
console.log('  ok   Subtitles and growth card update cleanly across add, edit, and delete');

// 7. Policy payouts only at retirement (no current value, no contributions)
{
  const prev = ctx.VRPolicy.receivedBy;
  const prevL = ctx.VRPolicy.receivedLumpBy;
  ctx.VRPolicy.receivedBy = (_s, rowNum) => (rowNum >= 5 ? 500000 : 0);
  ctx.VRPolicy.receivedLumpBy = (_s, rowNum) => (rowNum >= 5 ? 500000 : 0);
  const { d1Html, d2Html } = renderAll([
    { id: 1, name: 'Empty', cat: 'Equity', value: 0, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  ctx.VRPolicy.receivedBy = prev;
  ctx.VRPolicy.receivedLumpBy = prevL;
  const g = growthText(d2Html);
  assert.ok(g.startsWith('One-time policy payouts add '), `Policy-only growth text: ${g}`);
  assert.ok(!g.includes('×'));
  assertCleanNumbers(d1Html + d2Html, 'Policy payouts only');
}
console.log('  ok   Policy-only zero-corpus case avoids ×, Infinity, and NaN');

// 8. runTrack() guard when G === 0
{
  const rtHtml = vm.runInContext('runTrack', ctx)({ r0: { tot: 0 }, rr: { tot: 0 }, G: 0 });
  assertCleanNumbers(rtHtml, 'runTrack G=0');
  assert.ok(rtHtml.includes('projected 0 percent of goal'), 'runTrack outputs 0 percent safely when G=0');
}
console.log('  ok   runTrack() avoids Infinity and NaN when goal is 0');

// 9. i18n entries exist
assert.ok(i18nSrc.includes('"asset group":'), 'i18n has singular asset group');
assert.ok(i18nSrc.includes('"asset groups":'), 'i18n has plural asset groups');
assert.ok(i18nSrc.includes('"No savings yet":'), 'i18n has No savings yet');
assert.ok(i18nSrc.includes('"No current savings":'), 'i18n has No current savings');
assert.ok(i18nSrc.includes(`"${EMPTY_GROW}":`), 'i18n has empty-state growth message');
assert.ok(i18nSrc.includes('"No savings or contributions are planned yet; start investing regularly to work toward your target.":'), 'i18n has funding risk empty state');
assert.ok(i18nSrc.includes('"Add savings or a planned contribution to estimate when your target will be reached.":'), 'i18n has timing impact empty state');
assert.ok(i18nSrc.includes('"No funded holdings yet. Add a holding with a balance above ₹ 0 to see your allocation.":'), 'i18n has allocation empty state');
assert.ok(i18nSrc.includes('"no savings yet":'), 'i18n has lowercase no savings yet');
assert.ok(i18nSrc.includes('"policies only":'), 'i18n has policies only');
console.log('  ok   i18n includes Hindi translations for all new empty-state strings');

console.log('PASS  dashboard-zero-corpus.test.js');

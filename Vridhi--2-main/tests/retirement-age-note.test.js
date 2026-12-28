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

const retNoteStart = lines.findIndex((l) => l.startsWith('const RET_NOTE_COMP='));
const dupdEnd = lines.findIndex((l, i) => i > retNoteStart && l.startsWith('function stepRet('));
assert.ok(retNoteStart >= 0 && dupdEnd > retNoteStart, 'Located RET_NOTE_COMP..dupd block in app.js');
const block = lines.slice(retNoteStart, dupdEnd).join('\n');

const elements = {};
const doc = {
  activeElement: null,
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: (id) => elements[id] || null
};

const COMP_MSG = 'Each additional working year gives your portfolio more time to compound.';
const SAVE_MSG = 'Each additional working year adds active annual savings and extends the portfolio compounding horizon.';

let S = null;
let curCtx = null;

const ctx = {
  window: {},
  document: doc,
  Math, Number, String, Array, Object, Date, JSON,
  VRPolicy: { applyToRows() {}, hasPayouts: () => false },
  $: (sel) => (sel && sel[0] === '#' ? elements[sel.slice(1)] || null : null),
  tr: (s) => s,
  DLC: () => 'en-IN',
  d1: () => '',
  d2: () => '',
  d3: () => '',
  rlText: () => '60 Yrs',
  ctx: () => curCtx,
  get S() { return S; }
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(engSrc, ctx);
vm.runInContext('const mIx = window.VRCalcCore.mIx;', ctx);
vm.runInContext(block, ctx);

const core = ctx.VRCalcCore;
const calc = (s) => core.calculate(s, { stage: () => 'Career', policy: ctx.VRPolicy, yearsOf: core.yrsOf });

function makeState(assets, ret = 60) {
  return {
    start: 2026, end: 2060, ret, retP: ret, goal: 50000000,
    members: [{ id: 1, name: 'Client', role: 'Self', age: 50 }],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    policies: [], assets
  };
}

function resetDom() {
  for (const k of Object.keys(elements)) delete elements[k];
  for (const id of ['d1', 'd2', 'd3', 'rl', 'ranote', 'rm', 'rp', 'ra', 'goalcr']) {
    elements[id] = { innerHTML: '', textContent: '', value: '', min: '51', max: '84', disabled: false, style: {} };
  }
}

// 1. Precondition case: age 50 -> 60, goal ₹5 Cr, single holding ₹10,00,000 @ 8%, no contributions
{
  resetDom();
  S = makeState([
    { id: 1, name: 'Base', cat: 'Equity', value: 1000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  const D = calc(S);
  curCtx = { D, R: D.rows, rr: D.rows[D.ri], G: S.goal };
  const html = vm.runInContext('dash()', ctx);
  assert.ok(html.includes(`<p class="dz-note" id="ranote">${COMP_MSG}</p>`), 'No-contribution Dashboard shows compounding-only note');
  assert.ok(!html.includes('active annual savings'), 'No-contribution Dashboard must not mention active annual savings');
  assert.strictEqual(D.rows[D.ri + 1].add, 0, 'No additions in year after retirement');
  assert.ok(D.rows[D.ri].tot > 2000000 && D.rows[D.ri].tot < 2200000, 'Projected corpus calculation unchanged');
}
console.log('  ok   No contributions shows compounding-only note and preserves calculations');

// 2. Fixed end date at/before retirement (Mar 2036, retiring Apr 2036)
{
  resetDom();
  S = makeState([
    { id: 1, name: 'SIP', cat: 'Equity', value: 0, add: 0, madd: 20000, amon: 4, ret: 0.08, yrs: 10, cmp: 'monthly', edate: '2026-12-28', mfrom: '2027-01', mto: '2036-03' }
  ]);
  const D = calc(S);
  curCtx = { D, R: D.rows, rr: D.rows[D.ri], G: S.goal };
  assert.strictEqual(D.rows[D.ri + 1].add, 0, 'No additions after Mar 2036 end date');
  assert.strictEqual(vm.runInContext('retNote', ctx)(curCtx), COMP_MSG);
}
console.log('  ok   Fixed end date at/before retirement shows compounding-only note');

// 3. Fixed end date AFTER retirement (Mar 2040, retiring Apr 2036) — nextAdd > 0 but end date doesn't move with retirement age
{
  resetDom();
  S = makeState([
    { id: 1, name: 'SIP', cat: 'Equity', value: 500000, add: 0, madd: 20000, amon: 4, ret: 0.08, yrs: 14, cmp: 'monthly', edate: '2026-12-28', mfrom: '2027-01', mto: '2040-03' }
  ]);
  const D = calc(S);
  curCtx = { D, R: D.rows, rr: D.rows[D.ri], G: S.goal };
  assert.ok(D.rows[D.ri + 1].add > 0, 'Fixed-end-date SIP still contributes in row after retirement');
  assert.strictEqual(vm.runInContext('retNote', ctx)(curCtx), COMP_MSG, 'Fixed mto does not trigger savings wording');
  const html = vm.runInContext('dash()', ctx);
  assert.ok(html.includes(COMP_MSG) && !html.includes('active annual savings'));
}
console.log('  ok   Fixed monthly end date after retirement still shows compounding-only note');

// 4. Fixed yearly end date AFTER retirement
{
  resetDom();
  S = makeState([
    { id: 1, name: 'PPF', cat: 'Debt', value: 500000, add: 150000, madd: 0, amon: 4, ret: 0.071, yrs: 14, cmp: 'ppf', edate: '2026-12-28', yfrom: '2027-04', yto: '2040-12' }
  ]);
  const D = calc(S);
  curCtx = { D, R: D.rows, rr: D.rows[D.ri], G: S.goal };
  assert.ok(D.rows[D.ri + 1].add > 0, 'Fixed-end-date yearly addition still contributes in row after retirement');
  assert.strictEqual(vm.runInContext('retNote', ctx)(curCtx), COMP_MSG, 'Fixed yto does not trigger savings wording');
}
console.log('  ok   Fixed yearly end date after retirement still shows compounding-only note');

// 5. Open-ended / retirement-linked contribution with nextAdd > 0 shows savings wording; mixed fixed-cap case stays compounding-only
{
  resetDom();
  S = makeState([
    { id: 1, name: 'Open SIP', cat: 'Equity', value: 500000, add: 0, madd: 20000, amon: 4, ret: 0.08, yrs: 20, cmp: 'monthly', edate: '2026-12-28', mfrom: '2027-01', mto: '' }
  ]);
  const fakeD = { ri: 1, rows: [{ add: 0 }, { add: 0 }, { add: 240000 }] };
  curCtx = { D: fakeD, R: fakeD.rows, rr: fakeD.rows[1], G: S.goal };
  assert.strictEqual(vm.runInContext('retNote', ctx)(curCtx), SAVE_MSG, 'Open-ended monthly contribution shows savings wording');

  // dupd() refreshes #ranote live
  vm.runInContext('dupd()', ctx);
  assert.strictEqual(elements.ranote.textContent, SAVE_MSG, 'dupd() updates #ranote to savings wording');

  // Switching to open-ended yearly contribution also shows savings wording
  S = makeState([
    { id: 1, name: 'Open Yearly', cat: 'Equity', value: 500000, add: 100000, madd: 0, amon: 4, ret: 0.08, yrs: 20, cmp: 'annual', edate: '2026-12-28', yfrom: '2027-04', yto: '' }
  ]);
  vm.runInContext('dupd()', ctx);
  assert.strictEqual(elements.ranote.textContent, SAVE_MSG, 'dupd() updates #ranote for open-ended yearly contribution');

  // Mixed holding where yto caps yrsOf() does not move with retirement age
  S = makeState([
    { id: 1, name: 'Mixed', cat: 'Equity', value: 500000, add: 100000, madd: 20000, amon: 4, ret: 0.08, yrs: 14, cmp: 'annual', edate: '2026-12-28', mfrom: '2027-01', mto: '', yfrom: '2027-04', yto: '2040-12' }
  ]);
  vm.runInContext('dupd()', ctx);
  assert.strictEqual(elements.ranote.textContent, COMP_MSG, 'Fixed yto capping mixed holding shows compounding-only note');

  // Removing contributions updates #ranote back to compounding-only
  S = makeState([
    { id: 1, name: 'Base', cat: 'Equity', value: 1000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-12-28' }
  ]);
  const D = calc(S);
  curCtx = { D, R: D.rows, rr: D.rows[D.ri], G: S.goal };
  vm.runInContext('dupd()', ctx);
  assert.strictEqual(elements.ranote.textContent, COMP_MSG, 'dupd() resets #ranote when contributions are removed');
}
console.log('  ok   Open-ended contributions show savings wording and dupd() updates #ranote dynamically');

// 6. Hindi i18n entry exists for compounding-only note and preserves savings note entry
assert.ok(i18nSrc.includes(`"${COMP_MSG}":`), 'i18n.js has Hindi translation for compounding-only note');
assert.ok(i18nSrc.includes(`"${SAVE_MSG}":`), 'i18n.js keeps Hindi translation for savings note');
console.log('  ok   i18n.js includes Hindi translations for both notes');

console.log('PASS  retirement-age-note.test.js');

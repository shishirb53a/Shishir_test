#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const engSrc = fs.readFileSync(path.join(root, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const gpcSrc = fs.readFileSync(path.join(root, 'modules', 'goal-planner-clients', 'goal-planner-clients.js'), 'utf8');
const lines = appSrc.split('\n');

const d3Start = lines.findIndex((l) => l.startsWith('function d3('));
const d3Block = lines.slice(d3Start, d3Start + 2).join('\n');

const ctx = {
  window: {},
  Math, Number, String, Array, Object, Date, JSON,
  VRPolicy: { applyToRows() {}, hasPayouts: () => false },
  cr: (n) => {
    const v = +n || 0;
    return v >= 1e7 ? '₹ ' + (v / 1e7).toFixed(2) + ' Cr' : '₹ ' + (v / 1e5).toFixed(2) + ' L';
  },
  f: (n) => '₹ ' + Math.round(+n || 0).toLocaleString('en-IN'),
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  dt: () => '1 Apr 2036',
  yrsLeft: () => '9.3 years left',
  addInfo: () => ({ tot: 0, sub: 'no additions planned', tip: '' })
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(engSrc, ctx);
vm.runInContext('const PC = window.VRCalcCore;', ctx);
vm.runInContext(d3Block, ctx);

const core = ctx.VRCalcCore;
const calc = (s) => core.calculate(s, { stage: () => 'Career', policy: ctx.VRPolicy, yearsOf: core.yrsOf });

function makeState(age, ret, assets, policies = []) {
  return {
    start: 2026, end: 2060, ret, retP: ret, goal: 50000000,
    members: [{ id: 1, name: 'Client', role: 'Self', age }],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    policies, assets
  };
}

// 1. Client aged 48 -> retire 58 (1 Apr 2036): Dashboard matches Annual Projection Retired row, NOT post-retirement row
for (const [age, ret, val, rate, label] of [
  [48, 58, 18000000, 0.085, '48->58 base'],
  [48, 60, 18000000, 0.085, 'after changing retirement age to 60'],
  [48, 58, 25000000, 0.095, 'after changing holdings value and ROI']
]) {
  const st = makeState(age, ret, [
    { id: 1, name: 'Portfolio', cat: 'Equity', value: val, add: 0, madd: 0, amon: 4, ret: rate, yrs: 0, cmp: 'annual', edate: '2026-04-01' }
  ]);
  const D = calc(st);
  const retRow = D.rows[D.ri];
  const nextRow = D.rows[D.ri + 1];
  const reportYearly = retRow.chg - retRow.add;
  const reportMonthly = reportYearly / 12;
  const postRetYearly = nextRow.chg - nextRow.add;

  // Engine's existing D.incT remains unchanged (still post-retirement row for backwards compatibility)
  assert.ok(Math.abs(D.incT - postRetYearly) <= 1, `${label}: D.incT remains unchanged (got ${D.incT}, expected ${postRetYearly})`);

  // Shared helper returns Retired row income
  const rInc = core.retiredRowIncome(D);
  assert.strictEqual(rInc.hasRow, true, `${label}: hasRow is true`);
  assert.strictEqual(rInc.year, retRow.year, `${label}: year matches Retired row`);
  assert.ok(Math.abs(rInc.yearly - reportYearly) < 1e-6, `${label}: yearly matches Retired row`);
  assert.ok(Math.abs(rInc.monthly - reportMonthly) < 1e-6, `${label}: monthly matches Retired row`);
  assert.ok(rInc.yearly < D.incT, `${label}: Retired row income is distinct from post-retirement row`);

  // Dashboard HTML displays Retired row values + explanatory tooltip + unchanged Corpus
  const html = vm.runInContext('d3', ctx)({ D, rr: retRow, G: st.goal });
  assert.ok(html.includes(ctx.cr(reportMonthly)), `${label}: Dashboard shows Retired row monthly income (${ctx.cr(reportMonthly)})`);
  assert.ok(html.includes(ctx.cr(reportYearly) + ' / yr'), `${label}: Dashboard shows Retired row yearly income (${ctx.cr(reportYearly)})`);
  assert.ok(!html.includes(ctx.cr(postRetYearly) + ' / yr'), `${label}: Dashboard no longer shows post-retirement row income`);
  assert.ok(html.includes(`Apr ${retRow.year - 1} to Mar ${retRow.year}`), `${label}: tooltip explains financial year ending on retirement date`);
  assert.ok(html.includes('Retired row in Annual Projection'), `${label}: tooltip references Retired row`);
  assert.ok(html.includes(ctx.cr(retRow.tot)), `${label}: Corpus at retirement remains unchanged`);
}
console.log('  ok   Dashboard Income at Retirement matches Retired row across retirement age and holding changes');

// 2. Policy payouts use the Retired row (rr.payR), not the following row (D.payRet)
const polPolicy = {
  applyToRows(_s, rows) {
    rows.forEach((r, idx) => {
      r.payR = idx === 10 ? 240000 : (idx === 11 ? 999999 : 0);
      r.payL = 0;
      r.pay = r.payR;
    });
  }
};
const polSt = makeState(48, 58, [
  { id: 1, name: 'Portfolio', cat: 'Equity', value: 10000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-04-01' }
]);
const polD = core.calculate(polSt, { stage: () => 'Career', policy: polPolicy, yearsOf: core.yrsOf });
assert.strictEqual(polD.payRet, 999999, 'D.payRet remains unchanged (next row)');
const polInc = core.retiredRowIncome(polD);
assert.strictEqual(polInc.payR, 240000, 'retiredRowIncome returns Retired row recurring policy payouts');
const polHtml = vm.runInContext('d3', ctx)({ D: polD, rr: polD.rows[polD.ri], G: polSt.goal });
assert.ok(!polHtml.includes('/ yr policies'), 'Dashboard does not show policy payouts under Income at Retirement');
assert.ok(!polHtml.includes(ctx.cr(240000)), 'Dashboard omits Retired row policy payout amount');
assert.ok(!polHtml.includes(ctx.cr(999999)), 'Dashboard does not show next row policy payouts');
assert.ok(polHtml.includes('policy payouts are excluded'), 'Dashboard tooltip explains policy payouts are excluded');
assert.ok(polHtml.includes(ctx.cr(polInc.yearly) + ' / yr'), 'Dashboard still shows Retired row yearly portfolio income');
assert.ok(polHtml.includes(ctx.cr(polInc.monthly) + ' <small class="dz-u">/ mo</small>'), 'Dashboard still shows Retired row monthly portfolio income');
console.log('  ok   Income at Retirement hides policy payouts and tooltip states policy payouts are excluded');

// 3. Edge case: retirement age equals current age (rr.a === 1, no year elapsed yet)
const zeroSt = makeState(58, 58, [
  { id: 1, name: 'Portfolio', cat: 'Equity', value: 10000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-04-01' }
]);
const zeroD = calc(zeroSt);
const zeroInc = core.retiredRowIncome(zeroD);
assert.strictEqual(zeroInc.hasRow, false, 'Today row has no elapsed yearly income');
assert.strictEqual(zeroInc.yearly, 0, 'Today row yearly income is 0');
assert.strictEqual(zeroInc.monthly, 0, 'Today row monthly income is 0');
console.log('  ok   retirement age equal to current age returns 0 cleanly');

// 4. Client comparison table wires the same VRCalcCore.retiredRowIncome helper
assert.ok(gpcSrc.includes('VRCalcCore.retiredRowIncome(D2)'), 'goal-planner-clients.js uses VRCalcCore.retiredRowIncome');
console.log('  ok   client comparison table shares VRCalcCore.retiredRowIncome');

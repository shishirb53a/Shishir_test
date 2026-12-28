#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const engSrc = fs.readFileSync(path.join(root, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const rcolsSrc = fs.readFileSync(path.join(root, 'modules', 'report-columns', 'report-columns.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const apSrc = fs.readFileSync(path.join(root, 'modules', 'reports', 'annual-projection.js'), 'utf8');
const rsSrc = fs.readFileSync(path.join(root, 'modules', 'reports', 'report-selection.js'), 'utf8');
const ahSrc = fs.readFileSync(path.join(root, 'modules', 'reports', 'annual-helpers.js'), 'utf8');
const gpcSrc = fs.readFileSync(path.join(root, 'modules', 'goal-planner-clients', 'goal-planner-clients.js'), 'utf8');

const lines = appSrc.split('\n');
const d3Start = lines.findIndex((l) => l.startsWith('function d3('));
const d3Block = lines.slice(d3Start, d3Start + 2).join('\n');

const stored = new Map();
const ctx = {
  window: {},
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null },
  MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords: () => [] }; },
  localStorage: { getItem: (k) => (stored.has(k) ? stored.get(k) : null), setItem: (k, v) => stored.set(k, v) },
  Math, Number, String, Array, Object, Date, JSON,
  S: { assets: [] },
  CATS: [],
  UI: { rv: 'year' },
  render() {},
  VRPolicy: { applyToRows() {}, hasPayouts: () => true },
  cr: (n) => {
    const v = +n || 0;
    return v >= 1e7 ? '₹ ' + (v / 1e7).toFixed(2) + ' Cr' : v >= 1e5 ? '₹ ' + (v / 1e5).toFixed(2) + ' L' : '₹ ' + Math.round(v).toLocaleString('en-IN');
  },
  f: (n) => '₹ ' + Math.round(+n || 0).toLocaleString('en-IN'),
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  dt: () => '1 Apr 2029',
  yrsLeft: () => '2.3 years left',
  addInfo: () => ({ tot: 0, sub: 'no additions planned', tip: '' })
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(engSrc, ctx);
vm.runInContext(rcolsSrc, ctx);
vm.runInContext('const PC = window.VRCalcCore;', ctx);
vm.runInContext(d3Block, ctx);

const core = ctx.VRCalcCore;
const rcols = ctx.RCOLS;

// 1. Exact defect numbers: 1 Apr 2029 (Retired row) and 1 Apr 2030 (subsequent row)
const row2029 = { a: 4, year: 2029, chg: 1254354, add: 0, pay: 168381, payR: 93381, payL: 75000 };
const row2030 = { a: 5, year: 2030, chg: 1468872 - 0, add: 0, pay: 30000, payR: 0, payL: 30000 }; // 1468872 + 30000 = 1498872 -> /12 = 124906; without 30k = 122406
const D = { ri: 3, rows: [{ a: 1, year: 2026 }, { a: 2, year: 2027 }, { a: 3, year: 2028 }, row2029, row2030] };

assert.strictEqual(core.recurringPolicyPayout(row2029), 93381, 'recurringPolicyPayout returns payR only');
assert.strictEqual(core.recurringPolicyPayout({ pay: 168381, payL: 75000 }), 93381, 'fallback excludes payL when payR is absent');
assert.strictEqual(core.recurringPolicyPayout({ pay: 75000, payL: 75000 }), 0, 'one-off-only payout yields 0 recurring');

const rInc = core.retiredRowIncome(D);
assert.strictEqual(rInc.yearly, 1254354);
assert.strictEqual(rInc.payR, 93381);
assert.strictEqual(rInc.payL, 75000);
assert.strictEqual(rInc.pay, 168381, 'Total policy payouts unchanged');
assert.strictEqual(rInc.totalYearly, 1422735, 'Total yearly income unchanged');
assert.strictEqual(Math.round(rInc.monthly), 112311, 'Retired row monthly income = (12,54,354 + 93,381) / 12');

const reportMi2029 = rcols.annualMonthlyIncome(row2029.chg - row2029.add, core.recurringPolicyPayout(row2029), false);
assert.strictEqual(reportMi2029, rInc.monthly, 'Dashboard and Annual Projection monthly income match exactly');
assert.strictEqual(Math.round(reportMi2029), 112311, 'Report 1 Apr 2029 monthly income = ₹1,12,311');

const reportMi2030 = rcols.annualMonthlyIncome(row2030.chg - row2030.add, core.recurringPolicyPayout(row2030), false);
assert.strictEqual(Math.round(reportMi2030), 122406, 'Report 1 Apr 2030 excludes ₹30,000 one-off payout (₹1,24,906 -> ₹1,22,406)');
console.log('  ok   1 Apr 2029 and 1 Apr 2030 exclude one-off payouts and match Dashboard exactly');

// 2. Dashboard d3() renders ₹ 1.12 L / mo, ₹ 12.54 L / yr · Yearly policy payouts: ₹ 93,381, and exclusion tooltip
const d3Html = vm.runInContext('d3', ctx)({ D, rr: Object.assign({}, row2029, { tot: 15006619, polV: 75000 }), G: 20000000 });
assert.ok(d3Html.includes('₹ 1.12 L <small class="dz-u">/ mo</small>'), 'Dashboard shows ₹ 1.12 L / mo');
assert.ok(d3Html.includes('₹ 12.54 L / yr · Yearly policy payouts: ₹ 93,381'), 'Dashboard yearly breakdown keeps recurring policies with clear label');
assert.ok(d3Html.includes('Includes ₹ 75,000 one-time payout'), 'Dashboard savings note shows only one-time payout');
assert.ok(d3Html.includes('one-off payouts are excluded'), 'Dashboard tooltip explains one-off payouts are excluded');
console.log('  ok   Dashboard Income at Retirement renders ₹ 1.12 L / mo with recurring breakdown and tooltip');

// 3. Report table, sort, Annual Projection model, filtered view, CSV exports, and tooltips all use recurring payouts
assert.ok(!appSrc.includes('RCOLS.annualMonthlyIncome(r.chg-r.add,r.pay,'), 'app.js sort/CSV no longer passes r.pay');
assert.ok(!appSrc.includes('RCOLS.annualMonthlyIncome(yInt,r.pay,'), 'app.js table/cards no longer passes r.pay');
assert.ok(appSrc.includes('RCOLS.annualMonthlyIncome(r.chg-r.add,recPay(r),'), 'app.js sort/CSV passes recPay(r)');
assert.ok(appSrc.includes('RCOLS.annualMonthlyIncome(yInt,recPay(r),'), 'app.js table/cards passes recPay(r)');
assert.ok(!apSrc.includes('RCOLS.annualMonthlyIncome(yInt, r.pay || 0,'), 'annual-projection.js no longer passes r.pay');
assert.ok(apSrc.includes('RCOLS.annualMonthlyIncome(yInt, recPay, allMatured)'), 'annual-projection.js passes recPay');
assert.ok(!rsSrc.includes('RCOLS.annualMonthlyIncome(intV,r.pay,'), 'report-selection.js table no longer passes r.pay');
assert.ok(!rsSrc.includes('RCOLS.annualMonthlyIncome(si,r.pay,'), 'report-selection.js CSV no longer passes r.pay');
assert.ok(rsSrc.includes('RCOLS.annualMonthlyIncome(intV,recPay,am)'), 'report-selection.js table passes recPay');
assert.ok(rsSrc.includes('RCOLS.annualMonthlyIncome(si,recPay,allMat('), 'report-selection.js CSV passes recPay');
assert.ok(ahSrc.includes('One-off and maturity policy payouts are excluded from monthly income.'), 'annual-helpers.js tooltip explains exclusion');
assert.ok(gpcSrc.includes('one-off payouts are excluded'), 'Compare plans tooltip explains exclusion');
console.log('  ok   All report views, CSV exports, and tooltips exclude one-off payouts while keeping total payouts unchanged');

console.log('PASS  monthly-income-policy-payouts.test.js');

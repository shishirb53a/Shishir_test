#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const policySrc = fs.readFileSync(path.join(root, 'modules', 'policy', 'policy-core.js'), 'utf8');
const engSrc = fs.readFileSync(path.join(root, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const rcolsSrc = fs.readFileSync(path.join(root, 'modules', 'report-columns', 'report-columns.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const apSrc = fs.readFileSync(path.join(root, 'modules', 'reports', 'annual-projection.js'), 'utf8');
const ahSrc = fs.readFileSync(path.join(root, 'modules', 'reports', 'annual-helpers.js'), 'utf8');
const rsSrc = fs.readFileSync(path.join(root, 'modules', 'reports', 'report-selection.js'), 'utf8');

const appLines = appSrc.split('\n');
const sliceBlock = (startPrefix, endPrefix) => {
  const s = appLines.findIndex((l) => l.startsWith(startPrefix));
  assert.ok(s >= 0, `Could not find ${startPrefix}`);
  const e = appLines.findIndex((l, idx) => idx > s && l.startsWith(endPrefix));
  assert.ok(e > s, `Could not find ${endPrefix} after ${startPrefix}`);
  return appLines.slice(s, e).join('\n');
};

const dashboardBlock = sliceBlock('const ym=', 'function gpProfileBanner(');

// "Only Shishir" scenario: retiring 1 Apr 2029 (row 4, index 3)
// Payouts in FY 2028-29 (row 4): ₹93,381 recurring (TATA AIA) + ₹75,000 one-time maturity (LIC) = ₹1,68,381 total
// Portfolio base without payouts: ₹1,49,31,619 (so + ₹75,000 = ₹1,50,06,619 ≈ ₹1.50 Cr; + ₹1,68,381 was ₹1,51,00,000 ≈ ₹1.51 Cr)
// Goal: ₹2,00,00,000 (₹2.00 Cr)
// Shortfall without double count: ₹50,23,381 ≈ ₹50.24 L (vs old ₹49.30 L)
// Note: use ₹1,49,01,000 so with +₹75,000 = ₹1,49,76,000 (~₹1.50 Cr, shortfall ₹50.24 L, 74.9%)
// and with +₹1,68,381 = ₹1,50,69,381 (~₹1.51 Cr, shortfall ₹49.31 L, 75.3%)
const BASE_RET_TOT = 14901000;
const YEARLY_INT = 1254354;
const GOAL = 20000000;

const S = {
  start: 2026,
  end: 2040,
  ret: 51,
  goal: GOAL,
  members: [{ id: 1, name: 'Only Shishir', rel: 'Self', age: 48 }],
  assets: [
    { id: 1, name: 'Portfolio', cat: 'Equity', value: 12000000, add: 0, madd: 0, amon: 4, ret: 0.08, yrs: 0, cmp: 'annual', edate: '2026-04-01' }
  ],
  polGp: true,
  polFh: false,
  policies: [
    { id: 'tata', name: 'TATA AIA', amt: 93381, freq: 'yearly', start: '2028-06-01', yrs: 3, lump: 0 },
    { id: 'lic', name: 'LIC', amt: 0, freq: 'yearly', start: '2028-08-01', yrs: 1, lump: 0, maturities: [{ date: '2028-08-01', amt: 75000 }] }
  ]
};

const makeD = (policyApi) => {
  const rows = [
    { a: 1, year: 2026, age: [48], st: [], v: [12000000], tot: 12000000, totRaw: 12000000, add: 0, chg: 0, pay: 0, payR: 0, payL: 0 },
    { a: 2, year: 2027, age: [49], st: [], v: [12960000], tot: 12960000, totRaw: 12960000, add: 0, chg: 960000, pay: 0, payR: 0, payL: 0 },
    { a: 3, year: 2028, age: [50], st: [], v: [13996800], tot: 13996800, totRaw: 13996800, add: 0, chg: 1036800, pay: 0, payR: 0, payL: 0 },
    { a: 4, year: 2029, age: [51], st: [], v: [BASE_RET_TOT], tot: BASE_RET_TOT, totRaw: BASE_RET_TOT, add: 0, chg: YEARLY_INT, pay: 0, payR: 0, payL: 0 },
    { a: 5, year: 2030, age: [52], st: [], v: [16093000], tot: 16093000, totRaw: 16093000, add: 0, chg: 1192000, pay: 0, payR: 0, payL: 0 },
    { a: 6, year: 2031, age: [53], st: [], v: [17380000], tot: 17380000, totRaw: 17380000, add: 0, chg: 1287000, pay: 0, payR: 0, payL: 0 }
  ];
  policyApi.applyToRows(S, rows);
  return { ri: 3, rows, incT: YEARLY_INT, payRet: 93381 };
};

const stored = new Map();
const sandbox = {
  window: null,
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, dispatchEvent() {} },
  CustomEvent: function (t) { this.type = t; },
  MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords: () => [] }; },
  localStorage: { getItem: (k) => (stored.has(k) ? stored.get(k) : null), setItem: (k, v) => stored.set(k, v) },
  Math, Number, String, Array, Object, Date, JSON, Set, RegExp, isFinite,
  S,
  UI: { rv: 'year', ab: 'ret' },
  CATS: ['Equity'],
  CC: { Equity: '#1f6feb', 'Policy payouts': '#0891b2' },
  UN: (_k, v) => v,
  DLC: () => 'en-IN',
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  cr: (n) => {
    const v = +n || 0;
    return v >= 1e7 ? '₹ ' + (v / 1e7).toFixed(2) + ' Cr' : v >= 1e5 ? '₹ ' + (v / 1e5).toFixed(2) + ' L' : '₹ ' + Math.round(v).toLocaleString('en-IN');
  },
  f: (n) => '₹ ' + Math.round(+n || 0).toLocaleString('en-IN'),
  mfmt: (ym) => ym,
  addInfo: () => ({ tot: 0, sub: 'no additions planned', tip: '' }),
  render() {},
  vrReportCalc: null
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(policySrc, sandbox);
vm.runInContext(engSrc, sandbox);
vm.runInContext(rcolsSrc, sandbox);
vm.runInContext('const PC = window.VRCalcCore;', sandbox);
vm.runInContext(dashboardBlock, sandbox);

const VP = sandbox.VRPolicy;
const D = makeD(VP);
sandbox.vrReportCalc = () => D;

// --- 1. Policy-core API: receivedBy stays total; receivedLumpBy returns only non-reinvested one-time payouts ---
assert.strictEqual(D.rows[3].payR, 93381, 'Row 4 (1 Apr 2029) recurring payout = ₹93,381');
assert.strictEqual(D.rows[3].payL, 75000, 'Row 4 (1 Apr 2029) one-time maturity payout = ₹75,000');
assert.strictEqual(D.rows[3].pay, 168381, 'Row 4 (1 Apr 2029) total policy payouts unchanged = ₹1,68,381');
assert.strictEqual(VP.receivedBy(S, 4), 168381, 'receivedBy keeps returning total payouts (backward compatible)');
assert.strictEqual(VP.receivedLumpBy(S, 4), 75000, 'receivedLumpBy returns only one-time maturity payout');
assert.strictEqual(VP.receivedBy(S, 5), 168381 + 93381, 'Row 5 (1 Apr 2030) receivedBy sums 2 years of recurring + maturity');
assert.strictEqual(VP.receivedLumpBy(S, 5), 75000, 'Row 5 (1 Apr 2030) receivedLumpBy still excludes recurring payout');
assert.strictEqual(VP.receivedLumpBy(S, 6), 75000, 'Row 6 (1 Apr 2031) receivedLumpBy still excludes recurring payout');
console.log('  ok   receivedBy unchanged; receivedLumpBy excludes recurring payouts across all years');

// --- 2. GP-POL-03: Dashboard ctx(), d1(), d3() do not double-count recurring payout ---
const c = vm.runInContext('ctx()', sandbox);
assert.strictEqual(c.rr.polV, 75000, 'ctx().rr.polV counts only one-time payout (₹75,000)');
assert.strictEqual(c.rr.polTot, 168381, 'ctx().rr.polTot preserves total payouts (₹1,68,381)');
assert.strictEqual(c.rr.tot, BASE_RET_TOT + 75000, 'Retirement savings adds ₹75,000 only (not ₹93,381 recurring)');
assert.strictEqual(D.rows[3].tot, BASE_RET_TOT, 'Report table row year-end balance remains unchanged');

const d1Html = vm.runInContext('d1', sandbox)(c);
const d3Html = vm.runInContext('d3', sandbox)(c);
const d2Html = vm.runInContext('d2', sandbox)(c);

// Retirement savings, shortfall, readiness, suggested monthly investment
assert.ok(d3Html.includes('₹ 1.50 Cr'), 'Corpus at Retirement shows ₹ 1.50 Cr (not ₹ 1.51 Cr)');
assert.ok(d1Html.includes('₹ 50.24 L'), 'Shortfall shows ₹ 50.24 L (not ₹ 49.30 L)');
assert.ok(d1Html.includes('74.9%'), 'Readiness shows 74.9% (not 75.3%)');
assert.ok(d3Html.includes('Includes ₹ 75,000 one-time payout'), 'Note under savings says Includes ₹ 75,000 one-time payout');
assert.ok(!d3Html.includes('Incl. ₹ 1.68 L'), 'Old "Incl. ₹ 1.68 L policy payouts" note is gone');

// Verify old double-counted scenario had higher savings / lower shortfall / lower required SIP
const oldTot = BASE_RET_TOT + 168381;
const reqNew = sandbox.VRCalcCore.additionalInvestmentRequired({ goal: GOAL, projected: c.rr.tot, annualRoi: 0.08, months: 28, startYear: 2026, retYear: 2029, cmp: 'annual' });
const reqOld = sandbox.VRCalcCore.additionalInvestmentRequired({ goal: GOAL, projected: oldTot, annualRoi: 0.08, months: 28, startYear: 2026, retYear: 2029, cmp: 'annual' });
assert.ok(reqNew.monthly > reqOld.monthly, 'Suggested monthly investment increases when double-counted recurring payout is removed');
console.log(`  ok   GP-POL-03: savings=₹1.50 Cr, shortfall=₹50.24 L, readiness=74.9%, req SIP rose ₹${Math.round(reqOld.monthly)} -> ₹${Math.round(reqNew.monthly)}`);

// --- 3. GP-POL-01: Clear payout labels across Dashboard and reports ---
assert.ok(d3Html.includes('Yearly policy payouts: ₹ 93,381'), 'Income card shows "Yearly policy payouts: ₹ 93,381"');
assert.ok(!d3Html.includes('/ yr policies'), 'Old "/ yr policies" label is gone');
assert.ok(d2Html.includes('Total policy payouts: ₹ 1,68,381 (includes ₹ 75,000 one-time)'), 'Portfolio composition shows exact Total policy payouts wording');
assert.ok(d2Html.includes('One-time policy payouts'), 'Asset allocation bar clarifies one-time policy payouts');
assert.ok(appSrc.includes("th('pay','Total policy<br>payouts (₹)')"), 'Annual Projection table header uses Total policy payouts');
assert.ok(appSrc.includes("'Total policy payouts: '+rf(r.pay)+' (includes '+rf(r.payL)+' one-time)'"), 'Annual Projection table cell title explains one-time payout');
assert.ok(appSrc.includes("['Total policy payouts','One-time policy payouts','Total income']"), 'Annual Projection CSV includes Total and One-time policy payouts');
assert.ok(rsSrc.includes("['Total policy payouts','One-time policy payouts','Total income']"), 'Filtered Annual Projection CSV includes Total and One-time policy payouts');
console.log('  ok   GP-POL-01: Payout labels match expected wording across Dashboard, report, and CSV');

// --- 4. GP-POL-02: Monthly income matches across Dashboard and report ---
assert.ok(d3Html.includes('₹ 1.12 L <small class="dz-u">/ mo</small>'), 'Dashboard monthly income shows ₹ 1.12 L / mo');
const rInc = sandbox.VRCalcCore.retiredRowIncome(D);
const repMi = sandbox.RCOLS.annualMonthlyIncome(D.rows[3].chg - D.rows[3].add, sandbox.VRCalcCore.recurringPolicyPayout(D.rows[3]), false);
assert.strictEqual(Math.round(rInc.monthly), 112311, 'Retired row monthly income = ₹1,12,311');
assert.strictEqual(Math.round(repMi), 112311, 'Annual Projection monthly income = ₹1,12,311');
console.log('  ok   GP-POL-02: Dashboard and report monthly income both equal ₹1,12,311 (₹ 1.12 L / mo)');

// --- 5. Reinvested one-time payout is NOT added to retirement savings again (still shown in report payouts) ---
const cleaned = VP.clean([
  { id: 'tata', name: 'TATA AIA', amt: 93381, freq: 'yearly', start: '2028-06-01', yrs: 3, lump: 0 },
  { id: 'lic', name: 'LIC', amt: 0, freq: 'yearly', start: '2028-08-01', yrs: 1, lump: 0, maturities: [{ date: '2028-08-01', amt: 75000, reinvested: true }] }
]);
assert.strictEqual(cleaned[1].maturities[0].reinvested, true, 'clean() preserves reinvested: true on maturity');
const prevPolicies = S.policies;
S.policies = cleaned;
const DReinv = makeD(VP);
assert.strictEqual(DReinv.rows[3].pay, 168381, 'Reinvested maturity still appears in report total policy payouts');
assert.strictEqual(VP.receivedLumpBy(S, 4), 0, 'Reinvested one-time payout is excluded from receivedLumpBy');
sandbox.vrReportCalc = () => DReinv;
const cReinv = vm.runInContext('ctx()', sandbox);
assert.strictEqual(cReinv.rr.polV, 0, 'Reinvested one-time payout is not added to corpus');
assert.strictEqual(cReinv.rr.tot, BASE_RET_TOT, 'Corpus equals holdings only when maturity is reinvested');
assert.strictEqual(cReinv.rr.polTot, 168381, 'Total policy payouts footnote still equals ₹1,68,381');
S.policies = prevPolicies;
sandbox.vrReportCalc = () => D;
console.log('  ok   Reinvested one-time payout is skipped in corpus while kept in report payouts');

// --- 6. Annual Projection report summary shows same retirement savings total as Dashboard ---
assert.ok(apSrc.includes('var retSavTot = retTot + retPolL;'), 'annual-projection.js computes retSavTot matching Dashboard');
assert.ok(apSrc.includes('fmtCr(m.retSavTot)'), 'annual-projection.js displays retSavTot in mobile hero and footer');
assert.ok(ahSrc.includes('VRPolicy.receivedLumpBy'), 'annual-helpers.js summary uses receivedLumpBy');
assert.ok(ahSrc.includes('var retSav = sum(ret) + retPolL'), 'annual-helpers.js summary adds non-reinvested one-time payouts');
console.log('  ok   Annual Projection report summary matches Dashboard retirement savings total');

console.log('PASS  gp-pol-payouts.test.js');

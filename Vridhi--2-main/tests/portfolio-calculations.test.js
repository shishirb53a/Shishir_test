#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const enginePath = path.join(root, 'modules', 'portfolio-calculations', 'engine.js');
const engineSource = fs.readFileSync(enginePath, 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appCorePath = path.join(root, 'modules', 'app-core', 'app.js');
const appCoreSource = fs.readFileSync(appCorePath, 'utf8');
const coreStart = appCoreSource.indexOf('//CALC-START');
const coreEnd = appCoreSource.indexOf('//CALC-END', coreStart);
const engineTag = html.search(/<script src="modules\/portfolio-calculations\/engine\.js\?v=\d+"><\/script>/);
const appCoreTag = html.search(/<script src="modules\/app-core\/app\.js\?v=\d+"><\/script>/);
assert.ok(coreStart >= 0 && coreEnd > coreStart, 'Goal Planner core block remains clearly bounded');
assert.ok(engineTag >= 0 && appCoreTag > engineTag, 'Calculation engine loads before app calculation adapters');
assert.ok(!appCoreSource.slice(coreStart, coreEnd).includes('function fyInfo('), 'Financial-year schedule logic is not duplicated in app core');
assert.ok(!appCoreSource.slice(coreStart, coreEnd).includes('function calc(s){const rows='), 'Forecast loop is not duplicated in app core');
assert.ok(!html.includes('//CALC-START'), 'Calculation adapters load from the extracted app core script');

const policy = {
  applyToRows(state, rows) {
    rows.forEach(row => {
      row.pay = 0;
      row.payR = 0;
    });
  }
};
const window = { VRPolicy: policy };
const context = {
  window,
  VRPolicy: policy,
  Date,
  Math,
  JSON,
  stg: (member, age) => 'stage-' + age
};
vm.createContext(context);
vm.runInContext(engineSource, context);
vm.runInContext(appCoreSource.slice(coreStart + '//CALC-START'.length, coreEnd), context);

const defaultForecast = vm.runInContext('calc(DEF())', context);
assert.deepStrictEqual(Array.from(defaultForecast.rows, row => row.tot), [
  24777224, 27816182, 31133217, 34732920, 38640076, 42881686,
  46419475, 50260903, 54432776, 58964316, 63887385, 69236720,
  75050207, 81369160, 88238643, 95707813, 103830298, 112664609,
  122274589, 132729909, 144106607, 156487674, 169963702, 184633589
], 'Default forecast totals remain unchanged');
assert.strictEqual(defaultForecast.ri, 9, 'Retirement row selection remains unchanged');
assert.strictEqual(defaultForecast.incT, 4923068.29853925, 'Retirement income calculation remains unchanged');

const ppfForecast = vm.runInContext(`(function(){
  const s = {
    start: 2026, end: 2035, ret: 48, members: [MB(1, 'Self', 'Self', 40)],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, policies: [],
    assets: [A(10, 'PPF', 'Retirement', 0, 0, 0, 0, undefined, 25196, 4,
      '2026-04-01', true, '2026-04', '2033-03', 'ppf')]
  };
  return calc(s);
})()`, context);
assert.deepStrictEqual(Array.from(ppfForecast.rows, row => row.add), [
  0, 302352, 302352, 302352, 302352, 302352, 302352, 302352, 0, 0
], 'Monthly PPF contributions from April 2026 through March 2033 are scheduled in the correct financial years');
assert.strictEqual(ppfForecast.rows[0].add, 0, 'Today row remains free of future deposits');
assert.strictEqual(ppfForecast.rows[1].v[0], 302352, 'First financial-year PPF balance includes all 12 deposits');

const maturityForecast = vm.runInContext(`(function(){
  const s = {
    start: 2026, end: 2035, ret: 48, members: [MB(1, 'Self', 'Self', 40)],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, policies: [],
    assets: [{
      id: 1, name: 'PPF maturity', cat: 'Retirement', type: 'fund', value: 100000,
      add: 12000, ret: 0.08, yrs: 0, madd: 2000, amon: 4, edate: '2026-10-07',
      icr: true, mfrom: '2026-11', mto: '2031-02', cmp: 'ppf',
      yfrom: '2027-04', yto: '2030-04', mat: 2030
    }]
  };
  return calc(s);
})()`, context);
assert.deepStrictEqual(Array.from(maturityForecast.rows, row => row.tot), [
  100000, 114058, 161182, 212077, 267043, 302865, 302865, 302865, 302865, 302865
], 'Maturity dates and contribution windows retain their original forecast');

const core = window.VRCalcCore;
assert.deepStrictEqual(JSON.parse(JSON.stringify(core.entry({ edate: '2026-10-07' }, { start: 2026 }))), {
  y: 2026, mo: 10, d: 7, fy: 2026, a0: 2
}, 'Entry dates retain the correct financial-year index');
assert.strictEqual(core.mIx('2026-13'), null, 'Invalid contribution months are rejected');
assert.strictEqual(core.mIx('2026-04'), 24315, 'Valid contribution months use the established month index');

// GP-M03 regression: calculate() must not mutate caller's s.assets[i].yrs in place
const frozenAsset = Object.freeze({
  id: 99, name: 'Immutable Fund', cat: 'Equity', type: 'fund', value: 100000,
  add: 0, ret: 0.1, yrs: 99, madd: 0, amon: 4, edate: '2026-04-01',
  icr: false, mfrom: '', mto: '', cmp: 'annual', yfrom: '', yto: '', mat: 0
});
const frozenState = {
  start: 2026, end: 2029, ret: 42,
  members: [{ id: 1, name: 'Self', role: 'Self', age: 40 }],
  grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
  policies: [],
  assets: [frozenAsset]
};
const frozenRes = core.calculate(frozenState, { stage: () => '', policy, yearsOf: core.yrsOf });
assert.strictEqual(frozenState.assets[0].yrs, 99, 'VRCalcCore.calculate() leaves caller asset.yrs unchanged');
assert.strictEqual(frozenRes.rows[1].add, 0, 'Computed yrs=0 prevents unexpected additions without mutating input');

// GP-M04 regression: calculate() must not throw on an empty members array
const emptyMembersState = {
  start: 2026, end: 2029, ret: 58,
  members: [],
  grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
  policies: [],
  assets: [frozenAsset]
};
const emptyMembersRes = core.calculate(emptyMembersState, { stage: () => '', policy, yearsOf: core.yrsOf });
assert.strictEqual(emptyMembersRes.rows.length, 4, 'VRCalcCore.calculate() returns all forecast rows when members is empty');
assert.strictEqual(emptyMembersRes.ri, 3, 'Retirement row clamps safely within bounds when members is empty');

// GP-M06 regression: strict calendar round-trip rejects nonexistent dates and accepts leap day 2024-02-29
assert.strictEqual(core.isRealDate(2026, 2, 31), false, 'Rejects nonexistent 2026-02-31');
assert.strictEqual(core.isRealDate(2027, 2, 31), false, 'Rejects nonexistent 2027-02-31');
assert.strictEqual(core.isRealDate(2025, 2, 29), false, 'Rejects non-leap 2025-02-29');
assert.strictEqual(core.isRealDate(2024, 2, 29), true, 'Accepts leap day 2024-02-29');
assert.deepStrictEqual(JSON.parse(JSON.stringify(core.entry({ edate: '2027-02-31' }, { start: 2026 }))), {
  y: 2026, mo: 4, d: 1, fy: 2026, a0: 2
}, 'entry() falls back to plan start on nonexistent 2027-02-31');
assert.deepStrictEqual(JSON.parse(JSON.stringify(core.entry({ edate: '2024-02-29' }, { start: 2023 }))), {
  y: 2024, mo: 2, d: 29, fy: 2023, a0: 2
}, 'entry() accepts valid leap day 2024-02-29');
assert.strictEqual(vm.runInContext("vd('2026-02-31')", context), '', 'vd rejects 2026-02-31');
assert.strictEqual(vm.runInContext("vd('2027-02-31')", context), '', 'vd rejects 2027-02-31');
assert.strictEqual(vm.runInContext("vd('2024-02-29')", context), '2024-02-29', 'vd accepts 2024-02-29');

// Option B regression: holdingAnnualYield & monthly-compounded post-retirement incT match Age+1 row interest
const monthlyAsset = { id: 2, name: 'Monthly SIP', cat: 'Equity', type: 'fund', value: 10000000, add: 0, madd: 0, amon: 4, ret: 0.12, yrs: 1, cmp: 'monthly', edate: '2026-04-01', mfrom: '', mto: '', yfrom: '', yto: '', mat: 0 };
const annualAsset = { id: 3, name: 'Annual Bond', cat: 'Debt', type: 'fund', value: 10000000, add: 0, madd: 0, amon: 4, ret: 0.12, yrs: 1, cmp: 'annual', edate: '2026-04-01', mfrom: '', mto: '', yfrom: '', yto: '', mat: 0 };
assert.ok(Math.abs(core.holdingAnnualYield(monthlyAsset, 10000000, false) - 10000000 * (Math.pow(1.01, 12) - 1)) < 1e-6, 'Monthly compounding yield uses effective annual rate');
assert.strictEqual(core.holdingAnnualYield(annualAsset, 10000000, false), 1200000, 'Annual compounding yield uses nominal rate');
assert.strictEqual(core.holdingAnnualYield(monthlyAsset, 10000000, true), 0, 'Matured holding yields zero');
const monthlyPostRetState = {
  start: 2026, end: 2031, ret: 49,
  members: [{ id: 1, name: 'Self', role: 'Self', age: 48 }],
  grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
  policies: [],
  assets: [monthlyAsset]
};
const monthlyPostRetRes = core.calculate(monthlyPostRetState, { stage: () => '', policy, yearsOf: core.yrsOf });
const postRetRow = monthlyPostRetRes.rows[monthlyPostRetRes.ri + 1];
assert.ok(Math.abs(monthlyPostRetRes.incT - (postRetRow.chg - postRetRow.add)) <= 1, 'Monthly-compounded incT matches post-retirement FY interest earned in Age 49->50 row');

console.log('  ok   Goal Planner engine preserves forecast and PPF contribution calculations');

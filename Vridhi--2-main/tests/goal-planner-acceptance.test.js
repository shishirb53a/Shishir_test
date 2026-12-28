#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const engineSrc = fs.readFileSync(path.join(ROOT, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const monthlySrc = fs.readFileSync(path.join(ROOT, 'modules', 'reports', 'monthly-projection.js'), 'utf8');
const vodSrc = fs.readFileSync(path.join(ROOT, 'modules', 'value-on-date', 'value-on-date.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'modules', 'app-core', 'app.js'), 'utf8');
const intSrc = fs.readFileSync(path.join(ROOT, 'modules', 'reports', 'interest-income.js'), 'utf8');
const gppSrc = fs.readFileSync(path.join(ROOT, 'modules', 'goal-planner-clients', 'goal-planner-clients.js'), 'utf8');

// Freeze "today" as 27 Dec 2026
const FROZEN_ISO = '2026-12-27T12:00:00Z';
const TODAY = '2026-12-27';
const RealDate = Date;
function FakeDate(...args) {
  return args.length ? new RealDate(...args) : new RealDate(FROZEN_ISO);
}
FakeDate.now = () => new RealDate(FROZEN_ISO).getTime();
FakeDate.UTC = RealDate.UTC;
FakeDate.parse = RealDate.parse;
FakeDate.prototype = RealDate.prototype;

const ctx = {
  window: {},
  console,
  Date: FakeDate,
  Math, Number, String, Array, Object, Boolean, RegExp, JSON,
  Int32Array, Float64Array, isFinite, isNaN, parseInt, parseFloat,
  document: {
    addEventListener() {},
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  },
  sessionStorage: { getItem() { return null; }, setItem() {} },
  localStorage: { getItem() { return null; }, setItem() {} },
  ymdLoc: v => String(v || '').slice(0, 10),
  fdd: v => String(v || '').slice(0, 10),
  rf: v => '₹ ' + Math.round(+v || 0).toLocaleString('en-IN'),
  setTimeout, clearTimeout
};
ctx.window = ctx;
vm.createContext(ctx);

vm.runInContext(engineSrc, ctx);
const PC = ctx.window.VRCalcCore;
ctx.entry = PC.entry;
ctx.matOf = PC.matOf;
ctx.fyInfo = PC.fyInfo;
ctx.mcm = PC.mcm;
ctx.yrsOf = PC.yrsOf;
ctx.FYM = PC.FYM;
ctx.mIx = PC.mIx;
ctx.VRPolicy = {
  hasPayouts: () => false,
  monthPayout: () => 0,
  receivedByDate: () => 0,
  applyToRows() {}
};
ctx.calc = s => PC.calculate(s, { stage: () => '', policy: ctx.VRPolicy, yearsOf: PC.yrsOf });

vm.runInContext(monthlySrc, ctx);
vm.runInContext(vodSrc, ctx);
const VOD = ctx.window.VRValueDate;

function fmtYm(ix) {
  return Math.floor(ix / 12) + '-' + String(ix % 12 + 1).padStart(2, '0');
}

function mkState({ age, retAge, goal, val, ret, edate = TODAY, cmp = 'annual', extra = [] }) {
  const start = 2026;
  const end = start + Math.max(20, retAge - age + 10);
  return {
    start, end, ret: retAge, goal,
    members: [{ name: 'Self', role: 'Self', age }],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    policies: [],
    assets: [
      {
        id: 1, name: 'Base', cat: 'Equity', value: val, add: 0, ret,
        yrs: 0, madd: 0, amon: 4, edate, icr: cmp === 'ppf',
        mfrom: '', mto: '', cmp, yfrom: '', yto: '', mat: 0,
        ca: TODAY + 'T10:00:00.000Z'
      },
      ...extra
    ]
  };
}

// 1. Source wiring checks (Rules 1, 2, 6)
assert.ok(appSrc.includes('x.edate||(i==null?todayStr():'), 'New holding Balance As Of defaults to todayStr()');
assert.ok(appSrc.includes('projRaw=(rr.totRaw!=null?rr.totRaw:(rr.tot-(rr.polV||0)))+(rr.polV||0)'), 'Dashboard suggestion uses unrounded totRaw without double-counting polV');
assert.ok(intSrc.includes('holdingAnnualYield('), 'Interest summary tile uses shared VRCalcCore.holdingAnnualYield');
assert.ok(gppSrc.includes('expectedPlanRoi(S,D2)'), 'Client Compare uses shared VRCalcCore.expectedPlanRoi');

// 2. Acceptance cases: following the suggestion leaves no gap (frozen today = 27 Dec 2026)
const fromIx = 2026 * 12 + 11 + 1; // Jan 2027 (day 27 > 1)
const cases = [
  [50, 60, 5e7, 1e6, 0.08],
  [35, 55, 3e7, 5e5, 0.10],
  [58, 60, 1e7, 2e6, 0.07],
  [45, 60, 4e7, 8e5, 0.12]
];
for (const [age, retAge, goal, val, ret] of cases) {
  const retYear = 2026 + (retAge - age);
  const toIx = retYear * 12 + 2;
  const fromM = fmtYm(fromIx), toM = fmtYm(toIx);
  const st = mkState({ age, retAge, goal, val, ret, edate: TODAY });
  const d0 = ctx.calc(st);
  const projRaw = d0.rows[d0.ri].totRaw;
  const req = PC.additionalInvestmentRequired({
    goal, projected: projRaw, annualRoi: ret, months: toIx - fromIx + 1,
    startYear: 2026, retYear, fromMonth: fromM, toMonth: toM, cmp: 'annual'
  });
  assert.ok(req && req.monthly > 0, `Produces positive suggestion for (${age},${retAge},${goal},${val},${ret})`);

  const stFollow = mkState({
    age, retAge, goal, val, ret, edate: TODAY,
    extra: [{
      id: 2, name: 'SIP', cat: 'Equity', value: 0, add: 0, ret,
      yrs: PC.yrsOf({ madd: req.monthly, add: 0, mto: toM, yto: '' }, { start: 2026 }),
      madd: req.monthly, amon: 4, edate: TODAY, icr: false,
      mfrom: fromM, mto: toM, cmp: 'annual', yfrom: '', yto: '', mat: 0,
      ca: TODAY + 'T10:00:00.000Z'
    }]
  });
  const d1 = ctx.calc(stFollow);
  assert.ok(d1.rows[d1.ri].totRaw >= goal, `Following suggestion meets goal for (${age},${retAge},${goal},${val},${ret}): got ${d1.rows[d1.ri].totRaw}`);
  assert.strictEqual(
    PC.additionalInvestmentRequired({
      goal, projected: d1.rows[d1.ri].totRaw, annualRoi: ret, months: toIx - fromIx + 1,
      startYear: 2026, retYear, fromMonth: fromM, toMonth: toM, cmp: 'annual'
    }),
    null,
    `No further suggestion remains after following advice for (${age},${retAge})`
  );

  // Confirm rounding up (monthly - 1 falls short of goal)
  const stOneLess = JSON.parse(JSON.stringify(stFollow));
  stOneLess.assets[1].madd = req.monthly - 1;
  const dLess = ctx.calc(stOneLess);
  assert.ok(dLess.rows[dLess.ri].totRaw < goal, `Suggestion is rounded up minimally (monthly-1 < goal) for (${age},${retAge})`);
}

// 3. New ₹10 L holding: ₹10,00,000 on Holdings and on Value on Date today
{
  const st = mkState({ age: 50, retAge: 60, goal: 5e7, val: 1e6, ret: 0.08, edate: TODAY });
  const d = ctx.calc(st);
  const vod = VOD.compute(TODAY, [{ id: 'qa', name: 'QA Test', state: st }], false, TODAY, null);
  assert.strictEqual(d.rows[0].v[0], 1000000, 'Holdings shows ₹10,00,000');
  assert.strictEqual(vod.rows[0].value, 1000000, 'Value on Date today shows exact ₹10,00,000');
  assert.strictEqual(vod.rows[0].basis, 'Entered', 'Value on Date today marks new holding as Entered');
  assert.strictEqual(vod.rows[0].basisDate, '', 'Entered holding has no past basisDate');
}

// 4. Monthly compounding new ₹10 L holding also shows exact ₹10,00,000 today
{
  const st = mkState({ age: 50, retAge: 60, goal: 5e7, val: 1e6, ret: 0.08, edate: TODAY, cmp: 'monthly' });
  const vod = VOD.compute(TODAY, [{ id: 'qa', name: 'QA Test', state: st }], false, TODAY, null);
  assert.strictEqual(vod.rows[0].value, 1000000, 'Monthly-compounding new holding shows exact ₹10,00,000 today');
}

// 5. Older holding keeps saved edate, shows Projected with basisDate beside value
{
  const st = mkState({ age: 50, retAge: 60, goal: 5e7, val: 1e6, ret: 0.08, edate: '2026-04-01' });
  const vod = VOD.compute(TODAY, [{ id: 'old', name: 'Old', state: st }], false, TODAY, null);
  assert.strictEqual(vod.rows[0].basis, 'Projected', 'Older holding is labelled Projected');
  assert.strictEqual(vod.rows[0].basisDate, '2026-04-01', 'Older holding exposes its past Balance As Of date');
  assert.ok(vod.rows[0].value > 1000000 && vod.rows[0].value < 1080000, 'Older holding grows strictly from 2026-04-01 to 2026-12-27');
}

// 6. Monthly plan starting Jan 2027 contributes ₹0 on 27 Dec 2026 across all compounding modes
for (const cmp of ['annual', 'monthly', 'ppf', 'oa']) {
  const sip = {
    id: 2, name: 'SIP', cat: 'Equity', value: 0, add: 0, ret: 0.08,
    yrs: PC.yrsOf({ madd: 307733, add: 0, mto: '2036-03', yto: '' }, { start: 2026 }),
    madd: 307733, amon: 4, edate: '2026-04-01', icr: cmp === 'ppf',
    mfrom: '2027-01', mto: '2036-03', cmp, yfrom: '', yto: '', mat: 0,
    ca: TODAY + 'T10:00:00.000Z'
  };
  const st = mkState({ age: 50, retAge: 60, goal: 5e7, val: 1e6, ret: 0.08, edate: '2026-04-01', extra: [sip] });
  const md = ctx.window.monthData(st);
  for (let m = 0; m < 9; m++) {
    assert.strictEqual(md.rows[m].v[1], 0, `${cmp}: ${md.rows[m].label} has ₹0 before Jan 2027 SIP starts`);
  }
  const vod = VOD.compute(TODAY, [{ id: 's', name: 'S', state: st }], false, TODAY, null);
  assert.strictEqual(vod.rows[1].value, 0, `${cmp}: Value on Date 27 Dec 2026 shows ₹0 for Jan 2027 SIP`);
  const vodJan = VOD.compute('2027-01-01', [{ id: 's', name: 'S', state: st }], false, '2027-01-01', null);
  assert.strictEqual(vodJan.rows[1].value, 307733, `${cmp}: Value on Date 1 Jan 2027 counts the Jan 2027 deposit`);
}

// 7. Boundary tests: month/FY boundaries, leap day 29 Feb, < 1 yr, 0% return, goal met, yearly contributions, maturing
{
  // Month & FY boundaries: 31 Mar 2027 entry -> ₹10L on 31 Mar, 1 day interest on 1 Apr 2027
  const stMar31 = mkState({ age: 50, retAge: 52, goal: 1e7, val: 1e6, ret: 0.08, edate: '2027-03-31' });
  const dMar31 = ctx.calc(stMar31);
  assert.strictEqual(PC.valueOnDate(stMar31, 0, '2027-03-31', dMar31), 1000000, '31 Mar 2027 entry is exact ₹10L on 31 Mar 2027');
  assert.ok(Math.abs(PC.valueOnDate(stMar31, 0, '2027-04-01', dMar31) - dMar31.rows[1].v[0]) < 1e-6, '1 Apr 2027 matches annual engine closing balance');

  // 29 Feb 2028 leap year FY 2027-28 (366 days)
  assert.strictEqual(PC.fyTotalDays(2027), 366, 'FY 2027-28 has 366 days');
  assert.strictEqual(PC.fyTotalDays(2026), 365, 'FY 2026-27 has 365 days');
  const stLeap = mkState({ age: 50, retAge: 52, goal: 1e7, val: 1e6, ret: 0.08, edate: '2027-04-01' });
  assert.strictEqual(PC.fyInfo(stLeap.assets[0], stLeap, 3).days, 366, 'Full leap FY has 366 days without capping at 365');
  assert.ok(Math.abs(ctx.calc(stLeap).rows[2].v[0] - 1080000) < 1e-6, 'Full leap FY earns exact 8% annual return');

  const stFeb29 = mkState({ age: 50, retAge: 52, goal: 1e7, val: 1e6, ret: 0.08, edate: '2028-02-29' });
  assert.strictEqual(PC.valueOnDate(stFeb29, 0, '2028-02-29'), 1000000, '29 Feb 2028 entry is exact ₹10L on 29 Feb 2028');
  assert.strictEqual(PC.fyInfo(stFeb29.assets[0], stFeb29, 3).days, 32, '29 Feb 2028 to 31 Mar 2028 is 32 inclusive days');

  // Retirement < 1 year away (1 Apr 2027)
  const stLt1 = mkState({ age: 50, retAge: 51, goal: 5e6, val: 1e6, ret: 0.08, edate: TODAY });
  const dLt1 = ctx.calc(stLt1);
  const reqLt1 = PC.additionalInvestmentRequired({
    goal: 5e6, projected: dLt1.rows[dLt1.ri].totRaw, annualRoi: 0.08, months: 3,
    startYear: 2026, retYear: 2027, fromMonth: '2027-01', toMonth: '2027-03', cmp: 'annual'
  });
  assert.ok(reqLt1 && reqLt1.months === 3 && reqLt1.monthly > 0, 'Retirement < 1 yr away yields 3-month suggestion');

  // 0% return
  const stZero = mkState({ age: 50, retAge: 60, goal: 5e6, val: 1e6, ret: 0, edate: TODAY });
  const dZero = ctx.calc(stZero);
  const reqZero = PC.additionalInvestmentRequired({
    goal: 5e6, projected: dZero.rows[dZero.ri].totRaw, annualRoi: 0, months: 111,
    startYear: 2026, retYear: 2036, fromMonth: '2027-01', toMonth: '2036-03', cmp: 'annual'
  });
  assert.strictEqual(dZero.rows[dZero.ri].totRaw, 1e6, '0% return keeps balance flat');
  assert.strictEqual(reqZero.monthly, Math.ceil(4e6 / 111), '0% return suggestion equals ceil(gap / months)');

  // Goal already met
  assert.strictEqual(
    PC.additionalInvestmentRequired({
      goal: 1e6, projected: 1e6, annualRoi: 0.08, months: 111,
      startYear: 2026, retYear: 2036, fromMonth: '2027-01', toMonth: '2036-03', cmp: 'annual'
    }),
    null,
    'Goal already met returns null suggestion'
  );

  // Yearly contribution scheduled Mar 2027 must NOT leak into Apr-Dec 2026 or 27 Dec 2026
  const stYr = mkState({ age: 50, retAge: 60, goal: 5e7, val: 0, ret: 0.08, edate: '2026-04-01' });
  stYr.assets[0].add = 120000;
  stYr.assets[0].amon = 3;
  stYr.assets[0].yfrom = '2027-01';
  stYr.assets[0].yto = '2035-12';
  stYr.assets[0].yrs = PC.yrsOf(stYr.assets[0], stYr);
  const mdYr = ctx.window.monthData(stYr);
  for (let m = 0; m < 11; m++) {
    assert.strictEqual(mdYr.rows[m].v[0], 0, `Yearly Mar 2027 deposit does not leak into ${mdYr.rows[m].label}`);
  }
  assert.strictEqual(PC.valueOnDate(stYr, 0, TODAY), 0, 'Yearly Mar 2027 deposit is ₹0 on 27 Dec 2026');
  assert.strictEqual(PC.valueOnDate(stYr, 0, '2027-03-01'), 120000, 'Yearly Mar 2027 deposit counts on 1 Mar 2027');

  // Maturing holding stops growing after maturity date
  const stMat = mkState({ age: 50, retAge: 60, goal: 5e7, val: 1e6, ret: 0.08, edate: '2026-04-01' });
  stMat.assets[0].mat = 2028;
  const dMat = ctx.calc(stMat);
  assert.strictEqual(PC.valueOnDate(stMat, 0, '2028-04-01', dMat), dMat.rows[2].v[0], 'Maturing holding matches maturity balance');
  assert.strictEqual(PC.valueOnDate(stMat, 0, '2030-06-15', dMat), dMat.rows[2].v[0], 'Maturing holding stops growing after maturity');
}

console.log('  ok   Goal Planner acceptance & boundary tests passed (frozen today: 27 Dec 2026)');

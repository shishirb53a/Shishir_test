#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
const engineSource = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'engine.js'), 'utf8');

function loadEngine() {
  const ctx = {
    console, Date, Math, Number, String, Array, Object, Set, Map, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat, Intl, JSON
  };
  vm.runInNewContext(engineSource, ctx);
  ctx.FreedomHorizon.setClock(() => new Date('2026-01-15T00:00:00Z'));
  return ctx.FreedomHorizon;
}

const approx = (a, b, tol = 1e-4, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)})`);
};

function basePlan(overrides = {}) {
  const FHE = loadEngine();
  const inp = Object.assign(FHE.defaults(), {
    age: '50', retire: '55', until: '70', corpus: '10000000', roi: '10',
    monthly: '100000', houseInflation: '0', reduceAge: '70', reducePercent: '0',
    buffer: '0', bufferRoi: '0', children: '0',
    preOn: '1', preEarn: '1200000', preRoi: '5',
    houseFund: '5000000',
    incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides);
  return { FHE, inp };
}

// 1. Exact repro: earn ₹12L, rent ₹6L, spend ₹12L, preRoi 5%, roi 10%
(function testReproWaterfall() {
  const { FHE, inp } = basePlan({
    incomeOn: '1', incomeCount: '1',
    incName1: 'Rent', incAmt1: '600000', incGrowth1: '0',
    incFrom1: '2027', incTo1: '2046'
  });
  assert.strictEqual(FHE.validateAll(inp).length, 0, 'Plan should be valid');

  const sim = FHE.simulate(inp);
  const hz = FHE.horizonReport(inp);

  // Year 1: ₹6L rent surplus sits in savings fund S (not in corpus P)
  const y1 = sim.rows[0];
  approx(y1.startS, 0, 1e-6, 'Y1 startS');
  approx(y1.income, 600000, 1e-6, 'Y1 income');
  approx(y1.used, 1200000, 1e-6, 'Y1 used');
  approx(y1.draw, 0, 1e-6, 'Y1 draw');
  approx(y1.endS, 600000, 1e-6, 'Y1 endS holds ₹6L rent surplus');
  approx(y1.netSaved, 600000, 1e-6, 'Y1 netSaved includes rent');
  approx(y1.endP, 10000000 * 1.10, 1e-4, 'Y1 corpus P grows at 10% without ₹6L rent');

  // Year 2: ₹6L compounds at preRoi 5% = ₹30,000 interest
  const y2 = sim.rows[1];
  approx(y2.startS, 600000, 1e-6, 'Y2 startS');
  approx(y2.interestS, 30000, 1e-4, 'Y2 interestS at 5% preRoi');
  approx(y2.endS, 1230000, 1e-4, 'Y2 endS');
  approx(y2.netSaved, 630000, 1e-4, 'Y2 netSaved includes rent + savings interest');
  approx(y2.endS - y2.startS, y2.netSaved, 1e-4, 'Y2 endS delta matches netSaved');
  approx(y2.endP, y1.endP * 1.10, 1e-4, 'Y2 corpus P still excludes rent during earning phase');

  // Year 5 (retirement): savings fund merges into corpus P
  const y5 = sim.rows[4];
  assert.ok(y5.merged > 0, 'Savings fund merges into P at retirement year');
  approx(y5.endS, y5.merged, 1e-4, 'Y5 endS reflects merged amount');
  approx(y5.total, y5.endP, 1e-4, 'After merge, total === endP');

  // Year 6 (retired): rent resumes flowing directly into P
  const y6 = sim.rows[5];
  assert.strictEqual(y6.earning, false);
  approx(y6.netSaved, 0, 1e-6, 'Retired netSaved is 0');
  approx(y6.endP, y6.startP * 1.10 + y6.income - y6.O, 1e-4, 'Retired P receives income directly');

  // horizonReport matches simulate() netSaved, used, draw, endS for every row
  sim.rows.forEach((r, idx) => {
    const h = hz[idx];
    approx(h.netSaved, r.netSaved, 1e-6, `horizonReport netSaved y${r.y}`);
    approx(h.paidByEarn, r.used, 1e-6, `horizonReport paidByEarn y${r.y}`);
    approx(h.fromCorpus, r.draw, 1e-6, `horizonReport fromCorpus y${r.y}`);
    approx(h.endS, r.endS, 1e-6, `horizonReport endS y${r.y}`);
  });
})();

// 2. Reserve interest & kept lump-sum income routed through cash pool S (lump principal stays in P)
(function testReserveInterestAndLumpIncomeWaterfall() {
  const { FHE, inp } = basePlan({
    corpus: '12000000', buffer: '2000000', bufferRoi: '6',
    houseFund: '6000000',
    incomeOn: '1', incomeCount: '1',
    incName1: 'Rent', incAmt1: '300000', incGrowth1: '0',
    incFrom1: '2027', incTo1: '2040',
    lumpCount: '1', lumpLabel1: 'Bond', lumpAmount1: '1000000',
    lumpYear1: '2027', lumpRate1: '8', lumpTreatment1: 'keep'
  });
  assert.strictEqual(FHE.validateAll(inp).length, 0, 'Reserve + lump plan should be valid');
  const sim = FHE.simulate(inp);

  // Year 1: reserveYield = ₹1.2L, rent = ₹3L, lump.income = 0 (starts year after receipt)
  const y1 = sim.rows[0];
  approx(y1.reserveYield, 120000, 1e-4, 'Y1 reserveYield');
  approx(y1.lumpReceived, 1000000, 1e-4, 'Y1 lump received');
  approx(y1.lumpHeld, 1000000, 1e-4, 'Y1 lump held');
  approx(y1.endS, 420000, 1e-4, 'Y1 endS = 12L + 3L + 1.2L - 12L');
  approx(y1.endP, (12000000 - 2000000) * 1.10, 1e-4, 'Y1 P excludes rent & reserveYield');

  // Year 2: lump.income = ₹80,000 also routes into S
  const y2 = sim.rows[1];
  const expectedInflow = 1200000 + 300000 + 80000 + 120000;
  const expectedInterestS = 420000 * 0.05;
  approx(y2.interestS, expectedInterestS, 1e-4, 'Y2 interestS');
  approx(y2.endS, 420000 + expectedInterestS + expectedInflow - 1200000, 1e-4, 'Y2 endS includes lump income & reserveYield');
  approx(y2.netSaved, expectedInflow + expectedInterestS - 1200000, 1e-4, 'Y2 netSaved matches');
  approx(y2.endP, y1.endP * 1.10, 1e-4, 'Y2 P still excludes income & reserveYield');
})();

// 3. Deficit year (O > earn + income + reserveYield + interestS): drains S first, then P
(function testDeficitDrainsSavingsThenCorpus() {
  const { FHE, inp } = basePlan({
    preEarn: '600000', monthly: '100000', // earn 6L, spend 12L
    buffer: '1000000', bufferRoi: '5',   // reserveYield 0.5L
    incomeOn: '1', incomeCount: '1',
    incName1: 'Pension', incAmt1: '200000', incGrowth1: '0',
    incFrom1: '2027', incTo1: '2040'
  });
  const sim = FHE.simulate(inp);
  const y1 = sim.rows[0];
  approx(y1.used, 850000, 1e-4, 'Y1 used = 6L + 2L + 0.5L');
  approx(y1.endS, 0, 1e-4, 'Y1 endS depleted');
  approx(y1.draw, 350000, 1e-4, 'Y1 draw from P = 12L - 8.5L');
  approx(y1.netSaved, -350000, 1e-4, 'Y1 netSaved = -3.5L');
  approx(y1.endP, (10000000 - 1000000) * 1.10 - 350000, 1e-4, 'Y1 P pays only net deficit');
})();

// 4. Cross-view invariants: bucketsAt, schedule, calculate, and preRoi === roi parity
(function testCrossViewInvariants() {
  const { FHE, inp } = basePlan({
    corpus: '15000000', buffer: '2000000', bufferRoi: '6',
    houseFund: '6000000',
    incomeOn: '1', incomeCount: '1',
    incName1: 'Rent', incAmt1: '600000', incGrowth1: '3',
    incFrom1: '2027', incTo1: '2046',
    preRoi: '5', roi: '10'
  });

  // bucketsAt sum === schedule bal + reserve for every age
  const reserve = Number(inp.buffer);
  for (let age = 50; age <= 70; age++) {
    const bSum = FHE.bucketsAt(inp, age).reduce((s, x) => s + x.value, 0);
    const sch = FHE.schedule(inp, age);
    const last = sch[sch.length - 1];
    approx(bSum, last.bal + reserve, 0.01, `bucketsAt matches schedule at age ${age}`);
    if (sch.length > 1) {
      const prev = sch[sch.length - 2];
      approx(prev.bal + last.in - last.out, last.bal, 0.01, `schedule balances at age ${age}`);
    }
  }

  // calculate() identity: available - needed === endingSpendable / (1 + roi)^years
  const r = FHE.calculate(inp);
  assert.strictEqual(r.ok, true);
  const expectedSurplus = r.plan.endingSpendable / (1.10 ** 20);
  approx(r.surplus, expectedSurplus, 0.01, 'calculate() surplus equals discounted ending balance');

  // When preRoi === roi, routing income & reserveYield through S vs P gives identical retirement total
  const sameRate = Object.assign({}, inp, { preRoi: '10', roi: '10' });
  const simSame = FHE.simulate(sameRate);
  const rSame = FHE.calculate(sameRate);
  approx(rSame.surplus, rSame.plan.endingSpendable / (1.10 ** 20), 0.01, 'preRoi===roi surplus identity');
  // Compare manual P compounding at 10% directly with all cash flows
  let pCheck = Number(sameRate.corpus) - reserve;
  for (const row of simSame.rows.slice(0, 5)) {
    pCheck = pCheck * 1.10 + row.earn + row.income + row.reserveYield - row.O;
  }
  approx(simSame.rows[4].total, pCheck, 0.01, 'When preRoi===roi, waterfall produces exact same retirement balance');

  // preOn === '0' remains completely unaffected
  const noEarn = Object.assign({}, inp, { preOn: '0' });
  const simOff = FHE.simulate(noEarn);
  simOff.rows.forEach(row => {
    assert.strictEqual(row.earning, false);
    assert.strictEqual(row.used, 0);
    assert.strictEqual(row.endS, 0);
    assert.strictEqual(row.netSaved, 0);
    approx(row.draw, row.O, 1e-6);
    approx(row.endP, row.startP * 1.10 + row.income + row.reserveYield - row.O, 1e-4);
  });
})();

console.log('  ok   Pre-retirement earning phase routes income and reserve interest through canonical waterfall matching horizonReport, bucketsAt, schedule, and calculate');

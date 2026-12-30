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
    age: '50', retire: '50', until: '55', corpus: '1000000', roi: '10',
    monthly: '100000', houseInflation: '0', reduceAge: '55', reducePercent: '0',
    buffer: '0', bufferRoi: '0', children: '0',
    preOn: '0', houseFund: '500000',
    incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides);
  return { FHE, inp };
}

// 1. Exact repro: Age 50 -> 55, corpus ₹10L, ROI 10%, monthly ₹1L (0% infl)
(function testNegativeBalanceStopsCompounding() {
  const { FHE, inp } = basePlan();
  assert.strictEqual(FHE.validateAll(inp).length, 0, 'Repro plan should be valid');

  const sim = FHE.simulate(inp);
  const hz = FHE.horizonReport(inp, { currentYear: 2026 });
  const sch = FHE.schedule(inp, 55, { currentYear: 2026 });
  const calc = FHE.calculate(inp);

  assert.strictEqual(calc.ok, true);
  assert.strictEqual(calc.plan.runout, 51, 'First runout occurs at age 51 (year 2027)');

  // Year 2027 (age 51): positive start ₹10L earns ₹1L, closes at -₹1L
  approx(hz[0].start, 1000000, 1e-4, '2027 start');
  approx(hz[0].interest, 100000, 1e-4, '2027 interest');
  approx(hz[0].moneyIn, 100000, 1e-4, '2027 moneyIn');
  approx(hz[0].end, -100000, 1e-4, '2027 end');

  // Year 2028 (age 52): negative start -₹1L earns ₹0 (no phantom -₹10k)
  approx(hz[1].start, -100000, 1e-4, '2028 start');
  approx(hz[1].interest, 0, 1e-6, '2028 interest is 0');
  approx(hz[1].moneyIn, 0, 1e-6, '2028 moneyIn is 0');
  approx(sch[2].in, 0, 1e-6, '2028 schedule.in is 0');
  approx(hz[1].end, -1300000, 1e-4, '2028 end is -₹13L');

  // Year 2031 (age 55): closes at -₹49L instead of -₹57.16L
  approx(hz[4].end, -4900000, 1e-4, '2031 end is -₹49L with zero phantom debt interest');
  approx(sch[5].bal, -4900000, 1e-4, '2031 schedule.bal matches horizonReport');

  // Unification: schedule().in/out === horizonReport().moneyIn/moneyOut for every year
  sim.rows.forEach((r, idx) => {
    const h = hz[idx], s = sch[idx + 1];
    approx(h.moneyIn, s.in, 1e-4, `moneyIn matches schedule.in y${r.y}`);
    approx(h.moneyOut, s.out, 1e-4, `moneyOut matches schedule.out y${r.y}`);
    assert.ok(h.moneyIn >= 0, `moneyIn is never negative y${r.y}`);
    approx(h.start + h.moneyIn - h.moneyOut, h.end, 1e-4, `horizonReport balances y${r.y}`);
  });

  // bucketsAt() stays reconciled with schedule().bal + reserve across post-runout years
  for (let age = 50; age <= 55; age++) {
    const bSum = FHE.bucketsAt(inp, age).reduce((s, x) => s + x.value, 0);
    const sRow = sch[age - 50];
    approx(bSum, sRow.bal, 0.01, `bucketsAt matches schedule at age ${age}`);
  }

  // PV required today is unchanged (exact amount needed to keep balance >= 0)
  const expectedNeeded = 1200000 * (1 - 1.10 ** -5) / 0.10;
  approx(calc.needed, expectedNeeded, 0.01, 'needed PV unchanged');
})();

// 2. Negative balance with mixed buckets (one positive, one negative) where total P <= 0
(function testMixedBucketsWithNegativeStartP() {
  const { FHE, inp } = basePlan({
    corpus: '1000000', houseFund: '200000', roi: '10', monthly: '100000'
  });
  const sch = FHE.schedule(inp, 55, { currentYear: 2026 });
  for (let age = 50; age <= 55; age++) {
    const bSum = FHE.bucketsAt(inp, age).reduce((s, x) => s + x.value, 0);
    approx(bSum, sch[age - 50].bal, 0.01, `mixed buckets match schedule at age ${age}`);
  }
})();

// 3. Negative ROI on positive balance: market loss goes to moneyOut, moneyIn stays >= 0
(function testNegativeRoiMoneyInOutUnified() {
  const { FHE, inp } = basePlan({
    corpus: '5000000', houseFund: '2500000', roi: '-5', monthly: '50000'
  });
  const hz = FHE.horizonReport(inp, { currentYear: 2026 });
  const sch = FHE.schedule(inp, 55, { currentYear: 2026 });

  assert.ok(hz[0].interest < 0, 'Negative ROI on positive startP produces negative investment interest');
  assert.strictEqual(hz[0].moneyIn, 0, 'moneyIn does not go negative during market loss');
  approx(hz[0].moneyIn, sch[1].in, 1e-4, 'horizonReport moneyIn matches schedule.in on negative ROI');
  approx(hz[0].moneyOut, sch[1].out, 1e-4, 'horizonReport moneyOut matches schedule.out on negative ROI');
  approx(hz[0].moneyOut, 600000 + 250000, 1e-4, 'moneyOut includes ₹6L spending + ₹2.5L market loss');
  approx(hz[0].start + hz[0].moneyIn - hz[0].moneyOut, hz[0].end, 1e-4, 'horizonReport balances on negative ROI');
})();

// 4. Healthy positive-balance plan remains completely unchanged
(function testPositivePlanUnchanged() {
  const { FHE, inp } = basePlan({
    corpus: '10000000', houseFund: '5000000', roi: '10', monthly: '80000'
  });
  const r = FHE.calculate(inp);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.plan.runout, null);
  approx(r.surplus, r.plan.endingSpendable / (1.10 ** 5), 0.01, 'healthy plan surplus PV identity intact');
})();

console.log('  ok   Negative balances earn 0% return and horizonReport moneyIn/moneyOut match schedule across shortfall, mixed-bucket, and negative-ROI cases');

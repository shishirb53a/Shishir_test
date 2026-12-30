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
    console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat, encodeURIComponent
  };
  vm.createContext(ctx);
  vm.runInContext(engineSource, ctx);
  return ctx.FreedomHorizon;
}

function makePlan(FHE, overrides = {}) {
  const v = Object.assign(FHE.defaults(), {
    age: '50', retire: '50', until: '60', corpus: '20000000', houseFund: '10000000',
    roi: '8', monthly: '50000', houseInflation: '5', reduceAge: '60', reducePercent: '0',
    buffer: '1000000', bufferRoi: '6', children: '1', childAge1: '18', classToday1: '12', stage1: '0',
    feeYears1: '0', annualFee1: '0', educationInflation1: '10', educationFund1: '0',
    weddingAge1: '26', weddingYears1: '8', weddingCost1: '1000000', weddingInflation1: '8', weddingFund1: '500000',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides);
  return v;
}

// 1. Deterministic future clock (2031): schedule(), horizonReport(), calculate(), and currentYear() all agree on 2031
(function testSetClockPropagatesToAllEngineFunctions() {
  const FHE = loadEngine();
  FHE.setClock(() => new Date('2031-12-31T12:00:00Z'));
  const v = makePlan(FHE, {
    lumpCount: '1', lumpLabel1: 'Bonus', lumpAmount1: '1000000',
    lumpYear1: '2033', lumpRate1: '0', lumpTreatment1: 'keep'
  });

  assert.strictEqual(FHE.currentYear(), 2031, 'currentYear() reflects setClock()');

  const sch = FHE.schedule(v, 55);
  assert.strictEqual(sch[0].year, 2031, 'schedule() starts at setClock year 2031');
  assert.strictEqual(sch[1].year, 2032, 'schedule() row 1 is 2032');
  assert.strictEqual(sch[5].year, 2036, 'schedule() row 5 is 2036');

  const hz = FHE.horizonReport(v);
  assert.strictEqual(hz[0].year, 2032, 'horizonReport() Year 1 is 2032');
  const lumpRow = hz.find(r => r.lumpReceived > 0);
  assert.ok(lumpRow && lumpRow.year === 2033, 'horizonReport() aligns lump-sum receipt year with setClock');
  assert.ok(lumpRow.what.includes('Bonus received'), 'horizonReport() event text uses setClock year');

  const calc = FHE.calculate(v);
  assert.strictEqual(calc.ok, true);
  assert.ok(calc.rows.some(r => r.name === 'Child 1 · wedding (2039)'), 'calculate() wedding label uses setClock year 2031 + 8 = 2039');
})();

// 2. Explicit opts.currentYear still overrides setClock()
(function testExplicitOptsCurrentYearOverridesClock() {
  const FHE = loadEngine();
  FHE.setClock(() => new Date('2031-06-15T00:00:00Z'));
  const v = makePlan(FHE);

  const sch = FHE.schedule(v, 52, { currentYear: 2040 });
  assert.strictEqual(sch[0].year, 2040, 'schedule() respects opts.currentYear');
  const hz = FHE.horizonReport(v, { currentYear: 2040 });
  assert.strictEqual(hz[0].year, 2041, 'horizonReport() respects opts.currentYear');
  const calc = FHE.calculate(v, { currentYear: 2040 });
  assert.ok(calc.rows.some(r => r.name === 'Child 1 · wedding (2048)'), 'calculate() respects opts.currentYear');
})();

// 3. No stale drift across New Year rollover within a single horizonReport() call
(function testNoMidnightRolloverDriftInsideHorizonReport() {
  const FHE = loadEngine();
  let calls = 0;
  FHE.setClock(() => { calls++; return new Date(calls <= 1 ? '2026-12-31T23:59:59Z' : '2027-01-01T00:00:01Z'); });
  const v = makePlan(FHE, {
    lumpCount: '1', lumpLabel1: 'Grant', lumpAmount1: '500000',
    lumpYear1: '2028', lumpRate1: '0', lumpTreatment1: 'spent'
  });
  const hz = FHE.horizonReport(v);
  assert.strictEqual(hz[0].year, 2027, 'horizonReport() captures nowYear() once for Year 1');
  const r2028 = hz.find(r => r.year === 2028);
  assert.ok(r2028 && r2028.what.includes('Grant received and spent'), 'horizonReport() event label uses captured cy, not drifting clock');
})();

// 4. All UI modules delegate calendar year lookups to FHE.currentYear() (with fallback)
(function testUIModulesUseSharedClock() {
  const uiFiles = ['ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js', 'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'];
  for (const f of uiFiles) {
    const src = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', f), 'utf8');
    const lines = src.split('\n');
    lines.forEach((line, idx) => {
      if (line.includes('new Date().getFullYear()')) {
        assert.ok(line.includes('FHE.currentYear'), `${f}:${idx + 1} must read FHE.currentYear() before falling back to new Date().getFullYear()`);
      }
    });
  }
  const engLines = engineSource.split('\n');
  engLines.forEach((line, idx) => {
    assert.ok(!line.includes('new Date().getFullYear()'), `engine.js:${idx + 1} must use nowYear(), not new Date().getFullYear()`);
  });
})();

console.log('  ok   schedule(), horizonReport(), calculate(), currentYear(), and all UI modules use nowYear() consistently');

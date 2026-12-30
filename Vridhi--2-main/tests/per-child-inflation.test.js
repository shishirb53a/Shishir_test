#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
const engineSource = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'engine.js'), 'utf8');
const rpUiSource = [
  'ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js',
  'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'
].map(f => fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', f), 'utf8')).join('\n');
const landingSource = fs.readFileSync(path.join(rootDir, 'modules', 'landing', 'landing.js'), 'utf8');

const harnessSrc = fs.readFileSync(path.join(__dirname, 'retirement-add-person-flow.test.js'), 'utf8');
const harnessCode = harnessSrc.split('\n').slice(13, 453).join('\n');
const { createHarness, buildValidPlan } = new Function(
  'engineSource', 'rpUiSource', 'landingSource', 'vm', 'console', 'Intl', 'Date', 'JSON',
  'Object', 'Array', 'String', 'Number', 'Math', 'Set', 'Map', 'RegExp', 'Error',
  'isFinite', 'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent',
  harnessCode + '\nreturn { createHarness, buildValidPlan };'
)(engineSource, rpUiSource, landingSource, vm, console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent);

function makeTwoChildEnv(overrides = {}) {
  const pre = createHarness();
  const base = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '45', retire: '55', until: '85',
    corpus: '40000000', houseFund: '20000000', buffer: '2000000', bufferRoi: '6',
    monthly: '100000', houseInflation: '5', reduceAge: '65', reducePercent: '0',
    roi: '9', preOn: '0', children: '2',
    childAge1: '16', stage1: '0', classToday1: '11', feeYears1: '4', annualFee1: '400000',
    childAge2: '12', stage2: '0', classToday2: '7', feeYears2: '4', annualFee2: '400000',
    educationFund1: '2000000', educationFund2: '2000000',
    weddingFund1: '2000000', weddingFund2: '2000000',
    weddingYears1: '8', weddingCost1: '2000000',
    weddingYears2: '8', weddingCost2: '2000000',
    educationInflation: '6', weddingInflation: '6'
  }, overrides));
  return createHarness({
    fh: { v: base, t: 1700000000000, rep: 1 },
    fhp: { active: 'p1', profiles: { p1: { name: 'Parent', v: Object.assign({}, base), t: 1700000000000, rep: 1, created: 1 } } },
    assets: [],
    members: [{ id: 1, name: 'Parent', role: 'Self', age: 45 }],
    policies: []
  });
}

// 1. Legacy saved plan with shared educationInflation/weddingInflation migrates identically and allows independent edits
(function testLegacyMigrationAndIndependentUIEdits() {
  const env = makeTwoChildEnv({ educationInflation: '6', weddingInflation: '6' });
  const FHE = env.ctx.FreedomHorizon;

  // Before opening UI, engine direct calculation with legacy shared keys works identically
  const legacyV = env.ctx.S.fh.v;
  delete legacyV.educationInflation1;
  delete legacyV.educationInflation2;
  delete legacyV.weddingInflation1;
  delete legacyV.weddingInflation2;
  assert.strictEqual(FHE.validateAll(legacyV).length, 0, 'Legacy plan without per-child inflation keys still validates');
  const legacyC1Edu = FHE.collegeCost(legacyV, 1);
  const legacyC2Edu = FHE.collegeCost(legacyV, 2);
  const legacyC1Wed = FHE.weddingCost(legacyV, 1);
  const legacyC2Wed = FHE.weddingCost(legacyV, 2);
  assert.strictEqual(legacyC1Edu.future, legacyC2Edu.future, 'Equal legacy education rates yield identical costs');
  assert.strictEqual(legacyC1Wed.future, legacyC2Wed.future, 'Equal legacy wedding rates yield identical costs');

  // Open wizard: applySaved migrates 6% to both Child 1 and Child 2
  env.ctx.fhOpen('status');
  const FH = env.ctx.__RPUI_NS.FH;
  assert.strictEqual(FH.v.educationInflation1, '6');
  assert.strictEqual(FH.v.educationInflation2, '6');
  assert.strictEqual(FH.v.weddingInflation1, '6');
  assert.strictEqual(FH.v.weddingInflation2, '6');

  // Confirm College renders separate inputs inside Child 1 and Child 2 panels (no shared input)
  env.doc.getElementById('fh-t-college').click();
  assert.strictEqual(env.doc.getElementById('fh-educationInflation'), null, 'Shared educationInflation input is removed from UI');
  const edu1 = env.doc.getElementById('fh-educationInflation1');
  const edu2 = env.doc.getElementById('fh-educationInflation2');
  assert.ok(edu1 && edu2, 'Separate educationInflation1 and educationInflation2 inputs exist');
  edu1.value = '10';
  edu1.dispatchEvent({ type: 'input', target: edu1 });
  assert.strictEqual(FH.v.educationInflation1, '10');
  assert.strictEqual(FH.v.educationInflation2, '6', 'Changing Child 1 education inflation must not change Child 2');
  assert.strictEqual(edu2.value, '6');

  // Confirm Weddings renders separate inputs inside Child 1 and Child 2 panels (no shared input)
  env.doc.getElementById('fh-t-weddings').click();
  assert.strictEqual(env.doc.getElementById('fh-weddingInflation'), null, 'Shared weddingInflation input is removed from UI');
  const wed1 = env.doc.getElementById('fh-weddingInflation1');
  const wed2 = env.doc.getElementById('fh-weddingInflation2');
  assert.ok(wed1 && wed2, 'Separate weddingInflation1 and weddingInflation2 inputs exist');
  wed1.value = '12';
  wed1.dispatchEvent({ type: 'input', target: wed1 });
  assert.strictEqual(FH.v.weddingInflation1, '12');
  assert.strictEqual(FH.v.weddingInflation2, '6', 'Changing Child 1 wedding inflation must not change Child 2');
  assert.strictEqual(wed2.value, '6');

  // Finish and verify Summary footer, engine costs, and simulate() year-by-year fees/weddings
  env.doc.getElementById('fh-finish').click();
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('Edu infl C1 <b>10%</b>'), 'Summary shows Child 1 education inflation');
  assert.ok(sxHtml.includes('Edu infl C2 <b>6%</b>'), 'Summary shows Child 2 education inflation');
  assert.ok(sxHtml.includes('Wedding infl C1 <b>12%</b>'), 'Summary shows Child 1 wedding inflation');
  assert.ok(sxHtml.includes('Wedding infl C2 <b>6%</b>'), 'Summary shows Child 2 wedding inflation');

  const saved = env.ctx.S.fh.v;
  const sim = FHE.simulate(saved);
  assert.ok(Math.abs(sim.rows[0].fee[1] - 400000 * 1.10) < 0.01, 'Year 1 fee for Child 1 uses 10%');
  assert.ok(Math.abs(sim.rows[0].fee[2] - 400000 * 1.06) < 0.01, 'Year 1 fee for Child 2 uses 6%');
  assert.ok(Math.abs(sim.rows[7].wed[1] - 2000000 * Math.pow(1.12, 8)) < 0.01, 'Year 8 wedding for Child 1 uses 12%');
  assert.ok(Math.abs(sim.rows[7].wed[2] - 2000000 * Math.pow(1.06, 8)) < 0.01, 'Year 8 wedding for Child 2 uses 6%');
})();

// 2. Equal per-child rates preserve the compact single-label Summary output
(function testEqualRatesKeepCompactSummary() {
  const env = makeTwoChildEnv({
    educationInflation: '', weddingInflation: '',
    educationInflation1: '8', educationInflation2: '8',
    weddingInflation1: '7', weddingInflation2: '7'
  });
  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('Edu infl <b>8%</b>'), 'Equal edu rates keep single Edu infl label');
  assert.ok(sxHtml.includes('Wedding infl <b>7%</b>'), 'Equal wedding rates keep single Wedding infl label');
  assert.ok(!sxHtml.includes('Edu infl C1'), 'No split C1/C2 label when rates match');
})();

// 3. Clearing Child 1 inflation on a migrated plan triggers required validation (does not silently fall back)
(function testClearingMigratedChildInflationIsValidated() {
  const env = makeTwoChildEnv({ educationInflation: '8', weddingInflation: '7' });
  env.ctx.fhOpen('status');
  const FH = env.ctx.__RPUI_NS.FH;
  FH.v.educationInflation1 = '';
  const issues = env.ctx.FreedomHorizon.validateAll(FH.v);
  assert.ok(issues.some(i => i.field === 'educationInflation1'), 'Blank Child 1 education inflation fails validation after migration');
})();

// 4. Child 1 marked N/A skips educationInflation1 while still validating educationInflation2
(function testNAChildSkipsEducationInflation() {
  const env = makeTwoChildEnv({
    stage1: '5',
    educationInflation: '',
    educationInflation1: '',
    educationInflation2: '9',
    weddingInflation: '',
    weddingInflation1: '7',
    weddingInflation2: '7'
  });
  const issues = env.ctx.FreedomHorizon.validateAll(env.ctx.S.fh.v);
  assert.strictEqual(issues.length, 0, 'N/A child does not require educationInflation1');
})();

console.log('  ok   Per-child education and wedding inflation stay independent with full legacy compatibility');

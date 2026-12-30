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

function makeEnv(overrides = {}) {
  const pre = createHarness();
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '50', retire: '50', until: '60', corpus: '15000000', roi: '8',
    monthly: '100000', houseInflation: '5', reduceAge: '60', reducePercent: '0',
    buffer: '0', bufferRoi: '0', children: '0',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: { active: 'p1', profiles: { p1: { name: 'P1', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'p1', ids: [] } } } },
    assets: [],
    members: [{ id: 1, name: 'P1', role: 'Self', age: 50 }],
    policies: []
  });
  return { env, v, FHE: env.ctx.FreedomHorizon, NS: env.ctx.__RPUI_NS };
}

// 1. Kept lump sum at 0% in final year: no "from <finalYear+1>" and no "and their ongoing income"
(function testFinalYearZeroRateKeptLumpSum() {
  const y0 = new Date().getFullYear();
  const finalYear = y0 + 10;
  const { env, v, FHE, NS } = makeEnv({
    lumpCount: '1', lumpLabel1: 'Final Sale', lumpAmount1: '5000000',
    lumpYear1: String(finalYear), lumpRate1: '0', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);

  const oi = NS.sxParts(v, r, false).oi;
  assert.ok(oi.includes('Final Sale'), 'Shows lump sum label');
  assert.ok(oi.includes('kept; no ongoing income'), 'States kept with no ongoing income when rate is 0%');
  assert.ok(!oi.includes(`from ${finalYear + 1}`), 'Does not show income starting outside the plan');
  assert.ok(!oi.includes('Receipts and their ongoing income'), 'Impact wording omits nonexistent ongoing income');
  assert.ok(oi.includes('no ongoing income within the plan years'), 'Impact clarifies no in-plan ongoing income');

  // Legacy detail summary agrees
  env.ctx.fhOpen('summary');
  const lumpRowsHtml = env.doc.getElementById('fh-sm-lump-rows').innerHTML;
  assert.ok(lumpRowsHtml.includes('Kept; no ongoing income'), 'Detail summary states Kept; no ongoing income');
  assert.ok(!lumpRowsHtml.includes(`from ${finalYear + 1}`), 'Detail summary omits finalYear+1');
})();

// 2. Kept lump sum at 6% in final year: flags income starts after plan ends & excludes from in-plan impact wording and howHTML
(function testFinalYearPositiveRateKeptLumpSum() {
  const y0 = new Date().getFullYear();
  const finalYear = y0 + 10;
  const { env, v, FHE, NS } = makeEnv({
    lumpCount: '1', lumpLabel1: 'Terminal Bond', lumpAmount1: '5000000',
    lumpYear1: String(finalYear), lumpRate1: '6', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);

  const oi = NS.sxParts(v, r, false).oi;
  assert.ok(oi.includes(`after plan ends (${finalYear + 1})`), 'Flags that ongoing income starts after plan ends');
  assert.ok(!oi.includes(`from ${finalYear + 1}`), 'Does not imply income starts during the plan');
  assert.ok(!oi.includes('Receipts and their ongoing income'), 'Impact wording excludes after-plan income');
  assert.ok(oi.includes('no ongoing income within the plan years'), 'Impact clarifies no ongoing income within plan years');
  assert.ok(oi.includes('₹0 yearly income') || oi.includes('₹0.00'), 'Header yearly income shows ₹0 in-plan income');

  const how = NS.howHTML(v);
  assert.ok(!how.includes(`Terminal Bond income:`), 'howHTML Step 1 omits income starting after plan ends');

  env.ctx.fhOpen('summary');
  const lumpRowsHtml = env.doc.getElementById('fh-sm-lump-rows').innerHTML;
  assert.ok(lumpRowsHtml.includes(`after plan ends (${finalYear + 1})`), 'Detail summary notes income starts after plan ends');
})();

// 3. Normal in-plan kept lump sum at 6%: preserves "a year from <year+1>" and "Receipts and their ongoing income"
(function testInPlanKeptLumpSumUnchanged() {
  const y0 = new Date().getFullYear();
  const { v, FHE, NS } = makeEnv({
    lumpCount: '1', lumpLabel1: 'Rental Bond', lumpAmount1: '5000000',
    lumpYear1: String(y0 + 1), lumpRate1: '6', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  const oi = NS.sxParts(v, r, false).oi;
  assert.ok(oi.includes(`a year from ${y0 + 2}`), 'Keeps standard income start wording for in-plan lump sums');
  assert.ok(oi.includes('Receipts and their ongoing income (flat nominal payout; does not compound or inflate) reduce the money needed today by'), 'Keeps standard impact wording with flat payout note when in-plan income exists');
})();

console.log('  ok   Final-year and 0%-rate kept lump sums accurately label income timing and impact across Summary, detail list, and howHTML');

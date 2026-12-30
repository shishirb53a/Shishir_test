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
    age: '50', retire: '50', until: '70', corpus: '15000000', roi: '8',
    monthly: '100000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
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
  return { env, v, FHE: env.ctx.FreedomHorizon, howHTML: env.ctx.__RPUI_NS.howHTML };
}

// 1. D2b repro: housePV excludes lump-sum principal flows; lumpPV is tracked separately in est, rows, and howHTML
(function testLumpPrincipalPVInEquation() {
  const y0 = new Date().getFullYear();
  const { FHE, v, howHTML } = makeEnv({
    lumpCount: '1', lumpLabel1: 'Property Sale', lumpAmount1: '60000000',
    lumpYear1: String(y0 + 1), lumpRate1: '0', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  const est = FHE.plan(v);
  const sim = FHE.simulate(v);
  const rt = 0.08;
  let grossPV = 0, lumpPV = 0;
  sim.rows.forEach(q => {
    grossPV += q.house / (1 + rt) ** q.y;
    lumpPV += (q.lumpReceived - q.lumpSpent - q.lumpHeld + q.lumpAdded) / (1 + rt) ** q.y;
  });
  assert.ok(Math.abs(grossPV - est.housePV) < 0.01, 'grossPV equals est.housePV (no lump-sum principal folded into Household)');
  assert.ok(Math.abs(lumpPV - est.lumpPV) < 0.01, 'est.lumpPV equals discounted lump-sum principal flows');
  assert.ok(Math.abs((est.housePV - est.lumpPV) - (grossPV - lumpPV)) < 0.01, 'combined net PV preserved');

  const lumpRow = r.rows.find(row => row.name === 'Lump-sum principal, net');
  assert.ok(lumpRow, 'calculate().rows includes separate Lump-sum principal, net row');
  assert.strictEqual(lumpRow.lump, true);
  assert.strictEqual(lumpRow.credit, true);
  assert.ok(Math.abs(lumpRow.needed - (-est.lumpPV)) < 0.01, 'Lump-sum row equals -est.lumpPV');

  const html = howHTML(v);
  assert.ok(html.includes('Property Sale'), 'Explains kept lump sum by label');
  assert.ok(html.includes(`added back in ${y0 + 20}`), 'Explains kept principal added back in final year');
  assert.ok(html.includes('Lump-sum principal flows'), 'Includes lump-sum principal flows section');
  assert.ok(html.includes('Lowers what you need by'), 'States reduction in today money');

  const resMatch = html.match(/<p class="hw-res">([^<]*= <b>Needs [^<]+ today<\/b>)<\/p>/);
  assert.ok(resMatch, 'Step 1 equation matches positive est.housePV');
  assert.ok(!resMatch[1].includes('₹0 '), 'Equation does not include zero income term when none exists');
})();

// 2. Kept lump sum with ongoing income (no other income streams): incPV stays in Household, lumpPV is separate
(function testKeptLumpIncomeAndPrincipalPV() {
  const y0 = new Date().getFullYear();
  const { FHE, v, howHTML } = makeEnv({
    lumpCount: '1', lumpLabel1: 'Annuity Bond', lumpAmount1: '10000000',
    lumpYear1: String(y0 + 1), lumpRate1: '6', lumpTreatment1: 'keep'
  });
  const html = howHTML(v);
  assert.ok(html.includes('Annuity Bond income:'), 'Lists kept lump-sum ongoing income');
  assert.ok(html.includes(`from ${y0 + 2}`), 'Income starts the year after receipt');
  assert.ok(html.includes('Lump-sum principal flows'), 'Includes lump-sum principal PV section');

  const r = FHE.calculate(v);
  const est = FHE.plan(v), sim = FHE.simulate(v), rt = 0.08;
  let grossPV = 0, incPV = 0, lumpPV = 0;
  sim.rows.forEach(q => {
    grossPV += q.house / (1 + rt) ** q.y;
    incPV += q.income / (1 + rt) ** q.y;
    lumpPV += (q.lumpReceived - q.lumpSpent - q.lumpHeld + q.lumpAdded) / (1 + rt) ** q.y;
  });
  assert.ok(incPV > 0 && lumpPV > 0);
  assert.ok(Math.abs((grossPV - incPV) - est.housePV) < 0.01, 'grossPV - incPV === est.housePV');
  assert.ok(Math.abs(lumpPV - est.lumpPV) < 0.01, 'est.lumpPV matches discounted lump-sum principal flows');
  const lumpRow = r.rows.find(row => row.name === 'Lump-sum principal, net');
  assert.ok(lumpRow && Math.abs(lumpRow.needed - (-est.lumpPV)) < 0.01, 'Lump-sum principal row matches -est.lumpPV');
})();

// 3. College fee table matches simulate() / horizonReport() / educationYear() (y0+1 .. y0+fy)
(function testCollegeFeeYearAlignment() {
  const y0 = new Date().getFullYear();
  const { FHE, v, howHTML } = makeEnv({
    children: '1', childAge1: '17', classToday1: '12', stage1: '0',
    feeYears1: '4', annualFee1: '500000', educationInflation1: '10', educationFund1: '1000000',
    weddingAge1: '27', weddingYears1: '10', weddingCost1: '1000000', weddingInflation1: '8', weddingFund1: '500000'
  });
  assert.strictEqual(FHE.validateAll(v).length, 0);
  const hz = FHE.horizonReport(v, { currentYear: y0 });
  const feeYearsInHz = hz.filter(r => r.fee[1] > 0).map(r => r.year);
  assert.strictEqual(feeYearsInHz.join(','), [y0 + 1, y0 + 2, y0 + 3, y0 + 4].join(','));
  assert.strictEqual(FHE.educationYear(v, 1, y0), y0 + 4);

  const html = howHTML(v);
  assert.ok(html.includes(`Year 1 \u00b7 ${y0 + 1}`), `Year 1 must show ${y0 + 1}`);
  assert.ok(html.includes(`Year 2 \u00b7 ${y0 + 2}`), `Year 2 must show ${y0 + 2}`);
  assert.ok(html.includes(`Year 3 \u00b7 ${y0 + 3}`), `Year 3 must show ${y0 + 3}`);
  assert.ok(html.includes(`Year 4 \u00b7 ${y0 + 4}`), `Year 4 must show ${y0 + 4}`);
  assert.ok(!html.includes(`Year 1 \u00b7 ${y0}<`), `Year 1 must NOT show ${y0}`);
})();

// 4. Child marked N/A shows no college fee rows even with stale fee values
(function testCollegeNAOmitsRows() {
  const stageNa = createHarness().ctx.FreedomHorizon.STAGE_NA;
  const { v, howHTML } = makeEnv({
    children: '1', childAge1: '24', stage1: stageNa,
    feeYears1: '4', annualFee1: '500000', educationInflation1: '10', educationFund1: '0',
    weddingAge1: '28', weddingYears1: '4', weddingCost1: '1000000', weddingInflation1: '8', weddingFund1: '500000'
  });
  const html = howHTML(v);
  assert.ok(html.includes('No college fees are left to pay'), 'N/A child shows no college fees');
  assert.ok(!html.includes('Fee that year'), 'N/A child omits fee table');
})();

console.log('  ok   howHTML household equation reconciles with lump-sum PV and college fee years match simulate()/horizonReport()');

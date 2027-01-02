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

const approx = (a, b, tol = 0.01, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)})`);
};

function makeEnv(overrides = {}) {
  const pre = createHarness();
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '48', children: '2', childAge1: '17', stage1: '0', classToday1: '12', weddingAge1: '25',
    childAge2: '14', stage2: '0', classToday2: '9', weddingAge2: '24',
    retire: '55', until: '74', corpus: '30000000', roi: '8.05',
    preOn: '1', preEarn: '2000000', preRoi: '5.00',
    houseFund: '14000000', buffer: '1500000', bufferRoi: '6',
    educationFund1: '2000000', weddingFund1: '2500000',
    educationFund2: '3000000', weddingFund2: '2500000',
    monthly: '112000', houseInflation: '4', reduceAge: '55', reducePercent: '40',
    educationInflation: '10', educationInflation1: '10', feeYears1: '4', annualFee1: '40000',
    educationInflation2: '10', feeYears2: '7', annualFee2: '400000',
    weddingInflation: '8', weddingInflation1: '8', weddingYears1: '8', weddingCost1: '2000000',
    weddingInflation2: '8', weddingYears2: '10', weddingCost2: '0',
    incomeOn: '0', incomeCount: '1', lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: { active: 'p1', profiles: { p1: { name: 'P1', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'p1', ids: [] } } } },
    assets: [],
    members: [{ id: 1, name: 'P1', role: 'Self', age: Number(v.age) }],
    policies: []
  });
  return { env, v, FHE: env.ctx.FreedomHorizon, NS: env.ctx.__RPUI_NS };
}

// H1-1: Default plan funded at its exact reported "needed" stays stable (no +₹60.17L jump)
(function testDefaultPlanBreakevenStability() {
  const { v: v3, FHE: FHE3 } = makeEnv({ corpus: '30000000' });
  const r3 = FHE3.calculate(v3);
  assert.strictEqual(r3.ok, true);
  const earn3 = r3.rows.find(x => x.earn);
  assert.ok(earn3 && earn3.credit === true, 'Well-funded default plan has an earning credit');

  // Re-run at exact breakeven corpus = r3.needed
  const { v: vMin, FHE: FHEMin, NS: NSMin } = makeEnv({
    corpus: String(r3.needed),
    houseFund: '0', buffer: '1500000',
    educationFund1: '0', weddingFund1: '0', educationFund2: '0', weddingFund2: '0'
  });
  const rMin = FHEMin.calculate(vMin);
  assert.strictEqual(rMin.ok, true);
  const earnMin = rMin.rows.find(x => x.earn);
  approx(earnMin.needed, earn3.needed, 0.01, 'Earning credit is invariant to corpus level');
  approx(rMin.needed, r3.needed, 0.01, 'Required today does not jump at exact breakeven');
  approx(rMin.surplus, 0, 0.01, 'Surplus is ₹0 when funded at exact required amount');
  approx(rMin.plan.endingSpendable, 0, 0.01, 'Ending spendable balance breaks even to ₹0');

  // Underfunded plan (₹50L) preserves the same earning credit & required amount
  const { v: vLow, FHE: FHELow } = makeEnv({
    corpus: '5000000', houseFund: '0', buffer: '1500000',
    educationFund1: '0', weddingFund1: '0', educationFund2: '0', weddingFund2: '0'
  });
  const rLow = FHELow.calculate(vLow);
  approx(rLow.needed, r3.needed, 0.01, 'Required today remains stable on underfunded plans');
  approx(rLow.rows.find(x => x.earn).needed, earn3.needed, 0.01, 'Earning credit remains stable on underfunded plans');

  // howHTML() Step 2 aligns with calculate().rows on breakeven/underfunded plans (no stale diff)
  const how = NSMin.howHTML(vMin);
  assert.ok(how.includes('Discounting each earning year'), 'howHTML explains direct cash-flow discounting when no-earn counterfactual runs out');
  assert.ok(!how.includes('Lowers what you need by \u2212'), 'howHTML never produces double-negative credit copy');
})();

// H1-2: corpus = 0 with earn > spend restores exact surplus === PV(endingSpendable)
(function testZeroCorpusEarnExceedsSpendPVParity() {
  const { v, FHE } = makeEnv({
    corpus: '0', houseFund: '0', buffer: '0', bufferRoi: '0',
    educationFund1: '0', weddingFund1: '0', educationFund2: '0', weddingFund2: '0',
    children: '0', monthly: '50000', houseInflation: '4', reduceAge: '55', reducePercent: '40',
    preOn: '1', preEarn: '2000000', preRoi: '5', roi: '8',
    age: '48', retire: '55', until: '65'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.plan.runout, null);
  approx(r.surplus, r.plan.endingSpendable / (1.08 ** 17), 0.01, 'surplus matches PV(endingSpendable) even from zero corpus');
})();

// H1-3: Well-funded plan preserves exact parity between earnPV and terminal difference
(function testWellFundedParityUnchanged() {
  const { v, FHE, NS } = makeEnv({
    corpus: '50000000', roi: '10', preRoi: '5',
    incomeOn: '1', incomeCount: '1', incName1: 'Rent', incAmt1: '600000', incGrowth1: '3', incFrom1: '2028', incTo1: '2045',
    lumpCount: '1', lumpLabel1: 'Bond', lumpAmount1: '2000000', lumpYear1: '2029', lumpRate1: '7', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  const without = FHE.plan(v, true);
  const termDiffPV = (r.plan.endingSpendable - without.endingSpendable) / (1.10 ** 26);
  approx(r.plan.earnPV, termDiffPV, 0.01, 'earnPV matches terminal difference when both pools stay positive');
  approx(r.surplus, r.plan.endingSpendable / (1.10 ** 26), 0.01, 'well-funded surplus PV identity preserved');

  const how = NS.howHTML(v);
  assert.ok(how.includes('Money left at age 74 <b>with</b> your earnings'), 'howHTML retains terminal-difference walkthrough when both pools stay positive');
})();

// H2: Earning-phase return drag (preRoi < roi with preEarn = 0) renders cleanly without double minus
(function testEarningDragNoDoubleMinus() {
  const { v, FHE, NS } = makeEnv({
    age: '50', children: '0', retire: '52', until: '54',
    corpus: '10000000', houseFund: '8000000', buffer: '2000000', bufferRoi: '10', roi: '8',
    monthly: '0', houseInflation: '0', reduceAge: '', reducePercent: '',
    preOn: '1', preEarn: '0', preRoi: '0',
    incomeOn: '1', incomeCount: '1', incName1: 'Rent', incAmt1: '1000000', incGrowth1: '0', incFrom1: '2028', incTo1: '2031',
    lumpCount: '0'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  const earnRow = r.rows.find(x => x.earn);
  assert.ok(earnRow, 'Earning row exists');
  assert.strictEqual(earnRow.credit, false, 'Return drag row is not flagged credit: true');
  assert.ok(earnRow.needed > 0, 'Return drag adds to money needed today');

  const bucketsHtml = NS.sxParts(v, r, false).buckets;
  assert.ok(!bucketsHtml.includes('\u2212\u2212\u20b9'), 'Summary never renders double minus (−−₹)');
  assert.ok(!bucketsHtml.includes('lower the money needed today by \u2212'), 'Summary never says lower by negative amount');
  assert.ok(bucketsHtml.includes('Lower return on pre-retirement cash inflows'), 'Summary explains return drag');
  assert.ok(bucketsHtml.includes('+₹82,305') || bucketsHtml.includes('+\u20b982.30 K') || bucketsHtml.includes('+₹0.82 L'), 'Summary formats positive drag with + sign');

  const how = NS.howHTML(v);
  assert.ok(!how.includes('\u2212\u2212\u20b9'), 'howHTML never renders double minus');
  assert.ok(!how.includes('Lowers what you need by \u2212'), 'howHTML never says Lowers by negative amount');
  assert.ok(how.includes('Adds <b>₹82,305</b> to what you need today') || how.includes('Adds <b>₹0.82 L</b> to what you need today'), 'howHTML accurately explains added need from drag');
})();

console.log('  ok   Earning-phase PV is stable across underfunded/breakeven plans and return drag renders cleanly without double-minus credits');

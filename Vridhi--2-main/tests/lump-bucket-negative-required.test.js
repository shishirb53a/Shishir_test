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

function makePlanEnv(overrides = {}) {
  const pre = createHarness();
  pre.ctx.FreedomHorizon.setClock(() => new Date('2026-01-15T00:00:00Z'));
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '50', retire: '50', until: '70', corpus: '15000000', roi: '8',
    monthly: '50000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    buffer: '0', bufferRoi: '0', children: '0',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: {
      active: 'p1',
      profiles: {
        p1: { name: 'P1', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'p1', ids: [] } }
      }
    },
    assets: [],
    members: [{ id: 1, name: 'P1', role: 'Self', age: 50 }],
    policies: []
  });
  env.ctx.FreedomHorizon.setClock(() => new Date('2026-01-15T00:00:00Z'));
  return { env, v, FHE: env.ctx.FreedomHorizon, NS: env.ctx.__RPUI_NS };
}

// 1. D6 repro: ₹3 Cr kept lump sum, ₹50k/mo spend -> Household stays positive, lump sum is its own row,
//    negative total needed renders as "Net surplus credit" across views, and bucketsAt matches schedule.
(function testD6KeptLumpBucketAndNegativeRequired() {
  const y0 = new Date().getFullYear();
  const { env, v, FHE, NS } = makePlanEnv({
    lumpCount: '1', lumpLabel1: 'Property Sale', lumpAmount1: '60000000',
    lumpYear1: String(y0 + 1), lumpRate1: '0', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(r.plan.housePV > 0, `Expected positive Household PV, got ${r.plan.housePV}`);
  assert.ok(r.plan.lumpPV > 0, `Expected positive lumpPV credit, got ${r.plan.lumpPV}`);
  assert.ok(r.needed < 0, `Expected negative net required, got ${r.needed}`);
  assert.ok(Math.abs(r.needed - (r.plan.housePV - r.plan.lumpPV + r.plan.reservePV)) < 0.01);

  const lumpRow = r.rows.find(x => x.name === 'Lump-sum principal, net');
  assert.ok(lumpRow, 'Lump-sum principal, net row exists');
  assert.strictEqual(lumpRow.lump, true);
  assert.strictEqual(lumpRow.credit, true);
  assert.ok(Math.abs(lumpRow.needed - (-r.plan.lumpPV)) < 0.01);
  assert.ok(!r.explanation.includes('requires -'), 'explanation does not say requires negative');
  assert.ok(r.explanation.includes('net surplus credit'), 'explanation rephrases negative total needed');

  // Verify Summary HTML
  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('<small>Net surplus credit</small><b>+'), 'Summary hero shows Net surplus credit');
  assert.ok(sxHtml.includes('Lump-sum principal, net'), 'Summary shows dedicated lump-sum row');
  assert.ok(sxHtml.includes('Lump-sum principal flows lower the money needed today by'), 'Summary explains lump-sum credit');
  assert.ok(sxHtml.includes('Total<small>Net surplus credit '), 'Summary total row uses Net surplus credit');
  assert.ok(!sxHtml.includes('Needs -\u20b9') && !sxHtml.includes('Needs \u2212\u20b9'), 'Summary never prints Needs negative');

  // Verify howHTML
  const how = NS.howHTML(v);
  assert.ok(how.includes('Lump-sum principal flows'), 'howHTML has dedicated lump-sum step');
  assert.ok(how.includes('<b>Net surplus credit today</b>'), 'howHTML totals negative needed as Net surplus credit today');
  assert.ok(!how.includes('Needs -\u20b9') && !how.includes('Needs \u2212\u20b9'), 'howHTML never prints Needs negative');

  // Verify bucketsAt reconciles with schedule at age 70 and keeps lump-sum principal in Growth engine
  const bk = FHE.bucketsAt(v, 70);
  const sch = FHE.schedule(v, 70).find(s => s.age === 70);
  const bkSum = bk.reduce((s, x) => s + x.value, 0);
  assert.ok(Math.abs(bkSum - (sch.bal + Number(v.buffer || 0))) < 1, 'bucketsAt total reconciles with schedule balance + reserve');
  const grow = bk.find(x => x.name === 'Growth engine');
  assert.ok(grow && grow.value > 60000000, `Growth engine should hold kept lump-sum principal at age 70, got ${grow && grow.value}`);

  // Verify ui-sim-alloc.js and ui-horizon.js wire up negative required phrasing
  const simAllocSrc = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'ui-sim-alloc.js'), 'utf8');
  assert.ok(simAllocSrc.includes('negReq ? "Net Surplus Credit" : "Money Needed Today"'));
  const horizonSrc = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'ui-horizon.js'), 'utf8');
  assert.ok(horizonSrc.includes('surplus credit'));
})();

// 1b. Kept lump sum with 6% ongoing income exceeding ₹50k/mo spend -> negative housePV is also phrased as Net surplus credit
(function testNegativeHouseholdPVWhenIncomeExceedsSpend() {
  const y0 = new Date().getFullYear();
  const { env, v, FHE, NS } = makePlanEnv({
    lumpCount: '1', lumpLabel1: 'Annuity Property', lumpAmount1: '30000000',
    lumpYear1: String(y0 + 1), lumpRate1: '6', lumpTreatment1: 'keep'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(r.plan.housePV < -0.5, `Expected negative housePV when income > spend, got ${r.plan.housePV}`);
  assert.ok(r.needed < -0.5, `Expected negative total needed, got ${r.needed}`);

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('Net surplus credit of '), 'Summary Household row uses Net surplus credit wording');
  assert.ok(!sxHtml.includes('Needs -\u20b9') && !sxHtml.includes('Needs \u2212\u20b9'), 'Summary never prints Needs negative');

  const how = NS.howHTML(v);
  assert.ok(how.includes('<b>Net surplus credit '), 'howHTML Step 1 uses Net surplus credit wording');
  assert.ok(!how.includes('Needs -\u20b9') && !how.includes('Needs \u2212\u20b9'), 'howHTML never prints Needs negative');
})();

// 2. D8 repro: age 45 -> 70, retire 60, earn ₹50L/yr -> negative total needed shown as Net surplus credit
(function testD8HighEarningsNegativeRequired() {
  const { env, v, FHE, NS } = makePlanEnv({
    age: '45', retire: '60', until: '70', corpus: '1000000', roi: '8',
    monthly: '50000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    preOn: '1', preEarn: '5000000', preInf: '0', preRoi: '5'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(r.needed < 0, `Expected negative needed for high earner, got ${r.needed}`);
  assert.ok(r.explanation.includes('net surplus credit'));

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('<small>Net surplus credit</small><b>+'));
  assert.ok(sxHtml.includes('Total<small>Net surplus credit '));
  assert.ok(!sxHtml.includes('<small>Required</small><b>-'));

  const how = NS.howHTML(v);
  assert.ok(how.includes('<b>Net surplus credit today</b>'));
  assert.ok(how.includes('plus a net surplus credit of'));
})();

// 3. Reserve credit case: bufferRoi > roi keeps Emergency reserve PV at 0 and separates Reserve excess yield credit
(function testReserveCreditPhrasing() {
  const { env, v, FHE, NS } = makePlanEnv({
    buffer: '2000000', bufferRoi: '12', roi: '8', monthly: '80000'
  });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.plan.reservePV, 0, `Expected floored reservePV === 0, got ${r.plan.reservePV}`);
  assert.ok(r.plan.reserveCreditPV > 0.5, `Expected positive reserveCreditPV, got ${r.plan.reserveCreditPV}`);
  const creditRow = r.rows.find(x => x.name === 'Reserve excess yield credit');
  assert.ok(creditRow && creditRow.credit && creditRow.reserveCredit, 'Separate Reserve excess yield credit row exists');
  assert.ok(Math.abs(creditRow.needed - (-r.plan.reserveCreditPV)) < 0.01);

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('Needs ₹0 today (principal locked)'), 'Summary Emergency reserve row shows ₹0 locked principal');
  assert.ok(sxHtml.includes('Reserve excess yield credit'), 'Summary shows separate Reserve excess yield credit row');
  assert.ok(sxHtml.includes('flat pre-tax rupees'), 'Summary discloses flat pre-tax reserve yield');

  const how = NS.howHTML(v);
  assert.ok(how.includes('Reserve excess yield credit'), 'howHTML Step 4 discloses separate excess yield credit');
  assert.ok(how.includes('<b>Needs ₹0 today</b> (plus separate excess yield credit'), 'howHTML keeps locked reserve cost at ₹0');
})();

// 4. Normal positive plan without lump sums: no extra row and standard Required wording preserved
(function testNormalPlanUnchanged() {
  const { env, v, FHE, NS } = makePlanEnv({ corpus: '20000000', monthly: '80000' });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(r.needed > 0);
  assert.strictEqual(r.rows.find(x => x.name === 'Lump-sum principal, net'), undefined);

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('<small>Required</small><b>'));
  assert.ok(!sxHtml.includes('Net surplus credit'));
  assert.ok(!sxHtml.includes('Lump-sum principal, net'));

  const how = NS.howHTML(v);
  assert.ok(how.includes('<b>Total needed today (Required)</b>'));
  assert.ok(!how.includes('Lump-sum principal flows'));
})();

console.log('  ok   Lump-sum principal stays separate from Household, matches Growth engine, and negative requirements render as Net surplus credit');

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
    age: '50', retire: '50', until: '70', corpus: '10000000', roi: '6',
    monthly: '50000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    buffer: '2000000', bufferRoi: '9', children: '0',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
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

// 1. Exact repro: corpus ₹1 Cr, roi 6%, buffer ₹20L, bufferRoi 9%, age 50 -> 70
(function testBufferRoiAbovePortfolioRoiRepro() {
  const { env, v, FHE, NS } = makeEnv();
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);

  const expectedExcess = 2000000 * (0.09 / 0.06 - 1) * (1 - 1.06 ** -20); // ~688,195.27
  assert.strictEqual(r.plan.reservePV, 0, 'Locked Emergency reserve PV must not turn negative');
  assert.ok(Math.abs(r.plan.reserveCreditPV - expectedExcess) < 0.05, `Expected reserveCreditPV ≈ ${expectedExcess}, got ${r.plan.reserveCreditPV}`);

  // Exact PV split invariant: needed === housePV + reservePV - reserveCreditPV (no phantom change to total Required)
  assert.ok(Math.abs(r.needed - (r.plan.housePV + r.plan.reservePV - r.plan.reserveCreditPV)) < 0.01, 'Split reservePV - reserveCreditPV matches raw total needed');

  // When funded (no runout, so no stopped debt interest), surplus === endingSpendable / (1 + roi)^20
  const funded = FHE.calculate(Object.assign({}, v, { corpus: '15000000', houseFund: '10000000' }));
  assert.strictEqual(funded.runout, null);
  assert.ok(Math.abs(funded.surplus - funded.plan.endingSpendable / (1.06 ** 20)) < 0.05, 'Surplus equals discounted ending spendable balance when funded');

  // Emergency reserve row is non-negative; excess yield appears in its own credit row
  const resRow = r.rows.find(x => x.name === 'Emergency reserve, net');
  assert.ok(resRow && resRow.needed === 0 && resRow.setAside === 2000000, 'Emergency reserve row has needed === 0');
  const credRow = r.rows.find(x => x.name === 'Reserve excess yield credit');
  assert.ok(credRow && credRow.credit && credRow.reserveCredit, 'Separate Reserve excess yield credit row exists');
  assert.ok(Math.abs(credRow.needed - (-expectedExcess)) < 0.05, 'Credit row equals -expectedExcess');

  // Summary buckets & Monthly Cashflow warning + flat pre-tax disclosure
  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('Needs ₹0 today (principal locked)'), 'Summary marks locked reserve as Needs ₹0 today');
  assert.ok(sxHtml.includes('Reserve excess yield credit'), 'Summary shows separate excess yield credit row');
  assert.ok(sxHtml.includes('9% vs 6%, flat pre-tax rupees'), 'Summary explains the spread and pre-tax flat assumption');

  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(cash.includes('Emergency fund return exceeds portfolio ROI:'), 'Cashflow tab displays amber warning banner');
  assert.ok(cash.includes('flat, pre-tax'), 'Cashflow tab labels reserve interest as flat, pre-tax');

  // Money Buckets live warning banner
  env.ctx.fhOpen('status');
  const warn = env.doc.getElementById('fh-buffer-warn');
  assert.ok(warn, '#fh-buffer-warn exists in Money Buckets');
  assert.strictEqual(warn.hidden, false, '#fh-buffer-warn is visible when bufferRoi > roi');
  assert.ok(warn.innerHTML.includes('Emergency fund return exceeds portfolio ROI:'));
  assert.ok(warn.innerHTML.includes('flat nominal pre-tax rupees'));

  // "How is this calculated?" modal disclosure
  const how = NS.howHTML(v);
  assert.ok(how.includes('Reserve excess yield credit'), 'howHTML discloses separate excess yield credit');
  assert.ok(how.includes('flat pre-tax nominal rupees'), 'howHTML notes flat pre-tax nominal assumption');
  assert.ok(how.includes('<b>Needs ₹0 today</b> (plus separate excess yield credit'));
})();

// 2. Boundary: bufferRoi === roi -> reservePV === 0, no credit row, no warning
(function testBufferRoiEqualToPortfolioRoi() {
  const { env, v, FHE, NS } = makeEnv({ bufferRoi: '6', roi: '6' });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(Math.abs(r.plan.reservePV) < 0.01);
  assert.ok(Math.abs(r.plan.reserveCreditPV) < 0.01);
  assert.strictEqual(r.rows.find(x => x.name === 'Reserve excess yield credit'), undefined);
  assert.ok(!NS.sxParts(v, r, false).cash.includes('Emergency fund return exceeds portfolio ROI:'));

  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-buffer-warn').hidden, true);
})();

// 3. Normal plan: bufferRoi < roi -> positive reservePV, no credit row, no warning
(function testBufferRoiBelowPortfolioRoi() {
  const { env, v, FHE, NS } = makeEnv({ bufferRoi: '4', roi: '8' });
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  const expectedCost = 2000000 * (1 - 0.04 / 0.08) * (1 - 1.08 ** -20);
  assert.ok(Math.abs(r.plan.reservePV - expectedCost) < 0.05);
  assert.strictEqual(r.plan.reserveCreditPV, 0);
  assert.strictEqual(r.rows.find(x => x.name === 'Reserve excess yield credit'), undefined);
  assert.ok(!NS.sxParts(v, r, false).cash.includes('Emergency fund return exceeds portfolio ROI:'));

  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-buffer-warn').hidden, true);
})();

// 4. Zero buffer with bufferRoi > roi -> no warning, no credit row
(function testZeroBufferNoWarning() {
  const { env, v, FHE, NS } = makeEnv({ buffer: '0', bufferRoi: '9', roi: '6' });
  const r = FHE.calculate(v);
  assert.strictEqual(r.plan.reservePV, 0);
  assert.strictEqual(r.plan.reserveCreditPV, 0);
  assert.strictEqual(r.rows.find(x => x.name === 'Reserve excess yield credit'), undefined);
  assert.ok(!NS.sxParts(v, r, false).cash.includes('Emergency fund return exceeds portfolio ROI:'));

  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-buffer-warn').hidden, true);
})();

console.log('  ok   Emergency reserve cost floors at ₹0 and separates excess yield credit with explicit warnings when bufferRoi > roi');

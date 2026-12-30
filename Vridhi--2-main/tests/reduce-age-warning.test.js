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
    age: '60', retire: '60', until: '70', corpus: '20000000', roi: '8',
    monthly: '100000', houseInflation: '0', reduceAge: '55', reducePercent: '40',
    buffer: '0', bufferRoi: '0', children: '0',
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

// 1. Exact repro: age 60, reduceAge 55, reducePercent 40 -> explicit warning + visible stage row
(function testActiveReductionWarningAndStageRow() {
  const { env, v, FHE, NS } = makeEnv();
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true, 'Existing saved plan still calculates without lockout');

  // Verify Summary Monthly Cashflow tab
  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(cash.includes('Spending reduction active from Year 1:'), 'Summary cashflow shows warning banner');
  assert.ok(cash.includes('After age 55 (Year 1)'), 'Summary cashflow displays After age 55 stage row');
  assert.ok(cash.includes('already active, \u221240%'), 'Stage row clarifies 40% reduction is already active');
  assert.ok(cash.includes('60,000') || cash.includes('60.00 K'), 'Shows reduced Year-1 monthly spend');

  // Verify Edit Inputs Household warning banner
  env.ctx.fhOpen('status');
  const warn = env.doc.getElementById('fh-reduce-warn');
  assert.ok(warn, 'Household warning element exists');
  assert.strictEqual(warn.hidden, false, 'Household warning is visible when reduceAge < age');
  assert.ok(warn.innerHTML.includes('Reduction active from Year 1:'), 'Household warning explains Year-1 cut');
  assert.ok(warn.innerHTML.includes('past "Reduce After Age" (55)'), 'Household warning names reduceAge');

  // Verify "How is this calculated?" modal copy
  const how = NS.howHTML(v);
  assert.ok(how.includes('Because age 60 is already past age 55, spending is already cut by 40% starting in Year 1.'), 'howHTML clarifies active Year-1 reduction');
})();

// 2. Boundary: reduceAge === age -> Year-1 stage row shows spending drop, no past-age warning
(function testReduceAtCurrentAge() {
  const { env, v, FHE, NS } = makeEnv({ reduceAge: '60', reducePercent: '40' });
  const r = FHE.calculate(v);
  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(!cash.includes('Spending reduction active from Year 1:'), 'No past-age warning when reduceAge === age');
  assert.ok(cash.includes('After age 60 (Year 1)'), 'Shows After age 60 (Year 1) stage row');
  assert.ok(cash.includes('spending drops 40%'), 'Stage row explains 40% drop');

  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-reduce-warn').hidden, true, 'Household warning hidden when reduceAge === age');
})();

// 3. Normal future reduction (reduceAge > age): unchanged behavior, no warning
(function testFutureReductionUnchanged() {
  const { env, v, FHE, NS } = makeEnv({ age: '50', retire: '50', reduceAge: '60', reducePercent: '40' });
  const r = FHE.calculate(v);
  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(!cash.includes('Spending reduction active from Year 1:'), 'No warning for future reduction');
  assert.ok(cash.includes('Year 1') && cash.includes('After age 60'), 'Both Year 1 and After age 60 stage rows appear');
  assert.ok(NS.howHTML(v).includes('After age 60, spending drops by 40%'), 'howHTML describes future reduction');

  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-reduce-warn').hidden, true, 'Household warning hidden for future reduction');
})();

// 4. reducePercent === 0: no warning even when reduceAge < age
(function testZeroPercentNoWarning() {
  const { env, v, FHE, NS } = makeEnv({ age: '60', reduceAge: '55', reducePercent: '0' });
  const r = FHE.calculate(v);
  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(!cash.includes('Spending reduction active from Year 1:'), 'No warning when cut is 0%');
  assert.ok(!cash.includes('After age 55'), 'No reduction stage row when cut is 0%');

  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-reduce-warn').hidden, true, 'Household warning hidden when cut is 0%');
})();

console.log('  ok   Active spending reduction (reduceAge < age) shows explicit warnings and Year-1 stage row across Household, Summary Cashflow, and How-it-is-calculated views');

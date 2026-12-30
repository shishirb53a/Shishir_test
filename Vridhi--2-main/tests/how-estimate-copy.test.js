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

(function testHowThisEstimateWorksMatchesEngine() {
  const pre = createHarness();
  const v = buildValidPlan(pre.ctx.FreedomHorizon, {
    age: '50', retire: '55', until: '70', corpus: '15000000', roi: '8',
    monthly: '50000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    buffer: '1000000', bufferRoi: '6', children: '0',
    preOn: '1', preEarn: '1200000', preInf: '0', preRoi: '5',
    incomeOn: '0', incomeCount: '0', lumpCount: '0'
  });
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: { active: 'p1', profiles: { p1: { name: 'P1', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'p1', ids: [] } } } },
    assets: [],
    members: [{ id: 1, name: 'P1', role: 'Self', age: 50 }],
    policies: []
  });

  env.ctx.fhOpen('summary');
  const html = env.dg.innerHTML;

  // Removed stale claims
  assert.ok(!html.includes('not yet part of the projection'), 'Must not claim pre-retirement earning phase is excluded');
  assert.ok(!html.includes('stays in the corpus'), 'Must not claim kept lump-sum principal stays in the corpus');

  // Accurate claims matching engine behavior
  assert.ok(html.includes('How this estimate works'), 'Disclosure heading is present');
  assert.ok(html.includes('When the pre-retirement earning phase is turned on, retirement age ends it'), 'Explains active earning phase and retirement age');
  assert.ok(html.includes('merges into the corpus at retirement'), 'Explains savings fund merge at retirement');
  assert.ok(html.includes('held outside the spendable corpus until the final plan year'), 'Explains kept lump-sum principal held outside corpus until final year');
  assert.ok(html.includes('negative balances do not compound return'), 'Explains negative balance interest rule');
  assert.ok(html.includes('flat pre-tax reserve interest'), 'Explains flat pre-tax reserve interest');
  assert.ok(html.includes('never tapped to prevent a shortfall'), 'Explains untappable emergency reserve');
  assert.ok(html.includes('flat nominal annual earnings (no salary growth or inflation modeled)'), 'Explains flat nominal preEarn');
  assert.ok(html.includes('simple flat, non-compounding nominal annual income (not inflated)'), 'Explains simple non-compounding lump-sum payout');

  const FHE = env.ctx.FreedomHorizon;
  assert.ok(FHE.BY_ID.preEarn.help.includes('no salary growth'), 'preEarn field help clarifies flat nominal assumption');
  assert.ok(FHE.BY_ID.buffer.help.includes('never tapped'), 'buffer field help clarifies locked untappable principal');
  assert.ok(FHE.BY_ID.lumpRate1.help.includes('does not compound or inflate'), 'lumpRate1 field help clarifies simple flat payout');

  const how = env.ctx.__RPUI_NS.howHTML(v);
  assert.ok(how.includes('no salary growth or inflation modeled'), 'howHTML clarifies flat preEarn');
  assert.ok(how.includes('never tapped to prevent a shortfall'), 'howHTML clarifies untappable emergency reserve');
})();

console.log('  ok   "How this estimate works" disclosure accurately reflects pre-retirement earning phase, reserve yield, negative balances, kept lump sums, and modeling scope');

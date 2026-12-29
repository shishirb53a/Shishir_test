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
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '48', retire: '58', until: '85', corpus: '30000000', monthly: '100000', children: '0',
    incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: {
      active: 'shishir',
      profiles: {
        shishir: { name: 'Shishir', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'shishir', ids: ['h1'] } }
      }
    },
    assets: [],
    members: [{ id: 1, name: 'Shishir', role: 'Self', age: 48 }],
    policies: []
  });
  return env;
}

// 1. No regular income and no lump sums: hide Other income and Lump sums sections across Summary views
(function testEmptyIncomeAndLumpSumsHiddenOnSummary() {
  const env = makePlanEnv();
  env.ctx.render();

  // Main Retirement Planner Summary page (#rptv)
  assert.ok(!env.mainEl.innerHTML.includes('aria-label="Other income"'), 'Main summary omits Other income card when empty');
  assert.ok(!env.mainEl.innerHTML.includes('None added'), 'Main summary omits "None added" fallback text');
  assert.ok(!env.mainEl.innerHTML.includes('aria-label="Lump sums"'), 'Main summary omits Lump sums card when empty');

  // Open wizard Summary view (#fh-sx + #fh-sm-detail)
  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(!sxHtml.includes('aria-label="Other income"'), 'Summary modal omits Other income card when empty');
  assert.ok(!sxHtml.includes('None added'), 'Summary modal omits "None added" fallback text');
  assert.ok(!sxHtml.includes('aria-label="Lump sums"'), 'Summary modal omits Lump sums card when empty');

  // Legacy/print Summary detail sections are hidden
  const incSec = env.doc.getElementById('fh-sm-income-none').closest('section');
  const lumpSec = env.doc.getElementById('fh-sm-lump-none').closest('section');
  assert.strictEqual(incSec.hidden, true, 'Detail Other regular income section is hidden when empty');
  assert.strictEqual(lumpSec.hidden, true, 'Detail Lump sums section is hidden when empty');

  // Standalone downloadable HTML report omits empty sections
  const docHtml = env.ctx.__RPUI_NS.reportDocument ? env.ctx.__RPUI_NS.reportDocument() : '';
  if (docHtml) {
    assert.ok(!docHtml.includes('aria-label="Other income"'), 'Downloaded report omits Other income card when empty');
    assert.ok(!docHtml.includes('aria-label="Lump sums"'), 'Downloaded report omits Lump sums card when empty');
  }

  // Monthly Cashflow tab and Planning Period Income / Lump Sum input tabs remain functional
  env.doc.getElementById('fh-sxt-cash').click();
  assert.ok(env.doc.getElementById('fh-sx').innerHTML.includes('Emergency-reserve interest'), 'Monthly Cashflow tab still renders');
  env.doc.getElementById('fh-t-planning').click();
  const incTab = env.doc.querySelector('[data-fh-plan="income"]');
  const lumpTab = env.doc.querySelector('[data-fh-plan="lump"]');
  assert.ok(incTab && !incTab.hidden, 'Planning Period Income tab remains visible');
  assert.ok(lumpTab && !lumpTab.hidden, 'Planning Period Lump Sum tab remains visible');
})();

// 2. Active other regular income only: Other income shows, Lump sums stays hidden
(function testIncomeOnlyShowsIncomeAndHidesLumpSums() {
  const cy = new Date().getFullYear();
  const env = makePlanEnv({
    incomeOn: '1', incomeCount: '1',
    incName1: 'Consulting', incAmt1: '300000', incGrowth1: '5',
    incFrom1: String(cy + 1), incTo1: String(cy + 10),
    lumpCount: '0'
  });
  env.ctx.render();

  assert.ok(env.mainEl.innerHTML.includes('aria-label="Other income"'), 'Main summary shows Other income when active');
  assert.ok(env.mainEl.innerHTML.includes('Consulting'), 'Main summary lists stream name');
  assert.ok(!env.mainEl.innerHTML.includes('aria-label="Lump sums"'), 'Main summary keeps Lump sums hidden');

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('aria-label="Other income"'), 'Summary modal shows Other income when active');
  assert.ok(!sxHtml.includes('aria-label="Lump sums"'), 'Summary modal keeps Lump sums hidden');
  assert.strictEqual(env.doc.getElementById('fh-sm-income-none').closest('section').hidden, false);
  assert.strictEqual(env.doc.getElementById('fh-sm-lump-none').closest('section').hidden, true);
})();

// 3. Lump sum only: Lump sums shows, Other income stays hidden
(function testLumpSumOnlyShowsLumpSumsAndHidesIncome() {
  const cy = new Date().getFullYear();
  const env = makePlanEnv({
    incomeOn: '0', incomeCount: '0',
    lumpCount: '1', lumpLabel1: 'Maturity', lumpAmount1: '1000000', lumpYear1: String(cy + 3), lumpRate1: '7', lumpTreatment1: 'keep'
  });
  env.ctx.render();

  assert.ok(!env.mainEl.innerHTML.includes('aria-label="Other income"'), 'Main summary keeps Other income hidden');
  assert.ok(env.mainEl.innerHTML.includes('aria-label="Lump sums"'), 'Main summary shows Lump sums when entered');
  assert.ok(env.mainEl.innerHTML.includes('Maturity'), 'Main summary lists lump sum label');

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(!sxHtml.includes('aria-label="Other income"'), 'Summary modal keeps Other income hidden');
  assert.ok(sxHtml.includes('aria-label="Lump sums"'), 'Summary modal shows Lump sums when entered');
  assert.strictEqual(env.doc.getElementById('fh-sm-income-none').closest('section').hidden, true);
  assert.strictEqual(env.doc.getElementById('fh-sm-lump-none').closest('section').hidden, false);
})();

// 4. Deleting lump sum and disabling income hides both sections cleanly on Summary without altering plan results
(function testRemovingBothHidesSectionsOnSummary() {
  const cy = new Date().getFullYear();
  const env = makePlanEnv({
    incomeOn: '1', incomeCount: '1',
    incName1: 'Rent', incAmt1: '240000', incGrowth1: '4',
    incFrom1: String(cy + 1), incTo1: String(cy + 10),
    lumpCount: '1', lumpLabel1: 'Bonus', lumpAmount1: '500000', lumpYear1: String(cy + 2), lumpRate1: '6', lumpTreatment1: 'keep'
  });
  env.ctx.fhOpen('summary');
  let sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('aria-label="Other income"') && sxHtml.includes('aria-label="Lump sums"'));

  // Switch to Edit Inputs, remove lump sum and switch off income via Planning Period tabs, then Finish
  env.doc.getElementById('fh-hedit').click();
  env.doc.getElementById('fh-t-planning').click();
  env.doc.querySelector('[data-fh-plan="lump"]').click();
  env.doc.querySelector('[data-fh-lump-delete="1"]').click();

  env.doc.querySelector('[data-fh-plan="income"]').click();
  const incOff = env.doc.getElementById('fh-incon');
  incOff.checked = false;
  incOff.dispatchEvent({ type: 'change', target: incOff });

  // Finish back to Summary
  env.doc.getElementById('fh-finish').click();
  sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  assert.ok(!sxHtml.includes('aria-label="Other income"'), 'Other income disappears after disabling income');
  assert.ok(!sxHtml.includes('aria-label="Lump sums"'), 'Lump sums disappears after deleting lump sum');
  assert.strictEqual(env.doc.getElementById('fh-sm-income-none').closest('section').hidden, true);
  assert.strictEqual(env.doc.getElementById('fh-sm-lump-none').closest('section').hidden, true);
})();

console.log('  ok   Summary omits Other income and Lump sums sections when empty without affecting tabs or cashflow');

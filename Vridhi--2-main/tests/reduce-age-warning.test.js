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

// 5. Both fields blank: optional in schema/UI, validates cleanly, zero reduction, no "age 0" copy
(function testBothBlankOptional() {
  const { env, v, FHE, NS } = makeEnv({ reduceAge: '', reducePercent: '' });
  const baseZero = makeEnv({ reduceAge: '60', reducePercent: '0' });
  assert.strictEqual(FHE.BY_ID.reduceAge.required, false, 'reduceAge schema marks field optional');
  assert.strictEqual(FHE.BY_ID.reducePercent.required, false, 'reducePercent schema marks field optional');
  assert.deepStrictEqual(Array.from(FHE.validateAll(v)), [], 'validateAll passes when both reduction fields are blank');

  const r = FHE.calculate(v);
  const rZero = baseZero.FHE.calculate(baseZero.v);
  assert.strictEqual(r.ok, true, 'Plan calculates cleanly with both reduction fields blank');

  const sched = FHE.schedule(v);
  const schedZero = baseZero.FHE.schedule(baseZero.v);
  assert.deepStrictEqual(
    JSON.stringify(sched.map(row => row.house)),
    JSON.stringify(schedZero.map(row => row.house)),
    'Blank reduction fields produce identical household spending schedule to 0% reduction'
  );

  const horizon = FHE.horizonReport(v);
  assert.ok(!JSON.stringify(horizon).includes('Household spending drops'), 'horizonReport omits spending drop event when blank');

  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(!cash.includes('Spending reduction active from Year 1:'), 'Summary cashflow shows no warning when blank');
  assert.ok(!/age 0\b/i.test(cash), 'Summary cashflow never mentions age 0');
  assert.ok(!cash.includes('spending drops'), 'Summary cashflow shows no spending drop stage row');

  const how = NS.howHTML(v);
  assert.ok(!/age 0\b/i.test(how), 'howHTML never mentions age 0 when blank');
  assert.ok(!/cut by/i.test(how) && !/spending drops/i.test(how), 'howHTML omits reduction description when blank');

  env.ctx.fhOpen('status');
  const redAgeEl = env.doc.getElementById('fh-reduceAge');
  const redPctEl = env.doc.getElementById('fh-reducePercent');
  assert.ok(redAgeEl && redPctEl, 'Both reduction inputs render in Edit Inputs');
  assert.ok(!redAgeEl.getAttribute('required') && !redAgeEl.required, 'reduceAge input is not required');
  assert.ok(!redPctEl.getAttribute('required') && !redPctEl.required, 'reducePercent input is not required');
  assert.strictEqual(redAgeEl.getAttribute('aria-required'), null, 'reduceAge omits aria-required');
  assert.strictEqual(redPctEl.getAttribute('aria-required'), null, 'reducePercent omits aria-required');
  assert.ok((redAgeEl.getAttribute('aria-label') || '').includes('(optional)'), 'reduceAge aria-label marks optional');
  assert.ok((redPctEl.getAttribute('aria-label') || '').includes('(optional)'), 'reducePercent aria-label marks optional');
  assert.strictEqual(env.doc.getElementById('fh-reduce-warn').hidden, true, 'Household warning hidden when both blank');

  const pHouse = env.doc.getElementById('fh-p-household');
  if (pHouse && pHouse.innerHTML) {
    assert.ok(!/Reduce After Age\s*<span[^>]*>\*/i.test(pHouse.innerHTML), 'Reduce After Age label has no asterisk');
    assert.ok(!/Reduce By \(%\)\s*<span[^>]*>\*/i.test(pHouse.innerHTML), 'Reduce By (%) label has no asterisk');
  }
})();

// 6. reduceAge set, reducePercent blank: valid, no reduction, no warning or stage row
(function testAgeOnlyBlankPercent() {
  const { env, v, FHE, NS } = makeEnv({ reduceAge: '60', reducePercent: '' });
  const baseZero = makeEnv({ reduceAge: '60', reducePercent: '0' });
  assert.deepStrictEqual(Array.from(FHE.validateAll(v)), [], 'validateAll passes with reduceAge set and reducePercent blank');
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(
    JSON.stringify(FHE.schedule(v).map(row => row.house)),
    JSON.stringify(baseZero.FHE.schedule(baseZero.v).map(row => row.house)),
    'Age set with blank percent matches 0% reduction'
  );
  assert.ok(!JSON.stringify(FHE.horizonReport(v)).includes('Household spending drops'), 'No spending drop event');
  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(!cash.includes('Spending reduction active from Year 1:') && !cash.includes('After age 60'), 'No reduction banner or stage row');
  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-reduce-warn').hidden, true, 'Household warning hidden');
})();

// 7. reduceAge blank, reducePercent = '0': valid, no reduction, no warning or stage row
(function testBlankAgeZeroPercent() {
  const { env, v, FHE, NS } = makeEnv({ reduceAge: '', reducePercent: '0' });
  const baseZero = makeEnv({ reduceAge: '60', reducePercent: '0' });
  assert.deepStrictEqual(Array.from(FHE.validateAll(v)), [], 'validateAll passes with blank reduceAge and 0%');
  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(
    JSON.stringify(FHE.schedule(v).map(row => row.house)),
    JSON.stringify(baseZero.FHE.schedule(baseZero.v).map(row => row.house)),
    'Blank age with 0% matches 0% reduction'
  );
  assert.ok(!JSON.stringify(FHE.horizonReport(v)).includes('Household spending drops'), 'No spending drop event');
  const cash = NS.sxParts(v, r, false).cash;
  assert.ok(!/age 0\b/i.test(cash) && !cash.includes('Spending reduction active from Year 1:'), 'No age-0 text or warning');
  assert.ok(!/age 0\b/i.test(NS.howHTML(v)), 'howHTML has no age-0 text');
  env.ctx.fhOpen('status');
  assert.strictEqual(env.doc.getElementById('fh-reduce-warn').hidden, true, 'Household warning hidden');
})();

// 8. reduceAge blank, reducePercent > 0: validation asks for age AND engine/UI never fire Year-1 age-0 cut
(function testBlankAgePositivePercent() {
  const { v, FHE, NS } = makeEnv({ reduceAge: '', reducePercent: '20' });
  const baseZero = makeEnv({ reduceAge: '60', reducePercent: '0' });
  const errs = Array.from(FHE.validateAll(v));
  const ageErr = errs.find(e => e.field === 'reduceAge');
  assert.ok(ageErr, 'validateAll flags missing reduceAge when reducePercent > 0');
  assert.strictEqual(ageErr.message, 'Enter the age when the spending reduction starts, or leave Reduce By (%) blank.');

  const r = FHE.calculate(v);
  assert.strictEqual(r.ok, false, 'calculate() rejects blank reduceAge when reducePercent > 0');
  const rZero = baseZero.FHE.calculate(baseZero.v);
  assert.strictEqual(
    JSON.stringify(FHE.schedule(v).map(row => row.house)),
    JSON.stringify(baseZero.FHE.schedule(baseZero.v).map(row => row.house)),
    'Direct schedule() call does not apply Year-1 cut when reduceAge is blank'
  );
  assert.ok(!JSON.stringify(FHE.horizonReport(v)).includes('Household spending drops'), 'Direct horizonReport() omits spending drop event');
  const cash = NS.sxParts(v, rZero, false).cash;
  assert.ok(!/age 0\b/i.test(cash) && !cash.includes('Spending reduction active from Year 1:'), 'Direct sxParts() avoids age-0 banner');
  const how = NS.howHTML(v);
  assert.ok(!/age 0\b/i.test(how) && !/cut by/i.test(how), 'Direct howHTML() avoids age-0 copy');
})();

// 9. Invalid non-blank values still trigger range / integer validation errors
(function testInvalidNonBlankStillRejected() {
  const eLowAge = makeEnv({ reduceAge: '10', reducePercent: '' });
  assert.ok(Array.from(eLowAge.FHE.validateAll(eLowAge.v)).some(e => e.field === 'reduceAge'), 'reduceAge 10 is still rejected');

  const eFracAge = makeEnv({ reduceAge: '55.5', reducePercent: '' });
  assert.ok(Array.from(eFracAge.FHE.validateAll(eFracAge.v)).some(e => e.field === 'reduceAge'), 'Non-integer reduceAge 55.5 is still rejected');

  const eHighPct = makeEnv({ reduceAge: '60', reducePercent: '150' });
  assert.ok(Array.from(eHighPct.FHE.validateAll(eHighPct.v)).some(e => e.field === 'reducePercent'), 'reducePercent 150 is still rejected');
})();

console.log('  ok   Spending reduction fields are optional, validate cross-field & range rules properly, and preserve warnings/stage rows for populated plans');

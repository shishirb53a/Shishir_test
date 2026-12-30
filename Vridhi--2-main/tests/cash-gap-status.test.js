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
    monthly: '100000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    buffer: '0', bufferRoi: '0', children: '0',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: {
      active: 'repro',
      profiles: {
        repro: { name: 'Repro', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'repro', ids: [] } }
      }
    },
    assets: [],
    members: [{ id: 1, name: 'Repro', role: 'Self', age: 50 }],
    policies: []
  });
  env.ctx.FreedomHorizon.setClock(() => new Date('2026-01-15T00:00:00Z'));
  return { env, v };
}

// 1. Repro: PV surplus positive (+₹97.82 L) with kept lump sum ₹6 Cr in 2027 at 0%, yet runout at age 66
(function testCashGapStatusRepro() {
  const cy = new Date().getFullYear();
  const { env, v } = makePlanEnv({
    lumpCount: '1', lumpLabel1: 'Property Sale', lumpAmount1: '60000000',
    lumpYear1: String(cy + 1), lumpRate1: '0', lumpTreatment1: 'keep'
  });

  const r = env.ctx.FreedomHorizon.calculate(v);
  assert.strictEqual(r.ok, true, 'Repro plan calculates cleanly');
  assert.ok(r.surplus > 0, `Expected positive ending PV surplus, got ${r.surplus}`);
  assert.strictEqual(r.plan.runout, 66, `Expected spendable runout at age 66, got ${r.plan.runout}`);
  assert.ok(r.available > r.needed, 'Available corpus exceeds PV needed');

  // Verify Summary popup + header pill
  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  const pill = env.doc.getElementById('fh-pill');

  assert.strictEqual(pill.className, 'fh-pill sx-mid', 'Header pill uses amber sx-mid class');
  assert.strictEqual(pill.textContent, 'Cash Gap', 'Header pill says Cash Gap instead of On Track');
  assert.ok(sxHtml.includes('sx-hero sx-mid'), 'Hero scorecard uses amber sx-mid class');
  assert.ok(sxHtml.includes('Ending PV surplus'), 'Hero labels surplus as Ending PV surplus');
  assert.ok(sxHtml.includes('mid-plan cash gap'), 'Lasts until pill clarifies mid-plan cash gap');
  assert.ok(!sxHtml.includes('then a shortfall'), 'Lasts until pill does not say then a shortfall');
  assert.ok(!sxHtml.includes('Fully funded'), 'Summary does not claim Fully funded');
  assert.ok(!sxHtml.includes('On Track'), 'Summary does not claim On Track');
  assert.ok(sxHtml.includes('kept lump-sum principal'), 'Summary explains kept lump-sum principal is held outside spendable pool');
  assert.ok(sxHtml.includes('age 66'), 'Summary names the exact runout age');

  // Verify updatePill(null) fallback agrees
  env.ctx.__RPUI_NS.updatePill(null);
  assert.strictEqual(pill.className, 'fh-pill sx-mid', 'updatePill(null) keeps amber sx-mid');
  assert.strictEqual(pill.textContent, 'Cash Gap', 'updatePill(null) keeps Cash Gap text');

  // Verify main Reports tab (#rptv)
  env.ctx.render();
  const rptHtml = env.mainEl.innerHTML;
  assert.ok(rptHtml.includes('sx-hero sx-mid'), 'Reports tab hero uses amber sx-mid');
  assert.ok(rptHtml.includes('Mid-plan cash gap:'), 'Reports tab displays cash gap note');
  assert.ok(!rptHtml.includes('Fully funded'), 'Reports tab does not claim Fully funded');
  assert.ok(!rptHtml.includes('On Track'), 'Reports tab does not claim On Track');

  // Verify standalone HTML report uses Cash gap badge
  const docHtml = env.ctx.__RPUI_NS.sxParts(v, r, true).hero;
  assert.ok(docHtml.includes('Cash gap'), 'Standalone report hero shows Cash gap badge');
  assert.ok(docHtml.includes('sx-mid'), 'Standalone report hero uses amber sx-mid');
  assert.ok(!docHtml.includes('Fully funded'), 'Standalone report does not claim Fully funded');

  // Verify Final Report (ui-sim-alloc.js) and rp2Body (ui-horizon.js) via direct NS/script evaluation
  const cashGapInfo = env.ctx.__RPUI_NS.cashGapInfo(v, r);
  assert.strictEqual(cashGapInfo.cashGap, true, 'cashGapInfo flags cashGap');
  assert.strictEqual(cashGapInfo.heldAmt, 60000000, 'cashGapInfo reports ₹6 Cr held lump sum');
  assert.ok(cashGapInfo.note.includes('kept lump-sum principal'), 'cashGapInfo note mentions kept lump-sum principal');

  // Check ui-sim-alloc.js & ui-horizon.js source wiring directly
  const simAllocSrc = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'ui-sim-alloc.js'), 'utf8');
  assert.ok(simAllocSrc.includes('["Cash Gap", "dz-m"]'), 'Final Report uses amber Cash Gap badge');
  assert.ok(simAllocSrc.includes('Ending PV Surplus'), 'Final Report clarifies Ending PV Surplus');
  assert.ok(simAllocSrc.includes('ok && !runs ? "dz-o" : ""'), 'Final Report progress bar does not turn green when runout exists');

  const horizonSrc = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'ui-horizon.js'), 'utf8');
  assert.ok(horizonSrc.includes('["Cash Gap", "mid"]'), 'Horizon planner uses amber Cash Gap status');
  assert.ok(horizonSrc.includes('Ending PV surplus'), 'Horizon planner clarifies Ending PV surplus tile');
})();

// 2. Normal fully funded plan with NO runout stays green "On Track" / "Fully funded"
(function testNormalFullyFundedUnchanged() {
  const { env, v } = makePlanEnv({ corpus: '30000000', monthly: '80000' });
  const r = env.ctx.FreedomHorizon.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(r.surplus > 0);
  assert.strictEqual(r.plan.runout, null);

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  const pill = env.doc.getElementById('fh-pill');

  assert.strictEqual(pill.className, 'fh-pill sx-ok', 'Healthy plan keeps green sx-ok pill');
  assert.strictEqual(pill.textContent, 'On Track', 'Healthy plan keeps On Track label');
  assert.ok(sxHtml.includes('sx-hero sx-ok'), 'Healthy plan hero stays sx-ok');
  assert.ok(sxHtml.includes('stays positive'), 'Healthy plan keeps stays positive');
  assert.ok(!sxHtml.includes('sx-gap'), 'Healthy plan omits cash gap warning');
  assert.ok(!sxHtml.includes('Ending PV surplus'), 'Healthy plan keeps standard Surplus label');
})();

// 3. Normal shortfall plan (cover < 100%, runout !== null) stays red "Off Track" / "Shortfall"
(function testNormalShortfallUnchanged() {
  const { env, v } = makePlanEnv({ corpus: '5000000', monthly: '100000' });
  const r = env.ctx.FreedomHorizon.calculate(v);
  assert.strictEqual(r.ok, true);
  assert.ok(r.surplus < 0);
  assert.notStrictEqual(r.plan.runout, null);

  env.ctx.fhOpen('summary');
  const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
  const pill = env.doc.getElementById('fh-pill');

  assert.strictEqual(pill.className, 'fh-pill sx-bad', 'Shortfall plan keeps red sx-bad pill');
  assert.strictEqual(pill.textContent, 'Off Track', 'Shortfall plan keeps Off Track label');
  assert.ok(sxHtml.includes('sx-hero sx-bad'), 'Shortfall plan hero stays sx-bad');
  assert.ok(sxHtml.includes('then a shortfall'), 'Shortfall plan keeps then a shortfall');
  assert.ok(!sxHtml.includes('Cash gap') && !sxHtml.includes('Cash Gap'), 'Shortfall plan does not show Cash Gap');
  assert.ok(!sxHtml.includes('sx-gap'), 'Shortfall plan omits cash gap warning');
})();

console.log('  ok   Cash gap status separates mid-plan runout from ending PV surplus across Summary, Pill, Reports, Final Report, and Horizon views');

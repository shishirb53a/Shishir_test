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
const harnessCode = harnessSrc.split('\n').slice(13, 453).join('\n').replace(
  "} else if (rem.startsWith(':disabled')) {",
  "} else if (rem.startsWith(':checked')) {\n      if (!el.checked) return false;\n      rem = rem.slice(':checked'.length);\n    } else if (rem.startsWith(':disabled')) {"
);
const { createHarness, buildValidPlan } = new Function(
  'engineSource', 'rpUiSource', 'landingSource', 'vm', 'console', 'Intl', 'Date', 'JSON',
  'Object', 'Array', 'String', 'Number', 'Math', 'Set', 'Map', 'RegExp', 'Error',
  'isFinite', 'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent',
  harnessCode + '\nreturn { createHarness, buildValidPlan };'
)(engineSource, rpUiSource, landingSource, vm, console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent);

function makeEnv(holdings, overrides = {}) {
  const pre = createHarness();
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '50', retire: '55', until: '75', corpus: '10000000', roi: '8',
    monthly: '60000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    buffer: '1000000', bufferRoi: '6', children: '0',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: { active: 'p1', profiles: { p1: { name: 'Shishir', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'shishir', ids: [] } } } },
    assets: [],
    members: [{ id: 1, name: 'Shishir', role: 'Self', age: 50 }],
    policies: []
  });
  env.ctx.gppHoldingList = () => [{ id: 'shishir', name: 'Shishir', items: holdings }];
  return { env, v, FHE: env.ctx.FreedomHorizon, NS: env.ctx.__RPUI_NS };
}

// 1. window.gppHoldingList() exposes read-only ret and cmp across active & non-active clients
(function testGppHoldingListExposesReadOnlyRoi() {
  const gppSrc = fs.readFileSync(path.join(rootDir, 'modules', 'goal-planner-clients', 'goal-planner-clients.js'), 'utf8');
  const activeAssets = [
    { id: 'a1', name: 'Equity MF', cat: 'Equity', value: 15000000, ret: 0.12, cmp: 'annual' },
    { id: 'a2', name: 'RD', cat: 'Debt', value: 5000000, ret: 0.065, cmp: 'monthly' },
    { id: 'a3', name: 'Cash', cat: 'Liquid', value: 1000000, ret: NaN }
  ];
  const otherAssets = [
    { id: 'b1', name: 'PPF', cat: 'Debt', value: 2000000, ret: 0.071 }
  ];
  const makeSnap = (members, assets, ret, goal) => ({
    members, start: 2026, end: 2045, ret, retP: ret, hor: 6, goal,
    link: false, grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, assets, policies: []
  });
  const c1Snap = makeSnap([{ id: 1, name: 'Shishir', role: 'Self', age: 50 }], activeAssets, 60, 50000000);
  const c2Snap = makeSnap([{ id: 2, name: 'Meera', role: 'Self', age: 45 }], otherAssets, 55, 40000000);
  const storage = {};
  const ctx = {
    console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat, encodeURIComponent,
    GPP_KEYS: ['members', 'start', 'end', 'ret', 'retP', 'hor', 'goal', 'link', 'grat', 'assets', 'policies'],
    UI: { tab: 'Dashboard', rv: null, q: '', cat: '', sel: null, rq: '', rsel: [], rcl: [] },
    ROLES: ['Self', 'Spouse', 'Child', 'Parent', 'Other'],
    DEF: () => makeSnap([{ id: 1, name: '', role: 'Self', age: 40 }], [], 58, 50000000),
    MB: (id, name, role, age) => ({ id, name, role, age }),
    ctx: () => ({ r0: { tot: 0 }, rr: { tot: 0, year: 2036 }, G: 50000000, yr: 10, tm: 120 }),
    cr: v => '₹ ' + v,
    dg: { innerHTML: '', className: '', open: false, addEventListener() {}, showModal() {}, close() {} },
    confirmBox() {},
    rvTog: () => '',
    scrollTo() {},
    matchMedia: () => ({ matches: false }),
    setTimeout: cb => { cb(); return 1; },
    clearTimeout() {},
    localStorage: { getItem: k => storage[k] || null, setItem: (k, v) => { storage[k] = v; }, removeItem: k => { delete storage[k]; } },
    document: {
      addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
      createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, innerHTML: '' }),
      head: { appendChild() {} }, body: { appendChild() {} }, activeElement: null
    },
    S: Object.assign({}, c1Snap, {
      gpp: {
        active: 'c1',
        profiles: {
          c1: { name: 'Shishir', d: JSON.parse(JSON.stringify(c1Snap)), created: 1 },
          c2: { name: 'Meera', d: JSON.parse(JSON.stringify(c2Snap)), created: 2 }
        }
      }
    }),
    calc: d => ({ rows: [{ v: (d.assets || []).map(x => x.value || 0) }] }),
    save() {}, render() {}, toast() {}, esc: s => String(s), tr: s => String(s), translate: s => String(s)
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(gppSrc, ctx);

  const list = ctx.gppHoldingList();
  assert.strictEqual(list.length, 2);
  const c1 = list.find(c => c.id === 'c1');
  assert.strictEqual(c1.items[0].ret, 0.12);
  assert.strictEqual(c1.items[0].cmp, 'annual');
  assert.strictEqual(c1.items[1].ret, 0.065);
  assert.strictEqual(c1.items[1].cmp, 'monthly');
  assert.strictEqual(c1.items[2].ret, null, 'Non-finite ret normalizes to null');
  const c2 = list.find(c => c.id === 'c2');
  assert.strictEqual(c2.items[0].ret, 0.071);
  // Goal Planner source untouched
  assert.strictEqual(activeAssets[0].ret, 0.12);
})();

// 2. Holdings table renders ROI (%) column, computes value-weighted blended ROI, and auto-fills Expected Return & Corpus
(function testBlendedRoiDisplayAndAutofill() {
  const { env, NS } = makeEnv([
    { id: 'h1', name: 'Equity MF', cat: 'Equity', val: 15000000, ret: 0.12 },
    { id: 'h2', name: 'PPF', cat: 'Debt', val: 5000000, ret: 0.06 },
    { id: 'h3', name: 'Legacy Gold', cat: 'Gold', val: 1000000 }
  ]);
  env.ctx.fhOpen('status');
  env.dg.querySelector('#fh-next').click();
  env.dg.querySelector('[data-fh-hold="toggle"]').click();

  const holdHtml = env.doc.getElementById('fh-hold').innerHTML;
  assert.ok(holdHtml.includes('ROI (%)'), 'Holdings table includes ROI (%) header');
  assert.ok(holdHtml.includes('12.00%'), 'Shows 12.00% for Equity MF');
  assert.ok(holdHtml.includes('6.00%'), 'Shows 6.00% for PPF');
  assert.ok(holdHtml.includes('\u2014'), 'Shows em dash when ROI is missing');

  // Select all: ₹1.50 Cr @ 12% + ₹50 L @ 6% = 10.50% (₹10 L Legacy Gold missing ret is excluded from ROI denominator)
  const allCb = env.dg.querySelector('#fh-hold-all');
  allCb.checked = true;
  allCb.dispatchEvent({ type: 'change', target: allCb });

  assert.strictEqual(NS.FH.v.corpus, '21000000', 'Corpus sums all selected holdings');
  assert.strictEqual(NS.FH.v.roi, '10.5', 'Expected Return auto-fills with value-weighted blended ROI 10.5');
  assert.strictEqual(env.dg.querySelector('#fh-roi').value, '10.5', '#fh-roi input reflects auto-filled blended ROI');
  const afterHtml = env.doc.getElementById('fh-hold').innerHTML;
  assert.ok(afterHtml.includes('Blended ROI: <b>10.50%</b>'), 'Footer displays blended ROI');
  assert.ok(afterHtml.includes('Corpus &amp; ROI match'), 'Footer confirms corpus and ROI match');

  // Uncheck Equity MF -> PPF @ 6% becomes the only holding with valid ROI
  const h1Cb = Array.from(env.doc.getElementById('fh-hold').querySelectorAll('.fh-hold-cb')).find(x => x.dataset.hid === 'h1');
  h1Cb.checked = false;
  h1Cb.dispatchEvent({ type: 'change', target: h1Cb });
  assert.strictEqual(NS.FH.v.corpus, '6000000');
  assert.strictEqual(NS.FH.v.roi, '6', 'Partial selection updates ROI to 6');

  // Manual override in #fh-roi refreshes match line to show apply button without overwriting manual value
  const roiEl = env.dg.querySelector('#fh-roi');
  roiEl.value = '8.25';
  roiEl.dispatchEvent({ type: 'input', target: roiEl });
  assert.strictEqual(NS.FH.v.roi, '8.25', 'Manual ROI edit wins');
  const overrideHtml = env.doc.getElementById('fh-hold').innerHTML;
  assert.ok(overrideHtml.includes('6.00% ROI'), 'Apply button offers to reapply blended ROI');

  // Click apply button -> reapplies both corpus and blended ROI
  env.dg.querySelector('[data-fh-hold="apply"]').click();
  assert.strictEqual(NS.FH.v.corpus, '6000000');
  assert.strictEqual(NS.FH.v.roi, '6');

  // Uncheck all -> corpus becomes 0, existing ROI is preserved (never NaN or Infinity)
  allCb.checked = false;
  allCb.dispatchEvent({ type: 'change', target: allCb });
  assert.strictEqual(NS.FH.v.corpus, '0');
  assert.strictEqual(NS.FH.v.roi, '6', 'Unchecking all holdings preserves existing valid ROI');
})();

// 3. Backward compatibility: holdings with no ret leave existing ROI untouched and show "Current Corpus matches"
(function testLegacyHoldingsWithoutRet() {
  const { env, NS } = makeEnv([
    { id: 'h1', name: 'Old MF', cat: 'Equity', val: 8000000 }
  ], { roi: '9.25' });
  env.ctx.fhOpen('status');
  env.dg.querySelector('#fh-next').click();
  env.dg.querySelector('[data-fh-hold="toggle"]').click();
  const allCb = env.dg.querySelector('#fh-hold-all');
  allCb.checked = true;
  allCb.dispatchEvent({ type: 'change', target: allCb });
  assert.strictEqual(NS.FH.v.corpus, '8000000');
  assert.strictEqual(NS.FH.v.roi, '9.25', 'Existing ROI untouched when holdings omit ret');
  assert.ok(env.doc.getElementById('fh-hold').innerHTML.includes('Current Corpus matches'));
  assert.ok(!env.doc.getElementById('fh-hold').innerHTML.includes('Blended ROI:'));
})();

// 4. Zero-value holdings do not produce NaN or divide-by-zero ROI
(function testZeroValueHoldingSafety() {
  const { env, NS } = makeEnv([
    { id: 'h1', name: 'Zero Fund', cat: 'Equity', val: 0, ret: 0.14 }
  ], { roi: '7.5' });
  env.ctx.fhOpen('status');
  env.dg.querySelector('#fh-next').click();
  env.dg.querySelector('[data-fh-hold="toggle"]').click();
  const allCb = env.dg.querySelector('#fh-hold-all');
  allCb.checked = true;
  allCb.dispatchEvent({ type: 'change', target: allCb });
  assert.strictEqual(NS.FH.v.corpus, '0');
  assert.strictEqual(NS.FH.v.roi, '7.5', 'Zero-value holding must not overwrite ROI with NaN/Infinity');
})();

console.log('  ok   View holdings displays Goal Planner ROI (%) and auto-fills value-weighted Blended ROI safely without altering calculations');

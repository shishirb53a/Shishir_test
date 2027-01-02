#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
const gpEngineSrc = fs.readFileSync(path.join(rootDir, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const policySrc = fs.readFileSync(path.join(rootDir, 'modules', 'policy', 'policy-core.js'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(rootDir, 'modules', 'i18n', 'i18n.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(rootDir, 'modules', 'app-core', 'app.js'), 'utf8');
const roiSummarySrc = fs.readFileSync(path.join(rootDir, 'modules', 'reports', 'roi-summary.js'), 'utf8');
const gppSrc = fs.readFileSync(path.join(rootDir, 'modules', 'goal-planner-clients', 'goal-planner-clients.js'), 'utf8');

const rpEngineSrc = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'engine.js'), 'utf8');
const rpUiSrc = [
  'ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js',
  'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'
].map(f => fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', f), 'utf8')).join('\n');
const landingSrc = fs.readFileSync(path.join(rootDir, 'modules', 'landing', 'landing.js'), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker);
  const j = src.indexOf(endMarker, i);
  assert.ok(i >= 0 && j > i, `Expected markers ${startMarker} .. ${endMarker}`);
  return src.slice(i, j);
}

// Reuse DOM harness from retirement-add-person-flow.test.js with :checked + <dialog> showModal/close support
const flowTestSrc = fs.readFileSync(path.join(__dirname, 'retirement-add-person-flow.test.js'), 'utf8');
let harnessCode = flowTestSrc.split('\n').slice(13, 453).join('\n');
harnessCode = harnessCode
  .replace(
    "} else if (rem.startsWith(':disabled')) {",
    "} else if (rem.startsWith(':checked')) {\n      if (!el.checked) return false;\n      rem = rem.slice(':checked'.length);\n    } else if (rem.startsWith(':disabled')) {"
  )
  .replace(
    "  el.classList = makeClassList(el);\n  return el;",
    "  el.classList = makeClassList(el);\n  if (el.tagName === 'DIALOG') {\n    el.showModal = function () { this.open = true; this.attrs.open = ''; };\n    el.close = function () { if (!this.open) return; this.open = false; delete this.attrs.open; const cbs = (this._listeners.close || []).slice(); for (const cb of cbs) cb({ type: 'close', target: this }); };\n  }\n  return el;"
  );

const { createHarness, buildValidPlan } = new Function(
  'engineSource', 'rpUiSource', 'landingSource', 'vm', 'console', 'Intl', 'Date', 'JSON',
  'Object', 'Array', 'String', 'Number', 'Math', 'Set', 'Map', 'RegExp', 'Error',
  'isFinite', 'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent',
  harnessCode + '\nreturn { createHarness, buildValidPlan };'
)(rpEngineSrc, rpUiSrc, landingSrc, vm, console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent);

function buildGoalPlannerCtx() {
  const noop = () => {};
  const storageMap = new Map();
  const fakeEl = () => ({
    open: false,
    innerHTML: '',
    textContent: '',
    style: {},
    dataset: {},
    classList: { toggle: noop, add: noop, remove: noop, contains: () => false },
    setAttribute: noop,
    removeAttribute: noop,
    focus: noop,
    addEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    append: noop,
    appendChild: noop,
    remove: noop,
    closest: () => null
  });
  const sandbox = {
    Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Error,
    Intl, Float64Array, Int32Array, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: noop,
    console,
    Element: function () {},
    confirmBox: noop,
    rvTog: () => '',
    scrollTo: noop,
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: k => storageMap.delete(k)
    },
    sessionStorage: {
      getItem: () => null,
      setItem: noop,
      removeItem: noop
    },
    _docListeners: {},
    document: {
      documentElement: { lang: 'en', dataset: {}, style: { setProperty: noop, removeProperty: noop } },
      head: { appendChild: noop },
      body: { dataset: {}, appendChild: noop },
      activeElement: null,
      getElementById: id => (id === 'gpp-drawer-portal' ? sandbox._portal : null),
      querySelector: () => fakeEl(),
      querySelectorAll: () => [],
      createElement: () => fakeEl(),
      createTreeWalker: () => ({ nextNode: () => null }),
      addEventListener(type, cb) { (sandbox._docListeners[type] = sandbox._docListeners[type] || []).push(cb); }
    },
    window: {}
  };
  sandbox._portal = fakeEl();
  sandbox.window = sandbox;
  sandbox.Element.prototype.insertAdjacentHTML = function (p, v) { return v; };
  Object.defineProperty(sandbox.Element.prototype, 'innerHTML', {
    configurable: true,
    get() { return this._html || ''; },
    set(v) { this._html = v; }
  });

  vm.createContext(sandbox);
  vm.runInContext(gpEngineSrc, sandbox);
  vm.runInContext(policySrc, sandbox);
  vm.runInContext(i18nSrc, sandbox);
  vm.runInContext(extractSlice(appSrc, '//CALC-START', '/* ===== Holdings: Export CSV'), sandbox);
  vm.runInContext(roiSummarySrc, sandbox);
  vm.runInContext('window.__GP = { get S() { return S; }, set S(v) { S = v; }, get UI() { return UI; } };', sandbox);
  sandbox.save = () => storageMap.set('fwt2', JSON.stringify(sandbox.window.__GP.S));
  sandbox.render = noop;
  sandbox.toast = noop;
  sandbox.window.vrReportCalc = () => sandbox.calc(sandbox.window.__GP.S);
  vm.runInContext(gppSrc, sandbox);
  return sandbox;
}

// ============================================================================
// PART A: Cross-module Weighted Return Mathematical Parity
// ============================================================================
(function testPartA_CrossModuleWeightedReturnParity() {
  const gp = buildGoalPlannerCtx();

  // Diverse multi-asset portfolio:
  // - Equity MF: ₹90,00,000 @ 12% (annual)
  // - PPF:       ₹50,00,000 @ 7.1% (ppf)
  // - RD:        ₹20,00,000 @ 6.5% (monthly)
  // - Cash:      ₹40,00,000 @ 0%   (annual)
  // - Gold:      ₹10,00,000 @ NaN  (legacy missing ROI -> in corpus total, excluded from ROI)
  // - Future SIP:₹0        @ 14%   (monthly, zero today weight)
  // - Gratuity:  ₹10,00,000 @ 6%   (excluded from Goal Planner asset ROI & expectedPlanRoi)
  // Note: calc() row 0 sums only A1..A4 (2 Cr weighted) + A5 (10L missing ROI) + Gratuity (not included in VRCalcCore.expectedPlanRoi).
  // Exact weighted ROI on valid non-zero assets (Equity, PPF, RD, Cash):
  // (90L*0.12 + 50L*0.071 + 20L*0.065 + 40L*0) / (90L + 50L + 20L + 40L)
  // = (1080000 + 355000 + 130000 + 0) / 20000000 = 1565000 / 20000000 = 0.07825 (7.825%)
  // Contrasted against wrong unweighted arithmetic mean of valid ROIs: (12 + 7.1 + 6.5 + 0 + 14) / 5 = 7.92% (or incl 0 = 7.92%)
  const c1Assets = vm.runInContext(`
    [
      A(1, 'Equity MF', 'Equity', 9000000, 0, 0.12, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual'),
      A(2, 'PPF Account', 'Debt', 5000000, 0, 0.071, 10, undefined, 0, 4, '2026-04-01', true, '', '', 'ppf'),
      A(3, 'Monthly RD', 'Debt', 2000000, 0, 0.065, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'monthly'),
      A(4, 'Bank Cash', 'Liquid', 4000000, 0, 0, 0, undefined, 0, 4, '2026-04-01', false, '', '', 'annual'),
      A(5, 'Future SIP', 'Equity', 0, 0, 0.14, 10, undefined, 20000, 4, '2026-04-01', false, '2026-04', '2036-03', 'monthly')
    ]
  `, gp);

  const client2Assets = vm.runInContext(`
    [
      A(101, 'Large Cap', 'Equity', 1000000, 0, 0.12, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual'),
      A(102, 'Debt Bond', 'Debt', 500000, 0, 0.08, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual')
    ]
  `, gp);

  vm.runInContext(`
    const c1Snap = {
      v: 2, cats: [], lang: 'en', theme: 'light', palette: 'yellow',
      members: [MB(1, 'Shishir', 'Self', 48)],
      start: 2026, end: 2049, ret: 58, retP: 58, hor: 10, goal: 50000000, link: false,
      grat: { basic: 100000, svc: 10, rem: 10, cap: 2000000 },
      policies: [],
      assets: ${JSON.stringify(c1Assets)}
    };
    const c2Snap = {
      v: 2, cats: [], lang: 'en', theme: 'light', palette: 'yellow',
      members: [MB(2, 'Meera', 'Self', 45)],
      start: 2026, end: 2049, ret: 58, retP: 58, hor: 10, goal: 30000000, link: false,
      grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
      policies: [],
      assets: ${JSON.stringify(client2Assets)}
    };
    S = Object.assign({}, c1Snap, {
      gpp: {
        active: 'shishir',
        profiles: {
          shishir: { name: 'Shishir', d: JSON.parse(JSON.stringify(c1Snap)), created: 1 },
          meera: { name: 'Meera', d: JSON.parse(JSON.stringify(c2Snap)), created: 2 }
        }
      }
    });
  `, gp);

  const D = gp.calc(gp.__GP.S);
  const exactDecimal = 1565000 / 20000000; // 0.07825 -> 7.825%
  const gpExpectedRoi = gp.VRCalcCore.expectedPlanRoi(gp.__GP.S, D);
  assert.ok(Math.abs(gpExpectedRoi - exactDecimal) < 1e-9,
    `VRCalcCore.expectedPlanRoi (${gpExpectedRoi}) matches exact value-weighted ROI (${exactDecimal})`);

  // rowRoi(D.rows[0]) includes all S.assets on row 0 (Future SIP is ₹0, so matches exactDecimal)
  const r0Roi = gp.rowRoi(D.rows[0]);
  assert.ok(Math.abs(r0Roi - exactDecimal) < 1e-9, `rowRoi(D.rows[0]) matches ${exactDecimal}, got ${r0Roi}`);
  assert.strictEqual(gp.rowRoiPct(D.rows[0]), '7.83', 'rowRoiPct rounds 7.825% to 7.83');

  // Legacy Gold holding with missing ROI (ret: NaN): compare expectedPlanRoi vs hpBlendedRoi
  gp.__GP.S.assets.push(vm.runInContext(`A(6, 'Legacy Gold', 'Gold', 1000000, 0, NaN, 0, undefined, 0, 4, '2026-04-01', false, '', '', 'annual')`, gp));
  gp.gppSync();
  const DWithNaN = gp.calc(gp.__GP.S);
  const roiWithNaN = gp.VRCalcCore.expectedPlanRoi(gp.__GP.S, DWithNaN);
  assert.ok(Math.abs(roiWithNaN - exactDecimal) < 1e-9,
    'expectedPlanRoi skips NaN ROI holding without diluting valid denominator');

  // Contrast against naive arithmetic mean of rates [12, 7.1, 6.5, 0, 14] = 7.92%
  const naiveMean = (0.12 + 0.071 + 0.065 + 0 + 0.14) / 5;
  assert.ok(Math.abs(roiWithNaN - naiveMean) > 0.0005, 'Weighted return differs from naive unweighted mean');

  // Verify Goal Planner Client Comparison table renders exact weighted Expected Returns (`7.8% p.a.` & `10.7% p.a.`)
  const fireDoc = (type, evt) => (gp._docListeners[type] || []).forEach(fn => fn(evt));
  fireDoc('change', { target: { matches: s => s === '[data-gpp-sel]', dataset: { gppSel: 'shishir' }, checked: true, focus() {} } });
  fireDoc('change', { target: { matches: s => s === '[data-gpp-sel]', dataset: { gppSel: 'meera' }, checked: true, focus() {} } });
  fireDoc('click', { target: { closest: s => (s === '[data-gpp]' ? { dataset: { gpp: 'compare' }, matches: () => false } : null) } });
  const cmpHtml = gp._portal.innerHTML;
  assert.ok(cmpHtml.includes('Expected Returns') && cmpHtml.includes('7.8% p.a.') && cmpHtml.includes('10.7% p.a.'),
    'Client comparison table displays weighted Expected Returns 7.8% p.a. (Shishir) and 10.7% p.a. (Meera)');

  // Verify gppHoldingList() feeds clean read-only items with exact starting values & ROIs
  const holdingClients = gp.gppHoldingList();
  assert.strictEqual(holdingClients.length, 2);
  const shishirHoldings = holdingClients.find(c => c.id === 'shishir').items;
  assert.strictEqual(shishirHoldings.length, 6);
  assert.strictEqual(shishirHoldings[0].val, 9000000);
  assert.strictEqual(shishirHoldings[0].ret, 0.12);
  assert.strictEqual(shishirHoldings[2].cmp, 'monthly');
  assert.strictEqual(shishirHoldings[3].ret, 0, '0% cash holding keeps numeric 0');
  assert.strictEqual(shishirHoldings[4].val, 0);
  assert.strictEqual(shishirHoldings[5].ret, null, 'Missing/NaN ROI exposes null cleanly');

  // Cross-check hpBlendedRoi equivalence with Goal Planner expectedPlanRoi when all Shishir holdings selected:
  // 0.07825 * 100 = 7.825 -> Math.round(0.07825 * 10000) / 100 = 7.83
  const meeraHoldings = holdingClients.find(c => c.id === 'meera').items;
  const meeraExpected = Math.round(((1000000 * 0.12 + 500000 * 0.08) / 1500000) * 10000) / 100;
  assert.strictEqual(meeraExpected, 10.67, 'Fractional blended ROI rounds cleanly to 2 decimals (10.67%)');
  assert.strictEqual(Math.round(gpExpectedRoi * 10000) / 100, 7.83);
  assert.strictEqual(meeraHoldings.reduce((t, i) => t + i.val, 0), 1500000);

  console.log('  ok   Part A: VRCalcCore, rowRoi, Client Comparison, and gppHoldingList weighted ROI parity verified');

  // ============================================================================
  // PART B: Retirement Planner -> Retirement Readiness E2E Workflow
  // ============================================================================
  const pre = createHarness();
  const initialPlan = buildValidPlan(pre.ctx.FreedomHorizon, {
    age: '50', retire: '55', until: '75', corpus: '10000000', roi: '8',
    monthly: '60000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
    buffer: '1500000', bufferRoi: '9', children: '0',
    preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
  });

  // Snapshot Goal Planner assets before Retirement Planner workflow so we can assert zero mutation at the end
  const assetsBeforeJson = JSON.stringify(gp.__GP.S.assets);

  const rp = createHarness({
    fh: { v: Object.assign({}, initialPlan), t: 1700000000000, rep: 1 },
    fhp: {
      active: 'shishir',
      profiles: {
        shishir: {
          name: 'Shishir',
          v: Object.assign({}, initialPlan),
          t: 1700000000000,
          rep: 1,
          created: 1,
          hold: { gp: 'shishir', ids: [] }
        },
        other: {
          name: 'Meera',
          v: Object.assign({}, initialPlan, { age: '45', corpus: '1500000', roi: '10.67' }),
          t: 1700000000000,
          rep: 1,
          created: 2,
          hold: { gp: 'meera', ids: ['101', '102'] }
        }
      }
    },
    assets: [],
    members: [{ id: 1, name: 'Shishir', role: 'Self', age: 50 }],
    policies: []
  });

  // Wire live Goal Planner gppHoldingList() directly into Retirement Planner VM context
  let dynamicHoldings = () => gp.gppHoldingList();
  rp.ctx.gppHoldingList = () => JSON.parse(JSON.stringify(dynamicHoldings()));
  const NS = rp.ctx.__RPUI_NS;
  const FHE = rp.ctx.FreedomHorizon;

  // Step 1: Open Edit Plan wizard -> navigate to Planning Period (#fh-next) -> open View holdings
  rp.ctx.fhOpen('status');
  rp.dg.querySelector('#fh-next').click();
  assert.strictEqual(NS.FH.step, 'planning', 'Navigates from Family to Planning Period step');
  rp.dg.querySelector('[data-fh-hold="toggle"]').click();

  const holdBox = rp.doc.getElementById('fh-hold');
  const holdHtml1 = holdBox.innerHTML;
  assert.ok(holdHtml1.includes('12.00%') && holdHtml1.includes('7.10%') && holdHtml1.includes('6.50%') && holdHtml1.includes('0.00%') && holdHtml1.includes('\u2014'),
    'View holdings renders exact ROI (%) column values including 0.00% and em dash for missing ROI');

  // Step 2: Select ONLY 0% Cash holding (₹40L @ 0%) -> blended ROI = 0, buffer warn ON (0% < bufferRoi 9%)
  const getCb = hid => Array.from(holdBox.querySelectorAll('.fh-hold-cb')).find(cb => cb.dataset.hid === hid);
  const cashCb = getCb('4');
  cashCb.checked = true;
  cashCb.dispatchEvent({ type: 'change', target: cashCb });

  assert.strictEqual(NS.FH.v.corpus, '4000000', 'Cash holding sets corpus to ₹40L');
  assert.strictEqual(NS.FH.v.roi, '0', '0% ROI cash holding sets blended ROI to 0 (not skipped as falsy)');
  assert.strictEqual(rp.dg.querySelector('#fh-roi').value, '0');
  assert.ok(rp.doc.getElementById('fh-pt').innerHTML.includes('0%'), 'Planning period strip shows Portfolio return 0%');
  const bufWarn = rp.doc.getElementById('fh-buffer-warn');
  assert.strictEqual(bufWarn.hidden, false, 'Reserve ROI excess warning visible when blended ROI 0% < bufferRoi 9%');

  // Step 3: Add Equity MF (₹90L @ 12%) -> blended = (90*12 + 40*0)/130 = 8.31%, buffer warn still ON (8.31% < 9%)
  const eqCb = getCb('1');
  eqCb.checked = true;
  eqCb.dispatchEvent({ type: 'change', target: eqCb });

  assert.strictEqual(NS.FH.v.corpus, '13000000');
  assert.strictEqual(NS.FH.v.roi, '8.31', 'Unequal weight Equity (₹90L@12%) + Cash (₹40L@0%) -> exact 8.31% (not 6%)');
  assert.strictEqual(bufWarn.hidden, false, 'Reserve ROI excess warning remains visible when 8.31% < 9%');

  // Step 4: Switch Goal Planner pick to Meera (₹10L@12% + ₹5L@8%) -> verify holdDraft resets, then select all -> 10.67% > 9% flips buffer warn OFF!
  const pickEl = rp.doc.getElementById('fh-hold-pick');
  pickEl.value = 'meera';
  pickEl.dispatchEvent({ type: 'change', target: pickEl });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(NS.FH.holdDraft)), { gp: 'meera', ids: [] }, 'Switching Goal Planner client resets holdDraft');

  const allMeeraCb = rp.dg.querySelector('#fh-hold-all');
  allMeeraCb.checked = true;
  allMeeraCb.dispatchEvent({ type: 'change', target: allMeeraCb });
  assert.strictEqual(NS.FH.v.corpus, '1500000');
  assert.strictEqual(NS.FH.v.roi, '10.67', 'Meera holdings blend to exact 10.67%');
  assert.strictEqual(bufWarn.hidden, true, 'Reserve ROI excess warning hides dynamically when blended ROI 10.67% > bufferRoi 9%');

  // Switch back to Shishir and select ALL holdings (₹2.10 Cr total, blended ROI 7.83% on ₹2.00 Cr with valid ROI)
  const pickEl2 = rp.doc.getElementById('fh-hold-pick');
  pickEl2.value = 'shishir';
  pickEl2.dispatchEvent({ type: 'change', target: pickEl2 });
  const allShishirCb = rp.dg.querySelector('#fh-hold-all');
  allShishirCb.checked = true;
  allShishirCb.dispatchEvent({ type: 'change', target: allShishirCb });

  assert.strictEqual(NS.FH.v.corpus, '21000000', 'Total Corpus sums all selected holdings including Legacy Gold');
  assert.strictEqual(NS.FH.v.roi, '7.83', 'All Shishir holdings match Goal Planner expectedPlanRoi 7.83%');
  assert.strictEqual(rp.doc.getElementById('fh-buffer-warn').hidden, false, 'Reserve warning reappears since 7.83% < 9%');
  assert.ok(rp.doc.getElementById('fh-pt').innerHTML.includes('7.83%'), 'Planning period strip updates to 7.83%');

  // Step 5: Enable Auto-allocate Corpus (#fh-defalloc) and toggle a holding -> verify Money Buckets update dynamically
  const defCb = rp.dg.querySelector('#fh-defalloc');
  defCb.checked = true;
  defCb.dispatchEvent({ type: 'change', target: defCb });
  const allocAt783 = { houseFund: NS.FH.v.houseFund, growth: FHE.growthEngine(NS.FH.v) };

  // Uncheck Cash (₹40L@0%) -> corpus drops to ₹1.70 Cr and blended ROI jumps to (1080000+355000+130000)/16000000 = 9.78%
  getCb('4').checked = false;
  getCb('4').dispatchEvent({ type: 'change', target: getCb('4') });
  assert.strictEqual(NS.FH.v.corpus, '17000000');
  assert.strictEqual(NS.FH.v.roi, '9.78', 'Excluding Cash updates blended ROI to 9.78%');
  const allocAt978 = { houseFund: NS.FH.v.houseFund, growth: FHE.growthEngine(NS.FH.v) };
  assert.notStrictEqual(allocAt978.houseFund, allocAt783.houseFund, 'Auto-allocate dynamically recalculates Money Buckets when blended ROI & corpus change');

  // Step 6: Preview Summary BEFORE Finish & click "How is this calculated?" -> verifies openHow() uses draft 9.78%, NOT stale saved 8%
  rp.dg.querySelector('#fh-hedit').click();
  assert.strictEqual(NS.FH.sec, 'summary');
  const sxHtml = rp.doc.getElementById('fh-sx').innerHTML;
  assert.ok(sxHtml.includes('Return <b>9.78%</b>'), 'Draft Summary renders blended ROI 9.78%');
  const calcDraft = FHE.calculate(NS.FH.v);
  assert.ok(sxHtml.includes(FHE.currency(calcDraft.needed).replace('\u20b9 ', '\u20b9')), 'Draft Summary Required matches engine calculate() @ 9.78%');

  const howLink = rp.doc.getElementById('fh-sx').querySelector('[data-fh-how]');
  assert.ok(howLink, 'Summary includes How is this calculated button');
  howLink.click();
  const howDg = rp.doc.getElementById('fh-how');
  assert.ok(howDg && howDg.open, '#fh-how modal opens');
  assert.ok(howDg.innerHTML.includes('expected return of 9.78% a year'),
    'CRITICAL BUG FIX VERIFIED: How-it-works modal inside open wizard shows draft blended ROI (9.78%), not stale saved ROI (8%)');
  howDg.close();

  // Step 7: Edit Plan -> advance to Buckets -> Finish -> verify persistence across S.fh, S.fhp, Report, Page, Horizon
  rp.dg.querySelector('#fh-hedit').click();
  while (NS.FH.step !== 'buckets') rp.dg.querySelector('#fh-next').click();
  rp.dg.querySelector('#fh-finish').click();

  assert.strictEqual(rp.ctx.S.fh.v.roi, '9.78', 'S.fh.v.roi persists 9.78 after Finish');
  assert.strictEqual(rp.ctx.S.fhp.profiles.shishir.v.roi, '9.78', 'Active profile persists 9.78');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rp.ctx.S.fhp.profiles.shishir.hold)), { gp: 'shishir', ids: ['1', '2', '3', '5', '6'] },
    'Active profile persists selected holding IDs');

  // Verify fhPage, fhReportTab, and FHE.horizonReport all reflect persisted 9.78% ROI
  const reportHtml = rp.ctx.fhReportTab();
  assert.ok(reportHtml.includes('9.78%'), 'fhReportTab renders persisted 9.78% ROI');
  const hzRows = FHE.horizonReport(rp.ctx.S.fh.v);
  assert.ok(hzRows.length === 25 && hzRows[0].end > 0, 'Horizon report runs cleanly on persisted blended ROI');

  // Verify closed-wizard saved Summary (#rptv path) triggers openHow with saved 9.78% ROI
  rp.ctx.UI.tab = 'RP Reports';
  rp.ctx.render();
  assert.ok(rp.mainEl.innerHTML.includes('Return <b>9.78%</b>'));
  rp.ctx.dg.close();

  // Step 8: Reopen Edit Plan -> manual ROI edit -> click Apply -> verify ROI reapplied; then Cancel rollback
  rp.ctx.UI.tab = 'Retirement planner';
  rp.ctx.fhOpen('status');
  rp.dg.querySelector('#fh-next').click();
  rp.dg.querySelector('[data-fh-hold="toggle"]').click();
  const roiInput = rp.dg.querySelector('#fh-roi');
  roiInput.value = '11.25';
  roiInput.dispatchEvent({ type: 'input', target: roiInput });
  assert.strictEqual(NS.FH.v.roi, '11.25');
  assert.ok(rp.doc.getElementById('fh-hold').innerHTML.includes('9.78% ROI'), 'Offers reapply button when #fh-roi differs from blended');
  rp.dg.querySelector('[data-fh-hold="apply"]').click();
  assert.strictEqual(NS.FH.v.roi, '9.78', 'Clicking Apply restores blended 9.78% ROI');

  // Upstream Goal Planner asset ROI change reflected dynamically on reopening View holdings
  gp.__GP.S.assets[0].ret = 0.15; // Equity MF ₹90L changes from 12% -> 15% => blended becomes (1350000+355000+130000)/16000000 = 11.47%
  rp.dg.querySelector('[data-fh-hold="toggle"]').click(); // close
  rp.dg.querySelector('[data-fh-hold="toggle"]').click(); // reopen
  const refreshedHoldHtml = rp.doc.getElementById('fh-hold').innerHTML;
  assert.ok(refreshedHoldHtml.includes('15.00%') && refreshedHoldHtml.includes('Blended ROI: <b>11.47%</b>'),
    'Reopening View holdings picks up updated Goal Planner ROI (15.00% -> 11.47% blended)');

  // Now manually dirty draft and click Cancel (#fh-close) -> verify complete rollback to saved 9.78%
  roiInput.value = '6.5';
  roiInput.dispatchEvent({ type: 'input', target: roiInput });
  rp.dg.querySelector('#fh-close').click();
  assert.strictEqual(rp.ctx.S.fh.v.roi, '9.78', 'Cancel preserves saved 9.78% ROI');
  assert.strictEqual(NS.FH.holdDraft, undefined, 'Cancel clears holdDraft');

  // Step 9: Duplicate & Switch client preserve per-client hold & ROI isolation
  const dupName = NS.fhpDuplicate('shishir');
  const dupId = Object.keys(rp.ctx.S.fhp.profiles).find(k => rp.ctx.S.fhp.profiles[k].name === dupName);
  assert.ok(dupId, 'Duplicates Shishir profile');
  assert.strictEqual(rp.ctx.S.fhp.profiles[dupId].v.roi, '9.78');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rp.ctx.S.fhp.profiles[dupId].hold)), { gp: 'shishir', ids: ['1', '2', '3', '5', '6'] });
  assert.strictEqual(NS.fhpSwitch('other'), true);
  assert.strictEqual(rp.ctx.S.fh.v.roi, '10.67', 'Switching client loads that client’s persisted blended ROI');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rp.ctx.S.fhp.profiles.other.hold)), { gp: 'meera', ids: ['101', '102'] });

  // Restore GP Equity MF back before checking immutability of original baseline snapshot
  gp.__GP.S.assets[0].ret = 0.12;
  assert.strictEqual(JSON.stringify(gp.__GP.S.assets), assetsBeforeJson, 'Goal Planner source assets are untouched by Retirement Planner workflow');
  console.log('  ok   Part B: Retirement Planner View holdings -> blended ROI -> Summary -> openHow fix -> Finish -> Rollback -> Multi-client E2E passed');

  // ============================================================================
  // PART C: Goal Planner -> Dashboard -> Your Retirement Readiness (d1) E2E
  // ============================================================================
  const gp2 = buildGoalPlannerCtx();
  const nextOpenYm = (() => {
    const n = new Date();
    const ix = Math.max(2026 * 12 + 3, n.getFullYear() * 12 + n.getMonth() + (n.getDate() > 1 ? 1 : 0));
    return `${Math.floor(ix / 12)}-${String((ix % 12) + 1).padStart(2, '0')}`;
  })();

  // Multi-asset shortfall portfolio with unequal weights including 0% cash holding:
  // ₹60L Equity @ 12% + ₹30L Debt @ 6% + ₹10L Cash @ 0%
  // Weighted ROI = (60*0.12 + 30*0.06 + 10*0) / 100 = 0.09 (9% per annum)
  // Notice unweighted mean is 6% — verify dashboard uses 9%, NOT 6%!
  const d1HtmlBefore = vm.runInContext(`
    S = {
      v: 2, cats: [], lang: 'en', theme: 'light', palette: 'yellow',
      members: [MB(1, 'Raj', 'Self', 48)],
      ret: 58, hor: 10, retP: 58, goal: 50000000, link: false, start: 2026, end: 2049,
      grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, policies: [],
      assets: [
        A(1, 'Equity', 'Equity', 6000000, 0, 0.12, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual'),
        A(2, 'Debt',   'Debt',   3000000, 0, 0.06, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual'),
        A(3, 'Cash',   'Liquid', 1000000, 0, 0.00, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual')
      ]
    };
    d1(ctx());
  `, gp2);

  assert.ok(d1HtmlBefore.includes('class="dz-gap-msg"'), 'Dashboard renders shortfall recommendation');
  assert.ok(d1HtmlBefore.includes('assuming an expected ROI of <b>9% per annum</b>'),
    'Dashboard uses exact value-weighted blended ROI 9% (NOT unweighted arithmetic mean 6%)');

  // Change Cash weight from ₹10L to ₹70L -> new weighted ROI = (60*0.12 + 30*0.06 + 70*0) / 160 = 900000/16000000 = 5.625%
  const d1HtmlReweighted = vm.runInContext(`
    S.assets[2].value = 7000000;
    d1(ctx());
  `, gp2);
  assert.ok(d1HtmlReweighted.includes('5.63% per annum') || d1HtmlReweighted.includes('5.62% per annum') || d1HtmlReweighted.includes('5.6% per annum'),
    'Reweighting Cash asset updates expected ROI immediately on Dashboard');

  // Reset Cash back to ₹10L (exact 9% ROI) and verify recommended monthly SIP bridges the shortfall to ₹ 0
  const advisedMatch = /<strong class="dz-gap-hi">₹\s*([\d,]+)\s+per month<\/strong>/.exec(d1HtmlBefore);
  assert.ok(advisedMatch, 'Captures advised monthly SIP at weighted 9% ROI');
  const advisedMonthly = Number(advisedMatch[1].replace(/,/g, ''));

  const bridgedResult = vm.runInContext(`
    S.assets[2].value = 1000000;
    S.assets.push(A(4, 'Weighted Bridge SIP', 'Equity', 0, 0, 0.09, yrsOf({ madd: ${advisedMonthly}, add: 0, mto: '2036-03', yto: '' }, S), undefined, ${advisedMonthly}, 4, '2026-04-01', false, '${nextOpenYm}', '2036-03', 'annual'));
    const c = ctx();
    ({ proj: c.rr.tot, goal: c.G, html: d1(c) });
  `, gp2);

  assert.ok(bridgedResult.proj >= bridgedResult.goal,
    `Following weighted-ROI shortfall SIP (${advisedMonthly}/mo @ 9%) reaches ₹5.00 Cr goal (got ${bridgedResult.proj})`);
  assert.ok(!bridgedResult.html.includes('dz-gap-msg') && bridgedResult.html.includes('₹ 0'),
    'Shortfall disappears and Dashboard gap drops to ₹ 0');

  console.log('  ok   Part C: Goal Planner Dashboard d1() weighted ROI shortfall guidance & round-trip SIP bridging passed');
})();

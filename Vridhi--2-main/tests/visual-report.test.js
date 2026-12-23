'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { performance } = require('perf_hooks');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'modules/visual-report/visual-report.css'), 'utf8');
const js = fs.readFileSync(path.join(ROOT, 'modules/visual-report/visual-report.js'), 'utf8');
const fhEngine = fs.readFileSync(path.join(ROOT, 'modules/retirement-planner/engine.js'), 'utf8');
const stEngine = fs.readFileSync(path.join(ROOT, 'modules/stress-test/engine.js'), 'utf8');

function checkBraces(s) {
  let d = 0, c = false, q = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], nx = s[i + 1];
    if (c) { if (ch === '*' && nx === '/') { c = false; i++; } continue; }
    if (q) { if (ch === '\\') { i++; continue; } if (ch === q) q = null; continue; }
    if (ch === '/' && nx === '*') { c = true; i++; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (ch === '{') d++;
    else if (ch === '}') { d--; if (d < 0) return false; }
  }
  return !c && !q && d === 0;
}

function makeHost() {
  const listeners = {};
  const els = {};
  return {
    innerHTML: '',
    listeners,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter(f => f !== fn);
    },
    querySelector(sel) { return els[sel] || null; },
    querySelectorAll() { return []; },
    fire(type, ev) { (listeners[type] || []).forEach(fn => fn(ev)); }
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  PASS:', name);
}

console.log('Running Vriddhi Visual Wealth Report tests...');

test('index.html loads visual-report.js and visual-report.css in correct cascade order', () => {
  const iSt = html.indexOf('modules/stress-test/ui.js');
  const iVwJs = html.indexOf('modules/visual-report/visual-report.js?v=4');
  const iFs = html.indexOf('modules/reports/financial-statement.css');
  const iVwCss = html.indexOf('modules/visual-report/visual-report.css?v=3');
  const iMax = html.indexOf('modules/report-maximize/report-maximize.css');
  assert.ok(iVwJs > iSt, 'visual-report.js must load after stress-test/ui.js');
  assert.ok(iVwCss > iFs && iVwCss < iMax, 'visual-report.css must load after financial-statement.css and before report-maximize.css');
});

test('visual-report.css has balanced braces, desktop 1-page 3x2 fit layout, mobile single-column flow, and dark/print support', () => {
  assert.ok(checkBraces(css), 'CSS braces unbalanced');
  assert.ok(css.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'), 'Desktop 1-page grid must arrange cards in a 3-column bento grid');
  assert.ok(css.includes('@media (max-height: 820px) and (min-width: 861px)') && css.includes('@media (max-height: 700px) and (min-width: 861px)'), 'Desktop viewport-height compression rules missing');
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr)'), 'Mobile/default screen grid must stack cards cleanly');
  assert.ok(css.includes('@media (max-width: 860px)') && css.includes('@media (max-width: 720px)') && css.includes('@media (max-width: 420px)'), 'Mobile responsive breakpoints missing');
  assert.ok(css.includes('html[data-theme="dark"]'), 'Dark mode block missing');
  assert.ok(css.includes('@media print') && css.includes('size: A4 landscape') && css.includes('grid-template-columns: repeat(12, minmax(0, 1fr)) !important'), 'A4 landscape print rules missing');
  assert.ok(css.includes('tabular-nums'), 'Tabular numerals missing');
});

test('visual-report.js is CSP-safe (no inline scripts, eval, or on* handlers)', () => {
  assert.ok(!/\bon(click|change|input|keydown|mousemove|submit)\s*=/i.test(js), 'Found inline event handler attribute');
  assert.ok(!/\beval\s*\(|new\s+Function/.test(js), 'Found dynamic code execution');
  assert.ok(!/https?:\/\/cdn|chart\.js|echarts|d3\./i.test(js), 'Found external chart library reference');
});

test('renders all 6 SVG charts cleanly with real FreedomHorizon & StressTest engines within 50ms', () => {
  const ls = {};
  const ctx = {
    window: null,
    globalThis: null,
    localStorage: {
      getItem: k => ls[k] || null,
      setItem: (k, v) => { ls[k] = String(v); },
      removeItem: k => { delete ls[k]; }
    },
    Date, Math, Number, String, Array, Object, JSON, RegExp, isFinite, parseInt, parseFloat, console, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fhEngine, ctx);
  vm.runInContext(stEngine, ctx);
  vm.runInContext(js, ctx);

  assert.ok(Array.isArray(ctx.VRMODULES) && ctx.VRMODULES.some(m => m.tab === 'Visual Wealth Report'),
    'Module must register in VRMODULES');

  const sampleInp = Object.assign({}, ctx.FreedomHorizon.defaults(), {
    age: 48, retire: 60, until: 85, corpus: 27500000, monthly: 100000,
    children: 2, childAge1: 16, childAge2: 12,
    weddingAge1: 28, weddingAge2: 28,
    feeYears1: 4, feeYears2: 4,
    annualFee1: 500000, annualFee2: 500000,
    educationFund1: 2750000, weddingFund1: 2750000,
    educationFund2: 2750000, weddingFund2: 2750000,
    houseFund: 11000000, buffer: 2750000, bufferRoi: 6,
    roi: 8, houseInflation: 6, educationInflation: 8, weddingInflation: 7,
    reduceAge: 70, reducePercent: 20, preEarn: 0, preRoi: 6, hasPreEarn: '0'
  });

  const provider = {
    clients: () => [{ id: 'c1', name: 'Rajesh Sharma' }],
    activeId: () => 'c1',
    inputs: () => sampleInp,
    stressSettings: () => null,
    portfolioCalc: () => ({
      rows: [
        { year: 2026, tot: 10000000, add: 0 },
        { year: 2031, tot: 18500000, add: 1000000 },
        { year: 2036, tot: 32000000, add: 1000000 },
        { year: 2041, tot: 54000000, add: 1000000 }
      ]
    }),
    policyData: () => ({
      sum: { count: 2, payLump: 1500000, payRegular: 950000 },
      byFy: [{ fy: 2030, payout: 100000, lump: 500000 }],
      events: [{ kind: 'maturity', date: '2035-06-15', amt: 1500000 }]
    }),
    go: () => {}
  };

  const host = makeHost();
  const t0 = performance.now();
  const inst = ctx.VisualWealthReport.mount(host, provider);
  const dt = performance.now() - t0;

  assert.ok(dt < 50, `Expected render under 50ms, took ${dt.toFixed(1)}ms`);
  assert.ok(host.innerHTML.includes('data-vw-fan-svg'), 'Fan chart SVG missing');
  assert.ok(host.innerHTML.includes('Money buckets donut chart'), 'Money buckets donut SVG missing');
  assert.ok(host.innerHTML.includes('data-vw-cf-svg'), 'Cashflow bridge SVG missing');
  assert.ok(host.innerHTML.includes('14 stress test scenarios ranked'), 'Stress ranking SVG missing');
  assert.ok(host.innerHTML.includes('Wealth compounding stacked area chart'), 'Compounding area SVG missing');
  assert.ok(host.innerHTML.includes('Life milestones and policy payout timeline'), 'Timeline SVG missing');
  assert.ok(host.innerHTML.includes('Rajesh Sharma'), 'Client name missing');
  assert.ok(host.innerHTML.includes('Policy maturity'), 'Policy maturity milestone missing');

  // Test interactive mode switch (Base -> Compare)
  host.fire('click', {
    target: {
      closest: sel => sel === '[data-vw-mode]' ? { getAttribute: () => 'compare' } : null
    }
  });
  assert.strictEqual(inst.state.mode, 'compare', 'Compare mode toggle failed');
  assert.ok(host.innerHTML.includes('Scenario A') && host.innerHTML.includes('Scenario B'), 'Compare pickers missing');

  // Test bar click cross-highlight
  host.fire('click', {
    target: {
      closest: sel => sel === '[data-vw-scen]' ? { getAttribute: () => '4' } : null
    }
  });
  assert.strictEqual(inst.state.selectedScen, 4, 'Stress bar click cross-highlight failed');

  inst.destroy();
});

test('renders graceful empty states without errors when client has no saved plan or policies', () => {
  const ctx = {
    window: null, globalThis: null,
    Date, Math, Number, String, Array, Object, JSON, RegExp, isFinite, parseInt, parseFloat, console, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(js, ctx);

  const host = makeHost();
  const inst = ctx.VisualWealthReport.mount(host, {
    clients: () => [{ id: 'empty', name: 'New Client' }],
    activeId: () => 'empty',
    inputs: () => null,
    stressSettings: () => null,
    portfolioCalc: () => null,
    policyData: () => null,
    go: () => {}
  });

  assert.ok(host.innerHTML.includes('No plan'), 'Empty status label missing');
  assert.ok(host.innerHTML.includes('Open Retirement Planner'), 'Empty CTA missing');
  assert.ok(host.innerHTML.includes('Open Holdings'), 'Holdings empty CTA missing');
  assert.ok(host.innerHTML.includes('Open Policies'), 'Policies empty CTA missing');
  inst.destroy();
});

test('places Visual wealth report under Stress Test right below Engine & notes', () => {
  const drawerJs = fs.readFileSync(path.join(ROOT, 'modules/app-shell/mobile-drawer.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'modules/app-core/app.js'), 'utf8');
  const goalMatch = drawerJs.match(/id:\s*"goal"[\s\S]*?items:\s*\[([\s\S]*?)\]/);
  const retireMatch = drawerJs.match(/id:\s*"retire"[\s\S]*?items:\s*\[([\s\S]*?)\]/);
  const stressMatch = drawerJs.match(/id:\s*"stress"[\s\S]*?items:\s*\[([\s\S]*?)\]/);
  assert.ok(goalMatch && retireMatch && stressMatch, 'Could not locate goal/retire/stress nav groups');
  assert.ok(!goalMatch[1].includes('vw:report'), 'vw:report must not be in Goal Planner group');
  assert.ok(!retireMatch[1].includes('vw:report'), 'vw:report must be removed from Retirement Planner group');
  const idxEng = stressMatch[1].indexOf('st:engine');
  const idxVw = stressMatch[1].indexOf('vw:report');
  assert.ok(idxEng > -1 && idxVw > idxEng, 'vw:report must sit immediately below st:engine in Stress Test');
  assert.ok(drawerJs.includes('id: "vw:report",\n        group: "stress"'), 'vw:report route must belong to stress group');
  assert.ok(drawerJs.includes('title: "Stress Test \\u00B7 Visual wealth report"'), 'vw:report title must use Stress Test');
  assert.ok(drawerJs.includes('crumbs: ["Stress Test", "Visual wealth report"]'), 'vw:report breadcrumbs must use Stress Test');
  assert.ok(appJs.includes("(t==='Stress Test'&&UI.tab==='Visual Wealth Report')"), 'Top Modules dropdown must highlight Stress Test for Visual Wealth Report');
  assert.ok(!appJs.includes("(t==='Retirement planner'&&UI.tab==='Visual Wealth Report')"), 'Top Modules dropdown must no longer highlight Retirement Planner for Visual Wealth Report');
  assert.ok(appJs.includes("tab==='Visual Wealth Report')return'access_retirement_planner'"), 'Permission must match Retirement Planner / Stress Test');
  assert.ok(appJs.includes("m.tab!=='Stress Test'&&m.tab!=='Visual Wealth Report'"), 'Top bar must not show a duplicate standalone button');

  const stUiJs = fs.readFileSync(path.join(ROOT, 'modules/stress-test/ui.js'), 'utf8');
  const navCtx = {
    window: null,
    globalThis: null,
    document: { getElementById: () => null, addEventListener: () => {}, documentElement: {} },
    MutationObserver: function () { return { observe: () => {} }; },
    VRMODULES: [],
    FreedomHorizon: {},
    StressTest: { MAXY: 70 },
    console
  };
  navCtx.window = navCtx;
  navCtx.globalThis = navCtx;
  vm.createContext(navCtx);
  vm.runInContext(stUiJs, navCtx);
  vm.runInContext(js, navCtx);
  const vwMod = navCtx.VRMODULES.find(m => m.tab === 'Visual Wealth Report');
  const navHtml = vwMod.nav();
  assert.ok(navHtml.includes('class="rp2-nav st-bnav"'), 'Visual Wealth Report renders shared Stress Test bottom nav bar');
  assert.strictEqual((navHtml.match(/data-st-tab="/g) || []).length, 4, 'Shared bottom nav bar renders all 4 tabs');
  assert.ok(/id="st-tab-visual"[^>]*aria-selected="true" aria-current="page"/.test(navHtml), 'Visual Report bottom tab is marked active on Visual Wealth Report');
});

test('isolates per-client linked policies, Cashflow Bridge, and cache invalidation across clients (RP-C01)', () => {
  const polCore = fs.readFileSync(path.join(ROOT, 'modules/policy/policy-core.js'), 'utf8');
  const baseInp = {
    age: 48, retire: 60, until: 75, corpus: 25000000, monthly: 100000,
    children: 0, houseFund: 23500000, buffer: 1500000, bufferRoi: 6,
    roi: 8, houseInflation: 5, educationInflation: 8, weddingInflation: 7,
    reduceAge: 65, reducePercent: 0, preOn: '0', preEarn: 0, preRoi: 6, incomeOn: '0', lumpCount: '0'
  };
  const nextYr = new Date().getFullYear() + 1;
  const ctx = {
    window: null, globalThis: null,
    S: {
      fhp: {
        active: 'client-a',
        profiles: {
          'client-a': { name: 'Client A', v: Object.assign({}, baseInp) },
          'client-b': { name: 'Client B', v: Object.assign({}, baseInp) }
        }
      },
      polClients: {
        active: 'pol-a',
        profiles: {
          'pol-a': {
            name: 'Policies A',
            share: { goal: [], retirement: ['client-a'] },
            enabled: { goal: false, retirement: true },
            policies: [
              { id: 'p1', name: 'Annuity A', amt: 200000, freq: 'yearly', start: `${nextYr}-06-01`, yrs: 10, lump: 0 }
            ]
          }
        }
      },
      policies: []
    },
    persist: () => {},
    Date, Math, Number, String, Array, Object, JSON, RegExp, isFinite, parseInt, parseFloat, console, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fhEngine, ctx);
  vm.runInContext(stEngine, ctx);
  vm.runInContext(polCore, ctx);
  vm.runInContext(js, ctx);

  // Client A gets linked policy payouts; Client B gets zero despite Client A staying active in S.fhp.active & S.polClients.active
  const modelA = ctx.VisualWealthReport.buildModel(null, 'client-a');
  const modelB = ctx.VisualWealthReport.buildModel(null, 'client-b');

  assert.strictEqual(ctx.S.fhp.active, 'client-a', 'S.fhp.active must be restored after building non-active client model');
  assert.strictEqual(modelA.pol.sum.count, 1, 'Client A should see its 1 linked policy');
  assert.strictEqual(modelB.pol.sum.count, 0, 'Client B must not inherit Client A policy count');
  assert.strictEqual(modelB.pol.events.length, 0, 'Client B must not inherit Client A policy events');

  const polSumA = modelA.rpSim.rows.reduce((t, r) => t + (r.policy || 0), 0);
  const polSumB = modelB.rpSim.rows.reduce((t, r) => t + (r.policy || 0), 0);
  assert.ok(polSumA > 0, 'Client A simulation must include its linked ₹2L/yr policy payouts');
  assert.strictEqual(polSumB, 0, 'Client B simulation must have zero policy payouts');
  assert.ok(modelA.base.other.some(x => x > 0), 'Client A stress base must include policy payouts');
  assert.ok(modelB.base.other.every(x => x === 0), 'Client B stress base must not include Client A policy payouts');

  // Cashflow bridge must not pull global/other-client m.pol.byFy fallback when rpPol === 0
  const host = makeHost();
  const inst = ctx.VisualWealthReport.mount(host, {
    clients: () => [{ id: 'client-b', name: 'Client B' }],
    activeId: () => 'client-b',
    inputs: () => Object.assign({}, ctx.FreedomHorizon.defaults(), baseInp),
    stressSettings: () => null,
    portfolioCalc: () => null,
    policyData: () => ({
      sum: { count: 1, payLump: 0, payRegular: 200000 },
      byFy: [{ fy: nextYr, payout: 200000, lump: 0 }],
      events: []
    }),
    go: () => {}
  });
  assert.ok(inst.state.lastCfData && inst.state.lastCfData.every(d => d.polIn === 0),
    'Cashflow bridge must not inject polByYr fallback when client simulation has zero policy payouts');
  inst.destroy();

  // Cache invalidation: moving policy link from Client A to Client B without changing active policy totals must bust cache
  ctx.S.polClients.profiles['pol-a'].share.retirement = ['client-b'];
  const modelB2 = ctx.VisualWealthReport.buildModel(null, 'client-b');
  const modelA2 = ctx.VisualWealthReport.buildModel(null, 'client-a');
  assert.strictEqual(modelB2.pol.sum.count, 1, 'Client B must immediately reflect newly linked policy');
  assert.ok(modelB2.rpSim.rows.reduce((t, r) => t + (r.policy || 0), 0) > 0, 'Client B simulation cache must invalidate on share change');
  assert.strictEqual(modelA2.pol.sum.count, 0, 'Client A must immediately drop unlinked policy');
  assert.strictEqual(modelA2.rpSim.rows.reduce((t, r) => t + (r.policy || 0), 0), 0, 'Client A simulation cache must invalidate on unlink');
  assert.strictEqual(ctx.S.fhp.active, 'client-a', 'S.fhp.active must remain untouched after rebuilds');
});

test('fan chart fixes envelope inversion, worst/never text, compare overlay, tick spacing, Retire guard, hover cleanup, and print clone', () => {
  const ctx = {
    window: null, globalThis: null,
    Date, Math, Number, String, Array, Object, JSON, RegExp, isFinite, parseInt, parseFloat, console, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fhEngine, ctx);
  vm.runInContext(stEngine, ctx);
  vm.runInContext(js, ctx);

  // 1. Custom settings where Medical shock (11) is worse than Worst Case (12) and Belt (2) beats Best (13)
  const invInp = Object.assign({}, ctx.FreedomHorizon.defaults(), {
    age: 48, retire: 60, until: 85, corpus: 25000000, monthly: 100000,
    children: 0, houseFund: 22000000, buffer: 3000000, bufferRoi: 6,
    roi: 8, houseInflation: 6, reduceAge: 70, reducePercent: 0, preOn: '0', preEarn: 0, preRoi: 6
  });
  const invSet = { bear: 0, expUp: 0, highInfl: 0.04, shock: 12000000, belt: 0.70, lean: 0.05, bull: 0, freelance: 0 };
  const host = makeHost();
  const inst = ctx.VisualWealthReport.mount(host, {
    clients: () => [{ id: 'c1', name: 'Inv' }],
    activeId: () => 'c1',
    inputs: () => invInp,
    stressSettings: () => invSet,
    portfolioCalc: () => null,
    policyData: () => null,
    go: () => {}
  });

  assert.ok(host.innerHTML.includes('data-vw-fan-env'), 'Shaded 14-scenario envelope polygon rendered');
  assert.ok(host.innerHTML.includes('Medical/emergency shock') && host.innerHTML.includes('Age 58'),
    'KPI and fan insight report true shortest-survival scenario instead of hardcoded Scenario 13');
  assert.ok(!host.innerHTML.includes('Retire 60'), 'Retire marker hidden when preOn === "0"');

  // Verify X-axis tick spacing >= 28px (no 49/50 overlap)
  const xTicks = [...host.innerHTML.matchAll(/<text x="([\d.]+)" y="256" text-anchor="middle" class="vw-axis-txt">(\d+)<\/text>/g)]
    .map(m => ({ x: Number(m[1]), age: Number(m[2]) }));
  for (let i = 1; i < xTicks.length; i++) {
    assert.ok(xTicks[i].x - xTicks[i - 1].x >= 28, `X-axis ticks collided: ${xTicks[i - 1].age} and ${xTicks[i].age}`);
  }

  // 2. Compare mode ignores selectedScen overlay and deduplicates identical A/B
  host.fire('click', { target: { closest: s => s === '[data-vw-scen]' ? { getAttribute: () => '4' } : null } });
  host.fire('click', { target: { closest: s => s === '[data-vw-mode]' ? { getAttribute: () => 'compare' } : null } });
  assert.strictEqual(inst.state.lastFanMeta.seriesList.length, 2, 'Compare mode shows only 2 curves even with selectedScen set');
  host.fire('change', { target: { matches: s => s === '[data-vw-cmp]', getAttribute: () => 'b', value: '0' } });
  assert.strictEqual(inst.state.lastFanMeta.seriesList.length, 1, 'Compare mode deduplicates identical Scenario A and B');
  assert.ok(host.innerHTML.includes('Pick two different scenarios'), 'Compare mode explains single-scenario selection');
  inst.destroy();

  // 3. Base runs short while minRow never depletes (must show Age 118+, never Age 48)
  const neverInp = Object.assign({}, ctx.FreedomHorizon.defaults(), {
    age: 48, retire: 60, until: 85, corpus: 25000000, monthly: 100000,
    children: 0, houseFund: 22000000, buffer: 3000000, bufferRoi: 6,
    roi: 8, houseInflation: 12, reduceAge: 70, reducePercent: 0, preOn: '0', preEarn: 0, preRoi: 6
  });
  const host2 = makeHost();
  const inst2 = ctx.VisualWealthReport.mount(host2, {
    clients: () => [{ id: 'c2', name: 'Never' }],
    activeId: () => 'c2',
    inputs: () => neverInp,
    stressSettings: () => ({ bear: 0, expUp: 0, highInfl: 0.01 }),
    portfolioCalc: () => null,
    policyData: () => null,
    go: () => {}
  });
  assert.ok(!host2.innerHTML.includes('depletes around <strong>Age 48</strong>'), 'Never-depleting scenario must not fall back to age0');
  inst2.destroy();

  // 4. Hover cleanup hides tip/crosshair when pointer moves off hit rect; print clone strips vw-max
  let tipHidden = false, xhairVis = 'visible';
  const tipEl = { hidden: false, style: {}, innerHTML: '' };
  const xhEl = { setAttribute(k, v) { if (k === 'visibility') xhairVis = v; } };
  const h3 = makeHost();
  h3.querySelectorAll = sel => sel === '[data-vw-tip]' ? [tipEl] : [];
  h3.querySelector = sel => sel === '[data-vw-xhair]' ? xhEl : null;
  const i3 = ctx.VisualWealthReport.mount(h3, {
    clients: () => [{ id: 'c1', name: 'Hover' }],
    activeId: () => 'c1',
    inputs: () => invInp,
    stressSettings: () => null,
    portfolioCalc: () => null,
    policyData: () => null,
    go: () => {}
  });
  h3.fire('pointermove', { target: { closest: () => null } });
  tipHidden = tipEl.hidden;
  assert.strictEqual(tipHidden, true, 'pointermove outside hit rect hides tooltips');
  assert.strictEqual(xhairVis, 'hidden', 'pointermove outside hit rect hides crosshair');
  assert.ok(js.includes('printClone.classList.remove("vw-max")'), 'printReport strips vw-max from cloned print root');
  i3.destroy();
});

console.log(`All ${passed} Visual Wealth Report tests passed.`);

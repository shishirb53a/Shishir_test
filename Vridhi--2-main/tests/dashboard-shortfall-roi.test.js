#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const engineSource = fs.readFileSync(path.join(root, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const policySource = fs.readFileSync(path.join(root, 'modules', 'policy', 'policy-core.js'), 'utf8');
const i18nSource = fs.readFileSync(path.join(root, 'modules', 'i18n', 'i18n.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const dashCss = fs.readFileSync(path.join(root, 'modules', 'dashboard-preferences', 'dashboard.css'), 'utf8');
const fitCss = fs.readFileSync(path.join(root, 'modules', 'dashboard-fit', 'dashboard-fit.css'), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker);
  const j = src.indexOf(endMarker, i);
  assert.ok(i >= 0 && j > i, `Expected markers ${startMarker} .. ${endMarker}`);
  return src.slice(i, j);
}

// Build a clean VM with VRCalcCore, VRPolicy, i18n helpers, and Dashboard render functions (ctx, d1, d3)
const noop = () => {};
const fakeEl = () => ({
  open: false,
  innerHTML: '',
  textContent: '',
  style: {},
  dataset: {},
  classList: { toggle: noop, add: noop, remove: noop, contains: () => false },
  addEventListener: noop,
  querySelector: () => null,
  querySelectorAll: () => [],
  append: noop,
  remove: noop,
  closest: () => null
});
const storageMap = new Map();
const sandbox = {
  Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Error,
  Intl, Float64Array, Int32Array, isFinite, isNaN, parseFloat, parseInt,
  setTimeout: () => 0,
  clearTimeout: noop,
  console,
  Element: function () {},
  localStorage: {
    getItem: k => storageMap.has(k) ? storageMap.get(k) : null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: k => storageMap.delete(k)
  },
  sessionStorage: {
    getItem: () => null,
    setItem: noop,
    removeItem: noop
  },
  document: {
    documentElement: { lang: 'en', dataset: {}, style: { setProperty: noop, removeProperty: noop } },
    body: { dataset: {}, appendChild: noop },
    getElementById: () => null,
    querySelector: () => fakeEl(),
    querySelectorAll: () => [],
    createElement: () => fakeEl(),
    createTreeWalker: () => ({ nextNode: () => null }),
    addEventListener: noop
  },
  window: {}
};
sandbox.window = sandbox;
sandbox.Element.prototype.insertAdjacentHTML = function (p, v) { return v; };
Object.defineProperty(sandbox.Element.prototype, 'innerHTML', {
  configurable: true,
  get() { return this._html || ''; },
  set(v) { this._html = v; }
});

vm.createContext(sandbox);
vm.runInContext(engineSource, sandbox);
vm.runInContext(policySource, sandbox);
vm.runInContext(i18nSource, sandbox);

// Load app.js up to dash/dupd (skipping startApp timer side effects cleanly since setTimeout is stubbed)
const coreAndDashCode = extractSlice(appSource, '//CALC-START', '/* ===== Holdings: Export CSV');
vm.runInContext(coreAndDashCode, sandbox);

const PC = sandbox.VRCalcCore;
assert.ok(PC && typeof PC.expectedPlanRoi === 'function' && typeof PC.additionalInvestmentRequired === 'function',
  'VRCalcCore exposes expectedPlanRoi and additionalInvestmentRequired');

// ---------------------------------------------------------------------------
// 1. Exact Shortfall Calculation: ₹5 Cr goal, ₹4 Cr projected, 10% ROI, 10 yrs
// ---------------------------------------------------------------------------
const req5to4 = PC.additionalInvestmentRequired({
  goal: 50000000,
  projected: 40000000,
  annualRoi: 0.10,
  months: 120
});
assert.ok(req5to4, 'Computes shortfall plan when projected < goal');
assert.strictEqual(req5to4.shortfall, 10000000);
assert.strictEqual(req5to4.roiPct, 10);
assert.strictEqual(req5to4.annual, req5to4.monthly * 12, 'Annual investment equals monthly * 12');

// Verify plugging the computed monthly SIP back into VRCalcCore.calculate bridges the ₹1 Cr gap
const bridgedTot = vm.runInContext(`(function(){
  const f = VRCalcCore.calculate({
    start: 2026,
    end: 2036,
    ret: 58,
    members: [MB(1, 'Self', 'Self', 48)],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    policies: [],
    assets: [
      A(1, 'Existing Corpus', 'Equity', 40000000, 0, 0, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual'),
      A(2, 'Bridge SIP', 'Equity', 0, 0, 0.10, 10, undefined, ${req5to4.monthly}, 4, '2026-04-01', false, '2026-04', '2036-03', 'monthly')
    ]
  }, { stage: stg, policy: VRPolicy, yearsOf: VRCalcCore.yrsOf });
  return f.rows[f.ri].tot;
})()`, sandbox);
assert.ok(bridgedTot >= 50000000,
  `Calculated monthly SIP (${req5to4.monthly}) reaches ₹5 Cr target under VRCalcCore monthly compounding (got ${bridgedTot})`);
console.log(`  ok   Shortfall ₹1 Cr @ 10% ROI over 10 yrs -> ₹${req5to4.monthly}/mo (₹${req5to4.annual}/yr), verified against VRCalcCore`);

// ---------------------------------------------------------------------------
// 2. Goal Met Exactly & Goal Exceeded -> Returns null
// ---------------------------------------------------------------------------
assert.strictEqual(PC.additionalInvestmentRequired({
  goal: 50000000,
  projected: 50000000,
  annualRoi: 0.10,
  months: 120
}), null, 'Projected === Goal omits additional investment requirement');

assert.strictEqual(PC.additionalInvestmentRequired({
  goal: 50000000,
  projected: 55000000,
  annualRoi: 0.10,
  months: 120
}), null, 'Projected > Goal omits additional investment requirement');
console.log('  ok   Exact goal met and goal exceeded return null');

// ---------------------------------------------------------------------------
// 3. Varying ROIs & Horizons + 0% ROI Fallback
// ---------------------------------------------------------------------------
const lowRoi = PC.additionalInvestmentRequired({ goal: 50000000, projected: 40000000, annualRoi: 0.06, months: 120 });
const highRoi = PC.additionalInvestmentRequired({ goal: 50000000, projected: 40000000, annualRoi: 0.14, months: 120 });
assert.ok(lowRoi.monthly > req5to4.monthly && req5to4.monthly > highRoi.monthly,
  'Higher expected ROI reduces required monthly investment');
assert.strictEqual(lowRoi.annual, lowRoi.monthly * 12);
assert.strictEqual(highRoi.annual, highRoi.monthly * 12);

const shortHorizon = PC.additionalInvestmentRequired({ goal: 50000000, projected: 40000000, annualRoi: 0.10, months: 60 });
const longHorizon = PC.additionalInvestmentRequired({ goal: 50000000, projected: 40000000, annualRoi: 0.10, months: 180 });
assert.ok(shortHorizon.monthly > req5to4.monthly && req5to4.monthly > longHorizon.monthly,
  'Longer remaining horizon reduces required monthly investment');

const zeroRoi = PC.additionalInvestmentRequired({ goal: 2200000, projected: 1000000, annualRoi: 0, months: 120 });
assert.strictEqual(zeroRoi.monthly, 10000, '0% ROI cleanly divides shortfall by remaining months');
assert.strictEqual(zeroRoi.annual, 120000);
console.log('  ok   Varying ROIs (0%, 6%, 10%, 14%) and horizons (5, 10, 15 yrs) validated');

// ---------------------------------------------------------------------------
// 4. Missing / Invalid Inputs Gracefully Return null
// ---------------------------------------------------------------------------
const invalidCases = [
  null,
  {},
  { goal: 0, projected: 0, annualRoi: 0.10, months: 120 },
  { goal: -500, projected: 0, annualRoi: 0.10, months: 120 },
  { goal: 50000000, projected: 40000000, annualRoi: NaN, months: 120 },
  { goal: 50000000, projected: 40000000, annualRoi: -0.05, months: 120 },
  { goal: 50000000, projected: 40000000, annualRoi: undefined, months: 120 },
  { goal: 50000000, projected: 40000000, annualRoi: 0.10, months: 0 },
  { goal: 50000000, projected: 40000000, annualRoi: 0.10, months: -12 },
  { goal: 50000000, projected: -100, annualRoi: 0.10, months: 120 }
];
for (const bad of invalidCases) {
  assert.strictEqual(PC.additionalInvestmentRequired(bad), null, `Invalid input ${JSON.stringify(bad)} returns null`);
}
assert.strictEqual(PC.expectedPlanRoi({ assets: [] }, null), null, 'Empty assets returns null expected ROI');
assert.strictEqual(PC.expectedPlanRoi({ assets: [{ ret: NaN, value: 100000 }] }, null), null, 'Non-finite ROI returns null');
console.log('  ok   Missing and invalid calculation inputs return null cleanly');

// ---------------------------------------------------------------------------
// 5. Integration with Goal Planner ctx() & d1(c) Rendering
// ---------------------------------------------------------------------------
vm.runInContext(`
  window.vrReportCalc = function () { return calc(S); };
  S = DEF();
`, sandbox);

// 5a. Default plan (age 48 -> ret 57, goal ₹5 Cr, projected ~₹5.90 Cr > ₹5 Cr): message must NOT appear
const htmlDefault = vm.runInContext('d1(ctx())', sandbox);
assert.ok(!htmlDefault.includes('dz-gap-msg'), 'Default surplus plan omits shortfall investment message');

// 5b. Raise goal to ₹7.5 Cr (proj ~₹5.90 Cr < ₹7.50 Cr): message MUST appear directly below Readiness Score
const htmlHighGoal = vm.runInContext('S.goal = 75000000; d1(ctx())', sandbox);
assert.ok(htmlHighGoal.includes('class="dz-gap-msg"'), 'Shortfall message renders when projected corpus < retirement goal');
assert.ok(htmlHighGoal.indexOf('dz-rs') < htmlHighGoal.indexOf('dz-gap-msg'),
  'Shortfall message appears directly below the Readiness Score meter');
assert.ok(htmlHighGoal.includes('Your retirement goal is <b>₹ 7.50 Cr</b>, and your projected corpus is <b>₹ 5.90 Cr</b>.'),
  'Displays exact goal and projected corpus values');
assert.ok(htmlHighGoal.includes('<strong class="dz-gap-hi">') && htmlHighGoal.includes(' per month</strong>') &&
  htmlHighGoal.includes(' per year)') && htmlHighGoal.includes('assuming an expected ROI of <b>'),
'Highlights additional monthly investment and displays annual investment + expected ROI');

// 5c. Exact single-asset plan matching ₹5 Cr goal / ₹4 Cr projected / 10% ROI / 10 yrs (plus live-date round-trip)
const nextOpenYm = (() => {
  const n = new Date();
  const ix = Math.max(2026 * 12 + 3, n.getFullYear() * 12 + n.getMonth() + (n.getDate() > 1 ? 1 : 0));
  return `${Math.floor(ix / 12)}-${String((ix % 12) + 1).padStart(2, '0')}`;
})();
const expected5c = PC.additionalInvestmentRequired({
  goal: 50000000,
  projected: 40000000,
  annualRoi: 0.10,
  startYear: 2026,
  retYear: 2036,
  fromMonth: nextOpenYm,
  toMonth: '2036-03',
  cmp: 'annual'
});
const htmlExactExample = vm.runInContext(`
  S = {
    v: 2, cats: [], lang: 'en', theme: 'light', palette: 'yellow',
    members: [MB(1, 'Self', 'Self', 48)],
    ret: 58, hor: 10, retP: 58, goal: 50000000, link: false, start: 2026, end: 2049,
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, policies: [],
    assets: [A(1, 'Core Equity', 'Equity', 15421737, 0, 0.10, 10, undefined, 0, 4, '2026-04-01', false, '', '', 'annual')]
  };
  d1(ctx());
`, sandbox);
assert.ok(htmlExactExample.includes('Your retirement goal is <b>₹ 5.00 Cr</b>, and your projected corpus is <b>₹ 4.00 Cr</b>.'),
  'Matches ₹5 Cr goal / ₹4 Cr projected example formatting');
assert.ok(htmlExactExample.includes('assuming an expected ROI of <b>10% per annum</b>'),
  'Displays configured 10% per annum ROI clearly');
assert.ok(htmlExactExample.includes(vm.runInContext(`f(${expected5c.monthly})`, sandbox) + ' per month</strong> (' + vm.runInContext(`f(${expected5c.annual})`, sandbox) + ' per year)'),
  'Displays dynamically calculated plan-aligned monthly investment and exact 12x annual investment');
const htmlExactRoundTrip = vm.runInContext(`
  S.assets.push(A(2, 'Bridge SIP', 'Equity', 0, 0, 0.10, 10, undefined, ${expected5c.monthly}, 4, '2026-04-01', false, '${nextOpenYm}', '2036-03', 'annual'));
  d1(ctx());
`, sandbox);
assert.ok(!htmlExactRoundTrip.includes('dz-gap-msg') && htmlExactRoundTrip.includes('₹ 0'),
  'Following the dashboard recommendation on 5c reaches ₹5.00 Cr goal with ₹0 gap');

// 5d. Goal met or exceeded on that plan -> message disappears immediately
const htmlMet = vm.runInContext('S.goal = 40000000; d1(ctx())', sandbox);
assert.ok(!htmlMet.includes('dz-gap-msg'), 'Shortfall message is hidden once goal <= projected corpus');

// 5e. Zero initial corpus with monthly SIP (uses retirement/contribution fallback ROI)
const htmlZeroStart = vm.runInContext(`
  S.goal = 50000000;
  S.assets = [A(1, 'Monthly SIP', 'Equity', 0, 0, 0.12, 10, undefined, 25000, 4, '2026-04-01', false, '2026-04', '2036-03', 'monthly')];
  d1(ctx());
`, sandbox);
assert.ok(htmlZeroStart.includes('class="dz-gap-msg"') && htmlZeroStart.includes('12% per annum'),
  'Zero initial balance SIP plan derives expected ROI from retirement/contribution weights');

// 5f. Retirement age equals current age (0 remaining months) -> omits message gracefully
const htmlZeroHorizon = vm.runInContext('S.ret = 48; d1(ctx())', sandbox);
assert.ok(!htmlZeroHorizon.includes('dz-gap-msg'), 'Zero remaining horizon omits shortfall message gracefully');

// 5g. Hindi i18n translation keeps message clean in Hindi mode
const htmlHindi = vm.runInContext(`
  S.ret = 58;
  S.lang = 'hi';
  tr(d1(ctx()), 1);
`, sandbox);
assert.ok(htmlHindi.includes('आपका सेवानिवृत्ति लक्ष्य है') && htmlHindi.includes('प्रति माह') && htmlHindi.includes('प्रति वर्ष'),
  'Hindi localization translates shortfall investment guidance completely');
console.log('  ok   Dashboard d1(c) conditional rendering, reactivity, edge cases, and i18n pass');

// ---------------------------------------------------------------------------
// 6. Desktop & Mobile CSS Contracts
// ---------------------------------------------------------------------------
assert.ok(dashCss.includes('#dsh .dz-gap-msg{') && dashCss.includes('#dsh .dz-gap-msg .dz-gap-hi{') &&
  dashCss.includes('font-variant-numeric:tabular-nums'),
'dashboard.css defines accessible styling and tabular numerals for .dz-gap-msg and .dz-gap-hi');
assert.ok(fitCss.includes('html body #dsh .dz-gap-msg{') &&
  fitCss.includes('@media (max-height:820px) and (min-width:861px)') &&
  fitCss.includes('@media (max-width:860px)'),
'dashboard-fit.css adapts .dz-gap-msg for compact desktop and mobile viewports');
console.log('  ok   Desktop and mobile CSS contracts verified');

// ---------------------------------------------------------------------------
// 7. DEF-01 End-to-End Calculation Verification (QA Test Parts 1-5 + Matrix)
// ---------------------------------------------------------------------------
const RealDate = sandbox.Date;
class Dec2026Date extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(2026, 11, 26, 12, 0, 0);
    else super(...args);
  }
  static now() { return new RealDate(2026, 11, 26, 12, 0, 0).getTime(); }
}
sandbox.Date = Dec2026Date;
try {
  // Part 1 & Part 2: Client QA Test, Age 50, Retire 60, Goal ₹5 Cr, Base holding ₹10L @ 8%
  const part3Html = vm.runInContext(`
    S = {
      v: 2, cats: [], lang: 'en', theme: 'light', palette: 'yellow',
      members: [MB(1, 'QA Test', 'Self', 50)],
      ret: 60, hor: 6, retP: 60, goal: 50000000, link: false, start: 2026, end: 2049,
      grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, policies: [],
      assets: [A(1, 'Base', 'Equity', 1000000, 0, 0.08, 0, undefined, 0, 4, '2026-04-01')]
    };
    d1(ctx());
  `, sandbox);
  const adviceMatch = /<strong class="dz-gap-hi">₹\s*([\d,]+)\s+per month<\/strong>/.exec(part3Html);
  assert.ok(adviceMatch, 'Part 3 renders exact recommended monthly investment');
  const advisedMonthly = Number(adviceMatch[1].replace(/,/g, ''));
  assert.strictEqual(advisedMonthly, 306974,
    'DEF-01 advised monthly amount reflects 111 remaining months (Jan 2027..Mar 2036) with annual holding compounding');
  assert.ok(part3Html.includes('from <b>Jan 2027</b> to <b>Mar 2036</b> (111 monthly deposits, annual compounding).'),
    'Part 3 displays the exact assumed schedule window, deposit count, and compounding mode');

  // Part 4: Add SIP holding: Current 0, 8% ROI, Monthly Addition = advisedMonthly, Jan 2027..Mar 2036
  const depositCount = vm.runInContext(`
    const sip = A(2, 'SIP', 'Equity', 0, 0, 0.08, yrsOf({ madd: ${advisedMonthly}, add: 0, mto: '2036-03', yto: '' }, S), undefined, ${advisedMonthly}, 4, '2026-04-01', false, '2027-01', '2036-03');
    S.assets.push(sip);
    let cm = 0;
    for (let a = 2; a <= S.end - S.start + 1; a++) {
      const k = fyInfo(sip, S, a);
      if (k.act) cm += k.n;
    }
    cm;
  `, sandbox);
  assert.strictEqual(depositCount, 111, 'Part 4 SIP holding counts exactly 111 monthly deposits from Jan 2027 to Mar 2036');

  // Part 5: Check Dashboard projected corpus, gap, readiness, and disappearance of shortfall message
  const part5 = vm.runInContext(`
    const c = ctx();
    ({ proj: c.rr.tot, goal: c.G, gap: Math.max(0, c.G - c.rr.tot), d1Html: d1(c), d3Html: d3(c) });
  `, sandbox);
  assert.ok(part5.proj >= 50000000 && part5.proj <= 50050000,
    `Part 5 projected corpus reaches ~₹5.00 Cr (got ${part5.proj})`);
  assert.strictEqual(part5.gap, 0, 'Part 5 corpus gap drops to ₹0');
  assert.ok(!part5.d1Html.includes('dz-gap-msg'), 'Part 5 shortfall message disappears once advice is followed');
  assert.ok(part5.d1Html.includes('On Track') && part5.d1Html.includes('₹ 0') && part5.d3Html.includes('₹ 5.00 Cr'),
    'Part 5 Dashboard KPIs show On Track, ₹ 0 gap, and ₹ 5.00 Cr projected corpus');

  // Matrix check across ROIs (0%, 6%, 8%, 12%), compounding modes, and horizons
  const matrixCases = [
    { start: 2026, age: 40, ret: 60, goal: 80000000, init: 2000000, roi: 0.12, cmp: 'annual' },
    { start: 2026, age: 50, ret: 60, goal: 50000000, init: 1000000, roi: 0.08, cmp: 'monthly' },
    { start: 2026, age: 50, ret: 60, goal: 50000000, init: 1000000, roi: 0.08, cmp: 'ppf' },
    { start: 2026, age: 52, ret: 58, goal: 25000000, init: 500000, roi: 0.00, cmp: 'annual' },
    { start: 2027, age: 45, ret: 55, goal: 30000000, init: 1500000, roi: 0.06, cmp: 'annual' }
  ];
  for (const mc of matrixCases) {
    const res = vm.runInContext(`
      (function () {
        S = {
          v: 2, cats: [], lang: 'en', theme: 'light', palette: 'yellow',
          members: [MB(1, 'Matrix', 'Self', ${mc.age})],
          ret: ${mc.ret}, hor: 6, retP: ${mc.ret}, goal: ${mc.goal}, link: false, start: ${mc.start}, end: ${mc.start + 30},
          grat: { basic: 0, svc: 0, rem: 0, cap: 0 }, policies: [],
          assets: [A(1, 'Init', 'Equity', ${mc.init}, 0, ${mc.roi}, 0, undefined, 0, 4, '${mc.start}-04-01')]
        };
        const cBefore = ctx();
        const htmlBefore = d1(cBefore);
        const m = /<strong class="dz-gap-hi">₹\\s*([\\d,]+)\\s+per month<\\/strong>/.exec(htmlBefore);
        if (!m) return { ok: false, reason: 'missing advice' };
        const amt = Number(m[1].replace(/,/g, ''));
        const fIx = Math.max(${mc.start} * 12 + 3, 2027 * 12 + 0);
        const fromYm = Math.floor(fIx / 12) + '-' + String((fIx % 12) + 1).padStart(2, '0');
        const toYm = (${mc.start} + ${mc.ret - mc.age}) + '-03';
        S.assets.push(A(2, 'Follow', 'Equity', 0, 0, ${mc.roi}, yrsOf({ madd: amt, add: 0, mto: toYm, yto: '' }, S), undefined, amt, 4, '${mc.start}-04-01', ${mc.cmp === 'ppf'}, fromYm, toYm, '${mc.cmp}'));
        const cAfter = ctx();
        const htmlAfter = d1(cAfter);
        return { ok: cAfter.rr.tot >= ${mc.goal} && !htmlAfter.includes('dz-gap-msg'), tot: cAfter.rr.tot, amt };
      })();
    `, sandbox);
    assert.ok(res.ok, `Matrix ${JSON.stringify(mc)} reaches goal when following advice (tot=${res.tot}, amt=${res.amt})`);
  }
  console.log(`  ok   DEF-01 E2E flow passed: Part 3 advised ₹${advisedMonthly}/mo (111 deposits) -> Part 5 projected ₹${part5.proj} (gap ₹${part5.gap})`);
} finally {
  sandbox.Date = RealDate;
}


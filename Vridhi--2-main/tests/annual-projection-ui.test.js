#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const html = read('index.html');
const css = read('modules/reports/annual-projection.css');
const js = read('modules/reports/annual-projection.js');
const appJs = read('modules/app-core/app.js');
const helpersJs = read('modules/reports/annual-helpers.js');
const navCss = read('modules/nav-sidebar/nav-sidebar.css');
const rpUiJs = ['ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js', 'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'].map(f => read('modules/retirement-planner/' + f)).join('\n');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  PASS:', name);
}

console.log('Running Annual Portfolio Projection UI tests...');

test('annual-projection.css has balanced braces and safe media-query yield to custom table colors', () => {
  const opens = (css.match(/\{/g) || []).length;
  const closes = (css.match(/\}/g) || []).length;
  assert.strictEqual(opens, closes, `Unbalanced braces: ${opens} vs ${closes}`);
  assert.ok(css.includes('html:not([data-utcol="custom"])'), 'Table theme rules yield when custom Table Colour is active');
  assert.ok(css.includes('@media (max-width: 768px)'), 'Defines responsive <= 768px mobile layout');
});

test('index.html wires annual-projection.js after annual-helpers.js and annual-projection.css before report-maximize.css', () => {
  const iHelpers = html.indexOf('modules/reports/annual-helpers.js?v=');
  const iProjJs = html.indexOf('modules/reports/annual-projection.js?v=');
  const iFinCss = html.indexOf('modules/reports/financial-statement.css?v=1');
  const iProjCss = html.indexOf('modules/reports/annual-projection.css?v=');
  const iMaxCss = html.indexOf('modules/report-maximize/report-maximize.css?v=');

  assert.ok(iHelpers > -1 && iProjJs > iHelpers, 'annual-projection.js loads after annual-helpers.js');
  assert.ok(iProjCss > iFinCss && iProjCss < iMaxCss, 'annual-projection.css loads after financial-statement.css and before report-maximize.css');
});

test('app.js, helpers, sidebar CSS, and fhpBar integrate cleanly without breaking other views', () => {
  assert.ok(appJs.includes('if(!MV&&!IV&&window.repAnnualPage)return window.repAnnualPage();'), 'rep() delegates only Annual view to repAnnualPage');
  assert.ok(appJs.includes('function repRows(){'), 'repRows() remains intact for Monthly/Interest/holding-report popup');
  ['[data-aph-cols]', '[data-aph-years]', '[data-aph-jump]', '[data-ap-max]', '[data-ap-pdf]', '[data-ap-csv]', '[data-ap-mob-details]', '[data-ap-mob-jump]', '[data-ap-chip]'].forEach(sel => {
    assert.ok(appJs.includes(sel), `Read-only allowlist includes ${sel}`);
  });
  assert.ok(helpersJs.includes("m.querySelector('.ap-controls')") && helpersJs.includes('vrSyncAnnualProjection'), 'annual-helpers avoids duplicate toolbar and notifies annual-projection sync');
  assert.ok(navCss.includes('body:has(.ap-head) header.hd'), 'nav-sidebar hides duplicate desktop header when .ap-head is rendered');
  assert.ok(rpUiJs.includes('#m .ap-head'), 'fhpBar hides redundant client switcher when .ap-head is active');
});

test('repAnnualPage() dynamically renders desktop dashboard and mobile milestone cards from calc(S)', () => {
  const S = {
    start: 2026,
    end: 2032,
    ret: 52,
    goal: 40000000,
    members: [
      { id: 1, name: 'Asha', role: 'Self', age: 48 },
      { id: 2, name: 'Riya', role: 'Child', age: 16 }
    ],
    assets: [
      { id: 101, name: 'Equity Fund', cat: 'Equity', value: 15000000, add: 600000, madd: 0, ret: 0.11, yrs: 4 },
      { id: 102, name: 'PPF Account', cat: 'Retirement', value: 10000000, add: 150000, madd: 0, ret: 0.071, yrs: 4 }
    ]
  };
  const D = {
    ri: 4,
    incT: 3200000,
    payRet: 0,
    rows: [
      { a: 1, year: 2026, age: [48, 16], st: ['', 'Class 12'], v: [15000000, 10000000], tot: 25000000, add: 0, chg: 0, pay: 0 },
      { a: 2, year: 2027, age: [49, 17], st: ['', 'College 1'], v: [17250000, 10860000], tot: 28110000, add: 750000, chg: 3110000, pay: 0 },
      { a: 5, year: 2030, age: [52, 20], st: ['', 'College 4'], v: [25500000, 14100000], tot: 39600000, add: 750000, chg: 4100000, pay: 0 },
      { a: 7, year: 2032, age: [54, 22], st: ['', 'Career'], v: [31400000, 16180000], tot: 47580000, add: 0, chg: 4400000, pay: 0 }
    ]
  };
  D.ri = 2; // index 2 is 2030 retirement row in this fixture

  const sandbox = {
    window: {},
    document: { addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    S,
    UI: { tab: 'Reports', rv: 'year', rq: '', rk: 'a', rd: 1, sel: null },
    calc: () => D,
    repSel: () => ({ all: true, min: false, none: false, idx: [0, 1] }),
    addInfo: () => ({ next: 750000, last: 2029, tot: 2250000 }),
    depShow: a => (a > 1 && a <= 3 ? 750000 : 0),
    allMat: () => false,
    fyl: y => `FY ${y - 1}-${String(y).slice(-2)}`,
    f: n => '₹ ' + Math.round(n).toLocaleString('en-IN'),
    cr: n => Math.abs(n) >= 1e7 ? `₹ ${(n / 1e7).toFixed(2)} Cr` : `₹ ${(n / 1e5).toFixed(2)} L`,
    hin: () => '',
    rowRoiTxt: () => '9.44%',
    polTiVal: i => i || 0,
    esc: s => String(s),
    escn: s => String(s),
    RCOLS: { annualMonthlyIncome: (i, p) => ((i || 0) + (p || 0)) / 12 },
    VRPolicy: { hasPayouts: () => false },
    repRows: () => '<table class="rt"><tr><th>As on</th></tr><tr data-r="1"><td>1 Apr 2026</td></tr></table>',
    rsDrops: () => '<div class="msds"><div class="msd" data-msd="cls"><button class="msd-b"><b>All asset classes</b><svg></svg></button></div><div class="msd" data-msd="hold"><button class="msd-b"><b>All holdings</b><svg></svg></button></div><div class="msd" data-msd="cols"><button class="msd-b"><b>All columns</b><svg class="old"></svg></button></div></div>',
    gppDashClient: () => '<button id="gpp-sel" type="button">Asha</button>',
    rptInfo: t => `<span class="rpi" title="${t}">i</span>`,
    rptCsv: id => `<button type="button" id="${id}">CSV</button>`
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox, { filename: 'annual-projection.js' });

  const out = sandbox.repAnnualPage();
  assert.ok(out.includes('class="ap-wrap"'), 'Wraps report in .ap-wrap');
  assert.ok(!out.includes('id="gpp-sel"') && !out.includes('ap-head-client'), 'Does not render Client dropdown in .ap-head');
  assert.ok(!out.includes('ap-head-av') && !out.includes('Settings &amp; Preferences') && !out.includes('Settings & Preferences') && !out.includes('data-go="Settings"'), 'Does not render Settings icon button in .ap-head');
  assert.ok(out.includes('class="ap-brand"') && out.includes('class="ap-horizon-pill"') && out.includes('class="ap-head-acts"') && out.includes('data-ap-max'), 'Keeps brand, horizon pill, and remaining action controls in .ap-head');
  assert.ok(!out.includes('ap-kpis-host') && !out.includes('class="ap-kpis"') && !out.includes('class="ap-kpi '), 'Does not render desktop KPI grid host');
  assert.ok(!out.includes('Current Baseline') && !out.includes('Retirement Goal') && !out.includes('Long-Term Horizon') && !out.includes('</span>Yearly Inflow<'), 'Does not render removed KPI cards');
  assert.ok(out.includes('Jump to retirement (2030)'), 'Labels Jump button with live retirement year');
  assert.ok(out.includes('All holdings (2)'), 'Displays dynamic holding count inside Holdings filter');
  assert.ok(out.includes('Default columns') && out.includes('class="ap-cols-ic"'), 'Replaces Columns icon with 3-column grid SVG and Default columns label');
  assert.ok(out.includes('class="ap-fz-wrap"') && out.includes('id="rsf" class="ap-sr-ctrl"') && out.includes('class="ap-fz-lock"'), 'Hosts hidden #rsf/#rsd inside .ap-fz-wrap for #fzs freeze pill');
  assert.ok(out.includes('Values in <b>₹ Lakhs</b> (individual holdings) &amp; <b>₹ Full Currency</b> (Totals)'), 'Bolds unit labels in .ap-tbl-hd');
  assert.ok(out.includes('data-rpx') && out.includes('Annual Portfolio Projection') && out.includes('id="csv"'), 'Exposes data-rpx header and #csv trigger for report-maximize and PDF export');
  assert.ok(css.includes('.ap-tbl-hd :is(#csv, #rp-max, #rp-pdf)'), 'Visually hides redundant inline icons in .ap-tbl-hd while keeping programmatic triggers');
  assert.ok(out.includes('id="milestone-retirement"'), 'Renders featured mobile retirement milestone card');
  assert.ok(out.includes('All Projections') && out.includes('Holdings Breakdown') && out.includes('Cashflow & Payouts') && out.includes('Family Ages'), 'Renders mobile filter chips');
  assert.ok(out.includes('data-ap-csv') && out.includes('data-ap-pdf'), 'Renders export CSV and PDF triggers');
});

test('GP-H04: subset SIP yearly interest in mobile cards and retirement KPI matches repSelCSV() and intCalc() within ₹1', () => {
  const engineJs = read('modules/portfolio-calculations/engine.js');
  const selJs = read('modules/reports/report-selection.js');
  const intJs = read('modules/reports/interest-income.js');
  const sipState = {
    start: 2026,
    end: 2029,
    ret: 41,
    goal: 1000000,
    members: [{ id: 1, name: 'Asha', role: 'Self', age: 40 }],
    assets: [
      { id: 1, name: 'Monthly SIP', cat: 'Equity', value: 100000, add: 0, madd: 10000, amon: 4, ret: 0.12, yrs: 4, cmp: 'monthly', kind: 'monthly', edate: '', mfrom: '2026-04', mto: '2029-03', yfrom: '', yto: '' },
      { id: 2, name: 'Bank Cash', cat: 'Cash', value: 500000, add: 0, madd: 0, amon: 4, ret: 0.04, yrs: 4, cmp: 'annual', kind: 'yearly', edate: '', mfrom: '', mto: '', yfrom: '', yto: '' }
    ]
  };
  const sipSandbox = {
    window: {},
    document: { addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    S: sipState,
    UI: { tab: 'Reports', rv: 'year', rq: '', rk: 'a', rd: 1, sel: null, rsel: ['1'] },
    CATS: ['Equity', 'Cash'],
    COL: ['#2563eb', '#16a34a'],
    VRPolicy: { applyToRows() {}, hasPayouts: () => false },
    RCOLS: { annualMonthlyIncome: (i, p, am) => (am ? null : ((i || 0) + (p || 0)) / 12) },
    fyl: y => `FY ${y - 1}-${String(y).slice(-2)}`,
    f: n => String(Math.round(n)),
    rf: n => String(Math.round(n)),
    cr: n => `₹ ${Math.round(n).toLocaleString('en-IN')}`,
    hin: () => '',
    rowRoiTxt: () => '',
    polTiVal: i => i || 0,
    esc: s => String(s),
    escn: s => String(s),
    repRows: () => '<table class="rt"></table>',
    rsDrops: () => '',
    rptInfo: () => '',
    rptCsv: id => `<button type="button" id="${id}">CSV</button>`,
    Math, Object, Array, String, Number, Date, JSON, Float64Array, Int32Array
  };
  sipSandbox.window = sipSandbox;
  vm.createContext(sipSandbox);
  vm.runInContext(engineJs, sipSandbox, { filename: 'engine.js' });
  sipSandbox.fyInfo = sipSandbox.VRCalcCore.fyInfo;
  sipSandbox.matOf = sipSandbox.VRCalcCore.matOf;
  sipSandbox.calc = s => sipSandbox.VRCalcCore.calculate(s, { stage: () => '', policy: sipSandbox.VRPolicy, yearsOf: sipSandbox.VRCalcCore.yrsOf });
  sipSandbox.allMat = () => false;
  sipSandbox.matDone = () => false;
  sipSandbox.depShow = () => 0;
  sipSandbox.addInfo = () => ({ next: 120000, last: 2029, tot: 120000 });
  sipSandbox.vrReportCalc = () => {
    if (!sipSandbox.__vrReportCalcCache || sipSandbox.__vrReportCalcCache.state !== sipSandbox.S) {
      sipSandbox.__vrReportCalcCache = { state: sipSandbox.S, value: sipSandbox.calc(sipSandbox.S) };
    }
    return sipSandbox.__vrReportCalcCache.value;
  };
  vm.runInContext(selJs, sipSandbox, { filename: 'report-selection.js' });
  vm.runInContext(intJs, sipSandbox, { filename: 'interest-income.js' });
  vm.runInContext(js, sipSandbox, { filename: 'annual-projection.js' });

  const idRows = sipSandbox.intData().rows;
  const intRow1 = sipSandbox.intCalc(idRows[0], [0]).intr;
  const csvLines = sipSandbox.repSelCSV().trim().split('\n');
  const csvRow2Cols = csvLines[2].split(',');
  // S.No, As on, Monthly SIP, Year end balance, Blended ROI %, Amount deposited, Interest earned, Monthly income
  const csvYear2Int = Number(csvRow2Cols[6]);
  assert.ok(Math.abs(intRow1 - csvYear2Int) <= 1, `intCalc (${intRow1}) matches repSelCSV (${csvYear2Int})`);

  const out = sipSandbox.repAnnualPage();
  const retCardMatch = out.match(/id="milestone-retirement"[\s\S]*?Yearly Income<\/span><b>([^<]+)<\/b>/);
  assert.ok(retCardMatch, 'Retirement milestone card renders Yearly Income');
  const cardYear2Int = Number(retCardMatch[1].replace(/[^0-9-]/g, ''));
  const cardYear2SubMatch = out.match(/id="milestone-retirement"[\s\S]*?class="ap-mc-ks">([^<]+)\/ yr<\/div>/);
  assert.ok(cardYear2SubMatch, 'Retirement milestone card KPI subtitle renders yearly interest');
  const cardKpiInt = Number(cardYear2SubMatch[1].replace(/[^0-9-]/g, ''));

  assert.ok(Math.abs(cardYear2Int - intRow1) <= 1, `Mobile Yearly Income (${cardYear2Int}) matches intCalc (${intRow1}) within ₹1`);
  assert.ok(Math.abs(cardKpiInt - csvYear2Int) <= 1, `Mobile retirement KPI (${cardKpiInt}) matches repSelCSV (${csvYear2Int}) within ₹1`);
  const approxOverstated = Math.round(sipSandbox.vrReportCalc().rows[1].v[0] * 0.12 / 1.12);
  assert.ok(Math.abs(cardYear2Int - approxOverstated) > 1000, `Exact SIP interest (${cardYear2Int}) avoids overstated ROI approximation (${approxOverstated})`);
});

test('GP-M05: repAnnualPage() invalidates cache on holding rename, category, language, and RCOLS changes, and vrClearFilterRrCache clears sav', () => {
  const selJs = read('modules/reports/report-selection.js');
  assert.ok(selJs.includes('delete __vrFilterRrLru.sav'), 'vrClearFilterRrCache clears __vrFilterRrLru.sav');

  let rcolSig = 'default';
  const S = {
    start: 2026,
    end: 2029,
    ret: 42,
    goal: 1000000,
    lang: 'en',
    members: [{ id: 1, name: 'Asha', role: 'Self', age: 40 }],
    assets: [{ id: 1, name: 'Alpha Fund', cat: 'Equity', value: 100000, add: 0, madd: 0, ret: 0.1, yrs: 4 }]
  };
  const D = {
    ri: 1, incT: 10000, payRet: 0,
    rows: [
      { a: 1, year: 2026, age: [40], st: [''], v: [100000], tot: 100000, add: 0, chg: 0, pay: 0 },
      { a: 2, year: 2027, age: [41], st: [''], v: [110000], tot: 110000, add: 0, chg: 10000, pay: 0 }
    ]
  };
  let repRowsCalls = 0;
  const sandbox = {
    window: {},
    innerWidth: 1280,
    document: { addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    S,
    UI: { tab: 'Reports', rv: 'year', rq: '', rk: 'a', rd: 1, sel: null },
    vrStateSig: () => 'constant-math-sig',
    calc: () => D,
    vrReportCalc: () => D,
    repSel: () => ({ all: true, min: false, none: false, idx: [0] }),
    addInfo: () => ({ next: 0, last: 2027, tot: 0 }),
    depShow: () => 0,
    allMat: () => false,
    fyl: y => `FY ${y - 1}-${String(y).slice(-2)}`,
    f: n => String(n),
    cr: n => '₹ ' + n,
    hin: () => '',
    rowRoiTxt: () => '10%',
    polTiVal: i => i || 0,
    esc: s => String(s),
    escn: s => String(s),
    RCOLS: { sig: () => rcolSig, annualMonthlyIncome: i => (i || 0) / 12 },
    VRPolicy: { hasPayouts: () => false },
    repRows: () => { repRowsCalls++; return `<table class="rt"><tr><th>${S.assets[0].name}|${S.assets[0].cat}|${S.lang}|${rcolSig}</th></tr></table>`; },
    rsDrops: () => '',
    rptInfo: () => '',
    rptCsv: id => `<button id="${id}"></button>`
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox, { filename: 'annual-projection.js' });

  const h1 = sandbox.repAnnualPage();
  assert.ok(h1.includes('Alpha Fund|Equity|en|default'));
  assert.strictEqual(repRowsCalls, 1);
  // Same inputs hit cache
  assert.strictEqual(sandbox.repAnnualPage(), h1);
  assert.strictEqual(repRowsCalls, 1);
  // Rename invalidates cache even when vrStateSig is unchanged
  S.assets[0].name = 'Beta Fund';
  const h2 = sandbox.repAnnualPage();
  assert.ok(h2.includes('Beta Fund|Equity|en|default'));
  assert.strictEqual(repRowsCalls, 2);
  // Category change invalidates cache
  S.assets[0].cat = 'Debt';
  const h3 = sandbox.repAnnualPage();
  assert.ok(h3.includes('Beta Fund|Debt|en|default'));
  assert.strictEqual(repRowsCalls, 3);
  // Language change invalidates cache
  S.lang = 'hi';
  const h4 = sandbox.repAnnualPage();
  assert.ok(h4.includes('Beta Fund|Debt|hi|default'));
  assert.strictEqual(repRowsCalls, 4);
  // RCOLS change invalidates cache
  rcolSig = 'hide:age';
  const h5 = sandbox.repAnnualPage();
  assert.ok(h5.includes('Beta Fund|Debt|hi|hide:age'));
  assert.strictEqual(repRowsCalls, 5);
});

test('Option B: intTiles() reports post-retirement FY monthly income aligned with VRCalcCore.holdingAnnualYield', () => {
  const engineJs = read('modules/portfolio-calculations/engine.js');
  const intJs = read('modules/reports/interest-income.js');
  const state = {
    start: 2026, end: 2029, ret: 49,
    members: [{ id: 1, name: 'Safe Plan', role: 'Self', age: 48 }],
    assets: [
      { id: 1, name: 'Monthly Compounded', cat: 'Equity', type: 'fund', value: 10000000, add: 0, madd: 0, amon: 4, ret: 0.12, yrs: 1, cmp: 'monthly', edate: '2026-04-01', mfrom: '', mto: '', yfrom: '', yto: '' }
    ]
  };
  const sandbox = {
    window: {},
    document: { addEventListener() {} },
    S: state,
    UI: { tab: 'Reports', rv: 'int', rq: '', rk: 'a', rd: 1, sel: null },
    CATS: ['Equity'], COL: ['#2563eb'],
    VRPolicy: { applyToRows() {}, hasPayouts: () => false },
    RCOLS: { annualMonthlyIncome: i => (i || 0) / 12 },
    fyl: y => `FY ${y - 1}-${String(y).slice(-2)}`,
    f: n => '₹ ' + Math.round(n),
    rf: n => '₹ ' + Math.round(n),
    hin: () => '',
    esc: s => String(s),
    escn: s => String(s),
    repSel: () => ({ all: true, min: false, none: false, idx: [0] }),
    depShow: () => 0,
    allMat: () => false,
    matDone: () => false,
    Math, Object, Array, String, Number, Date, JSON, Float64Array, Int32Array
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(engineJs, sandbox, { filename: 'engine.js' });
  sandbox.fyInfo = sandbox.VRCalcCore.fyInfo;
  sandbox.matOf = sandbox.VRCalcCore.matOf;
  sandbox.calc = s => sandbox.VRCalcCore.calculate(s, { stage: () => '', policy: sandbox.VRPolicy, yearsOf: sandbox.VRCalcCore.yrsOf });
  sandbox.vrReportCalc = () => sandbox.calc(sandbox.S);
  vm.runInContext(intJs, sandbox, { filename: 'interest-income.js' });

  const D = sandbox.calc(state);
  const htmlTiles = sandbox.intTiles();
  assert.ok(htmlTiles.includes('Post-retirement monthly income (FY 2027-28)'), 'intTiles labels post-retirement FY clearly');
  assert.ok(htmlTiles.includes('Age 49→50 corpus income (matches Dashboard)'), 'intTiles notes Age 49->50 source corpus period matching Dashboard');
  assert.ok(htmlTiles.includes('Retired row (FY 2026-27, Age 49):'), 'intTiles references pre-retirement Retired row figure for reconciliation');
  assert.ok(htmlTiles.includes('₹ ' + Math.round(D.incT / 12)), 'intTiles monthly income matches Dashboard D.incT / 12');
});

test('Safe-plan scenario reconciles transparently across Dashboard d3(), Interest & Income rep()/.rpk, and Annual Projection .ap-recon', () => {
  const engineJs = read('modules/portfolio-calculations/engine.js');
  const intJs = read('modules/reports/interest-income.js');
  const safeState = {
    start: 2026,
    end: 2031,
    ret: 49,
    goal: 20000000,
    members: [{ id: 1, name: 'Safe', role: 'Self', age: 48 }],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    policies: [],
    assets: [{ id: 20, name: 'Safe Corpus', cat: 'Debt', value: 12000000, add: 0, madd: 0, amon: 4, ret: 0.092797, yrs: 0, cmp: 'annual', edate: '2026-04-01' }]
  };
  const fmtRs = n => '₹ ' + Math.round(n).toLocaleString('en-IN');
  const d3Start = appJs.indexOf('function d3(c){');
  const d3End = appJs.indexOf('const runSvg=', d3Start);
  const repStart = appJs.indexOf('function rep(){');
  const repEnd = appJs.indexOf('window.fyl=function', repStart);
  assert.ok(d3Start > -1 && d3End > d3Start && repStart > -1 && repEnd > repStart, 'Found d3() and rep() in app-core/app.js');

  const sandbox = {
    window: {},
    document: { addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    S: safeState,
    UI: { tab: 'Reports', rv: 'int', rq: '', rk: 'a', rd: 1, sel: null },
    CATS: ['Debt'],
    COL: ['#2563eb'],
    VRPolicy: { applyToRows() {}, hasPayouts: () => false },
    RCOLS: { annualMonthlyIncome: (i, p) => ((i || 0) + (p || 0)) / 12 },
    fyl: y => `FY ${y - 1}-${String(y).slice(-2)}`,
    f: fmtRs,
    rf: fmtRs,
    cr: n => Math.abs(n) >= 1e7 ? `₹ ${(n / 1e7).toFixed(2)} Cr` : `₹ ${(n / 1e5).toFixed(2)} L`,
    hin: () => '',
    rowRoiTxt: () => '9.28%',
    polTiVal: i => i || 0,
    esc: s => String(s),
    escn: s => String(s),
    addInfo: () => ({ next: 0, last: 2026, tot: 0, sub: 'No additions', tip: '' }),
    dt: () => 'Apr 2027',
    yrsLeft: () => '1 year left',
    depShow: () => 0,
    allMat: () => false,
    matDone: () => false,
    gpEmpty: () => '',
    repSel: () => ({ all: true, min: false, none: false, idx: [0] }),
    repRows: () => '<table class="rt"></table>',
    vrRrDomKey: () => '',
    __vrRrDomCache: Object.create(null),
    rsDrops: () => '<div class="msds"></div>',
    rptInfo: () => '',
    rptCsv: id => `<button type="button" id="${id}">CSV</button>`,
    Math, Object, Array, String, Number, Date, JSON, Float64Array, Int32Array
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(engineJs, sandbox, { filename: 'engine.js' });
  sandbox.fyInfo = sandbox.VRCalcCore.fyInfo;
  sandbox.matOf = sandbox.VRCalcCore.matOf;
  sandbox.calc = s => sandbox.VRCalcCore.calculate(s, { stage: () => '', policy: sandbox.VRPolicy, yearsOf: sandbox.VRCalcCore.yrsOf });
  sandbox.vrReportCalc = () => sandbox.calc(sandbox.S);
  vm.runInContext(intJs, sandbox, { filename: 'interest-income.js' });
  vm.runInContext(js, sandbox, { filename: 'annual-projection.js' });
  vm.runInContext(appJs.slice(d3Start, d3End), sandbox, { filename: 'app-d3.js' });
  vm.runInContext(appJs.slice(repStart, repEnd), sandbox, { filename: 'app-rep.js' });

  const D = sandbox.calc(safeState);
  const exactPostMo = fmtRs(D.incT / 12);
  const exactPreMo = fmtRs((D.rows[D.ri].chg - D.rows[D.ri].add) / 12);

  // 1. Dashboard d3() displays exact post-retirement rupee amount & period
  const dashHtml = sandbox.d3({ D, rr: D.rows[D.ri], G: safeState.goal, yr: 1 });
  assert.ok(dashHtml.includes(exactPostMo), `Dashboard d3() shows exact post-retirement monthly income ${exactPostMo}`);
  assert.ok(dashHtml.includes('FY 2027-28') && dashHtml.includes('Age 49→50'), 'Dashboard d3() displays FY 2027-28 and Age 49->50 visibly');

  // 2. Interest & Income rep() renders .rpk with exact match AND pre-retirement Retired row note
  const intPageHtml = sandbox.rep();
  assert.ok(intPageHtml.includes('class="rpk"') && intPageHtml.includes(exactPostMo), 'Interest & Income rep() renders .rpk matching Dashboard exact rupees');
  assert.ok(intPageHtml.includes(exactPreMo), 'Interest & Income .rpk notes the pre-retirement Retired row monthly figure');

  // 3. Annual Projection renders .ap-recon with both post-retirement & pre-retirement figures + link
  sandbox.UI.rv = 'year';
  const annHtml = sandbox.repAnnualPage();
  assert.ok(annHtml.includes('id="ap-recon"') && annHtml.includes(exactPostMo), 'Annual Projection displays .ap-recon matching Dashboard exact rupees');
  assert.ok(annHtml.includes(exactPreMo) && annHtml.includes('Year ending 1 Apr 2027'), 'Annual Projection .ap-recon shows pre-retirement Retired row figure and period');
  assert.ok(annHtml.includes('data-ap-jump-post="3"'), 'Annual Projection .ap-recon links to the post-retirement 1 Apr 2028 row');
  assert.ok(annHtml.includes('Post-retirement FY 2027-28') && annHtml.includes(exactPostMo), 'Mobile #milestone-retirement card notes post-retirement FY income alongside Retired row KPI');
});

console.log(`All ${passed} Annual Portfolio Projection UI tests passed.`);

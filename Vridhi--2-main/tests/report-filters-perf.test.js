'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { performance } = require('perf_hooks');

const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function extractFn(src, sig) {
  const idx = src.indexOf(sig);
  if (idx < 0) throw new Error('Could not find ' + sig);
  let i = src.indexOf('{', idx), depth = 0, inS = false, inD = false, inT = false, esc = false;
  for (; i < src.length; i++) {
    const c = src[i];
    if (esc) { esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (!inD && !inT && c === "'") inS = !inS;
    else if (!inS && !inT && c === '"') inD = !inD;
    else if (!inS && !inD && c === '`') inT = !inT;
    else if (!inS && !inD && !inT) {
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return src.slice(idx, i + 1); }
    }
  }
  throw new Error('Unclosed function ' + sig);
}

function make60x60State() {
  const cats = ['Equity', 'PF/PPF/SUK', 'Fixed Deposit', 'Gold', 'Bonds'];
  const cmps = ['annual', 'ppf', 'monthly', 'oa'];
  const assets = [];
  for (let i = 0; i < 60; i++) {
    const cat = cats[i % cats.length];
    const cmp = cat === 'PF/PPF/SUK' ? 'ppf' : cmps[i % cmps.length];
    assets.push({
      id: 'h' + (i + 1),
      name: 'Holding ' + (i + 1),
      cat,
      value: 250000 + i * 15000,
      add: i % 2 === 0 ? 60000 : 0,
      madd: i % 2 === 1 ? 5000 : 0,
      ret: 0.065 + (i % 7) * 0.01,
      yrs: 60,
      cmp,
      icr: cmp === 'ppf',
      amon: 4
    });
  }
  return {
    start: 2026,
    end: 2086,
    ret: 60,
    retP: 60,
    goal: 150000000,
    lang: 'en',
    members: [
      { id: 'm1', name: 'Self', role: 'Self', age: 30 },
      { id: 'm2', name: 'Spouse', role: 'Spouse', age: 28 },
      { id: 'm3', name: 'Kid', role: 'Child', age: 3 }
    ],
    grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
    cats: [],
    hide: [],
    assets,
    policies: []
  };
}

function buildFullHarness() {
  const S = make60x60State();
  const UI = { tab: 'Reports', rv: 'month', rq: '', rk: 'a', rd: 1, sel: null, rsel: null, rcl: null, msd: 'hold', age: 60 };
  const listeners = { click: [], change: [], keydown: [] };
  const rafQueue = [];
  let nextRaf = 1;

  // Minimal fake DOM supporting detach/attach + dataset + classList for filter DOM cache tests
  function makeClassList(initial) {
    const set = new Set((initial || '').split(/\s+/).filter(Boolean));
    return {
      contains: c => set.has(c),
      add: (...cs) => cs.forEach(c => set.add(c)),
      remove: (...cs) => cs.forEach(c => set.delete(c)),
      toggle: (c, f) => {
        const next = f === undefined ? !set.has(c) : !!f;
        if (next) set.add(c); else set.delete(c);
        return next;
      }
    };
  }
  function makeEl(tag, id, cls) {
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: id || '',
      dataset: {},
      children: [],
      parentNode: null,
      classList: makeClassList(cls || ''),
      attrs: {},
      _innerHTML: '',
      get firstChild() { return this.children[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      appendChild(ch) { ch.parentNode = this; this.children.push(ch); return ch; },
      removeChild(ch) {
        const ix = this.children.indexOf(ch);
        if (ix >= 0) this.children.splice(ix, 1);
        ch.parentNode = null;
        return ch;
      },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getElementsByClassName(c) {
        const out = [];
        function walk(n) {
          if (n.classList && n.classList.contains(c)) out.push(n);
          if (n.children) for (const k of n.children) walk(k);
        }
        for (const k of this.children) walk(k);
        return out;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      focus: () => {}
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return el._innerHTML; },
      set(v) {
        el._innerHTML = String(v || '');
        el.children = [];
        if (el._innerHTML.includes('<table')) {
          const tbl = makeEl('TABLE', '', el._innerHTML.includes('rt rs') ? 'rt rs' : 'rt');
          tbl.rows = [{ cells: [] }];
          const mRows = el._innerHTML.match(/data-r="\d+"/g) || [];
          for (let i = 0; i < mRows.length; i++) {
            const tr = makeEl('TR', '', '');
            tr.dataset.r = mRows[i].slice(8, -1);
            tbl.rows.push(tr);
            tbl.appendChild(tr);
          }
          el.appendChild(tbl);
        }
      }
    });
    return el;
  }

  const rrEl = makeEl('DIV', 'rr', 'mw');
  const mEl = makeEl('DIV', 'm', '');
  const holdBtnLbl = { textContent: 'All holdings' };
  const clsBtnLbl = { textContent: 'All asset classes' };
  const holdCbs = S.assets.map(a => ({ dataset: { rh: a.id }, checked: true }));
  const clsCbs = ['Equity', 'PF/PPF/SUK', 'Fixed Deposit', 'Gold', 'Bonds'].map(c => ({ dataset: { rcls: c }, checked: true }));
  const holdDd = { dataset: { msd: 'hold' }, querySelector: s => s === '.msd-b b' ? holdBtnLbl : s === '.msd-p' ? { hidden: false } : s === '.msd-b' ? { setAttribute() {}, getAttribute: () => 'true' } : null, querySelectorAll: s => s === 'input[data-rh]' ? holdCbs : [] };
  const clsDd = { dataset: { msd: 'cls' }, querySelector: s => s === '.msd-b b' ? clsBtnLbl : s === '.msd-p' ? { hidden: true } : s === '.msd-b' ? { setAttribute() {}, getAttribute: () => 'false' } : null, querySelectorAll: s => s === 'input[data-rcls]' ? clsCbs : [] };
  const apWrapObj = {
    className: 'ap-wrap',
    querySelector: s => {
      if (s === '.msd[data-msd="cls"] .msd-b b') return clsBtnLbl;
      if (s === '.msd[data-msd="hold"] .msd-b b') return holdBtnLbl;
      if (s === '.msd[data-msd="cls"]') return clsDd;
      if (s === '.msd[data-msd="hold"]') return holdDd;
      if (s === '#rr') return rrEl;
      return null;
    },
    querySelectorAll: s => s === 'input[data-rcls]' ? clsCbs : s === 'input[data-rh]' ? holdCbs : []
  };
  let apWrapActive = null;

  let fullRenderCalls = 0;
  let rcolsApplyCalls = 0;
  const stored = new Map();

  const sandbox = {
    console, Math, Number, String, Array, Object, Date, JSON, RegExp, Intl,
    Float64Array, Int32Array, Map, Set, Boolean, parseInt, parseFloat, isNaN, isFinite,
    S, UI, innerWidth: 1440,
    CATS: ['Equity', 'PF/PPF/SUK', 'Fixed Deposit', 'Gold', 'Bonds'],
    CC: {}, COL: ['#111'],
    MNL: ['January','February','March','April','May','June','July','August','September','October','November','December'],
    MSN: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    escn: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    fyl: y => `FY ${y - 1}-${String(y).slice(-2)}`,
    sh: s => s || '—',
    pc: n => n == null ? '—' : (n * 100).toFixed(2) + '%',
    cr: n => '₹ ' + (n / 1e7).toFixed(2) + ' Cr',
    tr: s => s,
    stage: (a, r) => r === 'Child' ? (a < 18 ? 'School' : 'College') : '—',
    VRPolicy: { hasPayouts: () => false, forState: () => [], applyToRows: () => {}, monthPayout: () => 0, payoutForYear: () => 0 },
    MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
    localStorage: { getItem: k => stored.get(k) || null, setItem: (k, v) => stored.set(k, v) },
    requestAnimationFrame: fn => { const id = nextRaf++; rafQueue.push({ id, fn }); return id; },
    cancelAnimationFrame: id => { const i = rafQueue.findIndex(x => x.id === id); if (i >= 0) rafQueue.splice(i, 1); },
    render: () => { fullRenderCalls++; },
    document: {
      activeElement: null,
      addEventListener: (ev, fn) => { if (listeners[ev]) listeners[ev].push(fn); },
      getElementById: id => id === 'rr' ? rrEl : id === 'm' ? mEl : null,
      querySelector: sel => {
        if (sel === '#m .ap-wrap') return apWrapActive;
        if (sel === '.msd[data-msd="hold"]') return holdDd;
        if (sel === '.msd[data-msd="cls"]') return clsDd;
        return null;
      },
      querySelectorAll: sel => sel === '.msd' ? [clsDd, holdDd] : []
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);

  const I = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const LK = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  sandbox.f = n => n == null ? '—' : '₹ ' + I.format(Math.round(n));
  sandbox.rf = n => n == null ? '—' : I.format(Math.round(n));
  sandbox.lk = n => n == null ? '—' : LK.format(n / 1e5);

  const engSrc = read('modules/portfolio-calculations/engine.js');
  const appSrc = read('modules/app-core/app.js');
  const selSrc = read('modules/reports/report-selection.js');
  const mpSrc = read('modules/reports/monthly-projection.js');
  const rcSrc = read('modules/report-columns/report-columns.js');
  const rfSrc = read('modules/report-filters/report-filters.js');
  const apSrc = read('modules/reports/annual-projection.js');

  vm.runInContext(engSrc, sandbox);
  vm.runInContext(`
    var gratAt = (st, k) => window.VRCalcCore.gratuity(st, k);
    var fyInfo = (x, st, a) => window.VRCalcCore.fyInfo(x, st, a);
    var FYM = m => ((m || 4) + 8) % 12;
    var entry = x => window.VRCalcCore.entry(x);
    var matOf = (x, st) => window.VRCalcCore.matOf(x, st);
    var mcm = (s, x, q) => window.VRCalcCore.mcm(s, x, q);
    var calc = st => window.VRCalcCore.calculate(st, { stage: stage, yearsOf: window.VRCalcCore.yrsOf, policy: VRPolicy });
    var rowRoi = (r, mon) => {
      let n = 0, d = 0;
      S.assets.forEach((x, i) => {
        if (x.type === 'gratuity') return;
        const mt = matOf(x, S);
        if (mt && (mon ? r.a > mt.km : r.a > mt.row)) return;
        const v = r.v[i];
        if (v > 0) { n += v * x.ret; d += v; }
      });
      return d > 0 ? n / d : null;
    };
    var rowRoiTxt = (r, mon) => pc(rowRoi(r, mon));
    var rowRoiPct = (r, mon) => { const x = rowRoi(r, mon); return x == null ? '' : (x * 100).toFixed(2); };
  `, sandbox);

  for (const sig of [
    'function hin(',
    'function vrStateSig(',
    'function allMat(',
    'function depShow(',
    'function polTiVal(',
    'function polTiTxt(',
    'function repRows('
  ]) {
    vm.runInContext(extractFn(appSrc, sig), sandbox);
  }
  vm.runInContext(`
    window.vrReportCalc = function(){
      var sig = vrStateSig(S), c = window.__vrReportCalcCache;
      if (c && c.state === S && c.sig === sig) return c.value;
      var value = calc(S);
      window.__vrReportCalcCache = { state: S, sig: vrStateSig(S), value: value };
      return value;
    };
    window.repRows = repRows;
  `, sandbox);

  vm.runInContext(rcSrc, sandbox);
  const origApply = sandbox.RCOLS.apply;
  sandbox.RCOLS.apply = function (rootEl, v) { rcolsApplyCalls++; return origApply(rootEl, v); };
  vm.runInContext(selSrc, sandbox);
  vm.runInContext(mpSrc, sandbox);
  vm.runInContext(apSrc, sandbox);
  vm.runInContext(rfSrc, sandbox);

  return {
    S, UI, sandbox, rrEl, holdBtnLbl, clsBtnLbl, holdCbs, clsCbs, listeners, rafQueue,
    setApWrap: on => { apWrapActive = on ? apWrapObj : null; },
    getFullRenderCalls: () => fullRenderCalls,
    getRcolsApplyCalls: () => rcolsApplyCalls,
    fireClick: target => listeners.click.forEach(fn => fn({ target })),
    fireChange: target => listeners.change.forEach(fn => fn({ target })),
    flushRaf: () => {
      const items = rafQueue.splice(0, rafQueue.length);
      items.forEach(x => x.fn());
    }
  };
}

// 1. Test 60x60 Monthly & Annual Filter Operations, Performance & Cache Reuse
(function test60x60FiltersAndCaches() {
  const h = buildFullHarness();
  const { sandbox, UI, rrEl, holdBtnLbl, clsBtnLbl, holdCbs, clsCbs } = h;

  // Cold Monthly render (60 holdings x 720 months = 43,200+ holding cells)
  const t0 = performance.now();
  const mAll1 = sandbox.repMRows();
  const tColdMonth = performance.now() - t0;
  assert(mAll1.includes('<table class="rt">'), 'Cold 60x60 Monthly renders full table');
  rrEl.innerHTML = mAll1;
  rrEl.dataset.vrFdomKey = sandbox.vrFilterDomKey('month');

  // Warm Monthly render (cache hit)
  const t1 = performance.now();
  const mAll2 = sandbox.repMRows();
  const tWarmMonth = performance.now() - t1;
  assert.strictEqual(mAll2, mAll1, 'Warm repMRows() returns exact cached HTML');

  // No-op click on Select all while already ALL selected -> MUST NOT schedule rAF
  h.fireClick({ closest: s => s === '[data-msda]' ? { dataset: { msda: 'hold:all' } } : null });
  assert.strictEqual(h.rafQueue.length, 0, 'Select all when already ALL selected short-circuits with 0 rAF scheduled');

  // Asset class uncheck Equity (leaves 48 holdings -> triggers repMin)
  const t2 = performance.now();
  h.fireChange({ dataset: { rcls: 'Equity' }, checked: false });
  assert.strictEqual(h.rafQueue.length, 1, 'Asset class toggle schedules 1 rAF');
  assert.strictEqual(holdBtnLbl.textContent, '48 of 60 selected', 'Holding dropdown summary updates synchronously');
  assert.strictEqual(clsBtnLbl.textContent, '4 of 5 selected', 'Asset class dropdown summary updates synchronously');
  h.flushRaf();
  const tMonthSubset = performance.now() - t2;
  assert(rrEl.innerHTML.includes('<table class="rt rs">'), 'Monthly subset renders repMin table');
  assert(!rrEl.innerHTML.includes('Holding 1<'), 'Filtered-out Equity Holding 1 is omitted from Monthly subset table');
  assert(rrEl.innerHTML.includes('Holding 2'), 'Kept Holding 2 is included in Monthly subset table');

  // Verify shared cellInner cache populated on md._repCache by repMRows()
  const md = sandbox.monthData();
  assert(md._repCache && Array.isArray(md._repCache.cellInner), 'Monthly md._repCache shares cellInner array');

  // Click Select All -> should restore stashed "All" DOM from vrFilterRrLru instantaneously!
  const t3 = performance.now();
  h.fireClick({ closest: s => s === '[data-msda]' ? { dataset: { msda: 'hold:all' } } : null });
  assert.strictEqual(h.rafQueue.length, 1, 'Select all after subset schedules 1 rAF');
  assert.strictEqual(holdBtnLbl.textContent, 'All holdings', 'Monthly Select all updates label synchronously');
  assert(holdCbs.every(cb => cb.checked === true), 'Every holding checkbox becomes checked synchronously');
  assert(clsCbs.every(cb => cb.checked === true), 'Every class checkbox becomes checked synchronously');
  h.flushRaf();
  const tMonthSelectAllRestore = performance.now() - t3;
  assert.strictEqual(rrEl.children.length, 1, 'Restored All DOM attaches existing <table> node without HTML re-parse');

  // Toggle back to the Equity-unchecked subset -> restores subset DOM node from LRU!
  const t4 = performance.now();
  h.fireChange({ dataset: { rcls: 'Equity' }, checked: false });
  h.flushRaf();
  const tMonthSubsetRestore = performance.now() - t4;
  assert.strictEqual(rrEl.children.length, 1, 'Restored subset DOM attaches existing <table> node cleanly');

  // Single holding filter toggle parity check on Monthly
  h.fireClick({ closest: s => s === '[data-msda]' ? { dataset: { msda: 'hold:none' } } : null });
  h.flushRaf();
  assert(rrEl.innerHTML.includes('Please select at least one investment.'), 'Clear renders empty message');
  // Clicking Clear again is a no-op
  h.fireClick({ closest: s => s === '[data-msda]' ? { dataset: { msda: 'hold:none' } } : null });
  assert.strictEqual(h.rafQueue.length, 0, 'Repeated Clear short-circuits with 0 rAF scheduled');

  // Re-check 2 holdings -> triggers repMin and checks summary totals recalculate dynamically
  h.fireChange({ dataset: { rh: 'h1' }, checked: true });
  h.fireChange({ dataset: { rh: 'h2' }, checked: true });
  assert.strictEqual(h.rafQueue.length, 1, '2 rapid holding checks coalesce into 1 rAF');
  h.flushRaf();
  const m2Html = rrEl.innerHTML;
  const r0 = md.rows[0];
  const expectedTot0 = Math.round(r0.v[0] + r0.v[1]);
  const fmtExpected = sandbox.rf(expectedTot0);
  assert(m2Html.includes(fmtExpected), 'Monthly subset dynamically recalculates Month end balance for selected holdings only');

  // Check Annual Projection (repRows) with 60x60 + All label alignment
  UI.rv = 'year';
  UI.rsel = null;
  UI.rcl = null;
  h.setApWrap(true);
  const t5 = performance.now();
  const yAll1 = sandbox.repRows();
  const tColdYear = performance.now() - t5;
  const t6 = performance.now();
  const yAll2 = sandbox.repRows();
  const tWarmYear = performance.now() - t6;
  assert.strictEqual(yAll2, yAll1, 'Warm Annual repRows() returns cached HTML');
  assert(yAll1.includes('<table class="rt">'), 'Annual repRows() renders exact <table class="rt">');

  // Rapid uncheck + Select all checks label format 'All holdings (60)' when .ap-wrap is active
  h.fireChange({ dataset: { rh: 'h1' }, checked: false });
  assert.strictEqual(holdBtnLbl.textContent, '59 of 60 selected');
  h.fireClick({ closest: s => s === '[data-msda]' ? { dataset: { msda: 'hold:all' } } : null });
  assert.strictEqual(holdBtnLbl.textContent, 'All holdings (60)', 'Annual .ap-wrap uses All holdings (N) label synchronously without flicker');
  h.flushRaf();

  assert.strictEqual(h.getFullRenderCalls(), 0, 'Filter updates never trigger full render()');

  console.log(`PASS: 60x60 benchmarks (ms): coldMonth=${tColdMonth.toFixed(1)}, warmMonth=${tWarmMonth.toFixed(2)}, subsetMonth=${tMonthSubset.toFixed(1)}, selectAllRestore=${tMonthSubsetRestore.toFixed(2)}/${tMonthSelectAllRestore.toFixed(2)}, coldYear=${tColdYear.toFixed(1)}, warmYear=${tWarmYear.toFixed(2)}`);
  assert(tWarmMonth < 5, `Expected warm repMRows < 5ms, got ${tWarmMonth.toFixed(2)}ms`);
  assert(tWarmYear < 5, `Expected warm repRows < 5ms, got ${tWarmYear.toFixed(2)}ms`);
  assert(tMonthSelectAllRestore < 15, `Expected Select all DOM restore < 15ms, got ${tMonthSelectAllRestore.toFixed(2)}ms`);
})();

// 2. Test RCOLS pre-filtering & custom ordering parity (repRows, repMRows, repMin)
(function testRcolsPreOrderingAndFiltering() {
  const h = buildFullHarness();
  const { sandbox, S, UI } = h;

  // Customize report column visibility & order: hide a, chg, hi and move roi before tot
  sandbox.localStorage.setItem('fwt4-cols', JSON.stringify({ year: { a: false, hi: true }, month: { a: false, fy: false, chg: false } }));
  sandbox.localStorage.setItem('fwt4-cols-ord', JSON.stringify({ year: ['roi', 'tot', 'v'], month: ['roi', 'tot', 'v'] }));

  // Reload report-columns to pick up custom settings cleanly
  vm.runInContext(read('modules/report-columns/report-columns.js'), sandbox);

  function extractHeaders(html) {
    const out = [], re = /<button data-rk="([^"]+)">/g;
    let m; while ((m = re.exec(html))) out.push(m[1]);
    return out;
  }

  // Annual all
  UI.rv = 'year';
  UI.rsel = null;
  const yCustom = sandbox.repRows();
  const yCols = extractHeaders(yCustom);
  assert(!yCols.includes('a'), 'Annual pre-filters hidden S.No column');
  assert(yCols.includes('hi'), 'Annual includes enabled hi column');
  assert(yCols.indexOf('roi') < yCols.indexOf('tot') && yCols.indexOf('tot') < yCols.indexOf('v0'), 'Annual pre-orders movable columns according to RCOLS.orderCols');

  // Annual subset (repMin)
  UI.rsel = ['h1', 'h2'];
  const yMinCustom = sandbox.repRows();
  const yMinCols = extractHeaders(yMinCustom);
  assert(!yMinCols.includes('a'), 'Annual repMin pre-filters hidden S.No column');
  assert(yMinCols.indexOf('roi') < yMinCols.indexOf('tot') && yMinCols.indexOf('tot') < yMinCols.indexOf('v0'), 'Annual repMin pre-orders movable columns');

  // Monthly all
  UI.rv = 'month';
  UI.rsel = null;
  const mCustom = sandbox.repMRows();
  const mCols = extractHeaders(mCustom);
  assert(!mCols.includes('a') && !mCols.includes('fy') && !mCols.includes('chg'), 'Monthly pre-filters hidden columns');
  assert(mCols.indexOf('roi') < mCols.indexOf('tot') && mCols.indexOf('tot') < mCols.indexOf('v0'), 'Monthly pre-orders movable columns');

  // Monthly subset (repMin)
  UI.rsel = ['h1', 'h2'];
  const mMinCustom = sandbox.repMRows();
  const mMinCols = extractHeaders(mMinCustom);
  assert(!mMinCols.includes('a'), 'Monthly repMin pre-filters hidden S.No column');
  assert(mMinCols.indexOf('roi') < mMinCols.indexOf('tot') && mMinCols.indexOf('tot') < mMinCols.indexOf('v0'), 'Monthly repMin pre-orders movable columns');

  console.log('PASS: RCOLS pre-filtering and custom ordering verified across repRows, repMRows, and repMin');
})();

// 3. Test ui-pagination O(1) uniform row measurement across 720 rows
(function testUiPaginationFastRowMeasure() {
  const pgSrc = read('modules/ui-pagination/ui-pagination.js');
  let rowHeightReads = 0;
  const rows = [];
  for (let i = 0; i < 720; i++) {
    rows.push({
      tagName: 'TR',
      classList: { contains: () => false, add: () => {}, remove: () => {} },
      cells: [{ tagName: 'TD' }],
      get offsetHeight() { rowHeightReads++; return 26; }
    });
  }
  const tb = {
    tagName: 'TABLE',
    offsetParent: {},
    rows: [{ cells: [{ tagName: 'TH' }], offsetHeight: 34 }].concat(rows),
    offsetHeight: 34 + 720 * 26,
    classList: { contains: () => true }
  };
  const pagerContainer = { insertAdjacentElement: () => {} };
  let scrollH = 19000;
  const mNode = { querySelector: () => null, querySelectorAll: () => [], dataset: {} };
  const sandbox = {
    console, Math, Number, String, Array, Object,
    innerHeight: 900, innerWidth: 1440,
    SET: ['Settings', 'Help', 'Users'],
    localStorage: { getItem: () => 'auto', setItem: () => {} },
    MutationObserver: function () { return { observe() {}, takeRecords() {}, disconnect() {} }; },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    addEventListener: () => {},
    getComputedStyle: () => ({ marginTop: '0', marginBottom: '0' }),
    document: {
      documentElement: { get scrollHeight() { return scrollH; }, dataset: {} },
      getElementById: id => id === 'm' ? mNode : id === 'rr' ? { children: [tb], closest: () => null } : null,
      createElement: () => ({ className: '', dataset: {}, innerHTML: '', querySelectorAll: () => [{}, {}], querySelector: () => ({ textContent: '' }), classList: { contains: () => true } }),
      querySelector: () => null,
      addEventListener: () => {}
    }
  };
  // Instrument fitList directly via VM context by adding a Reports nav match
  sandbox.document.querySelector = sel => sel === 'nav button[aria-current=page]' ? { textContent: 'Reports' } : null;
  const rrWrap = {
    children: [tb],
    closest: () => null,
    insertAdjacentElement: () => { scrollH = 880; }
  };
  sandbox.document.getElementById = id => id === 'm' ? mNode : id === 'rr' ? rrWrap : null;

  vm.createContext(sandbox);
  vm.runInContext(pgSrc, sandbox);
  assert(rowHeightReads <= 10, `Expected <= 10 TR offsetHeight reads across 720 rows (got ${rowHeightReads})`);
  console.log(`PASS: ui-pagination measured 720 rows with only ${rowHeightReads} row offsetHeight reads`);
})();

#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function checkBraces(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  for (let i = 0; i < stripped.length; i++) {
    if (stripped[i] === '{') depth++;
    else if (stripped[i] === '}') depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}

const html = read('index.html');
const rhCss = read('modules/reports/report-header.css');
const rhJs = read('modules/reports/report-header.js');
const apJs = read('modules/reports/annual-projection.js');
const appJs = read('modules/app-core/app.js');
const savJs = read('modules/annual-savings/annual-savings.js');
const vodJs = read('modules/value-on-date/value-on-date.js');
const entJs = read('modules/holding-entry-register/entry-register.js');
const hzJs = read('modules/retirement-planner/ui-horizon.js');
const polJs = read('modules/policy/policy-ui.js');
const stJs = read('modules/stress-test/ui.js');
const vwJs = read('modules/visual-report/visual-report.js');
const rpClientsJs = read('modules/retirement-planner/ui-clients.js');

console.log('Running Standardized Icon-Only Report Header tests...');

// 1. CSS validity & print/responsive guards
assert.ok(checkBraces(rhCss), 'report-header.css braces must be balanced');
assert.ok(rhCss.includes(':root[data-theme="dark"] .ap-brand-mark'), 'Dark theme styling exists');
assert.ok(rhCss.includes('@media print') && rhCss.includes('.ap-head-acts'), 'Print rules hide header action buttons');
assert.ok(rhCss.includes('.ap-head + .card .rph2[data-rpx] :is(#csv, #hzcsv, #savcsv, #entcsv, #rp-max, #rp-pdf)'), 'Legacy inline buttons hidden cleanly when .ap-head is present');
assert.ok(!rhCss.includes('main#m:has(.ap-head) > .ordbar'), 'Removed redundant root-level :has(.ap-head) CSS rule');

// 2. index.html cascade order
const iFs = html.indexOf('modules/reports/financial-statement.css');
const iRhCss = html.indexOf('modules/reports/report-header.css?v=5');
const iApCss = html.indexOf('modules/reports/annual-projection.css');
const iRhJs = html.indexOf('modules/reports/report-header.js?v=1');
const iApJs = html.indexOf('modules/reports/annual-projection.js');
assert.ok(iRhCss > iFs && iRhCss < iApCss, 'report-header.css loads after financial-statement.css and before annual-projection.css');
assert.ok(iRhJs > -1 && iRhJs < iApJs, 'report-header.js loads before annual-projection.js');

// 3. vrReportHeadHTML renders icon-only square buttons & delegates clicks properly
{
  const clicked = [];
  const docListeners = {};
  const els = {
    m: { classList: { contains: () => false } },
    csv: { click: () => clicked.push('csv') },
    'rp-max': { click: () => clicked.push('rp-max') },
    'rp-pdf': { click: () => clicked.push('rp-pdf') }
  };
  const ctx = {
    window: {},
    document: {
      readyState: 'complete',
      getElementById: id => els[id] || null,
      querySelectorAll: () => [],
      addEventListener: (t, fn) => { (docListeners[t] = docListeners[t] || []).push(fn); }
    },
    setTimeout: () => 1,
    MutationObserver: undefined,
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(rhJs, ctx);

  const out = ctx.vrReportHeadHTML({
    title: 'Vriddhi',
    subtitle: 'Monthly Projection',
    pillHtml: 'Horizon: <b>2026 — 2050</b>',
    clientHtml: '<div class="vr-rpt-client"><select id="vr-rpt-gpp-client"></select></div>',
    csvId: 'csv'
  });

  assert.ok(out.includes('class="ap-head"'), 'Renders .ap-head container');
  assert.ok(out.includes('class="ap-brand-mark"'), 'Renders brand mark');
  assert.ok(out.includes('class="ap-horizon-pill"'), 'Renders horizon pill');
  assert.strictEqual((out.match(/id="vr-rpt-gpp-client"/g) || []).length, 1, 'Renders single client dropdown');

  const btnMatches = out.match(/<button[^>]*>[\s\S]*?<\/button>/g) || [];
  assert.strictEqual(btnMatches.length, 3, 'Renders exactly 3 action buttons (CSV, Max, PDF)');
  for (const b of btnMatches) {
    assert.ok(b.includes('ap-hbtn ap-hbtn-sq'), `Button must be icon-only square: ${b}`);
    assert.ok(b.includes('aria-label="') && b.includes('title="'), `Button must have aria-label and title: ${b}`);
    const textOnly = b.replace(/<[^>]+>/g, '').trim();
    assert.strictEqual(textOnly, '', `Button must have NO visible text label, got "${textOnly}"`);
  }

  // Test delegated clicks
  const fire = (attr, val) => {
    const fakeBtn = {
      getAttribute: k => (k === attr ? val : null),
      innerHTML: '<svg></svg>',
      title: 'Export',
      __rhBusy: false
    };
    const ev = {
      preventDefault: () => {},
      target: { closest: sel => (sel === `[${attr}]` ? fakeBtn : null) }
    };
    for (const fn of (docListeners.click || [])) fn(ev);
  };
  fire('data-rh-csv', 'csv');
  fire('data-rh-max', '');
  fire('data-rh-pdf', '');
  assert.deepStrictEqual(clicked, ['csv', 'rp-max', 'rp-pdf'], 'Delegated header clicks forward cleanly to #csv, #rp-max, #rp-pdf');
}

// 4. All target reports wired and contain zero visible text labels on header action buttons
assert.ok(!apJs.includes('<span>Export</span>'), 'Annual Projection removes visible Export label');
assert.ok(apJs.includes('class="ap-hbtn ap-hbtn-sq" data-ap-csv'), 'Annual Projection CSV button is icon-only square');

assert.ok(appJs.includes('window.vrReportHeadHTML'), 'app.js renders shared header for Monthly & Interest reports');
assert.ok(appJs.includes('[data-rh-csv],[data-rh-max],[data-rh-pdf]'), 'app.js allowReadOnlyControl allows shared header buttons');
assert.ok(savJs.includes('window.vrReportHeadHTML'), 'Annual Savings renders shared header');
assert.ok(vodJs.includes('window.vrReportHeadHTML') && vodJs.includes('id="rh-vod-dt"'), 'Value on Date renders shared header with live date pill');
assert.ok(entJs.includes('window.vrReportHeadHTML'), 'Holdings Entry Register renders shared header');
assert.ok(hzJs.includes('window.vrReportHeadHTML'), 'Retirement Planner Year-by-year renders shared header');
assert.ok(polJs.includes('window.vrReportHeadHTML'), 'Policy Reports render shared header');

assert.ok(stJs.includes('st-scen-head ap-head-inline'), 'Stress Test uses shared inline header class');
assert.ok(!stJs.includes('>Reset widths</button>'), 'Stress Test Reset widths button is icon-only');
assert.ok((stJs.match(/ap-hbtn ap-hbtn-sq/g) || []).length >= 8, 'Stress Test Scenarios & Engine buttons are all icon-only square');

assert.ok(!vwJs.includes('<span>Customize charts</span>'), 'Visual Wealth Report removes Customize charts label');
assert.ok(!vwJs.includes('<span>Export PDF</span>'), 'Visual Wealth Report removes Export PDF label');
assert.ok((vwJs.match(/ap-hbtn ap-hbtn-sq/g) || []).length === 3, 'Visual Wealth Report actions are all icon-only square');

assert.ok(rpClientsJs.includes('UI.tab === "Reports" && document.querySelector && document.querySelector("#m .ap-head")'), 'fhpBar hides top bar switcher for all Goal Planner reports displaying .ap-head');

// 5. dashboard-preferences.js keeps .ap-head pinned above .card (never pushed to bottom)
{
  const dpJs = read('modules/dashboard-preferences/dashboard-preferences.js');
  const reorderIife = dpJs.slice(dpJs.indexOf('(function(){'), dpJs.indexOf('})();') + 5);
  assert.ok(reorderIife.includes("cl.includes('ap-head')"), 'dashboard-preferences.js recognizes .ap-head');

  const runOrderTest = (savedOrder, useApWrap) => {
    let lsWrites = 0, qsHeading = 0, inserts = 0, appends = 0, barRemoved = false;
    const mkEl = (cls, id, childApHead) => {
      const classes = cls ? cls.split(/\s+/).filter(Boolean) : [];
      return {
        id: id || '',
        className: cls || '',
        classList: { contains: c => classes.includes(c) },
        querySelector: sel => {
          if (sel === 'h1,h2,h3') qsHeading++;
          if (sel === ':scope>.ap-head' && childApHead) return childApHead;
          return null;
        },
        remove() {
          const i = children.indexOf(this);
          if (i >= 0) children.splice(i, 1);
          barRemoved = true;
        }
      };
    };
    const bar = mkEl('ordbar');
    const apHead = mkEl('ap-head');
    const topEl = useApWrap ? mkEl('ap-wrap', '', apHead) : apHead;
    const card = mkEl('card mp-card');
    const nav = mkEl('rp2-nav rp2-nav3');
    const children = useApWrap ? [bar, topEl, nav] : [topEl, card, nav];
    const mEl = {
      children,
      firstChild: children[0],
      querySelector: sel => (sel === ':scope>.ordbar' ? children.find(c => c.classList.contains('ordbar')) || null : null),
      insertBefore(el, ref) {
        inserts++;
        const i = children.indexOf(ref);
        if (i >= 0) children.splice(i, 0, el);
        else children.unshift(el);
        this.firstChild = children[0];
      },
      appendChild(el) {
        appends++;
        const i = children.indexOf(el);
        if (i >= 0) children.splice(i, 1);
        children.push(el);
        this.firstChild = children[0];
      }
    };
    const store = savedOrder ? { 'fwt3-order-reports': JSON.stringify(savedOrder) } : {};
    const ctx = {
      window: {},
      UI: { tab: 'Reports' },
      tr: s => s,
      render: () => {},
      dg: { close() {}, showModal() {}, querySelector: () => null },
      localStorage: {
        getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
        setItem: (k, v) => { lsWrites++; store[k] = String(v); }
      },
      document: {
        head: { appendChild() {} },
        createElement: () => ({ textContent: '', innerHTML: '', className: '' }),
        getElementById: id => (id === 'm' ? mEl : null),
        addEventListener() {}
      }
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(reorderIife, ctx);
    ctx.window.render();
    if (!useApWrap) {
      assert.ok(children.indexOf(apHead) < children.indexOf(card), `.ap-head must remain above .card (saved=${JSON.stringify(savedOrder)})`);
      assert.ok(children.indexOf(card) < children.indexOf(nav), `.card must remain above .rp2-nav (saved=${JSON.stringify(savedOrder)})`);
      assert.strictEqual(inserts, 0, 'Must not insert .ordbar on reports with .ap-head');
    } else {
      assert.ok(barRemoved, 'Must remove stale .ordbar when .ap-wrap contains .ap-head');
      assert.strictEqual(inserts, 0, 'Must not re-insert .ordbar on Annual Projection');
    }
    assert.strictEqual(appends, 0, 'Must trigger zero appendChild DOM moves on .ap-head reports');
    assert.strictEqual(qsHeading, 0, 'Must not scan h1,h2,h3 subtrees on Reports');
    assert.strictEqual(lsWrites, 0, 'Must not write localStorage unconditionally inside apply()');
  };

  runOrderTest(null, false);
  runOrderTest(['table', 'hdr'], false);
  runOrderTest(['table', 'hdr'], true);
}

console.log('  PASS: All standardized icon-only report header checks passed.');

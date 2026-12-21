#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
const engineSource = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'engine.js'), 'utf8');
const rpUiFiles = [
  'ui-core.js',
  'ui-wizard.js',
  'ui-summary.js',
  'ui-wizard-flow.js',
  'ui-sim-alloc.js',
  'ui-horizon.js',
  'ui-clients.js',
  'ui-clients-drawer.js',
  'ui-page.js'
].map(f => ({
  name: f,
  code: fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', f), 'utf8')
}));

function toCamel(s) {
  return s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

function makeClassList(el) {
  const getSet = () => new Set(String(el.className || '').split(/\s+/).filter(Boolean));
  const sync = set => { el.className = Array.from(set).join(' '); };
  return {
    add(...cls) { const s = getSet(); cls.forEach(c => c && s.add(c)); sync(s); },
    remove(...cls) { const s = getSet(); cls.forEach(c => s.delete(c)); sync(s); },
    toggle(c, force) {
      const s = getSet();
      const on = force !== undefined ? !!force : !s.has(c);
      if (on) s.add(c); else s.delete(c);
      sync(s);
      return on;
    },
    contains(c) { return getSet().has(c); }
  };
}

function makeElement(tagName, ownerDoc) {
  const el = {
    nodeType: 1,
    tagName: String(tagName || 'div').toUpperCase(),
    id: '',
    className: '',
    hidden: false,
    disabled: false,
    checked: false,
    open: false,
    tabIndex: 0,
    scrollTop: 0,
    href: '',
    download: '',
    attrs: {},
    dataset: {},
    style: {},
    children: [],
    parentNode: null,
    _value: undefined,
    _text: '',
    _html: '',
    _listeners: {},
    isConnected: true,
    get parentElement() { return this.parentNode; },
    get value() {
      if (this._value !== undefined) return this._value;
      if (this.tagName === 'SELECT') {
        const opts = this.querySelectorAll('option');
        const sel = opts.find(o => o.attrs && 'selected' in o.attrs) || opts[0];
        return sel ? (sel.attrs.value !== undefined ? sel.attrs.value : sel.textContent) : '';
      }
      return '';
    },
    set value(v) { this._value = String(v == null ? '' : v); },
    get textContent() {
      if (this._text) return this._text;
      return this.children.map(c => c.textContent).join('');
    },
    set textContent(v) {
      this._text = String(v == null ? '' : v);
      this.children = [];
    },
    get innerHTML() { return this._html; },
    set innerHTML(html) {
      this._html = String(html == null ? '' : html);
      this._text = '';
      this.children = parseHTMLFragment(this._html, ownerDoc, this);
    },
    setAttribute(k, v) {
      const val = String(v);
      this.attrs[k] = val;
      if (k === 'id') this.id = val;
      else if (k === 'class') this.className = val;
      else if (k === 'hidden') this.hidden = true;
      else if (k === 'disabled') this.disabled = true;
      else if (k === 'checked') this.checked = true;
      else if (k === 'open') this.open = true;
      else if (k === 'value') this._value = val;
      else if (k === 'tabindex') this.tabIndex = Number(val);
      else if (k.startsWith('data-')) this.dataset[toCamel(k.slice(5))] = val;
    },
    removeAttribute(k) {
      delete this.attrs[k];
      if (k === 'hidden') this.hidden = false;
      else if (k === 'disabled') this.disabled = false;
      else if (k === 'checked') this.checked = false;
      else if (k === 'open') this.open = false;
      else if (k.startsWith('data-')) delete this.dataset[toCamel(k.slice(5))];
    },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
    getAttribute(k) { return this.hasAttribute(k) ? this.attrs[k] : null; },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) if (n && typeof n === 'object') this.appendChild(n);
    },
    replaceChildren(...nodes) {
      this.children = [];
      this._text = '';
      for (const n of nodes) if (n && typeof n === 'object') this.appendChild(n);
    },
    remove() {
      if (!this.parentNode) return;
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
    },
    addEventListener(type, fn) {
      if (!this._listeners[type]) this._listeners[type] = [];
      this._listeners[type].push(fn);
    },
    dispatchEvent(event) {
      event.target = event.target || this;
      if (typeof event.preventDefault !== 'function') event.preventDefault = () => {};
      let cur = this;
      while (cur) {
        const list = (cur._listeners && cur._listeners[event.type]) || [];
        for (const fn of list) fn.call(cur, event);
        cur = cur.parentNode;
      }
    },
    click() {
      if (this.tagName === 'A' && ownerDoc && ownerDoc._onAnchorClick) {
        ownerDoc._onAnchorClick(this);
      }
      this.dispatchEvent({ type: 'click', target: this });
    },
    focus() {},
    scrollIntoView() {},
    matches(sel) { return matchesSelector(this, sel); },
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    querySelectorAll(sel) {
      const out = [];
      const parts = sel.split(',').map(s => s.trim()).filter(Boolean);
      const walk = node => {
        for (const ch of node.children || []) {
          if (ch.nodeType === 1) {
            if (parts.some(p => matchesSelectorChain(ch, p))) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    },
    showModal() { this.open = true; },
    close() {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent({ type: 'close', target: this });
    }
  };
  el.classList = makeClassList(el);
  return el;
}

function matchesSelector(el, sel) {
  if (!el || el.nodeType !== 1 || !sel) return false;
  if (sel.includes(',')) return sel.split(',').some(s => matchesSelector(el, s.trim()));
  let rest = sel.trim();
  const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length) {
    if (rest[0] === '#') {
      const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest[0] === '.') {
      const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest[0] === '[') {
      const m = /^\[([^\]]+)\]/.exec(rest);
      if (!m) return false;
      const expr = m[1];
      const eqIdx = expr.indexOf('=');
      if (eqIdx < 0) {
        if (!el.hasAttribute(expr)) return false;
      } else {
        const k = expr.slice(0, eqIdx).trim();
        const v = expr.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (el.getAttribute(k) !== v) return false;
      }
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function matchesSelectorChain(el, chain) {
  const tokens = chain.trim().split(/\s+/);
  if (!matchesSelector(el, tokens[tokens.length - 1])) return false;
  let cur = el.parentNode;
  for (let i = tokens.length - 2; i >= 0; i--) {
    while (cur && !matchesSelector(cur, tokens[i])) cur = cur.parentNode;
    if (!cur) return false;
    cur = cur.parentNode;
  }
  return true;
}

function parseAttrs(str, el) {
  const re = /([a-zA-Z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(str))) {
    const k = m[1];
    const v = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
    el.setAttribute(k, v);
  }
}

function parseHTMLFragment(html, ownerDoc, rootParent) {
  const stack = [rootParent];
  const rootChildren = [];
  const voidTags = new Set(['input', 'br', 'hr', 'img', 'meta', 'link']);
  const tagRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let m;
  while ((m = tagRe.exec(html))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[4] !== undefined) {
      const top = stack[stack.length - 1];
      if (top !== rootParent) top._text += m[4];
      continue;
    }
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrStr = m[3] || '';
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === tag.toUpperCase()) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const el = makeElement(tag, ownerDoc);
    parseAttrs(attrStr, el);
    const parent = stack[stack.length - 1];
    if (parent === rootParent) {
      el.parentNode = rootParent;
      rootChildren.push(el);
    } else {
      parent.appendChild(el);
    }
    const selfClose = /\/\s*$/.test(attrStr) || voidTags.has(tag);
    if (!selfClose) stack.push(el);
  }
  return rootChildren;
}

(async function main() {
  const downloads = [];
  const toasts = [];
  const blobs = [];

  const doc = {
    documentElement: makeElement('html', null),
    head: null,
    body: null,
    _listeners: {},
    _onAnchorClick(a) {
      downloads.push({ href: a.href, download: a.download });
    },
    createElement(tag) { return makeElement(tag, doc); },
    getElementById(id) {
      return this.body.querySelector('#' + id) || this.head.querySelector('#' + id);
    },
    querySelector(sel) {
      return this.body.querySelector(sel) || this.head.querySelector(sel);
    },
    querySelectorAll(sel) {
      return [...this.head.querySelectorAll(sel), ...this.body.querySelectorAll(sel)];
    },
    addEventListener(type, fn) {
      if (!this._listeners[type]) this._listeners[type] = [];
      this._listeners[type].push(fn);
    }
  };
  doc.head = makeElement('head', doc);
  doc.body = makeElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const dg = makeElement('dialog', doc);
  dg.id = 'dg';
  const mainEl = makeElement('main', doc);
  mainEl.id = 'm';
  doc.body.append(mainEl, dg);

  const validPlan = {
    age: '48',
    retire: '57',
    until: '80',
    children: '1',
    childAge1: '17',
    classToday1: '12',
    stage1: '0',
    feeYears1: '4',
    annualFee1: '400000',
    educationInflation: '8',
    weddingYears1: '10',
    weddingCost1: '1500000',
    weddingInflation: '6',
    corpus: '30000000',
    houseFund: '18000000',
    buffer: '1500000',
    bufferRoi: '6',
    educationFund1: '2000000',
    weddingFund1: '1500000',
    roi: '9',
    monthly: '100000',
    houseInflation: '6',
    reduceAge: '65',
    reducePercent: '0',
    preOn: '1',
    preEarn: '2400000',
    preRoi: '8',
    incomeOn: '0'
  };

  const ctx = {
    console, Math, Number, String, Array, Object, Date, JSON, RegExp, Set, Map, Promise,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    document: doc,
    dg,
    S: {
      start: 2026,
      end: 2049,
      ret: 57,
      retP: 57,
      goal: 50000000,
      members: [{ id: 1, name: 'Shishir', role: 'Self', age: 48 }],
      assets: [],
      policies: [],
      fh: { v: validPlan, t: Date.now(), rep: 1 },
      fhp: { active: 'shishir', profiles: { shishir: { name: 'Shishir', v: validPlan, t: Date.now(), rep: 1, created: 1 } } }
    },
    UI: { tab: 'Retirement planner' },
    Blob: class MockBlob {
      constructor(parts, opts) {
        this.parts = parts;
        this.type = opts && opts.type;
        blobs.push(this);
      }
    },
    URL: {
      createObjectURL(b) { return 'blob:mock/' + blobs.indexOf(b); },
      revokeObjectURL() {}
    },
    getComputedStyle: () => ({ getPropertyValue: () => '#14392b' }),
    addEventListener: () => {},
    removeEventListener: () => {},
    innerWidth: 1280,
    setTimeout: (fn) => { return 1; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => { fn(); return 1; },
    scrollTo: () => {},
    save: () => {},
    render: () => {},
    toast: (m) => { toasts.push(m); },
    tr: (s) => s,
    f: (n) => '₹ ' + Math.round(n),
    cr: (n) => '₹ ' + (n / 1e7).toFixed(2) + ' Cr',
    esc: (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    vrWelcome: () => '<div>welcome</div>',
    claude: { use: async () => null }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(engineSource, ctx);
  for (const file of rpUiFiles) {
    vm.runInContext(file.code, ctx, { filename: file.name });
  }

  assert.strictEqual(typeof ctx.__RPUI_NS.downloadReport, 'function', 'ui-summary.js exports downloadReport on __RPUI_NS');

  // Replicate: Retirement Planner -> Planner -> Edit inputs -> go to final page -> Download Report
  ctx.fhOpen('status');
  assert.strictEqual(dg.open, true, 'Edit inputs wizard opens');

  const finishBtn = dg.querySelector('#fh-finish');
  assert.ok(finishBtn, 'Finish button exists in wizard footer');
  finishBtn.click();

  const headerDownloadBtn = dg.querySelector('#fh-sx-dl');
  assert.ok(headerDownloadBtn, 'Download Report button (#fh-sx-dl) exists on final summary page');
  assert.strictEqual(headerDownloadBtn.hidden, false, 'Download Report button (#fh-sx-dl) is visible on final summary page');

  headerDownloadBtn.click();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(downloads.length, 1, 'Clicking Download Report (#fh-sx-dl) triggers a file download');
  assert.match(downloads[0].download, /^Vriddhi-Retirement-Report-shishir-\d{4}-\d{2}-\d{2}\.html$/, 'Summary download filename is formatted correctly');
  assert.ok(blobs[0] && String(blobs[0].parts[0]).includes('Retirement plan summary for Shishir'), 'Downloaded HTML contains summary report content');

  // Milestones view Download Report (#fh-sx-dl)
  const msTab = dg.querySelector('[data-fh-top="milestones"]');
  assert.ok(msTab, 'Milestones tab exists');
  msTab.click();
  assert.strictEqual(headerDownloadBtn.hidden, false, 'Download Report button remains visible on Milestones view');
  headerDownloadBtn.click();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(downloads.length, 2, 'Clicking Download Report on Milestones view downloads milestones report');
  assert.match(downloads[1].download, /^Vriddhi-Milestones-Report-shishir-\d{4}-\d{2}-\d{2}\.html$/, 'Milestones download filename is formatted correctly');
  assert.ok(blobs[1] && String(blobs[1].parts[0]).includes('Retirement milestones for Shishir'), 'Downloaded HTML contains milestones report content');

  // Footer Download Report button (#fh-dl)
  const footerDownloadBtn = dg.querySelector('#fh-dl');
  assert.ok(footerDownloadBtn, 'Footer Download Report button (#fh-dl) exists');
  footerDownloadBtn.click();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(downloads.length, 3, 'Clicking #fh-dl triggers a file download');
  assert.ok(toasts.includes('Report downloaded') && toasts.includes('Milestones report downloaded'), 'User receives download confirmation toast');

  // RP-H04: standalone exported HTML must be CSP-safe (no inline onclick)
  const summaryHtml = String(blobs[0].parts[0]);
  const milestonesHtml = String(blobs[1].parts[0]);
  assert.ok(!/\bonclick\s*=/i.test(summaryHtml), 'Summary report must not contain inline onclick handlers (RP-H04)');
  assert.ok(!/\bonclick\s*=/i.test(milestonesHtml), 'Milestones report must not contain inline onclick handlers (RP-H04)');
  assert.ok(summaryHtml.includes('Ctrl+P / Cmd+P') && milestonesHtml.includes('Ctrl+P / Cmd+P'), 'Standalone reports include CSP-safe print guidance');

  // RP-H03: STAGE_NA must not print "College year 5" or emit malformed nested <small> tags
  assert.ok(!/<small>(?:(?!<\/small>).)*<small>/i.test(summaryHtml), 'Summary education cell must not contain nested <small> tags (RP-H03)');
  const naPlan = Object.assign({}, validPlan, {
    stage1: '5',
    classToday1: '',
    feeYears1: '0',
    annualFee1: '0',
    educationFund1: '0',
    incomeOn: '1',
    incomeCount: '1',
    incName1: 'Rental',
    incAmt1: '600000',
    incGrowth1: '0',
    incFrom1: String(new Date().getFullYear()),
    incTo1: String(new Date().getFullYear() + 10)
  });
  ctx.S.fh.v = naPlan;
  ctx.S.fh.t = Date.now() + 1000;
  ctx.S.fhp.profiles.shishir.v = naPlan;
  ctx.S.fhp.profiles.shishir.t = ctx.S.fh.t;
  dg.close();
  ctx.fhOpen('status');
  dg.querySelector('#fh-finish').click();
  const sumTab = dg.querySelector('[data-fh-top="summary"]');
  if (sumTab) sumTab.click();
  dg.querySelector('#fh-sx-dl').click();
  await new Promise(r => setImmediate(r));
  const naSummaryHtml = String(blobs[3].parts[0]);
  assert.ok(!naSummaryHtml.includes('College year 5'), 'STAGE_NA child must never display "College year 5" (RP-H03)');
  assert.ok(naSummaryHtml.includes('No school/college planned'), 'STAGE_NA child displays neutral no-school/college text (RP-H03)');
  // RP-H01: recurring income stream appears in Monthly Cashflow Other income row (₹50,000/mo, not "None")
  assert.ok(!/<td>Other income<small>today's prices<\/small><\/td><td>None<\/td>/.test(naSummaryHtml), 'Monthly Cashflow must not show None when recurring income stream is active (RP-H01)');
  assert.ok(/<td>Other income<small>today's prices<\/small><\/td><td>[^<]*0\.01 Cr<\/td>/.test(naSummaryHtml), 'Monthly Cashflow displays active recurring income stream monthly amount (RP-H01)');

  console.log('  ok   Retirement Planner Edit Inputs -> Final Page -> Download Report works for Summary, Milestones, and footer button');
})();

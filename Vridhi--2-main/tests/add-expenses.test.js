#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'modules', 'app-core', 'app.js'), 'utf8');
const drawerJs = fs.readFileSync(path.join(ROOT, 'modules', 'app-shell', 'mobile-drawer.js'), 'utf8');
const drawerCss = fs.readFileSync(path.join(ROOT, 'modules', 'app-shell', 'mobile-drawer.css'), 'utf8');
const sideJs = fs.readFileSync(path.join(ROOT, 'modules', 'nav-sidebar', 'nav-sidebar.js'), 'utf8');
const sideCss = fs.readFileSync(path.join(ROOT, 'modules', 'nav-sidebar', 'nav-sidebar.css'), 'utf8');
const expJs = fs.readFileSync(path.join(ROOT, 'modules', 'expenses', 'add-expenses.js'), 'utf8');
const expCss = fs.readFileSync(path.join(ROOT, 'modules', 'expenses', 'add-expenses.css'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  PASS:', name);
}

console.log('Running Add Expenses Left-Menu & Module tests...');

test('asset registration, CSP cleanliness, CSS brace balance, and cache-busting', () => {
  assert.ok(html.includes('modules/expenses/add-expenses.css?v=8'), 'index.html loads add-expenses.css?v=8');
  assert.ok(html.includes('modules/expenses/add-expenses.js?v=11'), 'index.html loads add-expenses.js?v=11');
  assert.ok(html.includes('modules/app-core/app.js?v=212'), 'index.html bumps app.js to v=212');
  assert.ok(html.includes('modules/app-shell/mobile-drawer.css?v=8'), 'index.html bumps mobile-drawer.css to v=8');
  assert.ok(html.includes('modules/app-shell/mobile-drawer.js?v=11'), 'index.html bumps mobile-drawer.js to v=11');
  assert.ok(html.includes('modules/nav-sidebar/nav-sidebar.css?v=5'), 'index.html bumps nav-sidebar.css to v=5');
  assert.ok(html.includes('modules/nav-sidebar/nav-sidebar.js?v=3'), 'index.html bumps nav-sidebar.js to v=3');
  assert.ok(sw.includes("CACHE_NAME = 'vriddhi-shell-v23'"), 'sw.js bumps CACHE_NAME to vriddhi-shell-v23');

  new vm.Script(expJs, { filename: 'add-expenses.js' });
  assert.strictEqual((expCss.match(/\{/g) || []).length, (expCss.match(/\}/g) || []).length, 'Unbalanced braces in add-expenses.css');
  assert.strictEqual((drawerCss.match(/\{/g) || []).length, (drawerCss.match(/\}/g) || []).length, 'Unbalanced braces in mobile-drawer.css');
  assert.strictEqual((sideCss.match(/\{/g) || []).length, (sideCss.match(/\}/g) || []).length, 'Unbalanced braces in nav-sidebar.css');

  assert.ok(!/\son(?:click|change|input|submit)\s*=/i.test(expJs), 'add-expenses.js must not emit inline DOM event handlers');
  assert.ok(!/\bwindow\.alert\s*\(/.test(expJs), 'add-expenses.js must not call window.alert');
});

test('app.js permission gating, pre-auth render guard, and vrCompleteSignIn default landing tab', () => {
  const secPermMatch = appJs.match(/function sectionPermission\(tab\)\{[^\n]+\}/);
  assert.ok(secPermMatch, 'sectionPermission(tab) exists in app.js');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(
    "const GP=['Holdings','Reports','Dashboard','Family'];const SET=['Settings','Help','Users'];\n" + secPermMatch[0],
    ctx
  );
  assert.strictEqual(ctx.sectionPermission('Add Expenses'), 'read_data', 'Add Expenses requires read_data permission');
  assert.strictEqual(ctx.sectionPermission('Policies'), 'access_policies');

  assert.ok(
    appJs.includes("function render(){if(window.VR_PROD&&window.VRSB&&!window.VR_ACCESS){$('#nav').innerHTML='';$('#m').innerHTML='';return}"),
    'render() returns early without mutating UI.tab when VR_PROD && VRSB && !VR_ACCESS'
  );
  const signInBlock = appJs.slice(appJs.indexOf('window.vrCompleteSignIn=async function'), appJs.indexOf('async function startApp()'));
  assert.ok(
    signInBlock.includes('UI.tab=GP[0];UI.hv=null;appReady=true;(window.render||render)();'),
    'vrCompleteSignIn resets landing route to GP[0] (Holdings) before render()'
  );
});

function makeDomHarness(opts = {}) {
  const listeners = new Map();
  const rootClasses = new Set(opts.locked ? ['lk'] : []);
  const rootAttrs = { 'data-theme': 'light' };

  function addListener(map, type, fn) {
    if (!map.has(type)) map.set(type, []);
    map.get(type).push(fn);
  }
  function dispatch(map, evt) {
    const arr = map.get(evt.type) || [];
    for (const fn of arr) fn(evt);
  }

  class MockEl {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.id = '';
      this.className = '';
      this.children = [];
      this.parentElement = null;
      this.attrs = {};
      this.hidden = false;
      this.disabled = false;
      this.checked = false;
      this.open = false;
      this.value = '';
      this._text = '';
      this._innerHTML = '';
      this._listeners = {};
      this.style = {};
      this.dataset = {};
      this.classList = {
        add: (...cls) => {
          const cur = new Set(this.className.split(/\s+/).filter(Boolean));
          cls.forEach(c => cur.add(c));
          this.className = [...cur].join(' ');
        },
        remove: (...cls) => {
          const cur = new Set(this.className.split(/\s+/).filter(Boolean));
          cls.forEach(c => cur.delete(c));
          this.className = [...cur].join(' ');
        },
        toggle: (c, force) => {
          const has = this.classList.contains(c);
          const next = force === undefined ? !has : !!force;
          if (next) this.classList.add(c);
          else this.classList.remove(c);
          return next;
        },
        contains: (c) => this.className.split(/\s+/).filter(Boolean).includes(c)
      };
    }
    setAttribute(k, v) {
      const s = String(v);
      this.attrs[k] = s;
      if (k === 'id') this.id = s;
      if (k === 'class') this.className = s;
      if (k === 'hidden') this.hidden = true;
      if (k === 'checked') this.checked = true;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = s;
      }
    }
    removeAttribute(k) {
      delete this.attrs[k];
      if (k === 'hidden') this.hidden = false;
      if (k === 'checked') this.checked = false;
    }
    getAttribute(k) {
      if (k === 'id' && this.id) return this.id;
      if (k === 'class' && this.className) return this.className;
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    }
    appendChild(ch) { ch.parentElement = this; this.children.push(ch); return ch; }
    insertBefore(ch, ref) {
      ch.parentElement = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, ch);
      else this.children.push(ch);
      return ch;
    }
    replaceChild(next, old) {
      const idx = this.children.indexOf(old);
      if (idx >= 0) {
        next.parentElement = this;
        old.parentElement = null;
        this.children[idx] = next;
      }
      return old;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    get parentNode() { return this.parentElement; }
    get firstElementChild() { return this.children[0] || null; }
    addEventListener(type, fn) {
      if (!this._listeners[type]) this._listeners[type] = [];
      this._listeners[type].push(fn);
    }
    focus() {}
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    click() {
      const ev = { target: this, preventDefault() {}, stopPropagation() {} };
      if (typeof this.onclick === 'function') this.onclick(ev);
      let cur = this;
      while (cur) {
        if (cur._listeners && cur._listeners.click) {
          for (const fn of cur._listeners.click) fn(ev);
        }
        cur = cur.parentElement;
      }
      dispatch(listeners, { type: 'click', target: this, preventDefault() {}, stopPropagation() {} });
    }
    matches(selList) {
      return selList.split(',').map(s => s.trim()).filter(Boolean).some(sel => matchSimple(this, sel));
    }
    closest(selList) {
      let cur = this;
      while (cur) {
        if (cur.matches && cur.matches(selList)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(selList) {
      const out = [];
      const walk = (el) => {
        for (const ch of el.children) {
          if (ch.matches(selList)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    set textContent(v) { this._text = String(v == null ? '' : v); this.children = []; }
    get innerHTML() { return this._innerHTML; }
    set innerHTML(val) {
      this._innerHTML = String(val || '');
      this.children = [];
      this._text = '';
      parseInto(this, this._innerHTML);
    }
  }

  function matchSingle(el, part) {
    if (!part) return true;
    let rest = part;
    const tm = rest.match(/^([a-zA-Z0-9_-]+)/);
    if (tm) {
      if (el.tagName.toLowerCase() !== tm[1].toLowerCase()) return false;
      rest = rest.slice(tm[0].length);
    }
    while (rest.length) {
      if (rest[0] === '#') {
        const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
        if (!m || el.id !== m[1]) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '.') {
        const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
        if (!m || !el.classList.contains(m[1])) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '[') {
        const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:=["']([^"']*)["'])?\]/);
        if (!m) return false;
        const av = el.getAttribute(m[1]);
        if (m[2] !== undefined) {
          if (av !== m[2]) return false;
        } else {
          if (av === null && !(m[1] === 'hidden' && el.hidden) && !(m[1] === 'checked' && el.checked)) return false;
        }
        rest = rest.slice(m[0].length);
      } else {
        return false;
      }
    }
    return true;
  }

  function matchSimple(el, sel) {
    const tokens = sel.trim().match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
    if (!tokens.length || !matchSingle(el, tokens[tokens.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = tokens.length - 2; i >= 0; i--) {
      if (tokens[i] === '>') {
        i--;
        if (!cur || !matchSingle(cur, tokens[i])) return false;
        cur = cur.parentElement;
        continue;
      }
      while (cur && !matchSingle(cur, tokens[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function parseAttrs(str, el) {
    const re = /([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let m;
    while ((m = re.exec(str))) {
      const k = m[1], v = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
      if (k === 'disabled') el.disabled = true;
      else if (k === 'hidden') el.hidden = true;
      else if (k === 'checked') el.checked = true;
      else if (k === 'selected') el.selected = true;
      else el.setAttribute(k, v);
    }
  }

  function parseInto(rootEl, htmlStr) {
    const stack = [rootEl];
    const tokenRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = tokenRe.exec(htmlStr))) {
      const parent = stack[stack.length - 1];
      if (m[5] !== undefined) {
        parent._text += m[5].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#8377;/g, '₹');
      } else if (m[1] === '/') {
        if (stack.length > 1) stack.pop();
      } else {
        const tag = m[2].toLowerCase();
        const el = new MockEl(tag);
        if (m[3]) parseAttrs(m[3], el);
        parent.appendChild(el);
        if (parent.tagName === 'SELECT' && tag === 'option') {
          const ov = el.getAttribute('value');
          if (el.selected || parent.value === '') parent.value = ov !== null ? ov : '';
        }
        const selfClose = m[4] === '/' || ['input', 'line', 'circle', 'rect', 'polygon', 'polyline', 'path', 'br'].includes(tag);
        if (!selfClose && tag !== 'svg') stack.push(el);
        else if (tag === 'svg') {
          const ci = htmlStr.indexOf('</svg>', tokenRe.lastIndex);
          if (ci > -1) { el._innerHTML = htmlStr.slice(tokenRe.lastIndex, ci); tokenRe.lastIndex = ci + 6; }
        }
      }
    }
  }

  const body = new MockEl('body');
  body.innerHTML =
    '<div id="lg"' + (opts.locked ? ' class="on"' : '') + '></div>' +
    '<header class="hd"><div class="hdi">' +
      '<div class="brand"><div class="logo"></div><div><div class="wm">Vriddhi</div></div></div>' +
      '<nav id="nav">' + (opts.emptyNav ? '' : '<button data-t="Goal Planner">Goal</button><button data-t="Policies">Policies</button>') + '</nav>' +
      '<div id="fhp"></div><span id="who">Adviser</span><div id="settings-menu-wrap"><div id="settings-menu"><button data-settings-tab="Settings">Settings</button></div></div><button id="so"></button>' +
    '</div></header>' +
    '<main id="m"></main>' +
    '<dialog id="dg"></dialog>';

  const dgEl = body.querySelector('#dg');
  dgEl.showModal = function () { this.setAttribute('open', ''); this.open = true; };
  dgEl.close = function () { this.removeAttribute('open'); this.open = false; };

  const doc = {
    readyState: 'complete',
    body,
    documentElement: {
      setAttribute: (k, v) => { rootAttrs[k] = String(v); },
      getAttribute: (k) => rootAttrs[k] || null,
      classList: {
        add: c => rootClasses.add(c),
        remove: c => rootClasses.delete(c),
        toggle: (c, f) => { const n = f === undefined ? !rootClasses.has(c) : !!f; if (n) rootClasses.add(c); else rootClasses.delete(c); return n; },
        contains: c => rootClasses.has(c)
      }
    },
    createElement: t => new MockEl(t),
    getElementById: id => body.querySelector('#' + id),
    querySelector: sel => body.querySelector(sel),
    querySelectorAll: sel => body.querySelectorAll(sel),
    addEventListener: (t, fn) => addListener(listeners, t, fn)
  };

  const store = new Map();
  const toasts = [];
  const win = {
    innerWidth: opts.width || 1280,
    document: doc,
    __UK: 'u1',
    VR_PROD: !!opts.prod,
    VRSB: opts.prod ? {} : null,
    VR_ACCESS: opts.access !== undefined ? opts.access : { permissions: ['read_data', 'write_data', 'access_goal_planner', 'access_policies', 'access_settings'] },
    VRMODULES: [{ tab: 'Policies', label: 'Policies' }, { tab: 'Stress Test', label: 'Stress Test' }],
    RPUI: { tab: 'status', rv: 'clients' },
    UI: { tab: opts.initialTab || 'Holdings', rv: 'year', hv: null },
    scrollTo() {},
    addEventListener() {}
  };

  const ctx = {
    window: win,
    document: doc,
    localStorage: {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v))
    },
    sessionStorage: { getItem: () => 'u1' },
    UI: win.UI,
    S: { theme: 'light', members: [{ name: 'Adviser' }], assets: [] },
    VR_PROD: win.VR_PROD,
    VRSB: win.VRSB,
    VR_ACCESS: win.VR_ACCESS,
    render: () => {
      const mod = win.VRMODULES.find(m => m.tab === ctx.UI.tab);
      doc.getElementById('m').innerHTML = mod ? mod.page() : '<div id="gp-pg">' + ctx.UI.tab + '</div>';
      if (win.VRMobileDrawer && win.VRMobileDrawer.refresh) win.VRMobileDrawer.refresh();
      if (win.VRNavSidebar && win.VRNavSidebar.refresh) win.VRNavSidebar.refresh();
    },
    toast: m => toasts.push(m),
    canOpenSection: tab => {
      if (!ctx.VR_PROD) return true;
      const a = ctx.VR_ACCESS;
      if (!a || a.error || !Array.isArray(a.permissions)) return false;
      if (tab === 'Add Expenses') return a.permissions.includes('read_data');
      if (tab === 'Policies') return a.permissions.includes('access_policies');
      return a.permissions.includes('access_goal_planner');
    },
    canReadData: () => !ctx.VR_PROD || !!(ctx.VR_ACCESS && !ctx.VR_ACCESS.error && ctx.VR_ACCESS.permissions.includes('read_data')),
    canManageUsers: () => false,
    Blob: function MockBlob(parts) { this.parts = parts; },
    URL: {
      createObjectURL: (blob) => {
        ctx.__lastCsvBlob = blob;
        return 'blob:vriddhi-test';
      },
      revokeObjectURL: () => {}
    },
    console, Date, JSON, Math, Array, Number, String, Object, RegExp, isFinite,
    setTimeout: fn => { fn(); return 1; }
  };
  vm.createContext(ctx);
  vm.runInContext(expJs, ctx);
  vm.runInContext(drawerJs, ctx);
  vm.runInContext(sideJs, ctx);

  return { doc, win, ctx, store, toasts };
}

test('Expense Planner appears in left navigation directly after Policies and before Settings with Add Expenses and Clients', () => {
  const h = makeDomHarness({ prod: true });
  const groups = h.win.VRMobileDrawer.getGroups();
  assert.deepStrictEqual(
    Array.from(groups.map(g => g.label)),
    ['Goal Planner', 'Retirement Planner', 'Stress Test', 'Policies', 'Expense Planner', 'Settings'],
    'Expense Planner sits immediately below Policies and above Settings'
  );
  const expGrp = groups.find(g => g.id === 'expense-planner');
  assert.ok(expGrp && !expGrp.directId, 'Expense Planner is an expandable accordion group');
  assert.deepStrictEqual(
    Array.from(expGrp.items, it => [it.id, it.label]),
    [['exp:dashboard', 'Dashboard'], ['exp:add', 'Add Expenses'], ['exp:clients', 'Clients']],
    'Expense Planner exposes Dashboard, Add Expenses, and Clients in order'
  );
});

test('Pre-login / locked state hides left navigation chrome and denies protected groups', () => {
  const h = makeDomHarness({ locked: true, prod: true, access: null, emptyNav: true });
  assert.strictEqual(h.win.VRMobileDrawer.getGroups().length, 0, 'Locked state produces zero groups');
  h.win.VRNavSidebar.refresh();
  assert.ok(!h.doc.documentElement.classList.contains('vr-side-on'), 'Desktop sidebar stays hidden on locked screen');
  assert.strictEqual(h.doc.getElementById('vr-mob-menu-btn').hidden, true, 'Mobile menu button stays hidden on locked screen');
});

test('Selecting Expense Planner sub-items highlights active item, collapses Goal Planner, and updates breadcrumbs', () => {
  const h = makeDomHarness({ width: 1280, prod: true });
  h.ctx.render();

  const side = h.doc.getElementById('vr-side');
  const goalPanel = side.querySelector('#vr-side-pnl-goal');
  assert.strictEqual(goalPanel.hidden, false, 'Goal Planner starts open when on Holdings');

  const accBtn = side.querySelector('[data-side-acc="expense-planner"]');
  assert.ok(accBtn, 'Desktop sidebar renders Expense Planner accordion trigger');
  accBtn.click();
  const expBtn = side.querySelector('[data-side-nav="exp:add"]');
  assert.ok(expBtn, 'Desktop sidebar renders Add Expenses sub-item inside Expense Planner');
  expBtn.click();
  h.win.VRNavSidebar.refresh();

  assert.strictEqual(h.ctx.UI.tab, 'Add Expenses');
  assert.strictEqual(h.win.VRAddExpenses.getView(), 'add');
  assert.strictEqual(h.win.VRMobileDrawer.getRoute().id, 'exp:add');
  assert.strictEqual(side.querySelector('[data-side-nav="exp:add"]').getAttribute('aria-current'), 'page', 'Add Expenses item marked active');
  assert.strictEqual(side.querySelectorAll('[aria-current="page"]').length, 1, 'Only Add Expenses is marked active');
  assert.strictEqual(side.querySelector('#vr-side-pnl-goal').hidden, true, 'Goal Planner accordion collapses when Expense Planner is selected');
  assert.ok(h.doc.getElementById('vr-side-bc').textContent.includes('Expense Planner') && h.doc.getElementById('vr-side-bc').textContent.includes('Add Expenses'), 'Breadcrumb shows Expense Planner › Add Expenses');

  // Switch to Expense Planner -> Clients sub-item
  const cliBtn = side.querySelector('[data-side-nav="exp:clients"]');
  assert.ok(cliBtn, 'Desktop sidebar renders Clients sub-item inside Expense Planner');
  cliBtn.click();
  h.win.VRNavSidebar.refresh();
  assert.strictEqual(h.win.VRAddExpenses.getView(), 'clients');
  assert.strictEqual(h.win.VRMobileDrawer.getRoute().id, 'exp:clients');
  assert.ok(h.doc.getElementById('ep-clients-pg'), 'Renders inline Expense Clients page inside #m');
  assert.ok(h.doc.getElementById('vr-side-bc').textContent.includes('Clients'), 'Breadcrumb updates to Expense Planner › Clients');

  // Mobile drawer highlight & auto-close
  h.win.innerWidth = 375;
  h.ctx.UI.tab = 'Holdings';
  h.ctx.render();
  h.win.VRMobileDrawer.open();
  const mobAcc = h.doc.querySelector('#vr-drawer [data-vr-acc="expense-planner"]');
  assert.ok(mobAcc, 'Mobile drawer renders Expense Planner accordion trigger');
  mobAcc.click();
  const mobExpBtn = h.doc.querySelector('#vr-drawer [data-vr-nav="exp:add"]');
  assert.ok(mobExpBtn, 'Mobile drawer renders Add Expenses sub-item');
  mobExpBtn.click();
  assert.strictEqual(h.ctx.UI.tab, 'Add Expenses');
  assert.ok(!h.doc.documentElement.classList.contains('vr-drawer-open'), 'Mobile drawer auto-closes on click');
  h.win.VRMobileDrawer.open();
  assert.strictEqual(h.doc.querySelector('#vr-drawer [data-vr-nav="exp:add"]').getAttribute('aria-current'), 'page');
  assert.strictEqual(h.doc.querySelectorAll('#vr-drawer [aria-current="page"]').length, 1, 'Mobile drawer highlights only Add Expenses');
});

test('Default 23 expenses seed on first load with exact amounts, categories, and empty-save persistence', () => {
  const h = makeDomHarness({ prod: true });
  h.ctx.UI.tab = 'Add Expenses';
  h.ctx.render();

  assert.strictEqual(h.doc.getElementById('ae-kpi-count').textContent, '23', 'Seeds 23 default expenses on first open');
  assert.strictEqual(h.doc.getElementById('ae-kpi-annual').textContent, '₹ 17,13,600', 'Annual KPI equals sum of all 23 items (17,13,600)');
  assert.strictEqual(h.doc.getElementById('ae-kpi-monthly').textContent, '₹ 1,42,800', 'Monthly KPI equals 1,42,800');

  const items = h.win.VRAddExpenses.load();
  assert.strictEqual(items.length, 23);
  assert.strictEqual(items[0].name, 'kids1 -Coaching');
  assert.strictEqual(items[0].category, 'Education');
  assert.strictEqual(items[0].annual, 100000);
  assert.strictEqual(items[0].monthly, 8333);
  assert.strictEqual(items[5].name, 'grossery');
  assert.strictEqual(items[5].category, 'Groceries');
  assert.strictEqual(items[5].annual, 400000);
  assert.strictEqual(items[5].monthly, 33333);
  assert.strictEqual(items[21].name, 'Medical');
  assert.strictEqual(items[21].category, 'Healthcare');
  assert.strictEqual(items[22].name, 'Others');
  assert.strictEqual(items[22].category, 'Other');
  assert.strictEqual(items.reduce((s, it) => s + it.annual, 0), 1713600);

  // Explicitly clearing expenses must persist empty list rather than re-seeding
  assert.strictEqual(h.win.VRAddExpenses.save([]), true);
  assert.strictEqual(h.win.VRAddExpenses.load().length, 0, 'Deleting all expenses keeps list empty across reloads');

  // Empty state exposes Load Default Expenses button which restores all 23 items
  h.ctx.render();
  const seedBtn = h.doc.getElementById('ae-seed-btn');
  assert.ok(seedBtn, 'Empty state displays Load Default Expenses button');
  seedBtn.click();
  assert.strictEqual(h.doc.getElementById('ae-kpi-count').textContent, '23', 'Clicking Load Default Expenses restores 23 items');

  // Pre-seed legacy empty storage ("[]" without seeded flag) seeds once on load
  const hLegacy = makeDomHarness({ prod: true });
  hLegacy.store.set('vr-add-expenses-u1', '[]');
  hLegacy.ctx.UI.tab = 'Add Expenses';
  hLegacy.ctx.render();
  assert.strictEqual(hLegacy.doc.getElementById('ae-kpi-count').textContent, '23', 'Pre-existing empty storage without seed flag receives 23 defaults');
  assert.strictEqual(hLegacy.doc.getElementById('ae-seed-top-btn'), null, 'Toolbar hides Load Default Expenses when all 23 defaults are present');

  // Pre-existing non-empty custom items show toolbar Load Default Expenses and merge without overwriting
  const hCustom = makeDomHarness({ prod: true });
  hCustom.win.VRAddExpenses.save([{ id: 'c1', name: 'Test Item', category: 'Other', frequency: 'monthly', monthly: 1000 }]);
  hCustom.ctx.UI.tab = 'Add Expenses';
  hCustom.ctx.render();
  const topSeedBtn = hCustom.doc.getElementById('ae-seed-top-btn');
  assert.ok(topSeedBtn, 'Toolbar displays Load Default Expenses when defaults are not yet loaded');
  topSeedBtn.click();
  assert.strictEqual(hCustom.doc.getElementById('ae-kpi-count').textContent, '24', 'Clicking toolbar Load Default Expenses merges 23 defaults with existing custom items');
  assert.strictEqual(hCustom.doc.getElementById('ae-seed-top-btn'), null, 'Toolbar button hides once all 23 defaults are loaded');
});

test('Add Expenses CRUD, live Monthly/Annual calculation, filters, and read-only RBAC work end-to-end', () => {
  const h = makeDomHarness({ prod: true });
  h.win.VRAddExpenses.save([]);
  h.ctx.UI.tab = 'Add Expenses';
  h.ctx.render();

  assert.ok(h.doc.getElementById('add-exp-pg'), 'Add Expenses container renders inside #m');
  assert.strictEqual(h.doc.getElementById('ae-kpi-count').textContent, '0');

  // Open Add dialog and submit monthly item
  h.doc.getElementById('ae-add-btn').click();
  const dg = h.doc.getElementById('dg');
  assert.strictEqual(dg.open, true, 'Add Expense opens #dg dialog');
  h.doc.getElementById('ae-f-name').value = 'House Rent';
  h.doc.getElementById('ae-f-cat').value = 'Housing';
  h.doc.getElementById('ae-f-amt').value = '25000';
  const form = h.doc.getElementById('ae-form');
  form._listeners.input.forEach(fn => fn({ target: h.doc.getElementById('ae-f-amt') }));
  assert.strictEqual(h.doc.getElementById('ae-pv-mo').textContent, '₹ 25,000');
  assert.strictEqual(h.doc.getElementById('ae-pv-yr').textContent, '₹ 3,00,000');
  form._listeners.submit.forEach(fn => fn({ preventDefault() {} }));

  assert.strictEqual(dg.open, false);
  assert.strictEqual(h.doc.getElementById('ae-kpi-count').textContent, '1');
  assert.strictEqual(h.doc.getElementById('ae-kpi-annual').textContent, '₹ 3,00,000');
  assert.strictEqual(h.doc.getElementById('ae-kpi-monthly').textContent, '₹ 25,000');
  assert.ok(h.doc.querySelector('#add-exp-pg .hp-head.ae-head'), 'Uses Holdings-style .hp-head page header');
  assert.ok(h.doc.querySelector('#add-exp-pg .hp-head-badge'), 'Uses Holdings-style .hp-head-badge icon');
  assert.ok(h.doc.querySelector('#add-exp-pg .hp-head-right .dz-client .gpp-client-trigger'), 'Uses Holdings/Goal Planner .dz-client pill switcher');
  assert.ok(h.doc.querySelector('#add-exp-pg .rpk-c.ae-kpi'), 'Uses standard .rpk-c KPI cards');
  assert.ok(h.doc.querySelector('#add-exp-pg .card.ae-card'), 'Uses standard .card workspace container');
  assert.ok(h.doc.querySelector('#add-exp-pg .tw.ae-tw table.ut.ae-t'), 'Uses standard .tw and table.ut financial table classes');

  // Filter search
  const search = h.doc.getElementById('ae-search');
  search.value = 'Nonexistent';
  const m = h.doc.getElementById('m');
  m._listeners.input.forEach(fn => fn({ target: search }));
  assert.ok(m.textContent.includes('No matching expenses'), 'Search filters items in place');
  h.doc.querySelector('[data-ae-reset="1"]').click();
  assert.ok(m.textContent.includes('House Rent'), 'Clear Filters restores expense row');

  // Delete confirmation
  const delBtn = h.doc.querySelector('[data-ae-del]');
  delBtn.click();
  assert.strictEqual(dg.open, true, 'Delete requires confirmation dialog');
  h.doc.getElementById('ae-del-ok').click();
  assert.strictEqual(h.doc.getElementById('ae-kpi-count').textContent, '0');

  // Read-only RBAC mode blocks add/save while still allowing read_data
  h.win.VR_ACCESS = { permissions: ['read_data', 'access_goal_planner', 'access_policies'] };
  h.ctx.VR_ACCESS = h.win.VR_ACCESS;
  h.ctx.render();
  assert.strictEqual(h.doc.getElementById('ae-add-btn').disabled, true, 'Add Expense button disabled for read-only user');
  assert.strictEqual(h.win.VRAddExpenses.save([{ name: 'Blocked', category: 'Other', frequency: 'monthly', monthly: 100 }]), false, 'Read-only user cannot persist writes');
});

test('Custom categories support Manage Categories, inline editor creation, persistence, deletion fallback, and RBAC', () => {
  const h = makeDomHarness({ prod: true });
  h.win.VRAddExpenses.save([]);
  h.ctx.UI.tab = 'Add Expenses';
  h.ctx.render();

  const dg = h.doc.getElementById('dg');
  const catBtn = h.doc.getElementById('ae-cat-btn');
  assert.ok(catBtn, 'Toolbar includes + Add Category button');
  catBtn.click();
  assert.strictEqual(dg.open, true, 'Clicking + Add Category opens Manage Categories dialog');

  // Add custom category via modal form
  const catIn = h.doc.getElementById('ae-cat-new');
  catIn.value = '  Subscriptions  ';
  h.doc.getElementById('ae-cat-form')._listeners.submit.forEach(fn => fn({ preventDefault() {} }));
  assert.ok(h.win.VRAddExpenses.getCustomCategories().includes('Subscriptions'), 'Custom category saved normalized');
  assert.ok(h.doc.getElementById('ae-cat-filter').textContent.includes('Subscriptions'), 'Filter dropdown includes custom category');

  // Reject case-insensitive duplicate & reserved "All"
  const dup = h.win.VRAddExpenses.addCategory('subscriptions');
  assert.strictEqual(dup.ok, false, 'Case-insensitive duplicate rejected');
  const builtInDup = h.win.VRAddExpenses.addCategory('housing');
  assert.strictEqual(builtInDup.ok, false, 'Built-in category duplicate rejected');
  const resAll = h.win.VRAddExpenses.addCategory('all');
  assert.strictEqual(resAll.ok, false, 'Reserved filter sentinel "All" rejected');

  h.doc.getElementById('ae-cat-done').click();
  assert.strictEqual(dg.open, false);

  // Inline + Add Category inside Add Expense dialog keeps existing typed fields and selects new category
  h.doc.getElementById('ae-add-btn').click();
  h.doc.getElementById('ae-f-name').value = 'Dog Food';
  h.doc.getElementById('ae-f-amt').value = '3000';
  h.doc.getElementById('ae-f-cat-add').click();
  assert.strictEqual(h.doc.getElementById('ae-cat-inline').hidden, false, 'Inline category box opens');
  h.doc.getElementById('ae-cat-inline-in').value = 'Pets';
  h.doc.getElementById('ae-cat-inline-ok').click();
  assert.strictEqual(h.doc.getElementById('ae-cat-inline').hidden, true, 'Inline category box closes on add');
  assert.strictEqual(h.doc.getElementById('ae-f-cat').value, 'Pets', 'Newly created category is auto-selected');
  assert.strictEqual(h.doc.getElementById('ae-f-name').value, 'Dog Food', 'In-progress expense item name preserved');
  h.doc.getElementById('ae-form')._listeners.submit.forEach(fn => fn({ preventDefault() {} }));

  const loaded = h.win.VRAddExpenses.load();
  assert.strictEqual(loaded.length, 1);
  assert.strictEqual(loaded[0].category, 'Pets', 'Custom category persists through cleanItem/load');

  // Filter by custom category
  h.win.VRAddExpenses.setFilters({ category: 'Pets' });
  h.win.VRAddExpenses.refresh();
  assert.ok(h.doc.getElementById('m').textContent.includes('Dog Food'), 'Custom category filter displays matching expense');

  // Delete custom category reassigns items to Other
  const delRes = h.win.VRAddExpenses.deleteCategory('Pets');
  assert.strictEqual(delRes.ok, true);
  assert.strictEqual(delRes.reassigned, 1);
  const afterDel = h.win.VRAddExpenses.load();
  assert.strictEqual(afterDel[0].category, 'Other', 'Deleted custom category expense moves to Other');
  assert.strictEqual(h.win.VRAddExpenses.deleteCategory('Housing').ok, false, 'Built-in categories cannot be deleted');

  // Read-only RBAC blocks category creation/deletion
  h.win.VR_ACCESS = { permissions: ['read_data', 'access_goal_planner', 'access_policies'] };
  h.ctx.VR_ACCESS = h.win.VR_ACCESS;
  h.ctx.render();
  assert.strictEqual(h.doc.getElementById('ae-cat-btn').disabled, true, '+ Add Category button disabled for read-only user');
  assert.strictEqual(h.win.VRAddExpenses.addCategory('Travel').ok, false, 'Read-only user cannot add custom category');
});

test('Holdings-style column sorting, mobile sort & tools drawer, category grouping, CSV export, and read-only RBAC controls', () => {
  const h = makeDomHarness({ prod: true });
  h.ctx.UI.tab = 'Add Expenses';
  h.ctx.render();

  const m = h.doc.getElementById('m');
  assert.ok(!m.querySelector('table.vp-t'), 'Add Expenses table does not use .vp-t');
  assert.ok(m.querySelector('table.ut.ae-t'), 'Add Expenses renders desktop .ae-t table');
  assert.ok(m.querySelector('.ae-cards .ae-mcard'), 'Add Expenses renders mobile .ae-cards and .ae-mcard layout');
  assert.ok(m.querySelector('.ae-cards .ae-hgh'), 'Grouped mobile view renders .ae-hgh category headers');
  assert.ok(m.querySelector('.ae-cards .ae-mtotal'), 'Mobile view renders .ae-mtotal summary card');
  assert.ok(m.querySelector('.ae-mcard-kpis') && m.querySelector('.ae-sbar'), 'Mobile cards include 3-column KPI strip and share bar');

  // Grouped by default with tr.gh headers and indented .ae-child-row items
  const groupRows = m.querySelectorAll('table.ae-t tr.gh');
  const childRows = m.querySelectorAll('table.ae-t tr.ae-child-row');
  assert.ok(groupRows.length >= 8, 'Grouped desktop table renders category group header rows');
  assert.strictEqual(childRows.length, 23, 'Expanded groups show all 23 expense rows');
  assert.strictEqual(h.doc.getElementById('ae-grp-btn').getAttribute('aria-pressed'), 'true');

  // Collapse a single group header & persist in localStorage
  const firstGhBtn = m.querySelector('table.ae-t tr.gh [data-ae-gh]');
  const firstCat = firstGhBtn.getAttribute('data-ae-gh');
  firstGhBtn.click();
  const collapsedBtn = m.querySelector('table.ae-t tr.gh [data-ae-gh="' + firstCat + '"]');
  assert.strictEqual(collapsedBtn.getAttribute('aria-expanded'), 'false', 'Clicking group header collapses that category');
  assert.ok(m.querySelectorAll('table.ae-t tr.ae-child-row').length < 23, 'Collapsed group hides its child rows');

  // Expand all / Collapse all controls
  m.querySelector('[data-ae-gh-all="collapse"]').click();
  assert.strictEqual(m.querySelectorAll('table.ae-t tr.ae-child-row').length, 0, 'Collapse all hides all child rows');
  m.querySelector('[data-ae-gh-all="expand"]').click();
  assert.strictEqual(m.querySelectorAll('table.ae-t tr.ae-child-row').length, 23, 'Expand all restores all 23 child rows');

  // Toggle Group by category off -> flat rows with .ae-subline category labels & persisted flag
  h.doc.getElementById('ae-grp-btn').click();
  assert.strictEqual(h.doc.getElementById('ae-grp-btn').getAttribute('aria-pressed'), 'false');
  assert.strictEqual(h.store.get('vr-add-expenses-grp-u1'), '0', 'Grouping preference persists in localStorage');
  assert.strictEqual(m.querySelectorAll('table.ae-t tr.gh').length, 0, 'Ungrouped view removes group headers');
  assert.strictEqual(m.querySelectorAll('table.ae-t tr[data-ae-row]').length, 23, 'Ungrouped view renders 23 flat rows');
  assert.ok(m.querySelector('table.ae-t .ae-subline'), 'Ungrouped rows display category in .ae-subline');

  // Column header sorting: click Expense Item sorts ascending, click again sorts descending
  m.querySelector('[data-ae-sort="name"]').click();
  const nameThAsc = m.querySelector('[data-ae-sort="name"]').parentElement;
  assert.strictEqual(nameThAsc.getAttribute('aria-sort'), 'ascending', 'Name sort starts ascending');
  const firstAscName = m.querySelector('table.ae-t tr[data-ae-row] .ae-item-name').textContent;
  assert.strictEqual(firstAscName, 'Car-Insurance', 'Ascending alphabetical sort puts Car-Insurance first');

  m.querySelector('[data-ae-sort="name"]').click();
  const nameThDesc = m.querySelector('[data-ae-sort="name"]').parentElement;
  assert.strictEqual(nameThDesc.getAttribute('aria-sort'), 'descending', 'Second click reverses name sort to descending');
  const firstDescName = m.querySelector('table.ae-t tr[data-ae-row] .ae-item-name').textContent;
  assert.strictEqual(firstDescName, 'travel', 'Descending alphabetical sort puts travel first');

  // Click Annual header sorts descending (highest first = grossery 400000)
  m.querySelector('[data-ae-sort="annual"]').click();
  assert.strictEqual(m.querySelector('[data-ae-sort="annual"]').parentElement.getAttribute('aria-sort'), 'descending');
  assert.strictEqual(m.querySelector('table.ae-t tr[data-ae-row] .ae-item-name').textContent, 'grossery');

  // Synced mobile sort select + direction toggle + More tools drawer
  const sortSel = h.doc.getElementById('ae-sort-sel');
  assert.strictEqual(sortSel.value, 'annual', 'Mobile sort select stays synced with table sort key');
  sortSel.value = 'monthly';
  m._listeners.change.forEach(fn => fn({ target: sortSel }));
  assert.strictEqual(h.win.VRAddExpenses.getSort().key, 'monthly');
  assert.strictEqual(m.querySelector('[data-ae-sort="monthly"]').parentElement.getAttribute('aria-sort'), 'descending');

  h.doc.getElementById('ae-sort-dir').click();
  assert.strictEqual(h.win.VRAddExpenses.getSort().dir, 1);
  assert.strictEqual(m.querySelector('[data-ae-sort="monthly"]').parentElement.getAttribute('aria-sort'), 'ascending');
  assert.strictEqual(h.doc.getElementById('ae-sort-dir').textContent, '▲');

  const toolsBtn = h.doc.getElementById('ae-tools-btn');
  assert.strictEqual(toolsBtn.getAttribute('aria-expanded'), 'false');
  toolsBtn.click();
  assert.strictEqual(toolsBtn.getAttribute('aria-expanded'), 'true');
  assert.ok(h.doc.getElementById('ae-more').classList.contains('open'), 'More tools drawer toggles open');

  // Formula-safe CSV export via #ae-csv-btn
  h.doc.getElementById('ae-csv-btn').click();
  assert.ok(h.ctx.__lastCsvBlob && h.ctx.__lastCsvBlob.parts[0].includes('S.No.'), 'CSV export generates Blob with header');
  assert.ok(h.ctx.__lastCsvBlob.parts[0].includes('"grossery"'), 'CSV export includes expense items');
  assert.ok(h.ctx.__lastCsvBlob.parts[0].includes('"Total"'), 'CSV export includes summary row');

  // Read-only RBAC allows sorting/grouping/expand/CSV while disabling write actions
  assert.ok(
    appJs.includes('[data-ae-sort],[data-ae-sortdir],[data-ae-tools],[data-ae-grp],[data-ae-gh],[data-ae-gh-all],[data-ae-csv],[data-ae-reset]'),
    'app.js read-only allowlist permits non-mutating Add Expenses table & toolbar controls'
  );
  h.win.VR_ACCESS = { permissions: ['read_data', 'access_goal_planner', 'access_policies'] };
  h.ctx.VR_ACCESS = h.win.VR_ACCESS;
  h.ctx.render();
  assert.strictEqual(h.doc.getElementById('ae-add-btn').disabled, true, 'Write buttons disabled for read-only user');
  assert.strictEqual(h.doc.getElementById('ae-cat-btn').disabled, true, '+ Add Category disabled for read-only user');
  assert.strictEqual(h.doc.getElementById('ae-csv-btn').disabled, false, 'CSV export remains enabled for read-only user');
  assert.strictEqual(h.doc.getElementById('ae-grp-btn').disabled, false, 'Group toggle remains enabled for read-only user');
  h.doc.getElementById('ae-grp-btn').click();
  assert.strictEqual(h.win.VRAddExpenses.getGrouped(), true, 'Read-only user can toggle category grouping');
});

test('Client-driven expense profiles migrate legacy data, isolate clients, support drawer CRUD, compare view, planner suggestions, CSV client naming, and read-only RBAC', () => {
  // 1. Legacy single-list migration preserves items and custom categories in first client profile
  const h = makeDomHarness({ prod: true });
  h.win.gppClientList = () => [{ id: 'gp1', name: 'Sharma Family' }, { id: 'gp2', name: 'Verma Household' }];
  h.win.fhpClientList = () => [{ id: 'rp1', name: 'Verma Household' }, { id: 'rp2', name: 'Patel Home' }];
  h.store.set('vr-add-expenses-u1', JSON.stringify([{ id: 'leg1', name: 'Club Fee', category: 'Clubs', frequency: 'annual', annual: 24000, monthly: 2000 }]));
  h.store.set('vr-add-expenses-seeded-u1', '1');
  h.store.set('vr-add-expenses-cats-u1', JSON.stringify(['Clubs']));

  h.ctx.UI.tab = 'Add Expenses';
  h.ctx.render();

  const initialClients = h.win.VRAddExpenses.getClients();
  assert.strictEqual(initialClients.length, 1, 'Creates initial client profile from legacy store');
  assert.strictEqual(initialClients[0].name, 'Verma Household', 'Seeds initial client name from existing Retirement Planner client when available');
  assert.strictEqual(h.win.expClientList().length, 1, 'Exposes window.expClientList() matching Goal/Retirement Planner');
  assert.ok(h.win.VRAddExpenses.getCustomCategories().includes('Clubs'), 'Migrates legacy custom categories');
  assert.strictEqual(h.doc.getElementById('ae-kpi-annual').textContent, '₹ 24,000', 'Migrates legacy expense items accurately');

  // 2. Header client trigger opens wide Goal Planner-style drawer #aep-drawer (no standalone close button)
  const trigger = h.doc.getElementById('aep-sel');
  assert.ok(trigger, 'Header renders client switcher trigger #aep-sel');
  assert.strictEqual(trigger.getAttribute('aria-expanded'), 'false');
  trigger.click();
  const overlay = h.doc.getElementById('aep-drawer-overlay');
  assert.strictEqual(overlay.hidden, false, 'Clicking client trigger opens drawer overlay');
  assert.strictEqual(h.doc.getElementById('aep-sel').getAttribute('aria-expanded'), 'true');
  assert.ok(h.doc.getElementById('aep-drawer').classList.contains('gpp-drawer-wide'), 'Expense client drawer matches Goal Planner wide drawer');
  assert.strictEqual(h.doc.querySelector('#aep-drawer .aep-close-btn'), null, 'No extra standalone close button in #aep-drawer');
  assert.strictEqual(h.doc.querySelector('#aep-drawer .aep-c-sub'), null, 'No extra source subtitle under client names');
  assert.ok(h.doc.querySelector('#aep-drawer details.gpp-kebab'), 'Row actions use Goal Planner kebab menu');

  // Last remaining client cannot be deleted
  const cantDel = h.win.VRAddExpenses.deleteClient(initialClients[0].id);
  assert.strictEqual(cantDel.ok, false, 'Cannot delete the only remaining client');

  // 3. Add client via Goal Planner-parity dialog (no planner quick-picks or default-expenses checkbox)
  h.doc.getElementById('aep-add-client-btn').click();
  const dg = h.doc.getElementById('dg');
  assert.strictEqual(dg.open, true, 'Add Client opens dialog');
  assert.strictEqual(dg.querySelector('[data-aep-pick]'), null, 'Planner quick-pick suggestions removed');
  assert.strictEqual(dg.querySelector('.aep-suggest'), null, 'Planner suggestions container removed');
  assert.strictEqual(dg.querySelector('#aep-f-seed'), null, 'Default-expenses checkbox removed from Add Client dialog');
  h.doc.getElementById('aep-f-name').value = 'Sharma Family';
  h.doc.getElementById('aep-client-form')._listeners.submit.forEach(fn => fn({ preventDefault() {} }));
  assert.strictEqual(dg.open, false);

  // New client starts clean (0 items) and isolates data & custom categories
  const active2 = h.win.VRAddExpenses.getActiveClient();
  assert.strictEqual(active2.name, 'Sharma Family');
  assert.strictEqual(h.doc.getElementById('ae-kpi-count').textContent, '0', 'New client starts clean with 0 expenses');
  assert.strictEqual(h.win.VRAddExpenses.getCustomCategories().length, 0, 'New client does not inherit other client custom categories');

  // Validation: reject empty and case-insensitive duplicate
  assert.strictEqual(h.win.VRAddExpenses.addClient('   ').ok, false);
  assert.strictEqual(h.win.VRAddExpenses.addClient('sharma family').ok, false);

  // Add seeded client directly via API
  const seededAdd = h.win.VRAddExpenses.addClient('Patel Home', { seedDefaults: true, source: 'retirement' });
  assert.strictEqual(seededAdd.ok, true);
  assert.strictEqual(h.doc.getElementById('ae-kpi-annual').textContent, '₹ 17,13,600', 'Seeded client receives all 23 default expenses');

  // Rename & duplicate
  const renRes = h.win.VRAddExpenses.renameClient(seededAdd.client.id, 'Patel Household');
  assert.strictEqual(renRes.ok, true);
  assert.strictEqual(h.doc.getElementById('ae-active-client-name').textContent, 'Patel Household');

  const dupRes = h.win.VRAddExpenses.duplicateClient(seededAdd.client.id);
  assert.strictEqual(dupRes.ok, true);
  assert.ok(dupRes.client.name.includes('copy'), 'Duplicate appends copy suffix');
  assert.strictEqual(dupRes.client.totalAnnual, 1713600, 'Duplicate copies all expense items');

  // CSV export includes active client name in filename and CSV rows
  const csvFile = h.win.VRAddExpenses.exportCsv();
  assert.strictEqual(csvFile, 'Vriddhi-Expenses-Patel-Household.csv', 'CSV filename includes active client name');
  assert.ok(h.ctx.__lastCsvBlob.parts[0].includes('"Client"'), 'CSV header includes Client column');
  assert.ok(h.ctx.__lastCsvBlob.parts[0].includes('"Patel Household"'), 'CSV rows include active client name');

  // Drawer search & comparison view
  h.win.VRAddExpenses.openClientsDrawer();
  const portal = h.doc.getElementById('aep-drawer-portal');
  const searchIn = h.doc.getElementById('aep-search');
  searchIn.value = 'Verma';
  portal._listeners.input.forEach(fn => fn({ target: searchIn }));
  assert.strictEqual(portal.querySelectorAll('tr.aep-row').length, 1, 'Drawer search filters client list');
  searchIn.value = '';
  portal._listeners.input.forEach(fn => fn({ target: searchIn }));
  assert.strictEqual(portal.querySelectorAll('tr.aep-row').length, 4);

  const chks = portal.querySelectorAll('[data-aep-sel]');
  chks[0].checked = true;
  portal._listeners.change.forEach(fn => fn({ target: chks[0] }));
  chks[2].checked = true;
  portal._listeners.change.forEach(fn => fn({ target: chks[2] }));
  portal.querySelector('[data-aep="compare"]').click();
  assert.ok(portal.querySelector('[data-aep-compare="1"]'), 'Compare mode renders side-by-side client comparison table');
  assert.ok(portal.textContent.includes('Verma Household') && portal.textContent.includes('Patel Household'));
  portal.querySelector('[data-aep="cmpback"]').click();
  assert.ok(portal.querySelector('table.aep-table'), 'Back button returns to client list');

  // Delete active client switches cleanly to a remaining client
  const beforeDelId = h.win.VRAddExpenses.getActiveClient().id;
  const delRes = h.win.VRAddExpenses.deleteClient(beforeDelId);
  assert.strictEqual(delRes.ok, true);
  assert.notStrictEqual(h.win.VRAddExpenses.getActiveClient().id, beforeDelId, 'Deleting active client switches to another client');

  // Read-only RBAC allows opening drawer, switching clients, and CSV while blocking client mutations
  assert.ok(
    appJs.includes('[data-aep-drawer-trigger]') && appJs.includes('[data-aep-sel]'),
    'app.js allowReadOnlyControl permits non-mutating client switcher & compare controls'
  );
  h.win.VR_ACCESS = { permissions: ['read_data', 'access_goal_planner', 'access_policies'] };
  h.ctx.VR_ACCESS = h.win.VR_ACCESS;
  h.ctx.render();
  assert.strictEqual(h.doc.getElementById('aep-add-client-btn').disabled, true, 'Add Client disabled for read-only user');
  assert.strictEqual(h.win.VRAddExpenses.addClient('Blocked').ok, false, 'Read-only user cannot add client');
  assert.strictEqual(h.win.VRAddExpenses.renameClient(initialClients[0].id, 'Blocked').ok, false, 'Read-only user cannot rename client');
  assert.strictEqual(h.win.VRAddExpenses.duplicateClient(initialClients[0].id).ok, false, 'Read-only user cannot duplicate client');
  assert.strictEqual(h.win.VRAddExpenses.deleteClient(initialClients[0].id).ok, false, 'Read-only user cannot delete client');
  assert.strictEqual(h.win.VRAddExpenses.switchClient(active2.id), true, 'Read-only user can switch clients transiently');
  assert.strictEqual(h.win.VRAddExpenses.getActiveClient().id, active2.id);
  h.win.VRAddExpenses.closeClientsDrawer();
});

test('Expense Planner -> Clients inline view supports KPIs, status tabs, sorting, details expand, reset, and zero Filters/Hide toggle', () => {
  const h = makeDomHarness({ prod: true });
  h.ctx.UI.tab = 'Add Expenses';
  h.ctx.render();

  const c1 = h.win.VRAddExpenses.getActiveClient();
  const c2 = h.win.VRAddExpenses.addClient('Zeta Empty', { seedDefaults: false });
  assert.strictEqual(c2.ok, true);
  const c3 = h.win.VRAddExpenses.addClient('Alpha Budget', { seedDefaults: true, source: 'goal' });
  assert.strictEqual(c3.ok, true);

  h.win.VRAddExpenses.openView('clients');
  const pg = h.doc.getElementById('ep-clients-pg');
  assert.ok(pg, 'Inline Expense Clients page renders');
  assert.ok(!pg.querySelector('.gpp-mob-flt'), 'No Filters/Hide toggle button on Expense Clients');
  assert.ok(pg.querySelector('.gpp-kpis'), 'Renders compact 4-metric KPI strip');
  assert.strictEqual(pg.querySelectorAll('.gpp-kpi').length, 4);
  assert.strictEqual(pg.querySelectorAll('tr.aep-row').length, 3, 'Shows all 3 clients initially');

  // Status tab filtering
  pg.querySelector('[data-aep="st:empty"]').click();
  assert.strictEqual(h.doc.getElementById('ep-clients-pg').querySelectorAll('tr.aep-row').length, 1, 'Empty tab filters to 1 empty client');
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="st:with"]').click();
  assert.strictEqual(h.doc.getElementById('ep-clients-pg').querySelectorAll('tr.aep-row').length, 2, 'With expenses tab filters to 2 clients');
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="st:all"]').click();

  // Search + Reset empty state
  const searchIn = h.doc.getElementById('ep-c-search');
  searchIn.value = 'zz-no-match';
  h.doc.getElementById('m')._listeners.input.forEach(fn => fn({ target: searchIn }));
  assert.ok(h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="fltreset"]'), 'Zero-match state renders Reset button');
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="fltreset"]').click();
  assert.strictEqual(h.doc.getElementById('ep-clients-pg').querySelectorAll('tr.aep-row').length, 3, 'Reset restores all clients');

  // Sorting asc -> desc -> default
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="sort:name"]').click();
  let rows = h.doc.getElementById('ep-clients-pg').querySelectorAll('tr.aep-row');
  assert.ok(rows[0].textContent.includes('Alpha Budget'), 'Ascending name sort puts Alpha Budget first');
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="sort:name"]').click();
  rows = h.doc.getElementById('ep-clients-pg').querySelectorAll('tr.aep-row');
  assert.ok(rows[0].textContent.includes('Zeta Empty'), 'Descending name sort puts Zeta Empty first');
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="sort:name"]').click();
  assert.strictEqual(h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="sort:name"]').classList.contains('is-asc'), false, 'Third click clears sort');

  // Details row expand toggle
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="det:' + c1.id + '"]').click();
  assert.ok(h.doc.getElementById('ep-clients-pg').querySelector('[data-aep-detail="' + c1.id + '"]'), 'Eye icon expands client detail row');

  // Read-only allowlist includes new non-mutating controls
  assert.ok(
    appJs.includes('[data-aep^="sort:"]') &&
    appJs.includes('[data-aep^="st:"]') &&
    appJs.includes('[data-aep^="det:"]') &&
    appJs.includes('[data-aep="qclear"]') &&
    appJs.includes('[data-aep="fltreset"]') &&
    appJs.includes('[data-aep-sel-all]'),
    'app.js read-only allowlist permits sort, status tab, details, clear, reset, and select-all controls'
  );
  // Clicking client name switches active client and navigates to Add Expenses view
  h.doc.getElementById('ep-clients-pg').querySelector('[data-aep="switch:' + c2.client.id + '"]').click();
  assert.strictEqual(h.win.VRAddExpenses.getView(), 'add', 'Clicking client row switches into Add Expenses workspace');
  assert.strictEqual(h.win.VRAddExpenses.getActiveClient().id, c2.client.id);
  assert.ok(h.doc.getElementById('add-exp-pg'));
});

test('Expense Planner -> Dashboard renders financial analyst KPIs, sinking fund, inflation/FI stress test, Pareto/category drill-down, cross-planner bridge, and read-only RBAC', () => {
  const h = makeDomHarness({ width: 1280, prod: true });
  h.ctx.S.fh = { v: { monthly: 120000, houseInflation: 7 } };
  h.ctx.S.assets = [{ value: 1200000 }];
  h.ctx.render();

  const side = h.doc.getElementById('vr-side');
  side.querySelector('[data-side-acc="expense-planner"]').click();
  const dashNav = side.querySelector('[data-side-nav="exp:dashboard"]');
  assert.ok(dashNav, 'Desktop sidebar renders Dashboard sub-item under Expense Planner');
  dashNav.click();
  h.win.VRNavSidebar.refresh();

  assert.strictEqual(h.ctx.UI.tab, 'Add Expenses');
  assert.strictEqual(h.win.VRAddExpenses.getView(), 'dashboard');
  assert.strictEqual(h.win.VRMobileDrawer.getRoute().id, 'exp:dashboard');
  assert.ok(h.doc.getElementById('vr-side-bc').textContent.includes('Dashboard'), 'Breadcrumb updates to Expense Planner › Dashboard');

  const dashPg = h.doc.getElementById('exp-dash-pg');
  assert.ok(dashPg, 'Renders #exp-dash-pg Dashboard container');
  assert.ok(dashPg.querySelector('.hp-head.ae-head'), 'Uses Holdings-style .hp-head page header');
  assert.ok(dashPg.querySelector('#aep-sel.gpp-client-trigger'), 'Includes Goal Planner-parity client switcher trigger');

  // Verify exact financial analyst math on default 23 expenses (17,13,600 annual)
  const metrics = h.win.VRAddExpenses.analytics();
  assert.strictEqual(metrics.totalAnnual, 1713600);
  assert.strictEqual(metrics.avgMonthly, 142800);
  assert.strictEqual(metrics.dailyBurn, Math.round(1713600 / 365));
  assert.strictEqual(metrics.emergency6m, 856800);
  assert.strictEqual(metrics.emergency12m, 1713600);
  assert.strictEqual(metrics.annualBilledAnnual + metrics.monthlyBilledAnnual, 1713600);
  assert.strictEqual(metrics.sinkingFundMonthly, Math.round(metrics.annualBilledAnnual / 12));
  assert.strictEqual(metrics.buckets.essential.annual + metrics.buckets.protection.annual + metrics.buckets.discretionary.annual, 1713600);
  assert.strictEqual(metrics.paretoTop5.length, 5);
  assert.strictEqual(metrics.paretoTop5[0].name, 'grossery', 'Largest expense driver ranked #1');
  assert.strictEqual(metrics.crossPlanner.rpMonthly, 120000);
  assert.strictEqual(metrics.crossPlanner.rpDiffMonthly, 22800);

  assert.ok(metrics.crossPlanner.runwayMonths > 8, 'Computes Goal Planner portfolio runway in months');
  assert.strictEqual(h.doc.getElementById('aed-kpi-monthly').textContent, '₹ 1,42,800', 'Normalized Monthly KPI displays exact run-rate');
  assert.ok(h.doc.getElementById('aed-sinking-val').textContent.includes('₹'), 'Displays monthly sinking-fund sweep');
  assert.ok(dashPg.textContent.includes('exceeds Retirement Planner'), 'Analyst bridge flags overspend vs Retirement Planner assumption');
  assert.ok(dashPg.querySelector('.aed-dw svg').innerHTML.includes('<circle'), 'Donut SVG renders category arcs');

  // Interactive simulator controls: preset inflation rate, horizon, lifestyle trim, and donut mode
  dashPg.querySelector('[data-aed-inf="8"]').click();
  h.doc.getElementById('exp-dash-pg').querySelector('[data-aed-hor="20"]').click();
  h.doc.getElementById('exp-dash-pg').querySelector('[data-aed-trim="15"]').click();
  const trimBaseline = Math.round(metrics.totalAnnual - metrics.buckets.discretionary.annual * 0.15);
  const expectedMult20 = Math.pow(1.08, 20);
  assert.strictEqual(h.doc.getElementById('aed-proj-mult').textContent, expectedMult20.toFixed(2) + '×', 'Simulator updates cost multiplier accurately');
  assert.ok(h.doc.getElementById('aed-proj-mo').textContent.includes('₹'), 'Simulator updates projected monthly spend');
  assert.ok(h.doc.getElementById('exp-dash-pg').textContent.includes('-15% discretionary trim'), 'Simulator shows adjusted baseline summary');
  assert.ok(trimBaseline < metrics.totalAnnual, 'Discretionary trim reduces annual baseline');

  // Category bar drill-down opens Add Expenses pre-filtered to that category
  h.doc.getElementById('exp-dash-pg').querySelector('[data-aed-cat="Groceries"]').click();
  assert.strictEqual(h.win.VRAddExpenses.getView(), 'add', 'Category click drills down into Add Expenses');
  assert.strictEqual(h.win.VRAddExpenses.getFilters().category, 'Groceries', 'Drill-down filters Add Expenses by clicked category');

  // Manage Expenses button switches to Add Expenses; clean client shows empty dashboard state
  h.win.VRAddExpenses.openView('dashboard');
  const emptyC = h.win.VRAddExpenses.addClient('Clean Dashboard Client', { seedDefaults: false });
  assert.strictEqual(emptyC.ok, true);
  assert.ok(h.doc.getElementById('exp-dash-pg').textContent.includes('No expenses to analyze yet'), 'Client with 0 items shows clean empty-state prompt');

  // Switch back to seeded client and verify read-only RBAC allows analytics & simulator interaction
  h.win.VRAddExpenses.switchClient(h.win.VRAddExpenses.getClients()[0].id);
  assert.ok(
    appJs.includes('[data-aed-inf],[data-aed-hor],[data-aed-trim],[data-aed-cat],[data-aed-donut],[data-aed-to]') &&
    appJs.includes("'aed-inf-range'"),
    'app.js read-only allowlist permits non-mutating Dashboard simulator and drill-down controls'
  );
  h.win.VR_ACCESS = { permissions: ['read_data', 'access_goal_planner', 'access_policies'] };
  h.ctx.VR_ACCESS = h.win.VR_ACCESS;
  h.ctx.render();
  assert.strictEqual(h.doc.getElementById('ae-add-btn').disabled, true, 'Write CTA disabled on Dashboard for read-only user');
  assert.strictEqual(h.doc.getElementById('exp-dash-pg').querySelector('[data-aed-donut="annual"]').disabled, false, 'Donut toggle enabled for read-only user');
  h.doc.getElementById('exp-dash-pg').querySelector('[data-aed-donut="annual"]').click();
  assert.ok(h.doc.getElementById('exp-dash-pg').textContent.includes('Annual Total'), 'Read-only user can toggle Donut view to Annual');
});

console.log(`\nAll ${passed}/${passed} Add Expenses tests passed.`);

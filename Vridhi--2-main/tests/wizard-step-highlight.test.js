#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const dsCss = fs.readFileSync(path.join(ROOT, 'modules', 'theme', 'design-system.css'), 'utf8');
const baseCss = fs.readFileSync(path.join(ROOT, 'modules', 'app-shell', 'base.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const wizardJs = fs.readFileSync(path.join(ROOT, 'modules', 'holding-form-wizard', 'wizard.js'), 'utf8');
const uiWizardFlowJs = fs.readFileSync(path.join(ROOT, 'modules', 'retirement-planner', 'ui-wizard-flow.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  PASS:', name);
}

console.log('Running Wizard Step Highlighting verification tests...');

test('index.html loads bumped base.css cache buster and keeps design-system.css?v=1', () => {
  assert.ok(html.includes('modules/app-shell/base.css?v=164'), 'base.css?v=164 link expected');
  assert.ok(html.includes('modules/theme/design-system.css?v=1'), 'design-system.css?v=1 link must be preserved');
});

test('design-system.css highlights active wizard steps (1..N) with accent fill and no bolding', () => {
  const start = dsCss.indexOf('/* Wizard Step Tabs (Retirement Planner, Goal Planner Holding Form & Policy Dialog) */');
  const end = dsCss.indexOf('/* Toast Notification');
  assert.ok(start > -1 && end > start, 'Wizard Step Tabs block missing in design-system.css');
  const block = dsCss.slice(start, end);

  assert.ok(!/font-weight\s*:\s*(600|700|800)/.test(block), 'Wizard Step Tabs must not bold active steps (no 600/700/800 weight)');
  assert.ok(/font-weight\s*:\s*500\s*;/.test(block), 'Wizard Step Tabs should use uniform font-weight: 500');
  assert.ok(block.includes(':not(#_):not(#_)'), 'Wizard Step Tabs must outrank secondary dialog button :not(#padd) rule');
  assert.ok(block.includes(':is(.wzt:not(.fh-sub), .vp-tabs) button:is(.on, [aria-selected="true"], [aria-current="step"])'), 'Active step selector must support .on, [aria-selected="true"], and [aria-current="step"]');
  assert.ok(block.includes('background: var(--ds-accent) !important;'), 'Active step must highlight with --ds-accent background');
  assert.ok(block.includes('color: var(--ds-accent-on) !important;'), 'Active step must use --ds-accent-on contrast text');
  assert.ok(block.includes('[data-ubt="soft"]'), 'Soft button style preference should also highlight active steps');
  assert.ok(block.includes('[data-ubt="outline"]'), 'Outline button style preference should also highlight active steps');
});

test('base.css highlights active dialog step tabs in Minimal theme without bolding and has balanced braces', () => {
  const opens = (baseCss.match(/\{/g) || []).length;
  const closes = (baseCss.match(/\}/g) || []).length;
  assert.strictEqual(opens, closes, `Unbalanced braces in base.css: ${opens} vs ${closes}`);

  assert.ok(baseCss.includes('dialog .wzt:not(.fh-sub) button:is([aria-pressed=true],[aria-selected=true],[aria-current],.on,.act,.sel,.active){background:var(--e-ac)!important;color:var(--e-on-ac)!important;border:1px solid var(--e-ac)!important;border-radius:8px!important;font-weight:500}'), 'Minimal theme must highlight active numbered dialog step tabs');
  assert.ok(baseCss.includes('dialog .wzt.fh-sub button:is([aria-pressed=true],[aria-selected=true],[aria-current],.on,.act,.sel,.active){background:var(--e-hov)!important;color:var(--e-ac)!important;border:1px solid var(--e-ac)!important;border-radius:8px!important;font-weight:500}'), 'Minimal theme sub-pills must highlight softly without bolding');
});

test('Goal Planner Holding Form wizard (wizard.js) preserves step navigation and aria-selected state', () => {
  const listeners = {};
  function makeEl(tag) {
    const attrs = {};
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      attributes: attrs,
      children: [],
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        contains(c) { return this._set.has(c); }
      },
      style: {},
      textContent: '',
      _innerHTML: '',
      tabIndex: 0,
      setAttribute(k, v) { attrs[String(k)] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
      removeAttribute(k) { delete attrs[k]; },
      appendChild(c) { this.children.push(c); return c; },
      insertBefore(c) { this.children.unshift(c); return c; },
      insertAdjacentElement(_pos, c) { this.children.push(c); return c; },
      addEventListener() {},
      closest(sel) {
        if (sel === 'form') return form;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '.hs') return sections;
        if (sel === '[data-wzs]') return stepButtons;
        return [];
      },
      querySelector(sel) {
        if (sel === 'h2') return h2;
        if (sel === '.tb') return tb;
        if (sel === 'h3') return { textContent: 'Details' };
        if (sel === '#fn') return {};
        if (sel === '#fv') return { value: '100000' };
        if (sel === '#fc') return { selectedOptions: [{ textContent: 'Mutual Funds' }] };
        if (sel === '#pvin') return pvBox;
        return null;
      }
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return this._innerHTML; },
      set(val) {
        this._innerHTML = String(val);
        if (this.className === 'wzt') {
          const matches = [...this._innerHTML.matchAll(/data-wzs="(\d+)"[^>]*><span class="wzn">(\d+\. )<\/span>([^<]+)/g)];
          stepButtons = matches.map(m => {
            const btn = makeEl('button');
            btn.setAttribute('role', 'tab');
            btn.setAttribute('data-wzs', m[1]);
            btn.textContent = m[2] + m[3];
            return btn;
          });
        }
      }
    });
    return el;
  }

  let stepButtons = [];
  const h2 = makeEl('h2');
  const tb = makeEl('div');
  const pvBox = makeEl('div');
  const sections = [1, 2, 3, 4].map(() => makeEl('section'));
  const form = makeEl('form');
  form.id = 'fm';

  const document = {
    body: makeEl('body'),
    createElement: makeEl,
    getElementById: () => null,
    querySelector(sel) {
      if (sel === 'dialog form#fm:not([data-wz])') return form;
      return null;
    },
    addEventListener(type, fn) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    }
  };

  let observerCb = null;
  class MutationObserver {
    constructor(cb) { observerCb = cb; }
    observe() {}
  }

  const sandbox = {
    document,
    MutationObserver,
    requestAnimationFrame: fn => { fn(); return 1; },
    setTimeout,
    console
  };
  vm.runInNewContext(wizardJs, sandbox);
  assert.ok(observerCb, 'MutationObserver should be registered');
  observerCb();

  assert.strictEqual(stepButtons.length, 5, 'Goal Planner should build 5 steps (1..5)');
  assert.strictEqual(stepButtons[0].getAttribute('aria-selected'), 'true');
  assert.strictEqual(stepButtons[1].getAttribute('aria-selected'), 'false');
  assert.strictEqual(form.getAttribute('data-wz'), '1');

  const clickHandler = listeners.click[0];
  let prevented = false;
  clickHandler({
    target: { closest: sel => (sel.includes('[data-wzs]') ? stepButtons[2] : null) },
    preventDefault: () => { prevented = true; }
  });
  assert.strictEqual(prevented, true);
  assert.strictEqual(form.getAttribute('data-wz'), '3', 'Clicking step 3 must switch wizard to step 3');
  assert.strictEqual(stepButtons[2].getAttribute('aria-selected'), 'true');
  assert.strictEqual(stepButtons[0].getAttribute('aria-selected'), 'false');
  assert.strictEqual(stepButtons[2].tabIndex, 0);
  assert.strictEqual(stepButtons[0].tabIndex, -1);
});

test('Retirement Planner wizard flow sets aria-selected and aria-current="step" cleanly', () => {
  assert.ok(uiWizardFlowJs.includes('b.setAttribute("aria-selected", String(on))'), 'Retirement planner must keep aria-selected sync');
  assert.ok(uiWizardFlowJs.includes('if (on) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current")'), 'Retirement planner must keep aria-current="step" sync');
});

console.log(`All ${passed} wizard-step-highlight tests passed.`);

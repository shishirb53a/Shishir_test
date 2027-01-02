#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const uiCss = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'ui.css'), 'utf8');
const engineSource = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'engine.js'), 'utf8');
const rpUiSource = [
  'ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js',
  'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'
].map(f => fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', f), 'utf8')).join('\n');
const landingSource = fs.readFileSync(path.join(rootDir, 'modules', 'landing', 'landing.js'), 'utf8');

const harnessSrc = fs.readFileSync(path.join(__dirname, 'retirement-add-person-flow.test.js'), 'utf8');
const harnessCode = harnessSrc.split('\n').slice(13, 453).join('\n');
const { createHarness, buildValidPlan } = new Function(
  'engineSource', 'rpUiSource', 'landingSource', 'vm', 'console', 'Intl', 'Date', 'JSON',
  'Object', 'Array', 'String', 'Number', 'Math', 'Set', 'Map', 'RegExp', 'Error',
  'isFinite', 'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent',
  harnessCode + '\nreturn { createHarness, buildValidPlan };'
)(engineSource, rpUiSource, landingSource, vm, console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent);

function makeEnv(overrides = {}) {
  const pre = createHarness();
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '45', retire: '58', until: '85', corpus: '30000000', monthly: '100000', children: '0',
    lumpCount: '0'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: {
      active: 'p1',
      profiles: {
        p1: { name: 'P1', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'p1', ids: [] } }
      }
    },
    assets: [],
    members: [{ id: 1, name: 'P1', role: 'Self', age: 45 }],
    policies: []
  });
  return env;
}

function openLumpTab(env) {
  env.ctx.fhOpen('status');
  env.doc.getElementById('fh-t-planning').click();
  env.doc.querySelector('[data-fh-plan="lump"]').click();
}

// 1. Cache-buster and compact editor styles are wired
assert.ok(html.includes('modules/retirement-planner/ui.css?v=145'), 'ui.css?v=145 expected');
assert.ok(html.includes('modules/retirement-planner/ui-wizard.js?v=179'), 'ui-wizard.js?v=179 expected');
assert.ok(uiCss.includes('.fh-lump-stream{padding:12px 14px;margin:8px 0}'), 'Compact lump editor card styling present');

// 2. Clicking + Add Lump Sum scrolls dialog so the entire editor card clears the sticky footer
(function testAddLumpSumScrollsWholeEditorIntoView() {
  const env = makeEnv();
  openLumpTab(env);

  const dlg = env.dg;
  dlg.clientHeight = 660;
  dlg.scrollTop = 100;
  dlg.getBoundingClientRect = () => ({ top: 40, bottom: 700, height: 660, left: 0, right: 560, width: 560 });

  const h2 = dlg.querySelector('h2');
  const tb = dlg.querySelector('.tb');
  h2.getBoundingClientRect = () => ({ top: 40, bottom: 96, height: 56 });
  tb.getBoundingClientRect = () => ({ top: 636, bottom: 700, height: 64 });

  // Override querySelector for the newly rendered editor card geometry (simulating below-the-fold card)
  const origQuery = dlg.querySelector.bind(dlg);
  let cardHeight = 290;
  let cardDocTop = 580; // visible bottom of dialog minus footer+padding = 700 - 64 - 10 = 626
  const attachCardRect = k => {
    const card = origQuery(`[data-fh-lump-stream="${k}"]`);
    if (card) {
      card.getBoundingClientRect = () => {
        const top = cardDocTop - (dlg.scrollTop - 100);
        return { top, bottom: top + cardHeight, height: cardHeight };
      };
    }
    const label = env.doc.getElementById(`fh-lumpLabel${k}`);
    if (label) {
      const origFocus = label.focus.bind(label);
      label.focusCalls = [];
      label.focus = opts => {
        label.focusCalls.push(opts || null);
        return origFocus(opts);
      };
    }
  };

  // Spy on add by wrapping renderLumpSumTable indirectly via Mutation or pre-check after first click:
  // Re-wire card rect on click of #fh-lumpadd before scroll helper measures by intercepting card creation
  const editors = env.doc.getElementById('fh-lump-editors');
  let sawInnerWrite = false;
  const ownDesc = Object.getOwnPropertyDescriptor(editors, 'innerHTML');
  Object.defineProperty(editors, 'innerHTML', {
    get() { return ownDesc && ownDesc.get ? ownDesc.get.call(editors) : ''; },
    set(val) {
      sawInnerWrite = true;
      if (ownDesc && ownDesc.set) ownDesc.set.call(editors, val);
      attachCardRect(1);
    },
    configurable: true
  });

  env.doc.getElementById('fh-lumpadd').click();
  assert.ok(sawInnerWrite, 'Lump sum editor HTML rendered on + Add Lump Sum');

  const card1 = origQuery('[data-fh-lump-stream="1"]');
  assert.strictEqual(card1.hidden, false, 'New lump sum editor card is visible');
  const finalRect = card1.getBoundingClientRect();
  const visTop = 40 + 56 + 10;
  const visBot = 700 - 64 - 10; // 626
  assert.ok(finalRect.top >= visTop, `Editor top (${finalRect.top}) clears sticky header (${visTop})`);
  assert.ok(finalRect.bottom <= visBot + 0.01, `Editor bottom (${finalRect.bottom}) clears sticky footer (${visBot})`);
  assert.ok(dlg.scrollTop > 100, `Dialog scrolled down (${dlg.scrollTop}) so all fields are visible`);
  assert.strictEqual(env.doc.activeElement, env.doc.getElementById('fh-lumpLabel1'), 'Focus moved to Source field');
})();

// 3. Very compact viewport taller than unobstructed height aligns editor top below sticky header
(function testShortViewportAlignsCardTopBelowHeader() {
  const env = makeEnv();
  openLumpTab(env);

  const dlg = env.dg;
  dlg.clientHeight = 360;
  dlg.scrollTop = 120;
  dlg.getBoundingClientRect = () => ({ top: 20, bottom: 380, height: 360, left: 0, right: 400, width: 400 });
  dlg.querySelector('h2').getBoundingClientRect = () => ({ top: 20, bottom: 72, height: 52 });
  dlg.querySelector('.tb').getBoundingClientRect = () => ({ top: 320, bottom: 380, height: 60 });

  const editors = env.doc.getElementById('fh-lump-editors');
  const ownDesc = Object.getOwnPropertyDescriptor(editors, 'innerHTML');
  Object.defineProperty(editors, 'innerHTML', {
    get() { return ownDesc && ownDesc.get ? ownDesc.get.call(editors) : ''; },
    set(val) {
      if (ownDesc && ownDesc.set) ownDesc.set.call(editors, val);
      const card = dlg.querySelector('[data-fh-lump-stream="1"]');
      if (card) {
        card.getBoundingClientRect = () => {
          const top = 310 - (dlg.scrollTop - 120);
          return { top, bottom: top + 310, height: 310 };
        };
      }
    },
    configurable: true
  });

  env.doc.getElementById('fh-lumpadd').click();
  const card1 = dlg.querySelector('[data-fh-lump-stream="1"]');
  const finalRect = card1.getBoundingClientRect();
  const visTop = 20 + 52 + 10; // 82
  assert.ok(Math.abs(finalRect.top - visTop) < 0.01, `Short viewport aligns editor top (${finalRect.top}) below sticky header (${visTop})`);
})();

// 4. Fallback environment without layout measurements calls card.scrollIntoView({ block: 'nearest' })
(function testFallbackCallsScrollIntoViewOnEditorCard() {
  const env = makeEnv({
    lumpCount: '1', lumpLabel1: 'Bonus', lumpAmount1: '500000',
    lumpYear1: String(new Date().getFullYear() + 2), lumpRate1: '6', lumpTreatment1: 'keep'
  });
  openLumpTab(env);

  const card1 = env.doc.querySelector('[data-fh-lump-stream="1"]');
  const calls = [];
  card1.scrollIntoView = opts => calls.push(opts);

  env.doc.querySelector('[data-fh-lump-edit="1"]').click();
  assert.strictEqual(card1.hidden, false, 'Edit opens card 1');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls)), [{ block: 'nearest', inline: 'nearest' }], 'Fallback scrolls editor card via scrollIntoView');
  assert.strictEqual(env.doc.activeElement, env.doc.getElementById('fh-lumpLabel1'), 'Focus moved to Source field on edit');
})();

console.log('PASS: Lump Sum editor card scrolls cleanly into view on Add and Edit');

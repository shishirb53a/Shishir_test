#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// 1. Portfolio Holdings heading is programmatically focusable and app.js cache-buster is updated
assert.ok(appSrc.includes('<div class="hp-ttl"><h1>Portfolio Holdings</h1>'),
  'Portfolio Holdings heading markup preserved for existing layout tests');
assert.ok(html.includes('modules/app-core/app.js?v=210'), 'index.html bumps app.js cache-buster');

// 2. Extract and execute the real confirmBox() function
const cbMatch = appSrc.match(/function confirmBox\(msg,go\)\{[^\n]+\}/);
assert.ok(cbMatch, 'confirmBox definition found in app.js');

(function testConfirmBoxDefaultsToCancelAndPreservesReturnFocus() {
  let focused = null;
  let closed = 0;
  let confirmed = 0;
  const cnBtn = { onclick: null, focus() { focused = 'cn'; } };
  const okBtn = { onclick: null, focus() { focused = 'ok'; } };
  const dg = {
    open: false,
    className: '',
    innerHTML: '',
    showModal() { this.open = true; },
    close() { this.open = false; closed++; focused = 'delete-btn'; }
  };
  const ctx = {
    esc: s => String(s),
    open(h) { dg.innerHTML = h; dg.showModal(); },
    dg,
    $: sel => sel === '#cn' ? cnBtn : sel === '#ok' ? okBtn : null
  };
  vm.createContext(ctx);
  vm.runInContext(cbMatch[0], ctx);

  ctx.confirmBox('Delete “Equity MF”? This cannot be undone.', () => { confirmed++; });
  assert.strictEqual(dg.open, true, 'confirmBox opens modal');
  assert.strictEqual(focused, 'cn', 'confirmBox defaults focus to Cancel button, not destructive Yes button');

  cnBtn.onclick();
  assert.strictEqual(dg.open, false);
  assert.strictEqual(closed, 1);
  assert.strictEqual(confirmed, 0, 'Cancel does not invoke delete callback');
  assert.strictEqual(focused, 'delete-btn', 'Cancel returns focus to triggering Delete button via dg.close()');
})();

// 3. Extract and execute the real d.holdingDelete branch for remaining holdings, last holding, and Undo
const delMatch = appSrc.match(/else if\(d\.holdingDelete!=null\)\{.*?\}(?=else if\(b\.id==='rm')/);
assert.ok(delMatch, 'holdingDelete handler found in app.js');

function runHoldingDeleteScenario(initialAssets, deleteIdx, opts = {}) {
  const S = { assets: initialAssets.map(a => Object.assign({}, a)) };
  const UI = { hv: String(initialAssets[deleteIdx].id), hdt: 'overview' };
  let focused = null;
  let scrolledTo = null;
  let toastMsg = null;
  let toastUndo = null;
  let confirmGo = null;
  let saved = 0;
  let rendered = 0;

  const headingAttrs = {};
  const headingEl = { setAttribute(k, v) { headingAttrs[k] = v; }, focus() { focused = 'holdings-h1'; } };
  const addEl = { focus() { focused = 'add-btn'; } };
  const viewBtns = () => opts.filteredOut ? null : Object.fromEntries(S.assets.map(a => [
    `[data-holding-view="${a.id}"]`,
    { focus() { focused = `view:${a.id}`; } }
  ]));

  const ctx = {
    S,
    UI,
    CSS: { escape: s => String(s).replace(/([^a-zA-Z0-9_-])/g, '\\$1') },
    M: { querySelector: sel => (viewBtns() || {})[sel] || null },
    $: sel => sel === '#m .hp-ttl h1' ? headingEl : sel === '#add' ? addEl : null,
    clean: x => x,
    save() { saved++; },
    render() { rendered++; },
    toast(t, u) { toastMsg = t; toastUndo = u || null; },
    window: { scrollTo(x, y) { scrolledTo = [x, y]; } },
    confirmBox(msg, go) { confirmGo = go; },
    undoer() {
      const snap = JSON.stringify(S);
      return () => {
        const restored = JSON.parse(snap);
        S.assets = restored.assets;
        ctx.save();
        ctx.render();
        ctx.toast('Restored');
      };
    },
    d: { holdingDelete: String(deleteIdx) }
  };
  vm.createContext(ctx);
  vm.runInContext('if(false){}' + delMatch[0], ctx);
  assert.ok(typeof confirmGo === 'function', 'holdingDelete opens confirmBox with callback');
  confirmGo();

  return {
    S, UI, saved, rendered, toastMsg, toastUndo, headingAttrs,
    getFocused: () => focused,
    getScrolledTo: () => scrolledTo,
    triggerUndo: () => { if (toastUndo) toastUndo(); }
  };
}

// 3a. Delete when other holdings remain -> returns to list, scrolls to top, focuses Portfolio Holdings h1
const multi = runHoldingDeleteScenario([
  { id: 'h1', name: 'Equity MF' },
  { id: 'h2', name: 'PPF' }
], 0);
assert.strictEqual(multi.S.assets.length, 1);
assert.strictEqual(multi.UI.hv, null);
assert.deepStrictEqual(multi.getScrolledTo(), [0, 0], 'Scroll resets to top after returning to list');
assert.strictEqual(multi.headingAttrs.tabindex, '-1', 'Heading receives tabindex="-1" before focusing');
assert.strictEqual(multi.getFocused(), 'holdings-h1', 'Focus lands on Portfolio Holdings heading when holdings remain');
assert.strictEqual(multi.toastMsg, 'Holding deleted');

// 3b. Undo restores holding and focuses its View button
multi.triggerUndo();
assert.strictEqual(multi.S.assets.length, 2);
assert.strictEqual(multi.getFocused(), 'view:h1', 'Undo restores focus to the restored holding View button');

// 3c. Undo when holding is filtered out falls back cleanly to Portfolio Holdings heading
const filteredUndo = runHoldingDeleteScenario([
  { id: 'h1', name: 'Equity MF' },
  { id: 'h2', name: 'PPF' }
], 0, { filteredOut: true });
filteredUndo.triggerUndo();
assert.strictEqual(filteredUndo.getFocused(), 'holdings-h1', 'Undo falls back to Portfolio Holdings heading when View button is absent');

// 3d. Delete the last holding -> shows empty state and focuses #add
const last = runHoldingDeleteScenario([{ id: 'h9', name: 'Only FD' }], 0);
assert.strictEqual(last.S.assets.length, 0);
assert.strictEqual(last.UI.hv, null);
assert.deepStrictEqual(last.getScrolledTo(), [0, 0]);
assert.strictEqual(last.getFocused(), 'add-btn', 'Focus lands on empty-state #add button when last holding is deleted');

console.log('  ok   Goal Planner View Holding delete restores focus cleanly on Cancel, Confirm (remaining/last), and Undo');

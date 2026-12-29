#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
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

function makeSavedPlanEnv(overrides = {}) {
  const pre = createHarness();
  const yr = new Date().getFullYear() + 3;
  const v = buildValidPlan(pre.ctx.FreedomHorizon, Object.assign({
    age: '48', retire: '58', until: '85', corpus: '30000000', monthly: '100000', children: '0',
    lumpCount: '1', lumpLabel1: '', lumpAmount1: '1000000', lumpYear1: String(yr), lumpRate1: '7', lumpTreatment1: 'keep'
  }, overrides));
  const env = createHarness({
    fh: { v, t: 1700000000000, rep: 1 },
    fhp: {
      active: 'shishir',
      profiles: {
        shishir: { name: 'Shishir', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1, hold: { gp: 'shishir', ids: ['h1'] } }
      }
    },
    assets: [],
    members: [{ id: 1, name: 'Shishir', role: 'Self', age: 48 }],
    policies: []
  });
  env.ctx.gppHoldingList = () => [{
    id: 'shishir',
    name: 'Shishir',
    items: [
      { id: 'h1', name: 'Equity MF', cat: 'Equity', val: 15000000 },
      { id: 'h2', name: 'PPF', cat: 'Debt', val: 5000000 }
    ]
  }];
  return env;
}

function openLumpTab(env) {
  env.ctx.fhOpen('status');
  env.doc.getElementById('fh-t-planning').click();
  env.doc.querySelector('[data-fh-plan="lump"]').click();
}

// 1. Delete Lump sum 1 and close via X keeps it deleted in state, profile, UI, and on reopen
(function testDeleteLumpSum1AndCloseWithX() {
  const env = makeSavedPlanEnv();
  env.ctx.render();
  assert.ok(env.mainEl.innerHTML.includes('Lump sum 1'), 'Saved plan initially renders Lump sum 1');

  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1);

  env.doc.querySelector('[data-fh-lump-delete="1"]').click();
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 0);
  assert.strictEqual(env.doc.getElementById('fh-lump-empty').hidden, false);
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '0', 'S.fh.v.lumpCount updates immediately on delete');
  assert.strictEqual(env.ctx.S.fhp.profiles.shishir.v.lumpCount, '0', 'Profile lumpCount updates immediately on delete');
  assert.strictEqual(env.counts.savedCount, 1, 'Deleting saved Lump sum 1 calls save() once');

  // Header Summary should reflect deletion as saved without draft warning banner
  env.doc.getElementById('fh-hedit').click();
  assert.strictEqual(env.doc.getElementById('fh-sm-banner').hidden, true, 'No unsaved draft banner after saved lump-sum delete');
  assert.ok(!env.doc.getElementById('fh-sx').innerHTML.includes('Lump sum 1'), 'Summary no longer lists Lump sum 1');

  // Close with X
  env.doc.getElementById('fh-hx').click();
  assert.strictEqual(env.dg.open, false);
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '0', 'S.fh.v.lumpCount remains 0 after close');
  assert.ok(!env.mainEl.innerHTML.includes('Lump sum 1'), 'Background page re-renders without Lump sum 1');

  // Reopen wizard and confirm Lump sum 1 does not come back
  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 0, 'Lump sum 1 stays deleted after reopen');
  assert.strictEqual(env.doc.getElementById('fh-lump-empty').hidden, false);
})();

// 2. Undo restores saved Lump sum 1 cleanly in draft and persisted state
(function testUndoRestoresDeletedLumpSum1() {
  const env = makeSavedPlanEnv();
  openLumpTab(env);
  env.doc.querySelector('[data-fh-lump-delete="1"]').click();
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '0');

  env.doc.getElementById('fh-lumpundo').click();
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1);
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '1', 'Undo restores S.fh.v.lumpCount');
  assert.strictEqual(env.ctx.S.fh.v.lumpAmount1, '1000000', 'Undo restores lumpAmount1');

  env.doc.getElementById('fh-hx').click();
  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1, 'Restored row persists across close and reopen');
})();

// 3. Delete Lump sum 1 when 2 rows exist shifts row 2 to row 1 cleanly, and deleting while editor is open works
(function testDeleteFirstOfTwoAndWhileEditing() {
  const yr = new Date().getFullYear() + 3;
  const env = makeSavedPlanEnv({
    lumpCount: '2',
    lumpLabel1: '', lumpAmount1: '1000000', lumpYear1: String(yr), lumpRate1: '7', lumpTreatment1: 'keep',
    lumpLabel2: 'Bonus', lumpAmount2: '500000', lumpYear2: String(yr + 1), lumpRate2: '6', lumpTreatment2: 'keep'
  });

  openLumpTab(env);
  env.doc.querySelector('[data-fh-lump-edit="1"]').click();
  assert.strictEqual(env.ctx.__RPUI_NS.FH.lumpEdit, 1);

  env.doc.querySelector('[data-fh-lump-delete="1"]').click();
  assert.strictEqual(env.ctx.__RPUI_NS.FH.lumpEdit, 0);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1);
  assert.strictEqual(env.doc.querySelector('#fh-lumptbody tr th').textContent.trim(), 'Bonus');
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '1');
  assert.strictEqual(env.ctx.S.fh.v.lumpLabel1, 'Bonus');

  env.doc.getElementById('fh-hx').click();
  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1);
  assert.strictEqual(env.doc.querySelector('#fh-lumptbody tr th').textContent.trim(), 'Bonus');
})();

// 4. Draft isolation: editing age + holdings and deleting Lump sum 1, then Cancel rolls back draft edits while keeping deletion
(function testDraftEditsAndHoldingsStayIsolatedOnCancel() {
  const env = makeSavedPlanEnv();
  env.ctx.fhOpen('status');

  const ageEl = env.dg.querySelector('#fh-age');
  ageEl.value = '55';
  ageEl.dispatchEvent({ type: 'input', target: ageEl });

  env.dg.querySelector('[data-fh-hold="toggle"]').click();
  const allCb = env.dg.querySelector('#fh-hold-all');
  allCb.checked = true;
  allCb.dispatchEvent({ type: 'change', target: allCb });

  env.doc.getElementById('fh-t-planning').click();
  env.doc.querySelector('[data-fh-plan="lump"]').click();
  env.doc.querySelector('[data-fh-lump-delete="1"]').click();

  // Cancel discards draft age & staged holdings, keeps Lump sum 1 deleted
  env.doc.getElementById('fh-close').click();
  assert.strictEqual(env.ctx.S.fh.v.age, '48', 'Draft age edit is still discarded by Cancel');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.ctx.S.fhp.profiles.shishir.hold)), { gp: 'shishir', ids: ['h1'] }, 'Staged holdings change is still discarded by Cancel');
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '0', 'Lump sum 1 remains deleted');
})();

// 5. Unsaved brand-new plan: deleting a newly added lump sum does not persist S.fh
(function testNewUnsavedPlanDoesNotPersistOnLumpDelete() {
  const env = createHarness({
    fh: null,
    fhp: { active: 'shishir', profiles: { shishir: { name: 'Shishir', v: null, t: 0, rep: 0, created: 1 } } },
    assets: [],
    members: [{ id: 1, name: 'Shishir', role: 'Self', age: 48 }],
    policies: []
  });
  openLumpTab(env);
  env.doc.getElementById('fh-lumpadd').click();
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1);
  env.doc.querySelector('[data-fh-lump-delete="1"]').click();
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 0);
  assert.strictEqual(env.ctx.S.fh, null, 'New unsaved plan stays null after lump delete');
  assert.strictEqual(env.counts.savedCount, 0, 'save() is not called for an unsaved plan');
})();

// 6. Desktop CSS keeps Lump Sum actions column wide enough for Edit + Delete without overflow
(function testDesktopActionsColumnCss() {
  const goalCss = fs.readFileSync(path.join(rootDir, 'modules', 'app-shell', 'goal-timeline.css'), 'utf8');
  const uiCss = fs.readFileSync(path.join(rootDir, 'modules', 'retirement-planner', 'ui.css'), 'utf8');
  assert.ok(/\.fh-lumptbl col\.c7\{width:26%\}/.test(goalCss), 'col.c7 widened to 26% for Edit + Delete actions');
  assert.ok(/\.fh-lumptbl \.fh-act\{[^}]*padding:8px 4px/.test(goalCss), 'Actions cell uses compact horizontal padding');
  assert.ok(/\.fh-lumptbl \.fh-act button\{padding:0 8px!important\}/.test(uiCss), 'Lump sum action buttons fit cleanly inside desktop column');
})();

// 7. Saved incomplete/blank ghost row (blank amount/label/rate, default year) stays visible in grid and can be deleted
(function testGhostIncompleteRowIsVisibleAndDeletable() {
  const yr = new Date().getFullYear() + 1;
  const env = makeSavedPlanEnv({
    lumpCount: '1', lumpLabel1: '', lumpAmount1: '', lumpYear1: String(yr), lumpRate1: '', lumpTreatment1: 'keep'
  });

  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1, 'Ghost incomplete row must be visible in Lump Sum grid');
  assert.strictEqual(env.doc.getElementById('fh-lump-empty').hidden, true, 'Empty state must stay hidden when a saved ghost row exists');
  assert.strictEqual(env.doc.getElementById('fh-lump-body').hidden, false, 'Lump sum table body must be visible');

  const delBtn = env.doc.querySelector('[data-fh-lump-delete="1"]');
  assert.ok(delBtn, 'Delete button must be available for ghost row');
  delBtn.click();
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 0, 'Ghost row deleted from grid');
  assert.strictEqual(env.doc.getElementById('fh-lump-empty').hidden, false, 'Empty state shown after deleting ghost row');
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '0', 'S.fh.v.lumpCount cleared to 0');
  assert.strictEqual(env.ctx.S.fhp.profiles.shishir.v.lumpCount, '0', 'Profile lumpCount cleared to 0');

  env.doc.getElementById('fh-hx').click();
  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 0, 'Ghost row stays gone after reopen');
})();

// 8. Finish auto-prunes completely empty draft rows added with + Add lump sum, while keeping populated or explicit 0%/spent rows
(function testFinishPrunesEmptyGhostRowOnly() {
  const yr = new Date().getFullYear() + 1;
  const env = makeSavedPlanEnv({ lumpCount: '0', lumpLabel1: '', lumpAmount1: '', lumpYear1: '', lumpRate1: '' });
  openLumpTab(env);
  env.doc.getElementById('fh-lumpadd').click();
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1);
  // Leave blank and click Finish
  env.doc.getElementById('fh-finish').click();
  assert.strictEqual(env.ctx.S.fh.v.lumpCount, '0', 'Empty draft row is pruned on Finish');
  assert.ok(!env.doc.getElementById('fh-sx').innerHTML.includes('aria-label="Lump sums"'), 'Summary omits Lump sums after Finish');

  // Row with non-zero amount (even without rate) is preserved so user can edit or delete it
  const env2 = makeSavedPlanEnv({
    lumpCount: '1', lumpLabel1: '', lumpAmount1: '250000', lumpYear1: String(yr), lumpRate1: '', lumpTreatment1: 'keep'
  });
  openLumpTab(env2);
  env2.doc.getElementById('fh-finish').click();
  assert.strictEqual(env2.ctx.S.fh.v.lumpCount, '1', 'Partially filled row with amount > 0 is not auto-pruned');
  env2.doc.getElementById('fh-hedit').click();
  env2.doc.getElementById('fh-t-planning').click();
  env2.doc.querySelector('[data-fh-plan="lump"]').click();
  env2.doc.querySelector('[data-fh-lump-delete="1"]').click();
  assert.strictEqual(env2.ctx.S.fh.v.lumpCount, '0', 'Partially filled row can be deleted');
  env2.doc.getElementById('fh-hedit').click();
  assert.ok(!env2.doc.getElementById('fh-sx').innerHTML.includes('aria-label="Lump sums"'));

  // Explicit 0 amount, 0% rate, spent row is not pruned
  const env3 = makeSavedPlanEnv({
    lumpCount: '1', lumpLabel1: '', lumpAmount1: '0', lumpYear1: String(yr), lumpRate1: '0', lumpTreatment1: 'spent'
  });
  openLumpTab(env3);
  env3.doc.getElementById('fh-finish').click();
  assert.strictEqual(env3.ctx.S.fh.v.lumpCount, '1', 'Explicitly completed 0/0% row is preserved');
})();

// 9. Copied profile inherits ghost/incomplete row visibly and deleting it removes it from the copy without affecting original
(function testDeleteGhostRowOnCopiedProfile() {
  const yr = new Date().getFullYear() + 1;
  const env = makeSavedPlanEnv({
    lumpCount: '1', lumpLabel1: '', lumpAmount1: '', lumpYear1: String(yr), lumpRate1: '', lumpTreatment1: 'keep'
  });
  const copyName = env.ctx.__RPUI_NS.fhpDuplicate('shishir');
  assert.ok(copyName, 'Profile duplicated');
  const copyId = Object.keys(env.ctx.S.fhp.profiles).find(id => id !== 'shishir');
  env.ctx.__RPUI_NS.fhpSwitch(copyId, false);

  openLumpTab(env);
  assert.strictEqual(env.doc.querySelectorAll('#fh-lumptbody tr').length, 1, 'Copied profile shows ghost row in grid');
  env.doc.querySelector('[data-fh-lump-delete="1"]').click();
  assert.strictEqual(env.ctx.S.fhp.profiles[copyId].v.lumpCount, '0', 'Ghost row removed from copied profile');
  assert.strictEqual(env.ctx.S.fhp.profiles.shishir.v.lumpCount, '1', 'Original profile unaffected');
})();

console.log('  ok   Lump sum 1 delete persists across close/Summary/reopen, supports Undo, isolates drafts, handles ghost rows, and fits desktop layout');

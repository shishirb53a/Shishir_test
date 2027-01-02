#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const rootDir = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(rootDir, rel), 'utf8');

const uiSummarySrc = read('modules/retirement-planner/ui-summary.js');
const plannerPageCss = read('modules/retirement-planner/planner-page.css');
const appearanceProCss = read('modules/theme/appearance-pro.css');
const baseCss = read('modules/app-shell/base.css');
const dashboardCss = read('modules/dashboard-preferences/dashboard.css');
const goalTimelineCss = read('modules/app-shell/goal-timeline.css');
const clientCompareCss = read('modules/goal-planner-clients/client-compare.css');

// 1. Retirement Planner Summary buckets (.sx-tr) use fixed green/red/slate independent of theme accent
assert.ok(uiSummarySrc.includes('--sxn:#64748b'), 'Defines neutral slate token --sxn for unallocated Growth engine');
assert.ok(uiSummarySrc.includes('.sx-tr i.sx-gr{background:var(--sxn)}'), 'Growth engine bar uses --sxn instead of theme --rpc');
assert.ok(!uiSummarySrc.includes('.sx-tr i.sx-gr{background:var(--rpc)}'), 'Growth engine bar no longer uses theme accent');
assert.ok(uiSummarySrc.includes('green is fully funded, red needs more, slate is unallocated.'),
  'Bucket legend names green, red, and slate/unallocated');

// 2. Retirement Planner Summary funding coverage bar (.sx-bar) & bucket overrides never follow theme accent
assert.ok(!plannerPageCss.includes('.sx-bar i{background:var(--rpc)}'), 'planner-page.css does not paint .sx-bar i with --rpc');
assert.ok(plannerPageCss.includes('.sx-hero.sx-ok .sx-bar i{background:var(--sxg,#10b981)}'));
assert.ok(plannerPageCss.includes('.sx-hero.sx-mid .sx-bar i{background:var(--sxa,#f59e0b)}'));
assert.ok(plannerPageCss.includes('.sx-hero.sx-bad .sx-bar i{background:var(--sxr,#f43f5e)}'));

assert.ok(!appearanceProCss.includes('.sx-bar i{background:var(--ac)!important}'), 'appearance-pro.css does not override .sx-bar i with --ac');
assert.ok(appearanceProCss.includes('.sx-hero.sx-ok .sx-bar i{background:#10b981!important}'));
assert.ok(appearanceProCss.includes('.sx-hero.sx-mid .sx-bar i{background:#f59e0b!important}'));
assert.ok(appearanceProCss.includes('.sx-hero.sx-bad .sx-bar i{background:#f43f5e!important}'));
assert.ok(appearanceProCss.includes('.sx-tr i{background:var(--sxg,#10b981)}'));
assert.ok(appearanceProCss.includes('.sx-tr i.sx-lo{background:var(--sxr,#f43f5e)}'));
assert.ok(appearanceProCss.includes('.sx-tr i.sx-gr{background:var(--sxn,#64748b)}'));

// 3. Dashboard & Final Report funding coverage bar (#dsh .dz-rb i) keeps fixed semantic colors
const baseLine344 = baseCss.split(/\r?\n/).find(l => l.includes('html body :is(.logo,#lg .ll,.swc'));
assert.ok(baseLine344 && !baseLine344.includes('#dsh .dz-rb i'), 'base.css does not override #dsh .dz-rb i with var(--ac)!important');
assert.ok(dashboardCss.includes('#dsh .dz-rb i.dz-o{background:#10b981}'), 'dashboard.css paints funded readiness bar green');
assert.ok(dashboardCss.includes('linear-gradient(90deg,#f43f5e,#fb7185,#f59e0b)'), 'dashboard.css paints shortfall readiness bar red-amber');

// 4. Client comparison progress bars (.gpp-progress) use fixed semantic red/green instead of var(--ac)
assert.ok(!goalTimelineCss.includes('.gpp-progress span{display:block;height:100%;border-radius:inherit;background:var(--ac)}'));
assert.ok(goalTimelineCss.includes('.gpp-progress span{display:block;height:100%;border-radius:inherit;background:var(--cmp-bad,#be123c)}'));
assert.ok(!clientCompareCss.includes('.gpp-progress span{display:block;height:100%;border-radius:inherit;background:var(--ac);'));
assert.ok(clientCompareCss.includes('.gpp-progress span{display:block;height:100%;border-radius:inherit;background:var(--cmp-bad,#be123c);transition:width .2s ease}'));
assert.ok(clientCompareCss.includes('.gpp-progress.is-ok span{background:var(--cmp-ok,#0f7a4e)}'));

// 5. Runtime rendered Summary markup check
const engineSource = read('modules/retirement-planner/engine.js');
const rpUiSource = [
  'ui-core.js', 'ui-wizard.js', 'ui-summary.js', 'ui-wizard-flow.js',
  'ui-sim-alloc.js', 'ui-horizon.js', 'ui-clients.js', 'ui-clients-drawer.js', 'ui-page.js'
].map(f => read('modules/retirement-planner/' + f)).join('\n');
const landingSource = read('modules/landing/landing.js');
const harnessSrc = read('tests/retirement-add-person-flow.test.js');
const harnessCode = harnessSrc.split('\n').slice(13, 453).join('\n');
const { createHarness, buildValidPlan } = new Function(
  'engineSource', 'rpUiSource', 'landingSource', 'vm', 'console', 'Intl', 'Date', 'JSON',
  'Object', 'Array', 'String', 'Number', 'Math', 'Set', 'Map', 'RegExp', 'Error',
  'isFinite', 'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent',
  harnessCode + '\nreturn { createHarness, buildValidPlan };'
)(engineSource, rpUiSource, landingSource, vm, console, Intl, Date, JSON, Object, Array, String, Number, Math, Set, Map, RegExp, Error, isFinite, isNaN, parseInt, parseFloat, encodeURIComponent);

const pre = createHarness();
const v = buildValidPlan(pre.ctx.FreedomHorizon, {
  age: '50', retire: '55', until: '75', corpus: '30000000', roi: '8',
  monthly: '60000', houseInflation: '5', reduceAge: '70', reducePercent: '0',
  buffer: '1500000', bufferRoi: '5', children: '0',
  preOn: '0', incomeOn: '0', incomeCount: '0', lumpCount: '0'
});
const env = createHarness({
  fh: { v, t: 1700000000000, rep: 1 },
  fhp: { active: 'p1', profiles: { p1: { name: 'P1', v: Object.assign({}, v), t: 1700000000000, rep: 1, created: 1 } } },
  assets: [],
  members: [{ id: 1, name: 'P1', role: 'Self', age: 50 }],
  policies: []
});
env.ctx.fhOpen('summary');
const sxHtml = env.doc.getElementById('fh-sx').innerHTML;
assert.ok(sxHtml.includes('Bar = share of your corpus \u00b7 green is fully funded, red needs more, slate is unallocated.'));
assert.ok(sxHtml.includes('<i class="sx-gr"'), 'Growth engine bar renders with .sx-gr class');
assert.ok(sxHtml.includes('sx-hero sx-ok'), 'Fully funded hero carries .sx-ok semantic state class');

console.log('  ok   All status/progress bars use fixed semantic colors independent of app theme');

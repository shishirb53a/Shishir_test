#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appCore = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const mainReady = html.search(/<script src="modules\/app-core\/app\.js\?v=\d+"><\/script>/);
const helpRe = /<script src="modules\/help\/help\.js\?v=\d+"><\/script>/g;
const settingsRe = /<script src="modules\/settings\/settings\.js\?v=\d+"><\/script>/g;
const helpMatches = html.match(helpRe) || [];
const settingsMatches = html.match(settingsRe) || [];
const helpPosition = helpMatches.length ? html.indexOf(helpMatches[0]) : -1;
const settingsPosition = settingsMatches.length ? html.indexOf(settingsMatches[0]) : -1;

assert.ok(mainReady >= 0 && helpPosition > mainReady && settingsPosition > helpPosition,
  'Help and Settings modules load synchronously after core app initialization');
for (const [label, matches] of [['help.js', helpMatches], ['settings.js', settingsMatches]]) {
  assert.strictEqual(matches.length, 1, `${label} is included only once`);
}
assert.ok(appCore.includes('Help:()=>window.VRHelp.page(UI,esc,escn)'),
  'The Help tab uses the extracted page renderer');
assert.ok(appCore.includes("$('#hl').innerHTML=window.VRHelp.body(UI,escn)"),
  'Help search refreshes through the extracted body renderer');
const i18nBuildInit = fs.readFileSync(path.join(root, 'modules', 'app-shell', 'i18n-build-init.js'), 'utf8');
assert.ok(/<script src="modules\/app-shell\/i18n-build-init\.js\?v=\d+"><\/script>/.test(html) &&
  i18nBuildInit.includes('window.VRHelp.body=trw(window.VRHelp.body)'),
  'Help search results retain the existing translation wrapper');
assert.ok(appCore.includes('Settings:()=>{const fv=familyView();return window.VRSettings.render('),
  'The Settings tab uses the extracted renderer');
assert.ok(!html.includes('const HELP=[') && !html.includes("function helpBody(){") &&
  !html.includes('Settings:set') && !html.includes('Help:help'),
  'Help and Settings renderers are no longer inline');

const context = { window: null };
context.window = context;
vm.createContext(context);
vm.runInContext(
  fs.readFileSync(path.join(root, 'modules', 'help', 'help.js'), 'utf8'),
  context,
  { filename: 'help.js' }
);
vm.runInContext(
  fs.readFileSync(path.join(root, 'modules', 'settings', 'settings.js'), 'utf8'),
  context,
  { filename: 'settings.js' }
);

const ui = { hq: '' };
const escape = value => String(value).replace(/[&<>"]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
}[char]));
const help = context.VRHelp.page(ui, escape, escape);
assert.ok(help.includes('id="hq"') && help.includes('id="hl"'),
  'Help page includes its search input and results container');
assert.ok(help.includes('Quick start') && help.includes('PPF style'),
  'Help page preserves its topic content');
ui.hq = 'not-a-real-help-topic';
assert.ok(context.VRHelp.body(ui, escape).includes('No help topics match'),
  'Help search displays its no-results message');
ui.hq = 'PPF';
assert.ok(context.VRHelp.body(ui, escape).includes('PPF style'),
  'Help search filters topics case-insensitively');

const calls = [];
const settings = context.VRSettings.render({
  state: {
    start: 2026,
    end: 2040,
    members: [{ age: 40 }],
    theme: 'system',
    lang: 'en',
    cc: '#123456'
  },
  family: '<section id="family"></section>',
  languages: [['en', 'English']],
  reportColumns: () => { calls.push('columns'); return '<section id="columns"></section>'; },
  snapshots: () => { calls.push('snapshots'); return '<section id="snapshots"></section>'; },
  colourTheme: () => { calls.push('colour'); return '<section id="colour"></section>'; },
  appearance: () => { calls.push('appearance'); return '<section id="appearance"></section>'; }
});
assert.ok(settings.includes('id="family"') && settings.includes('id="st"') &&
  settings.includes('id="en"') && settings.includes('id="lsel"') &&
  settings.includes('id="ex"') && settings.includes('id="im"') &&
  settings.includes('id="rs"') && settings.includes('id="clr"'),
'Settings keeps its existing content and event-handler IDs');
assert.deepStrictEqual(calls, ['columns', 'colour', 'appearance', 'snapshots'],
  'Optional Settings sections render once in their original order');
assert.ok(settings.indexOf('id="columns"') < settings.indexOf('id="colour"') &&
  settings.indexOf('id="colour"') < settings.indexOf('id="appearance"') &&
  settings.indexOf('id="appearance"') < settings.indexOf('id="snapshots"'),
'Settings sections preserve their original markup order');
assert.ok(!settings.includes('vrs-tabs') && !settings.includes('data-stab'),
  'Settings omits the redundant category tab bar');
assert.strictEqual(context.VRSettings.getTab(), 'plan', 'VRSettings defaults to plan');
assert.strictEqual(context.VRSettings.show('appearance'), true, 'VRSettings.show switches to appearance');
assert.strictEqual(context.VRSettings.getTab(), 'appearance', 'VRSettings.getTab reflects updated sub-page');
const rerenderedSettings = context.VRSettings.render({
  state: { start: 2026, end: 2040, members: [{ age: 40 }], theme: 'system', lang: 'en', cc: '#123456' },
  family: '<section id="family"></section>',
  languages: [['en', 'English']],
  reportColumns: () => '', snapshots: () => '', colourTheme: () => '', appearance: () => ''
});
assert.ok(rerenderedSettings.includes('id="stp-appearance" >') || rerenderedSettings.includes('id="stp-appearance">'),
  'VRSettings.render shows the active panel selected via VRSettings.show');
assert.ok(rerenderedSettings.includes('id="stp-plan" hidden'),
  'VRSettings.render hides inactive Settings panels');

console.log('Help and Settings extraction tests passed');

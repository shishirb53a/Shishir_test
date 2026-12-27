#!/usr/bin/env node
'use strict';

/* Guard against dead/duplicate JavaScript files accumulating under modules/.
   Every .js file under modules/ must either be loaded by index.html or sw.js,
   or appear in the short, explained ALLOW_LIST below. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const MODULES_DIR = path.join(ROOT, 'modules');
const ALLOW_LIST = {
  'modules/stress-test/stress-test-ui.test.js': 'Unit test suite colocated with stress-test module; executed by tests/run-all.js.',
  'modules/theme/skin-selector.js': 'Pre-existing unreferenced file flagged during duplicate-file cleanup; pending separate review.'
};

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const loaded = new Set();
for (const match of html.matchAll(/<script[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"[^>]*>/gi)) {
  loaded.add(match[1].replace(/^\.\//, ''));
}
for (const match of sw.matchAll(/['"]\.\/(modules\/[^'"?]+\.js)['"]/g)) {
  loaded.add(match[1]);
}

function walkJs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.name.endsWith('.js')) out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
  }
  return out;
}

const allJs = walkJs(MODULES_DIR).sort();
const unreferenced = allJs.filter(file => !loaded.has(file) && !Object.prototype.hasOwnProperty.call(ALLOW_LIST, file));
const staleAllow = Object.keys(ALLOW_LIST).filter(file => !allJs.includes(file) || loaded.has(file));

assert.deepStrictEqual(
  unreferenced,
  [],
  'Every .js file under modules/ must be loaded by index.html/sw.js or listed in ALLOW_LIST. Unreferenced: ' + unreferenced.join(', ')
);
assert.deepStrictEqual(
  staleAllow,
  [],
  'Remove stale or now-loaded entries from ALLOW_LIST: ' + staleAllow.join(', ')
);

for (const deleted of [
  'modules/app-shell/app.js',
  'modules/ui.js',
  'modules/reports/ui.js',
  'modules/goal-planner-clients.js'
]) {
  assert.strictEqual(fs.existsSync(path.join(ROOT, deleted)), false, deleted + ' remains removed');
}

console.log(`  ok   all ${allJs.length} module .js files are loaded or explicitly allow-listed (${Object.keys(ALLOW_LIST).length} allow-listed)`);

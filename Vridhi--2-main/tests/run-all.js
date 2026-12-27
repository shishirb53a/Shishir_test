#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');

const TESTS_DIR = __dirname;
const APP_ROOT = path.resolve(TESTS_DIR, '..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');
const EXTRA_SUITES = [
  path.join(APP_ROOT, 'modules', 'stress-test', 'stress-test-ui.test.js')
];
const SUITE_TIMEOUT_MS = 30000;

function discoverSuites() {
  const mainSuites = fs.readdirSync(TESTS_DIR)
    .filter(name => name.endsWith('.test.js'))
    .sort()
    .map(name => path.join(TESTS_DIR, name));

  const extraSuites = EXTRA_SUITES.filter(file => fs.existsSync(file)).sort();
  return mainSuites.concat(extraSuites);
}

function formatFailureOutput(err) {
  const combined = [err.stderr, err.stdout]
    .filter(Boolean)
    .map(buf => String(buf).trim())
    .filter(Boolean)
    .join('\n');
  if (!combined) return err.signal ? `Timed out or killed (${err.signal})` : (err.message || 'Unknown failure');
  const lines = combined.split(/\r?\n/).filter(Boolean);
  return lines.slice(0, 12).join('\n  ');
}

function main() {
  const suites = discoverSuites();
  if (!suites.length) {
    console.error('No test files discovered.');
    process.exit(1);
  }

  const startAll = performance.now();
  let passed = 0;
  const failures = [];

  console.log(`Running ${suites.length} Vriddhi test files...\n`);

  for (const file of suites) {
    const rel = path.relative(REPO_ROOT, file);
    const t0 = performance.now();
    try {
      execFileSync(process.execPath, [file], {
        cwd: REPO_ROOT,
        stdio: 'pipe',
        timeout: SUITE_TIMEOUT_MS
      });
      passed++;
      console.log(`  PASS  ${rel} (${(performance.now() - t0).toFixed(0)}ms)`);
    } catch (err) {
      const detail = formatFailureOutput(err);
      failures.push({ rel, detail, ms: (performance.now() - t0).toFixed(0) });
      console.log(`  FAIL  ${rel} (${(performance.now() - t0).toFixed(0)}ms)`);
    }
  }

  const totalMs = (performance.now() - startAll).toFixed(0);
  console.log(`\nSummary: ${passed}/${suites.length} passed | ${failures.length} failed | ${totalMs}ms`);

  if (failures.length) {
    console.error('\nFailed suites:');
    for (const f of failures) {
      console.error(`\n- ${f.rel} (${f.ms}ms)\n  ${f.detail}`);
    }
    process.exit(1);
  }
}

main();

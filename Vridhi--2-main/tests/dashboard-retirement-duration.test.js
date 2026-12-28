#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const lines = appSrc.split('\n');

const yrsLeftLine = lines.find((l) => l.startsWith('const yrsLeft='));
const ymLine = lines.find((l) => l.startsWith('const ym='));
const dtLine = lines.find((l) => l.startsWith('const dt='));
const dzGoalStart = lines.findIndex((l) => l.startsWith('const dzGoal='));
const dzGoalBlock = lines.slice(dzGoalStart, dzGoalStart + 5).join('\n');
const d3Start = lines.findIndex((l) => l.startsWith('function d3('));
const d3Block = lines.slice(d3Start, d3Start + 2).join('\n');
const d2Start = lines.findIndex((l) => l.startsWith('function d2('));
const d2End = lines.findIndex((l, i) => i > d2Start && l.startsWith('function gpProfileBanner('));
const d2Block = lines.slice(d2Start, d2End).join('\n');
const gpEnd = lines.findIndex((l, i) => i > d2End && l.startsWith('function gpEmpty('));
const gpBlock = lines.slice(d2End, gpEnd).join('\n');

assert.ok(yrsLeftLine && ymLine && dtLine && dzGoalStart >= 0 && d3Start >= 0 && d2Start >= 0 && d2End > d2Start,
  'Located Dashboard duration helpers and renderers in app.js');

// Confirm both card and timeline share the exact same yrsLeft helper.
assert.ok(d3Block.includes('yrsLeft(c)'), 'Retirement Date card uses shared yrsLeft(c)');
assert.ok(d2Block.includes('yrsLeft(c,1)'), 'Timeline Planned retirement node uses shared yrsLeft(c,1)');
assert.ok(!d2Block.includes("yr>0?' · +'+yr"), 'Timeline no longer uses integer financial years for duration');

function runWithDate(isoDate, state, c, assets) {
  const RealDate = Date;
  function FakeDate(...args) {
    return args.length ? new RealDate(...args) : new RealDate(isoDate);
  }
  FakeDate.UTC = RealDate.UTC;
  FakeDate.parse = RealDate.parse;
  FakeDate.now = () => new RealDate(isoDate).getTime();
  FakeDate.prototype = RealDate.prototype;

  const ctx = {
    window: {},
    Date: FakeDate,
    Math, Number, String, Array, Object,
    S: state,
    UI: { ab: 'now', tab: 'Dashboard' },
    CC: {},
    PC: null,
    VRPolicy: { hasPayouts: () => false },
    UN: (_k, v) => v,
    DLC: () => 'en-IN',
    cr: (n) => '₹' + Math.round(+n || 0),
    f: (n) => '₹' + Math.round(+n || 0),
    esc: (s) => String(s == null ? '' : s),
    addInfo: () => ({ tot: 0, sub: 'no additions planned', tip: '' })
  };
  vm.createContext(ctx);
  vm.runInContext([ymLine, dtLine, yrsLeftLine, dzGoalBlock, d3Block, d2Block, gpBlock].join('\n'), ctx);
  const fullC = Object.assign({
    D: { ri: c.yr, incT: 0, payRet: 0, rows: assets.rows },
    R: assets.rows,
    r0: assets.rows[0],
    rr: assets.rows[c.yr],
    G: state.goal,
    yr: c.yr,
    t: c.t,
    tm: c.tm
  });
  const fns = vm.runInContext('({ yrsLeft, dzGoal, d3, d2, gpProfileBanner })', ctx);
  return {
    card: fns.yrsLeft(fullC),
    short: fns.yrsLeft(fullC, 1),
    d3Html: fns.d3(fullC),
    d2Html: fns.d2(fullC),
    gpHtml: fns.gpProfileBanner(),
    goal: fns.dzGoal(fullC)
  };
}

function mkState(age, ret, start = 2026, end = 2070) {
  return {
    start, end, ret, goal: 50000000,
    gpp: { active: 'c1', profiles: { c1: { name: 'QA', d: {} } } },
    members: [{ id: 1, name: 'QA', role: 'Self', age }],
    assets: [{ id: 1, name: 'Base', cat: 'Equity', value: 1000000 }]
  };
}

function mkRows(start, count, tot = 1000000) {
  const rows = [];
  for (let i = 0; i < count; i++) rows.push({ year: start + i, tot, v: [tot], polV: 0 });
  return { rows };
}

// 1. Exact defect cases on 28 Dec 2026
for (const [age, ret, cardExp, tlExp] of [
  [50, 60, '9.3 years left', '2036 · +9.3 yrs'],
  [59, 60, '0.3 years left', '2027 · +0.3 yrs'],
  [30, 70, '39.3 years left', '2066 · +39.3 yrs']
]) {
  const yr = ret - age;
  const st = mkState(age, ret);
  const out = runWithDate('2026-12-28T06:30:00Z', st, { yr, t: null, tm: null }, mkRows(2026, yr + 5));
  assert.strictEqual(out.card, cardExp, `${age}->${ret} card`);
  assert.ok(out.d3Html.includes(`>${cardExp}<`), `${age}->${ret} card HTML shows ${cardExp}`);
  assert.ok(out.d2Html.includes(`<span>${tlExp}</span>`), `${age}->${ret} timeline HTML shows ${tlExp}`);
  const bnExp = `In ${out.short.replace(/^\+/, '')} (${2026 + yr})`;
  assert.ok(out.gpHtml.includes(`<span>${bnExp}</span>`), `${age}->${ret} profile banner HTML shows ${bnExp}`);
}
console.log('  ok   all three 28 Dec 2026 cases match between Retirement Date card, Timeline, and Profile Banner');

// 2. Boundary cases: <1 month, exactly 1 year, and either side of 1 April
const boundaries = [
  ['2027-03-15T06:30:00Z', 59, 60, '0.1 years left', '2027 · +0.1 yrs', 'less than 1 month away'],
  ['2026-04-01T06:30:00Z', 59, 60, '1 year left', '2027 · +1 yr', 'exactly 1 year away uses singular yr'],
  ['2027-03-31T06:30:00Z', 58, 60, '1 year left', '2028 · +1 yr', '1 day before 1 Apr (1 year away)'],
  ['2027-04-01T06:30:00Z', 58, 60, '1 year left', '2028 · +1 yr', 'on 1 Apr (1 year away)'],
  ['2027-04-02T06:30:00Z', 58, 60, '1 year left', '2028 · +1 yr', '1 day after 1 Apr (1 year away)'],
  ['2027-03-31T06:30:00Z', 59, 60, '0.1 years left', '2027 · +0.1 yrs', '1 day before retirement'],
  ['2027-04-01T06:30:00Z', 59, 60, 'Retirement date reached', '2027', 'on retirement date'],
  ['2027-04-02T06:30:00Z', 59, 60, 'Retirement date reached', '2027', 'after retirement date']
];
for (const [iso, age, ret, cardExp, tlExp, label] of boundaries) {
  const yr = ret - age;
  const st = mkState(age, ret);
  const out = runWithDate(iso, st, { yr, t: null, tm: null }, mkRows(2026, yr + 5));
  assert.strictEqual(out.card, cardExp, `${label} card`);
  assert.ok(out.d2Html.includes(`<span>${tlExp}</span>`), `${label} timeline (expected ${tlExp})`);
}
console.log('  ok   <1 month, exactly 1 yr (singular), and 1 April boundary dates match across card and timeline');

// 3. Goal reached before, on, and after retirement preserves ahead / on time / delay wording
const stGoal = mkState(50, 60);
const rowsGoal = mkRows(2026, 15, 50000000);
const gBefore = runWithDate('2026-12-28T06:30:00Z', stGoal, { yr: 10, t: 8, tm: 96 }, rowsGoal);
assert.ok(gBefore.goal.txt.includes('2 yrs ahead'), 'goal before retirement says ahead');
assert.ok(gBefore.d2Html.includes('2 yrs before retirement'), 'timeline goal sub says before retirement');
assert.ok(gBefore.d2Html.includes('<span>2036 · +9.3 yrs</span>'), 'timeline retirement node still shows +9.3 yrs when goal is early');

const gOn = runWithDate('2026-12-28T06:30:00Z', stGoal, { yr: 10, t: 10, tm: 120 }, rowsGoal);
assert.ok(gOn.goal.txt.includes('on time'), 'goal on retirement says on time');
assert.ok(gOn.d2Html.includes('<span>2036 · on time</span>'), 'timeline goal sub says on time');
assert.ok(gOn.d2Html.includes('<span>2036 · +9.3 yrs</span>'), 'timeline retirement node shows +9.3 yrs when goal is on time');

const gAfter = runWithDate('2026-12-28T06:30:00Z', stGoal, { yr: 10, t: 12, tm: 144 }, rowsGoal);
assert.ok(gAfter.goal.txt.includes('2 yrs delay'), 'goal after retirement says delay');
assert.ok(gAfter.d2Html.includes('2 yrs after retirement'), 'timeline goal sub says after retirement');
assert.ok(gAfter.d2Html.includes('<span>2036 · +9.3 yrs</span>'), 'timeline retirement node shows +9.3 yrs when goal is delayed');
console.log('  ok   goal before, on, and after retirement preserve ahead / on time / delay wording');

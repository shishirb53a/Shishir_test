#!/usr/bin/env node
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const engSrc = fs.readFileSync(path.join(root, 'modules', 'portfolio-calculations', 'engine.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const lines = appSrc.split('\n');

function sliceBetween(startRe, endRe) {
  const s = lines.findIndex((l) => startRe.test(l));
  const e = lines.findIndex((l, i) => i > s && endRe.test(l));
  assert.ok(s >= 0 && e > s, `Found snippet boundaries for ${startRe}`);
  return lines.slice(s, e).join('\n');
}

// Extract exact runtime helpers from app.js so we test real code, not a copy.
const snippets = [
  lines.slice(11, 38).join('\n'),   // todayStr, cmClean, PFRE, MNL, A, mIx, vm, MSN, mfmt, mwT, yrsOf, ...
  lines.find((l) => l.startsWith('const yrsLeft=')),
  sliceBetween(/^function gpProfileBanner/, /^document\.addEventListener\('click',function\(e\)\{var t=e\.target\.closest&&e\.target\.closest\('\[data-wel-add\]'\)/),
  sliceBetween(/^const HCSV_COLS=/, /^async function exportHoldings/),
  sliceBetween(/^const HIMP_TPL=/, /^async function hSaveCsv/)
].join('\n');

const RealDate = Date;
function FakeDate(...args) {
  if (args.length === 0) return new RealDate('2026-12-27T12:00:00.000Z');
  return new RealDate(...args);
}
FakeDate.UTC = RealDate.UTC;
FakeDate.parse = RealDate.parse;
FakeDate.now = () => new RealDate('2026-12-27T12:00:00.000Z').getTime();
FakeDate.prototype = RealDate.prototype;

const ctx = {
  window: {},
  console,
  Date: FakeDate,
  Math, Number, String, Array, Object, RegExp, JSON, Set, Map,
  isFinite, isNaN, parseInt, parseFloat,
  URL: {},
  document: { addEventListener() {}, querySelector() { return null; } },
  localStorage: { getItem() { return null; }, setItem() {} },
  sessionStorage: { getItem() { return null; } },
  VRPolicy: { applyToRows() {}, hasPayouts() { return false; }, receivedByDate() { return 0; } },
  UI: { k: 'name', d: 1, tab: 'Holdings', q: '' },
  GP: ['Dashboard', 'Holdings', 'Reports', 'Family'],
  esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  cr: (n) => '₹' + Math.round(+n || 0),
  f: (n) => '₹' + Math.round(+n || 0),
  vrWelcome: () => '<div class="vw-stub">welcome</div>',
  VRW_GOAL: {},
  ayT: (x, s) => {
    const e = ctx.VRCalcCore.entry(x, ctx.S);
    if (x.madd > 0 && x.mto) return 'till ' + ctx.MSN[ctx.VRCalcCore.mIx(x.mto) % 12] + ' ' + Math.floor(ctx.VRCalcCore.mIx(x.mto) / 12);
    if (x.add > 0 && x.yto) return 'till ' + ctx.MSN[(x.amon || 4) - 1] + ' ' + x.yto.slice(0, 4);
    return e ? '' : '';
  },
  matT: (x, s) => x.mat ? (s || '') + 'Matures ' + x.mat : '',
  CATS: ['Equity', 'Fixed income', 'Retirement', 'Gold / Metal', 'Cash', 'Other'],
  save() {},
  render() {},
  toast() {},
  scrollTo() {}
};
ctx.window = ctx;
ctx.window.vrWelcome = ctx.vrWelcome;
vm.createContext(ctx);
vm.runInContext(engSrc, ctx);
vm.runInContext('const PC = window.VRCalcCore;', ctx);
vm.runInContext(snippets, ctx);

const core = ctx.VRCalcCore;
const calc = (s) => core.calculate(s, { stage: () => 'Career', policy: ctx.VRPolicy, yearsOf: core.yrsOf });
ctx.window.vrReportCalc = () => calc(ctx.S);
ctx.MSN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function mkClient(assets) {
  return {
    v: 2, cats: [], hide: [], start: 2026, end: 2049,
    members: [{ id: 1, name: 'QA', role: 'Self', age: 50, cls: 1, college: 4 }],
    ret: 60, retP: 60, hor: 6, goal: 50000000, link: false,
    grat: { basic: 0, svc: 0, rem: 0, cap: 2000000 },
    gpp: { active: 'c1', profiles: { c1: { name: 'QA', d: {} } } },
    policies: [], assets
  };
}

// 1. Export header contains all 13 columns including Balance As Of & round-trip fields
const base = vm.runInContext('A(1, "Base", "Equity", 1000000, 0, 0.08, 0, undefined, 0, 4, "2026-12-27", false, "", "", "annual", false, 0, "2026-12-27T12:00:00.000Z", "2026-12-27T12:00:00.000Z", "monthly", "", "", 0, [])', ctx);
const h1 = vm.runInContext('A(2, "H1", "Equity", 500000, 0, 0.07, 0, undefined, 0, 4, "2026-12-27", false, "", "", "annual", false, 0, "2026-12-27T12:00:00.000Z", "2026-12-27T12:00:00.000Z", "monthly", "", "", 0, [])', ctx);
ctx.S = mkClient([base, h1]);
const origD = calc(ctx.S);
const origProj = origD.rows[origD.ri].v.reduce((s, v) => s + v, 0);
const origVod = ctx.S.assets.reduce((s, _, i) => s + core.valueOnDate(ctx.S, i, '2026-12-27', origD), 0);
const origRoi = core.expectedPlanRoi(ctx.S, origD);
const origSug = core.additionalInvestmentRequired({
  goal: ctx.S.goal, projected: origProj, annualRoi: origRoi, months: 111,
  startYear: 2026, retYear: 2036, fromMonth: '2027-01', toMonth: '2036-03', cmp: 'annual'
}).monthly;

const csv = vm.runInContext('holdCSV()', ctx);
const header = csv.split('\r\n')[0];
for (const col of ['Balance As Of', 'Compounding', 'Monthly From', 'Yearly From', 'Paid In Month']) {
  assert.ok(header.includes(col), `Export CSV header includes ${col}`);
}

// 2. Round-trip import into empty second client preserves exact figures
ctx.S = mkClient([]);
const parsed = ctx.hImpParse(csv, 'skip');
assert.strictEqual(parsed.fatal, '', 'No fatal parse error');
assert.strictEqual(parsed.err.length, 0, 'No row errors on exported CSV');
assert.strictEqual(parsed.warn.length, 0, 'No missing-column warning on exported CSV');
assert.strictEqual(parsed.add.length, 2, 'Both holdings parsed for add');
ctx.hImpApply(parsed);

const impD = calc(ctx.S);
const impProj = impD.rows[impD.ri].v.reduce((s, v) => s + v, 0);
const impVod = ctx.S.assets.reduce((s, _, i) => s + core.valueOnDate(ctx.S, i, '2026-12-27', impD), 0);
const impRoi = core.expectedPlanRoi(ctx.S, impD);
const impSug = core.additionalInvestmentRequired({
  goal: ctx.S.goal, projected: impProj, annualRoi: impRoi, months: 111,
  startYear: 2026, retYear: 2036, fromMonth: '2027-01', toMonth: '2036-03', cmp: 'annual'
}).monthly;

assert.strictEqual(ctx.S.assets.find(a => a.name === 'Base').edate, '2026-12-27', 'Base edate preserved');
assert.strictEqual(ctx.S.assets.find(a => a.name === 'H1').edate, '2026-12-27', 'H1 edate preserved');
assert.strictEqual(Math.round(impVod), Math.round(origVod), 'Value on Date matches original (15,00,000)');
assert.strictEqual(Math.round(impVod), 1500000, 'Value on Date is exactly 15,00,000');
assert.strictEqual(Math.round(impProj), Math.round(origProj), 'Projected corpus matches original');
assert.strictEqual(impSug, origSug, 'Suggested monthly matches original');
console.log('  ok   defect scenario CSV round-trip matches Value on Date, Projected Corpus, and Suggested Monthly');

// 3. Full-fidelity fields: compounding (monthly, oa, ppf on non-PF name, annual on PF name), mfrom, yfrom, amon, 3-dec return
const sip = vm.runInContext('A(1, "Future SIP", "Equity", 200000, 0, 0.1125, 10, undefined, 15000, 4, "2026-12-27", false, "2027-02", "2036-03", "monthly", false, 0, "", "", "monthly", "", "", 0, [])', ctx);
const pfAnn = vm.runInContext('A(2, "PF Override", "Retirement", 400000, 50000, 0.07125, 10, undefined, 0, 7, "2026-10-15", false, "", "", "annual", false, 0, "", "", "yearly", "2027-01", "2035-12", 0, [])', ctx);
const customPpf = vm.runInContext('A(3, "Long Bond", "Fixed income", 300000, 0, 0.075, 0, undefined, 0, 4, "2026-11-01", true, "", "", "ppf", false, 0, "", "", "monthly", "", "", 0, [])', ctx);
const oaHold = vm.runInContext('A(4, "OA Deposit", "Fixed income", 100000, 25000, 0.08, 10, undefined, 0, 11, "2026-09-01", false, "", "", "oa", false, 0, "", "", "yearly", "2026-01", "2032-12", 0, [])', ctx);
ctx.S = mkClient([sip, pfAnn, customPpf, oaHold]);
const richCsv = vm.runInContext('holdCSV()', ctx);
ctx.S = mkClient([]);
const richParsed = ctx.hImpParse(richCsv, 'skip');
assert.strictEqual(richParsed.err.length, 0, 'Rich round-trip has no errors');
ctx.hImpApply(richParsed);
const rSip = ctx.S.assets.find(a => a.name === 'Future SIP');
const rPf = ctx.S.assets.find(a => a.name === 'PF Override');
const rPpf = ctx.S.assets.find(a => a.name === 'Long Bond');
const rOa = ctx.S.assets.find(a => a.name === 'OA Deposit');
assert.strictEqual(rSip.cmp, 'monthly', 'monthly compounding preserved');
assert.strictEqual(rSip.mfrom, '2027-02', 'mfrom preserved');
assert.strictEqual(rSip.mto, '2036-03', 'mto preserved');
assert.strictEqual(rSip.edate, '2026-12-27', 'sip edate preserved');
assert.strictEqual(rPf.cmp, 'annual', 'annual compounding on PF-named holding is not forced to ppf');
assert.strictEqual(rPf.icr, false, 'icr remains false for annual PF-named holding');
assert.strictEqual(rPf.yfrom, '2027-01', 'yfrom preserved');
assert.strictEqual(rPf.amon, 7, 'amon (Jul) preserved');
assert.strictEqual(rPf.ret, 0.07125, '3-decimal return preserved');
assert.strictEqual(rPpf.cmp, 'ppf', 'ppf compounding preserved on non-PF name');
assert.strictEqual(rPpf.icr, true, 'icr remains true for ppf');
assert.strictEqual(rOa.cmp, 'oa', 'oa compounding preserved');
assert.strictEqual(rOa.amon, 11, 'amon (Nov) preserved');
console.log('  ok   compounding, mfrom, yfrom, amon, and 3-decimal returns survive round-trip');

// 4. Legacy 8-column CSV: defaults new holdings to today (with warning) and preserves existing fields on Replace
const legacyCsv = [
  'Holding Name,Category,Current Value,Yearly Addition,Monthly Addition,Addition Period,Expected Return (%),Value at Retirement',
  'New Legacy,Equity,100000,0,0,,9.00,200000',
  'Existing,Equity,1200000,0,0,,8.00,2400000'
].join('\r\n');
const existing = vm.runInContext('A(77, "Existing", "Equity", 1000000, 0, 0.08, 0, undefined, 0, 4, "2026-12-27", false, "", "", "monthly", false, 0, "2026-11-15T09:00:00.000Z", "2026-11-15T09:00:00.000Z", "monthly", "", "", 0, [{id:"n1",date:"2026-11-15",text:"Keep me"}])', ctx);
ctx.S = mkClient([existing]);
const legParsed = ctx.hImpParse(legacyCsv, 'replace');
assert.strictEqual(legParsed.warn.length, 1, 'Legacy CSV triggers missing Balance As Of warning');
assert.strictEqual(legParsed.add.length, 1, 'New legacy holding queued for add');
assert.strictEqual(legParsed.upd.length, 1, 'Existing holding queued for replace');
ctx.hImpApply(legParsed);
const addedLegacy = ctx.S.assets.find(a => a.name === 'New Legacy');
const replacedExisting = ctx.S.assets.find(a => a.name === 'Existing');
assert.strictEqual(addedLegacy.edate, '2026-12-27', 'Legacy new holding defaults edate to today, not 2026-04-01');
assert.strictEqual(replacedExisting.id, 77, 'Replace preserves id');
assert.strictEqual(replacedExisting.value, 1200000, 'Replace updates value');
assert.strictEqual(replacedExisting.edate, '2026-12-27', 'Replace preserves existing edate when CSV lacks column');
assert.strictEqual(replacedExisting.cmp, 'monthly', 'Replace preserves existing cmp when CSV lacks column');
assert.strictEqual(replacedExisting.ca, '2026-11-15T09:00:00.000Z', 'Replace preserves original ca');
assert.strictEqual(replacedExisting.comments.length, 1, 'Replace preserves comments');
console.log('  ok   legacy 8-column CSV defaults new rows to today and preserves existing metadata on Replace');

// 5. Validation catches malformed optional columns
const badCsv = [
  'Holding Name,Category,Current Value,Yearly Addition,Monthly Addition,Addition Period,Expected Return (%),Value at Retirement,Balance As Of,Compounding,Monthly From,Yearly From,Paid In Month',
  'Bad Date,Equity,10000,0,0,,8,,2026-02-31,,,,',
  'Bad Cmp,Equity,10000,0,0,,8,,2026-12-27,daily,,,',
  'Bad MFrom,Equity,10000,0,5000,till Mar 2030,8,,2026-12-27,monthly,2026-06,,',
  'Bad YFrom,Equity,10000,5000,0,till Apr 2030,8,,2026-12-27,annual,,2025,',
  'Bad Month,Equity,10000,5000,0,till Apr 2030,8,,2026-12-27,annual,,2027,13'
].join('\r\n');
ctx.S = mkClient([]);
const badParsed = ctx.hImpParse(badCsv, 'skip');
assert.strictEqual(badParsed.err.length, 5, 'All 5 malformed rows rejected with errors');
console.log('  ok   malformed Balance As Of, Compounding, Monthly From, Yearly From, and Paid In Month are rejected');

// 6. Empty Holdings screen exposes Import CSV without requiring a dummy holding
ctx.UI.tab = 'Holdings';
ctx.S = mkClient([]);
const emptyHtml = vm.runInContext('gpEmpty()', ctx);
assert.ok(emptyHtml.includes('data-hcsvi="1"') && emptyHtml.includes('Import CSV'), 'Empty Holdings screen shows Import CSV button');
ctx.S = mkClient([base]);
const nonEmptyBanner = vm.runInContext('gpProfileBanner()', ctx);
assert.ok(!nonEmptyBanner.includes('data-hcsvi="1"'), 'Banner does not duplicate Import CSV when holdings exist');
assert.ok(appSrc.includes("e.target.closest('#hcsvi,[data-hcsvi]')"), 'Click listener handles empty-state Import CSV button');
console.log('  ok   empty Holdings screen exposes Import CSV without duplicating it once holdings exist');

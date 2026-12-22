#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const schema = fs.readFileSync(path.join(root, 'supabase', 'schema.sql'), 'utf8');
const edge = fs.readFileSync(path.join(root, 'supabase', 'functions', 'manage-users', 'index.ts'), 'utf8');
const auth = fs.readFileSync(path.join(root, 'modules', 'auth', 'auth.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'modules', 'app-core', 'app.js'), 'utf8');
const users = fs.readFileSync(path.join(root, 'modules', 'user-management', 'client-admin.js'), 'utf8');

for (const name of ['Super Admin', 'Admin', 'Financial Adviser', 'Client / Individual User', 'Read-Only User']) {
  assert.ok(schema.includes(`'${name}'`), `The default role ${name} is seeded`);
}
assert.ok(schema.includes("case when a.user_id is not null then 'financial_adviser' else 'client' end"),
  'Existing adviser accounts and individual accounts are migrated to compatible defaults');
assert.ok(schema.includes("public.has_app_permission('write_data')"),
  'Database write policies consult the assigned role permissions');
assert.ok(schema.includes("public.has_app_permission('read_data')"),
  'Database read policies consult the assigned role permissions');
for (const permission of ['access_goal_planner', 'access_retirement_planner', 'access_policies', 'access_settings']) {
  assert.ok(schema.includes(`('${permission}',`), `The ${permission} permission is registered`);
  assert.ok(schema.includes(`'financial_adviser', '${permission}'`) &&
    schema.includes(`'client', '${permission}'`) &&
    schema.includes(`'read_only', '${permission}'`),
  `Existing adviser, client, and read-only roles retain access to ${permission}`);
}
assert.ok(schema.includes('create trigger keep_super_admin_assigned') &&
  schema.includes('grant execute on function public.save_app_role(text, text, text, text[], boolean) to service_role'),
  'Super Admin retention and custom-role updates are enforced atomically in PostgreSQL');
assert.ok(schema.includes('revoke all on public.app_permissions, public.app_roles, public.app_role_permissions,'),
  'Authenticated clients cannot directly edit roles or assignments');

assert.ok(edge.includes('admin.auth.getUser(bearer[1])'), 'The Edge Function verifies the caller token');
assert.ok(edge.includes('caller.permissions.has("manage_users")'), 'User changes require server-verified permission');
assert.ok(edge.includes('caller.permissions.has("manage_roles")'), 'Role management requires server-verified permission');
assert.ok(edge.includes('role.permissions.every((permission) => caller.permissions.has(permission))'),
  'Role assignments cannot grant permissions the administrator does not have');
assert.ok(edge.includes('At least one Super Admin must remain assigned.'),
  'The final Super Admin cannot be removed or demoted');
assert.ok(edge.includes('admin.rpc("save_app_role"'), 'Custom role metadata and permissions are saved transactionally');
assert.ok(edge.includes('function roleSaveFailure(') &&
  edge.includes('error.code === "PGRST202"') &&
  edge.includes('Run the latest supabase/schema.sql, then redeploy the manage-users Edge Function.') &&
  edge.includes('Check the manage-users Edge Function logs for the database error.'),
  'Custom-role save failures identify a missing database function and log other database errors');
assert.ok(!edge.includes('from("advisers")'), 'The legacy adviser table is not the authorization source');

assert.ok(auth.includes('usersCall({action:\'context\'})'), 'The app loads its role from the protected Edge Function');
assert.ok(app.includes("includes('write_data')"), 'The app prevents read-only changes from persisting locally');
assert.ok(app.includes('canManageUsers()'), 'The Users screen is hidden from unauthorized user types');
assert.ok(app.includes('function sectionPermission(tab)') &&
  app.includes('function accessibleTabs()') &&
  app.includes("if(!allowed.includes(UI.tab))"),
  'Top-level sections are permission-gated in navigation and direct tab rendering');
assert.ok(users.includes("action:'assign'") && users.includes("'create_role'"),
  'The Users screen supports role assignment and custom role creation');

// RP-H02: execute allowReadOnlyControl directly against allowed & blocked Retirement Planner controls
{
  const vm = require('vm');
  const start = app.indexOf('function allowReadOnlyControl(');
  const end = app.indexOf('function positionHoldingMenu(');
  assert.ok(start > -1 && end > start, 'allowReadOnlyControl function located in app.js');
  const fnSrc = app.slice(start, end);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fnSrc, ctx);
  const makeMatch = (opts = {}) => {
    const attrs = opts.attrs || {};
    const id = opts.id || '';
    const el = {
      id,
      type: opts.type || '',
      hasAttribute: k => Object.prototype.hasOwnProperty.call(attrs, k),
      closest: sel => (sel === 'button' ? (opts.isButton ? el : null) : null),
      matches: sel => sel.split(',').some(raw => {
        const s = raw.trim();
        if (s.startsWith('#')) return id === s.slice(1);
        const eq = /^\[([a-z0-9_-]+)="([^"]*)"\]$/i.exec(s);
        if (eq) return attrs[eq[1]] === eq[2];
        const pf = /^\[([a-z0-9_-]+)\^="([^"]*)"\]$/i.exec(s);
        if (pf) return typeof attrs[pf[1]] === 'string' && attrs[pf[1]].startsWith(pf[2]);
        const bare = /^\[([a-z0-9_-]+)\]$/i.exec(s);
        if (bare) return Object.prototype.hasOwnProperty.call(attrs, bare[1]);
        return false;
      })
    };
    return el;
  };
  for (const [label, opts] of [
    ['#hzd', { isButton: true, id: 'hzd' }],
    ['[data-hzcb]', { isButton: true, attrs: { 'data-hzcb': '' } }],
    ['[data-hzca]', { isButton: true, attrs: { 'data-hzca': 'all' } }],
    ['[data-rp2-open]', { isButton: true, attrs: { 'data-rp2-open': 'yy' } }],
    ['[data-fh-open="milestones"]', { isButton: true, attrs: { 'data-fh-open': 'milestones' } }],
    ['[data-fh-open="summary"]', { isButton: true, attrs: { 'data-fh-open': 'summary' } }],
    ['#fh-um', { isButton: true, id: 'fh-um' }],
    ['#fh-up', { isButton: true, id: 'fh-up' }],
    ['[data-fhp^="det:"]', { isButton: true, attrs: { 'data-fhp': 'det:c1' } }],
    ['[data-fhp="compare"]', { isButton: true, attrs: { 'data-fhp': 'compare' } }],
    ['[data-fhp="cmpback"]', { isButton: true, attrs: { 'data-fhp': 'cmpback' } }],
    ['[data-fhp="cmpclear"]', { isButton: true, attrs: { 'data-fhp': 'cmpclear' } }],
    ['[data-fhp="mflt"]', { isButton: true, attrs: { 'data-fhp': 'mflt' } }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch(opts), 'click'), true, `Read-only click should allow ${label}`);
  }
  assert.strictEqual(ctx.allowReadOnlyControl(makeMatch({ id: 'fh-ua' }), 'input'), true, 'Read-only input should allow #fh-ua');
  for (const [label, attrs] of [
    ['[data-hzg]', { 'data-hzg': 'Cashflow' }],
    ['[data-fhp-sel]', { 'data-fhp-sel': 'c1' }],
    ['[data-fhp-sel-all]', { 'data-fhp-sel-all': '' }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch({ attrs }), 'change'), true, `Read-only change should allow ${label}`);
  }
  for (const [label, attrs] of [
    ['[data-fhp="add"]', { 'data-fhp': 'add' }],
    ['[data-fhp="del:c1"]', { 'data-fhp': 'del:c1' }],
    ['[data-fhp="ren:c1"]', { 'data-fhp': 'ren:c1' }],
    ['[data-fhp="dup:c1"]', { 'data-fhp': 'dup:c1' }],
    ['[data-fh-open="status"]', { 'data-fh-open': 'status' }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch({ isButton: true, attrs }), 'click'), false, `Read-only click must block ${label}`);
  }

  // POL-H02: Policy read-only schedule/group/share/filter/csv controls allowed; mutations blocked
  for (const [label, opts] of [
    ['[data-vp="sched"]', { isButton: true, attrs: { 'data-vp': 'sched' } }],
    ['[data-vp="premsch"]', { isButton: true, attrs: { 'data-vp': 'premsch' } }],
    ['[data-vp="gtog"]', { isButton: true, attrs: { 'data-vp': 'gtog' } }],
    ['[data-vp="pick"]', { isButton: true, attrs: { 'data-vp': 'pick' } }],
    ['[data-vp="sf"][aria-pressed]', { isButton: true, attrs: { 'data-vp': 'sf', 'aria-pressed': 'true' } }],
    ['[data-vp="csv"]', { isButton: true, attrs: { 'data-vp': 'csv' } }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch(opts), 'click'), true, `Read-only click should allow ${label}`);
  }
  for (const [label, attrs] of [
    ['[data-vp="add"]', { 'data-vp': 'add' }],
    ['[data-vp="edit"]', { 'data-vp': 'edit' }],
    ['[data-vp="del"]', { 'data-vp': 'del' }],
    ['[data-vp="paid"]', { 'data-vp': 'paid' }],
    ['[data-vp="paidall"]', { 'data-vp': 'paidall' }],
    ['[data-vpc="add"]', { 'data-vpc': 'add' }],
    ['[data-vpc="rename"]', { 'data-vpc': 'rename' }],
    ['[data-vpc="delete"]', { 'data-vpc': 'delete' }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch({ isButton: true, attrs }), 'click'), false, `Read-only click must block ${label}`);
  }
  const policyUi = fs.readFileSync(path.join(root, 'modules/policy/policy-ui.js'), 'utf8');
  assert.ok(
    /case 'paid':[\s\S]*?write_data[\s\S]*?This account has read-only access\./.test(policyUi) &&
    /case 'paidall':[\s\S]*?write_data[\s\S]*?This account has read-only access\./.test(policyUi),
    'Premiums dialog guards paid and paidall mutations for read-only accounts'
  );

  // GP-H03: Goal Planner read-only report filter checkboxes, column reset, and Holdings CSV export allowed; mutations blocked
  for (const [label, opts] of [
    ['#hcsv', { isButton: true, id: 'hcsv' }],
    ['[data-rcreset]', { isButton: true, attrs: { 'data-rcreset': 'year' } }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch(opts), 'click'), true, `Read-only click should allow ${label}`);
  }
  for (const [label, attrs] of [
    ['input[data-rcls]', { 'data-rcls': 'Equity' }],
    ['input[data-rh]', { 'data-rh': '1' }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch({ attrs }), 'change'), true, `Read-only change should allow ${label}`);
  }
  for (const [label, opts] of [
    ['#add', { isButton: true, id: 'add' }],
    ['[data-gp]', { isButton: true, attrs: { 'data-gp': '5', 'aria-pressed': 'false' } }],
    ['#fadd', { isButton: true, id: 'fadd' }],
    ['[data-me]', { isButton: true, attrs: { 'data-me': '1' } }],
    ['[data-mx]', { isButton: true, attrs: { 'data-mx': '1' } }],
    ['#mcat', { isButton: true, id: 'mcat' }],
    ['[data-sn="save"]', { isButton: true, attrs: { 'data-sn': 'save' } }],
    ['[data-sn="restore"]', { isButton: true, attrs: { 'data-sn': 'restore' } }],
    ['[data-sn="del"]', { isButton: true, attrs: { 'data-sn': 'del' } }]
  ]) {
    assert.strictEqual(ctx.allowReadOnlyControl(makeMatch(opts), 'click'), false, `Read-only click must block ${label}`);
  }
}

console.log('RBAC roles, database policies, privileged actions, and UI gates are wired');

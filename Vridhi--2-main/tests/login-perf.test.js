#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const repoRoot = path.join(root, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

async function testHtmlAndServerCaching() {
  const html = read('index.html');
  assert.ok(html.includes('<link rel="preconnect" href="https://muslpzbwmcjfhtctveeu.supabase.co" crossorigin>'),
    'index.html preconnects to Supabase before sign-in');
  assert.ok(html.includes('<link rel="dns-prefetch" href="https://muslpzbwmcjfhtctveeu.supabase.co">'),
    'index.html prefetches DNS for Supabase');
  assert.ok(html.includes('modules/auth/auth.js?v=155') &&
    html.includes('modules/app-core/app.js?v=193') &&
    html.includes('modules/user-management/registry.js?v=148'),
    'index.html bumps cache-bust versions for optimized auth, app, and registry scripts');

  const serverSrc = fs.readFileSync(path.join(repoRoot, 'server.mjs'), 'utf8');
  assert.ok(serverSrc.includes("'public, max-age=31536000, immutable'"),
    'server.mjs marks versioned static assets as immutable');
  assert.ok(serverSrc.includes("rel === 'index.html'") &&
    serverSrc.includes("rel === 'config.js'") &&
    serverSrc.includes("rel === 'sw.js'") &&
    serverSrc.includes("rel === 'modules/auth/build-info.js'"),
    'server.mjs keeps HTML, config, service worker, and build metadata strictly no-store');
}

async function testAuthFastPathAndCache() {
  const authCode = read('modules/auth/auth.js');
  const calls = [];
  const ls = new Map();
  const ss = new Map();
  let restFail = false;

  const makeCtx = () => {
    const events = [];
    const ctx = {
      window: null,
      VR_CFG: {
        supabaseUrl: 'https://project.example.supabase.co',
        anonKey: 'anon-key-long-enough-for-validation-123456',
      },
      VR_BUILD_NO: 1,
      VR_BUILD_DATE: '2026-12-23',
      document: {
        documentElement: { classList: { add() {}, toggle() {} } },
        addEventListener() {},
        dispatchEvent(ev) { events.push(ev.name); },
        querySelector() { return null; },
        getElementById() { return null; },
      },
      location: { reload() {} },
      localStorage: {
        getItem: (k) => (ls.has(k) ? ls.get(k) : null),
        setItem: (k, v) => ls.set(k, String(v)),
        removeItem: (k) => ls.delete(k),
      },
      sessionStorage: {
        getItem: (k) => (ss.has(k) ? ss.get(k) : null),
        setItem: (k, v) => ss.set(k, String(v)),
        removeItem: (k) => ss.delete(k),
      },
      fetch: async (url) => {
        const u = String(url);
        calls.push(u);
        if (u.includes('/auth/v1/token')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              access_token: 'tok-abc',
              refresh_token: 'ref-xyz',
              expires_in: 3600,
              user: { id: 'uid-42', email: 'advisor@example.com' },
            }),
          };
        }
        if (u.includes('/rest/v1/app_user_roles')) {
          if (restFail) return { ok: false, status: 500, json: async () => ({}) };
          return {
            ok: true,
            status: 200,
            json: async () => [{
              role_id: 'financial_adviser',
              app_roles: {
                role_id: 'financial_adviser',
                name: 'Financial Adviser',
                app_role_permissions: [
                  { permission_key: 'read_data' },
                  { permission_key: 'write_data' },
                  { permission_key: 'access_goal_planner' },
                ],
              },
            }],
          };
        }
        if (u.includes('/functions/v1/manage-users')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              user_id: 'uid-42',
              role_id: 'financial_adviser',
              role_name: 'Financial Adviser',
              permissions: ['read_data', 'write_data'],
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({}) };
      },
      CustomEvent: class { constructor(name) { this.name = name; } },
      Date,
      Promise,
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(authCode, ctx);
    return ctx;
  };

  // 1. Fresh sign-in resolves role context via single PostgREST query (no Edge Function call)
  const ctx1 = makeCtx();
  await ctx1.VRSB.signIn('advisor@example.com', 'password123456');
  calls.length = 0;
  const acc1 = await ctx1.VRSB.access(true);
  assert.strictEqual(acc1.role_id, 'financial_adviser', 'REST fast-path parses role_id');
  assert.deepStrictEqual(acc1.permissions, ['read_data', 'write_data', 'access_goal_planner'], 'REST fast-path parses permissions');
  assert.strictEqual(calls.filter((u) => u.includes('/rest/v1/app_user_roles')).length, 1, 'REST fast-path executes 1 query');
  assert.strictEqual(calls.filter((u) => u.includes('/functions/v1/manage-users')).length, 0, 'REST fast-path skips manage-users Edge Function');
  assert.ok(ss.get('vr-access'), 'Role context is cached in tab-scoped sessionStorage');
  assert.strictEqual(ls.has('vr-access'), false, 'Role context is never persisted to localStorage');

  // 2. Reload hydrates immediately from sessionStorage cache and revalidates in background
  calls.length = 0;
  const ctx2 = makeCtx();
  const acc2 = await ctx2.VRSB.access();
  assert.strictEqual(acc2.role_id, 'financial_adviser', 'Reload hydrates cached role context immediately');
  assert.strictEqual(ctx2.window.VR_ACCESS.role_id, 'financial_adviser', 'Hydrated access is applied to window.VR_ACCESS');
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(calls.some((u) => u.includes('/rest/v1/app_user_roles')), 'Background revalidation refreshes role context');

  // 3. Fallback to manage-users Edge Function if direct PostgREST fails
  restFail = true;
  calls.length = 0;
  const acc3 = await ctx2.VRSB.access(true);
  assert.strictEqual(acc3.role_id, 'financial_adviser', 'Fallback resolves role context via Edge Function');
  assert.strictEqual(calls.filter((u) => u.includes('/functions/v1/manage-users')).length, 1, 'Fallback calls manage-users once');

  // 4. Sign-out clears cached role context
  ctx2.VRSB.signOut();
  assert.strictEqual(ss.has('vr-access'), false, 'signOut removes vr-access from sessionStorage');
}

async function testRegistrySkipsLegacyCallsInProd() {
  const regCode = read('modules/user-management/registry.js');
  let fetchCalled = false;
  let claudeUsed = false;
  const noopEl = {
    value: '', checked: false, textContent: '', hidden: false, title: '',
    addEventListener() {}, focus() {}, querySelector: () => null,
  };
  const ctx = {
    window: null,
    VR_PROD: true,
    claude: { use: async () => { claudeUsed = true; return null; } },
    fetch: async () => { fetchCalled = true; return { ok: false }; },
    location: { protocol: 'https:', pathname: '/', search: '', hash: '', reload() {} },
    history: { replaceState() {} },
    Uint32Array,
    Promise,
    MutationObserver: function () { this.observe = () => {}; },
    setTimeout() { return 0; },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: {
      documentElement: { classList: { contains: () => true, add() {}, remove() {} } },
      getElementById: () => noopEl,
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(regCode, ctx);
  await ctx.FSREG.ready;
  assert.strictEqual(fetchCalled, false, 'VR_PROD skips legacy users.json fetch');
  assert.strictEqual(claudeUsed, false, 'VR_PROD skips legacy directory/users DB pull');
}

async function testAppParallelBoot() {
  const appCode = read('modules/app-core/app.js');
  assert.ok(!appCode.includes('setTimeout(startApp,250);'), 'Removes 250ms artificial startup delay');
  assert.ok(appCode.includes('Promise.resolve().then(startApp);'), 'Starts app via microtask immediately');
  assert.ok(appCode.includes('const SYNC_GRACE_MS=350;'), 'Lowers empty-state blocking grace window to 350ms');
  assert.ok(appCode.includes('syncP=initSync({accessP})') && appCode.includes('Promise.all([domP,accessP])'),
    'vrCompleteSignIn and startApp run access() and initSync() in parallel');
  assert.ok(!appCode.includes('setTimeout(r,2500)'), 'Removes old 2500ms blocking sync gate');
}

(async function main() {
  await testHtmlAndServerCaching();
  await testAuthFastPathAndCache();
  await testRegistrySkipsLegacyCallsInProd();
  await testAppParallelBoot();
  console.log('  ok   all login & boot performance optimizations verified');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

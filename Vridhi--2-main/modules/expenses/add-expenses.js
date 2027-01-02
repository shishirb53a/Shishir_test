/* Add Expenses Module — client-driven household expense tracker with Goal/Retirement Planner-style client drawer */
(function () {
  "use strict";

  var TAB = "Add Expenses";
  var MAX_CLIENTS = 30;
  var MAX_CLIENT_NAME = 30;
  var MIN_COMPARE = 2;
  var MAX_COMPARE = 5;

  var DEFAULT_CATEGORIES = [
    "Housing",
    "Utilities",
    "Groceries",
    "Healthcare",
    "Education",
    "Transport",
    "Insurance",
    "Lifestyle",
    "Other"
  ];

  var CATEGORY_COLORS = {
    Education: "#2563eb",
    Groceries: "#059669",
    Housing: "#d97706",
    Transport: "#0891b2",
    Healthcare: "#dc2626",
    Lifestyle: "#7c3aed",
    Insurance: "#0d9488",
    Utilities: "#4f46e5",
    Other: "#64748b"
  };

  var EXTRA_CAT_COLORS = [
    "#2563eb",
    "#059669",
    "#d97706",
    "#0891b2",
    "#7c3aed",
    "#db2777",
    "#0d9488",
    "#4f46e5"
  ];

  var DEFAULT_EXPENSES = [
    { id: "exp_def_1", name: "kids1 -Coaching", category: "Education", frequency: "annual", annual: 100000, monthly: 8333 },
    { id: "exp_def_2", name: "kids1- School fees", category: "Education", frequency: "annual", annual: 150800, monthly: 12567 },
    { id: "exp_def_3", name: "kids2-school fees", category: "Education", frequency: "annual", annual: 250000, monthly: 20833 },
    { id: "exp_def_4", name: "kids 2 -tution", category: "Education", frequency: "annual", annual: 70000, monthly: 5833 },
    { id: "exp_def_5", name: "Maintainance", category: "Housing", frequency: "annual", annual: 108000, monthly: 9000 },
    { id: "exp_def_6", name: "grossery", category: "Groceries", frequency: "annual", annual: 400000, monthly: 33333 },
    { id: "exp_def_7", name: "IGL", category: "Utilities", frequency: "annual", annual: 25000, monthly: 2083 },
    { id: "exp_def_8", name: "kam wali", category: "Housing", frequency: "annual", annual: 36000, monthly: 3000 },
    { id: "exp_def_9", name: "travel", category: "Transport", frequency: "annual", annual: 60000, monthly: 5000 },
    { id: "exp_def_10", name: "outing", category: "Lifestyle", frequency: "annual", annual: 30000, monthly: 2500 },
    { id: "exp_def_11", name: "Car-Petrol", category: "Transport", frequency: "annual", annual: 60000, monthly: 5000 },
    { id: "exp_def_12", name: "Subscription", category: "Lifestyle", frequency: "annual", annual: 6000, monthly: 500 },
    { id: "exp_def_13", name: "Milk and others", category: "Groceries", frequency: "annual", annual: 144000, monthly: 12000 },
    { id: "exp_def_14", name: "Car-service", category: "Transport", frequency: "annual", annual: 10000, monthly: 833 },
    { id: "exp_def_15", name: "Medical-Insurance", category: "Insurance", frequency: "annual", annual: 40000, monthly: 3333 },
    { id: "exp_def_16", name: "Car-Insurance", category: "Insurance", frequency: "annual", annual: 12000, monthly: 1000 },
    { id: "exp_def_17", name: "clothes", category: "Lifestyle", frequency: "annual", annual: 40000, monthly: 3333 },
    { id: "exp_def_18", name: "Internet- Wifi", category: "Utilities", frequency: "annual", annual: 12000, monthly: 1000 },
    { id: "exp_def_19", name: "Mobile", category: "Utilities", frequency: "annual", annual: 10000, monthly: 833 },
    { id: "exp_def_20", name: "cleaner- Car", category: "Transport", frequency: "annual", annual: 4800, monthly: 400 },
    { id: "exp_def_21", name: "Press -walla", category: "Housing", frequency: "annual", annual: 5000, monthly: 417 },
    { id: "exp_def_22", name: "Medical", category: "Healthcare", frequency: "annual", annual: 100000, monthly: 8333 },
    { id: "exp_def_23", name: "Others", category: "Other", frequency: "annual", annual: 40000, monthly: 3333 }
  ];

  var SORT_OPTIONS = [
    ["annual", "Annual amount"],
    ["monthly", "Monthly amount"],
    ["name", "Expense item"],
    ["category", "Category"],
    ["frequency", "Frequency"]
  ];

  var searchQuery = "";
  var categoryFilter = "All";
  var sortKey = "annual";
  var sortDir = -1;
  var toolsOpen = false;
  var boundMain = null;

  var activeView = "add";
  var drawerOpen = false;
  var drawerQuery = "";
  var clientSortKey = "";
  var clientSortDir = "";
  var clientStatusFilter = "all";
  var openDetailIds = Object.create(null);
  var cmpMode = false;
  var cmpSel = [];
  var boundPortal = null;
  var boundKeydown = false;
  var activeClientOverride = null;
  var activeClientOverrideUser = "";
  var roCollapsedOverride = Object.create(null);

  function ic(size, stroke, body) {
    return (
      '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size +
      '" fill="none" stroke="currentColor" stroke-width="' + stroke +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body + "</svg>"
    );
  }

  var ICON_ADD = ic(18, "2.2", '<path d="M12 5v14M5 12h14"/>');
  var ICON_EDIT = ic(16, "1.8", '<path d="m15 5 4 4"/><path d="M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/>');
  var ICON_DEL = ic(16, "1.8", '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>');
  var ICON_OPEN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>';
  var ICON_DUP = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var ICON_EYE = ic(16, "1.8", '<path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z"/><circle cx="12" cy="12" r="3"/>');
  var ICON_SORT = '<svg class="gpp-sort-ico" viewBox="0 0 12 12" fill="none" aria-hidden="true" focusable="false"><path class="gpp-sa-u" d="M3 5l3-3 3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path class="gpp-sa-d" d="M3 7l3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_SEARCH = ic(15, "2", '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>');
  var ICON_GROUP = ic(16, "1.85", '<path d="M12 3 3 8l9 5 9-5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>');
  var ICON_EXPAND = ic(16, "1.85", '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/>');
  var ICON_COLLAPSE = ic(16, "1.85", '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M16 3v3a2 2 0 0 0 2 2h3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/>');
  var ICON_CATS = ic(16, "1.85", '<path d="M4 6h16M4 12h16M4 18h10"/>');
  var ICON_CSV = ic(16, "1.85", '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>');
  var ICON_MORE = ic(16, "1.9", '<circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/>');
  var ICON_USERS = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"></path></svg>';
  var ICON_HEAD_BADGE = '<span class="hp-head-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 7.2h7"/><path d="M8.5 10.2h7"/><path d="M8.5 13.2h2c4.4 0 4.4-6 0-6"/><path d="M8.5 13.2l4.8 4.3"/></svg></span>';
  var ICON_COMPARE = ic(15, "1.85", '<path d="M8 4H4v16h4M16 4h4v16h-4M9 8h6M9 12h6M9 16h6"/>');
  var ICON_CHEVRON = '<svg class="client-chevron" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m3 6 5 5 5-5"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatInr(amount) {
    var n = Math.round(Number(amount) || 0);
    return "\u20B9 " + n.toLocaleString("en-IN");
  }

  function userKeySuffix() {
    if (typeof window.__UK === "string" && window.__UK) return window.__UK;
    try {
      var u = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("fs-user") : "";
      if (u) return u;
    } catch (e) {}
    return "default";
  }

  function clientsStorageKey() { return "vr-add-expenses-clients-" + userKeySuffix(); }
  function storageKey() { return "vr-add-expenses-" + userKeySuffix(); }
  function seedStorageKey() { return "vr-add-expenses-seeded-" + userKeySuffix(); }
  function catStorageKey() { return "vr-add-expenses-cats-" + userKeySuffix(); }
  function grpStorageKey() { return "vr-add-expenses-grp-" + userKeySuffix(); }
  function gcStorageKey() { return "vr-add-expenses-gc-" + userKeySuffix(); }

  function canRead() {
    if (window.VR_PROD && window.VRSB) {
      var a = window.VR_ACCESS;
      if (!a || a.error || !Array.isArray(a.permissions)) return false;
      return a.permissions.indexOf("read_data") >= 0;
    }
    return true;
  }

  function canWrite() {
    if (window.VR_PROD && window.VRSB) {
      var a = window.VR_ACCESS;
      if (!a || a.error || !Array.isArray(a.permissions)) return false;
      return a.permissions.indexOf("write_data") >= 0;
    }
    return true;
  }

  function notify(msg) {
    try {
      if (typeof toast === "function") { toast(msg); return; }
      if (window.toast) { window.toast(msg); return; }
    } catch (e) {}
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function normalizeCategoryName(raw) {
    return String(raw == null ? "" : raw).replace(/\s+/g, " ").trim().slice(0, 30);
  }

  function normalizeClientName(raw) {
    return String(raw == null ? "" : raw).replace(/\s+/g, " ").trim().slice(0, MAX_CLIENT_NAME);
  }

  function slugId(name) {
    return String(name || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "client";
  }

  function uniqueClientId(name, profiles) {
    var base = slugId(name);
    var id = base;
    var i = 2;
    while (id in Object.prototype || hasOwn(profiles, id)) {
      id = base.slice(0, 20) + "-" + i++;
    }
    return id;
  }

  function fileSafeClientName(name) {
    return String(name || "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  }

  function colorForCategory(cat) {
    if (hasOwn(CATEGORY_COLORS, cat)) return CATEGORY_COLORS[cat];
    var hash = 0;
    var str = String(cat || "");
    for (var i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
    return EXTRA_CAT_COLORS[Math.abs(hash) % EXTRA_CAT_COLORS.length];
  }

  function sanitizeCustomCategories(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = Object.create(null);
    for (var d = 0; d < DEFAULT_CATEGORIES.length; d++) seen[DEFAULT_CATEGORIES[d].toLowerCase()] = true;
    seen.all = true;
    var out = [];
    for (var i = 0; i < arr.length && out.length < 50; i++) {
      var name = normalizeCategoryName(arr[i]);
      if (!name) continue;
      var key = name.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      out.push(name);
    }
    return out;
  }

  function categoriesForList(customList) {
    var custom = sanitizeCustomCategories(customList);
    if (!custom.length) return DEFAULT_CATEGORIES.slice();
    var out = DEFAULT_CATEGORIES.slice(0, -1);
    for (var i = 0; i < custom.length; i++) out.push(custom[i]);
    out.push("Other");
    return out;
  }

  function matchCategoryIn(raw, validCats) {
    var norm = normalizeCategoryName(raw);
    if (!norm) return "Other";
    var target = norm.toLowerCase();
    for (var i = 0; i < validCats.length; i++) {
      if (validCats[i].toLowerCase() === target) return validCats[i];
    }
    return "Other";
  }

  function cleanItemWithCats(raw, validCats) {
    if (!raw || typeof raw !== "object") return null;
    var name = String(raw.name == null ? "" : raw.name).replace(/\s+/g, " ").trim().slice(0, 60);
    if (!name) return null;
    var category = matchCategoryIn(raw.category, validCats || DEFAULT_CATEGORIES);
    var frequency = raw.frequency === "annual" ? "annual" : "monthly";
    var annual = Number(raw.annual);
    var monthly = Number(raw.monthly);
    if (!isFinite(annual) || annual < 0) annual = 0;
    if (!isFinite(monthly) || monthly < 0) monthly = 0;
    if (frequency === "monthly") {
      if (!(monthly > 0) && annual > 0) monthly = Math.round(annual / 12);
      monthly = Math.min(1e11, Math.round(monthly));
      annual = Math.min(1e12, Math.round(monthly * 12));
    } else {
      if (!(annual > 0) && monthly > 0) annual = Math.round(monthly * 12);
      annual = Math.min(1e12, Math.round(annual));
      monthly = Math.round(annual / 12);
    }
    var note = String(raw.note == null ? "" : raw.note).replace(/\s+/g, " ").trim().slice(0, 120);
    var id = String(raw.id == null ? "" : raw.id).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
    if (!id) id = "exp_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return { id: id, name: name, category: category, frequency: frequency, monthly: monthly, annual: annual, note: note };
  }

  function cleanItemsList(arr, customCats) {
    if (!Array.isArray(arr)) return [];
    var validCats = categoriesForList(customCats);
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < arr.length && out.length < 200; i++) {
      var item = cleanItemWithCats(arr[i], validCats);
      if (!item || seen[item.id]) continue;
      seen[item.id] = true;
      out.push(item);
    }
    return out;
  }

  function cleanCollapsedMap(raw) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    Object.keys(raw).forEach(function (k) {
      if (raw[k] === true) out[k] = true;
    });
    return out;
  }

  function buildDefaultExpenses() {
    var out = [];
    for (var i = 0; i < DEFAULT_EXPENSES.length; i++) {
      var item = cleanItemWithCats(DEFAULT_EXPENSES[i], DEFAULT_CATEGORIES);
      if (item) out.push(item);
    }
    return out;
  }

  function defaultInitialClientName() {
    try {
      if (typeof window.gppActiveName === "function") {
        var gn = normalizeClientName(window.gppActiveName());
        if (gn) return gn;
      }
    } catch (e) {}
    try {
      if (typeof window.fhpClientList === "function") {
        var fl = window.fhpClientList();
        if (Array.isArray(fl) && fl.length && fl[0] && fl[0].name) {
          var fn = normalizeClientName(fl[0].name);
          if (fn && fn.toLowerCase() !== "my plan") return fn;
        }
      }
    } catch (e) {}
    return "Primary Household";
  }

  function readLegacyCollapsed() {
    try {
      var raw = localStorage.getItem(gcStorageKey());
      return raw ? cleanCollapsedMap(JSON.parse(raw)) : {};
    } catch (e) {
      return {};
    }
  }

  function readLegacyCategories() {
    try {
      var raw = localStorage.getItem(catStorageKey());
      return raw ? sanitizeCustomCategories(JSON.parse(raw)) : [];
    } catch (e) {
      return [];
    }
  }

  function normalizeProfile(id, raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = normalizeClientName(raw.name) || "Client";
    var customCategories = sanitizeCustomCategories(raw.customCategories);
    var items = cleanItemsList(raw.items, customCategories);
    var created = Number(raw.created);
    var updated = Number(raw.updated);
    return {
      id: id,
      name: name,
      items: items,
      customCategories: customCategories,
      seeded: !!raw.seeded,
      collapsed: cleanCollapsedMap(raw.collapsed),
      source: typeof raw.source === "string" ? raw.source : "custom",
      created: isFinite(created) && created > 0 ? created : Date.now(),
      updated: isFinite(updated) && updated > 0 ? updated : Date.now()
    };
  }

  function buildInitialStore() {
    var legacyCustomCats = readLegacyCategories();
    var legacyCollapsed = readLegacyCollapsed();
    var legacyRaw = null;
    var legacySeeded = false;
    try {
      legacyRaw = localStorage.getItem(storageKey());
      legacySeeded = localStorage.getItem(seedStorageKey()) === "1";
    } catch (e) {}

    var items = [];
    var seeded = legacySeeded;
    var source = "legacy";
    if (legacyRaw === null || (!legacySeeded && (!legacyRaw || legacyRaw === "[]"))) {
      items = buildDefaultExpenses();
      seeded = true;
    } else if (legacyRaw) {
      try {
        var parsed = JSON.parse(legacyRaw);
        items = cleanItemsList(parsed, legacyCustomCats);
      } catch (e) {
        items = [];
      }
    }

    var now = Date.now();
    var initName = defaultInitialClientName();
    var id = slugId(initName);
    var profiles = {};
    profiles[id] = {
      id: id,
      name: initName,
      items: items,
      customCategories: legacyCustomCats,
      seeded: seeded,
      collapsed: legacyCollapsed,
      source: source,
      created: now,
      updated: now
    };
    return { active: id, profiles: profiles };
  }

  function persistStore(store) {
    if (!canWrite()) return false;
    try {
      localStorage.setItem(clientsStorageKey(), JSON.stringify(store));
      var activeProf = store.profiles[store.active];
      if (activeProf) {
        localStorage.setItem(storageKey(), JSON.stringify(activeProf.items));
        localStorage.setItem(catStorageKey(), JSON.stringify(activeProf.customCategories));
        localStorage.setItem(gcStorageKey(), JSON.stringify(activeProf.collapsed || {}));
        if (activeProf.seeded) localStorage.setItem(seedStorageKey(), "1");
      }
      return true;
    } catch (e) {
      notify("Unable to save expenses locally.");
      return false;
    }
  }

  function effectiveActiveId(store) {
    var uk = userKeySuffix();
    if (activeClientOverrideUser !== uk) {
      activeClientOverride = null;
      activeClientOverrideUser = uk;
      roCollapsedOverride = Object.create(null);
    }
    if (activeClientOverride && hasOwn(store.profiles, activeClientOverride)) {
      return activeClientOverride;
    }
    if (store.active && hasOwn(store.profiles, store.active)) {
      return store.active;
    }
    var keys = Object.keys(store.profiles);
    return keys[0] || "";
  }

  function loadStore() {
    if (!canRead()) return { active: "", profiles: {} };
    try {
      var raw = localStorage.getItem(clientsStorageKey());
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed.profiles && typeof parsed.profiles === "object") {
          var cleanProfiles = {};
          var ids = Object.keys(parsed.profiles);
          for (var i = 0; i < ids.length && i < MAX_CLIENTS; i++) {
            var id = String(ids[i] || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
            if (!id) continue;
            var prof = normalizeProfile(id, parsed.profiles[ids[i]]);
            if (prof) cleanProfiles[id] = prof;
          }
          var keys = Object.keys(cleanProfiles);
          if (keys.length) {
            var act = hasOwn(cleanProfiles, parsed.active) ? parsed.active : keys[0];
            return { active: act, profiles: cleanProfiles };
          }
        }
      }
    } catch (e) {}

    var initial = buildInitialStore();
    if (canWrite()) persistStore(initial);
    return initial;
  }

  function activeProfile(store) {
    var st = store || loadStore();
    var id = effectiveActiveId(st);
    return id && hasOwn(st.profiles, id) ? st.profiles[id] : null;
  }

  function isGrouped() {
    try {
      return localStorage.getItem(grpStorageKey()) !== "0";
    } catch (e) {
      return true;
    }
  }

  function setGrouped(on) {
    try {
      localStorage.setItem(grpStorageKey(), on ? "1" : "0");
    } catch (e) {}
  }

  function loadCollapsedMap() {
    var st = loadStore();
    var prof = activeProfile(st);
    if (!prof) return {};
    if (!canWrite() && hasOwn(roCollapsedOverride, prof.id)) {
      return Object.assign({}, roCollapsedOverride[prof.id]);
    }
    return Object.assign({}, prof.collapsed || {});
  }

  function saveCollapsedMap(map) {
    var st = loadStore();
    var prof = activeProfile(st);
    if (!prof) return;
    var cleaned = cleanCollapsedMap(map);
    if (!canWrite()) {
      roCollapsedOverride[prof.id] = cleaned;
      return;
    }
    prof.collapsed = cleaned;
    prof.updated = Date.now();
    persistStore(st);
  }

  function loadCustomCategories() {
    if (!canRead()) return [];
    var prof = activeProfile();
    return prof ? prof.customCategories.slice() : [];
  }

  function allCategories() {
    return categoriesForList(loadCustomCategories());
  }

  function saveCustomCategories(list) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return false;
    }
    var st = loadStore();
    var prof = activeProfile(st);
    if (!prof) return false;
    prof.customCategories = sanitizeCustomCategories(list);
    prof.updated = Date.now();
    return persistStore(st);
  }

  function addCategory(rawName) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var name = normalizeCategoryName(rawName);
    if (!name) return { ok: false, error: "Please enter a category name." };
    var lower = name.toLowerCase();
    if (lower === "all") return { ok: false, error: 'Category name "All" is reserved.' };
    var cats = allCategories();
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].toLowerCase() === lower) {
        return { ok: false, error: 'Category "' + cats[i] + '" already exists.' };
      }
    }
    var custom = loadCustomCategories();
    if (custom.length >= 50) return { ok: false, error: "Maximum of 50 custom categories reached." };
    custom.push(name);
    if (!saveCustomCategories(custom)) return { ok: false, error: "Unable to save categories locally." };
    return { ok: true, name: name, categories: allCategories() };
  }

  function deleteCategory(catName) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var norm = normalizeCategoryName(catName);
    var target = norm.toLowerCase();
    var st = loadStore();
    var prof = activeProfile(st);
    if (!prof) return { ok: false, error: "No active client found." };
    var idx = -1;
    var exact = norm;
    for (var i = 0; i < prof.customCategories.length; i++) {
      if (prof.customCategories[i].toLowerCase() === target) {
        idx = i;
        exact = prof.customCategories[i];
        break;
      }
    }
    if (idx < 0) return { ok: false, error: "Built-in categories cannot be deleted." };
    prof.customCategories.splice(idx, 1);
    var reassigned = 0;
    for (var j = 0; j < prof.items.length; j++) {
      if (prof.items[j].category.toLowerCase() === target) {
        prof.items[j].category = "Other";
        reassigned++;
      }
    }
    prof.updated = Date.now();
    if (!persistStore(st)) return { ok: false, error: "Unable to save categories locally." };
    if (categoryFilter.toLowerCase() === target) categoryFilter = "All";
    return { ok: true, name: exact, reassigned: reassigned };
  }

  function cleanItem(raw) {
    return cleanItemWithCats(raw, allCategories());
  }

  function loadExpenses() {
    if (!canRead()) return [];
    var prof = activeProfile();
    return prof ? prof.items.map(function (it) { return Object.assign({}, it); }) : [];
  }

  function saveExpenses(items) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return false;
    }
    var st = loadStore();
    var prof = activeProfile(st);
    if (!prof) return false;
    prof.items = cleanItemsList(items, prof.customCategories);
    prof.seeded = true;
    prof.updated = Date.now();
    return persistStore(st);
  }

  function computeSummary(items) {
    var totalAnnual = 0;
    var catSet = Object.create(null);
    var catTotals = Object.create(null);
    for (var i = 0; i < items.length; i++) {
      var a = Number(items[i].annual) || 0;
      totalAnnual += a;
      catSet[items[i].category] = true;
      catTotals[items[i].category] = (catTotals[items[i].category] || 0) + a;
    }
    var topCategory = "";
    var topAnnual = 0;
    Object.keys(catTotals).forEach(function (c) {
      if (catTotals[c] > topAnnual) {
        topAnnual = catTotals[c];
        topCategory = c;
      }
    });
    return {
      totalAnnual: Math.round(totalAnnual),
      avgMonthly: Math.round(totalAnnual / 12),
      count: items.length,
      categoryCount: Object.keys(catSet).length,
      topCategory: topCategory,
      topAnnual: Math.round(topAnnual),
      topShare: totalAnnual > 0 ? (topAnnual / totalAnnual) * 100 : 0
    };
  }

  function buildClientSummary(prof, activeId) {
    var s = computeSummary(prof.items || []);
    return {
      id: prof.id,
      name: prof.name,
      active: prof.id === activeId,
      itemCount: s.count,
      categoryCount: s.categoryCount,
      totalAnnual: s.totalAnnual,
      avgMonthly: s.avgMonthly,
      topCategory: s.topCategory,
      topShare: s.topShare,
      customCategoryCount: (prof.customCategories || []).length,
      seeded: !!prof.seeded,
      source: prof.source || "custom",
      created: prof.created,
      updated: prof.updated
    };
  }

  function getClients() {
    if (!canRead()) return [];
    var st = loadStore();
    var act = effectiveActiveId(st);
    return Object.keys(st.profiles).map(function (id) {
      return buildClientSummary(st.profiles[id], act);
    });
  }

  function getActiveClient() {
    var st = loadStore();
    var act = effectiveActiveId(st);
    return act && hasOwn(st.profiles, act) ? buildClientSummary(st.profiles[act], act) : null;
  }

  function nameTaken(name, profiles, excludeId) {
    var target = name.toLowerCase();
    return Object.keys(profiles).some(function (id) {
      return id !== excludeId && profiles[id].name.toLowerCase() === target;
    });
  }

  function switchClient(id) {
    var st = loadStore();
    if (!hasOwn(st.profiles, id)) return false;
    activeClientOverrideUser = userKeySuffix();
    if (canWrite()) {
      st.active = id;
      activeClientOverride = null;
      persistStore(st);
    } else {
      activeClientOverride = id;
    }
    searchQuery = "";
    categoryFilter = "All";
    refreshViewInPlace();
    syncDrawerPortal();
    return true;
  }

  function addClient(rawName, opts) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var name = normalizeClientName(rawName);
    if (!name) return { ok: false, error: "Enter a client name." };
    var st = loadStore();
    if (Object.keys(st.profiles).length >= MAX_CLIENTS) {
      return { ok: false, error: "You can keep up to " + MAX_CLIENTS + " clients." };
    }
    if (nameTaken(name, st.profiles, null)) {
      return { ok: false, error: "A client with this name already exists." };
    }
    var o = opts && typeof opts === "object" ? opts : {};
    var seedDefaults = !!o.seedDefaults;
    var source = typeof o.source === "string" && o.source ? o.source : "custom";
    var id = uniqueClientId(name, st.profiles);
    var now = Date.now();
    st.profiles[id] = {
      id: id,
      name: name,
      items: seedDefaults ? buildDefaultExpenses() : [],
      customCategories: [],
      seeded: seedDefaults,
      collapsed: {},
      source: source,
      created: now,
      updated: now
    };
    st.active = id;
    activeClientOverride = null;
    if (!persistStore(st)) return { ok: false, error: "Unable to save client locally." };
    searchQuery = "";
    categoryFilter = "All";
    refreshViewInPlace();
    syncDrawerPortal();
    return { ok: true, client: buildClientSummary(st.profiles[id], id) };
  }

  function renameClient(id, rawName) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var name = normalizeClientName(rawName);
    if (!name) return { ok: false, error: "Enter a client name." };
    var st = loadStore();
    if (!hasOwn(st.profiles, id)) return { ok: false, error: "Client not found." };
    if (nameTaken(name, st.profiles, id)) {
      return { ok: false, error: "A client with this name already exists." };
    }
    st.profiles[id].name = name;
    st.profiles[id].updated = Date.now();
    if (!persistStore(st)) return { ok: false, error: "Unable to rename client locally." };
    refreshViewInPlace();
    syncDrawerPortal();
    return { ok: true, client: buildClientSummary(st.profiles[id], effectiveActiveId(st)) };
  }

  function duplicateClient(id) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var st = loadStore();
    if (!hasOwn(st.profiles, id)) return { ok: false, error: "Client not found." };
    if (Object.keys(st.profiles).length >= MAX_CLIENTS) {
      return { ok: false, error: "You can keep up to " + MAX_CLIENTS + " clients." };
    }
    var src = st.profiles[id];
    var copyName = normalizeClientName(src.name + " (copy)");
    var i = 2;
    while (nameTaken(copyName, st.profiles, null)) {
      copyName = normalizeClientName(src.name.slice(0, MAX_CLIENT_NAME - 9) + " (copy " + i++ + ")");
    }
    var newId = uniqueClientId(copyName, st.profiles);
    var now = Date.now();
    st.profiles[newId] = {
      id: newId,
      name: copyName,
      items: src.items.map(function (it) { return Object.assign({}, it); }),
      customCategories: src.customCategories.slice(),
      seeded: !!src.seeded,
      collapsed: Object.assign({}, src.collapsed || {}),
      source: "custom",
      created: now,
      updated: now
    };
    if (!persistStore(st)) return { ok: false, error: "Unable to duplicate client locally." };
    refreshViewInPlace();
    syncDrawerPortal();
    return { ok: true, client: buildClientSummary(st.profiles[newId], effectiveActiveId(st)) };
  }

  function deleteClient(id) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var st = loadStore();
    if (!hasOwn(st.profiles, id)) return { ok: false, error: "Client not found." };
    var keys = Object.keys(st.profiles);
    if (keys.length < 2) {
      return { ok: false, error: "You cannot delete the only remaining client." };
    }
    var deletedName = st.profiles[id].name;
    var wasActive = effectiveActiveId(st) === id;
    delete st.profiles[id];
    cmpSel = cmpSel.filter(function (cid) { return cid !== id; });
    if (cmpSel.length < MIN_COMPARE) cmpMode = false;
    if (wasActive) {
      st.active = Object.keys(st.profiles)[0];
      activeClientOverride = null;
      searchQuery = "";
      categoryFilter = "All";
    }
    if (!persistStore(st)) return { ok: false, error: "Unable to delete client locally." };
    refreshViewInPlace();
    syncDrawerPortal();
    return { ok: true, name: deletedName, active: st.active };
  }

  function filterItems(items) {
    var q = searchQuery.trim().toLowerCase();
    return items.filter(function (it) {
      if (categoryFilter !== "All" && it.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().indexOf(q) >= 0 ||
        it.category.toLowerCase().indexOf(q) >= 0 ||
        (it.note && it.note.toLowerCase().indexOf(q) >= 0)
      );
    });
  }

  function sortVal(it, key) {
    if (key === "annual" || key === "share") return Number(it.annual) || 0;
    if (key === "monthly") return Number(it.monthly) || 0;
    if (key === "category") return String(it.category || "").toLowerCase();
    if (key === "frequency") return String(it.frequency || "").toLowerCase();
    return String(it.name || "").toLowerCase();
  }

  function sortItems(items) {
    var copy = items.slice();
    copy.sort(function (a, b) {
      var av = sortVal(a, sortKey);
      var bv = sortVal(b, sortKey);
      if (av > bv) return sortDir;
      if (av < bv) return -sortDir;
      var an = String(a.name || "").toLowerCase();
      var bn = String(b.name || "").toLowerCase();
      return an > bn ? 1 : an < bn ? -1 : 0;
    });
    return copy;
  }

  function buildGroups(sortedItems, grandTotalAnnual, collapsedMap) {
    var list = [];
    var byCat = Object.create(null);
    for (var i = 0; i < sortedItems.length; i++) {
      var it = sortedItems[i];
      if (!hasOwn(byCat, it.category)) {
        byCat[it.category] = { category: it.category, items: [], annual: 0, monthly: 0 };
        list.push(byCat[it.category]);
      }
      byCat[it.category].items.push(it);
      byCat[it.category].annual += Number(it.annual) || 0;
      byCat[it.category].monthly += Number(it.monthly) || 0;
    }
    list.sort(function (a, b) {
      if (b.annual !== a.annual) return b.annual - a.annual;
      return a.category > b.category ? 1 : a.category < b.category ? -1 : 0;
    });
    for (var g = 0; g < list.length; g++) {
      list[g].collapsed = !!collapsedMap[list[g].category];
      list[g].color = colorForCategory(list[g].category);
      list[g].share = grandTotalAnnual > 0 ? ((list[g].annual / grandTotalAnnual) * 100).toFixed(1) + "%" : "0.0%";
    }
    return list;
  }

  function missingDefaultExpenses(items) {
    var seenIds = Object.create(null);
    var seenNames = Object.create(null);
    for (var i = 0; i < items.length; i++) {
      if (items[i].id) seenIds[items[i].id] = true;
      if (items[i].name) seenNames[items[i].name.toLowerCase()] = true;
    }
    var defaults = buildDefaultExpenses();
    var out = [];
    for (var j = 0; j < defaults.length; j++) {
      var d = defaults[j];
      if (seenIds[d.id] || seenNames[d.name.toLowerCase()]) continue;
      out.push(d);
    }
    return out;
  }

  function sortArrowSvg(key) {
    if (sortKey !== key) return "";
    return (
      '<span class="ae-sort-arr" aria-hidden="true">' +
      (sortDir > 0
        ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 10 4-4 4 4"/></svg>'
        : '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>') +
      "</span>"
    );
  }

  function thBtn(key, label, cls) {
    var ariaSort = sortKey === key ? (sortDir > 0 ? "ascending" : "descending") : "none";
    return (
      "<th" + (cls ? ' class="' + cls + '"' : "") + ' aria-sort="' + ariaSort + '">' +
        '<button type="button" data-ae-sort="' + key + '">' +
          "<span>" + label + "</span>" + sortArrowSvg(key) +
        "</button>" +
      "</th>"
    );
  }

  function clientTriggerHTML(id, label, isDrawerTrigger) {
    var display = label || "Primary Household";
    var triggerAttr = isDrawerTrigger === false ? 'data-aep="toadd"' : 'data-aep-drawer-trigger="1"';
    var expandedAttr = isDrawerTrigger === false ? "" : (' aria-expanded="' + String(!!drawerOpen) + '" aria-controls="aep-drawer"');
    return (
      '<div class="dz-client">' +
        '<span class="dz-client-l">Client</span>' +
        '<button type="button" class="client-trigger gpp-client-trigger"' + (id ? (' id="' + esc(id) + '"') : "") + " " + triggerAttr + expandedAttr + ' title="' + esc(display) + '">' +
          '<span class="client-trigger-value">' + esc(display) + "</span>" +
          ICON_CHEVRON +
        "</button>" +
      "</div>"
    );
  }

  function renderWorkspaceHtml(allItems) {
    var writable = canWrite();
    var active = getActiveClient();
    var clientName = active ? active.name : "Primary Household";
    var categories = allCategories();
    if (categoryFilter !== "All" && categories.indexOf(categoryFilter) < 0) {
      categoryFilter = "All";
    }
    var sum = computeSummary(allItems);
    var filtered = filterItems(allItems);
    var sorted = sortItems(filtered);
    var grouped = isGrouped() && categoryFilter === "All";
    var collapsedMap = loadCollapsedMap();
    var disAttr = writable ? "" : ' disabled title="Read-only access"';
    var hasMissingDefaults = missingDefaultExpenses(allItems).length > 0;

    var bodyContent = "";
    if (!allItems.length) {
      bodyContent =
        '<div class="ae-empty">' +
          "<h2>No expenses added yet</h2>" +
          "<p>Add recurring monthly or annual household expenses for " + esc(clientName) + " to track annual outflow.</p>" +
          '<div class="ae-empty-acts">' +
            '<button type="button" class="p hp-add ae-add-btn" data-ae-add="1"' + disAttr + ">" + ICON_ADD + "<span>Add First Expense</span></button>" +
            '<button type="button" class="tbs" id="ae-seed-btn" data-ae-seed="1"' + disAttr + ">Load Default Expenses</button>" +
          "</div>" +
        "</div>";
    } else if (!sorted.length) {
      bodyContent =
        '<div class="ae-empty">' +
          "<h2>No matching expenses</h2>" +
          "<p>Try clearing your search filter or choosing another category.</p>" +
          '<button type="button" data-ae-reset="1">Clear Filters</button>' +
        "</div>";
    } else {
      var groups = grouped ? buildGroups(sorted, sum.totalAnnual, collapsedMap) : null;

      function renderRow(it, rowClass) {
        var share = sum.totalAnnual > 0 ? ((it.annual / sum.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
        var subParts = [];
        if (!grouped) subParts.push(esc(it.category));
        if (it.note) subParts.push(esc(it.note));
        var subHtml = subParts.length ? '<div class="ae-subline">' + subParts.join(" \u00B7 ") + "</div>" : "";
        return (
          '<tr data-ae-row="' + esc(it.id) + '"' + (rowClass ? ' class="' + rowClass + '"' : "") + ">" +
            "<td>" +
              '<div class="ae-item-cell">' +
                '<div class="ae-item-name">' + esc(it.name) + "</div>" +
                subHtml +
              "</div>" +
            "</td>" +
            '<td class="ae-num">' + esc(formatInr(it.annual)) + "</td>" +
            '<td class="ae-num">' + esc(formatInr(it.monthly)) + "</td>" +
            "<td>" + (it.frequency === "monthly" ? "Monthly" : "Annual") + "</td>" +
            '<td class="ae-num">' + share + "</td>" +
            '<td class="ae-act-cell"><div class="ae-acts">' +
              '<button type="button" class="vr-ib ae-act-btn" data-ae-edit="' + esc(it.id) + '" aria-label="Edit ' + esc(it.name) + '" title="Edit"' + disAttr + ">" + ICON_EDIT + "</button>" +
              '<button type="button" class="vr-ib ae-act-btn is-del" data-ae-del="' + esc(it.id) + '" aria-label="Delete ' + esc(it.name) + '" title="Delete"' + disAttr + ">" + ICON_DEL + "</button>" +
            "</div></td>" +
          "</tr>"
        );
      }

      var rowsHtml = "";
      if (grouped) {
        rowsHtml = groups.map(function (g) {
          var garSvg = g.collapsed
            ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 4 4-4 4"/></svg>'
            : '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';
          var hdr =
            '<tr class="gh' + (g.collapsed ? " is-collapsed" : " is-open") + '" style="--c:' + esc(g.color) + '">' +
              "<td>" +
                '<button type="button" class="gtg" data-ae-gh="' + esc(g.category) + '" aria-expanded="' + String(!g.collapsed) + '" title="' + (g.collapsed ? "Expand" : "Collapse") + " " + esc(g.category) + '">' +
                  '<span class="gar" aria-hidden="true">' + garSvg + "</span>" +
                  '<span class="ae-gh-name">' + esc(g.category) + "</span>" +
                  "<small>" + g.items.length + " item" + (g.items.length === 1 ? "" : "s") + " \u2022 " + g.share + "</small>" +
                "</button>" +
              "</td>" +
              '<td class="ae-num">' + esc(formatInr(g.annual)) + "</td>" +
              '<td class="ae-num">' + esc(formatInr(Math.round(g.annual / 12))) + "</td>" +
              '<td class="ae-dash">\u2014</td>' +
              '<td class="ae-num">' + g.share + "</td>" +
              '<td class="ae-dash">\u2014</td>' +
            "</tr>";
          if (g.collapsed) return hdr;
          return hdr + g.items.map(function (it) { return renderRow(it, "ae-child-row"); }).join("");
        }).join("");
      } else {
        rowsHtml = sorted.map(function (it) { return renderRow(it, ""); }).join("");
      }

      var fSum = computeSummary(sorted);
      var footShare = sum.totalAnnual > 0 ? ((fSum.totalAnnual / sum.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
      var totalLabel = "Total (" + sorted.length + " Expense Item" + (sorted.length === 1 ? "" : "s") + (sorted.length < allItems.length ? ", Filtered" : "") + ")";

      var tableHtml =
        '<div class="tw ae-tw" role="region" aria-label="Expenses table" tabindex="0">' +
          '<table class="ut ae-t">' +
            "<thead><tr>" +
              thBtn("name", "Expense Item", "") +
              thBtn("annual", "Annual (\u20B9)", "ae-num") +
              thBtn("monthly", "Monthly (\u20B9)", "ae-num") +
              thBtn("frequency", "Frequency", "") +
              thBtn("share", "% Share", "ae-num") +
              '<th class="ae-act-hd">Action</th>' +
            "</tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody>" +
            '<tfoot><tr class="t">' +
              "<td>" + esc(totalLabel) + "</td>" +
              '<td class="ae-num">' + esc(formatInr(fSum.totalAnnual)) + "</td>" +
              '<td class="ae-num">' + esc(formatInr(fSum.avgMonthly)) + "</td>" +
              "<td></td>" +
              '<td class="ae-num">' + footShare + "</td>" +
              "<td></td>" +
            "</tr></tfoot>" +
          "</table>" +
        "</div>";

      function renderCard(it) {
        var pctVal = sum.totalAnnual > 0 ? (it.annual / sum.totalAnnual) * 100 : 0;
        var share = pctVal.toFixed(1) + "%";
        var col = colorForCategory(it.category);
        return (
          '<article class="ae-mcard" data-ae-card="' + esc(it.id) + '" style="--c:' + esc(col) + '">' +
            '<div class="ae-mcard-top">' +
              '<div><div class="ae-mcard-title">' + esc(it.name) + '</div><div class="ae-mcard-cat">' + esc(it.category) + " \u00B7 " + (it.frequency === "monthly" ? "Monthly" : "Annual") + "</div></div>" +
              '<div class="ae-mcard-hero"><b>' + esc(formatInr(it.annual)) + '</b><div class="ae-mcard-k">Annual</div></div>' +
            "</div>" +
            '<div class="ae-mcard-kpis">' +
              '<div><span>Monthly</span><b>' + esc(formatInr(it.monthly)) + "</b></div>" +
              '<div><span>Frequency</span><b>' + (it.frequency === "monthly" ? "Monthly" : "Annual") + "</b></div>" +
              '<div><span>Share</span><b>' + share + "</b></div>" +
            "</div>" +
            '<div class="ae-sbar" aria-hidden="true"><i style="width:' + Math.min(100, pctVal).toFixed(1) + "%;background:" + esc(col) + '"></i></div>' +
            (it.note ? '<div class="ae-item-note">' + esc(it.note) + "</div>" : "") +
            '<div class="ae-mcard-acts">' +
              '<button type="button" class="tbs" data-ae-edit="' + esc(it.id) + '"' + disAttr + ">" + ICON_EDIT + "<span>Edit</span></button>" +
              '<button type="button" class="tbs d" data-ae-del="' + esc(it.id) + '"' + disAttr + ">" + ICON_DEL + "<span>Delete</span></button>" +
            "</div>" +
          "</article>"
        );
      }

      var cardsListHtml = "";
      if (grouped) {
        cardsListHtml = groups.map(function (g) {
          var garSvg = g.collapsed
            ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 4 4-4 4"/></svg>'
            : '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';
          var ch =
            '<div class="ae-hgh" style="--c:' + esc(g.color) + '">' +
              '<button type="button" class="gtg" data-ae-gh="' + esc(g.category) + '" aria-expanded="' + String(!g.collapsed) + '">' +
                '<span class="gar" aria-hidden="true">' + garSvg + "</span>" +
                '<span class="ae-gh-name">' + esc(g.category) + "</span>" +
                "<small>" + g.items.length + " item" + (g.items.length === 1 ? "" : "s") + " \u2022 " + g.share + "</small>" +
              "</button>" +
              "<b>" + esc(formatInr(g.annual)) + "</b>" +
            "</div>";
          if (g.collapsed) return ch;
          return ch + g.items.map(renderCard).join("");
        }).join("");
      } else {
        cardsListHtml = sorted.map(renderCard).join("");
      }

      var totalCardHtml =
        '<div class="ae-mcard ae-mtotal">' +
          '<div class="ae-mcard-top">' +
            '<div><div class="ae-mcard-title">' + esc(totalLabel) + '</div><div class="ae-mcard-cat">Avg. Monthly: ' + esc(formatInr(fSum.avgMonthly)) + "</div></div>" +
            '<div class="ae-mcard-hero"><b>' + esc(formatInr(fSum.totalAnnual)) + '</b><div class="ae-mcard-k">Total Annual</div></div>' +
          "</div>" +
        "</div>";

      bodyContent = tableHtml + '<div class="ae-cards">' + cardsListHtml + totalCardHtml + "</div>";
    }

    var grpPressed = isGrouped();
    return (
      '<section id="add-exp-pg" aria-labelledby="ae-title">' +
        '<div class="hp-head ae-head">' +
          '<button type="button" class="p hp-add ae-add-btn" id="ae-add-btn" data-ae-add="1"' + disAttr + "><span>+ Add Expense</span></button>" +
          '<div class="hp-head-left">' +
            ICON_HEAD_BADGE +
            '<div class="hp-ttl">' +
              '<h1 id="ae-title">Add Expenses</h1>' +
              '<p>Household expenses for <b id="ae-active-client-name">' + esc(clientName) + "</b> \u00B7 Amounts in &#8377;.</p>" +
            "</div>" +
          "</div>" +
          '<div class="hp-head-right">' +
            clientTriggerHTML("aep-sel", clientName, true) +
          "</div>" +
        "</div>" +
        (!writable ? '<p class="ae-ro-note" role="status">This account has read-only access. Existing clients and expenses can be viewed, switched, filtered, and exported.</p>' : "") +
        '<div class="ae-kpis">' +
          '<div class="rpk-c ae-kpi"><p class="ae-kpi-lbl">Total Annual Expenditure</p><p class="ae-kpi-val" id="ae-kpi-annual">' + esc(formatInr(sum.totalAnnual)) + '</p><p class="ae-kpi-sub">Combined yearly outflow</p></div>' +
          '<div class="rpk-c ae-kpi"><p class="ae-kpi-lbl">Average Monthly Expenditure</p><p class="ae-kpi-val" id="ae-kpi-monthly">' + esc(formatInr(sum.avgMonthly)) + '</p><p class="ae-kpi-sub">Annual total divided by 12</p></div>' +
          '<div class="rpk-c ae-kpi"><p class="ae-kpi-lbl">Total Expense Items</p><p class="ae-kpi-val" id="ae-kpi-count">' + esc(String(sum.count)) + '</p><p class="ae-kpi-sub">' + esc(String(sum.categoryCount)) + " categor" + (sum.categoryCount === 1 ? "y" : "ies") + "</p></div>" +
        "</div>" +
        '<div class="card ae-card">' +
          '<div class="ae-tools">' +
            '<label class="ae-search">' +
              ICON_SEARCH +
              '<input type="search" id="ae-search" data-filter="1" placeholder="Search expenses..." aria-label="Search expenses" value="' + esc(searchQuery) + '">' +
            "</label>" +
            '<div class="ae-cat-wrap">' +
              '<select id="ae-cat-filter" data-filter="1" aria-label="Filter by category">' +
                '<option value="All"' + (categoryFilter === "All" ? " selected" : "") + ">All Categories</option>" +
                categories.map(function (c) {
                  return '<option value="' + esc(c) + '"' + (categoryFilter === c ? " selected" : "") + ">" + esc(c) + "</option>";
                }).join("") +
              "</select>" +
            "</div>" +
            '<div class="ae-mob">' +
              '<select id="ae-sort-sel" data-filter="1" aria-label="Sort expenses by">' +
                SORT_OPTIONS.map(function (opt) {
                  return '<option value="' + opt[0] + '"' + (sortKey === opt[0] ? " selected" : "") + ">Sort: " + opt[1] + "</option>";
                }).join("") +
              "</select>" +
              '<button type="button" id="ae-sort-dir" class="ae-sd" data-ae-sortdir="1" aria-label="Toggle sort direction" title="Toggle sort direction">' + (sortDir > 0 ? "\u25B2" : "\u25BC") + "</button>" +
              '<button type="button" id="ae-tools-btn" class="ae-tools-btn" data-ae-tools="1" aria-label="More expense tools" title="More expense tools" aria-expanded="' + String(!!toolsOpen) + '" aria-controls="ae-more">' + ICON_MORE + "</button>" +
            "</div>" +
            '<div class="ae-more' + (toolsOpen ? " open" : "") + '" id="ae-more">' +
              '<div class="ae-sort">' +
                '<button type="button" id="ae-grp-btn" class="ae-tgl" data-ae-grp="1" aria-pressed="' + String(grpPressed) + '" aria-label="Group expenses by category" title="Group expenses by category">' +
                  ICON_GROUP + "<span>Group by category</span>" +
                "</button>" +
                (grpPressed
                  ? '<button type="button" class="ae-grp-icon" data-ae-gh-all="expand" aria-label="Expand all categories" title="Expand all categories">' + ICON_EXPAND + "</button>" +
                    '<button type="button" class="ae-grp-icon" data-ae-gh-all="collapse" aria-label="Collapse all categories" title="Collapse all categories">' + ICON_COLLAPSE + "</button>"
                  : "") +
              "</div>" +
              '<div class="ae-portfolio-actions">' +
                '<button type="button" class="ae-cat-btn" id="ae-cat-btn" data-ae-cats="1"' + disAttr + ">" + ICON_CATS + "<span>+ Add Category</span></button>" +
                (hasMissingDefaults ? '<button type="button" class="ae-cat-btn" id="ae-seed-top-btn" data-ae-seed="1"' + disAttr + "><span>Load Default Expenses</span></button>" : "") +
                '<button type="button" class="ae-cat-btn ae-csv-btn" id="ae-csv-btn" data-ae-csv="1" aria-label="Export CSV" title="Export expenses to a CSV file">' + ICON_CSV + '<span class="ae-csv-lbl">CSV</span></button>' +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div id="ae-body">' + bodyContent + "</div>" +
        "</div>" +
      "</section>"
    );
  }

  function notifyNavRefresh() {
    try {
      if (window.VRMobileDrawer && typeof window.VRMobileDrawer.refresh === "function") window.VRMobileDrawer.refresh();
      if (window.VRNavSidebar && typeof window.VRNavSidebar.refresh === "function") window.VRNavSidebar.refresh();
    } catch (e) {}
  }

  function clientStatusOf(c) {
    return (c && c.itemCount > 0) ? "with" : "empty";
  }

  function formatShortDate(ts) {
    if (!ts) return "\u2014";
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "\u2014";
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
  }

  function sortClientsList(list) {
    if (!clientSortKey || !clientSortDir) return list;
    var dir = clientSortDir === "desc" ? -1 : 1;
    var key = clientSortKey;
    return list.slice().sort(function (a, b) {
      if (key === "name") {
        var an = String(a.name || "").toLowerCase();
        var bn = String(b.name || "").toLowerCase();
        return an > bn ? dir : an < bn ? -dir : 0;
      }
      if (key === "status") {
        var ar = clientStatusOf(a) === "with" ? 0 : 1;
        var br = clientStatusOf(b) === "with" ? 0 : 1;
        if (ar !== br) return (ar - br) * dir;
      } else if (key === "topCategory") {
        var ac = String(a.topCategory || "").toLowerCase();
        var bc = String(b.topCategory || "").toLowerCase();
        if (!ac && bc) return 1;
        if (ac && !bc) return -1;
        if (ac !== bc) return ac > bc ? dir : -dir;
      } else {
        var av = key === "annual" ? Number(a.totalAnnual) : key === "monthly" ? Number(a.avgMonthly) : Number(a.itemCount);
        var bv = key === "annual" ? Number(b.totalAnnual) : key === "monthly" ? Number(b.avgMonthly) : Number(b.itemCount);
        var aEmpty = !isFinite(av) || (a.itemCount === 0 && key !== "items");
        var bEmpty = !isFinite(bv) || (b.itemCount === 0 && key !== "items");
        if (aEmpty && !bEmpty) return 1;
        if (!aEmpty && bEmpty) return -1;
        if (av !== bv) return (av - bv) * dir;
      }
      var fa = String(a.name || "").toLowerCase();
      var fb = String(b.name || "").toLowerCase();
      return fa > fb ? 1 : fa < fb ? -1 : 0;
    });
  }

  function clientSortThHTML(key, label, cls) {
    var active = clientSortKey === key && (clientSortDir === "asc" || clientSortDir === "desc");
    var ariaSort = active ? (clientSortDir === "asc" ? "ascending" : "descending") : "none";
    var stateCls = active ? (" is-" + clientSortDir) : "";
    return (
      "<th scope=\"col\"" + (cls ? ' class="' + cls + '"' : "") + ' aria-sort="' + ariaSort + '">' +
        '<button type="button" class="gpp-sort-btn' + stateCls + '" data-aep="sort:' + esc(key) + '">' +
          "<span>" + esc(label) + "</span>" + ICON_SORT +
        "</button>" +
      "</th>"
    );
  }

  function computeClientBookStats(clients) {
    var total = clients.length;
    var withCount = 0;
    var emptyCount = 0;
    var totalAnnual = 0;
    var totalMonthlyWith = 0;
    for (var i = 0; i < total; i++) {
      var c = clients[i];
      if (c.itemCount > 0) {
        withCount++;
        totalAnnual += Number(c.totalAnnual) || 0;
        totalMonthlyWith += Number(c.avgMonthly) || 0;
      } else {
        emptyCount++;
      }
    }
    return {
      total: total,
      withCount: withCount,
      emptyCount: emptyCount,
      totalAnnual: Math.round(totalAnnual),
      avgMonthly: withCount ? Math.round(totalMonthlyWith / withCount) : 0
    };
  }

  function clientKpiStripHTML(stats) {
    if (!stats.total) return "";
    return (
      '<div class="gpp-kpis" aria-label="Expense client book summary">' +
        '<div class="gpp-kpi"><span class="gpp-kpi-l">Clients</span><b class="gpp-kpi-v">' + stats.total + "</b></div>" +
        '<div class="gpp-kpi"><span class="gpp-kpi-l">Budgeted</span><b class="gpp-kpi-v' + (stats.withCount ? " is-ok" : "") + '">' + stats.withCount + '</b><span class="gpp-kpi-s">\u00B7 ' + stats.emptyCount + " empty</span></div>" +
        '<div class="gpp-kpi"><span class="gpp-kpi-l">Total annual</span><b class="gpp-kpi-v">' + esc(formatInr(stats.totalAnnual)) + "</b></div>" +
        '<div class="gpp-kpi"><span class="gpp-kpi-l">Avg monthly</span><b class="gpp-kpi-v">' + esc(formatInr(stats.avgMonthly)) + "</b></div>" +
      "</div>"
    );
  }

  function clientStatusTabsHTML(stats) {
    var tabs = [
      { id: "all", label: "All", count: stats.total },
      { id: "with", label: "With expenses", count: stats.withCount },
      { id: "empty", label: "Empty", count: stats.emptyCount }
    ];
    return (
      '<div class="gpp-tabs" role="tablist" aria-label="Filter clients by status">' +
        tabs.map(function (t) {
          var on = clientStatusFilter === t.id;
          return (
            '<button type="button" role="tab" aria-selected="' + String(on) + '" class="gpp-tab' + (on ? " is-on" : "") + '" data-aep="st:' + t.id + '">' +
              "<span>" + esc(t.label) + '</span><span class="gpp-tab-c">' + t.count + "</span>" +
            "</button>"
          );
        }).join("") +
      "</div>"
    );
  }

  function clientDetailGridHTML(c) {
    var share = c.totalAnnual > 0 ? c.topShare.toFixed(1) + "%" : "0.0%";
    function cell(lbl, val) {
      return "<div><small>" + esc(lbl) + "</small><b>" + esc(val) + "</b></div>";
    }
    return (
      '<div class="gpp-detail-grid">' +
        cell("Annual outflow", formatInr(c.totalAnnual)) +
        cell("Avg. monthly", formatInr(c.avgMonthly)) +
        cell("Expense items", String(c.itemCount)) +
        cell("Categories used", String(c.categoryCount)) +
        cell("Top category", c.topCategory || "\u2014") +
        cell("Top category share", share) +
        cell("Custom categories", String(c.customCategoryCount || 0)) +
        cell("Last updated", formatShortDate(c.updated)) +
      "</div>"
    );
  }

  function renderDrawerCompareHTML(allClients) {
    var selected = cmpSel.map(function (id) {
      return allClients.find(function (c) { return c.id === id; });
    }).filter(Boolean);
    if (selected.length < MIN_COMPARE) {
      cmpMode = false;
      return "";
    }
    var defs = [
      ["Annual Expenses", function (c) { return formatInr(c.totalAnnual); }, function (c) { return c.totalAnnual; }, "high"],
      ["Avg. Monthly", function (c) { return formatInr(c.avgMonthly); }, function (c) { return c.avgMonthly; }, "high"],
      ["Expense Items", function (c) { return String(c.itemCount); }, function (c) { return c.itemCount; }, ""],
      ["Categories", function (c) { return String(c.categoryCount); }, function (c) { return c.categoryCount; }, ""],
      ["Top Category", function (c) { return c.topCategory || "\u2014"; }, null, ""],
      ["Top Category Share", function (c) { return c.totalAnnual > 0 ? c.topShare.toFixed(1) + "%" : "0.0%"; }, function (c) { return c.topShare; }, ""]
    ];
    var head = selected.map(function (c) {
      return '<th scope="col"><span class="gpp-cmp-name aep-cmp-name">' + esc(c.name) + "</span>" + (c.active ? '<span class="fhp-chip fhp-act">Active</span>' : "") + "</th>";
    }).join("");
    var body = defs.map(function (d) {
      var vals = d[2] ? selected.map(d[2]) : [];
      var maxVal = d[3] === "high" && vals.length > 1 ? Math.max.apply(null, vals) : null;
      var allEqual = maxVal != null && vals.every(function (v) { return v === maxVal; });
      return (
        "<tr>" +
          '<th scope="row">' + esc(d[0]) + "</th>" +
          selected.map(function (c, idx) {
            var isMax = maxVal != null && !allEqual && vals[idx] === maxVal;
            return (
              '<td class="num' + (isMax ? " is-top" : "") + '" data-label="' + esc(c.name) + '">' +
                "<b>" + esc(d[1](c)) + "</b>" +
                (isMax ? '<span class="gpp-top-mark" title="Highest value in this row">\u2605</span>' : "") +
              "</td>"
            );
          }).join("") +
        "</tr>"
      );
    }).join("");
    return (
      '<section class="gpp-compare aep-compare" data-aep-compare="1" aria-label="Client expense comparison">' +
        '<div class="gpp-cmp-bar aep-cmp-bar">' +
          '<button type="button" class="gpp-act" data-aep="cmpback">\u2190 Back to clients</button>' +
          '<h3>Compare clients <span class="gpp-count">' + selected.length + "</span></h3>" +
          (window.rptInfo ? window.rptInfo("\u2605 marks the highest value in each row. Annual Expenses and Avg. Monthly include all saved expenses for each client.", "About this comparison") : "") +
        "</div>" +
        '<div class="gpp-table-wrap aep-table-wrap">' +
          '<table class="gpp-cmp-table aep-cmp-table"><thead><tr><th scope="col" class="gpp-cmp-corner">Metric</th>' + head + "</tr></thead><tbody>" + body + "</tbody></table>" +
        "</div>" +
      "</section>"
    );
  }

  function renderClientsContentHTML(clients, opts) {
    var inDrawer = !!(opts && opts.inDrawer);
    var writable = canWrite();
    var disAttr = writable ? "" : ' disabled title="Read-only access"';
    var validIds = Object.create(null);
    clients.forEach(function (c) { validIds[c.id] = true; });
    cmpSel = cmpSel.filter(function (id) { return !!validIds[id]; });

    var showCmp = cmpMode && cmpSel.length >= MIN_COMPARE;
    if (!showCmp) cmpMode = false;
    if (showCmp) return renderDrawerCompareHTML(clients);

    var stats = computeClientBookStats(clients);
    if (!clients.length) {
      return (
        '<div class="gpp-empty-box">' +
          '<p class="gpp-empty">No expense clients yet. Add your first client to start tracking household budgets.</p>' +
          '<div class="gpp-empty-acts">' +
            '<button type="button" class="gpp-add-client" data-aep="add"' + disAttr + '><span aria-hidden="true">+</span> Add Client</button>' +
          "</div>" +
        "</div>"
      );
    }

    var q = drawerQuery.trim().toLowerCase();
    var filtered = clients.filter(function (c) {
      if (clientStatusFilter !== "all" && clientStatusOf(c) !== clientStatusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().indexOf(q) >= 0 ||
        (c.topCategory && c.topCategory.toLowerCase().indexOf(q) >= 0)
      );
    });
    var ordered = sortClientsList(filtered);
    var onlyOne = clients.length < 2;
    var maxed = cmpSel.length >= MAX_COMPARE;
    var selectableIds = ordered.map(function (c) { return c.id; });
    var allSelChecked = selectableIds.length > 0 && selectableIds.every(function (id) { return cmpSel.indexOf(id) >= 0; });
    var isFiltered = !!q || clientStatusFilter !== "all";
    var hint = cmpSel.length
      ? (cmpSel.length + " selected" + (isFiltered ? (" \u00B7 Showing " + ordered.length + " of " + clients.length) : ""))
      : (isFiltered ? ("Showing " + ordered.length + " of " + clients.length) : "Select 2\u20135 to compare");

    var ready = cmpSel.length >= MIN_COMPARE;
    var searchId = inDrawer ? "aep-search" : "ep-c-search";
    var mobHeading =
      '<div class="gpp-mob-rph2">' +
        '<h3>Clients <span class="gpp-mob-cnt">(' + ordered.length + ")</span></h3>" +
      "</div>";

    var toolbarHtml =
      '<div class="gpp-toolbar aep-toolbar">' +
        clientStatusTabsHTML(stats) +
        '<label class="gpp-search aep-search">' +
          ICON_SEARCH +
          '<input type="search" id="' + searchId + '" data-aep-search="1" data-filter="1" placeholder="Search clients..." aria-label="Search clients" value="' + esc(drawerQuery) + '">' +
          '<button type="button" class="gpp-q-clear" data-aep="qclear" aria-label="Clear search" title="Clear search"' + (drawerQuery ? "" : " hidden") + ">\u00D7</button>" +
        "</label>" +
        '<div class="gpp-tb-right aep-tb-right">' +
          '<span class="gpp-sel-hint aep-sel-hint" aria-live="polite">' + esc(hint) + "</span>" +
          '<button type="button" class="gpp-act aep-act-txt" data-aep="cmpclear"' + (cmpSel.length ? "" : " hidden") + ">Clear</button>" +
          '<button type="button" class="gpp-compare-btn aep-compare-btn" data-aep="compare"' + (ready ? "" : " disabled") + ">" + ICON_COMPARE + "<span>Compare" + (cmpSel.length ? " (" + cmpSel.length + ")" : "") + "</span></button>" +
        "</div>" +
      "</div>";

    var listHtml = "";
    if (!ordered.length) {
      listHtml =
        '<div class="gpp-none aep-empty">' +
          "<p>No clients match the current filter. </p>" +
          '<button type="button" class="gpp-reset-lnk" data-aep="fltreset">Reset</button>' +
        "</div>";
    } else {
      var rows = ordered.map(function (c) {
        var sel = cmpSel.indexOf(c.id) >= 0;
        var chkDis = !sel && maxed;
        var delDis = !writable || c.active || onlyOne;
        var delTitle = !writable ? "Read-only access" : (c.active ? "You can't delete the active client" : (onlyOne ? "You can't delete the only client" : "Delete"));
        var stKey = clientStatusOf(c);
        var stLabel = stKey === "with" ? "With expenses" : "Empty";
        var detOpen = !!openDetailIds[c.id];
        var detTitle = detOpen ? "Hide details" : "Details";
        var activeBadge = c.active ? '<span class="fhp-chip fhp-act">Active</span>' : "";
        var kebabHtml =
          '<details class="gpp-kebab">' +
            '<summary aria-label="Client actions \u2014 ' + esc(c.name) + '" title="Client actions">' + ICON_MORE + "</summary>" +
            '<div class="gpp-menu" role="menu">' +
              '<button type="button" role="menuitem" data-aep="switch:' + esc(c.id) + '">' + ICON_OPEN + "<span>Open expenses</span></button>" +
              '<button type="button" role="menuitem" data-aep="dup:' + esc(c.id) + '"' + disAttr + ">" + ICON_DUP + "<span>Duplicate</span></button>" +
            "</div>" +
          "</details>";
        var mainRow =
          '<tr class="gpp-row aep-row' + (c.active ? " is-active" : "") + (sel ? " is-selected" : "") + (detOpen ? " is-expanded" : "") + '" data-aep-row="' + esc(c.id) + '" data-aep-card-status="' + stKey + '">' +
            '<td class="gpp-c-sel aep-c-sel">' +
              '<input type="checkbox" class="gpp-chk aep-chk" data-aep-sel="' + esc(c.id) + '" aria-label="Select ' + esc(c.name) + ' to compare"' + (sel ? " checked" : "") + (chkDis ? ' disabled title="Compare up to 5 clients"' : "") + ">" +
            "</td>" +
            '<td class="gpp-c-name aep-c-name" data-label="Client Name">' +
              '<button type="button" class="gpp-client-select aep-client-select" data-aep="switch:' + esc(c.id) + '" title="' + esc(c.name) + '">' + esc(c.name) + "</button>" +
              activeBadge +
            "</td>" +
            '<td class="gpp-c-status" data-label="Status"><span class="gpp-status' + (stKey === "with" ? " is-ok" : "") + '">' + esc(stLabel) + "</span></td>" +
            '<td class="num ae-num" data-label="Annual (\u20B9)">' + esc(formatInr(c.totalAnnual)) + "</td>" +
            '<td class="num ae-num" data-label="Monthly (\u20B9)">' + esc(formatInr(c.avgMonthly)) + "</td>" +
            '<td class="num ae-num" data-label="Items">' + esc(String(c.itemCount)) + "</td>" +
            '<td class="aep-c-top" data-label="Top Category">' + esc(c.topCategory || "\u2014") + "</td>" +
            '<td class="gpp-c-act aep-c-act">' +
              '<div class="gpp-acts aep-acts">' +
                '<button type="button" class="gpp-act gpp-act-icon" data-aep="det:' + esc(c.id) + '" aria-expanded="' + String(detOpen) + '" aria-label="Details ' + esc(c.name) + '" title="' + esc(detTitle) + '">' + ICON_EYE + "</button>" +
                '<button type="button" class="gpp-act gpp-act-icon" data-aep="ren:' + esc(c.id) + '" aria-label="Edit ' + esc(c.name) + '" title="Edit"' + disAttr + ">" + ICON_EDIT + "</button>" +
                '<button type="button" class="gpp-act gpp-act-icon gpp-act-del" data-aep="del:' + esc(c.id) + '" aria-label="Delete ' + esc(c.name) + '" title="' + esc(delTitle) + '"' + (delDis ? " disabled" : "") + ">" + ICON_DEL + "</button>" +
                kebabHtml +
              "</div>" +
            "</td>" +
          "</tr>";
        if (!detOpen) return mainRow;
        return mainRow +
          '<tr class="gpp-detail-row" data-aep-detail="' + esc(c.id) + '">' +
            '<td colspan="8">' + clientDetailGridHTML(c) + "</td>" +
          "</tr>";
      }).join("");

      listHtml =
        '<div class="gpp-table-wrap gpp-plans aep-table-wrap" role="region" aria-label="Expense clients">' +
          '<table class="gpp-table aep-table aep-clients-table">' +
            "<thead><tr>" +
              '<th class="gpp-c-sel aep-c-sel" scope="col"><input type="checkbox" class="gpp-chk aep-chk" data-aep-sel-all="1" aria-label="Select visible clients to compare (up to 5)"' + (allSelChecked ? " checked" : "") + "></th>" +
              clientSortThHTML("name", "Client Name", "") +
              clientSortThHTML("status", "Status", "") +
              clientSortThHTML("annual", "Annual (\u20B9)", "num") +
              clientSortThHTML("monthly", "Monthly (\u20B9)", "num") +
              clientSortThHTML("items", "Items", "num") +
              clientSortThHTML("topCategory", "Top Category", "") +
              '<th scope="col" class="gpp-c-act-hd aep-c-act-hd">Actions</th>' +
            "</tr></thead>" +
            "<tbody>" + rows + "</tbody>" +
          "</table>" +
        "</div>";
    }

    return clientKpiStripHTML(stats) + mobHeading + toolbarHtml + listHtml;
  }

  function renderClientsPageHTML() {
    var writable = canWrite();
    var disAttr = writable ? "" : ' disabled title="Read-only access"';
    var clients = getClients();
    var active = clients.find(function (c) { return c.active; }) || clients[0] || null;
    var activeName = active ? active.name : "Primary Household";
    return (
      '<section id="ep-clients-pg" class="rp-clients-page ep-clients-page aep-inline-clients" aria-labelledby="ep-clients-title">' +
        '<header class="gpp-head">' +
          '<div class="gpp-head-left">' +
            '<span class="gpp-head-icon" aria-hidden="true">' + ICON_USERS + "</span>" +
            '<div class="gpp-head-copy">' +
              '<div class="gpp-title-row">' +
                '<h2 id="ep-clients-title">Expense Clients</h2>' +
                '<span class="gpp-head-cnt" aria-label="' + clients.length + ' clients">' + clients.length + "</span>" +
              "</div>" +
              "<p>Switch, sort, filter, or compare household budgets across clients.</p>" +
            "</div>" +
          "</div>" +
          '<div class="gpp-head-right">' +
            (active ? clientTriggerHTML("", activeName, false) : "") +
            '<button type="button" class="gpp-add-client" id="aep-add-client-inline-btn" data-aep="add"' + disAttr + '><span aria-hidden="true">+</span> Add Client</button>' +
          "</div>" +
        "</header>" +
        (!writable ? '<p class="ae-ro-note" role="status">This account has read-only access. Existing clients and expenses can be viewed, switched, sorted, filtered, and compared.</p>' : "") +
        '<div class="gpp-main-card">' + renderClientsContentHTML(clients, { inDrawer: false }) + "</div>" +
      "</section>"
    );
  }

  function renderDrawerHTML() {
    var writable = canWrite();
    var disAttr = writable ? "" : ' disabled title="Read-only access"';
    var clients = getClients();
    var active = clients.find(function (c) { return c.active; }) || clients[0] || null;
    var activeName = active ? active.name : "Primary Household";
    var mainHtml = renderClientsContentHTML(clients, { inDrawer: true });

    return (
      '<div class="gpp-overlay aep-overlay' + (drawerOpen ? " is-open" : "") + '" id="aep-drawer-overlay" data-aep-overlay="1"' + (drawerOpen ? "" : " hidden") + ">" +
        '<section class="gpp-drawer gpp-drawer-wide aep-drawer" id="aep-drawer" role="dialog" aria-modal="true" aria-labelledby="aep-drawer-title" tabindex="-1">' +
          '<header class="gpp-head">' +
            '<div class="gpp-head-left">' +
              '<span class="gpp-head-icon" aria-hidden="true">' + ICON_USERS + "</span>" +
              '<div class="gpp-head-copy">' +
                '<div class="gpp-title-row">' +
                  '<h2 id="aep-drawer-title">Clients</h2>' +
                  '<span class="gpp-head-cnt">' + clients.length + "</span>" +
                "</div>" +
                "<p>Household Budgets &amp; Expense Plans</p>" +
              "</div>" +
            "</div>" +
            '<div class="gpp-head-right">' +
              clientTriggerHTML("", activeName, true) +
              '<button type="button" class="gpp-add-client" id="aep-add-client-btn" data-aep="add"' + disAttr + '><span aria-hidden="true">+</span> Add Client</button>' +
            "</div>" +
          "</header>" +
          '<div class="gpp-client-list" data-aep-client-list="1">' +
            '<div class="gpp-main-card">' + mainHtml + "</div>" +
          "</div>" +
        "</section>" +
      "</div>"
    );
  }

  function ensurePortal() {
    var portal = document.getElementById("aep-drawer-portal");
    if (!portal) {
      portal = document.createElement("div");
      portal.id = "aep-drawer-portal";
      if (document.body && typeof document.body.appendChild === "function") {
        document.body.appendChild(portal);
      }
    }
    bindPortalEvents(portal);
    return portal;
  }

  function syncDrawerPortal(focusSel) {
    var portal = ensurePortal();
    if (!portal) return;
    portal.innerHTML = renderDrawerHTML();
    var trigger = document.getElementById("aep-sel");
    if (trigger) trigger.setAttribute("aria-expanded", String(!!drawerOpen));
    if (focusSel) {
      var target = portal.querySelector(focusSel);
      if (target && typeof target.focus === "function") target.focus();
    }
  }

  function openDrawer() {
    if (!canRead()) return;
    drawerOpen = true;
    syncDrawerPortal("#aep-drawer");
  }

  function closeDrawer(silent) {
    var wasOpen = drawerOpen;
    drawerOpen = false;
    var portal = document.getElementById("aep-drawer-portal");
    if (portal || wasOpen) syncDrawerPortal();
    if (!silent) {
      var trigger = document.getElementById("aep-sel");
      if (trigger && typeof trigger.focus === "function") trigger.focus();
    }
  }

  function refreshViewInPlace(focusSel) {
    var root = document.getElementById("ep-clients-pg") || document.getElementById("add-exp-pg");
    if (!root) return;
    var wrapper = document.createElement("div");
    wrapper.innerHTML = activeView === "clients" ? renderClientsPageHTML() : renderWorkspaceHtml(loadExpenses());
    var nextPg = wrapper.firstElementChild;
    if (nextPg && root.parentNode) {
      root.parentNode.replaceChild(nextPg, root);
    }
    if (focusSel) {
      var target = document.querySelector(focusSel);
      if (target && typeof target.focus === "function") target.focus();
    }
  }

  function syncClientsUI(focusSel) {
    refreshViewInPlace(activeView === "clients" ? focusSel : null);
    syncDrawerPortal(drawerOpen ? focusSel : null);
  }

  function setView(v) {
    var next = v === "clients" ? "clients" : "add";
    activeView = next;
    return activeView;
  }

  function openView(v) {
    setView(v);
    if (drawerOpen) closeDrawer(true);
    refreshViewInPlace();
    notifyNavRefresh();
    return activeView;
  }

  function csvSafeCell(v) {
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportExpensesCsv() {
    var active = getActiveClient();
    var clientName = active ? active.name : "Primary Household";
    var allItems = loadExpenses();
    var items = sortItems(filterItems(allItems));
    var sumAll = computeSummary(allItems);
    var sumFiltered = computeSummary(items);
    var header = ["S.No.", "Client", "Expense Item", "Category", "Frequency", "Annual (INR)", "Monthly (INR)", "% Share", "Note"].map(csvSafeCell).join(",");
    var rows = items.map(function (it, idx) {
      var share = sumAll.totalAnnual > 0 ? ((it.annual / sumAll.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
      return [
        idx + 1,
        csvSafeCell(clientName),
        csvSafeCell(it.name),
        csvSafeCell(it.category),
        csvSafeCell(it.frequency === "monthly" ? "Monthly" : "Annual"),
        Math.round(it.annual),
        Math.round(it.monthly),
        csvSafeCell(share),
        csvSafeCell(it.note || "")
      ].join(",");
    });
    var footShare = sumAll.totalAnnual > 0 ? ((sumFiltered.totalAnnual / sumAll.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
    rows.push([
      "",
      csvSafeCell(clientName),
      csvSafeCell("Total"),
      "",
      "",
      sumFiltered.totalAnnual,
      sumFiltered.avgMonthly,
      csvSafeCell(footShare),
      ""
    ].join(","));
    var csv = "\uFEFF" + [header].concat(rows).join("\n");
    var safeName = fileSafeClientName(clientName);
    var fileName = safeName ? ("Vriddhi-Expenses-" + safeName + ".csv") : "Vriddhi-Expenses.csv";
    try {
      if (typeof Blob !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        var a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000);
        notify("Downloaded " + fileName);
        return fileName;
      }
    } catch (e) {}
    notify("CSV ready");
    return fileName;
  }

  function openConfirmDialog(msg, onConfirm) {
    if (typeof confirmBox === "function") { confirmBox(msg, onConfirm); return; }
    if (window.confirmBox) { window.confirmBox(msg, onConfirm); return; }
    var dg = document.getElementById("dg");
    if (!dg || typeof dg.showModal !== "function") { onConfirm(); return; }
    dg.className = "";
    dg.innerHTML =
      "<h2>Please confirm</h2>" +
      "<p>" + esc(msg) + "</p>" +
      '<div class="tb">' +
        '<button type="button" class="d" id="ae-del-ok">Delete</button>' +
        '<button type="button" class="p" id="ae-del-cn">Cancel</button>' +
      "</div>";
    dg.showModal();
    var cn = document.getElementById("ae-del-cn");
    var ok = document.getElementById("ae-del-ok");
    if (cn) cn.onclick = function () { dg.close(); };
    if (ok) ok.onclick = function () { dg.close(); onConfirm(); };
  }

  function openClientNameDialog(mode, id) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return;
    }
    var st = loadStore();
    var existing = mode === "ren" && hasOwn(st.profiles, id) ? st.profiles[id] : null;
    if (mode === "ren" && !existing) return;
    var dg = document.getElementById("dg");
    if (!dg || typeof dg.showModal !== "function") return;

    dg.className = "";
    dg.innerHTML =
      '<form id="aep-client-form" class="ae-form" novalidate>' +
        "<h2>" + (existing ? "Rename" : "Add client") + "</h2>" +
        '<p class="fh-note">' + (existing ? "Change the name shown in the client list." : "Enter the client name to create a new household expense profile.") + "</p>" +
        '<div class="ae-field">' +
          '<label for="aep-f-name">' + (existing ? "Name" : "Client name") + "</label>" +
          '<input id="aep-f-name" type="text" maxlength="' + MAX_CLIENT_NAME + '" autocomplete="off" placeholder="e.g. Sharma Family" value="' + esc(existing ? existing.name : "") + '" required>' +
        "</div>" +
        '<div id="aep-form-err" class="er ae-form-err" role="alert"></div>' +
        '<div class="tb ae-form-acts">' +
          '<button type="button" id="aep-f-cancel">Cancel</button>' +
          '<button type="submit" class="p" id="aep-f-save">' + (existing ? "Save" : "Create") + "</button>" +
        "</div>" +
      "</form>";

    dg.showModal();

    var formEl = document.getElementById("aep-client-form");
    var nameEl = document.getElementById("aep-f-name");
    var errEl = document.getElementById("aep-form-err");
    var cnBtn = document.getElementById("aep-f-cancel");

    if (formEl) {
      formEl.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (errEl) errEl.textContent = "";
        var raw = nameEl ? nameEl.value : "";
        var res = existing
          ? renameClient(existing.id, raw)
          : addClient(raw);
        if (!res.ok) {
          if (errEl) errEl.textContent = res.error;
          if (nameEl && nameEl.focus) nameEl.focus();
          return;
        }
        dg.close();
        notify(existing ? "Renamed" : ('Switched to "' + res.client.name + '"'));
      });
    }

    if (cnBtn) cnBtn.onclick = function () { dg.close(); };
    if (nameEl && nameEl.focus) nameEl.focus();
  }

  function openCategoriesDialog() {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return;
    }
    var dg = document.getElementById("dg");
    if (!dg || typeof dg.showModal !== "function") return;

    function renderCatsModal() {
      var custom = loadCustomCategories();
      var expenses = loadExpenses();
      var active = getActiveClient();
      var counts = Object.create(null);
      for (var i = 0; i < expenses.length; i++) {
        var k = expenses[i].category;
        counts[k] = (counts[k] || 0) + 1;
      }
      var customHtml = custom.length
        ? '<ul class="ae-cat-list">' +
            custom.map(function (c) {
              var n = counts[c] || 0;
              return (
                '<li class="ae-cat-row">' +
                  '<div class="ae-cat-meta"><b>' + esc(c) + "</b><small>" + n + " item" + (n === 1 ? "" : "s") + "</small></div>" +
                  '<button type="button" class="vr-ib d ae-cat-del" data-ae-cat-del="' + esc(c) + '" aria-label="Delete category ' + esc(c) + '" title="Delete category">' + ICON_DEL + "</button>" +
                "</li>"
              );
            }).join("") +
          "</ul>"
        : '<p class="ae-cat-empty">No custom categories yet for ' + esc(active ? active.name : "this client") + ". Add one above to organize expenses your way.</p>";

      var builtInHtml = DEFAULT_CATEGORIES.map(function (c) {
        return '<span class="ae-cat-chip">' + esc(c) + "</span>";
      }).join("");

      dg.className = "";
      dg.innerHTML =
        '<form id="ae-cat-form" class="ae-form" novalidate>' +
          "<h2>Manage Categories</h2>" +
          '<p class="mu ae-cat-desc">Custom expense categories for ' + esc(active ? active.name : "this client") + ".</p>" +
          '<div class="ae-cat-addrow">' +
            '<input id="ae-cat-new" type="text" maxlength="30" placeholder="e.g. Subscriptions, Pets, Travel" aria-label="New category name" required>' +
            '<button type="submit" class="p" id="ae-cat-add-ok">Add Category</button>' +
          "</div>" +
          '<div id="ae-cat-err" class="er ae-form-err" role="alert"></div>' +
          '<div class="ae-cat-sec"><h3>Custom Categories</h3>' + customHtml + "</div>" +
          '<div class="ae-cat-sec"><h3>Default Categories</h3><div class="ae-cat-chips">' + builtInHtml + "</div></div>" +
          '<div class="tb ae-form-acts"><button type="button" class="p" id="ae-cat-done">Done</button></div>' +
        "</form>";

      var form = document.getElementById("ae-cat-form");
      var newIn = document.getElementById("ae-cat-new");
      var err = document.getElementById("ae-cat-err");
      var done = document.getElementById("ae-cat-done");

      if (form) {
        form.addEventListener("submit", function (ev) {
          ev.preventDefault();
          if (err) err.textContent = "";
          var res = addCategory(newIn ? newIn.value : "");
          if (!res.ok) {
            if (err) err.textContent = res.error;
            if (newIn && newIn.focus) newIn.focus();
            return;
          }
          refreshViewInPlace();
          notify('Category "' + res.name + '" added');
          renderCatsModal();
        });

        form.addEventListener("click", function (ev) {
          var t = ev.target && ev.target.nodeType === 3 ? ev.target.parentElement : ev.target;
          var delBtn = t && t.closest ? t.closest("[data-ae-cat-del]") : null;
          if (!delBtn) return;
          var catName = delBtn.getAttribute("data-ae-cat-del");
          var n = counts[catName] || 0;
          var warn = n > 0
            ? 'Delete category "' + catName + '"? ' + n + " expense item" + (n === 1 ? " will" : "s will") + ' move to "Other".'
            : 'Delete category "' + catName + '"?';
          openConfirmDialog(warn, function () {
            var res = deleteCategory(catName);
            if (res.ok) {
              refreshViewInPlace();
              notify('Category "' + res.name + '" deleted');
              openCategoriesDialog();
            }
          });
        });
      }

      if (done) done.onclick = function () { dg.close(); };
      if (newIn && newIn.focus) newIn.focus();
    }

    renderCatsModal();
    dg.showModal();
  }

  function openEditorDialog(editId) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return;
    }
    var items = loadExpenses();
    var categories = allCategories();
    var existing = editId ? items.find(function (x) { return x.id === editId; }) : null;
    var dg = document.getElementById("dg");
    if (!dg || typeof dg.showModal !== "function") return;

    var initFreq = existing ? existing.frequency : "monthly";
    var initAmt = existing ? (initFreq === "monthly" ? existing.monthly : existing.annual) : "";
    var initMonthly = existing ? existing.monthly : 0;
    var initAnnual = existing ? existing.annual : 0;

    dg.className = "";
    dg.innerHTML =
      '<form id="ae-form" class="ae-form" novalidate>' +
        "<h2>" + (existing ? "Edit Expense" : "Add Expense") + "</h2>" +
        '<div class="ae-grid">' +
          '<div class="ae-field is-full">' +
            '<label for="ae-f-name">Expense Item</label>' +
            '<input id="ae-f-name" type="text" maxlength="60" placeholder="e.g. House Rent, Electricity, School Fees" value="' + esc(existing ? existing.name : "") + '" required>' +
          "</div>" +
          '<div class="ae-field">' +
            '<div class="ae-lbl-row">' +
              '<label for="ae-f-cat">Category</label>' +
              '<button type="button" class="ae-link-btn" id="ae-f-cat-add">+ Add Category</button>' +
            "</div>" +
            '<select id="ae-f-cat">' +
              categories.map(function (c) {
                var sel = (existing ? existing.category : categories[0]) === c ? " selected" : "";
                return '<option value="' + esc(c) + '"' + sel + ">" + esc(c) + "</option>";
              }).join("") +
            "</select>" +
            '<div id="ae-cat-inline" class="ae-cat-inline" hidden>' +
              '<input id="ae-cat-inline-in" type="text" maxlength="30" placeholder="New category name" aria-label="New category name">' +
              '<button type="button" class="p" id="ae-cat-inline-ok">Add</button>' +
              '<button type="button" id="ae-cat-inline-cn">Cancel</button>' +
            "</div>" +
          "</div>" +
          '<div class="ae-field">' +
            '<label for="ae-f-amt" id="ae-f-amt-lbl">' + (initFreq === "monthly" ? "Monthly Amount (\u20B9)" : "Annual Amount (\u20B9)") + "</label>" +
            '<input id="ae-f-amt" type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="' + esc(initAmt === "" ? "" : String(initAmt)) + '" required>' +
          "</div>" +
          '<div class="ae-field is-full">' +
            "<label>Billing Frequency</label>" +
            '<div class="ae-freq-group" role="radiogroup" aria-label="Billing Frequency">' +
              '<label class="ae-freq-opt"><input type="radio" name="ae-freq" value="monthly"' + (initFreq === "monthly" ? " checked" : "") + "><span>Monthly</span></label>" +
              '<label class="ae-freq-opt"><input type="radio" name="ae-freq" value="annual"' + (initFreq === "annual" ? " checked" : "") + "><span>Annual</span></label>" +
            "</div>" +
          "</div>" +
          '<div class="ae-field is-full">' +
            '<label for="ae-f-note">Note (optional)</label>' +
            '<input id="ae-f-note" type="text" maxlength="120" placeholder="Optional details" value="' + esc(existing ? existing.note : "") + '">' +
          "</div>" +
        "</div>" +
        '<div class="ae-preview" aria-live="polite">' +
          '<div><div class="ae-preview-k">Calculated Monthly</div><div class="ae-preview-v" id="ae-pv-mo">' + esc(formatInr(initMonthly)) + "</div></div>" +
          '<div><div class="ae-preview-k">Calculated Annual</div><div class="ae-preview-v" id="ae-pv-yr">' + esc(formatInr(initAnnual)) + "</div></div>" +
        "</div>" +
        '<div id="ae-form-err" class="er ae-form-err" role="alert"></div>' +
        '<div class="tb ae-form-acts">' +
          '<button type="button" id="ae-f-cancel">Cancel</button>' +
          '<button type="submit" class="p" id="ae-f-save">' + (existing ? "Save Changes" : "Add Expense") + "</button>" +
        "</div>" +
      "</form>";

    dg.showModal();

    var formEl = document.getElementById("ae-form");
    var nameEl = document.getElementById("ae-f-name");
    var catEl = document.getElementById("ae-f-cat");
    var catAddBtn = document.getElementById("ae-f-cat-add");
    var catInline = document.getElementById("ae-cat-inline");
    var catInlineIn = document.getElementById("ae-cat-inline-in");
    var catInlineOk = document.getElementById("ae-cat-inline-ok");
    var catInlineCn = document.getElementById("ae-cat-inline-cn");
    var amtEl = document.getElementById("ae-f-amt");
    var amtLbl = document.getElementById("ae-f-amt-lbl");
    var noteEl = document.getElementById("ae-f-note");
    var errEl = document.getElementById("ae-form-err");
    var pvMo = document.getElementById("ae-pv-mo");
    var pvYr = document.getElementById("ae-pv-yr");
    var cnBtn = document.getElementById("ae-f-cancel");

    function setInlineVisible(show) {
      if (!catInline) return;
      catInline.hidden = !show;
      if (show) catInline.removeAttribute("hidden");
      else catInline.setAttribute("hidden", "");
    }

    function commitInlineCategory() {
      if (errEl) errEl.textContent = "";
      var res = addCategory(catInlineIn ? catInlineIn.value : "");
      if (!res.ok) {
        if (errEl) errEl.textContent = res.error;
        if (catInlineIn && catInlineIn.focus) catInlineIn.focus();
        return;
      }
      if (catEl) {
        catEl.innerHTML = res.categories.map(function (c) {
          var sel = c === res.name ? " selected" : "";
          return '<option value="' + esc(c) + '"' + sel + ">" + esc(c) + "</option>";
        }).join("");
        catEl.value = res.name;
      }
      if (catInlineIn) catInlineIn.value = "";
      setInlineVisible(false);
      refreshViewInPlace();
      notify('Category "' + res.name + '" added');
    }

    if (catAddBtn) {
      catAddBtn.onclick = function () {
        if (errEl) errEl.textContent = "";
        setInlineVisible(true);
        if (catInlineIn && catInlineIn.focus) catInlineIn.focus();
      };
    }
    if (catInlineCn) {
      catInlineCn.onclick = function () {
        if (catInlineIn) catInlineIn.value = "";
        if (errEl) errEl.textContent = "";
        setInlineVisible(false);
      };
    }
    if (catInlineOk) catInlineOk.onclick = commitInlineCategory;

    function selectedFreq() {
      var checked = formEl ? formEl.querySelector('input[name="ae-freq"]:checked') : null;
      return checked && checked.value === "annual" ? "annual" : "monthly";
    }

    function updatePreview() {
      var freq = selectedFreq();
      if (amtLbl) amtLbl.textContent = freq === "monthly" ? "Monthly Amount (\u20B9)" : "Annual Amount (\u20B9)";
      var rawAmt = Number(amtEl ? amtEl.value : 0);
      if (!isFinite(rawAmt) || rawAmt < 0) rawAmt = 0;
      var mo = freq === "monthly" ? Math.round(rawAmt) : Math.round(rawAmt / 12);
      var yr = freq === "monthly" ? Math.round(rawAmt * 12) : Math.round(rawAmt);
      if (pvMo) pvMo.textContent = formatInr(mo);
      if (pvYr) pvYr.textContent = formatInr(yr);
    }

    if (formEl) {
      formEl.addEventListener("input", updatePreview);
      formEl.addEventListener("change", updatePreview);
      formEl.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (errEl) errEl.textContent = "";
        var nm = String(nameEl ? nameEl.value : "").replace(/\s+/g, " ").trim();
        var rawAmt = Number(amtEl ? amtEl.value : NaN);
        var freq = selectedFreq();
        if (!nm) {
          if (errEl) errEl.textContent = "Please enter an expense item name.";
          if (nameEl && nameEl.focus) nameEl.focus();
          return;
        }
        if (!isFinite(rawAmt) || rawAmt <= 0) {
          if (errEl) errEl.textContent = "Please enter an amount greater than 0.";
          if (amtEl && amtEl.focus) amtEl.focus();
          return;
        }
        var nextItem = cleanItem({
          id: existing ? existing.id : undefined,
          name: nm,
          category: catEl ? catEl.value : "Other",
          frequency: freq,
          monthly: freq === "monthly" ? rawAmt : Math.round(rawAmt / 12),
          annual: freq === "annual" ? rawAmt : Math.round(rawAmt * 12),
          note: noteEl ? noteEl.value : ""
        });
        if (!nextItem) return;

        var list = loadExpenses();
        if (existing) {
          var idx = list.findIndex(function (x) { return x.id === existing.id; });
          if (idx >= 0) list[idx] = nextItem;
          else list.push(nextItem);
        } else {
          list.push(nextItem);
        }
        if (saveExpenses(list)) {
          dg.close();
          refreshViewInPlace();
          notify(existing ? "Expense updated" : "Expense added");
        }
      });
    }

    if (cnBtn) cnBtn.onclick = function () { dg.close(); };
    if (nameEl && nameEl.focus) nameEl.focus();
  }

  function placeKebabMenu(d) {
    var sum = d && d.querySelector ? d.querySelector("summary") : null;
    var menu = d && d.querySelector ? d.querySelector(".gpp-menu") : null;
    if (!sum || !menu || typeof sum.getBoundingClientRect !== "function") return;
    menu.style.visibility = "hidden";
    menu.style.position = "fixed";
    menu.style.right = "auto";
    menu.style.left = "0px";
    menu.style.top = "0px";
    var r = sum.getBoundingClientRect();
    var w = menu.offsetWidth || 168;
    var h = menu.offsetHeight || 88;
    var vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1280;
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 720;
    var top = r.bottom + 4;
    if (top + h > vh - 8 && r.top - 4 - h >= 8) top = r.top - 4 - h;
    top = Math.max(8, Math.min(top, vh - h - 8));
    var left = Math.max(8, Math.min(r.right - w, vw - w - 8));
    menu.style.top = top + "px";
    menu.style.left = left + "px";
    menu.style.visibility = "";
  }

  function closeKebabMenus(except, scope) {
    var root = scope || document;
    if (!root || !root.querySelectorAll) return;
    var openMenus = root.querySelectorAll("details.gpp-kebab[open]");
    for (var i = 0; i < openMenus.length; i++) {
      if (openMenus[i] !== except) openMenus[i].removeAttribute("open");
    }
  }

  function handleClientsClick(e, isDrawer) {
    var tgt = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
    if (!tgt) return false;

    if (tgt.closest) {
      var kb = tgt.closest("details.gpp-kebab");
      if (!kb || tgt.closest(".gpp-menu button")) {
        var scope = isDrawer ? document.getElementById("aep-drawer-portal") : document.getElementById("ep-clients-pg");
        closeKebabMenus(null, scope);
      }
    }

    if (isDrawer && tgt.closest && tgt.closest("[data-aep-drawer-trigger]")) {
      closeDrawer();
      return true;
    }

    if (isDrawer && tgt.id === "aep-drawer-overlay") {
      closeDrawer();
      return true;
    }

    var actBtn = tgt.closest ? tgt.closest("[data-aep]") : null;
    if (!actBtn) return false;
    if (actBtn.disabled) return true;
    var cmd = actBtn.getAttribute("data-aep") || "";

    if (cmd === "toadd") {
      openView("add");
      return true;
    }
    if (cmd === "add") {
      openClientNameDialog("add", null);
      return true;
    }
    if (cmd === "compare") {
      if (cmpSel.length >= MIN_COMPARE) {
        cmpMode = true;
        syncClientsUI();
      }
      return true;
    }
    if (cmd === "cmpback") {
      cmpMode = false;
      syncClientsUI();
      return true;
    }
    if (cmd === "cmpclear") {
      cmpSel = [];
      cmpMode = false;
      syncClientsUI();
      return true;
    }
    if (cmd === "qclear") {
      drawerQuery = "";
      syncClientsUI(isDrawer ? "#aep-search" : "#ep-c-search");
      return true;
    }
    if (cmd === "fltreset") {
      drawerQuery = "";
      clientStatusFilter = "all";
      syncClientsUI();
      return true;
    }
    if (cmd.indexOf("st:") === 0) {
      var stNext = cmd.slice(3);
      if (stNext === "all" || stNext === "with" || stNext === "empty") {
        clientStatusFilter = stNext;
        syncClientsUI('[data-aep="st:' + stNext + '"]');
      }
      return true;
    }
    if (cmd.indexOf("sort:") === 0) {
      var sk = cmd.slice(5);
      if (clientSortKey === sk) {
        if (clientSortDir === "asc") clientSortDir = "desc";
        else if (clientSortDir === "desc") { clientSortKey = ""; clientSortDir = ""; }
        else clientSortDir = "asc";
      } else {
        clientSortKey = sk;
        clientSortDir = "asc";
      }
      syncClientsUI('[data-aep="sort:' + sk + '"]');
      return true;
    }
    if (cmd.indexOf("det:") === 0) {
      var dId = cmd.slice(4);
      openDetailIds[dId] = !openDetailIds[dId];
      syncClientsUI('[data-aep="det:' + dId + '"]');
      return true;
    }
    if (cmd.indexOf("switch:") === 0) {
      var swId = cmd.slice(7);
      if (switchClient(swId)) {
        var active = getActiveClient();
        if (isDrawer) closeDrawer();
        else if (activeView === "clients") openView("add");
        if (active) notify('Switched to "' + active.name + '"');
      }
      return true;
    }
    if (cmd.indexOf("ren:") === 0) {
      openClientNameDialog("ren", cmd.slice(4));
      return true;
    }
    if (cmd.indexOf("dup:") === 0) {
      var dupRes = duplicateClient(cmd.slice(4));
      if (dupRes.ok) notify('Duplicated as "' + dupRes.client.name + '"');
      else if (dupRes.error) notify(dupRes.error);
      return true;
    }
    if (cmd.indexOf("del:") === 0) {
      var delId = cmd.slice(4);
      var st = loadStore();
      if (!hasOwn(st.profiles, delId)) return true;
      var nm = st.profiles[delId].name;
      if (Object.keys(st.profiles).length < 2) {
        notify("You cannot delete the only remaining client.");
        return true;
      }
      openConfirmDialog('Delete client "' + nm + '" and all their expenses? This cannot be undone.', function () {
        var dRes = deleteClient(delId);
        if (dRes.ok) notify('Client "' + dRes.name + '" deleted');
        else if (dRes.error) notify(dRes.error);
      });
      return true;
    }
    return false;
  }

  function handleClientsInput(e, isDrawer) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute("data-aep-search")) return false;
    drawerQuery = t.value || "";
    syncClientsUI();
    var nextIn = document.getElementById(isDrawer ? "aep-search" : "ep-c-search");
    if (nextIn && nextIn.focus) {
      nextIn.focus();
      if (typeof nextIn.setSelectionRange === "function") {
        var len = nextIn.value.length;
        try { nextIn.setSelectionRange(len, len); } catch (err) {}
      }
    }
    return true;
  }

  function handleClientsChange(e, container) {
    var t = e.target;
    if (!t || !t.getAttribute) return false;
    if (t.getAttribute("data-aep-sel-all")) {
      var visible = container ? container.querySelectorAll("[data-aep-sel]") : [];
      if (t.checked) {
        for (var i = 0; i < visible.length && cmpSel.length < MAX_COMPARE; i++) {
          var vid = visible[i].getAttribute("data-aep-sel");
          if (vid && cmpSel.indexOf(vid) < 0) cmpSel.push(vid);
        }
      } else {
        var rm = Object.create(null);
        for (var j = 0; j < visible.length; j++) {
          var rid = visible[j].getAttribute("data-aep-sel");
          if (rid) rm[rid] = true;
        }
        cmpSel = cmpSel.filter(function (id) { return !rm[id]; });
      }
      syncClientsUI();
      return true;
    }
    var selId = t.getAttribute("data-aep-sel");
    if (!selId) return false;
    var idx = cmpSel.indexOf(selId);
    if (t.checked) {
      if (idx < 0 && cmpSel.length < MAX_COMPARE) cmpSel.push(selId);
    } else if (idx >= 0) {
      cmpSel.splice(idx, 1);
    }
    syncClientsUI();
    return true;
  }

  function bindPortalEvents(portal) {
    if (!portal || boundPortal === portal) return;
    boundPortal = portal;

    portal.addEventListener("click", function (e) {
      handleClientsClick(e, true);
    });

    portal.addEventListener("input", function (e) {
      handleClientsInput(e, true);
    });

    portal.addEventListener("change", function (e) {
      handleClientsChange(e, portal);
    });

    if (!boundKeydown && typeof document.addEventListener === "function") {
      boundKeydown = true;
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        var openScope = drawerOpen ? document.getElementById("aep-drawer-portal") : document.getElementById("ep-clients-pg");
        var openMenu = openScope && openScope.querySelector ? openScope.querySelector("details.gpp-kebab[open]") : null;
        if (openMenu) {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          var sm = openMenu.querySelector("summary");
          openMenu.removeAttribute("open");
          if (sm && typeof sm.focus === "function") sm.focus();
          return;
        }
        if (drawerOpen) {
          var dg = document.getElementById("dg");
          if (dg && dg.open) return;
          closeDrawer();
        }
      });
      document.addEventListener("toggle", function (ev) {
        var d = ev.target;
        if (!d || !d.matches || !d.matches("details.gpp-kebab")) return;
        var insideAep = (d.closest && (d.closest("#aep-drawer-portal") || d.closest("#ep-clients-pg")));
        if (!insideAep) return;
        if (d.open) {
          closeKebabMenus(d, insideAep);
          placeKebabMenu(d);
        }
      }, true);
      var repositionAepMenu = function () {
        var p = document.getElementById("aep-drawer-portal");
        var ep = document.getElementById("ep-clients-pg");
        var om = (p && p.querySelector && p.querySelector("details.gpp-kebab[open]")) || (ep && ep.querySelector && ep.querySelector("details.gpp-kebab[open]"));
        if (om) placeKebabMenu(om);
      };
      if (typeof window.addEventListener === "function") window.addEventListener("resize", repositionAepMenu);
      document.addEventListener("scroll", repositionAepMenu, true);
    }
  }

  function bindMainEvents() {
    var m = document.getElementById("m");
    if (!m || boundMain === m) return;
    boundMain = m;

    m.addEventListener("click", function (e) {
      var cliPg = document.getElementById("ep-clients-pg");
      if (cliPg) {
        var cTgt = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
        if (cTgt && cTgt.closest && cliPg.contains(cTgt) && handleClientsClick(e, false)) return;
      }

      var pg = document.getElementById("add-exp-pg");
      if (!pg) return;
      var tgt = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
      if (!tgt || !tgt.closest || !pg.contains(tgt)) return;

      if (tgt.closest("[data-aep-drawer-trigger]")) {
        if (drawerOpen) closeDrawer();
        else openDrawer();
        return;
      }

      var sortBtn = tgt.closest("[data-ae-sort]");
      if (sortBtn) {
        var nextK = sortBtn.getAttribute("data-ae-sort") || "annual";
        if (sortKey === nextK) sortDir = -sortDir;
        else {
          sortKey = nextK;
          sortDir = (nextK === "annual" || nextK === "monthly" || nextK === "share") ? -1 : 1;
        }
        refreshViewInPlace('[data-ae-sort="' + nextK + '"]');
        return;
      }

      if (tgt.closest("[data-ae-sortdir]")) {
        sortDir = -sortDir;
        refreshViewInPlace("#ae-sort-dir");
        return;
      }

      if (tgt.closest("[data-ae-tools]")) {
        toolsOpen = !toolsOpen;
        var moreEl = document.getElementById("ae-more");
        var toolsBtn = document.getElementById("ae-tools-btn");
        if (moreEl) moreEl.classList.toggle("open", toolsOpen);
        if (toolsBtn) toolsBtn.setAttribute("aria-expanded", String(toolsOpen));
        return;
      }

      if (tgt.closest("[data-ae-grp]")) {
        setGrouped(!isGrouped());
        refreshViewInPlace("#ae-grp-btn");
        return;
      }

      var ghAllBtn = tgt.closest("[data-ae-gh-all]");
      if (ghAllBtn) {
        var expandAll = ghAllBtn.getAttribute("data-ae-gh-all") === "expand";
        var nextMap = {};
        if (!expandAll) {
          var items = loadExpenses();
          for (var i = 0; i < items.length; i++) nextMap[items[i].category] = true;
        }
        saveCollapsedMap(nextMap);
        refreshViewInPlace('[data-ae-gh-all="' + (expandAll ? "expand" : "collapse") + '"]');
        return;
      }

      var ghBtn = tgt.closest("[data-ae-gh]");
      if (ghBtn) {
        var cat = ghBtn.getAttribute("data-ae-gh");
        if (cat) {
          var gc = loadCollapsedMap();
          gc[cat] = !gc[cat];
          saveCollapsedMap(gc);
          refreshViewInPlace();
        }
        return;
      }

      if (tgt.closest("[data-ae-csv]")) {
        exportExpensesCsv();
        return;
      }

      var addBtn = tgt.closest("[data-ae-add]");
      if (addBtn) {
        if (addBtn.disabled) return;
        openEditorDialog(null);
        return;
      }

      var catsBtn = tgt.closest("[data-ae-cats]");
      if (catsBtn) {
        if (catsBtn.disabled) return;
        openCategoriesDialog();
        return;
      }

      var editBtn = tgt.closest("[data-ae-edit]");
      if (editBtn) {
        if (editBtn.disabled) return;
        openEditorDialog(editBtn.getAttribute("data-ae-edit"));
        return;
      }

      var delBtn = tgt.closest("[data-ae-del]");
      if (delBtn) {
        if (delBtn.disabled) return;
        if (!canWrite()) {
          notify("This account has read-only access.");
          return;
        }
        var delId = delBtn.getAttribute("data-ae-del");
        var list = loadExpenses();
        var item = list.find(function (x) { return x.id === delId; });
        if (!item) return;
        openConfirmDialog('Delete "' + item.name + '"? This cannot be undone.', function () {
          var current = loadExpenses().filter(function (x) { return x.id !== delId; });
          if (saveExpenses(current)) {
            refreshViewInPlace();
            notify("Expense deleted");
          }
        });
        return;
      }

      var seedBtn = tgt.closest("[data-ae-seed]");
      if (seedBtn) {
        if (seedBtn.disabled) return;
        var currentList = loadExpenses();
        var missing = missingDefaultExpenses(currentList);
        var nextList = currentList.concat(missing);
        if (saveExpenses(nextList)) {
          searchQuery = "";
          categoryFilter = "All";
          refreshViewInPlace();
          notify(missing.length ? ("Loaded " + missing.length + " default expenses") : "Default expenses already loaded");
        }
        return;
      }

      if (tgt.closest("[data-ae-reset]")) {
        searchQuery = "";
        categoryFilter = "All";
        refreshViewInPlace();
      }
    });

    m.addEventListener("input", function (e) {
      var cliPg = document.getElementById("ep-clients-pg");
      if (cliPg && handleClientsInput(e, false)) return;
      if (!document.getElementById("add-exp-pg")) return;
      var t = e.target;
      if (!t || t.id !== "ae-search") return;
      searchQuery = t.value || "";
      refreshViewInPlace();
      var nextSearch = document.getElementById("ae-search");
      if (nextSearch && nextSearch.focus) {
        nextSearch.focus();
        if (typeof nextSearch.setSelectionRange === "function") {
          var len = nextSearch.value.length;
          try { nextSearch.setSelectionRange(len, len); } catch (err) {}
        }
      }
    });

    m.addEventListener("change", function (e) {
      var cliPg = document.getElementById("ep-clients-pg");
      if (cliPg && handleClientsChange(e, cliPg)) return;
      if (!document.getElementById("add-exp-pg")) return;
      var t = e.target;
      if (!t) return;
      if (t.id === "ae-cat-filter") {
        categoryFilter = t.value || "All";
        refreshViewInPlace("#ae-cat-filter");
        return;
      }
      if (t.id === "ae-sort-sel") {
        var k = t.value || "annual";
        sortKey = k;
        sortDir = (k === "annual" || k === "monthly" || k === "share") ? -1 : 1;
        refreshViewInPlace("#ae-sort-sel");
      }
    });
  }

  function bar() { return ""; }
  function nav() { return ""; }

  function page() {
    bindMainEvents();
    if (!canRead()) {
      return (
        '<div class="card">' +
          "<h2>Access unavailable</h2>" +
          '<p class="mu">Your assigned user type does not include access to application data.</p>' +
        "</div>"
      );
    }
    syncDrawerPortal();
    return activeView === "clients" ? renderClientsPageHTML() : renderWorkspaceHtml(loadExpenses());
  }

  window.expClientList = function () {
    return getClients().map(function (c) { return { id: c.id, name: c.name }; });
  };

  window.VRMODULES = (window.VRMODULES || []).concat([
    { tab: TAB, label: TAB, bar: bar, page: page, nav: nav }
  ]);

  var apiObj = {
    tab: TAB,
    getView: function () { return activeView; },
    setView: setView,
    openView: openView,
    getClients: getClients,
    getActiveClient: getActiveClient,
    switchClient: switchClient,
    addClient: addClient,
    renameClient: renameClient,
    duplicateClient: duplicateClient,
    deleteClient: deleteClient,
    openClientsDrawer: openDrawer,
    closeClientsDrawer: closeDrawer,
    getCategories: allCategories,
    getCustomCategories: loadCustomCategories,
    getDefaultExpenses: buildDefaultExpenses,
    addCategory: addCategory,
    deleteCategory: deleteCategory,
    load: loadExpenses,
    save: saveExpenses,
    summary: computeSummary,
    refresh: refreshViewInPlace,
    openEditor: openEditorDialog,
    openCategories: openCategoriesDialog,
    exportCsv: exportExpensesCsv,
    getGrouped: isGrouped,
    setGrouped: setGrouped,
    getSort: function () { return { key: sortKey, dir: sortDir }; },
    setSort: function (k, d) {
      if (typeof k === "string" && k) sortKey = k;
      if (d === 1 || d === -1) sortDir = d;
    },
    getFilters: function () { return { search: searchQuery, category: categoryFilter }; },
    setFilters: function (next) {
      if (next && typeof next.search === "string") searchQuery = next.search;
      if (next && typeof next.category === "string") categoryFilter = next.category;
    }
  };
  Object.defineProperty(apiObj, "categories", {
    enumerable: true,
    get: allCategories
  });
  window.VRAddExpenses = apiObj;
})();

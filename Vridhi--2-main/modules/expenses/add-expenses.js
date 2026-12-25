/* Add Expenses Module — standalone left-menu workspace for recording household expenses */
(function () {
  "use strict";

  var TAB = "Add Expenses";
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

  var searchQuery = "";
  var categoryFilter = "All";
  var boundMain = null;

  var ICON_ADD =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<path d="M12 5v14M5 12h14"/>' +
    "</svg>";

  var ICON_EDIT =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<path d="M12 20h9"/>' +
      '<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/>' +
    "</svg>";

  var ICON_DEL =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<path d="M3 6h18"/>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>' +
      '<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>' +
    "</svg>";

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

  function storageKey() {
    return "vr-add-expenses-" + userKeySuffix();
  }

  function seedStorageKey() {
    return "vr-add-expenses-seeded-" + userKeySuffix();
  }

  function catStorageKey() {
    return "vr-add-expenses-cats-" + userKeySuffix();
  }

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

  function normalizeCategoryName(raw) {
    return String(raw == null ? "" : raw).replace(/\s+/g, " ").trim().slice(0, 30);
  }

  function loadCustomCategories() {
    if (!canRead()) return [];
    try {
      var raw = localStorage.getItem(catStorageKey());
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      var seen = Object.create(null);
      for (var d = 0; d < DEFAULT_CATEGORIES.length; d++) {
        seen[DEFAULT_CATEGORIES[d].toLowerCase()] = true;
      }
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
    } catch (e) {
      return [];
    }
  }

  function saveCustomCategories(cats) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return false;
    }
    try {
      localStorage.setItem(catStorageKey(), JSON.stringify(cats));
      return true;
    } catch (e) {
      notify("Unable to save categories locally.");
      return false;
    }
  }

  function allCategories() {
    var custom = loadCustomCategories();
    return DEFAULT_CATEGORIES.slice(0, -1).concat(custom, ["Other"]);
  }

  function matchCategory(raw) {
    var norm = normalizeCategoryName(raw);
    if (!norm) return "Other";
    var target = norm.toLowerCase();
    var cats = allCategories();
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].toLowerCase() === target) return cats[i];
    }
    return "Other";
  }

  function addCategory(rawName) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var name = normalizeCategoryName(rawName);
    if (!name) {
      return { ok: false, error: "Please enter a category name." };
    }
    if (name.toLowerCase() === "all") {
      return { ok: false, error: '"All" is reserved for filtering.' };
    }
    var cats = allCategories();
    var target = name.toLowerCase();
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].toLowerCase() === target) {
        return { ok: false, error: 'Category "' + cats[i] + '" already exists.' };
      }
    }
    var custom = loadCustomCategories();
    if (custom.length >= 50) {
      return { ok: false, error: "Maximum of 50 custom categories reached." };
    }
    custom.push(name);
    if (!saveCustomCategories(custom)) {
      return { ok: false, error: "Unable to save categories locally." };
    }
    return { ok: true, name: name, categories: allCategories() };
  }

  function deleteCategory(catName) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return { ok: false, error: "This account has read-only access." };
    }
    var norm = normalizeCategoryName(catName);
    var target = norm.toLowerCase();
    var custom = loadCustomCategories();
    var idx = -1;
    var exact = norm;
    for (var i = 0; i < custom.length; i++) {
      if (custom[i].toLowerCase() === target) {
        idx = i;
        exact = custom[i];
        break;
      }
    }
    if (idx < 0) {
      return { ok: false, error: "Built-in categories cannot be deleted." };
    }
    var expenses = loadExpenses();
    custom.splice(idx, 1);
    if (!saveCustomCategories(custom)) {
      return { ok: false, error: "Unable to save categories locally." };
    }
    var reassigned = 0;
    for (var j = 0; j < expenses.length; j++) {
      if (expenses[j].category.toLowerCase() === target) {
        expenses[j].category = "Other";
        reassigned++;
      }
    }
    if (reassigned > 0) {
      saveExpenses(expenses);
    }
    if (categoryFilter.toLowerCase() === target) {
      categoryFilter = "All";
    }
    return { ok: true, name: exact, reassigned: reassigned };
  }

  function cleanItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = String(raw.name == null ? "" : raw.name).replace(/\s+/g, " ").trim().slice(0, 60);
    if (!name) return null;
    var category = matchCategory(raw.category);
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
    return {
      id: id,
      name: name,
      category: category,
      frequency: frequency,
      monthly: monthly,
      annual: annual,
      note: note
    };
  }

  function buildDefaultExpenses() {
    var out = [];
    for (var i = 0; i < DEFAULT_EXPENSES.length; i++) {
      var item = cleanItem(DEFAULT_EXPENSES[i]);
      if (item) out.push(item);
    }
    return out;
  }

  function loadExpenses() {
    if (!canRead()) return [];
    try {
      var raw = localStorage.getItem(storageKey());
      var seededFlag = localStorage.getItem(seedStorageKey()) === "1";
      if (raw === null || (!seededFlag && (!raw || raw === "[]"))) {
        var seeded = buildDefaultExpenses();
        if (canWrite()) {
          try {
            localStorage.setItem(storageKey(), JSON.stringify(seeded));
            localStorage.setItem(seedStorageKey(), "1");
          } catch (err) {}
        }
        return seeded;
      }
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      var seen = Object.create(null);
      var out = [];
      for (var i = 0; i < arr.length && out.length < 200; i++) {
        var item = cleanItem(arr[i]);
        if (!item || seen[item.id]) continue;
        seen[item.id] = true;
        out.push(item);
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  function saveExpenses(items) {
    if (!canWrite()) {
      notify("This account has read-only access.");
      return false;
    }
    try {
      localStorage.setItem(storageKey(), JSON.stringify(items));
      localStorage.setItem(seedStorageKey(), "1");
      return true;
    } catch (e) {
      notify("Unable to save expenses locally.");
      return false;
    }
  }

  function computeSummary(items) {
    var totalAnnual = 0;
    var catSet = Object.create(null);
    for (var i = 0; i < items.length; i++) {
      totalAnnual += Number(items[i].annual) || 0;
      catSet[items[i].category] = true;
    }
    return {
      totalAnnual: Math.round(totalAnnual),
      avgMonthly: Math.round(totalAnnual / 12),
      count: items.length,
      categoryCount: Object.keys(catSet).length
    };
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

  function renderWorkspaceHtml(allItems) {
    var writable = canWrite();
    var categories = allCategories();
    if (categoryFilter !== "All" && categories.indexOf(categoryFilter) < 0) {
      categoryFilter = "All";
    }
    var sum = computeSummary(allItems);
    var filtered = filterItems(allItems);
    var disAttr = writable ? "" : ' disabled title="Read-only access"';

    var bodyContent = "";
    if (!allItems.length) {
      bodyContent =
        '<div class="ae-empty">' +
          "<h2>No expenses added yet</h2>" +
          "<p>Add your recurring monthly or annual household expenses to track total annual outflow.</p>" +
          '<div class="ae-empty-acts">' +
            '<button type="button" class="p hp-add ae-add-btn" data-ae-add="1"' + disAttr + ">" + ICON_ADD + "<span>Add First Expense</span></button>" +
            '<button type="button" class="tbs" id="ae-seed-btn" data-ae-seed="1"' + disAttr + ">Load Default Expenses</button>" +
          "</div>" +
        "</div>";
    } else if (!filtered.length) {
      bodyContent =
        '<div class="ae-empty">' +
          "<h2>No matching expenses</h2>" +
          "<p>Try clearing your search filter or choosing another category.</p>" +
          '<button type="button" data-ae-reset="1">Clear Filters</button>' +
        "</div>";
    } else {
      var rowsHtml = filtered.map(function (it, idx) {
        var share = sum.totalAnnual > 0 ? ((it.annual / sum.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
        return (
          '<tr data-ae-row="' + esc(it.id) + '">' +
            "<td>" + (idx + 1) + "</td>" +
            '<td><div class="ae-item-name">' + esc(it.name) + "</div>" + (it.note ? '<div class="ae-item-note">' + esc(it.note) + "</div>" : "") + "</td>" +
            "<td>" + esc(it.category) + "</td>" +
            "<td>" + (it.frequency === "monthly" ? "Monthly" : "Annual") + "</td>" +
            "<td>" + esc(formatInr(it.annual)) + "</td>" +
            "<td>" + esc(formatInr(it.monthly)) + "</td>" +
            "<td>" + share + "</td>" +
            '<td class="ae-act-cell"><div class="ae-acts">' +
              '<button type="button" class="vr-ib ae-act-btn" data-ae-edit="' + esc(it.id) + '" aria-label="Edit ' + esc(it.name) + '" title="Edit"' + disAttr + ">" + ICON_EDIT + "</button>" +
              '<button type="button" class="vr-ib d ae-act-btn is-del" data-ae-del="' + esc(it.id) + '" aria-label="Delete ' + esc(it.name) + '" title="Delete"' + disAttr + ">" + ICON_DEL + "</button>" +
            "</div></td>" +
          "</tr>"
        );
      }).join("");

      var fSum = computeSummary(filtered);
      var footShare = sum.totalAnnual > 0 ? ((fSum.totalAnnual / sum.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
      var tableHtml =
        '<div class="tw ae-tw" role="region" aria-label="Expenses table" tabindex="0">' +
          '<table class="ut ae-t">' +
            "<thead><tr>" +
              "<th>S.No.</th>" +
              "<th>Expense Item</th>" +
              "<th>Category</th>" +
              "<th>Frequency</th>" +
              "<th>Annual (&#8377;)</th>" +
              "<th>Monthly (&#8377;)</th>" +
              "<th>% Share</th>" +
              '<th class="ae-act-hd">Action</th>' +
            "</tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody>" +
            '<tfoot><tr class="t">' +
              '<td colspan="4">Total' + (filtered.length < allItems.length ? " (Filtered)" : "") + "</td>" +
              "<td>" + esc(formatInr(fSum.totalAnnual)) + "</td>" +
              "<td>" + esc(formatInr(fSum.avgMonthly)) + "</td>" +
              "<td>" + footShare + "</td>" +
              "<td></td>" +
            "</tr></tfoot>" +
          "</table>" +
        "</div>";

      var cardsHtml =
        '<div class="ae-cards">' +
          filtered.map(function (it) {
            var share = sum.totalAnnual > 0 ? ((it.annual / sum.totalAnnual) * 100).toFixed(1) + "%" : "0.0%";
            return (
              '<article class="ae-mcard" data-ae-card="' + esc(it.id) + '">' +
                '<div class="ae-mcard-top">' +
                  '<div><div class="ae-mcard-title">' + esc(it.name) + '</div><div class="ae-mcard-cat">' + esc(it.category) + " \u00B7 " + (it.frequency === "monthly" ? "Monthly" : "Annual") + " \u00B7 " + share + "</div></div>" +
                "</div>" +
                (it.note ? '<div class="ae-item-note">' + esc(it.note) + "</div>" : "") +
                '<div class="ae-mcard-grid">' +
                  '<div><div class="ae-mcard-k">Annual</div><div class="ae-mcard-v">' + esc(formatInr(it.annual)) + "</div></div>" +
                  '<div><div class="ae-mcard-k">Monthly</div><div class="ae-mcard-v">' + esc(formatInr(it.monthly)) + "</div></div>" +
                "</div>" +
                '<div class="ae-mcard-acts">' +
                  '<button type="button" class="tbs" data-ae-edit="' + esc(it.id) + '"' + disAttr + ">" + ICON_EDIT + "<span>Edit</span></button>" +
                  '<button type="button" class="tbs d" data-ae-del="' + esc(it.id) + '"' + disAttr + ">" + ICON_DEL + "<span>Delete</span></button>" +
                "</div>" +
              "</article>"
            );
          }).join("") +
        "</div>";

      bodyContent = tableHtml + cardsHtml;
    }

    return (
      '<section id="add-exp-pg" aria-labelledby="ae-title">' +
        '<div class="rph ae-head">' +
          '<div class="ae-head-copy">' +
            '<h1 id="ae-title">Add Expenses</h1>' +
            '<p class="mu">Record and manage recurring or annual household expenses in &#8377;.</p>' +
          "</div>" +
          '<div class="rpr ae-head-acts">' +
            '<button type="button" class="p hp-add ae-add-btn" id="ae-add-btn" data-ae-add="1"' + disAttr + ">" + ICON_ADD + "<span>Add Expense</span></button>" +
          "</div>" +
        "</div>" +
        (!writable ? '<p class="ae-ro-note" role="status">This account has read-only access. Existing expenses can be viewed and filtered.</p>' : "") +
        '<div class="ae-kpis">' +
          '<div class="rpk-c ae-kpi"><p class="ae-kpi-lbl">Total Annual Expenditure</p><p class="ae-kpi-val" id="ae-kpi-annual">' + esc(formatInr(sum.totalAnnual)) + '</p><p class="ae-kpi-sub">Combined yearly outflow</p></div>' +
          '<div class="rpk-c ae-kpi"><p class="ae-kpi-lbl">Average Monthly Expenditure</p><p class="ae-kpi-val" id="ae-kpi-monthly">' + esc(formatInr(sum.avgMonthly)) + '</p><p class="ae-kpi-sub">Annual total divided by 12</p></div>' +
          '<div class="rpk-c ae-kpi"><p class="ae-kpi-lbl">Total Expense Items</p><p class="ae-kpi-val" id="ae-kpi-count">' + esc(String(sum.count)) + '</p><p class="ae-kpi-sub">' + esc(String(sum.categoryCount)) + " categor" + (sum.categoryCount === 1 ? "y" : "ies") + "</p></div>" +
        "</div>" +
        '<div class="card ae-card">' +
          '<div class="ae-toolbar">' +
            '<input type="search" id="ae-search" data-filter="1" placeholder="Search expense item or note..." aria-label="Search expenses" value="' + esc(searchQuery) + '">' +
            '<select id="ae-cat-filter" data-filter="1" aria-label="Filter by category">' +
              '<option value="All"' + (categoryFilter === "All" ? " selected" : "") + ">All Categories</option>" +
              categories.map(function (c) {
                return '<option value="' + esc(c) + '"' + (categoryFilter === c ? " selected" : "") + ">" + esc(c) + "</option>";
              }).join("") +
            "</select>" +
            '<button type="button" class="tbs ae-cat-btn" id="ae-cat-btn" data-ae-cats="1"' + disAttr + ">+ Add Category</button>" +
          "</div>" +
          '<div id="ae-body">' + bodyContent + "</div>" +
        "</div>" +
      "</section>"
    );
  }

  function refreshViewInPlace() {
    var root = document.getElementById("add-exp-pg");
    if (!root) return;
    var items = loadExpenses();
    var wrapper = document.createElement("div");
    wrapper.innerHTML = renderWorkspaceHtml(items);
    var nextPg = wrapper.firstElementChild;
    if (nextPg && root.parentNode) {
      root.parentNode.replaceChild(nextPg, root);
    }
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
        : '<p class="ae-cat-empty">No custom categories yet. Add one above to organize expenses your way.</p>';

      var builtInHtml = DEFAULT_CATEGORIES.map(function (c) {
        return '<span class="ae-cat-chip">' + esc(c) + "</span>";
      }).join("");

      dg.className = "";
      dg.innerHTML =
        '<form id="ae-cat-form" class="ae-form" novalidate>' +
          "<h2>Manage Categories</h2>" +
          '<p class="mu ae-cat-desc">Add custom expense categories for your household budget.</p>' +
          '<div class="ae-cat-addrow">' +
            '<input id="ae-cat-new" type="text" maxlength="30" placeholder="e.g. Subscriptions, Pets, Travel" aria-label="New category name" required>' +
            '<button type="submit" class="p" id="ae-cat-add-ok">Add Category</button>' +
          "</div>" +
          '<div id="ae-cat-err" class="er ae-form-err" role="alert"></div>' +
          '<div class="ae-cat-sec">' +
            "<h3>Custom Categories</h3>" +
            customHtml +
          "</div>" +
          '<div class="ae-cat-sec">' +
            "<h3>Default Categories</h3>" +
            '<div class="ae-cat-chips">' + builtInHtml + "</div>" +
          "</div>" +
          '<div class="tb ae-form-acts">' +
            '<button type="button" class="p" id="ae-cat-done">Done</button>' +
          "</div>" +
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
    if (catInlineOk) {
      catInlineOk.onclick = commitInlineCategory;
    }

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

  function bindMainEvents() {
    var m = document.getElementById("m");
    if (!m || boundMain === m) return;
    boundMain = m;

    m.addEventListener("click", function (e) {
      var pg = document.getElementById("add-exp-pg");
      if (!pg) return;
      var tgt = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
      if (!tgt || !tgt.closest || !pg.contains(tgt)) return;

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
        var defaults = buildDefaultExpenses();
        if (saveExpenses(defaults)) {
          searchQuery = "";
          categoryFilter = "All";
          refreshViewInPlace();
          notify("Default expenses loaded");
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
      if (!document.getElementById("add-exp-pg")) return;
      var t = e.target;
      if (!t || t.id !== "ae-cat-filter") return;
      categoryFilter = t.value || "All";
      refreshViewInPlace();
      var nextCat = document.getElementById("ae-cat-filter");
      if (nextCat && nextCat.focus) nextCat.focus();
    });
  }

  function bar() {
    return "";
  }

  function nav() {
    return "";
  }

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
    return renderWorkspaceHtml(loadExpenses());
  }

  window.VRMODULES = (window.VRMODULES || []).concat([
    { tab: TAB, label: TAB, bar: bar, page: page, nav: nav }
  ]);

  var apiObj = {
    tab: TAB,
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
    getFilters: function () {
      return { search: searchQuery, category: categoryFilter };
    },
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

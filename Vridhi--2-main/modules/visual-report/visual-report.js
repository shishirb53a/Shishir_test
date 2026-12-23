/* 360 Visual Wealth Report
   Consolidates existing Portfolio, Retirement Planner, Stress Test, and Policy engines into
   six synchronized pure-SVG charts with interactive tooltips, customization, maximize mode,
   and a 2-page A4 landscape Boardroom PDF print view.
   Strictly CSP-safe (script-src 'self'), zero external libraries, zero calculation engine changes. */
(function (root) {
  "use strict";

  const TAB_NAME = "Visual Wealth Report";
  const PREF_KEY = "vr-vw-cards" + (root.__UK ? "-" + root.__UK : "");
  const CARD_DEFS = [
    ["fan", "Multi-scenario corpus projection"],
    ["buckets", "Money buckets allocation"],
    ["cashflow", "Annual cashflow bridge"],
    ["stress", "14-scenario stress ranking"],
    ["compound", "Wealth compounding growth"],
    ["timeline", "Life milestones & policy payouts"]
  ];

  const PALETTE = {
    navy: "var(--vw-navy, #0f2a4a)",
    teal: "var(--vw-teal, #0d9488)",
    indigo: "var(--vw-indigo, #4f46e5)",
    amber: "var(--vw-amber, #d97706)",
    rose: "var(--vw-rose, #e11d48)",
    slate: "#64748b",
    grid: "var(--vw-grid, rgba(100,116,139,0.16))"
  };

  const IC = {
    brand: '<svg width="20" height="20" viewBox="3.5 2 27 27" fill="none" aria-hidden="true" focusable="false"><rect x="5.5" y="20" width="4.6" height="7" rx="2.3" fill="currentColor" opacity=".6"/><rect x="13.7" y="15" width="4.6" height="12" rx="2.3" fill="currentColor" opacity=".82"/><rect x="21.9" y="11" width="4.6" height="16" rx="2.3" fill="currentColor"/><path d="M24.2 9.6C23.6 6 25.6 3.6 29 3.2c.4 3.5-1.5 6-4.8 6.4z" fill="currentColor"/><path d="M24.2 9.6C24.4 7 22.7 5.1 20 4.6c-.3 2.8 1.4 4.8 4.2 5z" fill="currentColor" opacity=".82"/></svg>',
    max: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    min: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    tune: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="17" r="2.2"/></svg>'
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function fmtInr(v, decimals) {
    if (!Number.isFinite(v)) return "\u2014";
    const neg = v < 0 ? "\u2212" : "";
    const abs = Math.abs(v);
    const d = decimals == null ? 2 : decimals;
    if (abs >= 1e7) return neg + "\u20b9" + (abs / 1e7).toFixed(d) + " Cr";
    if (abs >= 1e5) return neg + "\u20b9" + (abs / 1e5).toFixed(d === 0 ? 0 : 1) + " L";
    if (abs >= 1e3) return neg + "\u20b9" + (abs / 1e3).toFixed(0) + " K";
    return neg + "\u20b9" + Math.round(abs).toLocaleString("en-IN");
  }

  function fmtAxis(v) {
    if (!Number.isFinite(v)) return "0";
    if (Math.abs(v) < 1) return "0";
    const neg = v < 0 ? "\u2212" : "";
    const abs = Math.abs(v);
    if (abs >= 1e7) return neg + (abs / 1e7).toFixed(abs >= 1e8 ? 0 : 1).replace(/\.0$/, "") + "Cr";
    if (abs >= 1e5) return neg + (abs / 1e5).toFixed(abs >= 1e6 ? 0 : 1).replace(/\.0$/, "") + "L";
    if (abs >= 1e3) return neg + Math.round(abs / 1e3) + "K";
    return neg + Math.round(abs);
  }

  function shortScen(name) {
    return String(name || "").replace(/^\d+\.\s*/, "").replace(/\s*\([^)]*\)$/, "").trim();
  }

  function loadVisible() {
    const out = {};
    CARD_DEFS.forEach(([k]) => { out[k] = true; });
    try {
      const raw = typeof localStorage !== "undefined" && localStorage.getItem(PREF_KEY);
      if (!raw) return out;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        CARD_DEFS.forEach(([k]) => { if (typeof saved[k] === "boolean") out[k] = saved[k]; });
      }
    } catch (e) { /* ignore storage errors */ }
    return out;
  }

  function saveVisible(vis) {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(PREF_KEY, JSON.stringify(vis));
    } catch (e) { /* ignore storage errors */ }
  }

  function niceTicks(minVal, maxVal, count) {
    const n = Math.max(2, count || 5);
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
    if (minVal === maxVal) {
      if (minVal === 0) return [0, 1];
      const pad = Math.abs(minVal) * 0.2;
      minVal -= pad;
      maxVal += pad;
    }
    const rawStep = (maxVal - minVal) / (n - 1);
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1e-9))));
    const norm = rawStep / pow;
    let niceNorm = 10;
    if (norm <= 1) niceNorm = 1;
    else if (norm <= 2) niceNorm = 2;
    else if (norm <= 2.5) niceNorm = 2.5;
    else if (norm <= 5) niceNorm = 5;
    const step = niceNorm * pow;
    const start = Math.floor(minVal / step) * step;
    const end = Math.ceil(maxVal / step) * step;
    const ticks = [];
    for (let v = start; v <= end + step * 0.01 && ticks.length < 10; v += step) {
      ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v);
    }
    return ticks.length >= 2 ? ticks : [minVal, maxVal];
  }

  /* ---- Data Adapter + Cache (reuses existing engines without duplicating math) ---- */
  const dataCache = { sig: "", model: null };

  function policySig() {
    try {
      if (typeof S === "undefined" || !S) return "";
      if (S.polFh === false) return "off";
      if (!S.polClients && (!S.policies || !S.policies.length)) return "";
      return JSON.stringify(S.polClients || null) + "|" + JSON.stringify(S.policies || null);
    } catch (e) { return ""; }
  }

  function withActivePlannerClient(clientId, fn) {
    const P = (typeof S !== "undefined" && S && S.fhp && S.fhp.profiles) ? S.fhp : null;
    const canSwap = !!(P && clientId && Object.prototype.hasOwnProperty.call(P.profiles, clientId));
    const prevActive = canSwap ? P.active : null;
    if (canSwap && prevActive !== clientId) P.active = clientId;
    try {
      return fn();
    } finally {
      if (canSwap && prevActive !== null && P.active !== prevActive) P.active = prevActive;
    }
  }

  function linkedPolicyData(VP, clientId) {
    const policies = withActivePlannerClient(clientId, () => VP.linkedPolicies("retirement"));
    const today = typeof VP.todayISO === "function" ? VP.todayISO() : new Date().toISOString().slice(0, 10);
    const fyMap = Object.create(null);
    const events = [];
    const sum = { count: policies.length, today, payRegular: 0, payLump: 0, payReceived: 0, payToCome: 0 };
    policies.forEach(p => {
      const sched = typeof VP.schedule === "function" ? VP.schedule(p) : [];
      sched.forEach(e => {
        const y = Number(String(e.date || "").slice(0, 4));
        const mo = Number(String(e.date || "").slice(5, 7));
        const fy = Number.isFinite(y) && Number.isFinite(mo) ? Math.floor(((y * 12 + mo - 1) - 3) / 12) : y;
        const r = fyMap[fy] || (fyMap[fy] = {
          fy,
          label: typeof VP.fyLabel === "function" ? VP.fyLabel(fy) : ("FY " + fy + "-" + String(fy + 1).slice(2)),
          payout: 0,
          lump: 0
        });
        const amt = Number(e.amt) || 0;
        if (e.kind === "lump" || e.kind === "maturity") {
          sum.payLump += amt;
          r.lump += amt;
        } else {
          sum.payRegular += amt;
          r.payout += amt;
        }
        if (e.date <= today) sum.payReceived += amt;
        else sum.payToCome += amt;
        events.push({ kind: e.kind, date: e.date, amt, fy, name: p.name });
      });
    });
    events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const byFy = Object.keys(fyMap).map(Number).sort((a, b) => a - b).map(k => fyMap[k]);
    return { sum, byFy, events };
  }

  function defaultProvider() {
    const A = () => (typeof S !== "undefined" && S) || {};
    const profiles = () => (A().fhp && A().fhp.profiles) || {};
    return {
      clients() {
        const p = profiles(), ids = Object.keys(p);
        return ids.length ? ids.map(id => ({ id, name: p[id].name })) : [{ id: "_active", name: "Active plan" }];
      },
      activeId() {
        return (A().fhp && A().fhp.active) || "_active";
      },
      inputs(id) {
        const p = profiles()[id];
        return p && p.v ? p.v : (id === this.activeId() && A().fh ? A().fh.v : null);
      },
      stressSettings(id) {
        return (A().stress || {})[id] || null;
      },
      portfolioCalc() {
        try {
          if (typeof root.vrReportCalc === "function") return root.vrReportCalc();
        } catch (e) { /* optional */ }
        return null;
      },
      policyData(clientId) {
        try {
          const VP = root.VRPolicy;
          if (!VP) return null;
          const p = profiles();
          const hasProfile = !!(clientId && Object.prototype.hasOwnProperty.call(p, clientId));
          if (hasProfile && typeof VP.linkedPolicies === "function" && typeof VP.schedule === "function") {
            return linkedPolicyData(VP, clientId);
          }
          if (typeof VP.summary === "function") {
            return {
              sum: VP.summary(),
              byFy: VP.byFinancialYear ? VP.byFinancialYear() : [],
              events: VP.events ? VP.events() : []
            };
          }
        } catch (e) { /* optional */ }
        return null;
      },
      go(tab, sub) {
        try {
          if (tab === "Retirement planner" && root.RPUI) {
            root.RPUI.tab = sub || "status";
          }
          if (typeof UI !== "undefined" && typeof render === "function") {
            UI.tab = tab;
            render();
            if (typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, 0);
          }
        } catch (e) { /* ignore */ }
      }
    };
  }

  function buildModel(provider, clientId) {
    const P = provider || defaultProvider();
    const clients = P.clients();
    const activeId = clients.some(c => c.id === clientId) ? clientId : P.activeId();
    const clientObj = clients.find(c => c.id === activeId) || clients[0] || { id: "_active", name: "Active plan" };
    const inp = P.inputs(clientObj.id);
    const stSettings = P.stressSettings(clientObj.id);
    const port = P.portfolioCalc();
    const pol = P.policyData(clientObj.id);

    const sig = [
      clientObj.id,
      inp ? JSON.stringify(inp) : "",
      stSettings ? JSON.stringify(stSettings) : "",
      port && port.rows ? port.rows.length + ":" + Math.round((port.rows[port.rows.length - 1] || {}).tot || 0) : "",
      policySig(),
      pol && pol.sum ? pol.sum.count + ":" + Math.round(pol.sum.payLump || 0) + ":" + Math.round(pol.sum.payRegular || 0) : ""
    ].join("||");

    if (provider == null && dataCache.sig === sig && dataCache.model) return dataCache.model;

    let rpSim = null, rpIssues = null, stress = null, base = null;
    if (inp && root.FreedomHorizon && typeof root.FreedomHorizon.validateAll === "function") {
      try {
        withActivePlannerClient(clientObj.id, () => {
          rpIssues = root.FreedomHorizon.validateAll(inp);
          if (!rpIssues.length) {
            rpSim = root.FreedomHorizon.simulate(inp);
            if (root.StressTest && typeof root.StressTest.fromPlanner === "function") {
              base = root.StressTest.fromPlanner(inp, root.FreedomHorizon);
              if (base && base.ok) stress = root.StressTest.run(base, stSettings || undefined);
            }
          }
        });
      } catch (e) {
        rpIssues = [{ message: e && e.message ? e.message : "Could not read retirement plan." }];
      }
    }

    const model = {
      clients,
      client: clientObj,
      inp,
      rpSim,
      rpIssues,
      base,
      stress,
      port,
      pol,
      generatedOn: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    };
    if (provider == null) {
      dataCache.sig = sig;
      dataCache.model = model;
    }
    return model;
  }

  /* ---- 1. Multi-Scenario Corpus Fan Chart (Pure SVG) ---- */
  function buildFanSvg(m, st) {
    if (!m.stress || !m.base) return null;
    const rows = m.stress.rows;
    const age0 = m.base.age;
    const retAge = Number(m.inp && m.inp.retire) || age0;
    const untilAge = Number(m.inp && m.inp.until) || (age0 + m.base.planYears);
    const maxHorizon = Math.min(rows[0].series.length, Math.max(20, (untilAge - age0) + 10, 35));

    const baseRow = rows[0];
    const minRow = rows.reduce((a, b) => (b.survival < a.survival ? b : a));
    const worstRow = rows[12] || minRow;
    const bestRow = rows[13] || rows.reduce((a, b) => (b.survival > a.survival ? b : a));
    const bearRow = rows[4] || baseRow;
    const inflRow = rows[6] || baseRow;

    let seriesList = [];
    if (st.mode === "base") {
      seriesList = [{ idx: 0, label: "Base Case", color: PALETTE.navy, width: 2.6, dash: "", vals: baseRow.series.slice(0, maxHorizon) }];
    } else if (st.mode === "compare") {
      const idxA = rows[st.cmpA] ? st.cmpA : 0;
      const idxB = rows[st.cmpB] ? st.cmpB : 12;
      const rA = rows[idxA] || baseRow;
      const rB = rows[idxB] || worstRow;
      seriesList = [{ idx: idxA, label: shortScen(rA.name), color: PALETTE.navy, width: 2.6, dash: "", vals: rA.series.slice(0, maxHorizon) }];
      if (idxB !== idxA) {
        seriesList.push({ idx: idxB, label: shortScen(rB.name), color: PALETTE.rose, width: 2.4, dash: "5,3", vals: rB.series.slice(0, maxHorizon) });
      }
    } else {
      seriesList = [
        { idx: 13, label: "Best Case", color: PALETTE.teal, width: 2.0, dash: "", vals: bestRow.series.slice(0, maxHorizon) },
        { idx: 0, label: "Base Case", color: PALETTE.navy, width: 2.6, dash: "", vals: baseRow.series.slice(0, maxHorizon) },
        { idx: 4, label: "Bear Market", color: PALETTE.amber, width: 1.7, dash: "4,3", vals: bearRow.series.slice(0, maxHorizon) },
        { idx: 6, label: "High Inflation", color: PALETTE.indigo, width: 1.7, dash: "2,3", vals: inflRow.series.slice(0, maxHorizon) },
        { idx: 12, label: "Worst Case", color: PALETTE.rose, width: 2.1, dash: "", vals: worstRow.series.slice(0, maxHorizon) }
      ];
    }

    const selIdx = st.selectedScen;
    if (st.mode === "all" && selIdx != null && rows[selIdx] && !seriesList.some(s => s.idx === selIdx)) {
      seriesList.push({
        idx: selIdx,
        label: shortScen(rows[selIdx].name),
        color: PALETTE.indigo,
        width: 2.4,
        dash: "6,2",
        vals: rows[selIdx].series.slice(0, maxHorizon)
      });
    }

    // True per-year envelope across all 14 scenarios so no curve exits or inverts the band
    let envUpper = null, envLower = null;
    if (st.mode === "all") {
      envUpper = new Array(maxHorizon);
      envLower = new Array(maxHorizon);
      for (let i = 0; i < maxHorizon; i++) {
        let hi = -Infinity, lo = Infinity;
        for (let r = 0; r < rows.length; r++) {
          const val = rows[r].series[i];
          if (Number.isFinite(val)) {
            if (val > hi) hi = val;
            if (val < lo) lo = val;
          }
        }
        envUpper[i] = hi === -Infinity ? 0 : hi;
        envLower[i] = lo === Infinity ? 0 : lo;
      }
    }

    // Clamp extremely negative depleted balances visually at 0 for clean readability
    const clip = v => Math.max(0, v);
    let maxVal = 0;
    seriesList.forEach(s => s.vals.forEach(v => { if (clip(v) > maxVal) maxVal = clip(v); }));
    if (envUpper) envUpper.forEach(v => { if (clip(v) > maxVal) maxVal = clip(v); });
    if (maxVal <= 0) maxVal = Math.max(1e6, m.base.corpus || 1e6);
    const ticks = niceTicks(0, maxVal * 1.06, 5);
    const yMax = ticks[ticks.length - 1];

    const W = 720, H = 268, PL = 56, PR = 20, PT = 16, PB = 34;
    const iw = W - PL - PR, ih = H - PT - PB;
    const xOf = i => PL + (maxHorizon <= 1 ? 0 : (i / (maxHorizon - 1)) * iw);
    const yOf = v => PT + ih - (clip(v) / yMax) * ih;

    let out = `<svg class="vw-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Multi-scenario retirement corpus projection from age ${age0 + 1} to ${age0 + maxHorizon}" data-vw-fan-svg>`;
    out += `<title>Multi-scenario corpus projection</title>`;

    // Gridlines + Y ticks
    ticks.forEach(tv => {
      const y = yOf(tv).toFixed(1);
      out += `<line x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}" stroke="${PALETTE.grid}" stroke-width="1"/>`;
      out += `<text x="${PL - 8}" y="${(+y + 4).toFixed(1)}" text-anchor="end" class="vw-axis-txt">${esc(fmtAxis(tv))}</text>`;
    });

    // Shaded confidence envelope across all 14 scenarios (All 14 mode only)
    if (envUpper && envLower) {
      const upper = envUpper.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`);
      const lower = envLower.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).reverse();
      out += `<polygon points="${upper.concat(lower).join(" ")}" fill="var(--vw-teal)" fill-opacity="0.10" stroke="none" data-vw-fan-env/>`;
    }

    // Soft area under Base curve
    const baseTarget = seriesList.find(s => s.idx === 0) || seriesList[0];
    if (baseTarget && st.mode !== "all") {
      const pts = baseTarget.vals.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`);
      const baseLine = `${xOf(maxHorizon - 1).toFixed(1)},${yOf(0).toFixed(1)} ${xOf(0).toFixed(1)},${yOf(0).toFixed(1)}`;
      out += `<polygon points="${pts.join(" ")} ${baseLine}" fill="${baseTarget.color}" fill-opacity="0.10"/>`;
    }

    // Vertical retirement age marker (only when pre-retirement earning phase is active)
    const retIdx = retAge - (age0 + 1);
    if (m.base.earnYears > 0 && retIdx >= 0 && retIdx < maxHorizon) {
      const rx = xOf(retIdx).toFixed(1);
      out += `<line x1="${rx}" y1="${PT}" x2="${rx}" y2="${PT + ih}" stroke="${PALETTE.slate}" stroke-width="1.2" stroke-dasharray="4,3"/>`;
      out += `<text x="${rx}" y="${PT - 3}" text-anchor="middle" class="vw-lbl-mu">Retire ${retAge}</text>`;
    }

    // Curves
    seriesList.forEach(s => {
      const d = s.vals.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join("");
      const dim = selIdx != null && s.idx !== selIdx && st.mode === "all";
      const sw = selIdx != null && s.idx === selIdx ? s.width + 1.1 : s.width;
      out += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${sw}" stroke-opacity="${dim ? 0.35 : 1}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
    });

    // X ticks (ages) with minimum horizontal spacing to prevent overlapping edge labels
    const xStep = maxHorizon > 40 ? 10 : 5;
    const lastIdx = maxHorizon - 1;
    const endX = xOf(lastIdx);
    let lastTickX = -Infinity;
    for (let i = 0; i < maxHorizon; i++) {
      const age = age0 + 1 + i;
      const x = xOf(i);
      const isEdge = i === 0 || i === lastIdx;
      if (isEdge || (age % xStep === 0 && x - lastTickX >= 28 && endX - x >= 28)) {
        out += `<text x="${x.toFixed(1)}" y="${H - 12}" text-anchor="middle" class="vw-axis-txt">${age}</text>`;
        lastTickX = x;
      }
    }

    // Crosshair indicator line (moved dynamically on hover)
    out += `<line data-vw-xhair x1="0" y1="${PT}" x2="0" y2="${PT + ih}" stroke="${PALETTE.navy}" stroke-width="1" stroke-dasharray="3,2" visibility="hidden"/>`;
    // Invisible hit rect for smooth pointer tracking
    out += `<rect x="${PL}" y="${PT}" width="${iw}" height="${ih}" fill="transparent" data-vw-fan-hit/>`;
    out += `</svg>`;

    const legend = seriesList.map(s =>
      `<span class="vw-lg-item"><i class="vw-swatch vw-swatch-line" style="background:${s.color}"></i>${esc(s.label)}</span>`
    ).join("");

    const baseEnd = baseRow.series[Math.min(m.base.planYears - 1, baseRow.series.length - 1)];
    const minAgeTxt = minRow.never ? `Age ${age0 + 70}+` : `Age ${Math.round(minRow.runsAtAge)}`;
    const minLabel = esc(shortScen(minRow.name));
    const insight = st.mode === "compare"
      ? (seriesList.length < 2
          ? `Showing <strong>${esc(seriesList[0].label)}</strong>. Pick two different scenarios to compare their gap.`
          : `<strong>${esc(seriesList[0].label)}</strong> vs <strong>${esc(seriesList[1].label)}</strong> over ages ${age0 + 1}\u2013${age0 + maxHorizon}. Hover for exact yearly gap.`)
      : baseEnd >= 0
        ? `At plan end (age ${untilAge}), Base Case holds <strong class="vw-num">${esc(fmtInr(baseEnd, 2))}</strong>; shortest survival (${minLabel}) lasts to <strong>${minAgeTxt}</strong>.`
        : minRow.never
          ? `Base Case runs short before age ${untilAge}; ${minLabel} survives to <strong>${minAgeTxt}</strong>. Click a bar in Stress Ranking to highlight it.`
          : `Base Case runs short before age ${untilAge}; shortest survival (${minLabel}) depletes around <strong>${minAgeTxt}</strong>. Click a bar in Stress Ranking to highlight it.`;

    return {
      html: `<div class="vw-legend">${legend}</div><div class="vw-chart-wrap">${out}<div class="vw-tip" data-vw-tip hidden></div></div>`,
      insight,
      meta: { PL, PR, W, maxHorizon, age0, seriesList }
    };
  }

  /* ---- 2. Money Buckets Donut & Progress Bars ---- */
  function buildBuckets(m, st) {
    if (!m.inp || !m.rpSim) return null;
    const isRet = st.bucketMode === "retire";
    const v = m.inp;
    const house = Number(v.houseFund) || 0;
    const buf = Number(v.buffer) || 0;
    const edu = (Number(v.educationFund1) || 0) + (Number(v.educationFund2) || 0);
    const wed = (Number(v.weddingFund1) || 0) + (Number(v.weddingFund2) || 0);
    const kids = edu + wed;
    const corpus = Number(v.corpus) || 0;
    const growth = Math.max(0, corpus - house - buf - kids);

    let items;
    let total;
    let centerLabel;
    if (isRet && m.rpSim.rows && m.rpSim.rows.length) {
      const idx = Math.min(m.rpSim.rows.length - 1, Math.max(0, (Number(v.retire) || Number(v.age)) - Number(v.age) - 1));
      const row = m.rpSim.rows[idx] || {};
      const rPool = Math.max(0, Number(row.endP || 0));
      const rEarn = Math.max(0, Number(row.endS || 0));
      const rBuf = Math.max(0, Number(m.rpSim.reserve != null ? m.rpSim.reserve : buf));
      const sumR = rPool + rEarn + rBuf;
      if (sumR > 0) {
        items = [
          { name: "Spendable retirement pool", val: rPool, color: PALETTE.navy },
          { name: "Emergency reserve", val: rBuf, color: PALETTE.teal }
        ];
        if (rEarn > 0) items.push({ name: "Earning surplus", val: rEarn, color: PALETTE.amber });
        total = sumR;
        centerLabel = "At age " + (Number(v.retire) || Number(v.age));
      }
    }
    if (!items) {
      items = [
        { name: "Household / living", val: house, color: PALETTE.navy },
        { name: "Emergency reserve", val: buf, color: PALETTE.teal },
        { name: "Kids (edu & wedding)", val: kids, color: PALETTE.indigo },
        { name: "Growth engine", val: growth, color: PALETTE.amber }
      ];
      total = Math.max(0, items.reduce((t, x) => t + x.val, 0));
      centerLabel = "Allocated today";
    }

    const active = items.filter(x => x.val > 0);
    const R = 74, CX = 100, CY = 100, C = 2 * Math.PI * R;
    let offset = 0;
    const arcs = total > 0
      ? active.map(x => {
          const frac = x.val / total;
          const dash = frac * C;
          const el = `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${x.color}" stroke-width="24" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${CX} ${CY})"><title>${esc(x.name)}: ${esc(fmtInr(x.val, 2))} (${(frac * 100).toFixed(1)}%)</title></circle>`;
          offset += dash;
          return el;
        }).join("")
      : "";

    const bars = items.map(x => {
      const pct = total > 0 ? (x.val / total) * 100 : 0;
      return `<div class="vw-bar-row">
        <div class="vw-bar-top">
          <span class="vw-bar-name"><i class="vw-swatch" style="background:${x.color}"></i>${esc(x.name)}</span>
          <span class="vw-bar-val vw-num">${pct.toFixed(1)}% \u00b7 ${esc(fmtInr(x.val, 1))}</span>
        </div>
        <div class="vw-bar-track" role="progressbar" aria-label="${esc(x.name)}" aria-valuenow="${pct.toFixed(1)}" aria-valuemin="0" aria-valuemax="100">
          <div class="vw-bar-fill" style="width:${pct.toFixed(1)}%;background:${x.color}"></div>
        </div>
      </div>`;
    }).join("");

    const topBucket = items.slice().sort((a, b) => b.val - a.val)[0];
    return {
      html: `<div class="vw-donut-layout">
        <div class="vw-donut-svg-box">
          <svg class="vw-svg" viewBox="0 0 200 200" role="img" aria-label="Money buckets donut chart totaling ${esc(fmtInr(total, 2))}">
            <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="var(--vw-bg2)" stroke-width="24"/>
            ${arcs}
          </svg>
          <div class="vw-donut-center"><span>${esc(centerLabel)}</span><b class="vw-num">${esc(fmtInr(total, 2))}</b></div>
        </div>
        <div class="vw-bars">${bars}</div>
      </div>`,
      insight: topBucket && total > 0
        ? `Largest share: <strong>${esc(topBucket.name)}</strong> at <strong class="vw-num">${((topBucket.val / total) * 100).toFixed(1)}%</strong> (${esc(fmtInr(topBucket.val, 2))}).`
        : `Set bucket amounts in the Retirement Planner wizard to inspect allocation.`
    };
  }

  /* ---- 3. Annual Cashflow Bridge / Waterfall ---- */
  function buildCashflowSvg(m, st) {
    if (!m.rpSim || !m.rpSim.rows || !m.rpSim.rows.length) return null;
    const allRows = m.rpSim.rows;
    const startAge = Number(m.inp && m.inp.age) || 0;
    const retAge = Number(m.inp && m.inp.retire) || startAge;
    let slice = allRows;
    if (st.cfWindow === "first15") slice = allRows.slice(0, 15);
    else if (st.cfWindow === "retire") {
      const center = Math.max(0, retAge - startAge - 1);
      slice = allRows.slice(Math.max(0, center - 5), Math.min(allRows.length, center + 10));
    }
    if (!slice.length) return null;

    const baseYr = new Date().getFullYear();
    const barsData = slice.map(r => {
      const age = r.age != null ? r.age : (startAge + (r.y || 1));
      const calYr = baseYr + (age - startAge);
      const rpPol = Math.max(0, Number(r.policy || 0));
      const inc = Math.max(0, Number(r.income || 0) - rpPol + Number(r.lumpReceived || 0));
      const polIn = rpPol;
      const house = Math.max(0, Number(r.house || 0));
      const kids = Math.max(0, (Array.isArray(r.fee) ? r.fee.reduce((t, x) => t + x, 0) : 0) + (Array.isArray(r.wed) ? r.wed.reduce((t, x) => t + x, 0) : 0));
      const net = (inc + polIn) - (house + kids);
      return { age, calYr, inc, polIn, house, kids, net, totalIn: inc + polIn, totalOut: house + kids };
    });

    const maxIn = Math.max(0, ...barsData.map(d => d.totalIn));
    const maxOut = Math.max(0, ...barsData.map(d => d.totalOut));
    const ticks = niceTicks(-maxOut * 1.1 || -100000, maxIn * 1.1 || 100000, 5);
    const yMin = ticks[0], yMax = ticks[ticks.length - 1];

    const W = 580, H = 264, PL = 54, PR = 14, PT = 14, PB = 30;
    const iw = W - PL - PR, ih = H - PT - PB;
    const yOf = v => PT + ih - ((v - yMin) / Math.max(1, yMax - yMin)) * ih;
    const zeroY = yOf(0);
    const slotW = iw / barsData.length;
    const bw = Math.max(6, Math.min(26, slotW * 0.68));

    let svg = `<svg class="vw-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Annual cashflow bridge comparing income and outflows by age" data-vw-cf-svg><title>Annual cashflow bridge</title>`;
    ticks.forEach(tv => {
      const y = yOf(tv).toFixed(1);
      svg += `<line x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}" stroke="${tv === 0 ? PALETTE.slate : PALETTE.grid}" stroke-width="${tv === 0 ? 1.2 : 1}"/>`;
      svg += `<text x="${PL - 7}" y="${(+y + 4).toFixed(1)}" text-anchor="end" class="vw-axis-txt">${esc(fmtAxis(tv))}</text>`;
    });

    const netPts = [];
    barsData.forEach((d, i) => {
      const cx = PL + slotW * i + slotW / 2;
      const x = cx - bw / 2;
      // Positive stack (income + policy payouts)
      let py = zeroY;
      if (d.inc > 0) {
        const yTop = yOf(d.inc);
        svg += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, py - yTop).toFixed(1)}" rx="2" fill="${PALETTE.teal}"/>`;
        py = yTop;
      }
      if (d.polIn > 0) {
        const yTop = yOf(d.inc + d.polIn);
        svg += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, py - yTop).toFixed(1)}" rx="2" fill="${PALETTE.indigo}"/>`;
      }
      // Negative stack (household + kids/wedding)
      let ny = zeroY;
      if (d.house > 0) {
        const yBot = yOf(-d.house);
        svg += `<rect x="${x.toFixed(1)}" y="${ny.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, yBot - ny).toFixed(1)}" rx="2" fill="${PALETTE.amber}"/>`;
        ny = yBot;
      }
      if (d.kids > 0) {
        const yBot = yOf(-(d.house + d.kids));
        svg += `<rect x="${x.toFixed(1)}" y="${ny.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, yBot - ny).toFixed(1)}" rx="2" fill="${PALETTE.rose}"/>`;
      }
      netPts.push(`${cx.toFixed(1)},${yOf(d.net).toFixed(1)}`);
      // Hit area for tooltip
      svg += `<rect x="${(PL + slotW * i).toFixed(1)}" y="${PT}" width="${slotW.toFixed(1)}" height="${ih}" fill="transparent" data-vw-cf-idx="${i}"/>`;
      if (barsData.length <= 16 || i % Math.ceil(barsData.length / 10) === 0 || i === barsData.length - 1) {
        svg += `<text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="vw-axis-txt">${d.age}</text>`;
      }
    });

    svg += `<polyline points="${netPts.join(" ")}" fill="none" stroke="${PALETTE.navy}" stroke-width="2" stroke-linejoin="round"/>`;
    barsData.forEach((d, i) => {
      const cx = PL + slotW * i + slotW / 2;
      svg += `<circle cx="${cx.toFixed(1)}" cy="${yOf(d.net).toFixed(1)}" r="2.6" fill="${PALETTE.navy}" pointer-events="none"/>`;
    });
    svg += `</svg>`;

    const legend = [
      ["Income & lump sums", PALETTE.teal],
      ["Policy payouts", PALETTE.indigo],
      ["Household costs", PALETTE.amber],
      ["College & weddings", PALETTE.rose],
      ["Net cashflow", PALETTE.navy, true]
    ].map(([l, c, ln]) => `<span class="vw-lg-item"><i class="vw-swatch${ln ? " vw-swatch-line" : ""}" style="background:${c}"></i>${l}</span>`).join("");

    const peakOut = barsData.reduce((a, b) => (a.totalOut >= b.totalOut ? a : b));
    return {
      html: `<div class="vw-legend">${legend}</div><div class="vw-chart-wrap">${svg}<div class="vw-tip" data-vw-tip hidden></div></div>`,
      insight: `Peak outflow year is <strong>Age ${peakOut.age}</strong> at <strong class="vw-num">${esc(fmtInr(peakOut.totalOut, 1))}</strong>${peakOut.kids > 0 ? ` (includes ${esc(fmtInr(peakOut.kids, 1))} for kids\u2019 goals)` : ""}.`,
      barsData
    };
  }

  /* ---- 4. 14-Scenario Stress Test Horizontal Ranking ---- */
  function buildStressRankSvg(m, st) {
    if (!m.stress || !m.base) return null;
    const age0 = m.base.age;
    const planEndAge = age0 + m.base.planYears;
    const maxAge = age0 + m.stress.rows[0].series.length;

    const ranked = m.stress.rows.map((r, origIdx) => ({
      origIdx,
      name: shortScen(r.name),
      never: r.never,
      endAge: r.never ? maxAge : (r.runsAtAge != null ? r.runsAtAge : age0 + r.survival),
      survival: r.survival
    })).sort((a, b) => b.endAge - a.endAge);

    const W = 580, rowH = 21, PT = 22, PB = 22, PL = 178, PR = 58;
    const H = PT + PB + ranked.length * rowH;
    const iw = W - PL - PR;
    const xOf = a => PL + Math.max(0, Math.min(1, (a - age0) / Math.max(1, maxAge - age0))) * iw;

    let svg = `<svg class="vw-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="14 stress test scenarios ranked by corpus survival age"><title>Stress test survival age ranking</title>`;

    const px = xOf(planEndAge).toFixed(1);
    svg += `<line x1="${px}" y1="${PT - 4}" x2="${px}" y2="${H - PB}" stroke="${PALETTE.navy}" stroke-width="1.2" stroke-dasharray="3,3"/>`;
    svg += `<text x="${px}" y="${PT - 8}" text-anchor="middle" class="vw-lbl-mu">Plan end ${planEndAge}</text>`;

    ranked.forEach((r, i) => {
      const y = PT + i * rowH;
      const isSel = st.selectedScen === r.origIdx;
      const col = r.never || r.endAge >= planEndAge
        ? PALETTE.teal
        : (r.endAge >= planEndAge - 5 ? PALETTE.amber : PALETTE.rose);
      const bw = Math.max(4, xOf(r.endAge) - PL);
      const lbl = r.name.length > 26 ? r.name.slice(0, 25) + "\u2026" : r.name;
      const endTxt = r.never ? "Age " + maxAge + "+" : "Age " + Math.round(r.endAge);
      svg += `<g class="vw-rank-row${isSel ? " is-sel" : ""}" role="button" tabindex="0" data-vw-scen="${r.origIdx}" aria-label="Highlight ${esc(r.name)}: ${esc(endTxt)}">`;
      svg += `<title>${esc(r.name)}: ${esc(endTxt)} (${r.survival.toFixed(1)} years)</title>`;
      svg += `<rect class="vw-rank-bg" x="0" y="${y}" width="${W}" height="${rowH - 1}" rx="4" fill="transparent"/>`;
      svg += `<text x="${PL - 8}" y="${y + 13.5}" text-anchor="end" class="vw-lbl-txt">${esc(lbl)}</text>`;
      svg += `<rect x="${PL}" y="${y + 4}" width="${bw.toFixed(1)}" height="${rowH - 9}" rx="3" fill="${col}"/>`;
      svg += `<text x="${(PL + bw + 6).toFixed(1)}" y="${y + 13.5}" class="vw-axis-txt" style="fill:${col};font-weight:600">${esc(endTxt)}</text>`;
      svg += `</g>`;
    });

    svg += `<text x="${PL}" y="${H - 6}" text-anchor="start" class="vw-axis-txt">${age0}</text>`;
    svg += `<text x="${W - PR}" y="${H - 6}" text-anchor="end" class="vw-axis-txt">${maxAge}+</text>`;
    svg += `</svg>`;

    const passCount = m.stress.summary.fullPlan;
    return {
      html: `<div class="vw-chart-wrap">${svg}</div>`,
      insight: `<strong>${passCount} of 14 scenarios</strong> fund the full plan to age ${planEndAge}. Click any bar to highlight its curve in Chart 1.`
    };
  }

  /* ---- 5. Wealth Compounding Stacked Area ---- */
  function buildCompoundSvg(m) {
    let series = [];
    let labelNote = "Portfolio holdings projection";

    if (m.port && Array.isArray(m.port.rows) && m.port.rows.length > 1) {
      const opening = Math.max(0, Number(m.port.rows[0].tot) || 0);
      let cumAdd = 0;
      series = m.port.rows.map((r, i) => {
        if (i > 0) cumAdd += Math.max(0, Number(r.add) || 0);
        const tot = Math.max(0, Number(r.tot) || 0);
        const principal = Math.min(tot, opening);
        const contrib = Math.min(Math.max(0, tot - principal), cumAdd);
        const growth = Math.max(0, tot - principal - contrib);
        return { xLabel: String(r.year), principal, contrib, growth, tot };
      });
    } else if (m.rpSim && Array.isArray(m.rpSim.rows) && m.rpSim.rows.length > 1) {
      labelNote = "Retirement plan growth trajectory";
      const startBal = Math.max(0, Number(m.base && m.base.corpus) || 0);
      let cumAdd = 0;
      series = m.rpSim.rows.slice(0, 35).map(r => {
        cumAdd += Math.max(0, Number(r.income || 0) + Number(r.lumpReceived || 0));
        const tot = Math.max(0, Number(r.total != null ? r.total : 0));
        const principal = Math.min(tot, startBal);
        const contrib = Math.min(Math.max(0, tot - principal), cumAdd);
        const growth = Math.max(0, tot - principal - contrib);
        return { xLabel: "Age " + r.age, principal, contrib, growth, tot };
      });
    }

    if (series.length < 2) return null;

    const maxTot = Math.max(1e5, ...series.map(d => d.tot));
    const ticks = niceTicks(0, maxTot * 1.06, 5);
    const yMax = ticks[ticks.length - 1];
    const W = 580, H = 248, PL = 54, PR = 18, PT = 14, PB = 30;
    const iw = W - PL - PR, ih = H - PT - PB;
    const xOf = i => PL + (i / (series.length - 1)) * iw;
    const yOf = v => PT + ih - (Math.max(0, v) / yMax) * ih;

    const areaPath = (topFn, botFn) => {
      const top = series.map((d, i) => `${xOf(i).toFixed(1)},${yOf(topFn(d)).toFixed(1)}`);
      const bot = series.map((d, i) => `${xOf(i).toFixed(1)},${yOf(botFn(d)).toFixed(1)}`).reverse();
      return top.concat(bot).join(" ");
    };

    let svg = `<svg class="vw-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wealth compounding stacked area chart"><title>Wealth compounding composition</title>`;
    ticks.forEach(tv => {
      const y = yOf(tv).toFixed(1);
      svg += `<line x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}" stroke="${PALETTE.grid}" stroke-width="1"/>`;
      svg += `<text x="${PL - 7}" y="${(+y + 4).toFixed(1)}" text-anchor="end" class="vw-axis-txt">${esc(fmtAxis(tv))}</text>`;
    });

    svg += `<polygon points="${areaPath(d => d.principal, () => 0)}" fill="${PALETTE.navy}" fill-opacity="0.88"/>`;
    svg += `<polygon points="${areaPath(d => d.principal + d.contrib, d => d.principal)}" fill="${PALETTE.indigo}" fill-opacity="0.82"/>`;
    svg += `<polygon points="${areaPath(d => d.tot, d => d.principal + d.contrib)}" fill="${PALETTE.teal}" fill-opacity="0.82"/>`;

    const step = Math.max(1, Math.ceil(series.length / 7));
    for (let i = 0; i < series.length; i += step) {
      svg += `<text x="${xOf(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="vw-axis-txt">${esc(series[i].xLabel)}</text>`;
    }
    if ((series.length - 1) % step !== 0) {
      svg += `<text x="${xOf(series.length - 1).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="vw-axis-txt">${esc(series[series.length - 1].xLabel)}</text>`;
    }
    svg += `</svg>`;

    const last = series[series.length - 1];
    const share = last.tot > 0 ? Math.round((last.growth / last.tot) * 100) : 0;
    const legend = [
      ["Opening principal", PALETTE.navy],
      ["Additions / inflows", PALETTE.indigo],
      ["Compounding return", PALETTE.teal]
    ].map(([l, c]) => `<span class="vw-lg-item"><i class="vw-swatch" style="background:${c}"></i>${l}</span>`).join("");

    return {
      html: `<div class="vw-legend">${legend}</div><div class="vw-chart-wrap">${svg}</div>`,
      sub: labelNote,
      insight: `By ${esc(last.xLabel)}, compounding accounts for <strong class="vw-num">${share}%</strong> (<strong class="vw-num">${esc(fmtInr(last.growth, 2))}</strong>) of the projected <strong class="vw-num">${esc(fmtInr(last.tot, 2))}</strong> corpus.`
    };
  }

  /* ---- 6. Life Milestones & Policy Payout Timeline ---- */
  function buildTimelineSvg(m) {
    const events = [];
    const thisYr = new Date().getFullYear();

    if (m.inp) {
      const age = Number(m.inp.age) || 0;
      const retire = Number(m.inp.retire) || 0;
      const until = Number(m.inp.until) || 0;
      const redAge = Number(m.inp.reduceAge) || 0;
      events.push({ yr: thisYr, title: "Plan start", sub: "Age " + age, color: PALETTE.navy });

      const kidsCnt = Number(m.inp.children) || 0;
      for (let c = 1; c <= Math.min(2, kidsCnt); c++) {
        const ca = Number(m.inp["childAge" + c]) || 0;
        const wedAge = Number(m.inp["weddingAge" + c]) || 28;
        const colYrs = Number(m.inp["feeYears" + c]) || 0;
        if (colYrs > 0 && ca > 0) {
          const finishOffset = Math.max(0, 18 - ca) + colYrs;
          events.push({ yr: thisYr + finishOffset, title: `Child ${c} college`, sub: String(thisYr + finishOffset), color: PALETTE.teal });
        }
        if (wedAge > ca && ca > 0) {
          events.push({ yr: thisYr + (wedAge - ca), title: `Child ${c} wedding`, sub: String(thisYr + (wedAge - ca)), color: PALETTE.amber });
        }
      }

      if (retire > age) events.push({ yr: thisYr + (retire - age), title: "Retirement", sub: "Age " + retire, color: PALETTE.indigo });
      if (redAge > retire && redAge < until) events.push({ yr: thisYr + (redAge - age), title: "Spending cut", sub: "Age " + redAge, color: PALETTE.teal });
      if (until > age) events.push({ yr: thisYr + (until - age), title: "Plan end", sub: "Age " + until, color: PALETTE.rose });
    }

    if (m.pol && Array.isArray(m.pol.events)) {
      const mats = m.pol.events.filter(e => e.kind === "maturity" || e.kind === "lump").slice(0, 4);
      mats.forEach(e => {
        const y = Number(String(e.date || "").slice(0, 4));
        if (y >= thisYr) events.push({ yr: y, title: "Policy maturity", sub: fmtInr(e.amt, 1), color: PALETTE.teal });
      });
    }

    if (!events.length) return null;
    events.sort((a, b) => a.yr - b.yr);

    const W = Math.max(580, events.length * 98);
    const H = 200, PL = 48, PR = 48, midY = 100;
    const minY = events[0].yr, maxY = Math.max(minY + 1, events[events.length - 1].yr);
    const xOf = (yr, idx) => {
      if (events.length === 1) return W / 2;
      const linear = PL + ((yr - minY) / (maxY - minY)) * (W - PL - PR);
      const spaced = PL + (idx / (events.length - 1)) * (W - PL - PR);
      return linear * 0.45 + spaced * 0.55;
    };

    let svg = `<svg class="vw-svg" viewBox="0 0 ${W} ${H}" style="min-width:${Math.min(W, 560)}px" role="img" aria-label="Life milestones and policy payout timeline"><title>Life milestones and policy payouts</title>`;
    svg += `<line x1="${PL}" y1="${midY}" x2="${W - PR}" y2="${midY}" stroke="var(--vw-bd)" stroke-width="3" stroke-linecap="round"/>`;

    events.forEach((e, i) => {
      const x = xOf(e.yr, i);
      const above = i % 2 === 0;
      const stemY = above ? midY - 26 : midY + 26;
      const titleY = above ? midY - 46 : midY + 42;
      const subY = above ? midY - 32 : midY + 56;
      svg += `<line x1="${x.toFixed(1)}" y1="${midY}" x2="${x.toFixed(1)}" y2="${stemY}" stroke="${e.color}" stroke-width="1.5"/>`;
      svg += `<circle cx="${x.toFixed(1)}" cy="${midY}" r="7" fill="var(--vw-bg)" stroke="${e.color}" stroke-width="3"><title>${esc(e.title)} (${e.yr}) \u00b7 ${esc(e.sub)}</title></circle>`;
      svg += `<text x="${x.toFixed(1)}" y="${titleY}" text-anchor="middle" class="vw-lbl-txt">${esc(e.title)}</text>`;
      svg += `<text x="${x.toFixed(1)}" y="${subY}" text-anchor="middle" class="vw-axis-txt">${esc(e.yr)} \u00b7 ${esc(e.sub)}</text>`;
    });
    svg += `</svg>`;

    return {
      html: `<div class="vw-scroll-x">${svg}</div>`,
      insight: `Tracking <strong>${events.length} milestones</strong> from ${events[0].yr} through ${events[events.length - 1].yr}, linking family goals with scheduled policy maturities.`
    };
  }

  /* ---- Empty State Helper ---- */
  function emptyCard(msg, btnLabel, tab, sub) {
    return `<div class="vw-empty"><p>${esc(msg)}</p><button type="button" class="vw-btn" data-vw-go="${esc(tab)}" data-vw-sub="${esc(sub || "")}">${esc(btnLabel)}</button></div>`;
  }

  /* ---- Main Mount / Controller ---- */
  function mount(host, provider) {
    const P = provider || defaultProvider();
    const st = {
      clientId: P.activeId(),
      mode: "all",
      cmpA: 0,
      cmpB: 12,
      bucketMode: "today",
      cfWindow: "retire",
      selectedScen: null,
      max: false,
      customOpen: false,
      vis: loadVisible(),
      lastModel: null,
      lastFanMeta: null,
      lastCfData: null
    };

    function renderAll() {
      const m = buildModel(provider, st.clientId);
      st.lastModel = m;
      st.clientId = m.client.id;

      const hasRp = !!(m.rpSim && m.stress && m.base);
      const hasPort = !!(m.port && m.port.rows && m.port.rows.length > 1);
      const polSum = m.pol && m.pol.sum;
      const planEndAge = hasRp ? (m.base.age + m.base.planYears) : null;
      const baseRow = hasRp ? m.stress.rows[0] : null;
      const worstRow = hasRp ? m.stress.rows.reduce((a, b) => (b.survival < a.survival ? b : a)) : null;

      let statusText = "No plan", statusCls = "", statusSub = "Add retirement inputs";
      if (hasRp) {
        if (baseRow.never || baseRow.runsAtAge >= planEndAge) {
          statusText = worstRow.never || worstRow.runsAtAge >= planEndAge ? "On track" : "Tight margin";
          statusCls = worstRow.never || worstRow.runsAtAge >= planEndAge ? "is-ok" : "is-warn";
          statusSub = `${m.stress.summary.fullPlan}/14 scenarios fund to age ${planEndAge}`;
        } else {
          statusText = "Shortfall";
          statusCls = "is-risk";
          statusSub = `Base runs short at age ${Math.round(baseRow.runsAtAge)}`;
        }
      }

      const corpusVal = hasRp ? m.base.corpus : (hasPort ? m.port.rows[0].tot : null);
      const corpusSub = hasRp ? "Retirement plan corpus" : (hasPort ? "Current portfolio value" : "Add holdings or a plan");
      const runwayTxt = hasRp ? (baseRow.never ? `Age ${m.base.age + 70}+` : `Age ${Math.round(baseRow.runsAtAge)}`) : "\u2014";
      const runwaySub = hasRp ? `Target plan end: age ${planEndAge}` : "Needs saved plan";
      const worstTxt = hasRp ? (worstRow.never ? `Age ${m.base.age + 70}+` : `Age ${Math.round(worstRow.runsAtAge)}`) : "\u2014";
      const worstSub = hasRp ? shortScen(worstRow.name) : "Needs saved plan";
      const polTxt = polSum && polSum.count > 0 ? fmtInr((polSum.payLump || 0) + (polSum.payRegular || 0), 1) : "None";
      const polSub = polSum && polSum.count > 0 ? `${polSum.count} ${polSum.count === 1 ? "policy" : "policies"} tracked` : "No policies added yet";

      const fan = hasRp ? buildFanSvg(m, st) : null;
      const buckets = hasRp ? buildBuckets(m, st) : null;
      const cf = hasRp ? buildCashflowSvg(m, st) : null;
      const rank = hasRp ? buildStressRankSvg(m, st) : null;
      const comp = buildCompoundSvg(m);
      const tl = buildTimelineSvg(m);

      st.lastFanMeta = fan ? fan.meta : null;
      st.lastCfData = cf ? cf.barsData : null;

      const clientOpts = m.clients.map(c => `<option value="${esc(c.id)}"${c.id === m.client.id ? " selected" : ""}>${esc(c.name)}</option>`).join("");
      const scenOptsA = hasRp ? m.stress.rows.map((r, i) => `<option value="${i}"${i === st.cmpA ? " selected" : ""}>${esc(r.name)}</option>`).join("") : "";
      const scenOptsB = hasRp ? m.stress.rows.map((r, i) => `<option value="${i}"${i === st.cmpB ? " selected" : ""}>${esc(r.name)}</option>`).join("") : "";

      const customChecks = CARD_DEFS.map(([k, lbl]) =>
        `<label><input type="checkbox" data-vw-vis="${k}"${st.vis[k] ? " checked" : ""}><span>${esc(lbl)}</span></label>`
      ).join("");

      const card = (key, spanCls, title, meta, controls, bodyHtml, insight, extraCls) => `
        <section class="vw-card ${spanCls}${extraCls ? " " + extraCls : ""}" data-vw-card="${key}"${st.vis[key] ? "" : " hidden"}>
          <div class="vw-card-hd">
            <div class="vw-card-titles">
              <h3>${esc(title)}</h3>
              ${meta ? `<p class="vw-card-meta">${esc(meta)}</p>` : ""}
            </div>
            ${controls || ""}
          </div>
          <div class="vw-card-body">${bodyHtml}</div>
          <div class="vw-card-ft"><span>${insight}</span></div>
        </section>`;

      host.innerHTML = `<div class="vw-root${st.max ? " vw-max" : ""}" data-vw-root>
        <div class="vw-print-banner">
          <div>
            <h1>360\u00b0 Visual Wealth Report</h1>
            <p>Prepared for ${esc(m.client.name)} \u00b7 Generated ${esc(m.generatedOn)}</p>
          </div>
          <div class="vw-num" style="font-size:12px;color:#475569">${esc(statusText)} \u00b7 ${esc(corpusVal != null ? fmtInr(corpusVal, 2) : "\u2014")}</div>
        </div>

        <header class="vw-head">
          <div class="vw-head-top">
            <div class="vw-title-wrap ap-brand">
              <div class="ap-brand-mark">${IC.brand}</div>
              <div class="ap-brand-txt">
                <h2>360\u00b0 Visual Wealth Report</h2>
                <p class="vw-sub">Unified executive view for ${esc(m.client.name)} \u00b7 ${esc(m.generatedOn)} \u00b7 Live projections from saved plans</p>
              </div>
            </div>
            <div class="vw-actions ap-head-acts">
              <div class="vw-custom-wrap">
                <button type="button" class="vw-btn vw-btn-icon ap-hbtn ap-hbtn-sq" data-vw-ctl="custom" aria-expanded="${st.customOpen}" aria-controls="vw-pop" title="Customize charts" aria-label="Customize charts">${IC.tune}</button>
                <div class="vw-pop" id="vw-pop" data-vw-pop${st.customOpen ? "" : " hidden"}>
                  <div class="vw-pop-hd"><span>Visible charts</span><button type="button" class="vw-link-btn" data-vw-ctl="vis-all">Show all</button></div>
                  ${customChecks}
                </div>
              </div>
              <button type="button" class="vw-btn vw-btn-icon ap-hbtn ap-hbtn-sq" data-vw-ctl="max" aria-pressed="${st.max}" title="${st.max ? "Restore report" : "Maximize / Restore report"}" aria-label="${st.max ? "Restore report" : "Maximize / Restore report"}">${st.max ? IC.min : IC.max}</button>
              <button type="button" class="vw-btn vw-btn-icon ap-hbtn ap-hbtn-sq" data-vw-ctl="pdf" title="Print / Export PDF" aria-label="Print / Export PDF">${IC.pdf}</button>
            </div>
          </div>

          <div class="vw-toolbar">
            <div class="vw-tb-left">
              <label class="vw-field" for="vw-client">Client
                <select id="vw-client" class="vw-select" data-vw-client>${clientOpts}</select>
              </label>
              <div class="vw-seg" role="group" aria-label="Scenario view">
                <button type="button" data-vw-mode="all" aria-pressed="${st.mode === "all"}">All 14 scenarios</button>
                <button type="button" data-vw-mode="base" aria-pressed="${st.mode === "base"}">Base case</button>
                <button type="button" data-vw-mode="compare" aria-pressed="${st.mode === "compare"}">Compare</button>
              </div>
            </div>
            <div class="vw-tb-right">
              ${st.selectedScen != null ? `<button type="button" class="vw-link-btn" data-vw-ctl="clear-sel">Clear highlight</button>` : ""}
            </div>
          </div>

          ${hasRp ? `<div class="vw-compare-row"${st.mode === "compare" ? "" : " hidden"}>
            <label class="vw-field" for="vw-cmp-a">Scenario A <select id="vw-cmp-a" class="vw-select" data-vw-cmp="a">${scenOptsA}</select></label>
            <label class="vw-field" for="vw-cmp-b">Scenario B <select id="vw-cmp-b" class="vw-select" data-vw-cmp="b">${scenOptsB}</select></label>
          </div>` : ""}
        </header>

        <section class="vw-kpis" aria-label="Executive plan summary">
          <div class="vw-kpi"><span class="vw-kpi-lbl">Plan status</span><span class="vw-kpi-val ${statusCls}">${esc(statusText)}</span><span class="vw-kpi-note">${esc(statusSub)}</span></div>
          <div class="vw-kpi"><span class="vw-kpi-lbl">Net corpus</span><span class="vw-kpi-val vw-num">${esc(corpusVal != null ? fmtInr(corpusVal, 2) : "\u2014")}</span><span class="vw-kpi-note">${esc(corpusSub)}</span></div>
          <div class="vw-kpi"><span class="vw-kpi-lbl">Base runway</span><span class="vw-kpi-val vw-num">${esc(runwayTxt)}</span><span class="vw-kpi-note">${esc(runwaySub)}</span></div>
          <div class="vw-kpi"><span class="vw-kpi-lbl">Worst-case survival</span><span class="vw-kpi-val vw-num ${hasRp && worstRow.runsAtAge != null && worstRow.runsAtAge < planEndAge ? "is-risk" : ""}">${esc(worstTxt)}</span><span class="vw-kpi-note">${esc(worstSub)}</span></div>
          <div class="vw-kpi"><span class="vw-kpi-lbl">Policy payouts</span><span class="vw-kpi-val vw-num">${esc(polTxt)}</span><span class="vw-kpi-note">${esc(polSub)}</span></div>
        </section>

        <div class="vw-grid">
          ${card("fan", "vw-span-8", "Multi-scenario corpus projection", "Balance trajectory by age across market and inflation regimes", "",
            fan ? fan.html : emptyCard("Save a Retirement Plan to unlock the multi-scenario corpus fan chart across all 14 stress conditions.", "Open Retirement Planner", "Retirement planner", "status"),
            fan ? fan.insight : "Waiting for a saved retirement plan.")}

          ${card("buckets", "vw-span-4", "Money buckets allocation", "Purpose-based split across living, reserve, kids & growth",
            `<div class="vw-mini-seg" role="group" aria-label="Bucket snapshot"><button type="button" data-vw-bucket="today" aria-pressed="${st.bucketMode === "today"}">Today</button><button type="button" data-vw-bucket="retire" aria-pressed="${st.bucketMode === "retire"}">At retire</button></div>`,
            buckets ? buckets.html : emptyCard("Complete Money Buckets in your Retirement Plan to see your allocation ring.", "Edit Retirement Plan", "Retirement planner", "status"),
            buckets ? buckets.insight : "Each rupee assigned to a clear purpose.")}

          ${card("stress", "vw-span-6", "14-scenario stress test ranking", "Ranked by corpus survival age against your target plan end", "",
            rank ? rank.html : emptyCard("Add a Retirement Plan to rank all 14 market, inflation, and expense shock scenarios.", "Open Stress Test", "Stress Test"),
            rank ? rank.insight : "Click bars to cross-highlight the projection chart.")}

          ${card("cashflow", "vw-span-6", "Annual cashflow bridge", "Inflows above zero vs outflows below zero with net cashflow line",
            `<div class="vw-mini-seg" role="group" aria-label="Cashflow window"><button type="button" data-vw-cf="first15" aria-pressed="${st.cfWindow === "first15"}">15 yrs</button><button type="button" data-vw-cf="retire" aria-pressed="${st.cfWindow === "retire"}">Retire</button><button type="button" data-vw-cf="all" aria-pressed="${st.cfWindow === "all"}">Full</button></div>`,
            cf ? cf.html : emptyCard("Save a Retirement Plan to inspect annual income, household expenses, college fees, and weddings.", "Open Retirement Planner", "Retirement planner", "status"),
            cf ? cf.insight : "Highlights high-outflow years before they arrive.", "vw-page-break")}

          ${card("compound", "vw-span-6", "Wealth compounding growth", comp ? comp.sub : "Principal, contributions, and compounding return over time", "",
            comp ? comp.html : emptyCard("Add holdings in Goal Planner or save a Retirement Plan to visualize compounding.", "Open Holdings", "Holdings"),
            comp ? comp.insight : "Shows how time multiplies invested capital.")}

          ${card("timeline", "vw-span-6", "Life milestones & policy payouts", "Key family events aligned with scheduled insurance maturities", "",
            tl ? tl.html : emptyCard("Add family goals or insurance policies to see your chronological wealth timeline.", "Open Policies", "Policies"),
            tl ? tl.insight : "Connects life events directly to cash readiness.")}
        </div>

        <p class="vw-disc">Figures reflect your current saved inputs and assumed rates of return and inflation. Projections are illustrative planning estimates, not guarantees.</p>
        <div class="vw-print-foot">Vriddhi \u00b7 360\u00b0 Visual Wealth Report \u00b7 ${esc(m.client.name)} \u00b7 ${esc(m.generatedOn)} \u00b7 Illustrative estimates based on user-entered assumptions.</div>
      </div>`;
    }

    function printReport() {
      const rootEl = host.querySelector("[data-vw-root]");
      if (!rootEl || typeof document === "undefined") return;
      let pa = document.getElementById("vw-print-area");
      if (!pa) {
        pa = document.createElement("div");
        pa.id = "vw-print-area";
        pa.style.display = "none";
        document.body.appendChild(pa);
      }
      pa.innerHTML = "";
      const printClone = rootEl.cloneNode(true);
      if (printClone.classList) printClone.classList.remove("vw-max");
      pa.appendChild(printClone);
      document.documentElement.classList.add("vw-printing");
      const cleanup = () => {
        document.documentElement.classList.remove("vw-printing");
        if (pa) pa.innerHTML = "";
        if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("afterprint", cleanup);
      };
      if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("afterprint", cleanup);
      try { if (typeof window !== "undefined" && window.print) window.print(); } catch (e) { cleanup(); }
      setTimeout(cleanup, 1200);
    }

    function onClick(e) {
      const t = e.target;
      const goBtn = t.closest && t.closest("[data-vw-go]");
      if (goBtn) {
        P.go(goBtn.getAttribute("data-vw-go"), goBtn.getAttribute("data-vw-sub"));
        return;
      }
      const modeBtn = t.closest && t.closest("[data-vw-mode]");
      if (modeBtn) {
        st.mode = modeBtn.getAttribute("data-vw-mode");
        st.customOpen = false;
        renderAll();
        return;
      }
      const bucketBtn = t.closest && t.closest("[data-vw-bucket]");
      if (bucketBtn) {
        st.bucketMode = bucketBtn.getAttribute("data-vw-bucket");
        renderAll();
        return;
      }
      const cfBtn = t.closest && t.closest("[data-vw-cf]");
      if (cfBtn) {
        st.cfWindow = cfBtn.getAttribute("data-vw-cf");
        renderAll();
        return;
      }
      const scenEl = t.closest && t.closest("[data-vw-scen]");
      if (scenEl) {
        const idx = Number(scenEl.getAttribute("data-vw-scen"));
        st.selectedScen = st.selectedScen === idx ? null : idx;
        if (st.selectedScen != null && st.mode === "base") st.mode = "all";
        renderAll();
        return;
      }
      const ctl = t.closest && t.closest("[data-vw-ctl]");
      if (ctl) {
        const act = ctl.getAttribute("data-vw-ctl");
        if (act === "custom") { st.customOpen = !st.customOpen; renderAll(); }
        else if (act === "vis-all") {
          CARD_DEFS.forEach(([k]) => { st.vis[k] = true; });
          saveVisible(st.vis);
          renderAll();
        } else if (act === "max") {
          st.max = !st.max;
          st.customOpen = false;
          renderAll();
        } else if (act === "pdf") {
          st.customOpen = false;
          printReport();
        } else if (act === "clear-sel") {
          st.selectedScen = null;
          renderAll();
        }
        return;
      }
      if (st.customOpen && !(t.closest && t.closest("[data-vw-pop]"))) {
        st.customOpen = false;
        const pop = host.querySelector("[data-vw-pop]");
        if (pop) pop.hidden = true;
      }
    }

    function onChange(e) {
      const t = e.target;
      if (t.matches && t.matches("[data-vw-client]")) {
        st.clientId = t.value;
        st.selectedScen = null;
        renderAll();
      } else if (t.matches && t.matches("[data-vw-cmp]")) {
        const which = t.getAttribute("data-vw-cmp");
        if (which === "a") st.cmpA = Number(t.value);
        else st.cmpB = Number(t.value);
        renderAll();
      } else if (t.matches && t.matches("[data-vw-vis]")) {
        const key = t.getAttribute("data-vw-vis");
        st.vis[key] = !!t.checked;
        saveVisible(st.vis);
        const cardEl = host.querySelector(`[data-vw-card="${key}"]`);
        if (cardEl) cardEl.hidden = !st.vis[key];
      }
    }

    function onPointerMove(e) {
      const fanHit = e.target && e.target.closest && e.target.closest("[data-vw-fan-hit]");
      if (fanHit && st.lastFanMeta) {
        onPointerLeave();
        const meta = st.lastFanMeta;
        const svg = fanHit.ownerSVGElement;
        const wrap = svg && svg.parentElement;
        const tip = wrap && wrap.querySelector("[data-vw-tip]");
        const xh = svg && svg.querySelector("[data-vw-xhair]");
        if (!svg || !wrap || !tip) return;
        const rect = svg.getBoundingClientRect();
        const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * meta.W;
        const iw = meta.W - meta.PL - meta.PR;
        const frac = Math.max(0, Math.min(1, (relX - meta.PL) / Math.max(1, iw)));
        const idx = Math.round(frac * (meta.maxHorizon - 1));
        const age = meta.age0 + 1 + idx;
        if (xh) {
          const sx = meta.PL + (meta.maxHorizon <= 1 ? 0 : (idx / (meta.maxHorizon - 1)) * iw);
          xh.setAttribute("x1", sx.toFixed(1));
          xh.setAttribute("x2", sx.toFixed(1));
          xh.setAttribute("visibility", "visible");
        }
        tip.innerHTML = `<div class="vw-tip-hd">Age ${age}</div>` + meta.seriesList.map(s =>
          `<div class="vw-tip-row"><span class="vw-tip-k"><i class="vw-swatch vw-swatch-line" style="background:${s.color}"></i>${esc(s.label)}</span><span class="vw-tip-v">${esc(fmtInr(s.vals[idx], 2))}</span></div>`
        ).join("");
        tip.hidden = false;
        const leftPct = Math.min(Math.max(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100, 12), 68);
        tip.style.left = leftPct.toFixed(1) + "%";
        tip.style.top = "10px";
        return;
      }

      const cfHit = e.target && e.target.closest && e.target.closest("[data-vw-cf-idx]");
      if (cfHit && st.lastCfData) {
        onPointerLeave();
        const idx = Number(cfHit.getAttribute("data-vw-cf-idx"));
        const d = st.lastCfData[idx];
        const svg = cfHit.ownerSVGElement;
        const wrap = svg && svg.parentElement;
        const tip = wrap && wrap.querySelector("[data-vw-tip]");
        if (!d || !svg || !tip) return;
        tip.innerHTML = `<div class="vw-tip-hd">Age ${d.age} (${d.calYr})</div>` +
          `<div class="vw-tip-row"><span class="vw-tip-k">Inflows</span><span class="vw-tip-v">${esc(fmtInr(d.totalIn, 1))}</span></div>` +
          `<div class="vw-tip-row"><span class="vw-tip-k">Household</span><span class="vw-tip-v">${esc(fmtInr(d.house, 1))}</span></div>` +
          (d.kids > 0 ? `<div class="vw-tip-row"><span class="vw-tip-k">Kids\u2019 goals</span><span class="vw-tip-v">${esc(fmtInr(d.kids, 1))}</span></div>` : "") +
          `<div class="vw-tip-row"><span class="vw-tip-k">Net</span><span class="vw-tip-v">${esc(fmtInr(d.net, 1))}</span></div>`;
        tip.hidden = false;
        const rect = svg.getBoundingClientRect();
        const leftPct = Math.min(Math.max(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100, 10), 64);
        tip.style.left = leftPct.toFixed(1) + "%";
        tip.style.top = "8px";
        return;
      }

      onPointerLeave();
    }

    function onPointerLeave() {
      const tips = host.querySelectorAll("[data-vw-tip]");
      for (let i = 0; i < tips.length; i++) tips[i].hidden = true;
      const xh = host.querySelector("[data-vw-xhair]");
      if (xh) xh.setAttribute("visibility", "hidden");
    }

    function onKeydown(e) {
      if (e.key === "Escape") {
        if (st.customOpen) { st.customOpen = false; renderAll(); }
        else if (st.max) { st.max = false; renderAll(); }
        return;
      }
      const scenEl = e.target && e.target.closest && e.target.closest("[data-vw-scen]");
      if (scenEl && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        scenEl.click();
      }
    }

    host.addEventListener("click", onClick);
    host.addEventListener("change", onChange);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);
    host.addEventListener("keydown", onKeydown);

    renderAll();
    return {
      refresh: renderAll,
      state: st,
      destroy() {
        host.removeEventListener("click", onClick);
        host.removeEventListener("change", onChange);
        host.removeEventListener("pointermove", onPointerMove);
        host.removeEventListener("pointerleave", onPointerLeave);
        host.removeEventListener("keydown", onKeydown);
      }
    };
  }

  /* Register top-level module in Vriddhi */
  root.VRMODULES = (root.VRMODULES || []).concat([{
    tab: TAB_NAME,
    label: "Visual Report",
    bar: function () { return ""; },
    page: function () { return '<div class="vw-page"><div class="vw-host" data-vw-host></div></div>'; },
    nav: function () {
      return (root.StressTestUI && typeof root.StressTestUI.bottomNavHtml === "function")
        ? root.StressTestUI.bottomNavHtml("visual", false)
        : "";
    }
  }]);

  function fill() {
    if (typeof document === "undefined") return;
    const h = document.querySelector("[data-vw-host]");
    if (h && !h.firstChild) mount(h);
  }

  if (typeof document !== "undefined" && typeof MutationObserver !== "undefined") {
    const mRoot = document.getElementById("m");
    if (mRoot) new MutationObserver(fill).observe(mRoot, { childList: true });
    else new MutationObserver(fill).observe(document.documentElement, { childList: true, subtree: true });
  }

  root.VisualWealthReport = {
    mount,
    buildModel,
    fmtInr,
    open: function () {
      if (typeof UI !== "undefined" && typeof render === "function") {
        UI.tab = TAB_NAME;
        render();
        if (typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, 0);
      }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

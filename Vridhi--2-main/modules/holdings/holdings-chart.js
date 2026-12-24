/* Vriddhi — Unified pure-SVG multi-metric Holdings Chart
   Encodes every required field of the Goal Planner -> Holdings -> View Holding table
   in one interactive SVG without external charting libraries.
   Renders a 960px single-row layout on desktop (>768px) and a true fit-to-width
   stacked layout on mobile (<=768px) with zero horizontal clipping. */
(function () {
  "use strict";

  const MOBILE_BP = 768;

  // Desktop (>768px) geometry
  const W = 960;
  const PAD_X = 16;
  const LABEL_W = 212;
  const BAR_X = PAD_X + LABEL_W + 10; // 238
  const BAR_W = 432;                  // 238..670
  const VAL_X = BAR_X + BAR_W + 14;   // 684
  const VAL_W = 166;                  // 684..850
  const ROI_X = VAL_X + VAL_W + 12;   // 862
  const ROI_W = W - PAD_X - ROI_X;    // 82

  const HEAD_H = 30;
  const GRP_H = 36;
  const ROW_H = 58;
  const FOOT_H = 52;
  const BOT_PAD = 12;

  // Mobile (<=768px) fit-to-width geometry
  const MW = 360;
  const MPAD = 10;
  const MBAR_X = MPAD + 8;            // 18
  const MBAR_W = MW - MBAR_X - MPAD - 6; // 326
  const MHEAD_H = 22;
  const MGRP_H = 36;
  const MROW_H = 88;
  const MFOOT_H = 72;
  const MBOT_PAD = 10;

  let lastCtx = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function trunc(s, n) {
    const t = String(s == null ? "" : s).trim();
    return t.length > n ? t.slice(0, Math.max(1, n - 1)).trimEnd() + "\u2026" : t;
  }

  function compactInr(v) {
    const n = Number(v) || 0;
    const neg = n < 0 ? "-" : "";
    const a = Math.abs(n);
    if (a >= 1e7) return neg + "\u20b9" + (a / 1e7).toFixed(a >= 1e8 ? 1 : 2).replace(/\.00$/, "") + " Cr";
    if (a >= 1e5) return neg + "\u20b9" + (a / 1e5).toFixed(a >= 1e6 ? 1 : 2).replace(/\.00$/, "") + " L";
    if (a >= 1e3) return neg + "\u20b9" + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, "") + " K";
    return neg + "\u20b9" + Math.round(a);
  }

  function fmtDate(val) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(val || ""));
    if (!m) return "";
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (isNaN(d.getTime())) return "";
    try {
      return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    } catch (e) {
      return m[1] + "-" + m[2] + "-" + m[3];
    }
  }

  function niceMax(v) {
    const n = Number(v) || 0;
    if (n <= 0) return 100;
    const exp = Math.pow(10, Math.floor(Math.log10(n)));
    const f = n / exp;
    const m = f <= 1 ? 1 : f <= 1.25 ? 1.25 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10;
    return m * exp;
  }

  function roiBand(retPct) {
    if (retPct >= 10) return "hi";
    if (retPct >= 7) return "mid";
    return "lo";
  }

  function isMobileViewport(ctx) {
    if (ctx && typeof ctx.mobile === "boolean") return ctx.mobile;
    if (typeof window !== "undefined") {
      if (typeof window.matchMedia === "function") {
        try { return !!window.matchMedia("(max-width: " + MOBILE_BP + "px)").matches; } catch (e) { /* fall through */ }
      }
      if (typeof window.innerWidth === "number" && window.innerWidth > 0) {
        return window.innerWidth <= MOBILE_BP;
      }
    }
    return false;
  }

  function buildData(ctx) {
    const L = (ctx && ctx.L) || [];
    const S = (ctx && ctx.S) || {};
    const D = ctx && ctx.D;
    const UI = (ctx && ctx.UI) || {};
    const totCur = Number(ctx && ctx.totCur) || 0;
    const totYrAdd = Number(ctx && ctx.totYrAdd) || 0;
    const totMoAdd = Number(ctx && ctx.totMoAdd) || 0;
    const totAdd = Number(ctx && ctx.totAdd) || 0;
    const colOf = (ctx && typeof ctx.colOf === "function") ? ctx.colOf : function () { return "#64748b"; };
    const f = (ctx && typeof ctx.f === "function") ? ctx.f : compactInr;
    const ayT0 = (ctx && typeof ctx.ayT0 === "function") ? ctx.ayT0 : function () { return ""; };
    const matT = (ctx && typeof ctx.matT === "function") ? ctx.matT : function () { return ""; };
    const mwT = (ctx && typeof ctx.mwT === "function") ? ctx.mwT : function () { return ""; };
    const scale = ctx && ctx.scale === "fv" ? "fv" : "cur";
    const grouped = UI.g !== false;
    const collapsed = UI.gc || {};

    const retAge = S.ret || "";
    const retYr = (D && D.rows && D.hi != null && D.rows[D.hi]) ? D.rows[D.hi].year : "";

    let maxCur = 0;
    let maxFv = 0;
    let maxAdd = 0;
    let totFv = 0;
    let wRetNum = 0;

    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      const cur = Number(o.cur) || 0;
      const fv = Number(o.fv) || 0;
      const yrAnn = o.x.type ? 0 : (Number(o.x.add) || 0) + (Number(o.x.madd) || 0) * 12;
      if (cur > maxCur) maxCur = cur;
      if (fv > maxFv) maxFv = fv;
      if (yrAnn > maxAdd) maxAdd = yrAnn;
      totFv += fv;
      wRetNum += cur * (Number(o.x.ret) || 0);
    }

    const rawMax = scale === "fv" ? Math.max(maxCur, maxFv) : maxCur;
    const axisMax = niceMax(rawMax || 1);
    const addMax = Math.max(maxAdd, 1);
    const avgRetPct = totCur > 0 ? (wRetNum / totCur) * 100 : 0;

    const items = [];
    if (grouped) {
      const gs = [];
      const ix = Object.create(null);
      for (let i = 0; i < L.length; i++) {
        const o = L[i];
        const cat = o.x.cat || "Other";
        if (!(cat in ix)) {
          ix[cat] = gs.length;
          gs.push({ c: cat, a: [], cur: 0, add: 0, fv: 0 });
        }
        const g = gs[ix[cat]];
        g.a.push(o);
        g.cur += Number(o.cur) || 0;
        g.add += o.x.type ? 0 : (Number(o.x.add) || 0) + (Number(o.x.madd) || 0) * 12;
        g.fv += Number(o.fv) || 0;
      }
      gs.sort(function (a, b) { return b.cur - a.cur; });
      for (let gi = 0; gi < gs.length; gi++) {
        const g = gs[gi];
        const cl = !!collapsed[g.c];
        items.push({ kind: "grp", g: g, cl: cl });
        if (!cl) {
          for (let j = 0; j < g.a.length; j++) items.push({ kind: "row", o: g.a[j] });
        }
      }
    } else {
      for (let i = 0; i < L.length; i++) items.push({ kind: "row", o: L[i] });
    }

    return {
      L, totCur, totYrAdd, totMoAdd, totAdd, totFv, avgRetPct,
      colOf, f, ayT0, matT, mwT, scale, grouped,
      retAge, retYr, axisMax, addMax, items
    };
  }

  function rowMeta(d, o) {
    const x = o.x;
    const col = d.colOf(x.cat || "Other");
    const cur = Math.max(0, Number(o.cur) || 0);
    const fv = Math.max(0, Number(o.fv) || 0);
    const addYr = x.type ? 0 : (Number(x.add) || 0);
    const addMo = x.type ? 0 : (Number(x.madd) || 0);
    const yrAnn = addYr + addMo * 12;
    const sharePct = d.totCur > 0 ? (cur / d.totCur) * 100 : 0;
    const retPct = (Number(x.ret) || 0) * 100;
    const schedRaw = String(d.ayT0(x, " \u00b7 ", false) || "No additions");
    const matRaw = x.mat ? String(d.matT(x, "") || ("Matures " + x.mat)).trim() : "";
    const noteCnt = (x.comments && x.comments.length) ? x.comments.length : 0;
    const addedTxt = fmtDate(x.ca);
    const mwTxt = d.mwT(x) || "";
    const band = roiBand(retPct);

    const tipPayload = JSON.stringify({
      name: String(x.name || ""),
      cat: String(x.cat || "Other"),
      col: col,
      auto: !!x.type,
      cur: d.f(cur),
      share: sharePct.toFixed(1) + "%",
      fv: d.f(fv),
      retMeta: (d.retAge || d.retYr) ? ("Age " + d.retAge + (d.retYr ? " \u00b7 " + d.retYr : "")) : "",
      yrAnn: d.f(yrAnn),
      addYr: d.f(addYr),
      addMo: addMo > 0 ? d.f(addMo) : "",
      mw: mwTxt,
      sched: schedRaw,
      mat: matRaw,
      roi: retPct.toFixed(2) + "% p.a.",
      notes: noteCnt,
      added: addedTxt
    });

    const aria = x.name + ", " + (x.cat || "Other") + ", current value " + d.f(cur) + ", share " + sharePct.toFixed(1) + " percent, yearly contribution " + d.f(yrAnn) + ", ROI " + retPct.toFixed(2) + " percent";

    return { x, col, cur, fv, addYr, addMo, yrAnn, sharePct, retPct, schedRaw, matRaw, noteCnt, addedTxt, mwTxt, band, tipPayload, aria };
  }

  function renderDesktopSvg(d) {
    let y = HEAD_H;
    for (let i = 0; i < d.items.length; i++) {
      d.items[i].y = y;
      y += d.items[i].kind === "grp" ? GRP_H : ROW_H;
    }
    const footY = y + 4;
    const totalH = footY + FOOT_H + BOT_PAD;
    const parts = [];

    parts.push('<g class="hch-axis" aria-hidden="true">');
    parts.push(`<text class="hch-col-h" x="${PAD_X}" y="18">HOLDING &amp; SCHEDULE</text>`);
    const ticks = [0, 0.25, 0.5, 0.75, 1];
    for (let t = 0; t < ticks.length; t++) {
      const frac = ticks[t];
      const tx = BAR_X + frac * BAR_W;
      const anchor = t === 0 ? "start" : t === ticks.length - 1 ? "end" : "middle";
      const lbl = t === 0 ? "\u20b90" : compactInr(d.axisMax * frac);
      parts.push(`<line class="hch-grid${t === 0 ? " is-zero" : ""}" x1="${tx.toFixed(1)}" y1="${HEAD_H}" x2="${tx.toFixed(1)}" y2="${footY}"/>`);
      parts.push(`<text class="hch-tick" x="${tx.toFixed(1)}" y="18" text-anchor="${anchor}">${esc(lbl)}</text>`);
    }
    parts.push(`<text class="hch-col-h" x="${VAL_X + VAL_W}" y="18" text-anchor="end">VALUE \u00b7 SHARE</text>`);
    parts.push(`<text class="hch-col-h" x="${ROI_X + ROI_W / 2}" y="18" text-anchor="middle">ROI P.A.</text>`);
    parts.push(`<line class="hch-rule" x1="${PAD_X}" y1="${HEAD_H}" x2="${W - PAD_X}" y2="${HEAD_H}"/>`);
    parts.push("</g>");

    for (let i = 0; i < d.items.length; i++) {
      const it = d.items[i];
      if (it.kind === "grp") {
        const g = it.g;
        const gy = it.y;
        const col = d.colOf(g.c);
        const pct = d.totCur > 0 ? (g.cur / d.totCur) * 100 : 0;
        const n = g.a.length;
        const chev = it.cl ? "M6 4l4 4-4 4" : "M4 6l4 4 4-4";
        parts.push(
          `<g class="hch-grp" data-gh="${esc(g.c)}" role="button" tabindex="0" aria-expanded="${!it.cl}" aria-label="${esc((it.cl ? "Expand " : "Collapse ") + g.c + ", " + n + " holding" + (n === 1 ? "" : "s") + ", " + d.f(g.cur))}">` +
            `<rect class="hch-grp-bg" x="${PAD_X}" y="${gy + 2}" width="${W - PAD_X * 2}" height="${GRP_H - 4}" rx="7"/>` +
            `<rect x="${PAD_X}" y="${gy + 6}" width="3.5" height="${GRP_H - 12}" rx="2" fill="${esc(col)}"/>` +
            `<path class="hch-chev" d="${chev}" transform="translate(${PAD_X + 10}, ${gy + 10})" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>` +
            `<text class="hch-grp-nm" x="${PAD_X + 32}" y="${gy + 22}">${esc(trunc(g.c, 26))}</text>` +
            `<text class="hch-grp-cnt" x="${BAR_X}" y="${gy + 22}">${n} holding${n === 1 ? "" : "s"} \u00b7 ${pct.toFixed(1)}%</text>` +
            `<text class="hch-grp-val" x="${VAL_X + VAL_W}" y="${gy + 22}" text-anchor="end">${esc(compactInr(g.cur))}${g.add > 0 ? "  \u00b7  +" + esc(compactInr(g.add)) + "/yr" : ""}</text>` +
          `</g>`
        );
        continue;
      }

      const m = rowMeta(d, it.o);
      const ry = it.y;
      const curW = d.axisMax > 0 ? Math.max(m.cur > 0 ? 3 : 0, Math.min(BAR_W, (m.cur / d.axisMax) * BAR_W)) : 0;
      const fvW = (d.scale === "fv" && d.axisMax > 0) ? Math.max(m.fv > 0 ? 3 : 0, Math.min(BAR_W, (m.fv / d.axisMax) * BAR_W)) : 0;
      const addW = (m.yrAnn > 0 && d.addMax > 0) ? Math.max(3, Math.min(BAR_W, (m.yrAnn / d.addMax) * BAR_W)) : 0;

      const subParts = [];
      if (!d.grouped && m.x.cat) subParts.push(m.x.cat);
      if (m.x.type) subParts.push("Automatic");
      else subParts.push(m.schedRaw);
      if (m.matRaw) subParts.push(m.matRaw);
      const subTxt = trunc(subParts.join(" \u00b7 "), 36);

      const metaParts = [];
      if (m.yrAnn > 0) metaParts.push("+" + compactInr(m.yrAnn) + "/yr");
      else metaParts.push(m.x.type ? "Auto" : "No add.");
      if (m.fv > 0) metaParts.push("Ret " + compactInr(m.fv));

      const matMarkX = (d.scale === "fv" && fvW > 0) ? (BAR_X + fvW) : (BAR_X + curW);
      const barY = ry + 13;
      const contribY = ry + 36;
      const rowMid = ry + ROW_H / 2;

      parts.push(
        `<g class="hch-row" data-holding-view="${esc(String(m.x.id))}" data-hch-tip="${esc(m.tipPayload)}" role="button" tabindex="0" aria-label="${esc(m.aria)}">` +
          `<rect class="hch-row-bg" x="${PAD_X}" y="${ry + 1}" width="${W - PAD_X * 2}" height="${ROW_H - 2}" rx="8"/>` +
          `<rect x="${PAD_X + 2}" y="${ry + 13}" width="3" height="${ROW_H - 26}" rx="1.5" fill="${esc(m.col)}" opacity="0.88"/>` +
          `<text class="hch-nm" x="${PAD_X + 12}" y="${ry + 25}">${esc(trunc(m.x.name, 26))}</text>` +
          (m.noteCnt > 0
            ? `<circle class="hch-note-dot" cx="${PAD_X + 14}" cy="${ry + 40}" r="2.5"/><text class="hch-sub" x="${PAD_X + 21}" y="${ry + 43}">${esc(trunc(m.noteCnt + " note" + (m.noteCnt === 1 ? "" : "s") + " \u00b7 " + subTxt, 33))}</text>`
            : `<text class="hch-sub" x="${PAD_X + 12}" y="${ry + 43}">${esc(subTxt)}</text>`) +
          `<rect class="hch-track" x="${BAR_X}" y="${barY}" width="${BAR_W}" height="17" rx="4"/>` +
          (d.scale === "fv" && fvW > 0 ? `<rect class="hch-bar-fv" x="${BAR_X}" y="${barY}" width="${fvW.toFixed(1)}" height="17" rx="4" fill="${esc(m.col)}"/>` : "") +
          (curW > 0 ? `<rect class="hch-bar-cur" x="${BAR_X}" y="${barY}" width="${curW.toFixed(1)}" height="17" rx="4" fill="${esc(m.col)}"/>` : "") +
          (m.matRaw ? `<line class="hch-mat-tick" x1="${Math.min(BAR_X + BAR_W, Math.max(BAR_X + 2, matMarkX)).toFixed(1)}" y1="${barY - 2}" x2="${Math.min(BAR_X + BAR_W, Math.max(BAR_X + 2, matMarkX)).toFixed(1)}" y2="${barY + 19}"/>` : "") +
          `<rect class="hch-ctrack${m.yrAnn > 0 ? "" : " is-empty"}" x="${BAR_X}" y="${contribY}" width="${BAR_W}" height="5" rx="2.5"/>` +
          (addW > 0 ? `<rect class="hch-bar-add" x="${BAR_X}" y="${contribY}" width="${addW.toFixed(1)}" height="5" rx="2.5" fill="${esc(m.col)}"/>` : "") +
          `<text class="hch-val" x="${VAL_X + VAL_W}" y="${ry + 25}" text-anchor="end">${esc(compactInr(m.cur))} <tspan class="hch-pct">\u00b7 ${m.sharePct.toFixed(1)}%</tspan></text>` +
          `<text class="hch-meta" x="${VAL_X + VAL_W}" y="${ry + 42}" text-anchor="end">${esc(metaParts.join(" \u00b7 "))}</text>` +
          `<rect class="hch-roi-bg is-${m.band}" x="${ROI_X + 6}" y="${rowMid - 12}" width="${ROI_W - 12}" height="24" rx="12"/>` +
          `<text class="hch-roi-txt is-${m.band}" x="${ROI_X + ROI_W / 2}" y="${rowMid + 4}" text-anchor="middle">${m.retPct.toFixed(2)}%</text>` +
          `<line class="hch-sep" x1="${PAD_X + 10}" y1="${ry + ROW_H}" x2="${W - PAD_X}" y2="${ry + ROW_H}"/>` +
        `</g>`
      );
    }

    parts.push('<g class="hch-foot">');
    parts.push(`<line class="hch-drule" x1="${PAD_X}" y1="${footY}" x2="${W - PAD_X}" y2="${footY}"/>`);
    parts.push(`<rect class="hch-foot-bg" x="${PAD_X}" y="${footY + 2}" width="${W - PAD_X * 2}" height="${FOOT_H - 6}" rx="8"/>`);
    parts.push(`<text class="hch-foot-t" x="${PAD_X + 12}" y="${footY + 24}">Total (${d.L.length} Active Holding${d.L.length === 1 ? "" : "s"})</text>`);
    parts.push(`<text class="hch-foot-sub" x="${PAD_X + 12}" y="${footY + 40}">Yearly: ${esc(compactInr(d.totYrAdd))} \u00b7 Monthly: ${esc(compactInr(d.totMoAdd))} \u00d7 12</text>`);
    parts.push(`<text class="hch-foot-sub" x="${BAR_X}" y="${footY + 31}">Total yearly contribution: ${esc(d.f(d.totAdd))}${d.totFv > 0 ? "  \u00b7  Est. at retirement: " + esc(compactInr(d.totFv)) : ""}</text>`);
    parts.push(`<text class="hch-foot-val" x="${VAL_X + VAL_W}" y="${footY + 26}" text-anchor="end">${esc(d.f(d.totCur))}</text>`);
    parts.push(`<text class="hch-foot-sub" x="${VAL_X + VAL_W}" y="${footY + 41}" text-anchor="end">100.0% of portfolio</text>`);
    parts.push(`<rect class="hch-roi-bg is-avg" x="${ROI_X + 6}" y="${footY + 13}" width="${ROI_W - 12}" height="24" rx="12"/>`);
    parts.push(`<text class="hch-roi-txt is-avg" x="${ROI_X + ROI_W / 2}" y="${footY + 29}" text-anchor="middle">${d.avgRetPct.toFixed(2)}%</text>`);
    parts.push(`<line class="hch-drule" x1="${PAD_X}" y1="${footY + FOOT_H - 4}" x2="${W - PAD_X}" y2="${footY + FOOT_H - 4}"/>`);
    parts.push(`<line class="hch-drule" x1="${PAD_X}" y1="${footY + FOOT_H - 1}" x2="${W - PAD_X}" y2="${footY + FOOT_H - 1}"/>`);
    parts.push("</g>");

    return { width: W, height: totalH, mode: "desktop", body: parts.join("") };
  }

  function renderMobileSvg(d) {
    let y = MHEAD_H;
    for (let i = 0; i < d.items.length; i++) {
      d.items[i].y = y;
      y += d.items[i].kind === "grp" ? MGRP_H : MROW_H;
    }
    const footY = y + 6;
    const totalH = footY + MFOOT_H + MBOT_PAD;
    const parts = [];

    // Compact top axis line (₹0, mid, max)
    parts.push('<g class="hch-axis" aria-hidden="true">');
    parts.push(`<text class="hch-tick hch-mtick" x="${MBAR_X}" y="14" text-anchor="start">\u20b90</text>`);
    parts.push(`<text class="hch-tick hch-mtick" x="${(MBAR_X + MBAR_W / 2).toFixed(1)}" y="14" text-anchor="middle">${esc(compactInr(d.axisMax / 2))}</text>`);
    parts.push(`<text class="hch-tick hch-mtick" x="${MBAR_X + MBAR_W}" y="14" text-anchor="end">${esc(compactInr(d.axisMax))}</text>`);
    parts.push(`<line class="hch-rule" x1="${MPAD}" y1="${MHEAD_H}" x2="${MW - MPAD}" y2="${MHEAD_H}"/>`);
    parts.push(`<line class="hch-grid is-zero" x1="${MBAR_X}" y1="${MHEAD_H}" x2="${MBAR_X}" y2="${footY}"/>`);
    parts.push(`<line class="hch-grid" x1="${(MBAR_X + MBAR_W / 2).toFixed(1)}" y1="${MHEAD_H}" x2="${(MBAR_X + MBAR_W / 2).toFixed(1)}" y2="${footY}"/>`);
    parts.push(`<line class="hch-grid" x1="${MBAR_X + MBAR_W}" y1="${MHEAD_H}" x2="${MBAR_X + MBAR_W}" y2="${footY}"/>`);
    parts.push("</g>");

    for (let i = 0; i < d.items.length; i++) {
      const it = d.items[i];
      if (it.kind === "grp") {
        const g = it.g;
        const gy = it.y;
        const col = d.colOf(g.c);
        const pct = d.totCur > 0 ? (g.cur / d.totCur) * 100 : 0;
        const n = g.a.length;
        const chev = it.cl ? "M6 4l4 4-4 4" : "M4 6l4 4 4-4";
        parts.push(
          `<g class="hch-grp" data-gh="${esc(g.c)}" role="button" tabindex="0" aria-expanded="${!it.cl}" aria-label="${esc((it.cl ? "Expand " : "Collapse ") + g.c + ", " + n + " holding" + (n === 1 ? "" : "s") + ", " + d.f(g.cur))}">` +
            `<rect class="hch-grp-bg" x="${MPAD}" y="${gy + 3}" width="${MW - MPAD * 2}" height="${MGRP_H - 6}" rx="7"/>` +
            `<rect x="${MPAD}" y="${gy + 7}" width="3.5" height="${MGRP_H - 14}" rx="2" fill="${esc(col)}"/>` +
            `<path class="hch-chev" d="${chev}" transform="translate(${MPAD + 8}, ${gy + 10})" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>` +
            `<text class="hch-mgrp-nm" x="${MPAD + 28}" y="${gy + 22}">${esc(trunc(g.c, 20))} <tspan class="hch-mgrp-cnt">(${n} \u00b7 ${pct.toFixed(0)}%)</tspan></text>` +
            `<text class="hch-mgrp-val" x="${MW - MPAD - 8}" y="${gy + 22}" text-anchor="end">${esc(compactInr(g.cur))}</text>` +
          `</g>`
        );
        continue;
      }

      const m = rowMeta(d, it.o);
      const ry = it.y;
      const curW = d.axisMax > 0 ? Math.max(m.cur > 0 ? 3 : 0, Math.min(MBAR_W, (m.cur / d.axisMax) * MBAR_W)) : 0;
      const fvW = (d.scale === "fv" && d.axisMax > 0) ? Math.max(m.fv > 0 ? 3 : 0, Math.min(MBAR_W, (m.fv / d.axisMax) * MBAR_W)) : 0;
      const addW = (m.yrAnn > 0 && d.addMax > 0) ? Math.max(3, Math.min(MBAR_W, (m.yrAnn / d.addMax) * MBAR_W)) : 0;
      const matMarkX = (d.scale === "fv" && fvW > 0) ? (MBAR_X + fvW) : (MBAR_X + curW);

      const barY = ry + 30;
      const contribY = ry + 46;
      const rightMeta = (m.yrAnn > 0 ? "+" + compactInr(m.yrAnn) + "/yr" : (m.x.type ? "Auto" : "No add.")) + (m.fv > 0 ? " \u00b7 Ret " + compactInr(m.fv) : "");

      const schedParts = [];
      if (!d.grouped && m.x.cat) schedParts.push(m.x.cat);
      if (m.noteCnt > 0) schedParts.push(m.noteCnt + " note" + (m.noteCnt === 1 ? "" : "s"));
      schedParts.push(m.x.type ? "Automatic" : m.schedRaw);
      if (m.matRaw) schedParts.push(m.matRaw);
      const schedTxt = trunc(schedParts.join(" \u00b7 "), 48);

      parts.push(
        `<g class="hch-row" data-holding-view="${esc(String(m.x.id))}" data-hch-tip="${esc(m.tipPayload)}" role="button" tabindex="0" aria-label="${esc(m.aria)}">` +
          `<rect class="hch-row-bg" x="${MPAD}" y="${ry + 2}" width="${MW - MPAD * 2}" height="${MROW_H - 4}" rx="8"/>` +
          `<rect x="${MPAD + 1}" y="${ry + 10}" width="3" height="${MROW_H - 20}" rx="1.5" fill="${esc(m.col)}" opacity="0.88"/>` +
          // Line 1: Name + ROI pill
          `<text class="hch-mnm" x="${MBAR_X}" y="${ry + 21}">${esc(trunc(m.x.name, 26))}</text>` +
          `<rect class="hch-roi-bg is-${m.band}" x="${MW - MPAD - 66}" y="${ry + 7}" width="60" height="19" rx="9.5"/>` +
          `<text class="hch-roi-txt hch-mroi is-${m.band}" x="${MW - MPAD - 36}" y="${ry + 20}" text-anchor="middle">${m.retPct.toFixed(2)}%</text>` +
          // Line 2: Full-width Value bar + Maturity tick + Contribution track
          `<rect class="hch-track" x="${MBAR_X}" y="${barY}" width="${MBAR_W}" height="13" rx="3.5"/>` +
          (d.scale === "fv" && fvW > 0 ? `<rect class="hch-bar-fv" x="${MBAR_X}" y="${barY}" width="${fvW.toFixed(1)}" height="13" rx="3.5" fill="${esc(m.col)}"/>` : "") +
          (curW > 0 ? `<rect class="hch-bar-cur" x="${MBAR_X}" y="${barY}" width="${curW.toFixed(1)}" height="13" rx="3.5" fill="${esc(m.col)}"/>` : "") +
          (m.matRaw ? `<line class="hch-mat-tick" x1="${Math.min(MBAR_X + MBAR_W, Math.max(MBAR_X + 2, matMarkX)).toFixed(1)}" y1="${barY - 2}" x2="${Math.min(MBAR_X + MBAR_W, Math.max(MBAR_X + 2, matMarkX)).toFixed(1)}" y2="${barY + 15}"/>` : "") +
          `<rect class="hch-ctrack${m.yrAnn > 0 ? "" : " is-empty"}" x="${MBAR_X}" y="${contribY}" width="${MBAR_W}" height="4.5" rx="2.25"/>` +
          (addW > 0 ? `<rect class="hch-bar-add" x="${MBAR_X}" y="${contribY}" width="${addW.toFixed(1)}" height="4.5" rx="2.25" fill="${esc(m.col)}"/>` : "") +
          // Line 3: Current value · Share %  |  +Contrib/yr · Ret
          `<text class="hch-mval" x="${MBAR_X}" y="${ry + 64}">${esc(compactInr(m.cur))} <tspan class="hch-mpct">\u00b7 ${m.sharePct.toFixed(1)}%</tspan></text>` +
          `<text class="hch-mmeta" x="${MBAR_X + MBAR_W}" y="${ry + 64}" text-anchor="end">${esc(rightMeta)}</text>` +
          // Line 4: Schedule / maturity / notes
          (m.noteCnt > 0
            ? `<circle class="hch-note-dot" cx="${MBAR_X + 2.5}" cy="${ry + 76}" r="2.2"/><text class="hch-msub" x="${MBAR_X + 9}" y="${ry + 79}">${esc(schedTxt)}</text>`
            : `<text class="hch-msub" x="${MBAR_X}" y="${ry + 79}">${esc(schedTxt)}</text>`) +
          `<line class="hch-sep" x1="${MPAD + 6}" y1="${ry + MROW_H}" x2="${MW - MPAD}" y2="${ry + MROW_H}"/>` +
        `</g>`
      );
    }

    // Accounting double-rule summary footer (stacked neatly for mobile)
    parts.push('<g class="hch-foot">');
    parts.push(`<line class="hch-drule" x1="${MPAD}" y1="${footY}" x2="${MW - MPAD}" y2="${footY}"/>`);
    parts.push(`<rect class="hch-foot-bg" x="${MPAD}" y="${footY + 2}" width="${MW - MPAD * 2}" height="${MFOOT_H - 6}" rx="8"/>`);
    parts.push(`<text class="hch-mft-t" x="${MBAR_X}" y="${footY + 21}">Total (${d.L.length} Active Holding${d.L.length === 1 ? "" : "s"})</text>`);
    parts.push(`<rect class="hch-roi-bg is-avg" x="${MW - MPAD - 66}" y="${footY + 8}" width="60" height="19" rx="9.5"/>`);
    parts.push(`<text class="hch-roi-txt hch-mroi is-avg" x="${MW - MPAD - 36}" y="${footY + 21}" text-anchor="middle">${d.avgRetPct.toFixed(2)}%</text>`);
    parts.push(`<text class="hch-mft-v" x="${MBAR_X}" y="${footY + 41}">${esc(compactInr(d.totCur))} <tspan class="hch-mpct">\u00b7 100.0%</tspan></text>`);
    if (d.totFv > 0) {
      parts.push(`<text class="hch-mmeta" x="${MBAR_X + MBAR_W}" y="${footY + 41}" text-anchor="end">Est. Ret: ${esc(compactInr(d.totFv))}</text>`);
    }
    parts.push(`<text class="hch-msub" x="${MBAR_X}" y="${footY + 57}">Contrib: ${esc(compactInr(d.totAdd))}/yr (Yr ${esc(compactInr(d.totYrAdd))} \u00b7 Mo ${esc(compactInr(d.totMoAdd))}\u00d712)</text>`);
    parts.push(`<line class="hch-drule" x1="${MPAD}" y1="${footY + MFOOT_H - 4}" x2="${MW - MPAD}" y2="${footY + MFOOT_H - 4}"/>`);
    parts.push(`<line class="hch-drule" x1="${MPAD}" y1="${footY + MFOOT_H - 1}" x2="${MW - MPAD}" y2="${footY + MFOOT_H - 1}"/>`);
    parts.push("</g>");

    return { width: MW, height: totalH, mode: "mobile", body: parts.join("") };
  }

  function render(ctx) {
    const L = (ctx && ctx.L) || [];
    if (!L.length) return "";
    lastCtx = ctx;

    const d = buildData(ctx);
    const mobile = isMobileViewport(ctx);
    const svg = mobile ? renderMobileSvg(d) : renderDesktopSvg(d);

    const scaleBtns =
      `<div class="hch-scale" role="group" aria-label="Chart value scale">` +
        `<button type="button" class="hch-sbtn${d.scale === "cur" ? " is-active" : ""}" data-hc-scale="cur" aria-pressed="${d.scale === "cur"}">Current</button>` +
        `<button type="button" class="hch-sbtn${d.scale === "fv" ? " is-active" : ""}" data-hc-scale="fv" aria-pressed="${d.scale === "fv"}">Incl. retirement</button>` +
      `</div>`;

    const legend =
      `<div class="hch-legend" aria-hidden="true">` +
        `<span><i class="hch-lg-cur"></i>Current value</span>` +
        (d.scale === "fv" ? `<span><i class="hch-lg-fv"></i>Est. retirement</span>` : "") +
        `<span><i class="hch-lg-add"></i>Yearly contrib.</span>` +
        `<span><i class="hch-lg-mat"></i>Maturity</span>` +
        `<span><i class="hch-lg-roi"></i>ROI p.a.</span>` +
      `</div>`;

    return (
      `<div class="hch-wrap is-${svg.mode}" data-hch-root data-hch-mode="${svg.mode}">` +
        `<div class="hch-bar">${legend}${scaleBtns}</div>` +
        `<div class="hch-scroll" role="region" aria-label="Holdings chart" tabindex="0">` +
          `<svg class="hch-svg is-${svg.mode}" viewBox="0 0 ${svg.width} ${svg.height}" preserveAspectRatio="xMidYMin meet" role="img" aria-labelledby="hch-svg-title hch-svg-desc">` +
            `<title id="hch-svg-title">Portfolio Holdings Overview Chart</title>` +
            `<desc id="hch-svg-desc">Unified chart showing ${d.L.length} holding${d.L.length === 1 ? "" : "s"} with category, current value, portfolio share, yearly contribution, contribution schedule, maturity, expected return, and estimated value at retirement. Total current value ${esc(d.f(d.totCur))}.</desc>` +
            svg.body +
          `</svg>` +
        `</div>` +
        `<div class="hch-tip" role="tooltip" hidden></div>` +
      `</div>`
    );
  }

  function renderTip(tip, raw) {
    let d;
    try { d = JSON.parse(raw || "{}"); } catch (e) { return false; }
    const rows = [
      ["Current value", d.cur + " (" + d.share + ")"],
      ["Est. at retirement", d.fv + (d.retMeta ? " \u00b7 " + d.retMeta : "")],
      ["Yearly contribution", d.auto ? "Automatic (none)" : d.yrAnn],
      ["Schedule", d.auto ? "Automatic" : (d.sched || "No additions")],
      ["Expected return", d.roi]
    ];
    if (!d.auto && (d.addMo || (d.addYr && d.addYr !== d.yrAnn))) {
      const brk = [];
      if (d.addMo) brk.push("Monthly: " + d.addMo + (d.mw ? " (" + d.mw + ")" : ""));
      if (d.addYr && String(d.addYr).replace(/\s+/g, "") !== "\u20b90") brk.push("Yearly: " + d.addYr);
      if (brk.length) rows.splice(3, 0, ["Breakdown", brk.join(" \u00b7 ")]);
    }
    if (d.mat) rows.push(["Maturity", d.mat]);
    if (d.added) rows.push(["Date added", d.added]);
    if (d.notes > 0) rows.push(["Notes", d.notes + " note" + (d.notes === 1 ? "" : "s")]);

    tip.innerHTML =
      `<div class="hch-tip-hd">` +
        `<span class="hch-tip-dot" style="background:${esc(d.col || "var(--ac)")}"></span>` +
        `<div><b>${esc(d.name)}</b><span>${esc(d.cat)}${d.auto ? " \u00b7 Automatic" : ""}</span></div>` +
      `</div>` +
      `<dl class="hch-tip-dl">${rows.map(function (r) { return `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`; }).join("")}</dl>` +
      `<div class="hch-tip-ft">Tap or press Enter to view holding details</div>`;
    return true;
  }

  function placeTip(tip, clientX, clientY, anchorEl) {
    tip.hidden = false;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    if (vw <= MOBILE_BP) {
      // Clamp cleanly inside narrow mobile viewports above the bottom nav bar
      tip.style.left = "12px";
      tip.style.right = "12px";
      tip.style.top = "auto";
      tip.style.bottom = "80px";
      return;
    }
    tip.style.right = "auto";
    tip.style.bottom = "auto";
    let x = clientX;
    let y = clientY;
    if ((x == null || y == null) && anchorEl && anchorEl.getBoundingClientRect) {
      const r = anchorEl.getBoundingClientRect();
      x = r.left + Math.min(r.width * 0.5, 280);
      y = r.bottom;
    }
    const tw = tip.offsetWidth || 290;
    const th = tip.offsetHeight || 220;
    let left = (x || 0) + 14;
    let top = (y || 0) + 14;
    if (left + tw + 12 > vw) left = Math.max(12, (x || 0) - tw - 14);
    if (top + th + 12 > vh) top = Math.max(12, (y || 0) - th - 14);
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function hideTip(root) {
    const scope = root || document;
    scope.querySelectorAll(".hch-tip").forEach(function (t) { t.hidden = true; });
  }

  function syncViewportMode() {
    if (typeof document === "undefined" || !lastCtx) return;
    const root = document.querySelector("[data-hch-root]");
    if (!root) return;
    const nextMode = isMobileViewport(lastCtx) ? "mobile" : "desktop";
    if (root.getAttribute("data-hch-mode") === nextMode) return;
    root.outerHTML = render(lastCtx);
  }

  function wireEvents() {
    if (typeof document === "undefined" || window.__vrHoldChartBound) return;
    window.__vrHoldChartBound = true;

    function showFor(row, cx, cy) {
      const root = row && row.closest("[data-hch-root]");
      if (!root) return;
      const tip = root.querySelector(".hch-tip");
      if (!tip) return;
      if (renderTip(tip, row.getAttribute("data-hch-tip"))) {
        placeTip(tip, cx, cy, row);
      }
    }

    document.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      const row = e.target && e.target.closest ? e.target.closest(".hch-row") : null;
      if (!row) {
        const inRoot = e.target && e.target.closest ? e.target.closest("[data-hch-root]") : null;
        if (inRoot) hideTip(inRoot);
        return;
      }
      showFor(row, e.clientX, e.clientY);
    });

    document.addEventListener("pointerleave", function (e) {
      if (e.target && e.target.closest && e.target.closest("[data-hch-root]")) {
        hideTip(e.target.closest("[data-hch-root]"));
      }
    }, true);

    document.addEventListener("focusin", function (e) {
      const row = e.target && e.target.closest ? e.target.closest(".hch-row") : null;
      if (row) showFor(row, null, null);
    });

    document.addEventListener("focusout", function (e) {
      const row = e.target && e.target.closest ? e.target.closest(".hch-row") : null;
      if (row) hideTip(row.closest("[data-hch-root]"));
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        hideTip(document);
        return;
      }
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target && e.target.closest ? e.target.closest(".hch-row, .hch-grp") : null;
      if (!target) return;
      e.preventDefault();
      target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });

    if (typeof window.matchMedia === "function") {
      try {
        const mq = window.matchMedia("(max-width: " + MOBILE_BP + "px)");
        if (mq && typeof mq.addEventListener === "function") {
          mq.addEventListener("change", syncViewportMode);
        } else if (mq && typeof mq.addListener === "function") {
          mq.addListener(syncViewportMode);
        }
      } catch (e) { /* ignore */ }
    }
    if (typeof window.addEventListener === "function") {
      window.addEventListener("resize", syncViewportMode, { passive: true });
    }
  }

  wireEvents();

  window.VRHoldChart = { render: render, compactInr: compactInr };
})();

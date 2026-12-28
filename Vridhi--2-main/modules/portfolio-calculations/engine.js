/* Portfolio forecast calculations. This engine has no DOM, storage, or network dependencies. */
(function (root) {
  'use strict';

  function mIx(t) {
    const m = /^(\d{4})-(\d{2})$/.exec(t || '');
    return m && +m[2] >= 1 && +m[2] <= 12 ? +m[1] * 12 + (+m[2] - 1) : null;
  }
  const vm = t => mIx(t) != null ? t : '';
  const FYM = m => m >= 4 ? m - 4 : m + 8;

  function isRealDate(y, mo, d) {
    if (!Number.isInteger(y) || !Number.isInteger(mo) || !Number.isInteger(d)) return false;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  function fyTotalDays(fy) {
    return Math.round((Date.UTC(fy + 1, 3, 1) - Date.UTC(fy, 3, 1)) / 864e5);
  }

  function entry(x, s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x.edate || '');
    let y = s.start, mo = 4, d = 1;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    if (!isRealDate(y, mo, d) || Date.UTC(y, mo - 1, d) < Date.UTC(s.start, 3, 1)) {
      y = s.start; mo = 4; d = 1;
    }
    const fy = mo >= 4 ? y : y - 1;
    return { y: y, mo: mo, d: d, fy: fy, a0: fy - s.start + 2 };
  }

  function matOf(x, s) {
    if (!x || x.type === 'gratuity' || !(x.mat > 0)) return null;
    const e = entry(x, s);
    if (x.mat <= e.y) return null;
    const fyy = e.mo >= 4 ? x.mat : x.mat - 1;
    return {
      ix: x.mat * 12 + e.mo - 1, row: fyy - s.start + 2, km: FYM(e.mo), d: e.d,
      dim: new Date(Date.UTC(x.mat, e.mo, 0)).getUTCDate(),
      days: Math.round((Date.UTC(x.mat, e.mo - 1, e.d) - Date.UTC(fyy, 3, 1)) / 864e5),
      fyy: fyy, mo: e.mo
    };
  }

  function fyInfo(x, s, a) {
    const yrs = x.type === 'gratuity' ? x.yrs : yrsOf(x, s);
    const mt = matOf(x, s), e = entry(x, s), first = a === e.a0, act = a >= e.a0 && a <= yrs;
    const f0 = mIx(x.mfrom), t0 = mIx(x.mto), fyy = s.start + a - 2, ms = [];
    for (let k = 0; k < 12; k++) {
      const ix = (k <= 8 ? fyy : fyy + 1) * 12 + (k + 3) % 12;
      ms.push(!!(act && (!first || k >= FYM(e.mo)) && (f0 == null || ix >= f0) &&
        (t0 == null || ix <= t0) && (!mt || ix < mt.ix)));
    }
    const n = ms.filter(Boolean).length;
    const w = ms.reduce((q, c, k) => q + (c ? 12 - k : 0), 0);
    return {
      e: e, first: first, act: act, ms: ms, n: n, w: w,
      yp: (a > e.a0 || FYM(x.amon || 4) >= FYM(e.mo)) &&
        (mIx(x.yfrom) == null || ((x.amon || 4) >= 4 ? fyy : fyy + 1) * 12 + (x.amon || 4) - 1 >= mIx(x.yfrom)) &&
        (mIx(x.yto) == null || ((x.amon || 4) >= 4 ? fyy : fyy + 1) * 12 + (x.amon || 4) - 1 <= mIx(x.yto)) &&
        (!mt || ((x.amon || 4) >= 4 ? fyy : fyy + 1) * 12 + (x.amon || 4) - 1 < mt.ix),
      rem: 12 - FYM(x.amon || 4),
      fyDays: fyTotalDays(fyy),
      days: first ? Math.round((Date.UTC(e.fy + 1, 2, 31) - Date.UTC(e.y, e.mo - 1, e.d)) / 864e5) + 1 : fyTotalDays(fyy)
    };
  }

  function mcm(o, x, q) {
    const r = x.ret / 12, mm = x.madd || 0, ek = q.first ? FYM(q.e.mo) : -1, out = [];
    let b = o;
    const fyDays = q.fyDays || 365;
    const f0 = q.first ? Math.min(1, Math.max(0, q.days / fyDays * 12 - (11 - ek))) : 1;
    for (let k = 0; k < 12; k++) {
      if (q.first && k < ek) { out.push(b); continue; }
      b *= (q.first && k === ek) ? Math.pow(1 + r, f0) : 1 + r;
      if (q.ms[k]) b += mm;
      if (q.act && q.yp && FYM(x.amon || 4) === k) b += x.add;
      out.push(b);
    }
    return out;
  }

  function yrsOf(x, s) {
    if (x.type === 'gratuity') return x.yrs;
    let t = null;
    const m = mIx(x.mto), y = mIx(x.yto);
    if (x.madd > 0 && m != null) t = m;
    if (x.add > 0 && y != null) t = t == null ? y : Math.max(t, y);
    if (t == null) return 0;
    const fs = t % 12 >= 3 ? Math.floor(t / 12) : Math.floor(t / 12) - 1;
    return Math.round(Math.min(60, Math.max(0, fs - s.start + 2)));
  }

  function gratuity(s, a) {
    const y = s.grat.svc + a - 1;
    return y < 5 ? 0 : Math.min(s.grat.cap, s.grat.basic * 15 / 26 * y);
  }

  function calculate(s, dependencies) {
    const stage = dependencies.stage, policy = dependencies.policy, yearsOf = dependencies.yearsOf;
    const rows = [], N = Math.max(2, Math.min(61, s.end - s.start + 1));
    const assets = s.assets;
    const nA = assets.length;
    const meta = new Array(nA);
    const matRow = new Int32Array(nA);
    const matKm = new Int32Array(nA);
    for (let i = 0; i < nA; i++) {
      const x = assets[i];
      const yrs = x.type !== 'gratuity' ? yearsOf(x, s) : x.yrs;
      const e = x.type === 'gratuity' ? null : entry(x, s);
      const mt = x.type === 'gratuity' ? null : matOf(x, s);
      matRow[i] = mt ? mt.row : 0;
      matKm[i] = mt ? mt.km : -1;
      meta[i] = {
        yrs: yrs,
        e: e, mt: mt,
        ek: e ? FYM(e.mo) : -1,
        f0: x.type === 'gratuity' ? null : mIx(x.mfrom),
        t0: x.type === 'gratuity' ? null : mIx(x.mto),
        yf: x.type === 'gratuity' ? null : mIx(x.yfrom),
        yt: x.type === 'gratuity' ? null : mIx(x.yto),
        amon: x.amon || 4,
        amk: FYM(x.amon || 4),
        rem: 12 - FYM(x.amon || 4),
        firstDays: e ? Math.round((Date.UTC(e.fy + 1, 2, 31) - Date.UTC(e.y, e.mo - 1, e.d)) / 864e5) + 1 : 365
      };
    }
    const members = s.members;
    const memAges = members.map(m => m.age);
    const isChild = members.map(m => m.role === 'Child');
    const fyAdd = new Array(N + 1);
    const aprAdd = new Array(N + 1);
    for (let a = 1; a <= N; a++) {
      const p = a > 1 ? rows[a - 2] : null;
      const fyy = s.start + a - 2;
      const v = new Array(nA);
      const rowFyAdd = a > 1 ? new Float64Array(nA) : null;
      const rowAprAdd = a > 1 ? new Float64Array(nA) : null;
      let totSum = 0, rowAdd = 0;
      for (let i = 0; i < nA; i++) {
        const x = assets[i], md = meta[i];
        let val;
        if (x.type === 'gratuity') {
          val = (a - 1 <= s.grat.rem) ? gratuity(s, a) : p.v[i] * (1 + x.ret);
        } else if (a === 1) {
          val = x.value;
        } else {
          const o = p.v[i], e = md.e, mt = md.mt;
          const first = a === e.a0, act = a >= e.a0 && a <= md.yrs;
          const ek = md.ek, f0 = md.f0, t0 = md.t0;
          const needMs = x.cmp === 'monthly' || (mt && a === mt.row && x.icr);
          const ms = needMs ? new Array(12) : null;
          let n = 0, w = 0;
          if (act) {
            for (let k = 0; k < 12; k++) {
              const ix = (k <= 8 ? fyy : fyy + 1) * 12 + (k + 3) % 12;
              const on = (!first || k >= ek) && (f0 == null || ix >= f0) && (t0 == null || ix <= t0) && (!mt || ix < mt.ix);
              if (ms) ms[k] = on;
              if (on) { n++; w += 12 - k; }
            }
          } else if (ms) {
            for (let k = 0; k < 12; k++) ms[k] = false;
          }
          const amIx = (md.amon >= 4 ? fyy : fyy + 1) * 12 + md.amon - 1;
          const yp = (a > e.a0 || md.amk >= ek) &&
            (md.yf == null || amIx >= md.yf) &&
            (md.yt == null || amIx <= md.yt) &&
            (!mt || amIx < mt.ix);
          const mm = x.madd || 0, ay = act && yp ? x.add : 0, am = act ? mm * n : 0;
          const addSum = ay + am;
          rowAdd += addSum;
          rowFyAdd[i] = addSum;
          if (md.amon === 4 && act && yp) rowAprAdd[i] = x.add;
          if (a < e.a0 || (mt && a > mt.row)) {
            val = o;
          } else {
            const fyDays = fyTotalDays(fyy);
            const days = first ? md.firstDays : fyDays;
            if (mt && a === mt.row) {
              const mtFyDays = fyTotalDays(mt.fyy);
              if (x.cmp === 'oa') val = o + addSum + (o + addSum) * x.ret;
              else if (x.cmp === 'monthly') {
                const ou = mcm(o, x, { e: e, first: first, act: act, ms: ms, n: n, w: w, yp: yp, rem: md.rem, days: days, fyDays: fyDays });
                val = (mt.km > 0 ? ou[mt.km - 1] : o) * Math.pow(1 + x.ret / 12, mt.d / mt.dim);
              } else if (!x.icr) {
                val = o * (1 + x.ret * mt.days / mtFyDays) + addSum;
              } else {
                let w2 = 0;
                for (let k = 0; k < 12; k++) if (ms[k]) w2 += mt.km - k;
                const r2 = ay ? Math.max(0, mt.km - md.amk) : 0;
                val = o + addSum + o * x.ret * mt.days / mtFyDays + (mm * w2 + ay * r2) * x.ret / 12;
              }
            } else if (x.cmp === 'oa') {
              val = o + addSum + (o + addSum) * x.ret;
            } else if (x.cmp === 'monthly') {
              val = mcm(o, x, { e: e, first: first, act: act, ms: ms, n: n, w: w, yp: yp, rem: md.rem, days: days, fyDays: fyDays })[11];
            } else if (!x.icr) {
              val = o * (1 + x.ret * days / fyDays) + addSum;
            } else {
              val = o + addSum + o * x.ret * days / fyDays + (mm * w + ay * md.rem) * x.ret / 12;
            }
          }
        }
        v[i] = val;
        totSum += val;
      }
      if (a > 1) {
        fyAdd[a] = rowFyAdd;
        aprAdd[a] = rowAprAdd;
      }
      const tot = Math.round(totSum);
      const ages = new Array(members.length), sts = new Array(members.length);
      for (let mi = 0; mi < members.length; mi++) {
        ages[mi] = memAges[mi] + a - 1;
        sts[mi] = isChild[mi] ? stage(members[mi], a) : '';
      }
      rows.push({
        a: a, year: s.start + a - 1, age: ages, st: sts, v: v, tot: tot, totRaw: totSum,
        add: a > 1 ? rowAdd : 0,
        chg: p ? tot - p.tot : 0
      });
    }
    const depShowRow = new Array(N + 1);
    const depShowAll = new Float64Array(N + 1);
    for (let a = 2; a <= N; a++) {
      const fA = fyAdd[a], apCur = a >= 3 ? aprAdd[a] : null, apNext = a < N ? aprAdd[a + 1] : null;
      const dRow = new Float64Array(nA);
      let dSum = 0;
      for (let i = 0; i < nA; i++) {
        const val = fA[i] - (apCur ? apCur[i] : 0) + (apNext ? apNext[i] : 0);
        dRow[i] = val;
        dSum += val;
      }
      depShowRow[a] = dRow;
      depShowAll[a] = dSum;
    }
    policy.applyToRows(s, rows);
    const cl = n => Math.min(N, Math.max(1, n));
    const a0 = (s.members && s.members[0] && Number.isFinite(+s.members[0].age)) ? +s.members[0].age : 0;
    const ri = cl(s.ret - a0 + 1) - 1, hi = ri;
    const nx = rows[ri + 1];
    const hasPostRetRow = !!nx;
    const postA = ri + 2;
    const nxFyAdd = hasPostRetRow && fyAdd[postA] ? fyAdd[postA] : null;
    const rr = rows[ri];
    const gratRem = s.grat && Number.isFinite(+s.grat.rem) ? +s.grat.rem : -1;
    const inc = assets.map((x, i) => {
      const md = meta[i], mt = md.mt;
      if (!hasPostRetRow) {
        return holdingAnnualYield(x, rr.v[i], !!(mt && ri + 1 >= mt.row));
      }
      const addSum = nxFyAdd ? nxFyAdd[i] : 0;
      const isPureAnnual = x.type === 'gratuity'
        ? (ri + 1 > gratRem)
        : (!mt && x.cmp !== 'monthly' && addSum === 0 && (postA > md.e.a0 || (postA === md.e.a0 && md.firstDays === 365)));
      if (isPureAnnual) {
        return holdingAnnualYield(x, rr.v[i], false);
      }
      return nx.v[i] - rr.v[i] - addSum;
    });
    const res = {
      rows: rows, ri: ri, hi: hi, inc: inc, incT: inc.reduce((q, c) => q + c, 0),
      payRet: nx ? nx.payR : 0, payRetL: nx ? (nx.payL || 0) : 0, payRetTot: nx ? (nx.pay || 0) : 0,
      hasPostRetRow: hasPostRetRow, payT: rows.reduce((q, r) => q + r.pay, 0)
    };
    Object.defineProperty(res, '_meta', {
      value: { len: nA, N: N, matRow: matRow, matKm: matKm, fyAdd: fyAdd, depShowRow: depShowRow, depShowAll: depShowAll },
      enumerable: false
    });
    return res;
  }

  function holdingAnnualYield(x, bal, matured) {
    if (!x || matured || !(bal > 0)) return 0;
    const r = +x.ret || 0;
    if (!(r > 0)) return 0;
    if (x.cmp === 'monthly' && x.type !== 'gratuity') {
      return bal * (Math.pow(1 + r / 12, 12) - 1);
    }
    return bal * r;
  }

  function expectedPlanRoi(state, calcResult) {
    if (!state || !Array.isArray(state.assets) || !state.assets.length) {
      return typeof state?.roi === 'number' && Number.isFinite(state.roi) && state.roi >= 0 ? state.roi : null;
    }
    const assets = state.assets;
    const validRate = r => typeof r === 'number' && Number.isFinite(r) && r >= 0;
    const weightedFrom = getWeight => {
      let wSum = 0, rSum = 0;
      for (let i = 0; i < assets.length; i++) {
        const x = assets[i];
        if (!x || !validRate(x.ret)) continue;
        const w = +getWeight(x, i);
        if (Number.isFinite(w) && w > 0) {
          wSum += w;
          rSum += w * x.ret;
        }
      }
      return wSum > 0 ? rSum / wSum : null;
    };
    const r0 = calcResult && Array.isArray(calcResult.rows) && calcResult.rows[0] ? calcResult.rows[0] : null;
    const byStart = weightedFrom((x, i) => (r0 && Array.isArray(r0.v) ? r0.v[i] : x.value));
    if (byStart != null) return byStart;
    const rr = calcResult && Array.isArray(calcResult.rows) && Number.isInteger(calcResult.ri) ? calcResult.rows[calcResult.ri] : null;
    const byRet = rr && Array.isArray(rr.v) ? weightedFrom((x, i) => rr.v[i]) : null;
    if (byRet != null) return byRet;
    const byContrib = weightedFrom(x => (x.type === 'gratuity' ? 0 : (+x.add || 0) + (+x.madd || 0) * 12));
    if (byContrib != null) return byContrib;
    const byNonGrat = weightedFrom(x => (x.type === 'gratuity' ? 0 : 1));
    if (byNonGrat != null) return byNonGrat;
    return weightedFrom(() => 1);
  }

  function additionalInvestmentRequired(params) {
    if (!params || typeof params !== 'object') return null;
    const goal = Number(params.goal);
    const projected = Number(params.projected);
    const annualRoi = Number(params.annualRoi);
    const hasSchedule = params.fromMonth != null && params.toMonth != null &&
      String(params.fromMonth) !== '' && String(params.toMonth) !== '';
    if (!Number.isFinite(goal) || goal <= 0) return null;
    if (!Number.isFinite(projected) || projected < 0) return null;
    if (!Number.isFinite(annualRoi) || annualRoi < 0) return null;
    if (projected >= goal) return null;
    const shortfall = goal - projected;
    let months = Number(params.months);
    let rawMonthly;
    let fromMonth = null;
    let toMonth = null;
    let cmp = null;
    if (hasSchedule) {
      fromMonth = String(params.fromMonth);
      toMonth = String(params.toMonth);
      const fIx = mIx(fromMonth), tIx = mIx(toMonth);
      if (fIx == null || tIx == null || tIx < fIx) return null;
      months = tIx - fIx + 1;
      cmp = ['ppf', 'annual', 'monthly', 'oa'].includes(params.cmp) ? params.cmp : 'annual';
      const defaultStart = fIx % 12 >= 3 ? Math.floor(fIx / 12) : Math.floor(fIx / 12) - 1;
      const defaultRet = tIx % 12 >= 3 ? Math.floor(tIx / 12) + 1 : Math.floor(tIx / 12);
      const startY = Number.isFinite(Number(params.startYear)) ? Math.trunc(Number(params.startYear)) : defaultStart;
      const retY = Number.isFinite(Number(params.retYear)) ? Math.trunc(Number(params.retYear)) : defaultRet;
      if (retY <= startY) return null;
      const simState = {
        start: startY,
        end: Math.max(startY + 1, retY),
        ret: retY - startY,
        members: [{ age: 0 }],
        grat: { basic: 0, svc: 0, rem: 0, cap: 0 },
        assets: [{
          id: 1, name: 'SIP', cat: 'Equity', value: 0, add: 0, ret: annualRoi,
          yrs: yrsOf({ madd: 1, add: 0, mto: toMonth, yto: '' }, { start: startY }),
          madd: 1, amon: 4, edate: startY + '-04-01',
          icr: cmp === 'ppf', mfrom: fromMonth, mto: toMonth,
          cmp: cmp, yfrom: '', yto: '', mat: 0
        }]
      };
      const sim = calculate(simState, {
        stage: () => '',
        policy: { applyToRows() {} },
        yearsOf: yrsOf
      });
      const factor = sim && sim.rows && sim.rows[sim.ri] && sim.rows[sim.ri].v ? sim.rows[sim.ri].v[0] : 0;
      if (!Number.isFinite(factor) || factor <= 0) return null;
      rawMonthly = shortfall / factor;
    } else {
      if (!Number.isFinite(months) || months <= 0) return null;
      if (annualRoi > 0) {
        const rm = annualRoi / 12;
        const factor = (Math.pow(1 + rm, months) - 1) / rm;
        if (!Number.isFinite(factor) || factor <= 0) return null;
        rawMonthly = shortfall / factor;
      } else {
        rawMonthly = shortfall / months;
      }
    }
    if (!Number.isFinite(rawMonthly) || rawMonthly < 0) return null;
    const eps = 1e-9;
    const nearest = Math.round(rawMonthly);
    const monthly = Math.abs(rawMonthly - nearest) < eps ? nearest : Math.ceil(rawMonthly);
    const annual = monthly * 12;
    return {
      goal: goal,
      projected: projected,
      shortfall: shortfall,
      annualRoi: annualRoi,
      roiPct: annualRoi * 100,
      months: months,
      monthly: monthly,
      annual: annual,
      fromMonth: fromMonth,
      toMonth: toMonth,
      cmp: cmp
    };
  }

  function valueOnDate(state, index, dateStr, calcResult) {
    if (!state || !Array.isArray(state.assets)) return null;
    const x = state.assets[index];
    if (!x) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (!isRealDate(y, mo, d)) return null;
    const targetUtc = Date.UTC(y, mo - 1, d);
    const planStartUtc = Date.UTC(state.start, 3, 1);
    const D = calcResult && Array.isArray(calcResult.rows) ? calcResult : calculate(state, {
      stage: () => '',
      policy: { applyToRows() {} },
      yearsOf: yrsOf
    });
    const rows = D.rows;
    if (!rows.length) return null;
    const fy = mo >= 4 ? y : y - 1;
    const a = fy - state.start + 2;
    const fyStartUtc = Date.UTC(fy, 3, 1);
    const fyDays = fyTotalDays(fy);
    if (x.type === 'gratuity') {
      if (targetUtc <= planStartUtc) return rows[0].v[index];
      if (a > rows.length) return rows[rows.length - 1].v[index];
      const o = rows[a - 2].v[index], c = rows[a - 1].v[index];
      const frac = Math.min(1, Math.max(0, (targetUtc - fyStartUtc) / 864e5 / fyDays));
      return o + (c - o) * frac;
    }
    const e = entry(x, state);
    const edateUtc = Date.UTC(e.y, e.mo - 1, e.d);
    if (targetUtc <= edateUtc) return x.value;
    const mt = matOf(x, state);
    if (mt) {
      const mtUtc = Date.UTC(x.mat, mt.mo - 1, mt.d);
      if (targetUtc >= mtUtc) {
        const mr = Math.min(rows.length - 1, Math.max(0, mt.row - 1));
        return rows[mr].v[index];
      }
    }
    if (a < 2) return x.value;
    if (a > rows.length) return rows[rows.length - 1].v[index];
    if (a < e.a0) return x.value;
    const o = rows[a - 2].v[index];
    const q = fyInfo(x, state, a);
    const dateMonthIx = y * 12 + (mo - 1);
    const amon = x.amon || 4;
    const amk = FYM(amon);
    const amIx = (amon >= 4 ? fy : fy + 1) * 12 + (amon - 1);
    const curK = FYM(mo);
    const startUtc = q.first ? edateUtc : fyStartUtc;
    const elapsedDays = Math.max(0, (targetUtc - startUtc) / 864e5);
    const mm = x.madd || 0;
    let depDue = 0;
    if (q.act) {
      for (let k = 0; k <= curK; k++) {
        if (q.ms[k]) {
          const mYear = k <= 8 ? fy : fy + 1;
          const mMon = (k + 3) % 12;
          const mIxCur = mYear * 12 + mMon;
          if (mIxCur <= dateMonthIx) depDue += mm;
        }
      }
      if (q.yp && x.add > 0 && amIx <= dateMonthIx) depDue += x.add;
    }
    if (x.cmp === 'monthly') {
      const rm = (x.ret || 0) / 12;
      const startK = q.first ? FYM(e.mo) : 0;
      const f0 = q.first ? Math.min(1, Math.max(0, q.days / (q.fyDays || 365) * 12 - (11 - startK))) : 1;
      let b = o;
      for (let k = startK; k < curK; k++) {
        b *= (q.first && k === startK) ? Math.pow(1 + rm, f0) : (1 + rm);
        if (q.act && q.ms[k]) b += mm;
        if (q.act && q.yp && amk === k) b += x.add;
      }
      const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      const startDay = (q.first && curK === startK) ? e.d : 1;
      const fracCur = (q.first && curK === startK)
        ? Math.max(0, (d - startDay) / Math.max(1, dim - startDay + 1)) * f0
        : Math.max(0, (d - startDay) / dim);
      b *= Math.pow(1 + rm, fracCur);
      if (q.act && q.ms[curK]) b += mm;
      if (q.act && q.yp && amk === curK) b += x.add;
      return b;
    }
    if (x.icr || x.cmp === 'oa') {
      return o + depDue;
    }
    return o * (1 + (x.ret || 0) * elapsedDays / fyDays) + depDue;
  }

  function recurringPolicyPayout(r) {
    if (!r) return 0;
    if (typeof r.payR === 'number' && Number.isFinite(r.payR)) return r.payR > 0 ? r.payR : 0;
    const tot = r.pay > 0 ? r.pay : 0;
    const lump = r.payL > 0 ? r.payL : 0;
    return Math.max(0, tot - lump);
  }

  function retiredRowIncome(D) {
    if (!D || !Array.isArray(D.rows) || !D.rows.length) {
      return { yearly: 0, monthly: 0, pay: 0, payR: 0, payL: 0, totalYearly: 0, year: null, hasRow: false };
    }
    const rr = D.rows[D.ri];
    if (!rr || !(rr.a > 1)) {
      return { yearly: 0, monthly: 0, pay: 0, payR: 0, payL: 0, totalYearly: 0, year: rr ? rr.year : null, hasRow: false };
    }
    const yearly = (rr.chg || 0) - (rr.add || 0);
    const payR = recurringPolicyPayout(rr);
    const payL = rr.payL > 0 ? rr.payL : 0;
    return {
      yearly: yearly,
      monthly: (yearly + payR) / 12,
      pay: rr.pay || 0,
      payR: payR,
      payL: payL,
      totalYearly: yearly + (rr.pay || 0),
      year: rr.year,
      hasRow: true
    };
  }

  root.VRCalcCore = {
    mIx: mIx, vm: vm, FYM: FYM, isRealDate: isRealDate, fyTotalDays: fyTotalDays, entry: entry, matOf: matOf, fyInfo: fyInfo, mcm: mcm,
    yrsOf: yrsOf, gratuity: gratuity, calculate: calculate, holdingAnnualYield: holdingAnnualYield,
    expectedPlanRoi: expectedPlanRoi, additionalInvestmentRequired: additionalInvestmentRequired,
    valueOnDate: valueOnDate, recurringPolicyPayout: recurringPolicyPayout, retiredRowIncome: retiredRowIncome
  };
})(window);

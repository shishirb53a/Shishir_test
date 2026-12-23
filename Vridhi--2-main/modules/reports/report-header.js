/* Shared Executive Report Header helper (window.vrReportHeadHTML)
   Renders the standardized .ap-head chrome used across Vriddhi reports with
   uniform 36x36 icon-only action buttons (.ap-hbtn.ap-hbtn-sq).
   Click handlers delegate to the report's existing programmatic controls
   (#csv/#hzcsv/#savcsv/#entcsv, #rp-max, #rp-pdf) with zero behavioral change. */
(function () {
  'use strict';

  var BRAND_SVG = '<svg width="20" height="20" viewBox="3.5 2 27 27" fill="none" aria-hidden="true" focusable="false">' +
    '<rect x="5.5" y="20" width="4.6" height="7" rx="2.3" fill="currentColor" opacity=".6"/>' +
    '<rect x="13.7" y="15" width="4.6" height="12" rx="2.3" fill="currentColor" opacity=".82"/>' +
    '<rect x="21.9" y="11" width="4.6" height="16" rx="2.3" fill="currentColor"/>' +
    '<path d="M24.2 9.6C23.6 6 25.6 3.6 29 3.2c.4 3.5-1.5 6-4.8 6.4z" fill="currentColor"/>' +
    '<path d="M24.2 9.6C24.4 7 22.7 5.1 20 4.6c-.3 2.8 1.4 4.8 4.2 5z" fill="currentColor" opacity=".82"/>' +
  '</svg>';

  var PILL_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m3 17 6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>';
  var CSV_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';
  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';
  var MAX_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var PDF_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';

  function safeEsc(s) {
    return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isMaxActive() {
    if (typeof document === 'undefined' || !document.getElementById) return false;
    var m = document.getElementById('m');
    return !!(m && m.classList && m.classList.contains('vr-rmax'));
  }

  window.vrReportHeadIcons = {
    brand: BRAND_SVG,
    pill: PILL_SVG,
    csv: CSV_SVG,
    check: CHECK_SVG,
    max: MAX_SVG,
    pdf: PDF_SVG
  };

  window.vrReportHeadHTML = function (opts) {
    var o = opts || {};
    var title = o.title ? safeEsc(o.title) : 'Vriddhi';
    var subtitle = o.subtitle ? safeEsc(o.subtitle) : '';
    var pill = '';
    if (o.pillHtml) {
      pill = '<div class="ap-horizon-pill">' + PILL_SVG + '<span>' + o.pillHtml + '</span><i class="ap-horizon-dot" aria-hidden="true"></i></div>';
    } else if (o.pillText) {
      pill = '<div class="ap-horizon-pill">' + PILL_SVG + '<span>' + safeEsc(o.pillText) + '</span><i class="ap-horizon-dot" aria-hidden="true"></i></div>';
    }

    var acts = '';
    if (o.clientHtml) acts += o.clientHtml;
    if (o.extraActsHtml) acts += o.extraActsHtml;
    if (o.csvId !== false) {
      var csvTarget = typeof o.csvId === 'string' && o.csvId ? o.csvId : 'csv';
      acts += '<button type="button" class="ap-hbtn ap-hbtn-sq" data-rh-csv="' + safeEsc(csvTarget) + '" title="Export / Copy CSV" aria-label="Export / Copy CSV">' + CSV_SVG + '</button>';
    }
    if (o.max !== false) {
      var maxOn = isMaxActive();
      acts += '<button type="button" class="ap-hbtn ap-hbtn-sq" data-rh-max aria-pressed="' + maxOn + '" title="Maximize / Restore table" aria-label="Maximize / Restore table">' + MAX_SVG + '</button>';
    }
    if (o.pdf !== false) {
      acts += '<button type="button" class="ap-hbtn ap-hbtn-sq" data-rh-pdf title="Print / Export PDF" aria-label="Print / Export PDF">' + PDF_SVG + '</button>';
    }

    var cls = 'ap-head' + (o.cls ? ' ' + o.cls : '');
    return '<header class="' + cls + '">' +
      '<div class="ap-head-left">' +
        '<div class="ap-brand"><div class="ap-brand-mark">' + BRAND_SVG + '</div><div class="ap-brand-txt"><strong>' + title + '</strong>' + (subtitle ? '<span>' + subtitle + '</span>' : '') + '</div></div>' +
        pill +
      '</div>' +
      '<div class="ap-head-acts">' + acts + '</div>' +
    '</header>';
  };

  function syncMaxButtons() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var active = String(isMaxActive());
    var btns = document.querySelectorAll('[data-rh-max]');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('aria-pressed') !== active) {
        btns[i].setAttribute('aria-pressed', active);
      }
    }
  }

  window.vrSyncReportHeadMax = syncMaxButtons;

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;

      var csvBtn = t.closest('[data-rh-csv]');
      if (csvBtn) {
        e.preventDefault();
        var cid = csvBtn.getAttribute('data-rh-csv');
        var srcCsv = cid ? document.getElementById(cid) : null;
        if (srcCsv) {
          srcCsv.click();
          if (!csvBtn.__rhBusy) {
            csvBtn.__rhBusy = true;
            var prevHtml = csvBtn.innerHTML;
            var prevTitle = csvBtn.title;
            csvBtn.innerHTML = CHECK_SVG;
            csvBtn.title = 'Copied';
            setTimeout(function () {
              csvBtn.innerHTML = prevHtml;
              csvBtn.title = prevTitle || 'Export / Copy CSV';
              csvBtn.__rhBusy = false;
            }, 1500);
          }
        }
        return;
      }

      var maxBtn = t.closest('[data-rh-max]');
      if (maxBtn) {
        e.preventDefault();
        var srcMax = document.getElementById('rp-max');
        if (srcMax) srcMax.click();
        setTimeout(syncMaxButtons, 0);
        return;
      }

      var pdfBtn = t.closest('[data-rh-pdf]');
      if (pdfBtn) {
        e.preventDefault();
        var srcPdf = document.getElementById('rp-pdf');
        if (srcPdf) srcPdf.click();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e && e.key === 'Escape') setTimeout(syncMaxButtons, 0);
    });

    if (typeof MutationObserver === 'function') {
      var installObs = function () {
        var m = document.getElementById('m');
        if (!m || m.__rhObs) return;
        m.__rhObs = new MutationObserver(syncMaxButtons);
        m.__rhObs.observe(m, { attributes: true, attributeFilter: ['class'] });
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', installObs, { once: true });
      } else {
        installObs();
      }
    }
  }
})();

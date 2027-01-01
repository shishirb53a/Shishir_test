#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const uiCss = fs.readFileSync(path.join(root, 'modules', 'retirement-planner', 'ui.css'), 'utf8');
const wizardCss = fs.readFileSync(path.join(root, 'modules', 'holding-form-wizard', 'wizard.css'), 'utf8');
const plannerCss = fs.readFileSync(path.join(root, 'modules', 'retirement-planner', 'planner-page.css'), 'utf8');
const wizardJs = fs.readFileSync(path.join(root, 'modules', 'retirement-planner', 'ui-wizard.js'), 'utf8');

// 1. dialog.hf form must NOT set overflow-x:hidden (which computes overflow-y:auto and traps position:sticky)
assert.ok(
  !/html body dialog\.hf\s*,\s*html body dialog\.hf form\s*\{[^}]*overflow-x\s*:\s*hidden/.test(html),
  'index.html must not apply overflow-x:hidden to dialog.hf form'
);
assert.ok(
  /html body dialog\.hf\s*\{[^}]*overflow-x\s*:\s*hidden/.test(html),
  'dialog.hf itself retains overflow-x:hidden to prevent horizontal overflow'
);
assert.ok(
  /html body dialog\.hf form\s*\{[^}]*overflow\s*:\s*visible/.test(html),
  'dialog.hf form explicitly uses overflow:visible so sticky header/footer bind to the dialog scrollport'
);

// 2. Retirement Planner #fh form explicitly stays overflow:visible across all wizard steps
assert.ok(
  /html body dialog\.hf\.fh #fh\s*\{[^}]*overflow\s*:\s*visible/.test(uiCss),
  'ui.css keeps #fh overflow:visible so Continue/Back/Cancel stay pinned on every wizard step'
);

// 3. Footer toolbar (.tb) stays sticky at bottom with opaque background and higher z-index than content
const tbMatch = uiCss.match(/html body dialog\.hf\.fh #fh \.tb\s*\{([^}]+)\}/);
assert.ok(tbMatch, 'ui.css defines #fh .tb rule');
const tbDecl = tbMatch[1];
assert.ok(tbDecl.includes('position:sticky'), '.tb uses position:sticky');
assert.ok(tbDecl.includes('bottom:0'), '.tb pins to bottom:0');
assert.ok(tbDecl.includes('background:var(--card)'), '.tb uses opaque background so scrolled content does not bleed through');
assert.ok(!/display\s*:\s*flex\s*!important/.test(tbDecl), '.tb does not override [hidden] display:none!important');

// 4. [hidden] rule still hides .tb on Summary/Milestones and dialog.hf.fh keeps scroll-padding
assert.ok(plannerCss.includes('.tb[hidden]{display:none !important}'), 'planner-page.css still hides .tb when hidden');
assert.ok(/html body dialog\.hf\.fh\s*\{[^}]*scroll-padding-bottom\s*:/.test(uiCss), 'dialog.hf.fh reserves scroll-padding for sticky footer');
assert.ok(/html body dialog\.hf\.fh\s*\{[^}]*scroll-padding-top\s*:/.test(uiCss), 'dialog.hf.fh reserves scroll-padding for sticky header');

// 5. Sticky header rule remains intact and Continue/Back/Cancel remain direct children of #fh .tb
assert.ok(/html body dialog\.hf h2\s*\{[^}]*position:sticky;top:0/.test(wizardCss), 'wizard.css keeps sticky header');
assert.ok(
  wizardJs.includes('<div class="tb"><button type="button" id="fh-close">Cancel</button><button type="button" id="fh-back">Back</button>') &&
  wizardJs.includes('<button type="button" class="p" id="fh-next">Continue</button>'),
  'Cancel, Back, and Continue remain inside the sticky .tb footer'
);

console.log('  ok   Retirement Planner Cancel/Back/Continue footer and header stay pinned on tall wizard screens without trapping overflow');

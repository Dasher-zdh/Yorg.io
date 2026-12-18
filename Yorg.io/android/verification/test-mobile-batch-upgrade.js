#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(process.argv[2], 'utf8');
const mode = process.argv[3] || 'modified';
const base = fs.readFileSync(process.argv[4] || 'android/verification/batch-upgrade-baseline/bundle.js', 'utf8');

const logicStart = 'e.prototype.upgradeBuilding=function';
const logicEnd = 'e.prototype.upgradeBuildingSingle=function';
const originalLogic = base.slice(base.indexOf(logicStart), base.indexOf(logicEnd));
const changedLogic = source.slice(source.indexOf(logicStart), source.indexOf(logicEnd));
assert.ok(originalLogic && changedLogic, 'original upgrade logic exists');
assert.equal(changedLogic, originalLogic, 'original batch legality and upgrade implementation is untouched');

if (mode === 'baseline') {
  assert.doesNotMatch(source, /e\.prototype\.tryUpgradeAll=function/);
  assert.doesNotMatch(source, /this\.tooltipBatchUpgradeButton/);
  console.log('PASS: baseline keeps batch upgrades on the original keyboard-only Shift path');
  process.exit(0);
}

assert.match(source, /this\.makeTooltipButton\(i,Gs\("upgrade_all"\),Ts\.colors\.ui\.upgradeBuilding,function\(\)\{return e\.tryUpgradeAll\(\)\}/,
  'mobile batch button uses translated upgrade_all text and has an action handler');
assert.match(source, /this\.tooltipBatchUpgradeButton\.visible=Ts\.mobileDevice/,
  'batch button is available on mobile and does not alter desktop controls');
assert.match(source, /this\.tooltipBatchUpgradeButton\.y=52/,
  'batch button occupies a separate second row');
assert.match(source, /Ts\.mobileDevice&&\(l\+=52\)/,
  'mobile tooltip panel grows to include the second row');
assert.match(source, /Ts\.mobileDevice\?132:80/,
  'desktop tooltip button position remains unchanged');
assert.match(source, /this\.updateBatchUpgradeButton\(e,o\)/,
  'the button refreshes with current building upgrade requirements');
assert.match(source, /this\.root\.logic\.checkCanUpgradeBuilding\(e\)\.result\|\|cu\(this\.tooltipBatchUpgradeButton,!1\)/,
  'batch button retains game upgrade eligibility validation');
assert.match(source, /Gs\("upgrade_all"\)\.toUpperCase\(\)/,
  'the displayed label uses the localized game resource');
assert.match(source, /Ts\.mobileDevice&&t\.result&&this\.root\.logic\.checkBuildingIsBelowBaseRequirement\(e\)/,
  'button is hidden when special or base-level requirements fail');
assert.match(source, /this\.computeUpgradeCost\(e,!0\)/,
  'batch button displays combined same-level building cost');
assert.match(changedLogic, /constructor\.name===e\.constructor\.name/,
  'core batch logic still targets buildings with matching type and level');
assert.match(changedLogic, /getLevel\(\)===d/,
  'core batch logic still targets buildings with matching level');
assert.match(changedLogic, /upgradeBuildingSingle/,
  'core batch logic still delegates legality and payment to the original single-upgrade path');

const match = source.match(/e\.prototype\.tryUpgradeAll=function\(\)\{([\s\S]*?)\},e\.prototype\.trySell=/);
assert.ok(match, 'batch action method can be isolated');
const action = new Function(`return function(){${match[1]}}`)();
let call, sound = 0, failed = 0, refresh = 0;
const entity = { id: 'selected-building' };
const context = {
  currentEntity: entity,
  root: {
    logic: { upgradeBuilding: (...args) => { call = args; return true; } },
    sound: { playUpgradeBuildingSound: () => sound++ },
    signals: { uiActionPerformedAndFailed: { dispatch: () => failed++ } }
  },
  showTooltip: (arg) => { assert.equal(arg, entity); refresh++; }
};
action.call(context);
assert.deepEqual(call, [entity, true, false], 'tap invokes single-level batch upgrade on current entity');
assert.equal(sound, 1);
assert.equal(failed, 0);
assert.equal(refresh, 1);
context.root.logic.upgradeBuilding = (...args) => { call = args; return false; };
action.call(context);
assert.deepEqual(call, [entity, true, false]);
assert.equal(sound, 1);
assert.equal(failed, 1, 'failed batch action dispatches the normal failure signal');
assert.equal(refresh, 2);
context.currentEntity = null;
action.call(context);
assert.equal(refresh, 2, 'no building means no action');
console.log('PASS: mobile batch button is localized, requirement-gated, priced for same-type/same-level buildings, and calls the original batch-upgrade API; normal upgrade and desktop layout stay intact');

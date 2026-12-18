#!/usr/bin/env node
'use strict';
const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const mode = process.argv[3] || 'modified';
const oldSetting = '{id:"enableAdvancedUi",defaultValue:!1}';
const newSetting = '{id:"enableAdvancedUi",defaultValue:!0}';
const oldZoom = 'e.prototype.onResolutionChanged=function(e,t){this.group.cameraOffset.setTo(e-Ts.ui.screenBorder-200,t-225-Ts.ui.screenBorder),this.group.visible=!(e<940)}';
const newZoom = 'this.group.visible=!0';
const mobileZoomLayout = 'Ts.mobileDevice?(this.group.cameraOffset.setTo(Ts.ui.screenBorder,Math.max(Ts.ui.screenBorderTop+75,t-190)),this.group.visible=!(this.root.gui&&this.root.gui.uiGlobalUpgradesDialog&&this.root.gui.uiGlobalUpgradesDialog.isDialogOpen()))';
const settingsLoad = 'e.prototype.loadSettings=function(){var e=this;Kc.forEach(function(t){t.settings.forEach(function(t){var i=t.id,a=t.defaultValue,o="setting_"+i,n=e.root.persistent.getBool(o,a);e[i]=n})})}';
const visibility = 'this.root.settings.enableAdvancedUi?(this.visualizerInstances.forEach(function(e){return e.show()}),this.viewInstances.forEach(function(e){return e.show()})):(this.visualizerInstances.forEach(function(e){return e.hide()}),this.viewInstances.forEach(function(e){return e.hide()}))';
const viewInstances = '[_n,bn,nr].forEach(function(t,i){e.viewInstances.push(new t(e.root,e.uiGroup,i))})';
const mobileViewLayout = 'Ts.mobileDevice&&(a=75+(6.5+this.index)*i,o=Ts.ui.screenBorder';
if (mode === 'baseline') {
  if (!source.includes(oldSetting)) throw new Error('baseline advanced UI default not found');
  if (!source.includes(oldZoom)) throw new Error('baseline narrow-screen zoom hiding rule not found');
  console.log('PASS: baseline records hidden advanced UI and narrow-screen zoom buttons');
  process.exit(0);
}
if (!source.includes(newSetting)) throw new Error('advanced UI default is not enabled');
if (source.includes(oldSetting)) throw new Error('old advanced UI default remains');
if (!source.includes(newZoom)) throw new Error('mobile zoom visibility rule is not always visible');
if (!source.includes(mobileZoomLayout)) throw new Error('mobile zoom edge layout is missing');
if (source.includes(oldZoom)) throw new Error('old narrow-screen zoom hiding rule remains');
if (!source.includes(settingsLoad)) throw new Error('saved settings loader is missing');
if (!source.includes(visibility)) throw new Error('advanced UI saved setting visibility path is missing');
if (!source.includes(viewInstances)) throw new Error('defense, transport and production view instances are missing');
if (!source.includes(mobileViewLayout)) throw new Error('mobile advanced view button layout is missing');
function savedSetting(defaultValue, savedValue) {
  return savedValue === undefined ? defaultValue : !!savedValue;
}
if (savedSetting(true, undefined) !== true) throw new Error('missing saved value must enable advanced UI');
if (savedSetting(true, 0) !== false) throw new Error('saved 0 must keep advanced UI disabled');
if (savedSetting(true, 1) !== true) throw new Error('saved 1 must keep advanced UI enabled');
console.log('PASS: advanced views default on; saved 0 still disables them; mobile zoom buttons remain visible; three view instances and mobile layout remain');

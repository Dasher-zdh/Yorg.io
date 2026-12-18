#!/usr/bin/env node
'use strict';
const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const mode = process.argv[3] || 'modified';
const zoomStart = source.indexOf('Pr=function');
if (zoomStart < 0) throw new Error('ZoomButtonsUI not found');
const zoomEnd = source.indexOf('},e}(),Ir=function()', zoomStart);
if (zoomEnd < 0) throw new Error('ZoomButtonsUI boundary not found');
const zoomBody = source.slice(zoomStart, zoomEnd);
const skillStart = source.indexOf('cr=function');
if (skillStart < 0) throw new Error('GlobalUpgradesDialog not found');
const skillEnd = source.indexOf('},e}(),dr=function()', skillStart);
if (skillEnd < 0) throw new Error('GlobalUpgradesDialog boundary not found');
const skillBody = source.slice(skillStart, skillEnd);

if (mode === 'baseline') {
  const oldLayout = 'Ts.mobileDevice?(this.group.cameraOffset.setTo(e-Ts.ui.screenBorder-44,Math.max(Ts.ui.screenBorderTop+75,t-190)),this.group.visible=!0)';
  if (!zoomBody.includes(oldLayout)) throw new Error('baseline right-side mobile zoom layout not found');
  if (skillBody.includes('this.root.gui.zoombuttonsUi&&(this.root.gui.zoombuttonsUi.group.visible=!e)')) {
    throw new Error('baseline unexpectedly hides zoom controls with skill tree');
  }
  console.log('PASS: baseline mobile zoom controls use the right-side layout and stay visible behind the skill tree');
  process.exit(0);
}

const mobileLayout = 'Ts.mobileDevice?(this.group.cameraOffset.setTo(Ts.ui.screenBorder,Math.max(Ts.ui.screenBorderTop+75,t-190)),this.group.visible=!(this.root.gui&&this.root.gui.uiGlobalUpgradesDialog&&this.root.gui.uiGlobalUpgradesDialog.isDialogOpen()))';
if (!zoomBody.includes(mobileLayout)) throw new Error('left-side mobile layout with dialog guard not found');
const dialogGuard = 'this.root.gui.zoombuttonsUi&&(this.root.gui.zoombuttonsUi.group.visible=!e)';
if (!skillBody.includes(dialogGuard)) throw new Error('skill tree toggle does not update zoom visibility');

const handlerStart = zoomBody.indexOf('e.prototype.onResolutionChanged=function(e,t){');
const handlerEnd = zoomBody.indexOf('},e.prototype.init=function()', handlerStart) + 1;
const handler = zoomBody.slice(handlerStart + 'e.prototype.onResolutionChanged='.length, handlerEnd);
const Ts = {mobileDevice: true, ui: {screenBorder: 10, screenBorderTop: 10}};
const layout = new Function('Ts', `return ${handler}`)(Ts);
function position(width, height, dialogOpen) {
  const state = {root: {gui: {uiGlobalUpgradesDialog: {isDialogOpen: () => dialogOpen}}}, group: {cameraOffset: {setTo(x, y) { state.point = [x, y]; }}, visible: false}};
  layout.call(state, width, height);
  return state;
}
for (const [width, height] of [[480, 800], [360, 640], [800, 360]]) {
  const state = position(width, height, false);
  const [x, y] = state.point;
  if (x !== 10) throw new Error(`mobile zoom controls are not left-anchored for ${width}x${height}: ${x}`);
  if (y < 85 || y > height - 180) throw new Error(`mobile zoom y position is invalid for ${width}x${height}: ${y}`);
  if (!state.group.visible) throw new Error(`controls hidden while skill tree is closed for ${width}x${height}`);
  const openState = position(width, height, true);
  if (openState.group.visible) throw new Error(`controls remain visible while skill tree is open for ${width}x${height}`);
}
const desktop = new Function('Ts', `return ${handler}`)({mobileDevice: false, ui: {screenBorder: 10, screenBorderTop: 10}});
const desktopState = {root: {gui: {}}, group: {cameraOffset: {setTo(x, y) { desktopState.point = [x, y]; }}, visible: false}};
desktop.call(desktopState, 1280, 720);
if (desktopState.point[0] !== 1070 || desktopState.point[1] !== 485) throw new Error(`desktop position changed: ${desktopState.point}`);
console.log('PASS: mobile zoom controls stay at the lower-left edge, hide while the skill tree is open, restore on close, and desktop position is unchanged');

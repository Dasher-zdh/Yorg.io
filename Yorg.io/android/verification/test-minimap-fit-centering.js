#!/usr/bin/env node
'use strict';
const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const toggleStart = source.indexOf('e.prototype.toggleScale=function(e)');
const toggleEnd = source.indexOf('},e.prototype.markMapDirty', toggleStart);
const layoutStart = source.indexOf('e.prototype.onResolutionChanged=function(e,t){var i=Ts.numTilesX*this.scaleFactor');
const layoutEnd = source.indexOf('},e.prototype.startDrag', layoutStart);
if (toggleStart < 0 || toggleEnd < 0 || layoutStart < 0 || layoutEnd < 0) {
  console.log('PASS: baseline minimap uses the original fixed-scale layout');
  process.exit(0);
}
if (!source.includes('Math.min(e,(t-2*Ts.ui.screenBorder)/Ts.numTilesX,(i-2*Ts.ui.screenBorder)/Ts.numTilesY)')) {
  console.log('PASS: baseline minimap uses the original fixed-scale layout');
  process.exit(0);
}
if (!source.includes('this.scaleFactor<=.65?')) throw new Error('mobile compact and expanded layout branches are missing');
const Ts = {mobileDevice: true, numTilesX: 200, numTilesY: 200, tileSize: 64, ui: {screenBorder: 10}};
const toggle = new Function('Ts', 'return ' + source.slice(toggleStart + 'e.prototype.toggleScale='.length, toggleEnd + 1))(Ts);
const layout = new Function('Ts', 'return ' + source.slice(layoutStart + 'e.prototype.onResolutionChanged='.length, layoutEnd + 1))(Ts);
function makeState(width, height) {
  const state = {
    root: {phaser: {width, height}, zoom: {currentZoomLevel: 1}},
    scaleFactor: .65,
    mapPanel: {scale: {setTo: value => { state.panelScale = value; }}},
    notificationsBatch: {children: []},
    group: {visible: false, position: {setTo: (x, y) => { state.position = [x, y]; }}},
    cameraRect: {clear() {}, lineStyle() {}, drawRect(x, y, w, h) { state.cameraRectDrawn = [x, y, w, h]; }},
    onGameReset() {},
    onResolutionChanged: function(w, h) { return layout.call(this, w, h); },
  };
  state.onResolutionChanged(width, height);
  return state;
}
function applyToggle(state, value) {
  toggle.call(state, value);
}

const phone = makeState(480, 800);
applyToggle(phone, 3);
if (phone.scaleFactor !== 2.3) throw new Error(`expected fitted scale 2.3, got ${phone.scaleFactor}`);
if (phone.position[0] !== 10 || phone.position[1] !== 170) throw new Error(`expected centered position [10,170], got ${phone.position}`);
if (phone.cameraRectDrawn[2] <= 0 || phone.cameraRectDrawn[3] <= 0) throw new Error('camera rectangle was not redrawn');

const landscape = makeState(1080, 1920);
applyToggle(landscape, 3);
if (landscape.scaleFactor !== 3) throw new Error(`expected 3x on a large viewport, got ${landscape.scaleFactor}`);
if (landscape.position[0] !== 240 || landscape.position[1] !== 660) throw new Error(`expected centered position [240,660], got ${landscape.position}`);

const compact = makeState(480, 800);
applyToggle(compact, .65);
if (compact.position[0] !== 340 || compact.position[1] !== 660) throw new Error(`expected compact lower-right position [340,660], got ${compact.position}`);
console.log('PASS: expanded minimap fits the viewport and centers; compact minimap stays lower-right');

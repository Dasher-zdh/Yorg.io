#!/usr/bin/env node
'use strict';

const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const mode = process.argv[3] || 'modified';
const constants = 'var yh=fh,kh=.35,wh=5.5,Vh=.3,Ch=!0,qh=Ts.mobileDevice?.6:.3,Sh=3.5,xh=1,Th=!1,Bh=!1;';
const oldConstants = 'var yh=fh,kh=1,wh=3,Vh=.3,Ch=!0,qh=Ts.mobileDevice?.6:.3,Sh=3.5,xh=1,Th=!1,Bh=!1;';
const ratioPinch = 'this.pinchStartZoomLevel*this.currentPinchDistance/a';
const oldPinch = 'this.onMouseWheel(0,-o*Sh)';
const maxFloor = 'o=Math.max(kh,Math.min(wh,Math.min(i,a)))';

if (mode === 'baseline') {
  if (!source.includes(oldConstants)) throw new Error('baseline constants not found');
  if (!source.includes(oldPinch)) throw new Error('baseline pinch implementation not found');
  console.log('PASS: baseline zoom constants and delta pinch implementation recorded');
  process.exit(0);
}

if (!source.includes(constants)) throw new Error('modified zoom range constants not found');
if (!source.includes(ratioPinch)) throw new Error('ratio based pinch target not found');
if (!source.includes('this.pinchStartZoomLevel=this.currentZoomLevel')) throw new Error('pinch start zoom is not captured');
if (!source.includes('o=Math.min(this.maximumWindowZoomLevel,Math.max(kh,o))')) throw new Error('pinch target is not clamped');
if (!source.includes(maxFloor)) throw new Error('window zoom floor does not use kh');
if (source.includes(oldPinch)) throw new Error('old delta pinch implementation remains');

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function pinchTarget(startZoom, startDistance, currentDistance, min, max) {
  return clamp(startZoom * startDistance / currentDistance, min, max);
}
const min = 0.35;
const max = 5.5;
const zoomIn = pinchTarget(1, 200, 400, min, max);
const zoomOut = pinchTarget(1, 200, 100, min, max);
if (zoomIn !== 0.5) throw new Error(`distance increase target mismatch: ${zoomIn}`);
if (zoomOut !== 2) throw new Error(`distance decrease target mismatch: ${zoomOut}`);
if (pinchTarget(1, 200, 1, min, max) !== max) throw new Error('upper pinch clamp mismatch');
if (pinchTarget(1, 200, 10000, min, max) !== min) throw new Error('lower pinch clamp mismatch');
console.log('PASS: zoom range is 0.35..5.5; ratio pinch zooms in/out and clamps at both bounds');

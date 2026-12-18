#!/usr/bin/env node
'use strict';
const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const start = source.indexOf('e.prototype.endDrag=function(){');
const end = source.indexOf('},e.prototype.redrawMap', start);
if (!source.includes('minimapTapStart')) {
  if (source.includes('toggleScale(this.scaleFactor<1?3:.65)')) throw new Error('unexpected zoom callback without tap tracking');
  console.log('PASS: baseline has no mobile minimap tap-to-zoom handler');
  process.exit(0);
}
if (start < 0 || end < 0) throw new Error('minimap tap-to-zoom handler is incomplete');
if (!source.includes('this.toggleScale(this.scaleFactor<1?3:.65)')) throw new Error('mobile minimap tap does not toggle scale');
const method = source.slice(start + 'e.prototype.endDrag='.length, end + 1);
let activeState;
const endDrag = new Function('window', 'Ts', 'return ' + method)({
  mouseTracker: { getPosition: () => ({x: activeState.current[0], y: activeState.current[1]}) },
}, {mobileDevice: true});
const originalNow = Date.now;
let now = 0;
Date.now = () => now;
function state(scale, startPoint, currentPoint) {
  return {
    scaleFactor: scale,
    minimapTapStart: startPoint,
    minimapTapAt: 0,
    dragging: true,
    dragOffset: [1, 2],
    toggleScale: function(value) { this.calls.push(value); },
    current: currentPoint,
  };
}
try {
  const small = state(.65, [100, 100], [102, 101]);
  small.calls = [];
  now = 1200;
  small.minimapTapAt = 1000;
  activeState = small;
  endDrag.call(small);
  if (small.calls.join(',') !== '3') throw new Error('small minimap tap must expand to 3x');
  if (small.dragging || small.dragOffset !== null || small.minimapTapStart !== null) throw new Error('tap state was not cleared');

  const large = state(3, [100, 100], [101, 102]);
  large.calls = [];
  now = 2200;
  large.minimapTapAt = 2000;
  activeState = large;
  endDrag.call(large);
  if (large.calls[0] !== .65) throw new Error('large minimap tap must restore mobile scale');

  const moved = state(.65, [100, 100], [120, 100]);
  moved.calls = [];
  now = 3200;
  moved.minimapTapAt = 3000;
  activeState = moved;
  endDrag.call(moved);
  if (moved.calls.length !== 0) throw new Error('dragging the minimap must not toggle scale');

  console.log('PASS: mobile minimap tap expands to 3x, second tap restores .65x, drag does not zoom');
} finally {
  Date.now = originalNow;
}

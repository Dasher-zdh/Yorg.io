#!/usr/bin/env node
'use strict';

const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const handlerStart = source.indexOf('e.prototype.handleMobilePlacementTap=function(e)');
const handlerEnd = source.indexOf('},e.prototype.placeCurrentPreview', handlerStart) + 1;
const mobileMinimap = source.includes('Ts.mobileDevice?(this.group.visible=!0');

if (handlerStart < 0 || handlerEnd < 0) {
  if (mobileMinimap) throw new Error('Mobile minimap branch exists without double-tap handler');
  if (!source.includes('1===this.scaleFactor?e<940?')) throw new Error('Original minimap layout branch not found');
  console.log('PASS: baseline keeps the original single-tap placement path and narrow-screen minimap hiding path');
  process.exit(0);
}

const handlerSource = source.slice(handlerStart + 'e.prototype.handleMobilePlacementTap='.length, handlerEnd);
const makeHandler = new Function('Ts', `return ${handlerSource}`);
const handler = makeHandler({ mobileDevice: true });
const originalNow = Date.now;
let now = 0;
Date.now = () => now;

function setup(tile) {
  const calls = { placed: 0 };
  const state = {
    getCurrentTileSpacePosition: () => tile.value.slice(),
    placeCurrentPreview: position => { calls.placed += 1; calls.position = position.slice(); },
    mobilePlacementTapPosition: null,
    mobilePlacementTapAt: 0,
  };
  return { state, calls };
}

try {
  const first = setup({ value: [7, 9] });
  now = 1000;
  if (handler.call(first.state, [7, 9]) !== false) throw new Error('first tap must wait for confirmation');
  if (first.calls.placed !== 0) throw new Error('first tap must not build');
  now = 1300;
  if (handler.call(first.state, [7, 9]) !== true) throw new Error('same tile second tap must confirm');
  if (first.calls.placed !== 1 || first.calls.position.join(',') !== '7,9') throw new Error('confirmed tile was not passed to original placement path');
  if (first.state.mobilePlacementTapPosition !== null) throw new Error('confirmation must clear pending tap');

  const moved = setup({ value: [1, 2] });
  now = 2000;
  handler.call(moved.state, [1, 2]);
  moved.state.getCurrentTileSpacePosition = () => [2, 2];
  now = 2200;
  handler.call(moved.state, [2, 2]);
  if (moved.calls.placed !== 0) throw new Error('different tile must not build');

  const expired = setup({ value: [3, 4] });
  now = 3000;
  handler.call(expired.state, [3, 4]);
  now = 3601;
  handler.call(expired.state, [3, 4]);
  if (expired.calls.placed !== 0) throw new Error('expired second tap must not build');

  if (!mobileMinimap) throw new Error('mobile minimap visibility branch not found');
  if (!source.includes('this.scaleFactor=Ts.mobileDevice?.65:1')) throw new Error('mobile minimap scale not configured');
  if (source.includes('text:Gs("kb_cancel_placement")')) throw new Error('mobile bottom cancel control must be removed');
  console.log('PASS: first tap previews; same-tile second tap within 500 ms builds; moved and expired taps do not build; mobile minimap remains visible');
} finally {
  Date.now = originalNow;
}

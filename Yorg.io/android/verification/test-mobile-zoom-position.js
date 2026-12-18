#!/usr/bin/env node
'use strict';
const fs = require('fs');
const source = fs.readFileSync(process.argv[2], 'utf8');
const mode = process.argv[3] || 'modified';
const oldLayout = 'e.prototype.onResolutionChanged=function(e,t){this.group.cameraOffset.setTo(e-Ts.ui.screenBorder-200,t-225-Ts.ui.screenBorder),this.group.visible=!0}';
const mobileLayout = 'Ts.mobileDevice?(this.group.cameraOffset.setTo(e-Ts.ui.screenBorder-44,Math.max(Ts.ui.screenBorderTop+75,t-190)),this.group.visible=!0):(this.group.cameraOffset.setTo(e-Ts.ui.screenBorder-200,t-225-Ts.ui.screenBorder),this.group.visible=!0)';
const start = source.indexOf('e.prototype.onResolutionChanged=function(e,t){', source.indexOf('ZoomButtonsUI'));
const end = source.indexOf('},e.prototype.init=function()', start) + 1;
if (mode === 'baseline') {
  if (!source.slice(start, end).includes(oldLayout)) throw new Error('baseline zoom layout not found');
  console.log('PASS: baseline zoom controls use fixed desktop offsets on mobile');
  process.exit(0);
}
if (!source.slice(start, end).includes(mobileLayout)) throw new Error('mobile edge anchor not found');
const body = source.slice(start + 'e.prototype.onResolutionChanged='.length, end);
const layout = new Function('Ts', `return ${body}`)({mobileDevice:true, ui:{screenBorder:10,screenBorderTop:10}});
function position(width,height) {
  const state={group:{cameraOffset:{setTo(x,y){state.point=[x,y]}},visible:false}};
  layout.call(state,width,height);
  return state;
}
for (const [width,height] of [[480,800],[360,640],[800,360]]) {
  const state=position(width,height);
  const [x,y]=state.point;
  if (x < width-60 || x > width-50) throw new Error(`x anchor misplaced for ${width}x${height}: ${x}`);
  if (y < 85 || y > height-180) throw new Error(`y anchor misplaced for ${width}x${height}: ${y}`);
  if (!state.group.visible) throw new Error(`controls hidden for ${width}x${height}`);
}
const desktop = new Function('Ts', `return ${body}`)({mobileDevice:false,ui:{screenBorder:10,screenBorderTop:10}});
const desktopState={group:{cameraOffset:{setTo(x,y){desktopState.point=[x,y]}},visible:false}};
desktop.call(desktopState,1280,720);
if (desktopState.point[0]!==1070 || desktopState.point[1]!==485) throw new Error(`desktop position changed: ${desktopState.point}`);
console.log('PASS: mobile zoom controls stay at the lower-right edge above the minimap in portrait and landscape; desktop position is unchanged');

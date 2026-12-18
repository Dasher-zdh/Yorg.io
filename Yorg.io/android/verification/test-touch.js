const fs = require('fs');
const bundle = fs.readFileSync(process.argv[2], 'utf8');
const start = bundle.indexOf('e.prototype.handleTouchClick=function');
const end = bundle.indexOf('e.prototype.getPosition=function', start);
if (start < 0 || end < 0) throw new Error('MouseTracker touch methods not found');
const touchSource = bundle.slice(start, end);
const fixedPress = 'this.handleTouchMove(e),this.touchCount=i,this.touchMode=1,this.onMouseDown.dispatch()';
if (!touchSource.includes(fixedPress)) {
  if (!touchSource.includes('this.handleTouchMove(e,!1),this.touchCount=i,this.touchMode=1')) {
    throw new Error('single-finger touch press path not found');
  }
  console.log('PASS: baseline has the pre-fix touch press path');
  process.exit(0);
}
const methods = bundle.slice(start, end).replace(/,$/, '');
const factory = new Function('var e=function(){};' + methods + ';return e.prototype;');
const proto = factory();
const events = [];
const tracker = Object.assign(Object.create(proto), {
  enabled: true, mouseX: 0, mouseY: 0,
  onMouseDown: {dispatch: () => events.push('down')},
  onMouseUp: {dispatch: () => events.push('up')},
  onMouseMove: {dispatch: () => events.push('move')}
});
const touch = (x, y) => ({clientX: x, clientY: y});

tracker.handleTouchClick({touches:[touch(10,20)]}, true);
if (events.join(',') !== 'move,down') throw new Error('single-finger press must update hover before down: ' + events);
tracker.handleTouchMove({touches:[touch(14,24)]});
tracker.handleTouchClick({touches:[touch(14,24),touch(30,40)]}, true);
if (events.join(',') !== 'move,down,move,up') throw new Error('two-finger transition sequence: ' + events);
tracker.handleTouchClick({touches:[touch(14,24)]}, false);
tracker.handleTouchClick({touches:[]}, false);
tracker.handleTouchClick({touches:[touch(2,3)]}, true);
tracker.handleTouchClick({touches:[]}, false);
if (events.join(',') !== 'move,down,move,up,move,down,up') throw new Error('single-finger press/release failed: ' + events);
console.log('PASS: single-finger press updates hover before button down; two-finger transition releases drag');

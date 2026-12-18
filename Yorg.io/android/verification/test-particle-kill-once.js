#!/usr/bin/env node
'use strict';

const fs = require('fs');
const assert = require('assert');
const path = require('path');

const bundlePath = process.argv[2] || 'android/official/game/bundle.js';
const mode = process.argv[3] || 'modified';
const bundle = fs.readFileSync(bundlePath, 'utf8');
const baseline = mode === 'baseline';

function extractFunction(marker, functionStart, from = 0) {
  const markerAt = bundle.indexOf(marker, from);
  assert.notStrictEqual(markerAt, -1, `missing marker ${marker}`);
  const start = bundle.indexOf(functionStart, markerAt);
  assert.notStrictEqual(start, -1, `missing function ${functionStart}`);
  const open = bundle.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = open; i < bundle.length; i += 1) {
    const ch = bundle[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}' && --depth === 0) return bundle.slice(start, i + 1);
  }
  throw new Error(`unclosed function for ${marker}`);
}

const createParticle = new Function('Ye', 'Yi', `return ${extractFunction(
  't.prototype.createParticle=', 'function(e)',
)}`)(Symbol('StorageComponent'), Symbol('TransporterComponent'));

function makeAnimation(value, animations) {
  return {
    value,
    done: null,
    to() { return this; },
    onDone(callback) { this.done = callback; return this; },
    playWhilePaused() { return this; },
    ease() { return this; },
    finish() { assert.ok(this.done); return this.done(); },
  };
}

function makeTransport(options = {}) {
  const animations = [];
  const timers = [];
  const particle = {
    alive: true,
    x: 0,
    y: 0,
    kill() { this.alive = false; },
  };
  const storage = {
    settled: 0,
    resolvePendingResources() { this.settled += 1; },
  };
  const system = {
    animations,
    timers,
    particle,
    storage,
    killCalls: 0,
    root: {
      particles: {
        spawnNew() { return particle; },
        kill(value) {
          thisSystem.killCalls += 1;
          if (!value.alive) throw new Error('tried to kill particle twice on RawIron');
          value.kill();
        },
      },
      animations: {
        animate(value) {
          const animation = makeAnimation(value, animations);
          animations.push(animation);
          return animation;
        },
        animateLinearPath(value) {
          const animation = makeAnimation(value, animations);
          animation.linear = true;
          animations.push(animation);
          return animation;
        },
      },
    },
    computeDuration() { return 100; },
  };
  const thisSystem = system;
  const storageEntity = { getComponent() { return storage; } };
  const entity = {
    resourceClass: { name: 'RawIron' },
    emitterComp: { emitBatchSize: 1 },
    consumer: options.noConsumer ? null : storageEntity,
    startPos: { x: 0, y: 0 },
    endPos: { x: 10, y: 0 },
    stops: [],
  };
  return { system, entity, animations, timers, particle, storage };
}

function withTimerHooks(testCase, action, failTimeout = false) {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  global.setTimeout = callback => {
    if (failTimeout) throw new Error('timer setup failure');
    testCase.timers.push(callback);
    return testCase.timers.length;
  };
  global.clearTimeout = () => {};
  try { return action(); }
  finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
}

function expectDuplicateProtection(label, testCase, action) {
  let error = null;
  try { action(); } catch (caught) { error = caught; }
  if (baseline) {
    assert.ok(error, `${label}: baseline should reproduce duplicate kill`);
    assert.match(error.message, /tried to kill particle twice/);
    console.log(`BASELINE REPRODUCED: ${label}: ${error.message}`);
  } else {
    assert.ifError(error);
    assert.strictEqual(testCase.system.killCalls, 1, `${label}: particle kill must happen once`);
    console.log(`PASS: ${label}: one particle kill, no exception`);
  }
}

function transportCase(label, setup) {
  const testCase = makeTransport(setup.options || {});
  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    withTimerHooks(testCase, () => createParticle.call(testCase.system, testCase.entity), setup.throwTimer);
    expectDuplicateProtection(label, testCase, () => setup.finish(testCase));
    assert.strictEqual(testCase.storage.settled, setup.options && setup.options.noConsumer ? 0 : 1, `${label}: pending resource settles once`);
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
}

transportCase('normal animation callback repeated', {
  finish({ animations }) { animations[0].finish(); animations[0].finish(); },
});
transportCase('timeout followed by late animation callback', {
  finish({ timers, animations }) { timers[0](); animations[0].finish(); },
});
transportCase('catch cleanup followed by late animation callback', {
  throwTimer: true,
  finish({ animations }) { animations[0].finish(); },
});
transportCase('no-consumer fade callback repeated', {
  options: { noConsumer: true },
  finish({ animations }) { animations[0].finish(); animations[1].finish(); animations[1].finish(); },
});

const gu = new Function('o', 'jl', `return ${extractFunction('function gu(e)', 'function gu(e)')}`)(
  (values) => values,
  { easeOutQuint: () => {} },
);
function testUpgradeParticle() {
  const particle = { alpha: 1, angle: 0, scale: { setTo() {} }, alive: true, kill() { this.alive = false; } };
  let callback;
  let killCalls = 0;
  const root = {
    particles: {
      spawnNew() { return particle; },
      kill(value) {
        killCalls += 1;
        if (!value.alive) throw new Error('tried to kill particle twice on AnimLevel0');
        value.kill();
      },
    },
    animations: { animate() { return { to() { return this; }, playWhilePaused() { return this; }, ease() { return this; }, onDone(fn) { callback = fn; return this; } }; } },
  };
  gu({ root, numParticles: 1, minRadius: 1, maxRadius: 1, start: [0, 0], particleClass: {} });
  let error = null;
  try { callback(); callback(); } catch (caught) { error = caught; }
  if (baseline) {
    assert.ok(error, 'baseline should reproduce upgrade particle double kill');
    assert.match(error.message, /tried to kill particle twice/);
    console.log(`BASELINE REPRODUCED: upgrade animation callback: ${error.message}`);
  } else {
    assert.ifError(error);
    assert.strictEqual(killCalls, 1);
    console.log('PASS: upgrade animation callback: one particle kill, no exception');
  }
}

function testGoldDecorativeParticle() {
  const marker = 't.prototype.processEntity=function(e,t){var i=this,a=t.GoldEmitterComponent';
  const goldProcess = new Function('Go', 'Il', 'Ts', 'o', 'bi', `return ${extractFunction(marker, 'function(e,t)')}`)(
    {}, () => [0, 0], { tileSize: 1, radius: { goldOre: 1 } }, () => [0, 0], {},
  );
  const particle = {
    alive: true,
    angle: 0,
    position: { setTo() {} },
    onSpawned() {},
    kill() { this.alive = false; },
  };
  const animations = [];
  let killCalls = 0;
  const timer = { calls: 0, takeTick() { return this.calls++ === 0; } };
  const system = {
    root: {
      map: { findClosestEntityOfClass() { return null; } },
      time: { now: 0 },
      particles: {
        spawnNew() { return particle; },
        kill(value) {
          killCalls += 1;
          if (!value.alive) throw new Error('tried to kill particle twice on MetaGoldMineDecorativeParticle');
          value.kill();
        },
      },
      animations: {
        animate() {
          const animation = { done: null, to() { return this; }, onDone(fn) { this.done = fn; animations.push(this); return this; } };
          return animation;
        },
      },
    },
  };
  const emitter = { GoldEmitterComponent: { maxRadius: 1, maxLifetimeMs: 100, timer } };
  goldProcess.call(system, { worldSpaceTileCenter() { return [0, 0]; }, getTileX() { return 0; }, getTileY() { return 0; } }, emitter);
  let error = null;
  try { animations[0].done(); animations[1].done(); animations[1].done(); } catch (caught) { error = caught; }
  if (baseline) {
    assert.ok(error, 'baseline should reproduce gold decorative particle double kill');
    assert.match(error.message, /tried to kill particle twice/);
    console.log(`BASELINE REPRODUCED: gold decorative animation callback: ${error.message}`);
  } else {
    assert.ifError(error);
    assert.strictEqual(killCalls, 1);
    console.log('PASS: gold decorative animation callback: one particle kill, no exception');
  }
}

testUpgradeParticle();
testGoldDecorativeParticle();
console.log(baseline
  ? 'PASS: baseline reproduces repeated-kill failures in transport, upgrade, and gold-decorative callbacks'
  : 'PASS: transport, upgrade, and gold-decorative particles are destroyed once across repeated callbacks');

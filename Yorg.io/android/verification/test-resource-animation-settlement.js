#!/usr/bin/env node
'use strict';

const fs = require('fs');
const assert = require('assert');

const bundle = fs.readFileSync(process.argv[2] || 'android/official/game/bundle.js', 'utf8');

function extractFunction(marker, functionStart) {
  const assignment = bundle.indexOf(marker);
  assert.notStrictEqual(assignment, -1, `missing ${marker}`);
  const start = bundle.indexOf(functionStart, assignment);
  assert.notStrictEqual(start, -1, `missing ${functionStart}`);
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

const createParticle = new Function(
  'Ye', 'Yi',
  `return ${extractFunction('t.prototype.createParticle=', 'function(e)')}`,
)(Symbol('StorageComponent'), Symbol('TransporterComponent'));

function makeStorage() {
  return {
    pending: { RawIron: 1 },
    resources: { RawIron: 0 },
    resolves: 0,
    resolvePendingResources(name, amount) {
      this.resolves += 1;
      assert.strictEqual(name, 'RawIron');
      assert.strictEqual(amount, 1);
      this.pending[name] -= amount;
      this.resources[name] += amount;
    },
  };
}

function makeConsumer(storage) {
  return {
    getComponent(component) {
      return storage;
    },
  };
}

function makeSystem(options = {}) {
  const timers = [];
  const cleared = [];
  const animations = [];
  const particles = [];
  const storage = makeStorage();
  storage.componentId = Symbol('StorageComponent');
  const consumer = makeConsumer(storage);
  const particle = {
    alive: true,
    exists: true,
    x: 0,
    y: 0,
    kill() {
      this.alive = false;
      this.exists = false;
    },
  };
  const system = {
    timers,
    cleared,
    animations,
    particles,
    storage,
    consumer,
    root: {
      particles: {
        spawnNew() {
          if (options.spawnThrows) throw new Error('spawn failure');
          particles.push(particle);
          return particle;
        },
        kill(value) {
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
    computeDuration() {
      return options.duration === undefined ? 20 : options.duration;
    },
  };
  return system;

  function makeAnimation(value, list) {
    const animation = {
      value,
      linear: false,
      destinations: [],
      done: null,
      to(destination, duration) {
        this.destinations.push({ destination, duration });
        return this;
      },
      onDone(callback) {
        this.done = callback;
        return this;
      },
      finish() {
        assert.ok(this.done, 'animation completion callback must be installed');
        this.done();
      },
    };
    return animation;
  }
}

function withQuietConsole(action) {
  const originalError = console.error;
  const originalWarn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    return action();
  } finally {
    console.error = originalError;
    console.warn = originalWarn;
  }
}

function withTimerHooks(system, action) {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  global.setTimeout = (callback, delay) => {
    system.timers.push({ callback, delay });
    return system.timers.length;
  };
  global.clearTimeout = id => system.cleared.push(id);
  try {
    return action();
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
}

function runTransport(system, stops) {
  const storage = system.storage;
  const consumer = system.consumer;
  const entity = {
    resourceClass: { name: 'RawIron' },
    emitterComp: { emitBatchSize: 1 },
    consumer,
    startPos: { x: 0, y: 0 },
    endPos: { x: 10, y: 0 },
    stops,
  };
  createParticle.call(system, entity);
  return storage;
}

const normal = makeSystem();
withTimerHooks(normal, () => runTransport(normal, []));
assert.strictEqual(normal.animations.length, 1, 'normal path must create an animation');
assert.strictEqual(normal.particles.length, 1, 'normal path must create a transport particle');
normal.animations[0].finish();
normal.animations[0].finish();
assert.strictEqual(normal.storage.resolves, 1, 'normal completion must settle exactly once');
assert.strictEqual(normal.storage.resources.RawIron, 1, 'normal completion moves pending resource to storage');
assert.strictEqual(normal.particles[0].alive, false, 'normal completion kills the particle');

const chained = makeSystem();
withTimerHooks(chained, () => runTransport(chained, [
  { hasComponent: () => true, worldSpaceTileCenter: () => [5, 0], getComponent: () => ({ speed: 1 }) },
]));
assert.strictEqual(chained.animations[0].linear, true, 'transporter chain must use linear path animation');
assert.strictEqual(chained.animations[0].destinations.length, 2, 'chain must include stop and consumer endpoint');
chained.animations[0].finish();
assert.strictEqual(chained.storage.resolves, 1, 'chain completion settles exactly once');

const invalidStop = makeSystem();
withQuietConsole(() => withTimerHooks(
  invalidStop,
  () => runTransport(invalidStop, [{ hasComponent: () => false }]),
));
assert.strictEqual(invalidStop.animations.length, 1, 'invalid stop still gets a particle animation fallback');
invalidStop.animations[0].finish();
assert.strictEqual(invalidStop.storage.resolves, 1, 'invalid stop must not strand pending resources');

const timeout = makeSystem({ duration: 5000 });
withTimerHooks(timeout, () => runTransport(timeout, []));
assert.strictEqual(timeout.timers.length, 1, 'transport path must install a completion timeout');
withQuietConsole(() => timeout.timers[0].callback());
assert.strictEqual(timeout.storage.resolves, 1, 'timeout settles pending resource once');
timeout.animations[0].finish();
assert.strictEqual(timeout.storage.resolves, 1, 'late animation completion cannot settle twice');

const spawnFailure = makeSystem({ spawnThrows: true });
withQuietConsole(() => withTimerHooks(spawnFailure, () => runTransport(spawnFailure, [])));
assert.strictEqual(spawnFailure.storage.resolves, 1, 'particle creation failure must settle pending resource');

const direct = makeSystem();
withTimerHooks(direct, () => runTransport(direct, null));
assert.strictEqual(direct.animations.length, 0, 'direct consumer delivery keeps the original immediate path');
assert.strictEqual(direct.storage.resolves, 1, 'direct consumer delivery settles once');

console.log('PASS: transport animation completion, invalid-path fallback, timeout, and single settlement');

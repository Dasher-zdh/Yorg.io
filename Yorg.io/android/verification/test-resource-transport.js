#!/usr/bin/env node
'use strict';

const fs = require('fs');
const assert = require('assert');

const bundle = fs.readFileSync(process.argv[2] || 'android/official/game/bundle.js', 'utf8');

function extractFunctionAfter(marker, functionStart) {
  const assignment = bundle.indexOf(marker);
  if (assignment < 0) throw new Error(`Could not locate ${marker}`);
  const start = bundle.indexOf(functionStart, assignment);
  if (start < 0) throw new Error(`Could not locate function body for ${marker}`);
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
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}' && --depth === 0) return bundle.slice(start, i + 1);
  }
  throw new Error(`Unclosed function body for ${marker}`);
}

const computeEntityLocal = new Function(
  'Pl', 'od', 'nd', 'sd',
  `return ${extractFunctionAfter('t.prototype.computeEntityLocal=', 'function(e,t)')}`,
)(() => Object.create(null), entity => entity.hash, 'transporter', 'consumer');

const canTransportFromTo = new Function(
  'nd', 'rd', 'sd', 'Ts',
  `return ${extractFunctionAfter('t.prototype.canTransportFromTo=', 'function(e,t,i)')}`,
)('transporter', 'emitter', 'consumer', { radius: { transporter: 2 } });

class Entity {
  constructor(hash, x, kind, resource = null, radius = 0) {
    this.hash = hash;
    this.x = x;
    this.kind = kind;
    this.resource = resource;
    this.radius = radius;
  }

  hasComponentId(id) {
    return id === 'transporter' && this.kind === 'transporter';
  }

  getComponentById(id) {
    if (id === 'transporter' && this.kind === 'transporter') return { speed: 1 };
    if (id === 'emitter' && this.kind === 'emitter') {
      return { resourceClass: { name: this.resource }, spawnMaxRadius: this.radius };
    }
    if (id === 'consumer' && this.kind === 'consumer') {
      return { consumesResources: value => value === this.resource };
    }
    return null;
  }

  tileDistanceTo(other) {
    return Math.hypot(this.x - other.x, (this.y || 0) - (other.y || 0));
  }
}

function makeSystem(entities, edges) {
  const byHash = new Map(entities.map(entity => [entity.hash, entity]));
  const system = {
    nodeNet: edges,
    hashToEntity: hash => byHash.get(hash) || null,
    canTransportFromTo,
    determineTransportSpeed(entity) {
      return entity.hasComponentId('transporter')
        ? entity.getComponentById('transporter').speed
        : 1;
    },
    determineTransportSpeedBetween(first, second) {
      const firstSpeed = this.determineTransportSpeed(first);
      const secondSpeed = this.determineTransportSpeed(second);
      if (first.hasComponentId('transporter') &&
          (second.kind === 'consumer' || second.kind === 'emitter')) {
        return firstSpeed;
      }
      if (second.hasComponentId('transporter') &&
          (first.kind === 'consumer' || first.kind === 'emitter')) {
        return secondSpeed;
      }
      return (firstSpeed + secondSpeed) / 2;
    },
    root: { signals: { consumerNetworkRecomputed: { count: 0, dispatch() { this.count += 1; } } } },
  };
  return system;
}

function runCase(name, entities, edges, source, expectedConsumers, expectedStops) {
  const system = makeSystem(entities, edges);
  const component = {
    resourceClass: { name: source.resource },
    precomputedConsumersDirty: true,
    precomputedPossibleConsumers: null,
  };
  computeEntityLocal.call(system, source, component);
  assert.strictEqual(component.precomputedConsumersDirty, false, `${name}: dirty flag`);
  assert.strictEqual(
    system.root.signals.consumerNetworkRecomputed.count,
    1,
    `${name}: recompute event`,
  );
  assert.deepStrictEqual(
    component.precomputedPossibleConsumers.map(item => item.entity.hash),
    expectedConsumers,
    `${name}: consumers`,
  );
  if (expectedStops) {
    assert.deepStrictEqual(
      component.precomputedPossibleConsumers.map(item => item.stops.map(entity => entity.hash)),
      expectedStops,
      `${name}: stops`,
    );
  }
}

const source = new Entity('source', 0, 'emitter', 'iron', 1);
const direct = new Entity('direct', 1, 'consumer', 'iron');
const wrong = new Entity('wrong', 1, 'consumer', 'coal');
runCase(
  'direct consumer and resource filtering',
  [source, direct, wrong],
  { source: { direct: 1, wrong: 1 }, direct: { source: 1 }, wrong: { source: 1 } },
  source,
  ['direct'],
  [[]],
);

const oneSource = new Entity('source', 0, 'emitter', 'iron', 1);
const oneTransporter = new Entity('transporter', 1, 'transporter');
const oneConsumer = new Entity('consumer', 3, 'consumer', 'iron');
runCase(
  'one transporter',
  [oneSource, oneTransporter, oneConsumer],
  {
    source: { transporter: 1 },
    transporter: { source: 1, consumer: 2 },
    consumer: { transporter: 2 },
  },
  oneSource,
  ['consumer'],
  [['transporter']],
);

const chainSource = new Entity('source', 0, 'emitter', 'iron', 1);
const chainA = new Entity('a', 1, 'transporter');
const chainB = new Entity('b', 3, 'transporter');
const chainConsumer = new Entity('consumer', 5, 'consumer', 'iron');
runCase(
  'multiple transporter chain',
  [chainSource, chainA, chainB, chainConsumer],
  {
    source: { a: 1 },
    a: { source: 1, b: 2 },
    b: { a: 2, consumer: 2 },
    consumer: { b: 2 },
  },
  chainSource,
  ['consumer'],
  [['a', 'b']],
);

const boundarySource = new Entity('source', 0, 'emitter', 'iron', 1);
const tooFarTransporter = new Entity('transporter', 2, 'transporter');
const tooFarConsumer = new Entity('consumer', 4, 'consumer', 'iron');
runCase(
  'emitter radius boundary',
  [boundarySource, tooFarTransporter, tooFarConsumer],
  {
    source: { transporter: 2 },
    transporter: { source: 2, consumer: 2 },
    consumer: { transporter: 2 },
  },
  boundarySource,
  [],
  [],
);

const removedSource = new Entity('source', 0, 'emitter', 'iron', 1);
const removedTransporter = new Entity('transporter', 1, 'transporter');
const removedConsumer = new Entity('consumer', 3, 'consumer', 'iron');
const removedSystem = makeSystem(
  [removedSource, removedTransporter, removedConsumer],
  {
    source: { transporter: 1 },
    transporter: { source: 1, consumer: 2 },
    consumer: { transporter: 2 },
  },
);
const removedComponent = {
  resourceClass: { name: 'iron' },
  precomputedConsumersDirty: true,
  precomputedPossibleConsumers: null,
};
computeEntityLocal.call(removedSystem, removedSource, removedComponent);
assert.deepStrictEqual(removedComponent.precomputedPossibleConsumers.map(item => item.entity.hash), ['consumer']);
removedSystem.nodeNet = { source: {}, transporter: {}, consumer: {} };
removedSystem.hashToEntity = hash => (hash === 'source' ? removedSource : null);
removedComponent.precomputedConsumersDirty = true;
computeEntityLocal.call(removedSystem, removedSource, removedComponent);
assert.deepStrictEqual(removedComponent.precomputedPossibleConsumers, [], 'removed consumer must disappear');

if (!bundle.includes('window.__YORG_ANDROID_OFFLINE__')
    || !bundle.includes('"file:"===window.location.protocol')) {
  throw new Error('Android offline worker fallback is missing');
}
if (!bundle.includes('t.prototype.computeEntityLocal=function')) {
  throw new Error('Main-thread resource path calculation is missing');
}

console.log('PASS: direct delivery, resource filtering, transporter chains, radius limits, and consumer removal');

#!/usr/bin/env node
'use strict';

const fs = require('fs');
const assert = require('assert');

const bundlePath = process.argv[2] || 'android/official/game/bundle.js';
const bundle = fs.readFileSync(bundlePath, 'utf8');

function extractFunction(marker, functionStart) {
  const assignment = bundle.indexOf(marker);
  assert.notStrictEqual(assignment, -1, `missing ${marker}`);
  const start = bundle.indexOf(functionStart, assignment);
  assert.notStrictEqual(start, -1, `missing function for ${marker}`);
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

const canTransportFromTo = new Function(
  'nd', 'rd', 'sd', 'Ts',
  `return ${extractFunction('t.prototype.canTransportFromTo=', 'function(e,t,i)')}`,
)('transporter', 'emitter', 'consumer', { radius: { transporter: 2 } });

const computeEntityLocal = new Function(
  'Pl', 'od', 'nd', 'sd',
  `return ${extractFunction('t.prototype.computeEntityLocal=', 'function(e,t)')}`,
)(() => Object.create(null), entity => entity.hash, 'transporter', 'consumer');

class Entity {
  constructor(hash, x, kind, resource = null, radius = 0, speed = 1, y = 0) {
    Object.assign(this, { hash, x, y, kind, resource, radius, speed });
  }

  hasComponentId(id) {
    return id === 'transporter' && this.kind === 'transporter';
  }

  getComponentById(id) {
    if (id === 'transporter' && this.kind === 'transporter') return { speed: this.speed };
    if (id === 'emitter' && this.kind === 'emitter') {
      return { resourceClass: { name: this.resource }, spawnMaxRadius: this.radius };
    }
    if (id === 'consumer' && this.kind === 'consumer') {
      return { consumesResources: value => value === this.resource };
    }
    return null;
  }

  tileDistanceTo(other) {
    return Math.hypot(this.x - other.x, this.y - other.y);
  }
}

function speedBetween(first, second) {
  const firstSpeed = first.kind === 'transporter' ? first.speed : 1;
  const secondSpeed = second.kind === 'transporter' ? second.speed : 1;
  if (first.kind === 'transporter' && ['consumer', 'emitter'].includes(second.kind)) return firstSpeed;
  if (second.kind === 'transporter' && ['consumer', 'emitter'].includes(first.kind)) return secondSpeed;
  return (firstSpeed + secondSpeed) / 2;
}

function workerEquivalent(source, entities, net) {
  const byHash = new Map(entities.map(entity => [entity.hash, entity]));
  const travel = Object.create(null);
  const ends = Object.create(null);
  travel[source.hash] = 0;
  const stack = [[source.hash, 0]];
  while (stack.length) {
    const [hash, distance] = stack.pop();
    const from = byHash.get(hash);
    for (const nextHash of Object.keys(net[hash] || {})) {
      const to = byHash.get(nextHash);
      const nextDistance = distance + net[hash][nextHash];
      if (!to || (travel[nextHash] !== undefined && travel[nextHash] <= nextDistance)) continue;
      if (!canTransportFromTo(from, to, source.resource)) continue;
      travel[nextHash] = nextDistance;
      if (to.kind === 'transporter') stack.push([nextHash, nextDistance]);
      if (to.kind === 'consumer' && to.resource === source.resource) ends[nextHash] = nextDistance;
    }
  }

  function backtrack(targetHash) {
    const stops = [];
    let currentHash = targetHash;
    let guard = 999;
    while (currentHash !== source.hash && guard-- > 0) {
      const current = byHash.get(currentHash);
      let bestHash = null;
      let bestCost = 1e20;
      for (const previousHash of Object.keys(net[currentHash] || {})) {
        const previous = byHash.get(previousHash);
        if (!previous || travel[previousHash] === undefined) continue;
        const cost = travel[previousHash] + current.tileDistanceTo(previous) / speedBetween(current, previous);
        if (cost < bestCost && canTransportFromTo(previous, current, source.resource)) {
          bestCost = cost;
          bestHash = previousHash;
        }
      }
      if (bestHash === null) return null;
      if (bestHash !== source.hash && bestHash !== targetHash) stops.push(bestHash);
      currentHash = bestHash;
    }
    return currentHash === source.hash ? stops.reverse() : null;
  }

  return Object.keys(ends).flatMap(hash => {
    const stops = backtrack(hash);
    return stops === null ? [] : [{ entity: hash, stops }];
  });
}

function runCase(name, entities, net, source, expected) {
  const byHash = new Map(entities.map(entity => [entity.hash, entity]));
  const system = {
    nodeNet: net,
    root: { signals: { consumerNetworkRecomputed: { dispatch() {} } } },
    hashToEntity: hash => byHash.get(hash) || null,
    canTransportFromTo,
    determineTransportSpeed: entity => entity.kind === 'transporter' ? entity.speed : 1,
    determineTransportSpeedBetween: speedBetween,
  };
  const component = {
    resourceClass: { name: source.resource },
    precomputedConsumersDirty: true,
    precomputedPossibleConsumers: null,
  };
  computeEntityLocal.call(system, source, component);

  const actual = component.precomputedPossibleConsumers.map(item => ({
    entity: item.entity.hash,
    stops: item.stops.map(stop => stop.hash),
  })).sort((a, b) => a.entity.localeCompare(b.entity));
  const reference = workerEquivalent(source, entities, net)
    .map(item => ({ entity: item.entity, stops: item.stops }))
    .sort((a, b) => a.entity.localeCompare(b.entity));
  assert.deepStrictEqual(actual, reference, `${name}: local algorithm must match original worker`);
  if (expected) assert.deepStrictEqual(actual, expected, `${name}: expected route`);
  assert.strictEqual(component.precomputedConsumersDirty, false, `${name}: dirty flag cleared`);
}

const cases = [
  {
    name: 'direct consumer',
    entities: [new Entity('s', 0, 'emitter', 'iron', 1), new Entity('c', 1, 'consumer', 'iron')],
    net: { s: { c: 1 }, c: { s: 1 } },
    source: new Entity('s', 0, 'emitter', 'iron', 1),
    expected: [{ entity: 'c', stops: [] }],
  },
  {
    name: 'transporter chain',
    entities: [new Entity('s', 0, 'emitter', 'iron', 1), new Entity('a', 1, 'transporter'),
      new Entity('b', 2.5, 'transporter', null, 0, 2), new Entity('c', 4, 'consumer', 'iron')],
    net: { s: { a: 1 }, a: { s: 1, b: 1.5 }, b: { a: 1.5, c: 0.75 }, c: { b: 0.75 } },
    source: new Entity('s', 0, 'emitter', 'iron', 1),
    expected: [{ entity: 'c', stops: ['a', 'b'] }],
  },
  {
    name: 'alternate routes and heterogeneous speed',
    entities: [new Entity('s', 0, 'emitter', 'iron', 1), new Entity('slow', 1, 'transporter', null, 0, 0.5),
      new Entity('fast', 1, 'transporter', null, 0, 3), new Entity('c', 2, 'consumer', 'iron')],
    net: { s: { slow: 1, fast: 1 }, slow: { s: 1, c: 1 }, fast: { s: 1, c: 1 }, c: { slow: 1, fast: 1 } },
    source: new Entity('s', 0, 'emitter', 'iron', 1),
  },
  {
    name: 'multiple consumer endpoints and resource filter',
    entities: [new Entity('s', 0, 'emitter', 'iron', 2), new Entity('t', 1, 'transporter'),
      new Entity('c1', 2, 'consumer', 'iron'), new Entity('c2', 3, 'consumer', 'iron'),
      new Entity('wrong', 2, 'consumer', 'coal')],
    net: { s: { t: 1 }, t: { s: 1, c1: 1, c2: 2, wrong: 1 }, c1: { t: 1 }, c2: { t: 2 }, wrong: { t: 1 } },
    source: new Entity('s', 0, 'emitter', 'iron', 2),
  },
  {
    name: 'cycle with no repeated route',
    entities: [new Entity('s', 0, 'emitter', 'iron', 1), new Entity('a', 1, 'transporter'),
      new Entity('b', 1, 'transporter', null, 0, 2), new Entity('c', 2, 'consumer', 'iron')],
    net: { s: { a: 1 }, a: { s: 1, b: 1, c: 2 }, b: { a: 1, c: 1 }, c: { a: 2, b: 1 } },
    source: new Entity('s', 0, 'emitter', 'iron', 1),
  },
  {
    name: 'emitter radius excludes first connection',
    entities: [new Entity('s', 0, 'emitter', 'iron', 1), new Entity('a', 2, 'transporter'),
      new Entity('c', 3, 'consumer', 'iron')],
    net: { s: { a: 2 }, a: { s: 2, c: 1 }, c: { a: 1 } },
    source: new Entity('s', 0, 'emitter', 'iron', 1),
    expected: [],
  },
  {
    name: 'missing intermediate entity drops stale path',
    entities: [new Entity('s', 0, 'emitter', 'iron', 1), new Entity('c', 2, 'consumer', 'iron')],
    net: { s: { gone: 1 }, gone: { s: 1, c: 1 }, c: { gone: 1 } },
    source: new Entity('s', 0, 'emitter', 'iron', 1),
    expected: [],
  },
];

for (const item of cases) runCase(item.name, item.entities, item.net, item.source, item.expected);

console.log(`PASS: ${cases.length} local-path cases match original worker route selection and stops`);

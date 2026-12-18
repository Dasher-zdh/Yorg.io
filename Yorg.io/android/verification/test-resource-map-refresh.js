#!/usr/bin/env node
'use strict';

const fs = require('fs');
const assert = require('assert');

const bundle = fs.readFileSync(process.argv[2] || 'android/official/game/bundle.js', 'utf8');

function extract(marker, startText) {
  const assignment = bundle.indexOf(marker);
  assert.notStrictEqual(assignment, -1, `missing ${marker}`);
  const start = bundle.indexOf(startText, assignment);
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

const markDirty = new Function(
  'ti', 'rd',
  `return ${extract('t.prototype.markDirty=', 'function()')}`,
)('emitter', 'emitter');

const onMapChanged = new Function(
  'nd', 'rd', 'sd', 'Uu', 'Qu',
  `return ${extract('t.prototype.onMapChanged=', 'function(e,t,i,a)')}`,
)('transporter', 'emitter', 'consumer', 1, 2);

function makeEntity(kind, resourceIds = []) {
  const emitterComponent = kind === 'emitter'
    ? { precomputeConsumers: true, precomputedConsumersDirty: false, resourceClass: { name: 'RawIron' } }
    : null;
  return {
    kind,
    emitterComponent,
    getComponentById(id) {
      if (id === 'emitter') return emitterComponent;
      if (id === 'consumer') return { consumeResourceIds: resourceIds };
      return null;
    },
    hasComponentId(id) { return id === kind; },
  };
}

function makeSystem(emitter) {
  const system = {
    nodeNetDirty: false,
    root: {
      gameStarted: true,
      entityMgr: { getAllEntitiesWithComponent: () => [emitter] },
    },
    hasGlobalTransport: () => false,
    markDirty,
  };
  return system;
}

for (const reason of [1, 2]) {
  const emitter = makeEntity('emitter');
  const system = makeSystem(emitter);
  onMapChanged.call(system, null, null, makeEntity('transporter'), reason);
  assert.strictEqual(system.nodeNetDirty, true, `transporter ${reason}: node net dirty`);
  assert.strictEqual(emitter.emitterComponent.precomputedConsumersDirty, true,
    `transporter ${reason}: emitter route dirty`);
}

for (const reason of [1, 2]) {
  const emitter = makeEntity('emitter');
  const system = makeSystem(emitter);
  onMapChanged.call(system, null, null, makeEntity('consumer', ['RawIron']), reason);
  assert.strictEqual(system.nodeNetDirty, true, `consumer ${reason}: node net dirty`);
  assert.strictEqual(emitter.emitterComponent.precomputedConsumersDirty, true,
    `consumer ${reason}: matching emitter route dirty`);
}

const unrelatedEmitter = makeEntity('emitter');
unrelatedEmitter.emitterComponent.resourceClass.name = 'RawGold';
const changedConsumerSystem = makeSystem(unrelatedEmitter);
onMapChanged.call(changedConsumerSystem, null, null, makeEntity('consumer', ['RawIron']), 1);
assert.strictEqual(unrelatedEmitter.emitterComponent.precomputedConsumersDirty, false,
  'consumer changes invalidate only matching resource emitters');

console.log('PASS: transporter add/remove and consumer add/remove invalidate affected transport paths');

#!/usr/bin/env node
'use strict';

const assert = require('assert');

class Storage {
  constructor(limits, resources = {}) {
    this.limits = { ...limits };
    this.resources = { ...resources };
    this.pending = {};
  }

  getResourceCount(name) { return this.resources[name] || 0; }
  getResourceLimit(name) { return this.limits[name] || 0; }
  haveResourceAmount(name, amount = 1) { return this.getResourceCount(name) >= amount; }
  takeResource(name, amount = 1) {
    if (!this.haveResourceAmount(name, amount)) return false;
    this.resources[name] -= amount;
    return true;
  }
  addPendingResources(name, amount = 1) {
    this.pending[name] = (this.pending[name] || 0) + amount;
    if (this.resources[name] === undefined) this.resources[name] = 0;
  }
  resolvePendingResources(name, amount = 1) {
    if (this.pending[name] === undefined) throw new Error(`resolve: pending resource is null (${name})`);
    if (this.pending[name] < amount) {
      this.pending[name] = 0;
      return;
    }
    this.pending[name] -= amount;
    this.resources[name] = Math.min(
      this.getResourceLimit(name),
      this.getResourceCount(name) + amount,
    );
  }
  hasSpaceLeft(name, amount = 1) {
    return this.getResourceCount(name) + amount + (this.pending[name] || 0) <= this.getResourceLimit(name);
  }
  canBuildRecipe(recipe, multiplier = 1) {
    return Object.entries(recipe).every(([name, amount]) => this.haveResourceAmount(name, amount * multiplier));
  }
  takeRecipe(recipe, multiplier = 1) {
    return Object.entries(recipe).every(([name, amount]) => this.takeResource(name, amount * multiplier));
  }
}

function deliver(emitterStorage, consumerStorage, resource, batch) {
  assert(emitterStorage.haveResourceAmount(resource, batch), 'emitter must have the batch');
  assert(emitterStorage.takeResource(resource, batch), 'emitter takes the batch before transport');
  consumerStorage.addPendingResources(resource, batch);
}

function finishTransport(consumerStorage, resource, batch) {
  consumerStorage.resolvePendingResources(resource, batch);
}

function processOnce(processor, storage, now) {
  const amount = processor.produceAmount * processor.multiplier;
  if (storage.canBuildRecipe(processor.recipe, processor.multiplier) &&
      storage.hasSpaceLeft(processor.produceResource, amount) &&
      processor.startProduction(now)) {
    storage.addPendingResources(processor.produceResource, amount);
    assert(storage.takeRecipe(processor.recipe, processor.multiplier), 'recipe inputs must be taken');
    return true;
  }
  return false;
}

function finishProduction(processor, storage, now) {
  if (!processor.productionQueue.length || now <= processor.productionQueue[0] + processor.processingDurationMs) return false;
  processor.productionQueue.shift();
  storage.resolvePendingResources(processor.produceResource, processor.produceAmount * processor.multiplier);
  return true;
}

const oreStorage = new Storage({ RawIron: 10 }, { RawIron: 10 });
const minerStorage = new Storage({ RawIron: 10, Iron: 10 });
const miner = {
  recipe: { RawIron: 1 },
  produceResource: 'Iron',
  produceAmount: 1,
  multiplier: 1,
  processingDurationMs: 1000,
  productionQueue: [],
  startProduction(now) { this.productionQueue.push(now); return true; },
};
const factoryStorage = new Storage({ Iron: 10, Plates: 10 }, { Iron: 0 });
const factory = {
  recipe: { Iron: 1 },
  produceResource: 'Plates',
  produceAmount: 1,
  multiplier: 1,
  processingDurationMs: 1000,
  productionQueue: [],
  startProduction(now) { this.productionQueue.push(now); return true; },
};

deliver(oreStorage, minerStorage, 'RawIron', 1);
assert.deepStrictEqual(oreStorage.resources, { RawIron: 9 }, 'ore storage loses RawIron at emission');
assert.deepStrictEqual(minerStorage.pending, { RawIron: 1 }, 'miner receives RawIron as pending');
assert.strictEqual(minerStorage.resources.RawIron, 0, 'pending RawIron is not available before arrival');

finishTransport(minerStorage, 'RawIron', 1);
assert.deepStrictEqual(minerStorage.pending, { RawIron: 0 }, 'miner pending RawIron resolves');
assert.strictEqual(minerStorage.resources.RawIron, 1, 'miner receives RawIron on particle arrival');
assert.strictEqual(processOnce(miner, minerStorage, 0), true, 'miner starts after RawIron arrives');
assert.strictEqual(minerStorage.resources.RawIron, 0, 'miner takes recipe input when production starts');
assert.strictEqual(minerStorage.pending.Iron, 1, 'miner output remains pending during production');
assert.strictEqual(finishProduction(miner, minerStorage, 1001), true, 'miner completes after processing duration');
assert.strictEqual(minerStorage.pending.Iron, 0, 'miner output pending resolves');
assert.strictEqual(minerStorage.resources.Iron, 1, 'miner stores produced Iron');

deliver(minerStorage, factoryStorage, 'Iron', 1);
assert.strictEqual(minerStorage.resources.Iron, 0, 'miner output is taken for the next transport batch');
assert.strictEqual(factoryStorage.pending.Iron, 1, 'factory receives Iron as pending');
finishTransport(factoryStorage, 'Iron', 1);
assert.strictEqual(factoryStorage.resources.Iron, 1, 'factory receives Iron on arrival');
assert.strictEqual(processOnce(factory, factoryStorage, 2000), true, 'factory starts after transport arrival');
assert.strictEqual(factoryStorage.resources.Iron, 0, 'factory takes Iron for its recipe');
assert.strictEqual(factoryStorage.pending.Plates, 1, 'factory output is pending during production');
assert.strictEqual(finishProduction(factory, factoryStorage, 3001), true, 'factory completes production');
assert.strictEqual(factoryStorage.resources.Plates, 1, 'factory stores the finished product');

console.log('PASS: RawIron emission, pending transport, miner processing, downstream transport, and product settlement');

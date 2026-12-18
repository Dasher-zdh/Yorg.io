#!/usr/bin/env node
'use strict';

const fs = require('fs');
const crypto = require('crypto');
const assert = require('assert');

const bundlePath = process.argv[2] || 'android/official/game/bundle.js';
const bundle = fs.readFileSync(bundlePath, 'utf8');
const hash = crypto.createHash('sha256').update(bundle).digest('hex');

assert.strictEqual(
  hash,
  '7dc533413c75c20d13761edf1c9e63e0ee7d8918cea25443c54315decd303719',
  'Android game bundle must match the saved official upstream bundle',
);
assert.strictEqual(bundle.includes('computeEntityLocal'), false);
assert.strictEqual(bundle.includes('localOnly="file:"'), false);
assert.notStrictEqual(bundle.indexOf('t.prototype.createParticle=function'), -1);
assert.notStrictEqual(bundle.indexOf('new Worker('), -1);

console.log('PASS: Android game bundle matches official upstream resource logic');

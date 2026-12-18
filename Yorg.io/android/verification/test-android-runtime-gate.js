#!/usr/bin/env node
'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const bundle = fs.readFileSync(process.argv[2] || 'android/official/game/bundle.js', 'utf8');
const start = bundle.indexOf('function rh(e)');
const end = bundle.indexOf('var lh=', start);
assert(start >= 0 && end > start, 'cannot locate hostname runtime gate');
const gate = bundle.slice(start, end);
function run(hostname, androidFlag) {
  const ctx = {
    window: { location: { hostname }, __YORG_ANDROID_OFFLINE__: androidFlag },
    c: { Base64: { decode: value => Buffer.from(value, 'base64').toString('utf8') } },
    nh: true,
  };
  vm.createContext(ctx);
  vm.runInContext(gate, ctx);
  vm.runInContext('sh()', ctx);
  return ctx.nh;
}
assert.strictEqual(run('appassets.androidplatform.net', true), false,
  'Android marker must enable gameSystems.update by clearing nh');
assert.strictEqual(run('appassets.androidplatform.net', false), true,
  'unknown unmarked origins must retain the original guarded behavior');
assert.strictEqual(run('yorg.io', false), false,
  'official game host behavior must remain unchanged');
console.log('PASS: Android WebView clears the game-update gate; official and unknown-origin behavior is preserved');

#!/usr/bin/env node
'use strict';

const fs = require('fs');
const assert = require('assert');
const path = process.argv[2] || 'android/official/game/bundle.js';
const bundle = fs.readFileSync(path, 'utf8');

assert.ok(
  bundle.includes('window.__YORG_ANDROID_OFFLINE__'),
  'Android offline marker must select local route calculation',
);
assert.ok(
  bundle.includes('"file:"===window.location.protocol||"appassets.androidplatform.net"===window.location.hostname'),
  'file and APK asset origins must select local route calculation',
);
assert.ok(bundle.includes('e.prototype.queue=function(e){if(this.localOnly||0===this.workers.length)return;'),
  'queue must not dispatch to an empty worker pool');
assert.ok(bundle.includes('e.prototype.queueShared=function(){if(this.localOnly)return;'),
  'queueShared must not dispatch in local mode');
assert.ok(bundle.includes('this.workers=[];if(this.localOnly)return;'),
  'refresh must not create workers in local mode');
assert.ok(bundle.includes('t.prototype.computeEntityLocal=function(e,t)'),
  'local route calculation must remain available');
assert.ok(bundle.includes('[ANDROID_FLOW] TRANSPORT_LOCAL'),
  'local route diagnostics must be present');
assert.ok(bundle.includes('[ANDROID_FLOW] CONNECTION_REDRAW'),
  'connection redraw diagnostics must be present');

console.log('PASS: appassets Android origin selects main-thread transport routing and preserves connection diagnostics');

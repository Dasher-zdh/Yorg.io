'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = process.argv[2] || 'android';
const baseline = process.argv[3] === 'baseline';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const bundle = read('official/game/bundle.js');
const activity = read('app/src/main/java/com/matoxsvk/yorgio/MainActivity.java');
const manifest = read('app/src/main/AndroidManifest.xml');
const build = read('build-android.sh');

if (baseline) {
  assert.doesNotMatch(bundle, /__yorgAndroidSave/);
  assert.doesNotMatch(activity, /SAVE_REQUEST|evaluateJavascript/);
  assert.doesNotMatch(manifest, /android:(?:round)?icon=/);
  assert.doesNotMatch(build, /-S "\$ANDROID_DIR\/app\/src\/main\/res"/);
  console.log('PASS: baseline has no Android lifecycle save hook or launcher icon resource wiring');
  process.exit(0);
}

assert.match(bundle, /window\.__yorgAndroidSave=function\(\)/);
assert.match(bundle, /i\.root\.serializer\.updateLastSavegame\(\),i\.root\.savegames\.saveGame\(\)/);
assert.match(bundle, /visibilitychange[\s\S]{0,120}visibilityState[\s\S]{0,100}__yorgAndroidSave/);
assert.match(bundle, /pagehide[\s\S]{0,100}__yorgAndroidSave/);
assert.match(bundle, /e\.prototype\.storeBlob=function\(e,t\)\{this\.root\.persistent\.setString\("savegame_blob_"\+e,t\)\}/);
assert.match(bundle, /e\.prototype\.updateMetadata=function\(\)\{var e=JSON\.stringify\(this\.savegames\);this\.root\.persistent\.setString\("savegame_metadata",e\)\}/);
assert.match(bundle, /window\.localStorage\.setItem\(e,t\.toString\(\)\)/);
assert.match(activity, /protected void onPause\(\)\s*\{\s*requestGameSave\("onPause"\);\s*super\.onPause\(\);/);
assert.match(activity, /gameView\.evaluateJavascript\(/);
assert.match(activity, /"SAVE_REQUEST"/);
assert.match(activity, /"SAVE_RESULT"/);
assert.match(manifest, /android:icon="@drawable\/yorgio_launcher"/);
assert.match(manifest, /android:roundIcon="@drawable\/yorgio_launcher"/);
assert.match(build, /-S "\$ANDROID_DIR\/app\/src\/main\/res"/);

const assignment = bundle.match(/window\.__yorgAndroidSave=function\(\)\{[\s\S]*?\},document\.addEventListener/);
assert.ok(assignment, 'save hook assignment can be isolated');
const persistent = Object.create(null);
let updated = 0;
let saved = 0;
const context = {
  i: { root: {
    gameStarted: true,
    logic: { playerHasPlacedBase: () => true },
    serializer: { updateLastSavegame: () => { updated++; } },
    savegames: { saveGame: () => { saved++; persistent.savegame_metadata = '[{"id":"latest"}]'; persistent.savegame_blob_latest = 'snapshot'; } }
  } },
  window: {},
  console: { log() {}, error() {} }
};
vm.runInNewContext(assignment[0].replace(/,document\.addEventListener[\s\S]*$/, ''), context);
assert.equal(context.window.__yorgAndroidSave(), true);
assert.equal(updated, 1);
assert.equal(saved, 1);
assert.equal(persistent.savegame_metadata, '[{"id":"latest"}]');
assert.equal(persistent.savegame_blob_latest, 'snapshot');
context.i.root.logic.playerHasPlacedBase = () => false;
assert.equal(context.window.__yorgAndroidSave(), false);
assert.equal(updated, 1, 'unstarted map is not serialized');
assert.equal(saved, 1, 'unstarted map does not create an empty save');
context.i.root.logic.playerHasPlacedBase = () => { throw new Error('test failure'); };
assert.equal(context.window.__yorgAndroidSave(), false, 'save exception is contained');
console.log('PASS: lifecycle save refreshes the snapshot and persists metadata/blob; empty game is skipped; exceptions are contained');

const expected = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [density, size] of Object.entries(expected)) {
  const pngPath = path.join(root, 'app/src/main/res', `drawable-${density}`, 'yorgio_launcher.png');
  const png = fs.readFileSync(pngPath);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${pngPath} is a PNG`);
  assert.equal(png.readUInt32BE(16), size, `${pngPath} width`);
  assert.equal(png.readUInt32BE(20), size, `${pngPath} height`);
}
console.log('PASS: launcher PNG resources exist at mdpi through xxxhdpi sizes');

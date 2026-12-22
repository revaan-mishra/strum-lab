// Validate generated synthetic backups with the application's actual parser.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
global.element = () => null;
for (const name of ['music', 'coach', 'charts'])
  vm.runInThisContext(fs.readFileSync(`web/${name}.js`, 'utf8'));
const { timeline } = require('../engine.ts');
const backup = JSON.parse(fs.readFileSync(0, 'utf8'));
assert.equal(backup.format, 'SL2');
for (const song of backup.songs) {
  assert.equal(song.quality, 'Chord sketch');
  const events = timeline(song).events;
  assert(events.length > 0);
  if (song.expectedBeats) assert.deepEqual(events.map(e => e.beats), song.expectedBeats);
}

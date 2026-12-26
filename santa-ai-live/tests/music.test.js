// Music theory helpers for the workshop ambience. They are pure so a CPU-only
// sandbox can prove the generated melody does not drift, repeat wrongly or
// schedule notes out of order - the actual sound needs a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bellHz, chordAt, bellStepAt, bellSchedule, SFX, WorkshopMusic } from '../src/music.js';

test('bells follow equal temperament from C5', () => {
  assert.equal(bellHz(0), 523.25);
  assert.ok(Math.abs(bellHz(12) - 1046.5) < 0.01);
  assert.ok(bellHz(7) > 523.25 && bellHz(7) < bellHz(12));
});

test('chords wrap around the progression', () => {
  const first = chordAt(0);
  assert.equal(first.name, 'C');
  assert.equal(first.hz.length, 4);
  assert.equal(chordAt(4).name, chordAt(0).name);
  assert.equal(chordAt(-1).name, 'G');
  assert.ok(chordAt(1).hz.every((hz) => hz > 40 && hz < 800));
});

test('the bell melody wraps and keeps its shape', () => {
  assert.equal(bellStepAt(0), bellStepAt(10));
  assert.ok(bellStepAt(0) <= 12);
  assert.notEqual(bellStepAt(0), bellStepAt(1));
});

test('bell scheduling is ordered, gap-correct and bounded', () => {
  assert.deepEqual(bellSchedule(0, 7.1, 2.4), [0, 2.4, 4.8]);
  assert.deepEqual(bellSchedule(0, 0.1, 2.4), [0]);
  assert.deepEqual(bellSchedule(0, 5, 0), []);
  const long = bellSchedule(10, 30, 2.4);
  assert.ok(long.length >= 8);
  for (let i = 1; i < long.length; i += 1) assert.ok(long[i] > long[i - 1]);
});

test('the ambience stays silent until a gesture unlocks it', () => {
  const music = new WorkshopMusic({ volume: 0.5 });
  assert.equal(music.playing, false);
  assert.equal(music.ctx, null);
  // setMuted/setDuck/setVolume must be safe before start() created any node.
  music.setMuted(true);
  music.setDuck(0.3);
  music.setVolume(0.2);
  music.chime();
  music.stop();
  assert.equal(music.playing, false);
});

test('the event cues are short, ascending and quiet', () => {
  for (const kind of ['join', 'gift', 'like', 'tap']) {
    const cue = SFX[kind];
    assert.ok(cue, `missing cue: ${kind}`);
    assert.ok(cue.notes.length >= 1 && cue.notes.length <= 4);
    assert.ok(cue.level > 0 && cue.level <= 0.15, `${kind} must stay under the voice`);
    assert.ok(cue.dur > 0 && cue.dur <= 0.25);
    for (const hz of cue.notes) assert.ok(hz >= 300 && hz <= 2100, `${kind} tone out of range`);
  }
  assert.deepEqual(SFX.join.notes, [...SFX.join.notes].sort((a, b) => a - b));
  assert.deepEqual(SFX.gift.notes, [...SFX.gift.notes].sort((a, b) => a - b));
  assert.notEqual(SFX.gift.notes[0], SFX.join.notes[0]);
});

test('event cues are silent until the audio context exists', () => {
  const music = new WorkshopMusic();
  assert.equal(music.sfx('gift'), false);
  assert.equal(music.sfx('nonsense'), false);
});

// Music theory helpers for the workshop ambience. They are pure so a CPU-only
// sandbox can prove the generated melody does not drift, repeat wrongly or
// schedule notes out of order - the actual sound needs a real browser.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  bellHz, BPM, BEAT_SECONDS, BAR_SECONDS, JINGLE_BELLS, SFX,
  WorkshopMusic, barChord, melodySchedule, melodySeconds, midiToHz,
} from '../src/music.js';

test('bells follow equal temperament from C5', () => {
  assert.equal(bellHz(0), 523.25);
  assert.ok(Math.abs(bellHz(12) - 1046.5) < 0.01);
  assert.ok(bellHz(7) > 523.25 && bellHz(7) < bellHz(12));
});

test('the background music is Jingle Bells, at a walking tempo', () => {
  const notes = JINGLE_BELLS.map(([n]) => n);
  // The tune opens on E E E (three bells) - the giveaway everyone recognises.
  assert.deepEqual(notes.slice(0, 3), [64, 64, 64]);
  // 1857 tune, public domain: melody only uses the C major scale.
  const scale = new Set([60, 62, 64, 65, 67, 69, 71, 72]);
  for (const n of notes) assert.ok(scale.has(n), `note ${n} left C major`);
  assert.ok(BPM >= 100 && BPM <= 130, 'tempo must stay singable');
  assert.equal(BEAT_SECONDS, 60 / BPM);
});

test('the melody is one 64-beat verse and loops cleanly', () => {
  const beats = JINGLE_BELLS.reduce((sum, [, b]) => sum + b, 0);
  assert.equal(beats, 64);
  assert.ok(Math.abs(melodySeconds() - 64 * (60 / BPM)) < 0.001);
  assert.ok(melodySeconds() > 25 && melodySeconds() < 45);
});

test('note onsets are ordered, contiguous and wrap around the verse', () => {
  const notes = melodySchedule(0, 3);
  assert.ok(notes.length >= 4);
  for (let i = 1; i < notes.length; i += 1) assert.ok(notes[i].at > notes[i - 1].at);
  // No gaps or overlaps: each note starts where the previous one ends.
  for (let i = 1; i < notes.length; i += 1) {
    assert.ok(Math.abs(notes[i].at - (notes[i - 1].at + notes[i - 1].len)) < 0.002);
  }
  assert.ok(notes.every((n) => n.hz > 200 && n.hz < 1200));
  assert.ok(notes.every((n) => n.len > 0 && n.len < 4));
  // Starting past the end of the verse wraps to the beginning of the tune.
  const later = melodySchedule(melodySeconds() + 0.001, melodySeconds() + 2);
  assert.ok(later.length >= 2);
  assert.equal(later[0].hz, notes[0].hz);
  // Empty window and end-before-start are safe.
  assert.deepEqual(melodySchedule(5, 5), []);
  assert.deepEqual(melodySchedule(9, 3), []);
});

test('midiToHz is equal temperament', () => {
  assert.equal(midiToHz(69), 440);
  assert.ok(Math.abs(midiToHz(60) - 261.63) < 0.01);
  assert.ok(Math.abs(midiToHz(81) - 880) < 0.01);
});

test('the pad follows the tune: C, F, C, G by the bar', () => {
  const names = [0, 1, 2, 3].map((bar) => barChord(bar).name);
  assert.deepEqual(names, ['C', 'F', 'C', 'G']);
  assert.equal(barChord(4).name, 'C');
  assert.equal(barChord(-1).name, 'G');
  assert.ok(barChord(1).hz.every((hz) => hz > 40 && hz < 800));
  assert.equal(BAR_SECONDS, 4 * BEAT_SECONDS);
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

test('the ambience contains no noise generator (no fire hiss, no static)', () => {
  const src = readFileSync(new URL('../src/music.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /createBuffer|getChannelData|crackle|BufferSource/i, 'the fireplace hiss must not come back');
  assert.doesNotMatch(src, /Math\.random\(\) < /, 'no random noise samples');
  assert.match(src, /JINGLE_BELLS/);
});

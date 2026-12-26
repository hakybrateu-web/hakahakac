import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { textToVisemes, msForChar } from '../src/lipsync/textTimeline.js';
import { weightsToMouth } from '../src/lipsync/mouth.js';
import { parseVisemeModel } from '../src/vendor/viseme/visemeModel.js';
import { VisemeDetector } from '../src/vendor/viseme/visemeDetector.js';
import { buildSegments, mouthAt } from '../src/vendor/viseme/coarticulation.js';

const modelBuf = fs.readFileSync(new URL('../public/assets/models/viseme-model.bin', import.meta.url));
const arrayBuffer = modelBuf.buffer.slice(modelBuf.byteOffset, modelBuf.byteOffset + modelBuf.byteLength);

test('the vendored viseme model loads and has the expected shape', () => {
  const model = parseVisemeModel(arrayBuffer);
  assert.equal(model.SR, 16000);
  assert.equal(model.N_MELS, 80);
  assert.equal(model.classes, 22, '22 viseme classes');
  const names = Object.keys(model.tensors);
  assert.ok(names.includes('out.weight') && names.includes('out.bias'));
  assert.equal(model.tensors['out.bias'].length, 22);
  // 22 classes * 128 channels of classifier weights.
  assert.equal(model.tensors['out.weight'].length, 22 * model.channels);
});

test('the neural detector produces monotonic viseme events from real audio samples', () => {
  const model = parseVisemeModel(arrayBuffer);
  const events = [];
  const detector = new VisemeDetector(model, 16000, 0, (e) => events.push(e));
  const seconds = 2;
  const n = 16000 * seconds;
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / 16000;
    const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * t);
    samples[i] =
      0.35 * env * (Math.sin(2 * Math.PI * 140 * t) + 0.5 * Math.sin(2 * Math.PI * 280 * t) + 0.25 * Math.sin(2 * Math.PI * 700 * t));
  }
  detector.push(samples);
  detector.flush();
  assert.ok(events.length >= 1, 'expected at least one viseme event');
  assert.ok(events.length < 400, 'event stream should be sparse, got ' + events.length);
  for (let i = 0; i < events.length; i++) {
    assert.ok(Number.isInteger(events[i].id));
    assert.ok(events[i].id >= 0 && events[i].id <= 21);
    if (i) assert.ok(events[i].ms >= events[i - 1].ms, 'timestamps must not go backwards');
  }
  assert.ok(events.every((e) => Number.isFinite(e.ms)));
});

test('text timeline covers a full sentence and keeps characters ordered', () => {
  const { events, charMap, durationMs } = textToVisemes('Hello Ana, do you want a present?');
  assert.ok(events.length > 10);
  assert.ok(durationMs > 1200 && durationMs < 12000, 'duration ' + durationMs);
  assert.deepEqual(events[events.length - 1], { id: 0, ms: durationMs });
  assert.ok(charMap.length > 8);
  for (let i = 1; i < charMap.length; i++) {
    assert.ok(charMap[i].char >= charMap[i - 1].char);
    assert.ok(charMap[i].ms >= charMap[i - 1].ms);
  }
  assert.equal(msForChar(charMap, 0), charMap[0].ms);
  assert.ok(msForChar(charMap, 9999) >= charMap[charMap.length - 1].ms);
});

test('slower speech rate stretches the timeline', () => {
  const fast = textToVisemes('Merry Christmas everybody', { rate: 1.4 });
  const slow = textToVisemes('Merry Christmas everybody', { rate: 0.7 });
  assert.ok(slow.durationMs > fast.durationMs);
});

test('coarticulation turns visemes into mouth weights Santa can pose', () => {
  const { events, durationMs } = textToVisemes('Mama made me a merry marzipan');
  const segments = buildSegments(events);
  assert.ok(segments.length > 3);
  for (let i = 1; i < segments.length; i++) assert.ok(segments[i].start >= segments[i - 1].start);
  const mid = mouthAt(segments, durationMs * 0.5);
  assert.ok(Object.keys(mid).length > 0);
  for (const v of Object.values(mid)) assert.ok(v >= 0 && v <= 1.01, 'weight out of range: ' + v);
  const silent = mouthAt(segments, durationMs + 5000);
  assert.deepEqual(silent, {});
});

test('Oculus weights map onto the rig mouth controls within range', () => {
  const open = weightsToMouth({ aa: 1 });
  assert.ok(open.jawOpen > 0.8);
  const closed = weightsToMouth({ PP: 1 });
  assert.ok(closed.jawOpen < 0.2);
  assert.ok(closed.lipPress > 0.9);
  const round = weightsToMouth({ O: 1 });
  assert.ok(round.mouthRound > 0.8);
  const wide = weightsToMouth({ I: 1 });
  assert.ok(wide.mouthWide > 0.8);
  for (const w of [open, closed, round, wide, weightsToMouth({})]) {
    for (const v of Object.values(w)) assert.ok(v >= 0 && v <= 1);
  }
  assert.ok(weightsToMouth({}).smile > 0);
});

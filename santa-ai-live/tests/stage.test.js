// Geometry/rig checks that need no GPU: they catch a broken Santa or a stage that
// silently lost its props, which is exactly the kind of bug a CPU-only sandbox can
// still prove. Rendering itself is checked with scripts/preview.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildSanta, countTriangles } from '../src/santa/model.js';
import { SantaAnimator } from '../src/santa/animate.js';
import { buildWorkshop, stageCamera } from '../src/scene.js';
import { sanitizeMouth } from '../src/lipsync/mouth.js';

const santa = buildSanta({ detail: 1 });

test('the Santa rig exposes every part the animator drives', () => {
  for (const part of ['root', 'body', 'torso', 'head', 'headCore', 'jaw', 'mouthCavity', 'lowerLip', 'tongue', 'beard', 'chestBeard', 'hat', 'hatCone', 'pomPom', 'glasses', 'eyes', 'brows', 'arms']) {
    assert.ok(santa[part], 'missing rig part: ' + part);
  }
  for (const eye of ['left', 'right']) {
    assert.ok(santa.eyes[eye]?.lid, `eye ${eye} needs a lid`);
    assert.ok(santa.eyes[eye]?.iris, `eye ${eye} needs an iris`);
  }
  for (const arm of ['left', 'right']) {
    assert.ok(santa.arms[arm]?.shoulder && santa.arms[arm]?.hand, `arm ${arm} is incomplete`);
  }
});

test('Santa stays inside an Android-friendly triangle budget', () => {
  const tris = countTriangles(santa.root);
  assert.ok(tris > 8000, 'Santa looks too simple: ' + tris);
  assert.ok(tris < 90000, 'Santa is too heavy for an Honor 8X: ' + tris);
  let meshes = 0;
  santa.root.traverse((o) => (meshes += o.isMesh ? 1 : 0));
  assert.ok(meshes < 180, 'too many draw calls: ' + meshes);
});

test('the workshop builds its room, fire, tree, snow window and garland', () => {
  const scene = new THREE.Scene();
  const built = buildWorkshop(scene, 'medium');
  for (const key of ['lights', 'fireplace', 'tree', 'windowObj', 'garland']) assert.ok(built[key], 'missing ' + key);
  assert.ok(built.lights.key && built.lights.fire && built.lights.rim, 'lighting rig incomplete');
  assert.ok(built.fireplace.flames.length >= 2, 'fire needs flames');
  assert.ok(built.tree.star, 'tree needs a star');
  assert.ok(built.windowObj.points.geometry.attributes.position.count > 100, 'snow needs particles');
  assert.ok(built.garland.bulbs.count > 10, 'garland needs bulbs');
  const tris = countTriangles(scene);
  assert.ok(tris < 240000, 'workshop is too heavy: ' + tris);
  let shadowCasters = 0;
  scene.traverse((o) => {
    if (o.isLight && o.castShadow) shadowCasters++;
  });
  assert.equal(shadowCasters, 1, 'exactly one shadow-casting light keeps mobile GPUs happy');
});

test('the stage camera keeps Santa framed from portrait to desktop', () => {
  for (const aspect of [9 / 16, 3 / 4, 16 / 9]) {
    const cam = stageCamera(aspect, 38);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    assert.ok(cam.position.z >= 4.2 && cam.position.z <= 7.2, 'distance out of range for ' + aspect);
    const head = new THREE.Vector3(0, 2.35, 0.3).project(cam);
    const boots = new THREE.Vector3(0, 0.02, 0.3).project(cam);
    assert.ok(Math.abs(head.y) < 1 && Math.abs(boots.y) < 1, `Santa is cut off at aspect ${aspect}`);
    assert.ok(head.y > boots.y, 'head must be above boots');
    // In portrait, Santa should fill a good share of the height without touching the edges.
    if (aspect === 9 / 16) {
      const height = (head.y - boots.y) / 2; // NDC is 0..2 total
      assert.ok(height > 0.55 && height < 0.95, 'portrait framing is off: ' + height.toFixed(2));
    }
  }
});

test('blink, jaw and gestures actually move the rig', () => {
  const animator = new SantaAnimator(santa, { reduced: false });
  const restJaw = santa.jaw.rotation.x;
  animator.setSpeaking(true, 'laughing');
  assert.equal(animator.mood, 'laughing');
  for (let i = 0; i < 20; i++) {
    animator.update(1 / 30, { mouth: { jawOpen: 0.8, mouthWide: 0.3, mouthRound: 0.2, lipPress: 0, smile: 0.4 }, energy: 0.6, speaking: true });
  }
  assert.notEqual(santa.jaw.rotation.x, restJaw, 'jaw must move with speech');

  const lidRest = santa.eyes.left.lid.position.y;
  animator.blinkAt = 0;
  let blinked = false;
  for (let i = 0; i < 60; i++) {
    animator.update(1 / 30, { mouth: null, speaking: false });
    if (Math.abs(santa.eyes.left.lid.position.y - lidRest) > 0.002) blinked = true;
  }
  assert.ok(blinked, 'eyes must blink');

  assert.equal(animator.playGesture('wave'), true);
  assert.equal(animator.playGesture('not-a-gesture'), false);
  for (let i = 0; i < 10; i++) animator.update(1 / 30, {});
  assert.ok(animator.gestures.length >= 1, 'wave gesture should be running');

  animator.setSpeaking(false, 'warm');
  for (let i = 0; i < 40; i++) animator.update(1 / 30, { mouth: null, speaking: false });
  assert.ok(Math.abs(santa.jaw.rotation.x - restJaw) < 0.06, 'mouth should relax after speech');
  assert.equal(animator.setMood('not-a-mood'), animator.mood, 'unknown moods are ignored');
});

test('reduced motion still animates the face but calms the body', () => {
  const calm = new SantaAnimator(buildSanta({ detail: 0.8 }), { reduced: true });
  assert.equal(calm.reduced, true);
  for (let i = 0; i < 90; i++) calm.update(1 / 30, { mouth: { jawOpen: 0.5 }, speaking: true });
  assert.ok(Number.isFinite(calm.pose.headYaw), 'head pose stays finite');
  assert.ok(Number.isFinite(calm.pose.hop), 'body spring stays finite');
});

test('a broken mouth value can never freeze or warp the face', () => {
  const bad = sanitizeMouth({ jawOpen: NaN, mouthWide: Infinity, mouthRound: 'x', lipPress: -3, smile: 9, brow: 42 });
  for (const key of ['jawOpen', 'mouthWide', 'mouthRound', 'lipPress', 'smile']) {
    assert.ok(Number.isFinite(bad[key]), `${key} must be finite`);
    assert.ok(bad[key] >= 0 && bad[key] <= 1, `${key} must stay in 0..1`);
  }
  assert.ok(bad.brow >= -1 && bad.brow <= 1);
  const empty = sanitizeMouth(undefined);
  assert.equal(empty.jawOpen, 0);
  assert.equal(empty.smile, 0.2);
  // A healthy value must pass through untouched.
  assert.equal(sanitizeMouth({ jawOpen: 0.4, smile: 0.3, brow: 0.5 }).jawOpen, 0.4);
});

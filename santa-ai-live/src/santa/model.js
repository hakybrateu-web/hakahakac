// Santa's body. Built from procedural geometry to match the reference artwork:
// chibi proportions (big head, short round body), a huge white beard that covers
// the chest, red coat with white fur trim, black belt with a big gold buckle,
// round nose, gold spectacles, brown boots and a red hat with a white pom-pom
// drooping to his right.
//
// Why procedural instead of a downloaded GLB: no rigged Santa with a permissive
// licence matched the reference (see docs/ASSETS.md), and this way every part -
// jaw, lips, eyelids, brows, arms - is real geometry we can animate, at a small
// fraction of the polygon count of a scanned character. Nothing here is a flat
// image: the mouth is a cavity with teeth and a tongue, the eyelids slide, and
// the beard moves with the jaw.
import * as THREE from 'three';
import { ellipsoid, taperedTube, fluff, noiseTexture, RoundedBoxGeometry } from './geo.js';

export const COLORS = {
  red: 0xc02a24,
  redDark: 0x91201c,
  fur: 0xf6f1e6,
  furShade: 0xe6ded0,
  skin: 0xf3c6a0,
  skinShade: 0xe7b48c,
  nose: 0xe07a60,
  cheek: 0xeb9b84,
  boot: 0x4a2f20,
  bootSole: 0x2f1d15,
  belt: 0x241f1d,
  gold: 0xd9a940,
  mouth: 0x511519,
  tongue: 0xc05b55,
  teeth: 0xfffaf0,
  eyeWhite: 0xfbf8f2,
  iris: 0x6a4429,
  pupil: 0x120d0a,
  brow: 0xf9f5ec,
};

function materials() {
  const furBump = noiseTexture(96, 0.55, 11);
  const woolBump = noiseTexture(96, 0.3, 23);
  const leatherBump = noiseTexture(96, 0.35, 37);
  const fur = new THREE.MeshStandardMaterial({ color: COLORS.fur, roughness: 0.95, metalness: 0, bumpMap: furBump, bumpScale: 0.05 });
  const red = new THREE.MeshStandardMaterial({ color: COLORS.red, roughness: 0.6, metalness: 0.02, bumpMap: woolBump, bumpScale: 0.014 });
  const skin = new THREE.MeshStandardMaterial({ color: COLORS.skin, roughness: 0.7 });
  const skinShade = new THREE.MeshStandardMaterial({ color: COLORS.skinShade, roughness: 0.75 });
  const nose = new THREE.MeshStandardMaterial({ color: COLORS.nose, roughness: 0.52 });
  const cheek = new THREE.MeshStandardMaterial({ color: COLORS.cheek, roughness: 0.85, transparent: true, opacity: 0.55 });
  const boot = new THREE.MeshStandardMaterial({ color: COLORS.boot, roughness: 0.42, metalness: 0.06, bumpMap: leatherBump, bumpScale: 0.022 });
  const sole = new THREE.MeshStandardMaterial({ color: COLORS.bootSole, roughness: 0.85 });
  const belt = new THREE.MeshStandardMaterial({ color: COLORS.belt, roughness: 0.4, metalness: 0.05, bumpMap: leatherBump, bumpScale: 0.02 });
  const gold = new THREE.MeshStandardMaterial({ color: COLORS.gold, roughness: 0.28, metalness: 0.8 });
  const mouth = new THREE.MeshStandardMaterial({ color: COLORS.mouth, roughness: 0.85 });
  const tongue = new THREE.MeshStandardMaterial({ color: COLORS.tongue, roughness: 0.55 });
  const teeth = new THREE.MeshStandardMaterial({ color: COLORS.teeth, roughness: 0.3 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: COLORS.eyeWhite, roughness: 0.22 });
  const iris = new THREE.MeshStandardMaterial({ color: COLORS.iris, roughness: 0.25 });
  const pupil = new THREE.MeshStandardMaterial({ color: COLORS.pupil, roughness: 0.15 });
  const brow = new THREE.MeshStandardMaterial({ color: COLORS.brow, roughness: 0.96, bumpMap: furBump, bumpScale: 0.025 });
  const eyeGlint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1 });
  return { fur, red, skin, skinShade, nose, cheek, boot, sole, belt, gold, mouth, tongue, teeth, eyeWhite, iris, pupil, brow, eyeGlint };
}

function add(parent, geo, mat, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], name = '', cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

export function buildSanta({ detail = 1 } = {}) {
  const M = materials();
  const seg = Math.max(18, Math.round(26 * detail));
  const root = new THREE.Group();
  root.name = 'santa';
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);

  // ---------------------------------------------------------------- boots + legs
  const bootGeo = new RoundedBoxGeometry(0.23, 0.18, 0.35, 3, 0.08);
  const soleGeo = new RoundedBoxGeometry(0.245, 0.05, 0.38, 2, 0.022);
  const bootTopGeo = new RoundedBoxGeometry(0.2, 0.11, 0.22, 2, 0.05);
  const legGeo = new THREE.CapsuleGeometry(0.13, 0.14, 6, seg);
  const cuffGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, seg, 1, true);
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * 0.19, 0, 0);
    g.name = side < 0 ? 'legR' : 'legL';
    add(g, bootGeo, M.boot, { pos: [0, 0.11, 0.05] });
    add(g, soleGeo, M.sole, { pos: [0, 0.028, 0.055] });
    add(g, bootTopGeo, M.boot, { pos: [0, 0.2, -0.03] });
    add(g, legGeo, M.red, { pos: [0, 0.32, -0.01] });
    add(g, cuffGeo, M.fur, { pos: [0, 0.255, -0.01] });
    body.add(g);
  }

  // ---------------------------------------------------------------- coat / torso
  const torso = new THREE.Group();
  torso.name = 'torso';
  body.add(torso);
  const coatProfile = [
    [0.26, 0.3], [0.4, 0.32], [0.48, 0.38], [0.53, 0.5], [0.555, 0.66],
    [0.55, 0.8], [0.52, 0.9], [0.46, 1.0], [0.37, 1.08], [0.28, 1.14], [0.2, 1.18],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const coat = add(torso, new THREE.LatheGeometry(coatProfile, Math.max(28, seg + 8)), M.red, { name: 'coat', receive: true });
  coat.material.side = THREE.DoubleSide;

  add(torso, new THREE.CylinderGeometry(0.515, 0.545, 0.15, seg + 10, 1, true), M.fur, { pos: [0, 0.39, 0], receive: true });
  add(torso, new THREE.CylinderGeometry(0.562, 0.562, 0.115, seg + 10, 1, true), M.belt, { pos: [0, 0.63, 0] });
  const buckle = new THREE.Group();
  buckle.position.set(0, 0.63, 0.555);
  torso.add(buckle);
  add(buckle, new RoundedBoxGeometry(0.225, 0.185, 0.038, 3, 0.024), M.gold, { pos: [0, 0, 0] });
  add(buckle, new RoundedBoxGeometry(0.132, 0.098, 0.05, 2, 0.014), M.belt, { pos: [0, 0, 0.008] });
  add(buckle, new RoundedBoxGeometry(0.024, 0.11, 0.022, 2, 0.006), M.gold, { pos: [-0.004, 0, 0.03] });
  add(torso, new RoundedBoxGeometry(0.11, 0.26, 0.05, 3, 0.026), M.fur, { pos: [0, 0.49, 0.5], rot: [0.07, 0, 0] });
  // fur collar around the neck, peeking out under the beard
  add(torso, new THREE.TorusGeometry(0.2, 0.055, 10, seg), M.fur, { pos: [0, 1.14, 0.02], rot: [Math.PI / 2.25, 0, 0] });

  // ---------------------------------------------------------------- arms
  const arms = {};
  for (const side of [-1, 1]) {
    const isLeft = side > 0;
    const shoulder = new THREE.Group();
    shoulder.name = isLeft ? 'shoulderL' : 'shoulderR';
    shoulder.position.set(side * 0.5, 0.96, 0);
    body.add(shoulder);
    add(shoulder, ellipsoid(0.155, seg, 18), M.red, { pos: [0, 0.015, 0] });
    add(shoulder, new THREE.CapsuleGeometry(0.145, 0.14, 6, seg), M.red, { pos: [side * 0.03, -0.14, 0], rot: [0, 0, -side * 0.14] });
    const elbow = new THREE.Group();
    elbow.name = isLeft ? 'elbowL' : 'elbowR';
    elbow.position.set(side * 0.07, -0.28, 0);
    shoulder.add(elbow);
    add(elbow, new THREE.CapsuleGeometry(0.12, 0.1, 6, seg), M.red, { pos: [0, -0.08, 0] });
    add(elbow, new THREE.CylinderGeometry(0.132, 0.132, 0.115, seg, 1, true), M.fur, { pos: [0, -0.172, 0] });
    const hand = new THREE.Group();
    hand.name = isLeft ? 'handL' : 'handR';
    hand.position.set(0, -0.245, 0.015);
    elbow.add(hand);
    add(hand, ellipsoid(0.078, 18, 14), M.skin, { pos: [0, -0.02, 0], scale: [1, 1.1, 0.85] });
    add(hand, ellipsoid(0.036, 12, 10), M.skin, { pos: [side * 0.06, 0.01, 0.03], scale: [0.85, 1.15, 0.75] });
    arms[isLeft ? 'left' : 'right'] = { shoulder, elbow, hand, side };
  }

  // ---------------------------------------------------------------- head
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 1.22, 0);
  body.add(head);
  add(head, new THREE.CylinderGeometry(0.17, 0.2, 0.16, seg, 1, true), M.skinShade, { pos: [0, 0.02, 0] });

  const headCore = new THREE.Group();
  headCore.name = 'headCore';
  headCore.position.set(0, 0.29, 0);
  head.add(headCore);
  add(headCore, ellipsoid(0.42, seg + 8, Math.round(seg * 0.85)), M.skin, { name: 'face', scale: [1, 0.97, 0.93], receive: true });
  // a soft double chin so the head does not look like a ball
  add(headCore, ellipsoid(0.19, 20, 14), M.skinShade, { pos: [0, -0.3, 0.12], scale: [1.05, 0.5, 0.7], cast: false });

  for (const side of [-1, 1]) add(headCore, ellipsoid(0.082, 16, 12), M.skin, { pos: [side * 0.405, 0.02, 0.01], scale: [0.55, 1, 0.85], rot: [0, 0, side * 0.2] });
  for (const side of [-1, 1]) add(headCore, ellipsoid(0.1, 16, 12), M.cheek, { pos: [side * 0.225, -0.02, 0.285], scale: [1, 0.75, 0.4], cast: false });

  // eyes
  const eyes = {};
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.name = side < 0 ? 'eyeR' : 'eyeL';
    eye.position.set(side * 0.135, 0.1, 0.345);
    eye.rotation.y = side * 0.09;
    headCore.add(eye);
    add(eye, ellipsoid(0.053, 18, 14), M.eyeWhite, { scale: [1, 1.08, 0.75] });
    const iris = new THREE.Group();
    iris.position.set(0, 0, 0.033);
    eye.add(iris);
    add(iris, ellipsoid(0.029, 14, 12), M.iris, { scale: [1, 1, 0.5] });
    add(iris, ellipsoid(0.015, 12, 10), M.pupil, { pos: [0, 0, 0.015], scale: [1, 1, 0.5] });
    add(iris, ellipsoid(0.0075, 10, 8), M.eyeGlint, { pos: [-0.011, 0.013, 0.02], cast: false });
    // The lid rests up under the brow and sweeps down over the eye on a blink.
    const lid = add(eye, new THREE.SphereGeometry(0.058, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), M.skin, { pos: [0, 0.052, 0.002], rot: [-0.18, 0, 0], scale: [1, 0.22, 0.66] });
    lid.name = 'lid';
    eyes[side < 0 ? 'right' : 'left'] = { group: eye, iris, lid, white: eye.children[0] };
  }

  // brows: thick white tufts above the glasses
  const brows = {};
  for (const side of [-1, 1]) {
    const b = add(headCore, fluff(ellipsoid(0.095, 16, 10), 0.006, 5 + side), M.brow, { pos: [side * 0.15, 0.205, 0.33], scale: [1.05, 0.32, 0.45], rot: [-0.1, 0, side * 0.2] });
    b.name = side < 0 ? 'browR' : 'browL';
    brows[side < 0 ? 'right' : 'left'] = b;
  }

  // nose
  add(headCore, ellipsoid(0.079, 20, 16), M.nose, { name: 'nose', pos: [0, 0.015, 0.395], scale: [1.1, 0.98, 1] });
  add(headCore, ellipsoid(0.07, 16, 12), M.skinShade, { pos: [0, 0.02, 0.36], scale: [1.2, 0.9, 0.7], cast: false });

  // mouth (cavity + teeth on the head, lip + tongue on the jaw)
  const mouthCavity = add(headCore, ellipsoid(0.082, 20, 14), M.mouth, { name: 'mouthCavity', pos: [0, -0.155, 0.335], scale: [1.2, 0.38, 0.45], cast: false });
  add(headCore, new RoundedBoxGeometry(0.086, 0.024, 0.02, 2, 0.006), M.teeth, { pos: [0, -0.151, 0.362], rot: [0.16, 0, 0], cast: false });
  const jaw = new THREE.Group();
  jaw.name = 'jaw';
  jaw.position.set(0, -0.15, 0);
  headCore.add(jaw);
  const lowerLip = add(jaw, ellipsoid(0.07, 18, 12), M.skinShade, { pos: [0, -0.062, 0.352], scale: [1.22, 0.4, 0.45], cast: false });
  const tongue = add(headCore, ellipsoid(0.047, 16, 12), M.tongue, { pos: [0, -0.2, 0.352], scale: [1, 0.35, 0.5], cast: false });

  // mustache: two curls sweeping out and up, with a gap for the mouth
  for (const side of [-1, 1]) {
    const pts = [
      [0, -0.075, 0.375],
      [side * 0.075, -0.075, 0.385],
      [side * 0.15, -0.05, 0.37],
      [side * 0.205, 0.0, 0.335],
      [side * 0.232, 0.055, 0.29],
    ];
    const geo = taperedTube(pts, (t) => 0.05 * (1 - t * 0.82) + 0.006, 22, 12);
    add(headCore, geo, M.fur, { name: 'mustache' });
  }
  add(headCore, ellipsoid(0.075, 18, 12), M.fur, { pos: [0, -0.08, 0.375], scale: [1.15, 0.58, 0.7] });

  // beard: side lobes, chin lobe and the big chest mass that drapes over the coat
  const beard = new THREE.Group();
  beard.name = 'beard';
  headCore.add(beard);
  add(beard, fluff(ellipsoid(0.2, 24, 18), 0.014, 9), M.fur, { pos: [-0.24, -0.14, 0.2], scale: [0.9, 1.05, 0.85] });
  add(beard, fluff(ellipsoid(0.2, 24, 18), 0.014, 10), M.fur, { pos: [0.24, -0.14, 0.2], scale: [0.9, 1.05, 0.85] });
  add(beard, fluff(ellipsoid(0.21, 24, 18), 0.012, 21), M.fur, { pos: [0, -0.34, 0.26], scale: [1.25, 0.8, 0.72] });
  const chestBeard = add(beard, fluff(ellipsoid(0.44, 30, 24), 0.02, 33), M.fur, { pos: [0, -0.62, 0.3], scale: [1.02, 0.94, 0.62], name: 'chestBeard', cast: true });
  for (let i = 0; i < 7; i++) {
    const a = -1.15 + i * 0.375;
    add(beard, fluff(ellipsoid(0.1, 16, 12), 0.01, 40 + i), M.fur, {
      pos: [Math.sin(a) * 0.27, -0.76 + Math.abs(Math.cos(a)) * 0.03, 0.36 + Math.cos(a) * 0.08],
      scale: [1, 1.1, 0.95],
    });
  }

  // ---------------------------------------------------------------- glasses
  const glasses = new THREE.Group();
  glasses.name = 'glasses';
  headCore.add(glasses);
  for (const side of [-1, 1]) {
    add(glasses, new THREE.TorusGeometry(0.092, 0.009, 8, 30), M.gold, { pos: [side * 0.137, 0.1, 0.405], rot: [0, side * 0.16, 0], cast: false });
    // Keep the arm outside the eyeball (x > 0.19) and in front of the head until
    // it reaches the temple, otherwise it reads as a skewer through the eye.
    const arm = taperedTube(
      [[side * 0.232, 0.108, 0.4], [side * 0.3, 0.112, 0.37], [side * 0.35, 0.105, 0.28], [side * 0.4, 0.07, 0.06]],
      () => 0.006,
      14,
      8,
    );
    add(glasses, arm, M.gold, { cast: false });
  }
  add(glasses, new THREE.CylinderGeometry(0.009, 0.009, 0.04, 8), M.gold, { pos: [0, 0.102, 0.415], rot: [0, 0, Math.PI / 2], cast: false });

  // ---------------------------------------------------------------- hat
  const hat = new THREE.Group();
  hat.name = 'hat';
  headCore.add(hat);
  add(hat, new THREE.TorusGeometry(0.405, 0.072, 12, Math.max(32, seg + 10)), M.fur, { pos: [0, 0.345, 0], rot: [Math.PI / 2, 0, 0] });
  add(hat, new THREE.CylinderGeometry(0.385, 0.405, 0.075, seg + 10, 1, true), M.fur, { pos: [0, 0.32, 0] });
  const hatCurve = [
    [0, 0.345, 0],
    [0.005, 0.49, -0.02],
    [-0.03, 0.62, -0.06],
    [-0.13, 0.7, -0.09],
    [-0.27, 0.705, -0.1],
    [-0.38, 0.62, -0.09],
    [-0.45, 0.51, -0.075],
  ];
  const hatGeo = taperedTube(hatCurve, (t) => 0.34 * Math.pow(1 - t, 0.5) + 0.02, 40, 26);
  const hatCone = add(hat, hatGeo, M.red, { name: 'hatCone' });
  const pomPom = new THREE.Group();
  pomPom.name = 'pomPom';
  pomPom.position.set(-0.475, 0.49, -0.075);
  hat.add(pomPom);
  add(pomPom, fluff(ellipsoid(0.115, 20, 16), 0.016, 71), M.fur);
  add(pomPom, fluff(ellipsoid(0.075, 16, 12), 0.012, 73), M.fur, { pos: [0.035, 0.06, 0.025] });

  root.traverse((o) => {
    if (o.isMesh) o.frustumCulled = true;
  });

  return {
    root,
    body,
    torso,
    head,
    headCore,
    jaw,
    mouthCavity,
    lowerLip,
    tongue,
    beard,
    chestBeard,
    hat,
    hatCone,
    pomPom,
    glasses,
    eyes,
    brows,
    arms,
    legLeft: body.getObjectByName('legL'),
    legRight: body.getObjectByName('legR'),
    materials: M,
  };
}

export function countTriangles(root) {
  let tris = 0;
  root.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
    }
  });
  return Math.round(tris);
}

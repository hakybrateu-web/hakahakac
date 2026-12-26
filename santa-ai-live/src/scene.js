// Santa's workshop: a portrait 9:16 stage, built from procedural geometry and
// procedural textures, tuned to stay cheap on an Honor 8X (one shadow-casting
// light, instanced decorations, no post-processing).
import * as THREE from 'three';
import { buildSanta, countTriangles } from './santa/model.js';
import { SantaAnimator } from './santa/animate.js';
import { ellipsoid, taperedTube, starShape, RoundedBoxGeometry } from './santa/geo.js';

const TAU = Math.PI * 2;

function dataTexture(w, h, paint) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b, a = 255] = paint(x, y, w, h);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

function woodTexture() {
  const base = dataTexture(256, 256, (x, y) => {
    const plank = Math.floor(y / 42);
    const offset = plank % 2 ? 128 : 0;
    const seam = y % 42 < 2 ? 0.55 : 1;
    const grain = 0.82 + 0.18 * Math.sin((x + offset) * 0.08 + Math.sin(y * 0.15) * 2.2) * Math.sin(y * 0.03 + plank);
    const dark = plank % 3 === 0 ? 0.9 : 1;
    const v = 0.34 * grain * dark * seam;
    return [Math.round(120 * v + 26), Math.round(78 * v + 16), Math.round(50 * v + 10)];
  });
  woodTexture.instance = woodTexture.instance || base;
  return base;
}

function brickTexture() {
  return dataTexture(128, 128, (x, y) => {
    const row = Math.floor(y / 26);
    const offset = row % 2 ? 30 : 0;
    const bx = (x + offset) % 60;
    const mortar = y % 26 < 3 || bx < 3 ? 1 : 0;
    const n = ((x * 13 + y * 7) % 17) / 17;
    if (mortar) return [96, 84, 76];
    return [Math.round(122 + n * 34), Math.round(66 + n * 18), Math.round(52 + n * 12)];
  });
}

function roundSprite() {
  return dataTexture(64, 64, (x, y) => {
    const d = Math.hypot(x - 32, y - 32) / 32;
    const a = Math.max(0, 1 - d);
    return [255, 255, 255, Math.round(255 * Math.pow(a, 1.6))];
  });
}

function fireSprite() {
  return dataTexture(64, 96, (x, y) => {
    const dx = (x - 32) / 30;
    const dy = (y - 96) / 96;
    const flame = Math.max(0, 1 - Math.hypot(dx * 1.2, dy * 0.72 + 0.1));
    const core = Math.max(0, 1 - Math.hypot(dx * 2.1, dy * 1.5 + 0.25));
    const a = Math.min(1, flame * 1.3);
    return [255, Math.round(120 + core * 130), Math.round(30 + core * 90), Math.round(230 * a)];
  });
}

function createLights(scene, quality) {
  const hemi = new THREE.HemisphereLight(0x6b4f63, 0x2a170f, 0.75);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffd9ab, 2.0);
  key.position.set(2.6, 4.2, 3.4);
  key.castShadow = quality !== 'low';
  if (key.castShadow) {
    key.shadow.mapSize.set(quality === 'high' ? 1024 : 512, quality === 'high' ? 1024 : 512);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 12;
    key.shadow.camera.left = -3.4;
    key.shadow.camera.right = 3.4;
    key.shadow.camera.top = 3.6;
    key.shadow.camera.bottom = -0.6;
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 2;
  }
  scene.add(key);
  scene.add(key.target);
  key.target.position.set(0, 1.1, 0);

  const fire = new THREE.PointLight(0xff8a3d, 2.2, 7.5, 2);
  fire.position.set(-2.05, 1.0, -1.75);
  scene.add(fire);

  const treeGlow = new THREE.PointLight(0xffb86b, 0.7, 6, 2);
  treeGlow.position.set(2.1, 1.9, -1.5);
  scene.add(treeGlow);

  const rim = new THREE.DirectionalLight(0x8fb6ff, 0.5);
  rim.position.set(-3, 3, -2.4);
  scene.add(rim);
  return { key, fire, treeGlow, rim, hemi };
}

function buildRoom(scene, quality) {
  const room = new THREE.Group();
  room.name = 'room';
  scene.add(room);
  const wood = woodTexture();
  wood.repeat.set(3, 3);
  const floorMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.82, metalness: 0.02, color: 0xd9b78f });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -0.6);
  floor.receiveShadow = true;
  room.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x5a2c33, roughness: 0.9 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), wallMat);
  wall.position.set(0, 3, -3.05);
  wall.receiveShadow = true;
  room.add(wall);

  // wainscoting + beams for depth
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b1d22, roughness: 0.75 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x6b3940, roughness: 0.82 });
  for (let i = -2; i <= 2; i++) {
    const panel = new THREE.Mesh(new RoundedBoxGeometry(1.55, 1.5, 0.09, 2, 0.04), panelMat);
    panel.position.set(i * 1.75, 0.95, -2.99);
    room.add(panel);
  }
  const rail = new THREE.Mesh(new RoundedBoxGeometry(11.6, 0.13, 0.16, 2, 0.03), trimMat);
  rail.position.set(0, 1.78, -2.96);
  room.add(rail);
  const baseboard = new THREE.Mesh(new RoundedBoxGeometry(11.6, 0.22, 0.2, 2, 0.03), trimMat);
  baseboard.position.set(0, 0.11, -2.95);
  room.add(baseboard);

  // ceiling beam + garland hooks
  const beam = new THREE.Mesh(new RoundedBoxGeometry(11.6, 0.3, 0.34, 2, 0.06), trimMat);
  beam.position.set(0, 4.15, -2.85);
  room.add(beam);

  // rug
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x8d1f26, roughness: 0.95 });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.65, 40), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.012, 0.4);
  rug.receiveShadow = true;
  room.add(rug);
  const rugRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.45, 40), new THREE.MeshStandardMaterial({ color: 0xd8b26a, roughness: 0.8, side: THREE.DoubleSide }));
  rugRing.rotation.x = -Math.PI / 2;
  rugRing.position.set(0, 0.016, 0.4);
  room.add(rugRing);

  return { room, wood };
}

function buildChair(scene) {
  const g = new THREE.Group();
  g.position.set(0, 0, -0.95);
  const wood = new THREE.MeshStandardMaterial({ color: 0x5b3520, roughness: 0.6, metalness: 0.03 });
  const cushion = new THREE.MeshStandardMaterial({ color: 0x8f1d24, roughness: 0.85 });
  const back = new THREE.Mesh(new RoundedBoxGeometry(1.36, 1.6, 0.16, 3, 0.07), wood);
  back.position.set(0, 1.02, 0);
  back.receiveShadow = true;
  g.add(back);
  const backPad = new THREE.Mesh(new RoundedBoxGeometry(1.1, 1.3, 0.1, 3, 0.05), cushion);
  backPad.position.set(0, 1.02, 0.1);
  g.add(backPad);
  const seat = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.22, 0.86, 3, 0.06), cushion);
  seat.position.set(0, 0.62, 0.36);
  g.add(seat);
  const seatBase = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.12, 0.92, 2, 0.04), wood);
  seatBase.position.set(0, 0.5, 0.36);
  g.add(seatBase);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.12, 0.9, 2, 0.05), wood);
    arm.position.set(side * 0.68, 0.92, 0.34);
    g.add(arm);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.42, 10), wood);
    post.position.set(side * 0.68, 0.72, 0.72);
    g.add(post);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd7a63c, metalness: 0.7, roughness: 0.3 }));
    finial.position.set(side * 0.7, 0.98, 0.76);
    g.add(finial);
  }
  for (const [x, z] of [[-0.6, -0.05], [0.6, -0.05], [-0.6, 0.72], [0.6, 0.72]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.5, 8), wood);
    leg.position.set(x, 0.25, z);
    g.add(leg);
  }
  // a folded blanket over the arm
  const blanket = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.09, 0.5, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x2f5a45, roughness: 0.95 }));
  blanket.position.set(0.66, 1.0, 0.3);
  blanket.rotation.z = 0.06;
  g.add(blanket);
  scene.add(g);
  return g;
}

function buildFireplace(scene, quality) {
  const g = new THREE.Group();
  g.position.set(-1.5, 0, -1.72);
  g.rotation.y = 0.5;
  const brick = brickTexture();
  brick.repeat.set(2, 2);
  const brickMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95, color: 0xcf9c86 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x77685f, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b2d1c, roughness: 0.8 });

  const body = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.85, 0.55, 2, 0.05), brickMat);
  body.position.set(0, 0.93, 0);
  body.receiveShadow = true;
  body.castShadow = true;
  g.add(body);
  const opening = new THREE.Mesh(new RoundedBoxGeometry(1.15, 1.05, 0.5, 3, 0.18), new THREE.MeshStandardMaterial({ color: 0x140a07, roughness: 1 }));
  opening.position.set(0, 0.62, 0.1);
  g.add(opening);
  const mantel = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.17, 0.72, 2, 0.04), stone);
  mantel.position.set(0, 1.9, 0.03);
  g.add(mantel);
  const hearth = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.12, 0.9, 2, 0.03), stone);
  hearth.position.set(0, 0.06, 0.34);
  g.add(hearth);

  // logs
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.8, 8), woodMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i - 1) * 0.28;
    log.position.set((i - 1) * 0.06, 0.19 + i * 0.09, 0.18);
    g.add(log);
  }

  // flames: additively blended billboards, animated in update
  const fireTex = fireSprite();
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: fireTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: i === 1 ? 0xffd27a : 0xff7a2a,
      opacity: 0.85,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.05), mat);
    plane.position.set((i - 1) * 0.22, 0.62, 0.32 + i * 0.01);
    plane.renderOrder = 2;
    g.add(plane);
    flames.push(plane);
  }
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.4), new THREE.MeshBasicMaterial({ map: fireTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.28, color: 0xff8a3a }));
  glow.position.set(0, 0.55, 0.28);
  g.add(glow);

  // stockings on the mantel
  for (let i = 0; i < 3; i++) {
    const color = [0xb5231f, 0x2c6b4f, 0x7a4a9a][i];
    const geo = taperedTube(
      [[0, 0.42, 0], [0, 0.24, 0], [0.02, 0.1, 0], [0.11, 0.03, 0], [0.2, 0.06, 0], [0.2, 0.14, 0]],
      () => 0.065,
      16,
      10,
    );
    const stocking = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
    stocking.position.set(-0.62 + i * 0.6, 1.55, 0.3);
    g.add(stocking);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.95 }));
    cuff.position.set(-0.62 + i * 0.6, 1.97, 0.3);
    g.add(cuff);
  }

  // wreath above the mantel
  const wreath = new THREE.Group();
  wreath.position.set(0, 2.55, 0.1);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.085, 8, 24), new THREE.MeshStandardMaterial({ color: 0x24512f, roughness: 0.9 }));
  wreath.add(ring);
  for (let i = 0; i < 10; i++) {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: i % 3 ? 0xb5231f : 0xd7a63c, roughness: 0.5 }));
    const a = (i / 10) * TAU;
    berry.position.set(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0.06);
    wreath.add(berry);
  }
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0xb5231f, roughness: 0.8 }));
  bow.position.set(0, 0.3, 0.08);
  wreath.add(bow);
  g.add(wreath);

  scene.add(g);
  return { group: g, flames, glow };
}

function buildTree(scene, quality) {
  const g = new THREE.Group();
  g.position.set(1.33, 0, -1.32);
  g.scale.setScalar(0.94);
  const green = new THREE.MeshStandardMaterial({ color: 0x1f4a32, roughness: 0.95, flatShading: true });
  const greenLight = new THREE.MeshStandardMaterial({ color: 0x2a5f3f, roughness: 0.95, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.9 }));
  trunk.position.y = 0.25;
  g.add(trunk);
  const layers = [
    [1.25, 1.05, 0.95],
    [1.02, 0.95, 1.5],
    [0.78, 0.9, 2.0],
    [0.55, 0.8, 2.45],
    [0.34, 0.65, 2.83],
  ];
  layers.forEach(([r, h, y], i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1), i % 2 ? greenLight : green);
    cone.position.y = y;
    cone.castShadow = i < 2;
    g.add(cone);
  });
  // star
  const starGeo = new THREE.ExtrudeGeometry(starShape(0.22, 0.09), { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.01, bevelSegments: 1 });
  const star = new THREE.Mesh(starGeo, new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb347, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.3 }));
  star.position.set(0, 3.28, 0);
  g.add(star);

  // ornaments (instanced)
  const count = quality === 'low' ? 18 : quality === 'medium' ? 30 : 44;
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.065, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.55 }), count);
  const colors = [0xd7a63c, 0xb5231f, 0xf4efe4, 0x3b7a8c, 0x8f1d24, 0xe0b0c0];
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const y = 0.85 + Math.random() * 2.35;
    const radiusAt = 1.28 * (1 - (y - 0.85) / 2.6) + 0.08;
    const a = Math.random() * TAU;
    const r = radiusAt * (0.72 + Math.random() * 0.22);
    m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r);
    orn.setMatrixAt(i, m);
    orn.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  }
  orn.instanceMatrix.needsUpdate = true;
  g.add(orn);

  // fairy lights
  const lightCount = quality === 'low' ? 26 : quality === 'medium' ? 44 : 62;
  const lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe6a8 }),
    lightCount,
  );
  for (let i = 0; i < lightCount; i++) {
    const t = i / lightCount;
    const y = 0.9 + t * 2.3;
    const radiusAt = 1.24 * (1 - t * 0.85) + 0.05;
    const a = t * 22;
    m.makeTranslation(Math.cos(a) * radiusAt, y, Math.sin(a) * radiusAt);
    lights.setMatrixAt(i, m);
    lights.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0xffd27a : i % 3 === 1 ? 0xff8a6a : 0xa8e0ff));
  }
  lights.instanceMatrix.needsUpdate = true;
  g.add(lights);

  // tinsel spiral
  const tinselPts = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const y = 0.9 + t * 2.2;
    const r = 1.2 * (1 - t * 0.85) + 0.08;
    tinselPts.push([Math.cos(t * 20) * r, y, Math.sin(t * 20) * r]);
  }
  const tinsel = new THREE.Mesh(taperedTube(tinselPts, () => 0.012, 80, 5), new THREE.MeshStandardMaterial({ color: 0xd7a63c, metalness: 0.8, roughness: 0.35 }));
  g.add(tinsel);

  scene.add(g);
  return { group: g, star, lights };
}

function buildPresents(scene, quality) {
  const g = new THREE.Group();
  const colors = [0xb5231f, 0x24513b, 0xd7a63c, 0x3b6a8c, 0xf4efe4, 0x7a2b52];
  const boxMat = new Map();
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf0d9a0, metalness: 0.3, roughness: 0.5 });
  const spots = [
    [-1.18, 0.22, -1.05, 0.55, 0.44, 0.5, 0.3],
    [-0.78, 0.16, -1.32, 0.4, 0.32, 0.4, -0.2],
    [0.95, 0.24, -0.92, 0.6, 0.48, 0.55, 0.12],
    [1.35, 0.17, -0.55, 0.42, 0.34, 0.4, 0.35],
    [0.72, 0.12, -0.28, 0.36, 0.24, 0.34, -0.4],
    [-1.62, 0.19, -0.72, 0.46, 0.38, 0.42, 0.5],
    [1.18, 0.36, -1.2, 0.5, 0.7, 0.46, -0.15],
  ];
  spots.forEach(([x, y, z, w, h, d, rot], i) => {
    const color = colors[i % colors.length];
    if (!boxMat.has(color)) boxMat.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    const box = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.02), boxMat.get(color));
    box.position.set(x, y, z);
    box.rotation.y = rot;
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);
    const ribbon1 = new THREE.Mesh(new RoundedBoxGeometry(w * 0.16, h * 1.02, d * 1.02, 2, 0.012), ribbonMat);
    ribbon1.position.copy(box.position);
    ribbon1.rotation.y = rot;
    g.add(ribbon1);
    const ribbon2 = new THREE.Mesh(new RoundedBoxGeometry(w * 1.02, h * 1.02, d * 0.16, 2, 0.012), ribbonMat);
    ribbon2.position.copy(box.position);
    ribbon2.rotation.y = rot;
    g.add(ribbon2);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(w * 0.16, 0.022, 5, 10), ribbonMat);
    bow.position.set(x, y + h * 0.52, z);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = rot;
    g.add(bow);
  });
  scene.add(g);
  return g;
}

function buildWindow(scene, quality) {
  const g = new THREE.Group();
  g.position.set(0.5, 3.02, -3.02);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x4a2a1e, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d3350, roughness: 0.2, metalness: 0.2, emissive: 0x0b1626, emissiveIntensity: 0.6 });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.55), glassMat);
  g.add(glass);
  const framePieces = [
    [1.55, 0.11, 0, 0.82, 0.02],
    [1.55, 0.11, 0, -0.82, 0.02],
    [0.11, 1.75, -0.72, 0, 0.02],
    [0.11, 1.75, 0.72, 0, 0.02],
    [0.07, 1.55, 0, 0, 0.01],
    [1.35, 0.07, 0, 0, 0.01],
  ];
  for (const [w, h, x, y, z] of framePieces) {
    const piece = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.1, 2, 0.02), frameMat);
    piece.position.set(x, y, z);
    g.add(piece);
  }
  // sill + snow outside
  const sill = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.09, 0.28, 2, 0.02), frameMat);
  sill.position.set(0, -0.88, 0.08);
  g.add(sill);

  const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7), new THREE.MeshBasicMaterial({ color: 0x6f8bad }));
  snowGround.position.set(0, 0, -0.06);
  g.add(snowGround);

  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ color: 0xf2f6ff }));
  moon.position.set(-0.35, 0.45, -0.04);
  g.add(moon);
  const hills = new THREE.Mesh(new THREE.CircleGeometry(0.6, 20), new THREE.MeshBasicMaterial({ color: 0x2b3f5c }));
  hills.position.set(0.3, -0.6, -0.05);
  g.add(hills);
  scene.add(g);

  // falling snow behind the glass
  const count = quality === 'low' ? 90 : quality === 'medium' ? 160 : 240;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 1.35;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 1.55;
    pos[i * 3 + 2] = -0.03;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.035, map: roundSprite(), transparent: true, depthWrite: false, opacity: 0.9, color: 0xffffff });
  const points = new THREE.Points(geo, mat);
  g.add(points);

  return { group: g, points, count };
}

function buildShelves(scene, quality) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.75 });
  const toyMats = [0xb5231f, 0x2a5f3f, 0xd7a63c, 0x3b6a8c, 0xf0e6d2].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  for (const side of [-1, 1]) {
    const shelf = new THREE.Group();
    shelf.position.set(side * 2.55, 2.55, -2.85);
    const board = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.09, 0.36, 2, 0.02), wood);
    shelf.add(board);
    const board2 = board.clone();
    board2.position.y = -0.55;
    shelf.add(board2);
    for (const s of [-0.72, 0.72]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.3), wood);
      bracket.position.set(s, -0.28, -0.03);
      shelf.add(bracket);
    }
    const toyCount = quality === 'low' ? 3 : 5;
    for (let i = 0; i < toyCount; i++) {
      const type = i % 3;
      let toy;
      if (type === 0) toy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10), toyMats[i % toyMats.length]);
      else if (type === 1) toy = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.14), toyMats[i % toyMats.length]);
      else toy = new THREE.Mesh(ellipsoid(0.09, 10, 8), toyMats[i % toyMats.length]);
      toy.position.set(-0.6 + i * 0.3, 0.16 + (type === 2 ? 0.06 : 0), 0);
      toy.castShadow = false;
      shelf.add(toy);
    }
    g.add(shelf);
  }
  scene.add(g);
  return g;
}

function buildGarland(scene) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = -5.2 + t * 10.4;
    const y = 3.75 - Math.sin(t * Math.PI) * 0.5 - Math.sin(t * Math.PI * 3) * 0.12;
    pts.push([x, y, -2.9]);
  }
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x1f3a28, roughness: 0.9 });
  const rope = new THREE.Mesh(taperedTube(pts, (t) => 0.035 + 0.012 * Math.sin(t * 40), 80, 6), ropeMat);
  g.add(rope);
  const bulbColors = [0xffd27a, 0xff8a6a, 0xa8e0ff, 0xffb347];
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const count = 26;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), bulbMat, count);
  const m = new THREE.Matrix4();
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt(i / (count - 1));
    p.y -= 0.08;
    m.makeTranslation(p.x, p.y, p.z);
    bulbs.setMatrixAt(i, m);
    bulbs.setColorAt(i, new THREE.Color(bulbColors[i % bulbColors.length]));
  }
  bulbs.instanceMatrix.needsUpdate = true;
  g.add(bulbs);
  scene.add(g);
  return { group: g, bulbs };
}

function buildCandyCanes(scene) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.5 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb5231f, roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const x = -1.22 + i * 0.28;
    const pts = [
      [x, 0.02, -1.28],
      [x, 0.55, -1.28],
      [x, 0.95, -1.28],
      [x + 0.02, 1.08, -1.28],
      [x + 0.16, 1.16, -1.28],
      [x + 0.3, 1.08, -1.28],
    ];
    const cane = new THREE.Mesh(taperedTube(pts, () => 0.045, 30, 10), white);
    g.add(cane);
    for (let s = 0; s < 7; s++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.014, 5, 10), red);
      ring.position.set(x, 0.1 + s * 0.12, -1.28);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
    }
  }
  scene.add(g);
  return g;
}

export function buildWorkshop(scene, quality = 'medium') {
  const lights = createLights(scene, quality);
  buildRoom(scene, quality);
  buildChair(scene);
  const fireplace = buildFireplace(scene, quality);
  const tree = buildTree(scene, quality);
  buildPresents(scene, quality);
  const windowObj = buildWindow(scene, quality);
  buildShelves(scene, quality);
  const garland = buildGarland(scene);
  buildCandyCanes(scene);
  return { lights, fireplace, tree, windowObj, garland };
}

export function stageCamera(aspect = 9 / 16, fov = 38) {
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 40);
  camera.position.set(0, 1.5, 5.15);
  const wantHeight = 3.35;
  const dist = wantHeight / 2 / Math.tan((fov * Math.PI) / 360) / Math.max(0.62, Math.min(1.1, aspect / 0.5625));
  camera.position.z = Math.max(4.2, Math.min(7.2, dist));
  camera.lookAt(new THREE.Vector3(0, 1.16, 0));
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

export function createStage(canvas, { quality = 'medium', reducedMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality === 'high',
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setClearColor(0x140a10, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x160b11);
  scene.fog = new THREE.Fog(0x160b11, 8, 17);

  const camera = new THREE.PerspectiveCamera(38, 9 / 16, 0.1, 40);
  camera.position.set(0, 1.5, 5.15);
  const cameraTarget = new THREE.Vector3(0, 1.16, 0);

  const workshop = buildWorkshop(scene, quality);
  const { lights, fireplace, tree, windowObj, garland } = workshop;

  const parts = buildSanta({ detail: quality === 'low' ? 0.8 : 1 });
  scene.add(parts.root);
  const animator = new SantaAnimator(parts, { reduced: reducedMotion });

  let width = 0;
  let height = 0;
  let dpr = 1;
  let renderScale = 1;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    // Fill rate is what actually limits a phone GPU; 1.15x on a 1080p panel is
    // already ~1.4 MP, and the adaptive scale below can drop further.
    dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : quality === 'medium' ? 1.15 : 1.0);
    renderer.setPixelRatio(dpr * renderScale);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Frame Santa by height: head sits in the upper third, chat overlays the floor.
    const wantHeight = 3.35;
    const dist = wantHeight / 2 / Math.tan((camera.fov * Math.PI) / 360) / Math.max(0.62, Math.min(1.1, camera.aspect / 0.5625));
    camera.position.z = Math.max(4.2, Math.min(7.2, dist));
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const snowPositions = windowObj.points.geometry.attributes.position;
  const tmpHead = new THREE.Vector3();
  let lastFire = 0;

  function updateSanta(dt, { mouth, energy, speaking, mood, gesture, gaze = true }) {
    if (gesture) animator.playGesture(gesture);
    if (mood) animator.setMood(mood);
    animator.setSpeaking(speaking, mood);
    let gz = { yaw: 0, pitch: 0 };
    if (gaze) {
      // Santa looks at the lens while he speaks, and around the workshop otherwise.
      parts.headCore.getWorldPosition(tmpHead);
      const dx = camera.position.x - tmpHead.x;
      const dy = camera.position.y - tmpHead.y;
      const dz = camera.position.z - tmpHead.z;
      gz = { yaw: THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.5, 0.5), pitch: THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.3, 0.3) };
      if (!speaking) {
        gz.yaw *= 0.55;
        gz.pitch *= 0.5;
      }
    }
    animator.update(dt, { mouth, energy, speaking, gaze: gz });
  }

  function updateEnvironment(dt, time) {
    // fire flicker
    const flick = 0.82 + Math.sin(time * 9.3) * 0.08 + Math.sin(time * 23.7) * 0.05 + Math.random() * 0.05;
    lights.fire.intensity = 2.0 * flick;
    lights.fire.position.x = -2.05 + Math.sin(time * 3.1) * 0.03;
    fireplace.flames.forEach((f, i) => {
      const s = 0.85 + Math.sin(time * (7 + i * 2.3) + i) * 0.12;
      f.scale.set(0.9 + Math.sin(time * 4 + i) * 0.06, s, 1);
      f.material.opacity = 0.62 + Math.sin(time * 11 + i * 2) * 0.16;
      f.position.y = 0.6 + Math.sin(time * 5 + i) * 0.02;
    });
    fireplace.glow.material.opacity = 0.2 + flick * 0.14;
    // tree twinkle
    tree.star.rotation.y = time * 0.35;
    lights.treeGlow.intensity = 0.55 + Math.sin(time * 2.2) * 0.12;
    garland.bulbs.material.opacity = 1;
    // snow drifts behind the window
    const arr = snowPositions.array;
    for (let i = 0; i < windowObj.count; i++) {
      arr[i * 3 + 1] -= dt * (0.16 + (i % 5) * 0.015);
      arr[i * 3] += Math.sin(time * 0.5 + i) * dt * 0.02;
      if (arr[i * 3 + 1] < -0.78) {
        arr[i * 3 + 1] = 0.78;
        arr[i * 3] = (Math.random() - 0.5) * 1.35;
      }
    }
    snowPositions.needsUpdate = true;
    // gentle camera drift keeps the shot alive without expensive rigs
    camera.position.x = Math.sin(time * 0.13) * 0.08;
    camera.position.y = 1.5 + Math.sin(time * 0.19) * 0.02;
    camera.lookAt(cameraTarget);
  }

  function render(dt, time, state) {
    updateSanta(dt, state);
    updateEnvironment(dt, time);
    renderer.render(scene, camera);
  }

  function setQuality(next) {
    // Rebuild is expensive; the practical mid-session change is pixel ratio + shadows.
    const high = next === 'high';
    renderer.shadowMap.enabled = next !== 'low';
    quality = next;
    dpr = Math.min(window.devicePixelRatio || 1, high ? 1.5 : next === 'medium' ? 1.15 : 1.0);
    renderer.setPixelRatio(dpr * renderScale);
    renderer.setSize(width, height, false);
  }

  /** Dynamic resolution: 1 = native for this quality, 0.62 = cheapest. */
  function setRenderScale(scale) {
    renderScale = Math.max(0.62, Math.min(1, Number(scale) || 1));
    renderer.setPixelRatio(dpr * renderScale);
    renderer.setSize(width, height, false);
    return renderScale;
  }

  const stats = {
    triangles: countTriangles(scene),
    renderScale: () => renderScale,
    calls: () => renderer.info.render.calls,
    textures: () => renderer.info.memory.textures,
    geometries: () => renderer.info.memory.geometries,
  };

  return { renderer, scene, camera, cameraTarget, parts, animator, render, updateSanta, resize, setQuality, setRenderScale, stats, lights };
}

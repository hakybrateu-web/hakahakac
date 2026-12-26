// Offline visual check. This sandbox has no browser (Chromium's NSS libraries are
// missing), so this script rasterises the Santa model with a tiny CPU renderer:
// no WebGL, no textures, flat Lambert shading - enough to check silhouette,
// proportions and colour, which is what the reference image is about.
//
//   npm run preview          # writes docs/renders/santa-*.png
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { PNG } from 'pngjs';
import { buildSanta } from '../src/santa/model.js';
import { SantaAnimator } from '../src/santa/animate.js';
import { buildWorkshop, stageCamera } from '../src/scene.js';
import { renderScene } from './softrender.mjs';

const OUT = path.resolve('docs/renders');
fs.mkdirSync(OUT, { recursive: true });

const W = 520;
const H = 780;

function render(parts, { position, target, fov = 32, file, mouth = null, gesture = null, mood = 'warm', time = 1.2 }) {
  const camera = new THREE.PerspectiveCamera(fov, W / H, 0.1, 60);
  camera.position.set(...position);
  camera.lookAt(new THREE.Vector3(...target));
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  parts.root.updateMatrixWorld(true);

  const lightA = new THREE.Vector3(0.55, 0.62, 0.72).normalize();
  const lightB = new THREE.Vector3(-0.7, 0.35, -0.2).normalize();
  const bgTop = [26, 12, 16];
  const bgBottom = [10, 5, 7];
  const color = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const t = y / H;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      color[i] = bgTop[0] * (1 - t) + bgBottom[0] * t;
      color[i + 1] = bgTop[1] * (1 - t) + bgBottom[1] * t;
      color[i + 2] = bgTop[2] * (1 - t) + bgBottom[2] * t;
      color[i + 3] = 255;
    }
  }
  const depth = new Float32Array(W * H).fill(Infinity);

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const n0 = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  const world = new THREE.Matrix4();
  const camInverse = new THREE.Matrix4().copy(camera.matrixWorldInverse);
  const meshes = [];
  parts.root.traverse((o) => {
    if (o.isMesh && o.visible) meshes.push(o);
  });

  // opaque first, then transparent
  meshes.sort((a, b) => (a.material.transparent ? 1 : 0) - (b.material.transparent ? 1 : 0));

  for (const mesh of meshes) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    if (!pos) continue;
    const index = geo.index;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat || mat.visible === false) continue;
    const base = mat.color ? mat.color.clone() : new THREE.Color(0xffffff);
    if (mat.map && mat.map.image === undefined) { /* textures ignored in the CPU preview */ }
    const emissive = mat.emissive ? mat.emissive.clone().multiplyScalar(mat.emissiveIntensity ?? 1) : new THREE.Color(0);
    const alpha = mat.transparent ? mat.opacity : 1;
    const doubleSide = mat.side !== THREE.FrontSide;
    world.copy(mesh.matrixWorld);
    nMat.getNormalMatrix(world);
    const count = index ? index.count : pos.count;
    for (let tri = 0; tri < count; tri += 3) {
      const ia = index ? index.getX(tri) : tri;
      const ib = index ? index.getX(tri + 1) : tri + 1;
      const ic = index ? index.getX(tri + 2) : tri + 2;
      v0.fromBufferAttribute(pos, ia).applyMatrix4(world);
      v1.fromBufferAttribute(pos, ib).applyMatrix4(world);
      v2.fromBufferAttribute(pos, ic).applyMatrix4(world);
      // world normal
      if (nor) {
        n0.fromBufferAttribute(nor, ia).applyMatrix3(nMat).normalize();
      } else {
        n0.copy(v1).sub(v0).cross(new THREE.Vector3().subVectors(v2, v0)).normalize();
      }
      const a = v0.clone().applyMatrix4(camInverse);
      const b = v1.clone().applyMatrix4(camInverse);
      const c = v2.clone().applyMatrix4(camInverse);
      if (a.z > -0.05 || b.z > -0.05 || c.z > -0.05) continue; // behind camera
      const project = (v) => {
        const p = v.clone().applyMatrix4(camera.projectionMatrix);
        return [((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H, -v.z];
      };
      const pa = project(a);
      const pb = project(b);
      const pc = project(c);
      const faceNormal = v1.clone().sub(v0).cross(v2.clone().sub(v0)).normalize();
      const viewDir = v0.clone().sub(camera.position).normalize();
      let facing = faceNormal.dot(viewDir);
      if (facing > 0) {
        if (!doubleSide) continue;
        faceNormal.negate();
        facing = -facing;
      }
      const shade = Math.max(0, faceNormal.dot(lightA)) * 0.95 + Math.max(0, faceNormal.dot(lightB)) * 0.28 + 0.34;
      const lit = base.clone().multiplyScalar(shade).add(emissive.clone().multiplyScalar(0.9));
      const minX = Math.max(0, Math.floor(Math.min(pa[0], pb[0], pc[0])));
      const maxX = Math.min(W - 1, Math.ceil(Math.max(pa[0], pb[0], pc[0])));
      const minY = Math.max(0, Math.floor(Math.min(pa[1], pb[1], pc[1])));
      const maxY = Math.min(H - 1, Math.ceil(Math.max(pa[1], pb[1], pc[1])));
      if (maxX < minX || maxY < minY) continue;
      const area = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((pb[0] - px) * (pc[1] - py) - (pc[0] - px) * (pb[1] - py)) / area;
          const w1 = ((pc[0] - px) * (pa[1] - py) - (pa[0] - px) * (pc[1] - py)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * pa[2] + w1 * pb[2] + w2 * pc[2];
          const idx = y * W + x;
          if (z >= depth[idx]) continue;
          if (alpha >= 0.99) depth[idx] = z;
          const i = idx * 4;
          const k = alpha;
          color[i] = color[i] * (1 - k) + lit.r * 255 * k;
          color[i + 1] = color[i + 1] * (1 - k) + lit.g * 255 * k;
          color[i + 2] = color[i + 2] * (1 - k) + lit.b * 255 * k;
        }
      }
    }
  }

  const png = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) {
    const src = i * 4;
    const dst = i * 4;
    png.data[dst] = Math.max(0, Math.min(255, color[src]));
    png.data[dst + 1] = Math.max(0, Math.min(255, color[src + 1]));
    png.data[dst + 2] = Math.max(0, Math.min(255, color[src + 2]));
    png.data[dst + 3] = 255;
  }
  fs.writeFileSync(path.join(OUT, file), PNG.sync.write(png));
  console.log('wrote', path.join('docs/renders', file));
}

function poseFor(animator, { mouth = null, gesture = null, mood = 'warm', seconds = 0.9 }) {
  animator.setMood(mood);
  if (gesture) animator.playGesture(gesture, { force: true });
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    animator.setSpeaking(!!mouth, mood);
    animator.update(dt, { mouth, energy: mouth ? 0.7 : 0, speaking: !!mouth, gaze: { yaw: 0, pitch: 0 } });
  }
}

const parts = buildSanta({ detail: 1 });
const animator = new SantaAnimator(parts);

poseFor(animator, {});
render(parts, { position: [0, 1.15, 4.6], target: [0, 1.08, 0], fov: 32, file: 'santa-front.png' });

poseFor(animator, {});
render(parts, { position: [1.6, 1.25, 4.2], target: [0, 1.05, 0], fov: 32, file: 'santa-three-quarter.png' });

poseFor(animator, { mouth: { jawOpen: 0.55, mouthWide: 0.35, mouthRound: 0.1, lipPress: 0, smile: 0.5, brow: 0.4 }, mood: 'cheerful' });
render(parts, { position: [0, 1.62, 1.45], target: [0, 1.5, 0], fov: 34, file: 'santa-face-talking.png' });

poseFor(animator, { mouth: { jawOpen: 0.2, mouthWide: 0.8, mouthRound: 0, lipPress: 0, smile: 0.6, brow: 0.3 }, mood: 'cheerful' });
render(parts, { position: [0, 1.62, 1.45], target: [0, 1.5, 0], fov: 34, file: 'santa-face-wide.png' });

poseFor(animator, { gesture: 'wave', mood: 'cheerful', seconds: 1.1 });
render(parts, { position: [0, 1.15, 4.6], target: [0, 1.08, 0], fov: 32, file: 'santa-wave.png' });

poseFor(animator, { gesture: 'celebrate', mood: 'excited', seconds: 1.0 });
render(parts, { position: [0, 1.2, 4.8], target: [0, 1.1, 0], fov: 34, file: 'santa-celebrate.png' });

// ---- full stage (workshop + Santa) through the real camera --------------
{
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x160b11);
  buildWorkshop(scene, 'medium');
  scene.add(parts.root);
  const camera = stageCamera(9 / 16, 38);
  poseFor(animator, { gesture: 'wave', mood: 'cheerful', seconds: 0.8 });
  renderScene(scene, camera, { width: 520, height: 924, file: path.join(OUT, 'stage-portrait.png'), bgTop: [30, 13, 18], bgBottom: [8, 4, 6] });
  const cameraWide = stageCamera(16 / 9, 38);
  renderScene(scene, cameraWide, { width: 960, height: 540, file: path.join(OUT, 'stage-landscape.png'), bgTop: [30, 13, 18], bgBottom: [8, 4, 6] });
}

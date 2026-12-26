// CPU rasteriser used only by scripts/preview.mjs (this sandbox cannot run a
// browser). Not part of the game: it ignores textures and shadows, so use it to
// judge composition and silhouette, not final lighting.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { PNG } from 'pngjs';

const lightA = new THREE.Vector3(0.5, 0.66, 0.72).normalize();
const lightB = new THREE.Vector3(-0.72, 0.36, -0.25).normalize();

export function renderScene(scene, camera, { width = 520, height = 924, file, bgTop = [26, 12, 16], bgBottom = [9, 4, 6] }) {
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  scene.updateMatrixWorld(true);
  const W = width;
  const H = height;
  const color = new Float32Array(W * H * 3);
  const depth = new Float32Array(W * H).fill(Infinity);
  for (let y = 0; y < H; y++) {
    const t = y / H;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      color[i] = bgTop[0] * (1 - t) + bgBottom[0] * t;
      color[i + 1] = bgTop[1] * (1 - t) + bgBottom[1] * t;
      color[i + 2] = bgTop[2] * (1 - t) + bgBottom[2] * t;
    }
  }
  const camInverse = camera.matrixWorldInverse;
  const meshes = [];
  scene.traverse((o) => {
    if (o.isMesh && o.visible && o.material && o.material.visible !== false) meshes.push(o);
  });
  meshes.sort((a, b) => (a.material.transparent ? 1 : 0) - (b.material.transparent ? 1 : 0));

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  const world = new THREE.Matrix4();

  for (const mesh of meshes) {
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (mat.blending === THREE.AdditiveBlending) continue; // previews of glows read as white rectangles
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) continue;
    const index = geo.index;
    const nor = geo.attributes.normal;
    const base = (mat.color ? mat.color.clone() : new THREE.Color(0xffffff)).convertSRGBToLinear();
    const emissive = mat.emissive ? mat.emissive.clone().convertSRGBToLinear().multiplyScalar(mat.emissiveIntensity ?? 1) : new THREE.Color(0);
    const alpha = mat.transparent ? Math.min(1, mat.opacity) : 1;
    const doubleSide = mat.side !== THREE.FrontSide;
    world.copy(mesh.matrixWorld);
    nMat.getNormalMatrix(world);
    const triCount = index ? index.count : pos.count;
    for (let tri = 0; tri < triCount; tri += 3) {
      const ia = index ? index.getX(tri) : tri;
      const ib = index ? index.getX(tri + 1) : tri + 1;
      const ic = index ? index.getX(tri + 2) : tri + 2;
      v0.fromBufferAttribute(pos, ia).applyMatrix4(world);
      v1.fromBufferAttribute(pos, ib).applyMatrix4(world);
      v2.fromBufferAttribute(pos, ic).applyMatrix4(world);
      const faceNormal = v1
        .clone()
        .sub(v0)
        .cross(v2.clone().sub(v0))
        .normalize();
      const viewDir = v0.clone().sub(camera.position).normalize();
      let facing = faceNormal.dot(viewDir);
      if (facing > 0) {
        if (!doubleSide) continue;
        faceNormal.negate();
      }
      const a = v0.clone().applyMatrix4(camInverse);
      const b = v1.clone().applyMatrix4(camInverse);
      const c = v2.clone().applyMatrix4(camInverse);
      if (a.z > -0.05 || b.z > -0.05 || c.z > -0.05) continue;
      const project = (v) => {
        const p = v.clone().applyMatrix4(camera.projectionMatrix);
        return [((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H, -v.z];
      };
      const pa = project(a);
      const pb = project(b);
      const pc = project(c);
      const shade = Math.max(0, faceNormal.dot(lightA)) * 0.92 + Math.max(0, faceNormal.dot(lightB)) * 0.26 + 0.28;
      const lit = base
        .clone()
        .multiplyScalar(shade)
        .add(emissive)
        .convertLinearToSRGB();
      const minX = Math.max(0, Math.floor(Math.min(pa[0], pb[0], pc[0])));
      const maxX = Math.min(W - 1, Math.ceil(Math.max(pa[0], pb[0], pc[0])));
      const minY = Math.max(0, Math.floor(Math.min(pa[1], pb[1], pc[1])));
      const maxY = Math.min(H - 1, Math.ceil(Math.max(pa[1], pb[1], pc[1])));
      if (maxX < minX || maxY < minY) continue;
      const area = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const w0 = ((pb[0] - px) * (pc[1] - py) - (pc[0] - px) * (pb[1] - py)) / area;
          const w1 = ((pc[0] - px) * (pa[1] - py) - (pa[0] - px) * (pc[1] - py)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * pa[2] + w1 * pb[2] + w2 * pc[2];
          const idx = y * W + x;
          if (z >= depth[idx]) continue;
          if (alpha > 0.99) depth[idx] = z;
          const i = idx * 3;
          color[i] = color[i] * (1 - alpha) + lit.r * 255 * alpha;
          color[i + 1] = color[i + 1] * (1 - alpha) + lit.g * 255 * alpha;
          color[i + 2] = color[i + 2] * (1 - alpha) + lit.b * 255 * alpha;
        }
      }
    }
  }

  const png = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) {
    png.data[i * 4] = clamp(color[i * 3]);
    png.data[i * 4 + 1] = clamp(color[i * 3 + 1]);
    png.data[i * 4 + 2] = clamp(color[i * 3 + 2]);
    png.data[i * 4 + 3] = 255;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
  console.log('wrote', path.relative(process.cwd(), file));
}

function clamp(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

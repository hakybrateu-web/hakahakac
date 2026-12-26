// Small geometry helpers shared by Santa and the workshop.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { RoundedBoxGeometry };

/** Ellipsoid from a sphere: scale is applied on the mesh, geometry stays reusable. */
export function ellipsoid(radius = 1, w = 24, h = 18) {
  return new THREE.SphereGeometry(radius, w, h);
}

/** A bent, tapering tube following a curve - hat, mustache, garland, candy canes. */
export function taperedTube(points, radiusFn, tubularSegments = 32, radialSegments = 20) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const indices = [];
  const uvs = [];
  const normal = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const r = radiusFn(t);
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      normal.set(cos * frames.normals[i].x + sin * frames.binormals[i].x, cos * frames.normals[i].y + sin * frames.binormals[i].y, cos * frames.normals[i].z + sin * frames.binormals[i].z).normalize();
      positions.push(p.x + r * normal.x, p.y + r * normal.y, p.z + r * normal.z);
      uvs.push(t, j / radialSegments);
    }
  }
  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Deterministic pseudo-noise, so the beard looks the same on every phone. */
export function noise3(x, y, z, seed = 1) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
  return s - Math.floor(s);
}

/** Push vertices along their normals for a soft, hand-sculpted fur silhouette. */
export function fluff(geometry, amount = 0.02, seed = 1, frequency = 7) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  if (!nor) geometry.computeVertexNormals();
  const n = geometry.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const k = noise3(pos.getX(i) * frequency, pos.getY(i) * frequency, pos.getZ(i) * frequency, seed) - 0.5;
    pos.setXYZ(i, pos.getX(i) + n.getX(i) * amount * k * 2, pos.getY(i) + n.getY(i) * amount * k * 2, pos.getZ(i) + n.getZ(i) * amount * k * 2);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** Procedural noise texture used as a bump map (fur, wool, leather) - no image files. */
export function noiseTexture(size = 128, contrast = 0.5, seed = 3) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const v = 128 + (noise3(x * 0.35, y * 0.35, seed, seed) - 0.5) * 255 * contrast + (noise3(x * 1.7, y * 1.7, seed + 4, 7) - 0.5) * 90 * contrast;
      data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, v));
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/** A five point star as an extrudable shape (tree topper). */
export function starShape(outer = 0.3, inner = 0.13, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

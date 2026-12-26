// Pose → skeleton. Every value here is a normalised 0..1 control (or radians for
// the head), so the animator can blend poses without touching the hierarchy.
import * as THREE from 'three';

export function defaultPose() {
  return {
    breath: 0.5,
    bodyYaw: 0,
    bodyLean: 0,
    hop: 0,
    bounce: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
    jawOpen: 0,
    mouthWide: 0,
    mouthRound: 0,
    lipPress: 0,
    smile: 0.35,
    browUp: 0.1,
    browDown: 0,
    squint: 0,
    blinkL: 0,
    blinkR: 0,
    eyeX: 0,
    eyeY: 0,
    armRaiseL: 0,
    armRaiseR: 0,
    armForwardL: 0,
    armForwardR: 0,
    elbowL: 0,
    elbowR: 0,
    twistL: 0,
    twistR: 0,
    handL: 0,
    handR: 0,
    waveL: 0,
    waveR: 0,
    beardSway: 0,
    hatSway: 0,
    pomSway: 0,
    tilt: 0,
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function applyPose(parts, pose, state) {
  const p = pose;
  const { body, torso, head, headCore, jaw, mouthCavity, beard, chestBeard, eyes, brows, arms } = parts;

  // body
  body.position.y = p.hop * 0.09;
  body.rotation.z = (p.bodyLean + p.tilt * 0.4) * 0.12;
  body.rotation.y = p.bodyYaw * 0.25;
  const breath = 1 + p.breath * 0.014;
  torso.scale.set(1 + p.breath * 0.012, breath, 1 + p.breath * 0.01);
  torso.rotation.x = p.bounce * 0.02;

  // head: pivot sits at the base of the neck
  head.rotation.set(p.headPitch + p.tilt * 0.06, p.headYaw, p.headRoll);
  head.position.y = 1.22 + p.breath * 0.006 - p.hop * 0.02;

  // mouth + jaw
  const open = clamp(p.jawOpen, 0, 1);
  jaw.rotation.x = open * 0.4;
  jaw.position.y = -0.15 - open * 0.012;
  const w = 1 + p.mouthWide * 0.3 - p.mouthRound * 0.18;
  const h = 0.36 + open * 1.05 - p.lipPress * 0.22;
  mouthCavity.scale.set(1.15 * w, Math.max(0.14, h), 0.55 + open * 0.08);
  mouthCavity.position.y = -0.158 - open * 0.02;
  mouthCavity.position.z = 0.315 + open * 0.004;

  // beard reacts to the jaw so the mouth is not the only thing moving
  const beardDrop = open * 0.02;
  beard.position.y = -beardDrop;
  beard.scale.set(1 + open * 0.012, 1 - open * 0.035, 1);
  chestBeard.rotation.x = open * 0.05 + p.beardSway * 0.05;
  chestBeard.position.z = 0.3 + p.beardSway * 0.006;

  // eyelids
  for (const [key, blink] of [['left', p.blinkL], ['right', p.blinkR]]) {
    const eye = eyes[key];
    const closed = clamp(blink + p.squint * 0.45, 0, 1);
    eye.lid.scale.y = 0.22 + closed * 0.95;
    eye.lid.position.y = 0.052 - closed * 0.056;
    eye.iris.position.x = clamp(p.eyeX, -1, 1) * 0.013;
    eye.iris.position.y = clamp(p.eyeY, -1, 1) * 0.009;
  }

  // brows
  for (const [key, side] of [['left', 1], ['right', -1]]) {
    const b = brows[key];
    b.position.y = 0.225 + p.browUp * 0.022 - p.browDown * 0.016;
    b.rotation.z = side * (0.22 - p.browUp * 0.1 + p.browDown * 0.22);
    b.scale.y = 0.32 + p.browUp * 0.06;
  }

  // cheeks (smile lifts them) - found once in state
  if (state?.cheeks) {
    for (const [i, cheek] of state.cheeks.entries()) {
      cheek.position.y = -0.02 + p.smile * 0.014;
      cheek.scale.x = 1 + p.smile * 0.12;
      cheek.material.opacity = 0.45 + p.smile * 0.2;
    }
  }
  if (state?.mustaches) {
    for (const [i, m] of state.mustaches.entries()) {
      const side = i === 0 ? 1 : -1;
      m.rotation.z = side * (-p.smile * 0.06 + p.lipPress * 0.03);
      m.position.y = -p.lipPress * 0.006;
    }
  }

  // arms: rest pose + controls
  for (const [key, side] of [['left', 1], ['right', -1]]) {
    const arm = arms[key];
    const raise = p[key === 'left' ? 'armRaiseL' : 'armRaiseR'];
    const forward = p[key === 'left' ? 'armForwardL' : 'armForwardR'];
    const elbow = p[key === 'left' ? 'elbowL' : 'elbowR'];
    const twist = p[key === 'left' ? 'twistL' : 'twistR'];
    const hand = p[key === 'left' ? 'handL' : 'handR'];
    const wave = p[key === 'left' ? 'waveL' : 'waveR'];
    arm.shoulder.rotation.z = side * (0.16 + raise * 1.9);
    arm.shoulder.rotation.x = 0.06 - forward * 0.95 + raise * 0.15;
    arm.shoulder.rotation.y = side * twist * 0.5;
    arm.elbow.rotation.x = -0.7 - elbow * 0.8;
    arm.elbow.rotation.z = -side * (0.12 + elbow * 0.1 + wave * 0.55);
    arm.hand.rotation.x = hand * 0.8;
    arm.hand.rotation.z = -side * hand * 0.3;
  }

  // hat + pom-pom secondary motion
  parts.hat.rotation.z = p.hatSway * 0.12;
  parts.hat.rotation.x = -p.hatSway * 0.06;
  parts.pomPom.rotation.z = p.pomSway * 0.5;
  parts.pomPom.position.x = -0.44 + p.pomSway * 0.02;

  parts.glasses.position.y = p.headPitch * 0.02;
}

/** Collect the meshes that are not exposed as named parts. */
export function rigState(parts) {
  const headCore = parts.headCore;
  const cheeks = [];
  const mustaches = [];
  headCore.traverse((o) => {
    if (o.isMesh && o.material?.transparent && o.material?.color?.getHex() === 0xea9c86) cheeks.push(o);
    if (o.isMesh && o.name === 'mustache') mustaches.push(o);
  });
  return { cheeks, mustaches };
}

/** Soft spring used for hat/beard secondary motion. */
export class Spring {
  constructor(value = 0, stiffness = 90, damping = 12) {
    this.value = value;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  update(target, dt) {
    const force = (target - this.value) * this.stiffness - this.velocity * this.damping;
    this.velocity += force * dt;
    this.value += this.velocity * dt;
    return this.value;
  }
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function lookAtAngles(from, to) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const yaw = Math.atan2(dir.x, dir.z);
  const pitch = -Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
  return { yaw, pitch };
}

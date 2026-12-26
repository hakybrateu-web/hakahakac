// Animation director: an idle layer, a mood layer, a speech layer and additive
// gesture clips, blended every frame with critically damped smoothing so nothing
// snaps. Clips are hand authored in code, which keeps the download small and the
// frame cost constant on a phone.
import { defaultPose, applyPose, rigState, Spring, damp, clamp } from './rig.js';

const TAU = Math.PI * 2;
const add = (pose, key, value) => {
  pose[key] = (pose[key] || 0) + value;
};

const MOODS = {
  warm: { smile: 0.48, browUp: 0.12, squint: 0.05 },
  cheerful: { smile: 0.72, browUp: 0.2, squint: 0.08 },
  grateful: { smile: 0.66, browUp: 0.22, squint: 0.05 },
  laughing: { smile: 0.95, browUp: 0.25, squint: 0.55 },
  surprised: { smile: 0.3, browUp: 0.95, squint: 0 },
  playful: { smile: 0.8, browUp: 0.3, squint: 0.2 },
  thoughtful: { smile: 0.3, browUp: 0.05, browDown: 0.2, squint: 0.2 },
  excited: { smile: 0.9, browUp: 0.55, squint: 0.1 },
  serious: { smile: 0.15, browUp: 0.05, squint: 0.1 },
};

const GESTURES = {
  wave: {
    duration: 2.7,
    apply(t, w, pose) {
      add(pose, 'armRaiseR', w * 0.95);
      add(pose, 'elbowR', w * 0.45);
      add(pose, 'waveR', w * Math.sin(t * TAU * 2.1));
      add(pose, 'twistR', w * 0.18);
      add(pose, 'handR', w * 0.25);
      add(pose, 'headRoll', w * 0.04);
      add(pose, 'smile', w * 0.2);
      add(pose, 'browUp', w * 0.25);
    },
  },
  laugh: {
    duration: 2.3,
    apply(t, w, pose) {
      add(pose, 'squint', w * 0.8);
      add(pose, 'jawOpen', w * (0.18 + 0.22 * Math.abs(Math.sin(t * TAU * 2.4))));
      add(pose, 'smile', w * 0.4);
      add(pose, 'headPitch', w * (-0.1 + Math.sin(t * TAU * 2.4) * 0.035));
      add(pose, 'bounce', w * Math.abs(Math.sin(t * TAU * 2.4)) * 0.6);
      add(pose, 'hop', w * Math.abs(Math.sin(t * TAU * 1.6)) * 0.25);
      add(pose, 'bodyLean', w * 0.3);
      add(pose, 'beardSway', w * Math.sin(t * TAU * 2.4) * 0.5);
      add(pose, 'browUp', w * 0.3);
    },
  },
  thank: {
    duration: 2.5,
    apply(t, w, pose) {
      const nod = Math.sin(clamp(t * 1.6, 0, 1) * Math.PI * 2) * 0.5 + 0.5;
      add(pose, 'armRaiseR', w * 0.62);
      add(pose, 'elbowR', w * 0.95);
      add(pose, 'twistR', w * 0.4);
      add(pose, 'headPitch', w * (0.05 + nod * 0.07));
      add(pose, 'smile', w * 0.3);
      add(pose, 'browUp', w * 0.2);
      add(pose, 'heart', 0);
    },
  },
  celebrate: {
    duration: 3.1,
    apply(t, w, pose) {
      const h = Math.max(0, Math.sin(t * TAU * 1.5));
      add(pose, 'armRaiseL', w);
      add(pose, 'armRaiseR', w);
      add(pose, 'elbowL', w * 0.45);
      add(pose, 'elbowR', w * 0.45);
      add(pose, 'hop', w * h * 0.8);
      add(pose, 'jawOpen', w * (0.12 + 0.2 * h));
      add(pose, 'smile', w * 0.45);
      add(pose, 'browUp', w * 0.5);
      add(pose, 'headPitch', w * -0.05);
      add(pose, 'hatSway', w * Math.sin(t * TAU * 1.5) * 0.6);
    },
  },
  surprise: {
    duration: 1.9,
    apply(t, w, pose) {
      const e = Math.min(1, t * 4);
      add(pose, 'browUp', w * 1.0 * e);
      add(pose, 'jawOpen', w * 0.3 * e);
      add(pose, 'headPitch', w * -0.1 * e);
      add(pose, 'armRaiseL', w * 0.35);
      add(pose, 'armRaiseR', w * 0.35);
      add(pose, 'armForwardL', w * 0.25);
      add(pose, 'armForwardR', w * 0.25);
      add(pose, 'smile', w * 0.15);
    },
  },
  think: {
    duration: 2.9,
    apply(t, w, pose) {
      add(pose, 'armRaiseR', w * 0.72);
      add(pose, 'elbowR', w * 1.1);
      add(pose, 'twistR', w * 0.5);
      add(pose, 'headRoll', w * 0.12);
      add(pose, 'headPitch', w * 0.07);
      add(pose, 'eyeY', w * 0.6);
      add(pose, 'eyeX', w * -0.3);
      add(pose, 'browDown', w * 0.25);
      add(pose, 'squint', w * 0.2);
      add(pose, 'smile', w * 0.12);
    },
  },
  listen: {
    duration: 2.4,
    apply(t, w, pose) {
      add(pose, 'headRoll', w * 0.1);
      add(pose, 'browUp', w * 0.35);
      add(pose, 'smile', w * 0.2);
      add(pose, 'headPitch', w * 0.02);
      add(pose, 'eyeX', w * 0.15);
    },
  },
  dance: {
    duration: 4.6,
    apply(t, w, pose) {
      const s = Math.sin(t * TAU * 1.05);
      add(pose, 'bodyYaw', w * s * 0.9);
      add(pose, 'headRoll', w * s * 0.35);
      add(pose, 'hop', w * Math.abs(Math.sin(t * TAU * 1.05)) * 0.55);
      add(pose, 'armRaiseL', w * (0.55 + s * 0.35));
      add(pose, 'armRaiseR', w * (0.55 - s * 0.35));
      add(pose, 'elbowL', w * 0.7);
      add(pose, 'elbowR', w * 0.7);
      add(pose, 'hatSway', w * s * 0.7);
      add(pose, 'beardSway', w * s * 0.4);
      add(pose, 'smile', w * 0.4);
      add(pose, 'browUp', w * 0.3);
      add(pose, 'jawOpen', w * 0.1);
    },
  },
  heart: {
    duration: 2.4,
    apply(t, w, pose) {
      add(pose, 'armRaiseL', w * 0.55);
      add(pose, 'armRaiseR', w * 0.55);
      add(pose, 'elbowL', w * 1.15);
      add(pose, 'elbowR', w * 1.15);
      add(pose, 'twistL', w * 0.5);
      add(pose, 'twistR', w * 0.5);
      add(pose, 'headRoll', w * 0.08);
      add(pose, 'smile', w * 0.4);
      add(pose, 'squint', w * 0.2);
    },
  },
  nod: {
    duration: 1.3,
    apply(t, w, pose) {
      add(pose, 'headPitch', w * Math.sin(t * Math.PI * 2) * 0.09);
      add(pose, 'smile', w * 0.15);
    },
  },
  point: {
    duration: 2.2,
    apply(t, w, pose) {
      add(pose, 'armForwardR', w * 0.9);
      add(pose, 'armRaiseR', w * 0.35);
      add(pose, 'elbowR', w * 0.15);
      add(pose, 'browUp', w * 0.25);
      add(pose, 'smile', w * 0.2);
    },
  },
};

const SPEECH_GESTURES = ['thank', 'point', 'nod', 'heart', 'listen'];

export class SantaAnimator {
  constructor(parts, opts = {}) {
    this.parts = parts;
    this.state = rigState(parts);
    this.base = defaultPose();
    this.pose = defaultPose();
    this.time = 0;
    this.mood = 'warm';
    this.gestures = [];
    this.blinkAt = 1.5;
    this.blinkPhase = 0;
    this.blink = 0;
    this.nextDouble = false;
    this.saccade = { x: 0, y: 0, tx: 0, ty: 0, at: 0 };
    this.pom = new Spring(0, 120, 14);
    this.beard = new Spring(0, 70, 11);
    this.bodySpring = new Spring(0, 80, 12);
    this.gaze = { yaw: 0, pitch: 0 };
    this.speechActive = false;
    this.energy = 0;
    this.lastSpokenAt = 0;
    this.gestureCooldown = 0;
    this.reduced = !!opts.reduced;
    this.fps = 0;
  }

  playGesture(name, { force = false } = {}) {
    if (!name || !GESTURES[name]) return false;
    if (!force && this.gestures.some((g) => g.name === name)) return false;
    if (!force && this.time < this.gestureCooldown) return false;
    this.gestures.push({ name, t: 0, weight: 0 });
    if (this.gestures.length > 3) this.gestures.shift();
    this.gestureCooldown = this.time + 0.45;
    return true;
  }

  setMood(mood) {
    if (MOODS[mood]) this.mood = mood;
    return this.mood;
  }

  /** Called by the speech layer; values are already 0..1 and pre-smoothed. */
  setMouth(mouth) {
    this.mouth = mouth;
  }

  setSpeaking(active, mood) {
    if (active && !this.speechActive) {
      this.speakingSince = this.time;
      if (mood) this.setMood(mood);
    }
    if (!active) this.lastSpokenAt = this.time;
    this.speechActive = active;
  }

  update(dt, { mouth = null, energy = 0, gaze = null, speaking = false } = {}) {
    dt = Math.min(0.05, Math.max(0.001, dt));
    this.time += dt;
    const t = this.time;
    const mood = MOODS[this.mood] || MOODS.warm;
    const pose = defaultPose();
    this.energy = damp(this.energy, speaking ? clamp(energy, 0, 1) : 0, 6, dt);

    // ---------------------------------------------------------------- idle layer
    pose.breath = 0.5 + 0.5 * Math.sin(t * 0.85);
    pose.bodyLean = Math.sin(t * 0.31) * 0.14;
    this.gaze.yaw = damp(this.gaze.yaw, gaze?.yaw ?? 0, 4, dt);
    this.gaze.pitch = damp(this.gaze.pitch, gaze?.pitch ?? 0, 4, dt);

    // saccades: eyes wander a little when Santa is not fixed on the lens
    if (t > this.saccade.at) {
      this.saccade.at = t + 1.4 + Math.random() * 2.6;
      this.saccade.tx = (Math.random() - 0.5) * 1.6;
      this.saccade.ty = (Math.random() - 0.5) * 1.1;
    }
    this.saccade.x = damp(this.saccade.x, this.saccade.tx, 7, dt);
    this.saccade.y = damp(this.saccade.y, this.saccade.ty, 7, dt);

    pose.headYaw = clamp(this.gaze.yaw * 0.8 + Math.sin(t * 0.23) * 0.1 + this.saccade.x * 0.015, -0.45, 0.45);
    pose.headPitch = clamp(this.gaze.pitch * 0.65 + Math.sin(t * 0.19 + 1.2) * 0.028 - this.energy * 0.02, -0.3, 0.3);
    pose.headRoll = Math.sin(t * 0.27) * 0.035;
    pose.eyeX = clamp(this.saccade.x * 0.7 + this.gaze.yaw * 0.3, -1, 1);
    pose.eyeY = clamp(this.saccade.y * 0.5, -1, 1);
    pose.smile = mood.smile;
    pose.browUp = mood.browUp;
    pose.browDown = mood.browDown || 0;
    pose.squint = mood.squint || 0;
    pose.armRaiseL = 0.04 + Math.sin(t * 0.7) * 0.015;
    pose.armRaiseR = 0.04 + Math.sin(t * 0.7 + 1.5) * 0.015;
    pose.elbowL = 0.06;
    pose.elbowR = 0.06;

    // blink schedule (occasional double blink, like a real face)
    if (t > this.blinkAt && this.blinkPhase === 0) {
      this.blinkPhase = 1;
      this.blinkClock = 0;
      this.nextDouble = Math.random() < 0.18;
    }
    if (this.blinkPhase > 0) {
      this.blinkClock += dt;
      const closeT = 0.09;
      const openT = 0.14;
      if (this.blinkPhase === 1) {
        this.blink = Math.min(1, this.blinkClock / closeT);
        if (this.blinkClock >= closeT) {
          this.blinkPhase = 2;
          this.blinkClock = 0;
        }
      } else if (this.blinkPhase === 2) {
        this.blink = 1 - Math.min(1, this.blinkClock / openT);
        if (this.blinkClock >= openT) {
          this.blinkPhase = 0;
          this.blink = 0;
          this.blinkAt = t + (this.nextDouble ? 0.22 : 2.1 + Math.random() * 3.4);
          if (this.nextDouble) {
            this.nextDouble = false;
            this.blinkPhase = 1;
            this.blinkClock = 0;
            this.blinkAt = t + 3;
          }
        }
      }
    }
    pose.blinkL = this.blink;
    pose.blinkR = this.blink;

    // --------------------------------------------------------------- speech layer
    if (speaking && mouth) {
      pose.jawOpen = mouth.jawOpen;
      pose.mouthWide = mouth.mouthWide;
      pose.mouthRound = mouth.mouthRound;
      pose.lipPress = mouth.lipPress;
      pose.smile = Math.max(pose.smile, 0.25 + mouth.smile * 0.5);
      pose.browUp += mouth.brow * 0.35;
      const e = this.energy;
      pose.headPitch += Math.sin(t * 3.1) * 0.016 * e;
      pose.headRoll += Math.sin(t * 2.2) * 0.02 * e;
      pose.headYaw += Math.sin(t * 1.7) * 0.025 * e;
      pose.bodyLean += Math.sin(t * 3.1) * 0.05 * e;
      if (Math.random() < dt * 0.35 && this.gestures.length === 0) {
        this.playGesture(SPEECH_GESTURES[Math.floor(Math.random() * SPEECH_GESTURES.length)]);
      }
    } else if (t - this.lastSpokenAt < 3.2 && t - this.lastSpokenAt > 0.4) {
      // listening to the chat right after a line: small nod, attentive eyes
      pose.headPitch += 0.02 * Math.sin(t * 1.4);
      pose.browUp += 0.05;
      pose.eyeX = clamp(pose.eyeX * 0.6 + 0.2, -1, 1);
    } else {
      pose.jawOpen = Math.max(0, Math.sin(t * 0.6)) * 0.012;
    }

    // ------------------------------------------------------------ gesture layers
    for (const g of this.gestures) {
      g.t += dt;
      const def = GESTURES[g.name];
      const dur = def.duration;
      const attack = Math.min(1, g.t / 0.24);
      const release = Math.min(1, Math.max(0, (dur - g.t) / 0.4));
      g.weight = Math.min(attack, release);
      if (g.t >= dur) g.dead = true;
    }
    for (const g of this.gestures) {
      if (g.dead) continue;
      const def = GESTURES[g.name];
      def.apply(g.t / def.duration, g.weight, pose);
    }
    this.gestures = this.gestures.filter((g) => !g.dead);

    // ------------------------------------------------------------- secondary
    const headVel = (pose.headYaw - this.pose.headYaw) / dt;
    this.pom.update(-headVel * 0.02, dt);
    this.beard.update(-headVel * 0.012, dt);
    this.bodySpring.update(pose.hop, dt);
    pose.pomSway = clamp(this.pom.value, -1, 1);
    pose.beardSway += clamp(this.beard.value, -1, 1);
    pose.hatSway += clamp(this.pom.value * 0.5, -0.6, 0.6);

    // ------------------------------------------------------------ smoothing
    const speeds = { jawOpen: 26, mouthWide: 18, mouthRound: 18, lipPress: 22, blinkL: 30, blinkR: 30, hop: 14, breath: 3 };
    for (const key of Object.keys(pose)) {
      const speed = speeds[key] || 14;
      this.pose[key] = this.reduced ? pose[key] : damp(this.pose[key], pose[key], speed, dt);
    }
    applyPose(this.parts, this.pose, this.state);
    return this.pose;
  }
}

// Oculus viseme weights (from the MIT lip-sync model) → the rig's mouth controls.
// Also the amplitude fallback used when the neural model is off (low-end phones)
// or still loading: the mouth still follows the real audio, just more coarsely.
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function weightsToMouth(w = {}) {
  const aa = w.aa || 0;
  const E = w.E || 0;
  const I = w.I || 0;
  const O = w.O || 0;
  const U = w.U || 0;
  const PP = w.PP || 0;
  const FF = w.FF || 0;
  const DD = w.DD || 0;
  const SS = w.SS || 0;
  const jaw = clamp01(aa * 0.95 + E * 0.5 + I * 0.22 + O * 0.5 + U * 0.26 + DD * 0.1) * (1 - PP * 0.85);
  return {
    jawOpen: jaw,
    mouthWide: clamp01(E * 0.9 + I * 1.0 + SS * 0.35 - O * 0.25 - U * 0.35),
    mouthRound: clamp01(O * 0.95 + U * 1.0 - PP * 0.3),
    lipPress: clamp01(PP * 1.0 + FF * 0.45),
    smile: clamp01(0.18 + E * 0.12),
    brow: clamp01(jaw * 0.4),
  };
}

/** Cheap, honest analysis of the playing audio (no phonemes, but real sync). */
export class AmplitudeMouth {
  constructor() {
    this.rms = 0;
    this.smooth = { jawOpen: 0, mouthWide: 0, mouthRound: 0, lipPress: 0 };
    this.freq = null;
  }

  update(analyser, dt) {
    if (!analyser) return this.smooth;
    const n = analyser.frequencyBinCount;
    if (!this.freq || this.freq.length !== n) this.freq = new Uint8Array(n);
    const time = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(time);
    let sum = 0;
    for (let i = 0; i < time.length; i++) sum += time[i] * time[i];
    const rms = Math.sqrt(sum / time.length);
    this.rms = rms;
    analyser.getByteFrequencyData(this.freq);
    let weighted = 0;
    let total = 0;
    let low = 0;
    for (let i = 1; i < n; i++) {
      const mag = this.freq[i] / 255;
      const hz = (i * (analyser.context.sampleRate / 2)) / n;
      weighted += hz * mag;
      total += mag;
      if (hz < 900) low += mag;
    }
    const centroid = total > 0 ? weighted / total : 0;
    const gate = Math.min(1, Math.max(0, (rms - 0.012) * 6));
    const wide = clamp01((centroid - 1400) / 2200);
    const round = clamp01((900 - centroid) / 700) * clamp01(low / Math.max(1, total));
    const target = {
      jawOpen: gate * (0.55 + 0.45 * clamp01(rms * 8)),
      mouthWide: gate * (0.25 + wide * 0.6),
      mouthRound: gate * round * 0.8,
      lipPress: gate * clamp01((0.03 - rms) * 40) * 0.2,
    };
    const k = 1 - Math.exp(-26 * dt);
    for (const key of Object.keys(this.smooth)) this.smooth[key] += (target[key] - this.smooth[key]) * k;
    return { ...this.smooth, smile: 0.2 + gate * 0.1, brow: gate * 0.3 };
  }
}

/**
 * Last line of defence for the face: a single NaN/undefined from an audio
 * analyser, a decoder or a half-finished speech object used to freeze or warp
 * Santa (three.js happily renders NaN transforms as nothing at all). Every
 * value is coerced, clamped and given a safe default.
 */
export function sanitizeMouth(input) {
  const m = input || {};
  const n = (value, fallback) => {
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
  };
  return {
    jawOpen: clamp01(n(m.jawOpen, 0)),
    mouthWide: clamp01(n(m.mouthWide, 0)),
    mouthRound: clamp01(n(m.mouthRound, 0)),
    lipPress: clamp01(n(m.lipPress, 0)),
    smile: clamp01(n(m.smile, 0.2)),
    brow: Math.max(-1, Math.min(1, n(m.brow, 0))),
  };
}

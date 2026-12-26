// Vendored from interviewflowai/talking-avatar (MIT).
// License and attribution: public/assets/models/vendor-talking-avatar.LICENSE and THIRD_PARTY.md.
import { Resampler } from "./resampler.js";
import { VisemeStream } from "./visemeModel.js";
const MIN_RUN_FRAMES = 2;
const SILENCE = 0;
const PP = 21;
class VisemeDetector {
  constructor(model, inRate, startMs, onViseme) {
    this.model = model;
    this.inRate = inRate;
    this.startMs = startMs;
    this.onViseme = onViseme;
    this.frames = 0;
    this.last = -1;
    this.candidate = -1;
    this.candidateRun = 0;
    this.resampler = new Resampler(inRate, model.SR);
    this.stream = new VisemeStream(model);
  }
  push(samples) {
    this.stream.push(this.resampler.push(samples), (viseme) => this.onFrame(viseme));
  }
  /** Push silence through so the last sounds (held back by the model's lookahead) are reported. */
  flush() {
    const { lookahead, HOP, WIN, SR } = this.model;
    this.push(new Float32Array(Math.ceil(((lookahead + MIN_RUN_FRAMES) * HOP + WIN) * this.inRate / SR) + 64));
  }
  onFrame(viseme) {
    this.frames += 1;
    if (this.frames <= this.model.lookahead) return;
    this.candidateRun = viseme === this.candidate ? this.candidateRun + 1 : 1;
    this.candidate = viseme;
    if (viseme === this.last) return;
    if (this.candidateRun < MIN_RUN_FRAMES && !(viseme === PP && this.last === SILENCE)) return;
    this.last = viseme;
    const { lookahead, HOP, WIN, SR } = this.model;
    const first = this.frames - this.candidateRun;
    this.onViseme({ id: viseme, ms: this.startMs + ((first - lookahead) * HOP + WIN / 2) / SR * 1e3 });
  }
}
export {
  VisemeDetector
};

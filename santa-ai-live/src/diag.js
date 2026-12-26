// On-screen sound self-test. Open the stage with `?diag=1` on a phone where
// something is silent and every layer can be checked without devtools:
// AudioContext, the server MP3, WebAudio decoding, an <audio> element, and the
// device speech engine. Everything it reports is also shown on screen.
export function mountDiag({ voice, music, speakTest }) {
  const box = document.createElement('div');
  box.id = 'diag';
  box.innerHTML = `
    <div class="diag-head">Sound diagnostics <button type="button" data-close>✕</button></div>
    <pre class="diag-env"></pre>
    <div class="diag-buttons">
      <button type="button" data-act="env">Refresh</button>
      <button type="button" data-act="chime">Chime</button>
      <button type="button" data-act="mp3">Server MP3</button>
      <button type="button" data-act="element">Audio element</button>
      <button type="button" data-act="device">Device voice</button>
      <button type="button" data-act="santa">Santa line</button>
    </div>
    <pre class="diag-log"></pre>
  `;
  const style = document.createElement('style');
  style.textContent = `
    #diag{position:fixed;inset:8px 8px auto 8px;z-index:99;max-height:88vh;overflow:auto;
      background:rgba(12,5,7,.96);border:1px solid rgba(232,189,106,.4);border-radius:12px;
      padding:10px;color:#f6e6c9;font:12px/1.45 ui-monospace,monospace}
    #diag .diag-head{display:flex;justify-content:space-between;align-items:center;
      font:700 12px/1 ui-monospace,monospace;letter-spacing:.08em;color:#e8bd6a;margin-bottom:8px}
    #diag button{background:#2a1216;color:#f6e6c9;border:1px solid rgba(232,189,106,.4);
      border-radius:8px;padding:6px 8px;font:700 11px ui-monospace,monospace;margin:0 4px 4px 0}
    #diag pre{white-space:pre-wrap;word-break:break-word;margin:0 0 8px}
    #diag .diag-log{color:#bfe6c8;max-height:34vh;overflow:auto}
    #diag [data-close]{padding:2px 8px}
  `;
  document.head.appendChild(style);
  document.body.appendChild(box);

  const env = box.querySelector('.diag-env');
  const logEl = box.querySelector('.diag-log');
  const log = (line) => {
    const t = new Date().toISOString().slice(11, 19);
    logEl.textContent = `${t}  ${line}\n` + logEl.textContent;
  };

  let serverInfo = null;
  async function refreshEnv() {
    let line = 'server: ?';
    try {
      const data = await fetch('/api/tts-status', { cache: 'no-store' }).then((r) => r.json());
      serverInfo = data.tts || null;
      line = `server: ${serverInfo?.engine || '?'} · failures ${serverInfo?.failures ?? '?'} · ${serverInfo?.lastError || 'no error'}`;
    } catch (err) {
      line = `server: unreachable (${err.message})`;
    }
    const ctx = voice.ctx;
    const status = voice.status();
    env.textContent = [
      `audio context : ${ctx ? ctx.state : 'none'} @ ${ctx ? Math.round(ctx.sampleRate) : '-'} Hz`,
      `device speech : ${window.speechSynthesis ? 'yes' : 'no'} · ${status.voices} voices`,
      `picked voice  : ${status.voice || 'none'}`,
      `last engine   : ${status.engine || 'nothing spoken yet'}`,
      `last error    : ${status.lastError || 'none'}`,
      line,
    ].join('\n');
  }

  async function probeMp3({ decode = true } = {}) {
    const t0 = performance.now();
    const data = await fetch('/api/tts-status?probe=1', { cache: 'no-store' }).then((r) => r.json());
    const probe = data.probe || {};
    log(`server probe: ${probe.synthesized ? 'OK' : 'FAILED'} in ${probe.ms} ms (${probe.bytes} bytes)`);
    if (!probe.url) {
      log('no MP3 to test — ' + (data.tts?.lastError || 'unknown error'));
      return null;
    }
    if (probe.self) log(`server-side self fetch: HTTP ${probe.self.status}, ${probe.self.bytes ?? 0} bytes`);
    if (probe.public) log(`server-side public fetch: HTTP ${probe.public.status}, ${probe.public.bytes ?? 0} bytes`);
    let usedUrl = probe.url;
    let buf = null;
    for (const url of [probe.url, probe.altUrl].filter(Boolean)) {
      const res = await fetch(url, { cache: 'no-store' });
      const body = await res.arrayBuffer();
      log(`GET ${url}: HTTP ${res.status}, ${body.byteLength} bytes, ${res.headers.get('content-type')}`);
      if (res.ok && body.byteLength > 0) {
        usedUrl = url;
        buf = body;
        break;
      }
    }
    if (!buf) return null;
    if (!decode) return { url: usedUrl, buf };
    try {
      const audio = await voice.ctx.decodeAudioData(buf.slice(0));
      log(`decodeAudioData: OK · ${audio.duration.toFixed(2)} s @ ${audio.sampleRate} Hz (${Math.round(performance.now() - t0)} ms)`);
    } catch (err) {
      log(`decodeAudioData: FAILED · ${err.message}`);
    }
    return { url: usedUrl, buf };
  }

  box.addEventListener('click', async (e) => {
    const act = e.target?.dataset?.act;
    if (e.target?.dataset?.close !== undefined) {
      box.remove();
      return;
    }
    if (!act) return;
    if (act === 'env') await refreshEnv();
    if (act === 'chime') {
      await music.start();
      music.chime();
      log('chime played through WebAudio');
    }
    if (act === 'mp3') {
      try {
        const got = await probeMp3();
        if (got && voice.ctx) {
          const ctx = voice.ctx;
          const audio = await ctx.decodeAudioData(got.buf.slice(0)).catch(() => null);
          if (audio) {
            const src = ctx.createBufferSource();
            src.buffer = audio;
            src.connect(ctx.destination);
            src.start();
            log('playing the server MP3 at full volume for 3 s');
            setTimeout(() => {
              try {
                src.stop();
              } catch {
                /* ignore */
              }
            }, 3000);
          }
        }
      } catch (err) {
        log(`server MP3 test failed: ${err.message}`);
      }
    }
    if (act === 'element') {
      try {
        const got = await probeMp3({ decode: false });
        if (!got) return;
        const el = new Audio(got.url);
        el.volume = 1;
        el.addEventListener('error', () => log(`audio element: FAILED (code ${el.error?.code})`));
        el.addEventListener('playing', () => log('audio element: playing'));
        el.addEventListener('ended', () => log('audio element: ended'));
        await el.play();
      } catch (err) {
        log(`audio element test failed: ${err.message}`);
      }
    }
    if (act === 'device') {
      if (!window.speechSynthesis) {
        log('this browser has no speechSynthesis');
        return;
      }
      const u = new SpeechSynthesisUtterance('Ho ho ho, this is the device voice.');
      u.lang = 'en-GB';
      u.volume = 1;
      u.onstart = () => log('device voice: started');
      u.onend = () => log('device voice: ended');
      u.onerror = (ev) => log(`device voice: error ${ev.error}`);
      const v = voice.pickVoice?.();
      if (v) u.voice = v;
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(u);
      log(`device voice: speak() sent (${voice.status().voices} voices${v ? `, using ${v.name}` : ''})`);
    }
    if (act === 'santa') {
      speakTest?.();
      log('asked the stage to speak one Santa line');
    }
    await refreshEnv();
  });

  refreshEnv();
  log('diagnostics ready — try Chime, then Server MP3, then Device voice');

  // `?diag=1&auto=1` runs the non-gesture checks (server probe, download,
  // WebAudio decode) by itself, so the result can be captured remotely too.
  if (new URLSearchParams(location.search).get('auto')) {
    setTimeout(() => {
      probeMp3().catch((err) => log(`auto probe failed: ${err.message}`));
    }, 800);
  }
  return { refreshEnv, log };
}

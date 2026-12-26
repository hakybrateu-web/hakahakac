# Performance on a phone

The stage targets an Android phone in Chrome (Honor 8X class hardware) and has to
stay smooth while a 1080p-ish canvas, a skinned Santa, a flickering fireplace,
snow, instanced decorations and a live socket all run at once.

The levers below are the standard ones the three.js and WebGL communities
document — nothing bespoke:

- [three.js manual — Optimize lots of objects](https://threejs.org/manual/#en/optimize-lots-of-objects)
  (instancing, merging, keeping draw calls low)
- [three.js `WebGLRenderer.info`](https://threejs.org/docs/#api/en/renderers/WebGLRenderer.info)
  (count draw calls/triangles instead of guessing)
- [MDN — WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
  (avoid gratuitous pixel density, `powerPreference`, pause when hidden)

## What is applied

| Lever | Where | Why |
| --- | --- | --- |
| Draw-call batching via `InstancedMesh` for trees, ornaments and string lights | `src/scene.js` | Hundreds of decorations cost a handful of draw calls |
| One shadow-casting `DirectionalLight`, 1024 map on high / 512 on medium, shadows off on low | `src/scene.js` | Shadow passes are the most expensive part of a phone frame |
| Procedural `DataTexture`s instead of downloaded images | `src/scene.js` | No network stalls, no decode spikes, no extra memory |
| Pixel-ratio caps: 1.5 (high), 1.15 (medium), 1.0 (low) | `src/scene.js` | Fill rate, not geometry, is what limits a phone GPU; a 3× DPR phone would render ~9× the pixels for no visible gain |
| Dynamic resolution: `renderScale` 0.62–1.0 | `src/perf.js`, `src/main.js` | Drop internal resolution before dropping scene detail, then walk it back when there is headroom (same idea as console dynamic-resolution scaling) |
| Quality downgrade if FPS stays under 34 | `src/main.js` | One-way safety net for very weak devices |
| Background-tab render pause (`cancelAnimationFrame` on `visibilitychange`) | `src/main.js` | No GPU or layout work while the operator is in another tab; the first visible frame resets the clock |
| Music scheduling resync + hidden-tab silence | `src/music.js` | A hidden tab must not build a backlog of notes that all fire on return |
| `powerPreference: 'high-performance'`, antialias only on high | `src/scene.js` | Ask for the discrete/high clock GPU and skip MSAA where it costs most |

## The policy

`src/perf.js` is a pure function so it can be unit-tested (`tests/perf.test.js`):

```js
stepRenderScale(scale, fps, slow, fast) -> { scale, slow, fast }
```

- fps < 30 for **2** consecutive 2-second windows → scale − 0.12 (floor 0.62)
- fps > 52 for **6** consecutive windows → scale + 0.06 (ceiling 1.0)
- anything in between leaves the scale alone, so it does not oscillate
- the counters reset on a window that breaks the streak

The ticker in the stage footer says `Rendering at 78% to keep the stream smooth.`
when it engages, so it is visible rather than silent.

## How to check

1. Open the stage on the phone, start the show, let it run a minute.
2. `?diag=1` shows the live FPS and the current `renderScale`.
3. Watch the ticker: a drop means the phone was struggling and the stage acted.
4. `stage.renderer.info.render.calls` (exposed as `stats.calls()`) is the number to
   watch before adding decorations.

## Deliberately not done

- No post-processing (bloom/SSAO) — the biggest phone cost for the smallest gain.
- No per-frame material rebuilds and no new textures at runtime.
- No `requestIdleCallback` scheduling of the render loop: a live show needs a
  steady frame clock; background tabs are handled by pausing instead.

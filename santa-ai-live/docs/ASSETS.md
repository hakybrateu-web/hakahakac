# Assets

Everything the game shows is either generated at runtime or shipped in this
repository under a license that allows redistribution. No CDN, no remote fonts,
no downloaded textures, no stock photos of a different Santa.

## Runtime-generated (no files)

| Asset | Where | Notes |
| --- | --- | --- |
| Santa model | `src/santa/model.js` + `geo.js` | ~36 k triangles. Coat, fur trims, scalloped beard, glasses, eyes with lids, jaw, mouth cavity, teeth, tongue, hat + pom-pom, buckle, boots |
| Christmas workshop | `src/scene.js` | Chair, fireplace, mantel, stockings, wreath, tree with ornaments and star, shelves, presents, candy canes, garland, snowy window |
| Lights | `src/scene.js` | One shadow-casting directional key light, hemisphere fill, warm fireplace point light, tree glow, cool rim |
| Wood / brick / snow / fire textures | `src/scene.js` (`dataTexture`) | 128–256 px `THREE.DataTexture`, generated once |
| Snow, fire flames, fairy lights, garland bulbs | `src/scene.js` | Points/instanced meshes; animated in `updateEnvironment` |
| UI icons, avatar fallback | `src/ui.js`, `server/index.js` | CSS + generated SVG |

## Shipped files

| File | Size | Origin | License |
| --- | --- | --- | --- |
| `public/assets/models/viseme-model.bin` | 1.0 MB | [talking-avatar](https://github.com/interviewflowai/talking-avatar) | MIT; see `vendor-talking-avatar.LICENSE` |
| `public/assets/reference/santa-reference.jpg` | 135 KB | Photo supplied by the project owner | Reference only |
| `docs/reference/santa-reference.jpg` | 135 KB | same photo | Documentation |
| `docs/renders/*.png` | 0.6 MB total | rendered by `scripts/preview.mjs` from this project’s geometry | Original |
| Fonts Nunito 400/700/800, Cinzel 700 | bundled by Vite from `@fontsource/*` | Fontsource / Google Fonts | SIL OFL-1.1 (`docs/licenses/OFL-1.1-fonts.txt`) |

## Model details

- Input: 16 kHz mono audio (WebAudio resamples the MP3).
- Features: 80-band log-mel, 128 channels, dilations 1/2/4/8/16, 22 output classes.
- Weights are float32; total ~1.04 MB. Parsed in the browser from an `ArrayBuffer`.
- The network is MIT-licensed; its training data is LibriTTS-R (CC BY 4.0), which
  permits use of the derived weights. Attribution is kept in `THIRD_PARTY.md`.

## Adding your own assets

- Put files under `public/assets/...`; Vite copies `public/` into `dist/`.
- Record the origin, author, license and URL in this file and in `THIRD_PARTY.md`.
- Prefer CC0/CC-BY/MIT/Apache-2.0. Do not add anything that forbids commercial
  streaming or requires a paid subscription.
- Keep models small: the target device is an Android phone with 4 GB RAM; the whole
  `dist/` folder is currently ~2.2 MB.

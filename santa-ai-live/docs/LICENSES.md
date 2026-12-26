# Licenses

## Project license

SANTA AI LIVE is distributed under the **GNU Affero General Public License v3.0**
(`../LICENSE`). This is not a preference: the server imports
`tiktok-live-connector`, which is **AGPL-3.0-only**, and AGPL treats a program that
links/uses it as a combined work. Publishing the complete source (as this ZIP does)
satisfies the source-availability obligation. If you operate a modified version as
a network service, AGPL §13 requires offering its source to users of that service.

If the TikTok connector is removed (e.g. you replace it with your own licensed
integration), the remaining code — Santa model, workshop, director, voice and UI —
was written for this project and can be relicensed by its owner under MIT.

## Bundled third-party code and assets

| Component | Version | License | Copyright / attribution | Where |
| --- | --- | --- | --- | --- |
| tiktok-live-connector | 2.6.0 | AGPL-3.0-only | © zerodytrash and contributors | `node_modules`, `LICENSE`, `docs/licenses/AGPL-3.0-tiktok-live-connector.txt` |
| three | 0.188.0 | MIT | © 2010–2025 Three.js authors | `docs/licenses/MIT-three.txt` |
| express | 4.22.3 | MIT | © 2009–2014 TJ Holowaychuk, © 2014–2025 Express contributors | npm |
| ws | 8.23.4 | MIT | © 2011 Einar Otto Stangvik, © 2013 Arnout Kazemier | npm |
| msedge-tts | 2.1.1 | MIT | © its authors | npm |
| viseme model + detector | talking-avatar | MIT | © 2026 InterviewFlowAI | `public/assets/models/vendor-talking-avatar.LICENSE`, `vendor-src/` |
| Nunito font | 5.2.6 | SIL OFL-1.1 | © The Nunito Project Authors | `docs/licenses/OFL-1.1-fonts.txt` |
| Cinzel font | 5.2.6 | SIL OFL-1.1 | © The Cinzel Project Authors | `docs/licenses/OFL-1.1-fonts.txt` |
| Vite | 7.1.7 | MIT | © 2019-present VoidZero Inc. and contributors | dev dependency |
| pngjs | 7.0.0 | MIT | © 2015 Luke Page & contributors | dev dependency (preview renderer only) |

Indirect npm dependencies keep their own licenses; `node_modules` in a development
checkout contains their license files, and `npm-licenses` or
`npx license-checker --summary` can produce a full report for distribution.

## Important obligations

1. **AGPL (connector):** keep the source available to anyone who interacts with the
   running service; do not publish a closed-source fork that includes it.
2. **MIT (three, talking-avatar, Express, ws, msedge-tts):** keep the copyright and
   permission notice. The viseme model’s notice is shipped next to the file and in
   `THIRD_PARTY.md`.
3. **OFL (fonts):** the fonts may be bundled and embedded; they may not be sold on
   their own, and modified versions must not use the reserved font names.
4. **Reference photo:** supplied by the project owner. It is used as a modelling
   reference and is not displayed by the running game.
5. **TikTok itself:** using the unofficial connector may conflict with TikTok’s
   Terms of Service. That is an operational risk for the streamer, documented in
   `DEPLOYMENT.md`; no TikTok code or branding is bundled.

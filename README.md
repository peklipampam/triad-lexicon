# Triad Lexicon — Milestone 1 (v1.2 — 50-Concept PWA + 1-Click Neural Audio CI)

Offline-first, one-handed Android PWA built with React, TypeScript, Vite, Tailwind CSS, Dexie.js (IndexedDB), `ts-fsrs` (FSRS v5), and Workbox PWA precaching.

## 1. Deploy to Cloudflare Pages (Zero Local Setup Needed)

1. Push this repository to GitHub (`main` branch).
2. Connect the repo in **Cloudflare Pages** (`npm run build`, output directory `dist`).
3. **Upgrade to Real Neural Pronunciation (1-Click in GitHub):** Open the **Actions** tab in GitHub → select **Generate Real Neural Audio Sprites (ta-LK / en-GB / tr-TR)** → click **Run workflow**. GitHub's runner installs `edge-tts` + `ffmpeg`, synthesizes real Sri Lankan Tamil (`ta-LK-SaranyaNeural`), English (`en-GB-SoniaNeural`), and Turkish (`tr-TR-EmelNeural`) Opus sprites with 120 ms Bluetooth silence padding, runs `validate_pack.py`, and commits the pack automatically (Cloudflare Pages redeploys in ~60 seconds).
4. Open the live URL in Android Chrome → tap **Add to Home Screen** → wait for the green **Offline Ready: 50/50** badge.

## 2. Local Commands

```bash
npm install
npm test
npm run build
python3 pipeline/scripts/validate_pack.py public/packs/w1_triad_50
```

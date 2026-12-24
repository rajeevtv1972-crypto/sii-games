# Prism Sling

Prism Sling is the sole game on the website homepage: a neon physics puzzle with 24 levels, mouse and touch aiming, and progress saved locally.

## Run locally

```sh
python -m http.server 8000
```

Open http://localhost:8000. The root `index.html` uses the uploaded game assets under `prism-sling/` directly. The standalone homepage disables the CrazyGames SDK, so hints are free and ad-only bonus shots are hidden. The original CrazyGames entry point remains at `prism-sling/index.html`.

## Deploy (Cloudflare Pages)

- Branch: `main`
- Framework preset: None
- Build command: leave blank
- Build output directory: `.` (repository root)

## Verify levels

```sh
node prism-sling/tests/verify-levels.js
```

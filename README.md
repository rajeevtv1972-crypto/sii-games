# SII Games

A free browser arcade with four uploaded games: Prism Sling (24 physics puzzle levels), Solar Drift (reflex arcade), Star Dodger (space shooter), and Silent Blade (stealth). The homepage launches each inside a same-window player with a return-to-games control. Each game retains its own local progress or best score.

- Homepage: `index.html`
- Prism Sling standalone (SDK disabled): `prism-sling/play.html`
- Original Prism Sling CrazyGames package entry: `prism-sling/index.html`
- Solar Drift: `solar-drift/index.html`
- Star Dodger: `Star Dodger/index.html`
- Silent Blade: `Silent Blade/index.html`

## Local development

```sh
python -m http.server 8000
```

Open http://localhost:8000.

## Deploy (Cloudflare Pages)

- Branch: `main`
- Framework preset: None
- Build command: leave blank
- Build output directory: `.` (repository root)

## Verify Prism Sling levels

```sh
node prism-sling/tests/verify-levels.js
```

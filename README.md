# SII Games

A free browser arcade with eleven games. Arcade collection: Prism Sling (24 physics puzzle levels), Solar Drift (reflex arcade), Star Dodger (space shooter), Silent Blade (stealth), Void Relay (90-second arena survival), Cell Break: Case Files (branching story), and Craghop (3D climb and grapple). The homepage has name/genre search, category filters and a local play-again shortcut; games launch inside a same-window player with a return-to-games control. Real-time arcade games support pausing, including interruption handling where appropriate. Individual games may retain local progress or best scores. Physics collection: Rack Room (pool), Asphalt Trials (three-circuit driving time trial with 1–10 laps (default 2); clock starts when gas or brake is pressed), Lunar Descent (landing simulator), and Precision Collapse (abstract virtual physics sandbox).

- Homepage: `index.html`
- Prism Sling standalone (SDK disabled): `prism-sling/play.html`
- Original Prism Sling CrazyGames package entry: `prism-sling/index.html`
- Solar Drift: `solar-drift/index.html`
- Star Dodger: `Star Dodger/index.html`
- Silent Blade: `Silent Blade/index.html`
- Cell Break: Case Files: `Escaping the Prison/index.html`
- Precision Collapse: `precision-demolition.html`
- Craghop: `craghop/index.html` (`node --test craghop/tests/core.test.mjs`)
- Void Relay: `void-relay/index.html` (WASD/arrows or touch joystick; Space/touch Dash to evade; automatic pulses; `node --test void-relay/core.test.mjs`)

- Rack Room: `rack-room/index.html`
- Asphalt Trials: `asphalt-trials/index.html`
- Lunar Descent: `lunar-descent/index.html`

## Graphics

- Craghop (Three.js / WebGL 2): original albedo, normal, roughness and selected metallic maps; altitude-reactive sunlight with real-time shadow maps, lantern lighting and a bounded single-pass ACES color grade. **Settings → Cinematic graphics** disables the extra light and grade for lower-end devices. Auto-follow camera and reduced motion remain configurable.
- Ten Canvas 2D games: original procedural material detail, engine-appropriate highlights, light pools and screen-space/cast-shadow approximations, restrained camera feedback and scene-only color grades. These are PBR-inspired 2D rendering effects, not full 3D PBR. Precision Collapse changes only decorative scene rendering; its simulation and existing camera controls are unchanged.
- `python craghop/tests/graphics-browser.py` checks WebGL texture maps, real shadow casters, the grade pass, camera field of view, and saved graphics settings at four desktop/mobile sizes. It uses software WebGL for reproducibility, not a physical phone performance certification.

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

## Verify the physics collection

Run `node --test rack-room/physics.test.cjs asphalt-trials/physics.test.cjs lunar-descent/tests/physics.test.cjs` for deterministic simulations. Run `python tests/physics-arcade-smoke.py` with Playwright and a local server (optional `SII_URL` and `CHROMIUM_PATH`). For Asphalt Trials, `python tests/asphalt-timer-smoke.py` checks the armed clock, gas/brake taps, pause, restart, and separate circuit and lap-count records. Run `python tests/asphalt-lap-results.py` for accelerated deterministic race completion, lap splits and record isolation in the browser. Run `python tests/arcade-quality-smoke.py` for library discovery, interrupted-play handling and stationary race rendering.

Run `AXE_SCRIPT=/path/to/axe.min.js python tests/arcade-a11y-smoke.py` for automated mobile setup-screen WCAG A/AA checks (axe-core 4.13.0). This does not replace manual assistive technology testing.

For the new arena, run `python tests/void-relay-smoke.py` against the local server, using the same Playwright setup. It checks movement, dash, pause/focus, mobile layouts, reduced motion, storage fallback and a deterministic complete run.

Run `python tests/new-release-games-smoke.py` to verify the three new game cards, cover images, launch and return flow, including software WebGL for the 3D game.

Silent Blade uses cached, original Canvas 2D stone/metal/cloth-style surfaces, six stage-specific material palettes, a layered foliage atlas, and feathered wall-occluded torch lighting. The detailed overhead characters preserve their existing hitboxes, vision cones and controls. The camera and colour grade remain lightweight and respect reduced-motion settings; this is a 2D rendering treatment, not WebGL PBR. Run `python tests/silent-blade-graphics-smoke.py` to check all six stage launches at four desktop/mobile viewport sizes, touch/keyboard input, pause/resume, and that gameplay frames do not allocate new texture canvases.

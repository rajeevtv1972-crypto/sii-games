# Task List: CRAGHOP

- [x] Research 2026 popular game trends & read relevant installed skills
- [x] Vendor Three.js r187 locally & finalize `GDD.md`, `SPEC.md`, `tasks/`
- [x] Slice 1: Pure core modules (`config.js`, `rng.js`, `input.js`, `save.js`, `level.js`, `procgen.js`, `physics.js`)
- [x] Slice 2: Automated TDD test suite (`tests/core.test.mjs`) verifying physics, reachability, 200-seed sweep, save fallback, input buffer & bindings
- [x] Slice 3: Visuals (`textures.js`, `shaders.js`, `worldBuilder.js`) with sunlit PBR materials, GLSL sky/cloud/pulse shaders, Pip rig, instancing & pooled particles
- [x] Slice 4: Web Audio engine (`audio.js`) with bus graph, dB-mapped sliders, adaptive kalimba music, ducking, varied SFX
- [x] Slice 5: UI & accessibility (`index.html`, `styles.css`, `ui.js`) + orchestration (`main.js`) with `THREE.Timer`, interpolated camera, hit-stop, trauma shake, context loss recovery
- [x] Slice 6: Syntax checks, 16/16 unit tests, authored jump-distance audit, modal focus trap & restart hardening, static hygiene audit
- [x] Local Chromium WebGL browser verification (29 Dec 2026): 1440×900 desktop and 390×844, 320×640, 844×390 touch viewports. Actual ground movement, hop, first authored-anchor grapple latch and ascent; pause timer freeze, settings touch scrolling, resume, blur auto-pause, title return and Daily Seed launch passed, without page errors or missing local resources.
- [x] Forced no-WebGL 2 test at 320×640: readable fallback and working Return to Arcade link. Software WebGL and emulated touch only; physical Android/GPU performance and full summit playthrough remain unverified.

Repeat with `python craghop/tests/browser-smoke.py` (Python Playwright + Chrome installed; optional `CHROMIUM_PATH` and `CRAGHOP_URL`).

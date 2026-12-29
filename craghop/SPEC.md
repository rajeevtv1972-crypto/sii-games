# Spec: CRAGHOP — V1

## Objective

Build a polished, playable, 60 FPS 3D HTML5 platforming game inspired by 2026 viral hits (*Big Hops*, *Cairn*, *MIO: Memories in Orbit*, *Dodo Duckie*) in `d:\aa\craghop\`, using a modular ES module architecture with vendored Three.js r187 and comprehensive automated verification.

## Tech Stack

- HTML5 + CSS3 (design tokens, responsive safe-area layout, WCAG 2.2 AA contrast & focus rings)
- Vanilla ES2022 Modules (no bundler required; runs via any static HTTP server)
- Three.js `r187` (`0.187.0`) vendored locally under `vendor/three/`
- WebGL 2 renderer (`THREE.WebGLRenderer`, `PCFShadowMap`, `ACESFilmicToneMapping`, `THREE.Timer`)
- Web Audio API procedural sound & adaptive layered music
- Node.js `v26` built-in test runner (`node --test`) for pure simulation & generator tests

## Commands

- Run unit tests: `node --test d:\aa\craghop\tests\core.test.mjs`
- Serve locally: `python -m http.server 8765 -d d:\aa\craghop`
- Smoke check (browser): Open `http://localhost:8765/index.html` and verify zero console errors, live rendering, input response, context loss recovery, and responsive layout.

## Project Structure

```
d:\aa\craghop\
  index.html             Semantic shell, import map, minimal HUD & accessible overlays
  styles.css             Tokens, responsive safe-area layout, reduced-motion rules
  GDD.md                 One-page Game Design Document
  SPEC.md                This specification
  tasks/plan.md          Architecture & phased plan
  tasks/todo.md          Task checklist
  vendor/three/          Vendored Three.js r187 ES modules
  src/
    config.js            Shared constants & palette tokens
    rng.js               Deterministic SplitMix64 PRNG
    input.js             Named actions, physical keys, Gamepad deadzone, ActionBuffer, rebinding
    save.js              Versioned JSON persistence with .bak fallback & migration
    level.js             Authored 5-zone Summit Spire + reachability/pacing validators
    procgen.js           Seeded Daily Spire generator + reachability validation
    physics.js           Pure fixed-60Hz simulation (movement, jump feel, grapple, wall-grip)
    audio.js             Web Audio bus mixer, adaptive music, ducking, randomized SFX
    textures.js          Procedural PBR CanvasTextures (sRGB albedo + linear data maps)
    shaders.js           GLSL ES 3.00 shaders (sky dome, cloud-sea, pulse ring, beacon)
    worldBuilder.js      3D meshes, Pip rig, drop shadow, pooled particles, instancing
    ui.js                Event-driven HUD, screen stack, focus trap, lock-on reticle, settings
    main.js              Renderer, Timer loop, camera rig, hit-stop, trauma shake, orchestration
  tests/
    core.test.mjs        Comprehensive headless unit tests
```

## Boundaries

- **Always:** Keep simulation pure (no DOM/Three.js in `physics.js`, `level.js`, `procgen.js`, `rng.js`, `save.js`), use `THREE.Timer` (no deprecated `THREE.Clock`), tag color textures `SRGBColorSpace`, run unit tests after every logic change, expose `window.renderer` and `window.scene` for diagnostics.
- **Ask first:** External network dependencies or deleting unrelated workspace files.
- **Never:** Mutate other games in `d:\aa\`, leave console errors/warnings, use raw per-frame `lerp(a,b,const)`, store secrets or unsafe `innerHTML` with untrusted data, or use `THREE.PCFSoftShadowMap`.

## Success Criteria

1. Game loads offline with vendored Three.js r187, zero console errors, zero warnings.
2. Core unit test suite passes: SplitMix64 pinned vectors, jump feel (apex, coyote, buffer, var jump, wall-kick, grapple swing), tunnel test, rate independence (30 Hz vs 144 Hz feed), authored level reachability & pacing, 200-seed procgen sweep (zero failures, high distinctness), save roundtrip & corruption `.bak` fallback, input radial deadzone & buffer & conflict-checked rebinding.
3. Live browser check confirms sunlit stylized 3D spire, smooth Pip animation, working jump & tongue-grapple & croak, crisp drop-shadow ring, adaptive sky gradient, event-driven HUD, pause/settings/rebind/victory screens, and WebGL context-loss recovery.
4. Responsive layout works cleanly at `1280×720`, ultrawide, and mobile narrow viewports with accessible focus rings & ≥4.5:1 text contrast.

## Out of Scope (Deferred to V2)

- Online leaderboards / ghost replays (local best times + seed sharing cover V1).
- Custom glTF character import (procedural stylized rig looks crisp and loads instantaneously).
- Multiplayer co-op (single-player ascent keeps scope tight and latency-free).

# Implementation Plan: CRAGHOP

Source spec: `SPEC.md`

## Overview

Build `CRAGHOP` in thin verifiable vertical slices: first pure simulation/data modules proved by Node.js headless tests, then Three.js r187 visuals, GLSL shaders, procedural PBR textures, Web Audio mixer, and accessible event-driven UI, finally runtime verification in a real browser and a five-axis code review pass.

## Architecture Decisions

- **Pure headless simulation (`src/physics.js`)**: All movement, collisions, coyote/buffer tick stamps, wall-grip stamina, moving platforms, crumbling shale, bounce mushrooms, fireflies, piton checkpoints, and tongue-grapple pendulum/pull run at fixed `60 Hz` with zero DOM or Three.js dependencies. Render meshes interpolate between `prevPos` and `pos`.
- **Vendored Three.js r187 (`vendor/three/`)**: Guaranteed offline loading, exact API compatibility with `THREE.Timer`, soft `PCFShadowMap`, `ACESFilmicToneMapping`.
- **Single-source config (`src/config.js`)**: Every physics constant, feel knob, palette token, and audio default lives in one file.
- **Event-driven UI (`src/ui.js`)**: HUD updates only when state changes (altitude meter quantized, fireflies, stamina threshold, checkpoints, screen transitions, device glyph changes). Screen flow is an explicit stack (`title`, `playing`, `pause`, `settings`, `victory`).
- **Accessibility & feel built in from the start**: Shake strength slider, reduce flashing/motion, master/music/SFX dB-curved sliders, rebindable keys, gamepad support with radial deadzone, touch controls, focus trap on modals, ARIA live announcements.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| 3D depth judgment feels hard on jumps | High | Ground-projected drop-shadow ring directly below Pip + clear ledge bevel rims + coyote time & jump buffer |
| Player gets stuck or misses a ledge on authored spire | High | Automated jump-reach measurement & reachability validation in `core.test.mjs` |
| WebGL shadows cut off or cause acne on tall spire | Med | Directional light shadow frustum follows Pip each frame, tuned negative `bias` + `normalBias` |
| Browser autoplay blocks Web Audio | Med | Lazy `AudioContext` unlock on first pointer/key gesture, silent fallback if unavailable |
| Camera fights user without pointer lock | Med | Smooth mouse-drag orbit + `Q/E` keys + subtle auto-align behind movement + optional pointer lock toggle |

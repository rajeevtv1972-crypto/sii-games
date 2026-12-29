# CRAGHOP — Game Design Document

**Engine:** Plain HTML5 + Three.js r187 (ES modules, local vendor copy, WebGL 2)  
**Genre:** 3D Vertical Grapple-Platformer / Summit Ascent  
**Inspiration (2026 Trends):** *Big Hops* (tongue-grapple kinetic platforming), *Cairn* (vertical cliff stamina, piton checkpoints, quiet summit vista), *MIO: Memories in Orbit* (stylized atmospheric twilight palette), *Dodo Duckie* (playful resonant croak wayfinding call).  
**Target Platform:** Modern desktop & mobile browsers (keyboard + mouse, Gamepad API, touch controls).

## Core Fantasy & Loop

You play **Pip**, a nimble alpine frog ascending a sunlit floating limestone spire to reach the Golden Cairn at `92 m`. Every jump feels snappy and forgiving, the elastic tongue-grapple converts swing momentum into joyful arcs across open sky, pitons mark tranquil breathing points, and a cheeky **Croak** sends out a visible acoustic ring that highlights your next anchor.

1. **Hop & Scout** — Orbit camera freely, read golden sightlines, judge landings via Pip's crisp ground drop-shadow ring.
2. **Grapple & Slingshot** — Lock onto glowing Lotus/Brass anchors (`Click` / `F` / `Shift` / Gamepad `X`/`RB`), swing in, and press `Space` to super-slingshot!
3. **Grip & Checkpoint** — Slide/scramble briefly against sheer limestone walls using a diegetic stamina arc; hammer brass Pitons on safe ledges to save progress.
4. **Reach the Summit** — Climb from Meadow Base through Breeze Terrace and the Cloud-Swing Gauntlet to light the Golden Cairn, collecting up to 12 optional Sun-Fireflies along risk/reward branches.

## Controls (Default, Rebindable)

| Action | Keyboard / Mouse | Gamepad | Touch |
|---|---|---|---|
| Move | `W A S D` / Arrows | Left Stick (radial deadzone 0.2) | Virtual Joystick |
| Orbit Camera | Mouse drag / `Q` `E` (or pointer lock on click) | Right Stick | Drag canvas |
| Jump / Double-Hop / Slingshot | `Space` | `A` / South | Jump button |
| Tongue Grapple | `Left Click` / `F` / `Shift` | `X` / `RB` | Grapple button |
| Croak (Ping next anchor & bells) | `C` / `R` (Hold `R` or button to respawn) | `Y` / `B` | Croak button |
| Pause | `Escape` / `P` | `Start` | Pause button |

## Feature Index

| Feature | Status | Home |
|---|---|---|
| Fixed-60Hz 3D controller (coyote, buffer, var jump, wall-grip, grapple) | implemented | `src/physics.js` |
| Authored 5-zone Summit Spire (`92 m`) | implemented | `src/level.js` |
| Seeded Daily Spire generator (SplitMix64 + reachability check) | implemented | `src/procgen.js` |
| Altitude-reactive GLSL shaders (sky dome, cloud sea, croak ring) | implemented | `src/shaders.js` |
| Procedural PBR CanvasTextures (sRGB albedo + linear roughness/bump) | implemented | `src/textures.js` |
| Web Audio mixing graph, adaptive kalimba music, varied SFX | implemented | `src/audio.js` |
| Event-driven HUD, screen stack, a11y settings & rebinding | implemented | `src/ui.js` |
| Versioned crash-safe save system (best times, settings, bindings) | implemented | `src/save.js` |

## Starting Tuning Numbers (`[ASSUMPTION]`)

- Physics tick: `60 Hz` (`FIXED_DT = 1/60`), max 8 steps per frame, render interpolation enabled.
- Run speed: `9.5 u/s`, ground accel: `85 u/s²` (~0.11 s to top speed), air control: `0.68×`.
- Jump height target: `~3.8 u`, rise gravity: `28 u/s²`, fall gravity: `50 u/s²` (`~1.79×`), apex hang: `0.5×` below `|vy| < 4.5 u/s`.
- Coyote time: `0.10 s` (6 ticks), jump buffer: `0.12 s` (7 ticks), jump release cut: `0.48×`.
- Double-hop (mid-air puff): `1` charge, refreshed on ground, wall-kick, grapple latch, or bounce mushroom.
- Tongue grapple max range: `18.5 u`, pull speed: `24 u/s`, slingshot bonus impulse on release/jump.
- Wall grip stamina: `2.4 s` continuous climb/slide, refills quickly on ledges.
- Target frame budget: `16.67 ms` (60 FPS), pixel ratio capped at `1.5`.

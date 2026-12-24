/* global module */
(function (root) {
  'use strict';

  const CONFIG = {
    // CrazyGames SDK v3 toggle:
    // Set enableCrazyGamesSDK = false for a clean Basic Launch build if desired.
    // Even when true, the wrapper auto-detects missing/local SDK gracefully.
    enableCrazyGamesSDK: true,
    midgameCooldownSec: 75,
    midgameMinLevel: 3, // Only consider midgame ads starting after clearing level 3+

    // Logical virtual coordinate space (16:9, scaled crisply to any viewport)
    WIDTH: 1280,
    HEIGHT: 720,
    ARENA_PAD: 32,

    // Fixed-timestep deterministic physics (consistent across 60Hz–165Hz monitors)
    FIXED_DT: 1 / 120,
    MAX_FRAME_DT: 0.05,
    MAX_FLIGHT_TIME: 14.0,
    SETTLE_SPEED: 22,
    SETTLE_HOLD: 0.55,

    // Orb & launcher physics
    ORB_RADIUS: 13,
    MAX_PULL: 148,
    MIN_PULL: 22,
    LAUNCH_SPEED_SCALE: 7.45, // px/s per px pulled (max ~1102 px/s)
    MIN_LAUNCH_SPEED: 230,
    GLOBAL_DRAG: 0.045, // gentle air damping per second (exp(-drag*dt))
    WALL_RESTITUTION: 0.90,
    BUMPER_SPEED_BOOST: 1.18,
    BUMPER_MIN_SPEED: 520,
    MAX_ORB_SPEED: 1380,
    MAX_ORBS: 16,

    // Scoring
    SCORE_PRISM: 250,
    SCORE_GLASS: 100,
    SCORE_BOMB: 180,
    SCORE_UNUSED_SHOT: 400,
    SCORE_STAR_MOTE: 150,
    SCORE_BOUNCE_BONUS: 25,

    // Trajectory preview
    PREVIEW_STEPS: 135, // ~1.125s of flight preview
    PREVIEW_MAX_BOUNCES: 1,
    HINT_STEPS: 460, // Full golden hint preview when unlocked

    // Save key
    SAVE_KEY: 'prism_sling_save_v1',

    // Stylized neon/arcade palette
    COLORS: {
      bgDeep: '#090c1a',
      bgMid: '#121833',
      bgGlow: '#1c244c',
      grid: 'rgba(110, 148, 255, 0.065)',
      wallFill: '#1a2342',
      wallStroke: '#5273b8',
      wallHighlight: '#8fb4ff',
      prismPrimary: '#2df5ff',
      prismCore: '#e8ffff',
      prismAlt: '#6c7dff',
      mote: '#ffe066',
      bumper: '#3df5b5',
      glass: '#ffb347',
      glassStrong: '#ff7e47',
      gravity: '#9d5cff',
      gravityCore: '#2b0d59',
      repulsor: '#ff4fd8',
      portalA: '#2ef2c9',
      portalB: '#ff7866',
      splitter: '#56ff7f',
      hazard: '#ff3b5c',
      bomb: '#ff8a2b',
      gate: '#7da2ff',
      orb: '#ffffff',
      orbTrail: '#4ce8ff',
      slingBand: '#59e8ff',
      hintGold: '#ffd85c',
      text: '#f2f6ff',
      muted: '#93a6d4',
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  } else {
    root.PrismSling = root.PrismSling || {};
    root.PrismSling.CONFIG = CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

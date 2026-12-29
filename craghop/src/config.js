/**
 * Single source of truth for CRAGHOP tuning, feel, camera, palette, and audio defaults.
 * Every numeric value used by physics, level validation, shaders, and UI lives here.
 */

export const GAME_TITLE = 'CRAGHOP';
export const SAVE_KEY = 'craghop.save.v1';
export const SAVE_BAK_KEY = 'craghop.save.v1.bak';
export const SAVE_VERSION = 1;

export const PHYSICS = Object.freeze({
  FIXED_DT: 1 / 60,
  TICK_RATE: 60,
  MAX_STEPS_PER_FRAME: 8,
  MAX_FRAME_DT: 0.1,

  // Player collider (capsule-like cylinder footprint + height)
  PLAYER_RADIUS: 0.58,
  PLAYER_HEIGHT: 1.35,

  // Movement (platformer skill targets)
  RUN_SPEED: 10.0,
  GROUND_ACCEL: 88.0,
  GROUND_DECEL: 76.0,
  AIR_ACCEL: 58.0,
  AIR_DECEL: 18.0,
  TURN_BOOST: 1.35,

  // Jump feel (derived for ~4.2u apex, snappy 1.7x fall gravity, forgiving windows)
  JUMP_VELOCITY: 14.8,
  DOUBLE_JUMP_VELOCITY: 13.6,
  JUMP_CUT: 0.48,
  RISE_GRAVITY: 28.0,
  FALL_GRAVITY: 48.0,
  APEX_THRESHOLD: 4.5,
  APEX_HANG: 0.5,
  MAX_FALL_SPEED: 24.0,
  COYOTE_TIME: 0.1,     // 6 ticks @ 60 Hz
  JUMP_BUFFER: 0.12,    // 7 ticks @ 60 Hz
  ACTION_BUFFER: 0.16,  // discrete grapple/croak buffer
  STEP_UP_HEIGHT: 0.45,

  // Cairn wall grip & wall-kick
  WALL_SLIDE_MAX_SPEED: 4.5,
  WALL_CLIMB_SPEED: 5.4,
  WALL_KICK_UP: 14.2,
  WALL_KICK_OUT: 9.8,
  WALL_KICK_LOCK: 0.15,
  MAX_STAMINA: 2.4,         // seconds of active climb/grip
  STAMINA_RECOVER_RATE: 2.2,
  STAMINA_SLIDE_COST: 0.25, // fraction of climb cost while merely sliding

  // Big Hops elastic tongue grapple
  GRAPPLE_RANGE: 20.5,
  GRAPPLE_PULL_SPEED: 24.5,
  GRAPPLE_REEL_ACCEL: 62.0,
  GRAPPLE_RELEASE_BOOST_Y: 13.8,
  GRAPPLE_RELEASE_BOOST_XZ: 6.2,
  GRAPPLE_COOLDOWN: 0.18,
  GRAPPLE_MIN_DIST: 1.7,
  GRAPPLE_FIRE_TIME: 0.08,
  GRAPPLE_MAX_DURATION: 1.35,

  // Bounce mushroom
  BOUNCE_VELOCITY: 21.5,

  // Crumbling shale
  SHALE_SHAKE_TIME: 0.58,
  SHALE_RESPAWN_TIME: 3.2,

  // Croak wave
  CROAK_COOLDOWN: 0.65,
  CROAK_BEACON_DURATION: 3.5,
  CROAK_RADIUS: 34.0,

  // Fall rescue threshold below active checkpoint
  FALL_RESPAWN_DROP: 19.0,
  MAX_SPEED: 38.0,
});

export const CAMERA = Object.freeze({
  FOV: 58,
  NEAR: 0.2,
  FAR: 520,
  DEFAULT_DIST: 12.5,
  MIN_DIST: 7.0,
  MAX_DIST: 20.0,
  DEFAULT_PITCH: 0.34,
  MIN_PITCH: -0.25,
  MAX_PITCH: 1.12,
  FOLLOW_RATE: 8.5,
  LOOK_AHEAD: 1.8,
  TARGET_HEIGHT: 1.45,
  SHAKE_DECAY: 1.65,
  SHAKE_MAX_OFFSET: 0.48,
  SHAKE_MAX_ROLL: 0.035,
  MOUSE_SENSITIVITY: 0.0046,
  KEY_ORBIT_SPEED: 2.1,
  PAD_ORBIT_SPEED: 2.6,
});

export const COLLISION_LAYER = Object.freeze({
  WORLD: 1 << 0,
  PLAYER: 1 << 1,
  ANCHOR: 1 << 2,
  PICKUP: 1 << 3,
  BOUNCE: 1 << 4,
  HAZARD: 1 << 5,
});

export const PALETTE = Object.freeze({
  // World colors (sunlit alpine meadow -> warm coral twilight zenith)
  skyBaseTop: 0x3b8ea5,
  skyBaseMid: 0x9ad1d4,
  skyBaseHorizon: 0xf7e3c3,
  skySummitTop: 0x3f2d63,
  skySummitMid: 0xb66078,
  skySummitHorizon: 0xffc08c,

  grassTop: '#6bbf69',
  grassDeep: '#3d8349',
  limestoneLight: '#e9dcc6',
  limestoneMid: '#c6b095',
  limestoneDark: '#8c7760',
  shaleColor: '#7b6d6b',
  basaltColor: '#504b5e',
  bargeWood: '#c4834b',
  brass: '#e8b64c',
  coral: '#f46d75',
  lotusGlow: '#ffe07a',

  // Hero Pip
  frogBody: 0x2ea889,
  frogBelly: 0xf6ebd2,
  frogScarf: 0xf4654d,
  frogEye: 0xffb733,
  tongue: 0xf46d7d,
});

export const AUDIO_DEFAULTS = Object.freeze({
  masterVolume: 0.72,
  musicVolume: 0.48,
  sfxVolume: 0.85,
  muted: false,
});

export const ACCESSIBILITY_DEFAULTS = Object.freeze({
  shakeStrength: 1.0,      // 0..1
  reduceMotion: false,
  reduceFlashing: false,
  highContrastReticle: false,
  invertY: false,
  autoFollowCamera: true,
  cinematicGraphics: true,
  sensitivity: 1.0,        // 0.4..2.0
});

export const DEFAULT_BINDINGS = Object.freeze({
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  grapple: 'KeyF',
  croak: 'KeyC',
  camLeft: 'KeyQ',
  camRight: 'KeyE',
  respawn: 'KeyR',
  pause: 'Escape',
});

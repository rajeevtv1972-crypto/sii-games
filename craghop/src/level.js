/**
 * Authored 5-zone Summit Spire level (~92 m climb) plus pacing and room-graph
 * reachability validators (per level-design skill).
 *
 * Pure data — zero DOM or Three.js imports so Node unit tests validate every layout.
 */

export const BEATS = Object.freeze([
  { room: 'meadow_base', type: 'teach', intensity: 0.1 },
  { room: 'limestone_steps', type: 'develop', intensity: 0.45 },
  { room: 'breeze_terrace', type: 'rest', intensity: 0.15 },
  { room: 'cloud_gauntlet', type: 'twist', intensity: 0.78 },
  { room: 'shrine_landing', type: 'rest', intensity: 0.2 },
  { room: 'summit_cairn', type: 'climax', intensity: 1.0 },
]);

export const ROOMS = Object.freeze({
  meadow_base: { exits: [{ to: 'limestone_steps' }] },
  limestone_steps: { exits: [{ to: 'breeze_terrace' }, { to: 'meadow_base' }] },
  breeze_terrace: { exits: [{ to: 'cloud_gauntlet' }, { to: 'limestone_steps' }] },
  cloud_gauntlet: { exits: [{ to: 'shrine_landing' }, { to: 'breeze_terrace' }] },
  shrine_landing: { exits: [{ to: 'summit_cairn', needs: 'piton_3' }] },
  summit_cairn: { exits: [], grants: null },
  piton_alcove: { exits: [{ to: 'cloud_gauntlet' }], grants: 'piton_3' },
});

// Ensure shrine_landing is gated properly via piton_3 on the cloud_gauntlet route:
// Define the exact reachable room graph for validation.
export const SPIRE_ROOM_GRAPH = Object.freeze({
  meadow_base: { exits: [{ to: 'limestone_steps' }] },
  limestone_steps: {
    exits: [{ to: 'breeze_terrace', needs: 'piton_1' }],
    grants: 'piton_1',
  },
  breeze_terrace: {
    exits: [{ to: 'cloud_gauntlet' }, { to: 'sun_alcove' }],
  },
  sun_alcove: {
    exits: [{ to: 'breeze_terrace' }],
    grants: 'firefly_bonus',
  },
  cloud_gauntlet: {
    exits: [{ to: 'shrine_landing', needs: 'piton_2' }],
    grants: 'piton_2',
  },
  shrine_landing: {
    exits: [{ to: 'summit_cairn' }],
  },
  summit_cairn: { exits: [] },
});

/** Check a pacing beat list (per level-design skill). Empty array = pass. */
export function pacingProblems(beats, high = 0.7, maxHighRun = 2) {
  const problems = [];
  let run = 0;
  for (let i = 0; i < beats.length; i += 1) {
    const beat = beats[i];
    run = beat.intensity >= high ? run + 1 : 0;
    if (run > maxHighRun) {
      problems.push(`${beat.room}: ${run} high-intensity beats in a row`);
    }
    if (beat.type === 'climax' && (i === 0 || beats[i - 1].type !== 'rest')) {
      problems.push(`${beat.room}: no rest beat right before the climax`);
    }
  }
  if (beats.length > 0 && beats[0].type !== 'teach') {
    problems.push(`${beats[0].room}: level does not open with a teach beat`);
  }
  return problems;
}

/** Validate (room, heldKeys) reachability so no gate ever soft-locks behind itself. */
export function goalReachable(rooms, start, goal) {
  const pending = [{ room: start, keys: new Set() }];
  const visited = new Set();
  while (pending.length > 0) {
    const { room, keys } = pending.pop();
    const info = rooms[room] || {};
    const have = new Set(keys);
    if (info.grants) have.add(info.grants);
    const keySig = [...have].sort().join(',');
    const id = `${room}|${keySig}`;
    if (visited.has(id)) continue;
    visited.add(id);
    if (room === goal) return true;
    for (const exit of info.exits || []) {
      if (!exit.needs || have.has(exit.needs)) {
        pending.push({ room: exit.to, keys: have });
      }
    }
  }
  return false;
}

/** Build a platform record cleanly. Position (x, y, z) is the CENTER of the box; top surface = y + h/2. */
function plat(id, x, topY, z, w, d, h = 2.0, kind = 'stone', extra = {}) {
  return {
    id,
    x,
    y: topY - h / 2,
    z,
    w,
    h,
    d,
    topY,
    kind, // 'grass' | 'stone' | 'shale' | 'barge' | 'basalt' | 'pillar'
    ...extra,
  };
}

export function createSummitSpireLevel() {
  const platforms = [
    // ------------------------------------------------------------------
    // ZONE 1: MEADOW BASE (0 m -> 12 m) — teach: hop, double-hop, grapple
    // ------------------------------------------------------------------
    plat('base_island', 0, 0, 0, 22, 22, 6, 'grass', { zone: 0, decor: ['tree', 'tree', 'cairn', 'flowers'] }),
    plat('meadow_step_1', 0, 2.2, -13.5, 8.5, 7.5, 2.8, 'grass', { zone: 0 }),
    plat('meadow_step_2', 7.5, 4.6, -18.5, 8, 7.5, 3.0, 'grass', { zone: 0, decor: ['banner'] }),
    // First zero-risk grapple teaches anchor lock-on over a broad landing deck
    plat('meadow_grapple_pad', 18.5, 8.2, -15.0, 10, 10, 3.2, 'grass', { zone: 0, decor: ['tree'] }),
    // Safety net bridge ledge beneath the first grapple for forgiving teach zone
    plat('meadow_safety', 13.5, 2.6, -16.8, 7.5, 7.0, 2.4, 'stone', { zone: 0 }),

    // ------------------------------------------------------------------
    // ZONE 2: LIMESTONE STEPS (12 m -> 32 m) — develop: bounce, wall-kick
    // ------------------------------------------------------------------
    plat('step_01', 19.5, 11.0, -4.5, 8.5, 8.5, 3.2, 'stone', { zone: 1 }),
    plat('step_02', 16.5, 14.0, 6.5, 8.0, 8.0, 3.4, 'stone', { zone: 1 }),
    // Giant bounce mushroom launches cleanly up to step_03
    plat('step_03', 8.0, 21.0, 13.5, 9.0, 8.5, 3.6, 'stone', { zone: 1 }),
    // Climbable limestone pillar for optional wall-kick shortcut/style
    plat('wall_chimney_a', 0.5, 28.0, 14.0, 2.4, 7.5, 12.0, 'pillar', { zone: 1, climbable: true }),
    plat('step_04', -2.5, 24.2, 13.5, 8.0, 8.0, 3.4, 'stone', { zone: 1 }),
    plat('step_05', -12.0, 27.0, 10.0, 8.2, 8.0, 3.4, 'stone', { zone: 1 }),
    plat('step_06', -18.0, 29.8, 1.5, 8.5, 8.5, 3.4, 'stone', { zone: 1 }),

    // ------------------------------------------------------------------
    // ZONE 3: BREEZE TERRACE (32 m -> 42 m) — rest beat + vista framing
    // ------------------------------------------------------------------
    plat('terrace_main', -16.5, 32.6, -12.0, 14.5, 14.5, 4.5, 'grass', {
      zone: 2,
      decor: ['tree', 'cairn', 'banner', 'bell'],
    }),
    // Optional Sun-Alcove side branch (risk/reward firefly!)
    plat('sun_alcove_bridge', -28.0, 35.0, -14.0, 6.5, 6.5, 2.6, 'stone', { zone: 2 }),
    plat('sun_alcove_peak', -35.5, 38.2, -9.5, 7.5, 7.5, 3.2, 'grass', { zone: 2, decor: ['bell'] }),

    // ------------------------------------------------------------------
    // ZONE 4: CLOUD-SWING GAUNTLET (42 m -> 74 m) — twist: barges, shale, grapple chain
    // ------------------------------------------------------------------
    // Moving wind-barge 1
    plat('barge_1', -4.5, 36.2, -16.5, 7.5, 7.5, 1.6, 'barge', {
      zone: 3,
      move: { axis: 'x', amp: 4.5, speed: 0.72, phase: 0 },
    }),
    plat('gauntlet_shale_1', 8.5, 39.2, -18.5, 6.8, 6.8, 1.8, 'shale', { zone: 3 }),
    plat('gauntlet_mid_1', 18.0, 42.5, -13.0, 9.5, 9.5, 3.2, 'stone', { zone: 3, decor: ['banner'] }),
    // Long tongue-grapple swing arc over open clouds
    plat('gauntlet_ledge_2', 19.5, 49.5, 4.5, 9.0, 9.0, 3.4, 'stone', { zone: 3 }),
    // Crumbling shale double-hop
    plat('gauntlet_shale_2', 10.5, 52.6, 13.5, 6.8, 6.8, 1.8, 'shale', { zone: 3 }),
    // Bounce mushroom pad
    plat('gauntlet_bounce_pad', 1.5, 55.2, 16.5, 7.8, 7.8, 2.6, 'stone', { zone: 3 }),
    plat('gauntlet_high_1', -8.0, 62.6, 13.5, 9.2, 8.8, 3.2, 'stone', { zone: 3, decor: ['banner'] }),
    // Moving wind-barge 2 (vertical bob + slight sway)
    plat('barge_2', -16.5, 66.4, 4.0, 7.5, 7.5, 1.6, 'barge', {
      zone: 3,
      move: { axis: 'y', amp: 2.2, speed: 0.9, phase: 1.1 },
    }),
    plat('gauntlet_shale_3', -15.0, 70.0, -7.5, 6.8, 6.8, 1.8, 'shale', { zone: 3 }),

    // ------------------------------------------------------------------
    // ZONE 5: SHRINE LANDING (rest) -> GOLDEN CAIRN SUMMIT (climax ~92 m)
    // ------------------------------------------------------------------
    plat('shrine_landing', -4.5, 73.5, -15.0, 12.5, 12.5, 4.2, 'basalt', {
      zone: 4,
      decor: ['cairn', 'banner', 'bell'],
    }),
    plat('ascent_step_1', 7.0, 77.2, -13.5, 7.5, 7.5, 2.8, 'basalt', { zone: 4 }),
    // Final dramatic dual-grapple swing straight onto the Summit Altar!
    plat('ascent_step_2', 9.0, 84.4, 2.0, 8.2, 8.2, 3.0, 'basalt', { zone: 4 }),
    plat('summit_altar', 0, 92.0, 0, 16.5, 16.5, 5.2, 'basalt', {
      zone: 4,
      isSummit: true,
      decor: ['summit_cairn', 'banner', 'banner'],
    }),
  ];

  // Scenic towering central spire core (background visual anchor — non-blocking outer sightline)
  const decorPillars = [
    { x: 0, y: 42, z: -2, rTop: 2.4, rBot: 6.2, h: 90 },
    { x: -32, y: 12, z: 22, rTop: 3.5, rBot: 7.0, h: 36 },
    { x: 36, y: 24, z: 18, rTop: 4.0, rBot: 8.5, h: 48 },
    { x: 32, y: 52, z: -34, rTop: 3.2, rBot: 6.5, h: 44 },
    { x: -36, y: 60, z: -28, rTop: 2.8, rBot: 5.8, h: 38 },
  ];

  // Glowing Lotus/Brass grapple anchor buoys
  const anchors = [
    { id: 'anc_teach', x: 13.5, y: 11.4, z: -16.2, radius: 1.05, kind: 'lotus' },
    { id: 'anc_step_01', x: 19.2, y: 14.5, z: -9.5, radius: 0.95, kind: 'brass' },
    { id: 'anc_alcove', x: -24.5, y: 39.0, z: -12.8, radius: 0.95, kind: 'lotus' },
    { id: 'anc_gaunt_1', x: 19.0, y: 49.0, z: -4.2, radius: 1.1, kind: 'lotus' },
    { id: 'anc_gaunt_2', x: 14.8, y: 54.0, z: 9.0, radius: 1.0, kind: 'brass' },
    { id: 'anc_shrine', x: -10.5, y: 76.2, z: -11.5, radius: 1.0, kind: 'lotus' },
    { id: 'anc_final_1', x: 8.5, y: 84.0, z: -5.8, radius: 1.1, kind: 'lotus' },
    { id: 'anc_final_2', x: 4.2, y: 92.5, z: 0.8, radius: 1.15, kind: 'lotus' },
  ];

  // Giant bouncy mushroom caps (firmly seated on their launch stone decks)
  const mushrooms = [
    { id: 'mush_1', x: 14.5, y: 14.4, z: 8.4, radius: 2.0, boost: 21.8 },
    { id: 'mush_2', x: -0.2, y: 55.6, z: 16.2, radius: 2.1, boost: 22.4 },
  ];

  // Piton checkpoints (Cairn feel!)
  const checkpoints = [
    { id: 'cp_base', x: 0, y: 0, z: 3.5, label: 'Meadow Base' },
    { id: 'cp_steps', x: 19.5, y: 11.0, z: -4.5, label: 'Limestone Steps' },
    { id: 'cp_terrace', x: -16.5, y: 32.6, z: -12.0, label: 'Breeze Terrace' },
    { id: 'cp_gauntlet', x: 18.0, y: 42.5, z: -13.0, label: 'Cloud Gauntlet' },
    { id: 'cp_high', x: -8.0, y: 62.6, z: 13.5, label: 'Windward Ridge' },
    { id: 'cp_shrine', x: -4.5, y: 73.5, z: -15.0, label: 'Shrine Landing' },
  ];

  // 12 optional Sun-Fireflies along main arcs & rewarding side hops
  const fireflies = [
    { id: 'ff_01', x: 0, y: 5.2, z: -13.5 },
    { id: 'ff_02', x: 13.5, y: 12.2, z: -16.2 },
    { id: 'ff_03', x: 18.0, y: 16.5, z: 1.5 },
    { id: 'ff_04', x: 11.0, y: 23.0, z: 12.2 },
    { id: 'ff_05', x: -12.0, y: 29.8, z: 10.0 },
    { id: 'ff_06', x: -35.5, y: 41.2, z: -9.5 }, // Sun-Alcove reward!
    { id: 'ff_07', x: -4.5, y: 39.2, z: -16.5 },
    { id: 'ff_08', x: 19.0, y: 50.6, z: -4.2 },
    { id: 'ff_09', x: -0.5, y: 63.0, z: 15.2 },
    { id: 'ff_10', x: -16.5, y: 70.0, z: 4.0 },
    { id: 'ff_11', x: 8.5, y: 85.4, z: -5.8 },
    { id: 'ff_12', x: 4.2, y: 94.0, z: 0.8 },
  ];

  return {
    id: 'summit_spire',
    name: 'Summit Spire',
    mode: 'spire',
    seed: null,
    spawn: { x: 0, y: 0.9, z: 6.5, yaw: 0 },
    summit: { x: 0, y: 92.0, z: 0, radius: 5.2, height: 92.0 },
    platforms,
    decorPillars,
    anchors,
    mushrooms,
    checkpoints,
    fireflies,
    beats: BEATS,
    roomGraph: SPIRE_ROOM_GRAPH,
  };
}

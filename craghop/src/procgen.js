/**
 * Seeded Daily Spire generator built on SplitMix64 (per procedural-gen skill).
 * Derives independent child streams for layout, anchors, and collectibles,
 * and enforces strict jump/grapple reachability between consecutive ledges.
 */

import { PHYSICS } from './config.js';
import { SplitMix64, hashSeedString } from './rng.js';

export const PROCGEN_STEPS = 22;

function makePlatform(id, x, topY, z, w, d, h, kind, extra = {}) {
  return { id, x, y: topY - h / 2, z, w, h, d, topY, kind, ...extra };
}

/** Generate a deterministic vertical spire from any string or integer seed. */
export function generateSeededSpire(seedInput = '2026-12-29', steps = PROCGEN_STEPS) {
  const numericSeed =
    typeof seedInput === 'bigint'
      ? seedInput
      : typeof seedInput === 'number'
        ? BigInt(Math.floor(seedInput))
        : hashSeedString(seedInput);

  const rootRng = new SplitMix64(numericSeed);
  const layoutRng = rootRng.fork(101);
  const gimmickRng = rootRng.fork(202);
  const bonusRng = rootRng.fork(303);
  const decorRng = rootRng.fork(404);

  const platforms = [];
  const anchors = [];
  const mushrooms = [];
  const checkpoints = [];
  const fireflies = [];
  const decorPillars = [];

  // Base meadow platform
  platforms.push(
    makePlatform('pg_base', 0, 0, 0, 18, 18, 5, 'grass', { zone: 0, decor: ['tree', 'cairn'] })
  );
  checkpoints.push({ id: 'pg_cp_0', x: 0, y: 0, z: 2.0, label: 'Base Camp' });

  let prev = { x: 0, y: 0, z: 0, halfW: 9, halfD: 9 };
  let angle = -Math.PI / 2;
  let fireflyIdx = 0;

  for (let i = 1; i <= steps; i += 1) {
    const progress = i / steps;
    const isCheckpoint = i % 6 === 0;
    const isSummit = i === steps;
    const zone = Math.min(4, Math.floor(progress * 5));

    // Decide step archetype while staying well inside measured reach
    const roll = isSummit || isCheckpoint ? 0.1 : gimmickRng.nextFloat();
    let archetype = 'hop';
    if (!isSummit && !isCheckpoint) {
      if (roll > 0.72) archetype = 'grapple';
      else if (roll > 0.54) archetype = 'barge';
      else if (roll > 0.36) archetype = 'shale';
      else if (roll > 0.24) archetype = 'bounce';
    }

    // Orbit gently around central spire so sightlines stay dramatic
    angle += layoutRng.range(0.52, 0.88);
    const orbitRadius = layoutRng.range(10.5, 16.0);

    let dxMax = 6.2;
    let dyStep = layoutRng.range(2.2, 3.0);
    if (archetype === 'grapple') {
      dxMax = 11.5;
      dyStep = layoutRng.range(3.6, 5.2);
    } else if (archetype === 'bounce') {
      dxMax = 7.2;
      dyStep = layoutRng.range(5.6, 6.8);
    }

    // Propose point around the spiral, then clamp horizontal distance to guaranteed reach!
    let nextX = isSummit ? 0 : Math.cos(angle) * orbitRadius;
    let nextZ = isSummit ? 0 : Math.sin(angle) * orbitRadius;

    const toNextX = nextX - prev.x;
    const toNextZ = nextZ - prev.z;
    const horizDist = Math.hypot(toNextX, toNextZ);
    const safeCenterDist =
      (prev.halfW + 3.8) * 0.6 + (archetype === 'grapple' ? 8.2 : archetype === 'bounce' ? 5.2 : 4.2);
    const maxDist = Math.min(safeCenterDist + dxMax * 0.35, PHYSICS.GRAPPLE_RANGE - 4.5);

    if (horizDist > maxDist) {
      const scale = maxDist / horizDist;
      nextX = prev.x + toNextX * scale;
      nextZ = prev.z + toNextZ * scale;
    } else if (horizDist < 7.2 && !isSummit) {
      const dirX = horizDist > 0.01 ? toNextX / horizDist : Math.cos(angle);
      const dirZ = horizDist > 0.01 ? toNextZ / horizDist : Math.sin(angle);
      nextX = prev.x + dirX * 7.8;
      nextZ = prev.z + dirZ * 7.8;
    }

    const nextY = Number((prev.y + dyStep).toFixed(2));
    const size = isSummit ? 15.0 : isCheckpoint ? 10.5 : layoutRng.range(6.8, 8.8);
    const h = archetype === 'barge' ? 1.6 : archetype === 'shale' ? 1.8 : 3.0;

    let kind = 'stone';
    if (zone === 0 || (isCheckpoint && zone <= 2)) kind = 'grass';
    else if (zone === 4 || isSummit) kind = 'basalt';
    if (archetype === 'barge') kind = 'barge';
    if (archetype === 'shale') kind = 'shale';

    const extra = { zone };
    if (isSummit) {
      extra.isSummit = true;
      extra.decor = ['summit_cairn', 'banner', 'banner'];
    } else if (isCheckpoint) {
      extra.decor = ['cairn', 'banner', 'bell'];
    } else if (decorRng.nextFloat() > 0.65 && kind === 'grass') {
      extra.decor = ['tree'];
    }

    if (archetype === 'barge') {
      extra.move = {
        axis: gimmickRng.nextFloat() > 0.5 ? 'x' : 'y',
        amp: gimmickRng.range(1.8, 3.2),
        speed: gimmickRng.range(0.65, 0.95),
        phase: gimmickRng.range(0, Math.PI * 2),
      };
    }

    // Place bounce mushroom on previous ledge for bounce archetype
    if (archetype === 'bounce') {
      mushrooms.push({
        id: `pg_mush_${i}`,
        x: prev.x + (nextX - prev.x) * 0.22,
        y: prev.y + 0.4,
        z: prev.z + (nextZ - prev.z) * 0.22,
        radius: 2.0,
        boost: 21.5,
      });
    }

    // Place Lotus anchor halfway up for grapple archetype
    if (archetype === 'grapple' || Math.hypot(nextX - prev.x, nextZ - prev.z) > 10.5) {
      anchors.push({
        id: `pg_anc_${i}`,
        x: Number(((prev.x + nextX) * 0.5).toFixed(2)),
        y: Number((Math.max(prev.y, nextY) + 1.8).toFixed(2)),
        z: Number(((prev.z + nextZ) * 0.5).toFixed(2)),
        radius: 1.05,
        kind: i % 2 === 0 ? 'lotus' : 'brass',
      });
    }

    platforms.push(
      makePlatform(
        `pg_p_${i}`,
        Number(nextX.toFixed(2)),
        nextY,
        Number(nextZ.toFixed(2)),
        Number(size.toFixed(2)),
        Number(size.toFixed(2)),
        h,
        kind,
        extra
      )
    );

    if (isCheckpoint && !isSummit) {
      checkpoints.push({
        id: `pg_cp_${i}`,
        x: Number(nextX.toFixed(2)),
        y: nextY,
        z: Number(nextZ.toFixed(2)),
        label: `Ridge ${Math.floor(i / 6)}`,
      });
    }

    // Scatter up to 10 fireflies deterministically
    if (!isSummit && fireflyIdx < 10 && (bonusRng.nextFloat() < 0.5 || i === steps - 1)) {
      fireflyIdx += 1;
      fireflies.push({
        id: `pg_ff_${fireflyIdx}`,
        x: Number(nextX.toFixed(2)),
        y: Number((nextY + 2.8).toFixed(2)),
        z: Number(nextZ.toFixed(2)),
      });
    }

    prev = { x: nextX, y: nextY, z: nextZ, halfW: size / 2, halfD: size / 2 };
  }

  // Surrounding distant floating monoliths
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + decorRng.range(-0.3, 0.3);
    const dist = decorRng.range(30, 44);
    decorPillars.push({
      x: Number((Math.cos(a) * dist).toFixed(1)),
      y: Number(decorRng.range(10, prev.y * 0.7).toFixed(1)),
      z: Number((Math.sin(a) * dist).toFixed(1)),
      rTop: Number(decorRng.range(2.5, 4.2).toFixed(1)),
      rBot: Number(decorRng.range(5.2, 8.2).toFixed(1)),
      h: Number(decorRng.range(28, 48).toFixed(1)),
    });
  }

  const summitHeight = prev.y;
  // Central scenic spire pillar
  decorPillars.unshift({
    x: 0,
    y: summitHeight * 0.45,
    z: 0,
    rTop: 2.2,
    rBot: 5.8,
    h: summitHeight - 4,
  });

  return {
    id: `daily_${String(seedInput)}`,
    name: `Daily Spire · ${String(seedInput)}`,
    mode: 'daily',
    seed: String(seedInput),
    spawn: { x: 0, y: 0.9, z: 5.0, yaw: 0 },
    summit: { x: prev.x, y: summitHeight, z: prev.z, radius: 5.2, height: summitHeight },
    platforms,
    decorPillars,
    anchors,
    mushrooms,
    checkpoints,
    fireflies,
    beats: [
      { room: 'base', type: 'teach', intensity: 0.1 },
      { room: 'mid', type: 'twist', intensity: 0.75 },
      { room: 'pre_summit', type: 'rest', intensity: 0.2 },
      { room: 'summit', type: 'climax', intensity: 1.0 },
    ],
    roomGraph: {
      base: { exits: [{ to: 'mid' }] },
      mid: { exits: [{ to: 'pre_summit' }] },
      pre_summit: { exits: [{ to: 'summit' }] },
      summit: { exits: [] },
    },
  };
}

/**
 * Verify every consecutive step in a generated spire is reachable by single/double hop,
 * bounce mushroom, or lotus grapple anchor. Returns array of violation messages (empty = OK).
 */
export function validateSpireReachability(level) {
  const issues = [];
  const plats = level.platforms;
  for (let i = 1; i < plats.length; i += 1) {
    const a = plats[i - 1];
    const b = plats[i];
    const centerDist = Math.hypot(b.x - a.x, b.z - a.z);
    const dy = b.topY - a.topY;
    const hasAnchor = level.anchors.some(
      (anc) =>
        Math.hypot(anc.x - a.x, anc.y - (a.topY + 1.2), anc.z - a.z) <= PHYSICS.GRAPPLE_RANGE &&
        Math.hypot(anc.x - b.x, anc.z - b.z) <= 13.0
    );
    const hasMushroom = level.mushrooms.some(
      (m) => Math.hypot(m.x - a.x, m.z - a.z) <= Math.max(a.w, a.d) * 0.7 + m.radius
    );
    if (!hasAnchor && !hasMushroom) {
      if (dy > 6.8) {
        issues.push(`${a.id}->${b.id}: vertical step ${dy.toFixed(2)} exceeds double-jump reach`);
      }
      const edgeGap = Math.max(0, centerDist - (Math.min(a.w, a.d) + Math.min(b.w, b.d)) * 0.5);
      if (edgeGap > 11.5) {
        issues.push(`${a.id}->${b.id}: horizontal edge gap ${edgeGap.toFixed(2)} too wide without grapple`);
      }
    }
  }
  return issues;
}

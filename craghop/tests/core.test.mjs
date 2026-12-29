import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_BINDINGS, PHYSICS, SAVE_BAK_KEY, SAVE_KEY } from '../src/config.js';
import { SplitMix64, hashSeedString } from '../src/rng.js';
import { ActionBuffer, applyDeadzone, auditBindings, rebindAction } from '../src/input.js';
import { createDefaultSave, loadSave, validateAndNormalize, writeSave } from '../src/save.js';
import {
  BEATS,
  SPIRE_ROOM_GRAPH,
  createSummitSpireLevel,
  goalReachable,
  pacingProblems,
} from '../src/level.js';
import { generateSeededSpire, validateSpireReachability } from '../src/procgen.js';
import { createSimulation, stepSimulation } from '../src/physics.js';

const NO_INPUT = {
  moveX: 0,
  moveY: 0,
  jumpPressed: false,
  jumpHeld: false,
  jumpReleased: false,
  grapplePressed: false,
  grappleHeld: false,
  grappleReleased: false,
  croakPressed: false,
  respawnPressed: false,
};

function makeFlatLevel() {
  return {
    id: 'flat_test',
    spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    summit: { x: 0, y: 100, z: 0, radius: 5 },
    platforms: [{ id: 'floor', x: 0, y: -1, z: 0, w: 40, h: 2, d: 40, topY: 0, kind: 'grass' }],
    anchors: [{ id: 'a1', x: 0, y: 8, z: -12, radius: 1, kind: 'lotus' }],
    mushrooms: [],
    checkpoints: [{ id: 'cp0', x: 0, y: 0, z: 0, label: 'Start' }],
    fireflies: [],
    decorPillars: [],
  };
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('SplitMix64 PRNG (procedural-gen)', () => {
  it('matches pinned reference vectors for seed 0', () => {
    const rng = new SplitMix64(0);
    assert.equal(rng.nextU64(), 0xe220a8397b1dcdafn);
    assert.equal(rng.nextU64(), 0x6e789e6aa1b965f4n);
    assert.equal(rng.nextU64(), 0x06c45d188009454fn);
  });

  it('produces identical sequences from hashed string seeds and isolated forks', () => {
    const a = new SplitMix64(hashSeedString('2026-12-29'));
    const b = new SplitMix64(hashSeedString('2026-12-29'));
    assert.equal(a.nextU64(), b.nextU64());
    const fa = a.fork(101);
    a.nextU64();
    const fb = b.fork(101);
    assert.equal(fa.nextU64(), fb.nextU64());
  });
});

describe('Input system (input-systems)', () => {
  it('applies radial deadzone cleanly at zero, edge, and diagonal', () => {
    assert.deepEqual(applyDeadzone(0, 0, 0.2, 1.0), { x: 0, y: 0 });
    assert.deepEqual(applyDeadzone(0.14, 0.14, 0.2, 1.0), { x: 0, y: 0 }); // mag 0.198 < 0.2
    const edge = applyDeadzone(0.6, 0, 0.2, 1.0);
    assert.ok(Math.abs(edge.x - 0.5) < 1e-6);
    const diag = applyDeadzone(1, 1, 0.2, 1.0);
    assert.ok(Math.hypot(diag.x, diag.y) <= 1.0001);
    assert.ok(Math.abs(diag.x - diag.y) < 1e-6);
  });

  it('buffers discrete presses once and expires after window', () => {
    const buf = new ActionBuffer(0.15);
    buf.press('grapple', 1.0);
    assert.equal(buf.consume('grapple', 1.1), true);
    assert.equal(buf.consume('grapple', 1.1), false); // consumed once!
    buf.press('grapple', 2.0);
    assert.equal(buf.consume('grapple', 2.2), false); // expired!
  });

  it('passes default binding audit and swaps conflicts cleanly on rebind', () => {
    assert.deepEqual(auditBindings(DEFAULT_BINDINGS), []);
    const res = rebindAction(DEFAULT_BINDINGS, 'jump', 'KeyF', true);
    assert.equal(res.ok, true);
    assert.equal(res.conflictAction, 'grapple');
    assert.equal(res.bindings.jump, 'KeyF');
    assert.equal(res.bindings.grapple, 'Space');
    assert.deepEqual(auditBindings(res.bindings), []);
  });
});

describe('Save system (save-systems)', () => {
  it('round-trips valid data and falls back to .bak when primary is corrupted', () => {
    const store = makeMemoryStorage();
    const first = createDefaultSave();
    first.bestSpireTimeSec = 142.5;
    first.bestSpireFireflies = 9;
    assert.equal(writeSave(first, store).ok, true);

    const second = { ...first, bestSpireTimeSec: 118.25, bestSpireFireflies: 12 };
    assert.equal(writeSave(second, store).ok, true);

    const loaded = loadSave(store);
    assert.equal(loaded.source, 'primary');
    assert.equal(loaded.data.bestSpireTimeSec, 118.25);

    // Simulate crash/truncation of primary save
    store.setItem(SAVE_KEY, '{"version":1,"bestSpire');
    const recovered = loadSave(store);
    assert.equal(recovered.source, 'backup');
    assert.equal(recovered.data.bestSpireTimeSec, 142.5);
    assert.ok(store.getItem(SAVE_BAK_KEY));
  });

  it('refuses saves from a newer unsupported version', () => {
    assert.throws(() => validateAndNormalize({ version: 99 }), /newer/);
  });
});

describe('Platformer physics & feel (platformer + physics-tuning)', () => {
  it('achieves target jump apex and clearly differentiates tap-hop from held jump', () => {
    const measure = (hold) => {
      const sim = createSimulation(makeFlatLevel());
      for (let i = 0; i < 5; i += 1) stepSimulation(sim, NO_INPUT);
      let apex = 0;
      for (let i = 0; i < 120; i += 1) {
        const events = stepSimulation(sim, {
          ...NO_INPUT,
          jumpPressed: i === 0,
          jumpHeld: hold,
          jumpReleased: !hold && i === 1,
        });
        if (i === 0) assert.ok(events.some((e) => e.type === 'jump'));
        apex = Math.max(apex, sim.pos.y);
      }
      return apex;
    };

    const fullApex = measure(true);
    const tapApex = measure(false);
    assert.ok(fullApex >= 3.8 && fullApex <= 4.8, `Expected ~4.2 apex, got ${fullApex.toFixed(2)}`);
    assert.ok(tapApex < fullApex * 0.55, `Tap hop (${tapApex.toFixed(2)}) should be much lower than full (${fullApex.toFixed(2)})`);
  });

  it('honors coyote time exactly and rejects jumps past the window', () => {
    const testCoyote = (delayTicks) => {
      const sim = createSimulation(makeFlatLevel());
      // Place Pip standing right at the edge then step off into thin air
      for (let i = 0; i < 3; i += 1) stepSimulation(sim, NO_INPUT);
      sim.pos.x = 22.0; // past floor edge (w=40 -> maxX=20)
      sim.onGround = false;
      for (let i = 0; i < delayTicks; i += 1) stepSimulation(sim, NO_INPUT);
      const events = stepSimulation(sim, { ...NO_INPUT, jumpPressed: true, jumpHeld: true });
      return events.map((e) => e.type);
    };

    const within = testCoyote(5);
    assert.ok(within.includes('jump'), `Expected coyote jump within window, got ${within}`);

    const after = testCoyote(8);
    assert.ok(!after.includes('jump'), `Did not expect coyote jump after window, got ${after}`);
    assert.ok(after.includes('doubleJump'), 'Expected air doubleJump fallback after coyote expires');
  });

  it('supports buffered tap-hop right before landing', () => {
    const sim = createSimulation(makeFlatLevel());
    sim.pos.y = 0.6;
    sim.vel.y = -6.0;
    let jumped = false;
    for (let i = 0; i < 10; i += 1) {
      const events = stepSimulation(sim, {
        ...NO_INPUT,
        jumpPressed: i === 0,
        jumpHeld: false, // released early before touching down!
      });
      if (events.some((e) => e.type === 'jump')) {
        jumped = true;
        // Must apply short-hop cut even though release preceded landing
        assert.ok(sim.vel.y < PHYSICS.JUMP_VELOCITY * 0.6, `Expected short-hop velocity, got ${sim.vel.y}`);
      }
    }
    assert.equal(jumped, true);
  });

  it('fires tongue grapple toward anchor and triggers super-slingshot on Space', () => {
    const sim = createSimulation(makeFlatLevel());
    for (let i = 0; i < 4; i += 1) stepSimulation(sim, NO_INPUT);
    const fireEvents = stepSimulation(sim, { ...NO_INPUT, grapplePressed: true, grappleHeld: true });
    assert.ok(fireEvents.some((e) => e.type === 'grappleFire'));
    assert.equal(sim.grapple.active, true);

    let latched = false;
    for (let i = 0; i < 12; i += 1) {
      const ev = stepSimulation(sim, { ...NO_INPUT, grappleHeld: true });
      if (ev.some((e) => e.type === 'grappleLatch')) latched = true;
    }
    assert.equal(latched, true);
    assert.ok(sim.vel.y > 0 && sim.vel.z < -2, 'Grapple should pull upward and toward anchor');

    const slingEvents = stepSimulation(sim, { ...NO_INPUT, jumpPressed: true, jumpHeld: true });
    assert.ok(slingEvents.some((e) => e.type === 'slingshot'));
    assert.equal(sim.grapple.active, false);
  });

  it('prevents tunneling through the thinnest platform at max fall speed', () => {
    const level = makeFlatLevel();
    level.platforms = [{ id: 'thin', x: 0, y: -0.8, z: 0, w: 12, h: 1.6, d: 12, topY: 0, kind: 'barge' }];
    const sim = createSimulation(level);
    sim.pos.y = 0.25;
    sim.vel.y = -PHYSICS.MAX_FALL_SPEED;
    stepSimulation(sim, NO_INPUT);
    assert.equal(sim.onGround, true);
    assert.equal(sim.pos.y, 0);
  });

  it('produces identical trajectories when fed at 30 Hz vs 144 Hz into fixed accumulator', () => {
    const runAt = (frameHz) => {
      const sim = createSimulation(makeFlatLevel());
      const frameDt = 1 / frameHz;
      let acc = 0;
      const totalFrames = frameHz * 2;
      for (let f = 0; f < totalFrames; f += 1) {
        acc += frameDt;
        while (acc + 1e-9 >= PHYSICS.FIXED_DT) {
          stepSimulation(sim, { ...NO_INPUT, moveY: -1 });
          acc -= PHYSICS.FIXED_DT;
        }
      }
      return { tick: sim.tick, x: sim.pos.x, z: sim.pos.z };
    };
    const r30 = runAt(30);
    const r144 = runAt(144);
    assert.equal(r30.tick, r144.tick);
    assert.ok(Math.abs(r30.z - r144.z) < 1e-9);
  });
});

describe('Authored Summit Spire (level-design)', () => {
  it('passes pacing check and room-graph reachability without soft-locks', () => {
    assert.deepEqual(pacingProblems(BEATS), []);
    assert.equal(goalReachable(SPIRE_ROOM_GRAPH, 'meadow_base', 'summit_cairn'), true);

    const broken = {
      start: { exits: [{ to: 'boss', needs: 'missing_key' }] },
      boss: { exits: [] },
    };
    assert.equal(goalReachable(broken, 'start', 'boss'), false);
  });

  it('has valid summit height, checkpoints, fireflies, and reachable geometry', () => {
    const spire = createSummitSpireLevel();
    assert.equal(spire.summit.height, 92.0);
    assert.equal(spire.fireflies.length, 12);
    assert.ok(spire.checkpoints.length >= 5);
    assert.ok(spire.anchors.length >= 6);
  });
});

describe('Seeded Daily Spire generator (procedural-gen)', () => {
  it('sweeps 200 seeds with zero reachability failures and full determinism', () => {
    const digests = new Set();
    const failures = [];

    for (let seed = 1; seed <= 200; seed += 1) {
      const a = generateSeededSpire(seed);
      const b = generateSeededSpire(seed);
      assert.deepEqual(a.platforms, b.platforms, `Seed ${seed} must be deterministic`);

      const issues = validateSpireReachability(a);
      if (issues.length > 0) failures.push({ seed, issues });

      digests.add(a.platforms.map((p) => `${p.x},${p.topY},${p.z}`).join('|'));
    }

    assert.equal(failures.length, 0, `Unexpected procgen failures: ${JSON.stringify(failures.slice(0, 3))}`);
    assert.ok(digests.size >= 195, `Expected near-unique maps, got ${digests.size}/200`);
  });
});

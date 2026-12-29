/* Run: node --test void-relay/core.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WIDTH, HEIGHT, STEP, DURATION, DASH_COOLDOWN, createGame, step } from './core.mjs';

const STILL = { x: 0, y: 0, dash: false };
const ticks = (g, count, input = STILL) => {
  for (let i = 0; i < count; i++) step(g, input);
  return g;
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const finite = (value, label) => assert(Number.isFinite(value), label);
const plain = (g) => JSON.parse(JSON.stringify(g));
const clear = (g) => { g.enemies.length = 0; g.shards.length = 0; };
function isolate(g, n, input = STILL) {
  for (let i = 0; i < n; i++) { clear(g); step(g, input); }
}
function enemyTemplate() {
  const g = createGame(7);
  for (let i = 0; i < 300 && !g.enemies.length; i++) step(g, STILL);
  assert(g.enemies.length > 0, 'a seeded session must spawn a threat within 5 seconds');
  return { ...g.enemies[0] };
}
function positionEnemy(g, template, x, y, hp = 1000) {
  const e = { ...template, id: 97000, x, y, hp, maxHp: hp, warn: 0 };
  g.enemies.splice(0, g.enemies.length, e);
  return e;
}
function assertInside(p) {
  assert(p.x >= p.r - 1e-6 && p.x <= WIDTH - p.r + 1e-6, 'x outside arena: ' + p.x);
  assert(p.y >= p.r - 1e-6 && p.y <= HEIGHT - p.r + 1e-6, 'y outside arena: ' + p.y);
}
function assertState(g) {
  for (const field of ['time', 'score', 'wave', 'hp', 'maxHp', 'kills', 'collected', 'level', 'charge', 'nextLevel', 'pulseReady']) {
    finite(g[field], field);
  }
  for (const field of ['x', 'y', 'vx', 'vy', 'r', 'heading', 'invuln', 'dashRemaining', 'dashCooldown']) {
    finite(g.player[field], 'player.' + field);
  }
  assertInside(g.player);
  assert(g.hp >= 0 && g.hp <= g.maxHp);
  assert(g.level >= 1 && g.level <= 5);
  assert(g.wave >= 1 && g.wave <= 3);
  assert(Number.isInteger(g.score));
  assert(g.score >= 0);
  assert(g.time >= 0 && g.time <= DURATION + STEP + 1e-6);
  assert(g.enemies.length <= 80 && g.shards.length <= 100, 'active objects must stay bounded');
  for (const e of g.enemies) {
    for (const key of ['x', 'y', 'r', 'hp', 'maxHp']) finite(e[key], 'enemy.' + key);
    assert(['chaser', 'runner', 'brute'].includes(e.kind), 'unknown enemy kind');
  }
  for (const s of g.shards) {
    for (const key of ['x','y','r','value']) finite(s[key], 'shard.' + key);
  }
  for (const pulse of g.pulses) {
    for (const key of ['x','y','r','ttl','maxTtl']) finite(pulse[key], 'pulse.' + key);
  }
}
test('core initializes the shared contract and mutates the same state', () => {
  assert.equal(WIDTH, 960);
  assert.equal(HEIGHT, 600);
  assert.equal(STEP, 1 / 60);
  assert.equal(DURATION, 90);
  assert.equal(DASH_COOLDOWN, 2.2);
  const g = createGame(42, 'standard');
  assert.equal(g.status, 'running');
  assert.equal(g.time, 0);
  assert.equal(g.wave, 1);
  assert.equal(g.level, 1);
  assert(g.hp > 0 && g.hp === g.maxHp);
  for (const key of ['enemies','shards','pulses','events']) assert(Array.isArray(g[key]));
  assertState(g);
  assert.equal(step(g, STILL), g);
  assert(Math.abs(g.time - STEP) < 1e-8);
});
test('same seed and inputs reproduce a session; other seeds vary the spawn stream', () => {
  const a = createGame(1729), b = createGame(1729), c = createGame(1730);
  let diverged = false;
  for (let i = 0; i < 600; i++) {
    const input = { x: Math.cos(i / 60), y: Math.sin(i / 60), dash: i % 180 === 0 };
    for (const g of [a, b, c]) step(g, input);
    if (JSON.stringify(a.enemies) !== JSON.stringify(c.enemies)) diverged = true;
  }
  assert.deepEqual(plain(a), plain(b));
  assert(diverged, 'independent seeds generated the same threat positions');
});
test('movement is directional and full diagonal is not faster than axial', () => {
  const a = createGame(3), b = createGame(3), start = { ...a.player };
  isolate(a, 20, { x: 1, y: 0, dash: false });
  isolate(b, 20, { x: 1, y: 1, dash: false });
  const dx = distance(a.player, start), dd = distance(b.player, start);
  assert(dx > 0 && b.player.x > start.x && b.player.y > start.y);
  assert(Math.abs(a.player.y - start.y) < 1e-6, 'pure x input should not drift on y');
  assert(dd <= dx * 1.025, 'unnormalized diagonal allows a speed advantage');
  assert(dd >= dx * 0.95, 'normalized diagonal should not lose meaningful speed');
});
test('fixed tick grouping leaves numerical simulation unchanged', () => {
  const a = createGame(30), b = createGame(30);
  const frame = (i) => ({ x: Math.cos(i * STEP), y: Math.sin(i * STEP), dash: i % 150 === 0 });
  for (let i = 0; i < 720; i++) step(a, frame(i), STEP);
  for (let base = 0; base < 720; base += 4) {
    for (let i = base; i < base + 4; i++) step(b, frame(i), STEP);
  }
  assert.deepEqual(plain(a), plain(b));
});
test('arena containment holds at every tick, even when dashing into corners', () => {
  const g = createGame(4);
  for (const dir of [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }]) {
    for (let i = 0; i < 360; i++) {
      clear(g);
      step(g, { ...dir, dash: i % 150 === 0 });
      assertInside(g.player);
    }
  }
});
test('dash fires once, resists rapid reactivation, recovers after cooldown', () => {
  const g = createGame(6);
  isolate(g, 1, { x: 1, y: 0, dash: true });
  assert(g.events.some(e => e.type === 'dash'));
  assert(g.player.dashCooldown > 0 && g.player.dashCooldown <= DASH_COOLDOWN + STEP);
  assert(g.player.dashRemaining > 0);
  let extraDash = 0;
  for (let i = 0; i < 60; i++) {
    isolate(g, 1, { x: 1, y: 0, dash: true });
    extraDash += g.events.filter(e => e.type === 'dash').length;
  }
  assert.equal(extraDash, 0, 'dash retriggered inside cooldown');
  isolate(g, Math.ceil(DASH_COOLDOWN / STEP) + 3);
  isolate(g, 1, { x: 1, y: 0, dash: true });
  assert(g.events.some(e => e.type === 'dash'));
});
test('auto pulse damages a nearby threat and produces a visual event', () => {
  const template = enemyTemplate();
  const g = createGame(7);
  const d = g.player.r + template.r + 4;
  const e = positionEnemy(g, template, g.player.x + d, g.player.y, 1000);
  g.pulseReady = 0;
  step(g, STILL);
  assert(g.events.some(v => v.type === 'pulse'), 'ready pulse did not trigger');
  assert(g.pulses.length > 0, 'pulse lacks a renderable ring');
  assert(!g.enemies.includes(e) || e.hp < 1000, 'nearby enemy took no pulse damage');
});
test('contact damages shield, subsequent overlapping frames respect invulnerability', () => {
  const template = enemyTemplate();
  const g = createGame(8);
  g.pulseReady = 999;
  g.player.invuln = 0;
  const hp = g.hp;
  positionEnemy(g, template, g.player.x, g.player.y);
  step(g, STILL);
  assert(g.hp < hp, 'contact did not damage the player');
  assert(g.events.some(e => e.type === 'hit'));
  assert(g.player.invuln > 0, 'no post-hit grace period');
  const after = g.hp;
  for (let i = 0; i < 3; i++) {
    positionEnemy(g, template, g.player.x, g.player.y);
    step(g, STILL);
    assert.equal(g.hp, after, 'contact damaged an invulnerable player');
  }
});
test('dash can evade contact without ordinary shield damage', () => {
  const template = enemyTemplate(), g = createGame(9), hp = g.hp;
  g.pulseReady = 999;
  g.player.invuln = 0;
  positionEnemy(g, template, g.player.x, g.player.y);
  step(g, { x: 1, y: 0, dash: true });
  assert(g.events.some(e => e.type === 'dash'));
  assert.equal(g.hp, hp, 'dash failed to protect the player on contact');
});
test('shard collection gives points and enough pickups advance the pulse level', () => {
  const g = createGame(10), initial = g.score;
  g.shards.push({ id: 40001, x: g.player.x, y: g.player.y, r: 6, value: 1 });
  step(g, STILL);
  assert(g.events.some(e => e.type === 'pickup'));
  assert(g.score > initial && g.collected > 0);
  for (let i = 0; i < 1200 && g.level < 5; i++) {
    clear(g);
    g.shards.push({ id: 40002 + i, x: g.player.x, y: g.player.y, r: 6, value: 1 });
    step(g, STILL);
  }
  assert(g.level > 1, 'persistent shard pickup never upgraded pulse level');
  assert(g.level <= 5);
  assertState(g);
});
test('three ordered waves and win at 90 seconds; terminal clock remains fixed', () => {
  const g = createGame(11), waves = new Set([g.wave]);
  let completed = false;
  for (let i = 0; i < Math.ceil(DURATION / STEP) + 3 && g.status === 'running'; i++) {
    isolate(g, 1);
    waves.add(g.wave);
    completed ||= g.events.some(e => e.type === 'won');
  }
  assert.deepEqual([...waves], [1, 2, 3]);
  assert.equal(g.status, 'won');
  assert(completed);
  assert(Math.abs(g.time - DURATION) <= STEP + 1e-6);
  const old = { time: g.time, score: g.score, x: g.player.x, y: g.player.y, hp: g.hp };
  ticks(g, 30, { x: -1, y: 1, dash: true });
  assert.deepEqual({ time: g.time, score: g.score, x: g.player.x, y: g.player.y, hp: g.hp }, old);
});
test('lethal contact ends the run and terminal state cannot take more damage', () => {
  const template = enemyTemplate(), g = createGame(12);
  g.hp = 1;
  g.pulseReady = 999;
  g.player.invuln = 0;
  positionEnemy(g, template, g.player.x, g.player.y);
  step(g, STILL);
  assert.equal(g.status, 'lost');
  assert.equal(g.hp, 0);
  assert(g.events.some(e => e.type === 'lost'));
  const time = g.time, score = g.score;
  ticks(g, 10, { x: 1, y: -1, dash: true });
  assert.equal(g.time, time);
  assert.equal(g.score, score);
  assert.equal(g.hp, 0);
});
test('discrete events clear each step during gameplay', () => {
  const g = createGame(21);
  step(g, { x: 1, y: 0, dash: true });
  assert(g.events.some(e => e.type === 'dash'));
  step(g, STILL);
  assert(!g.events.some(e => e.type === 'dash'), 'render feedback would retrigger on subsequent frames');
});
test('six natural seeded runs stay finite, bounded and playable with a simple evasive patrol', () => {
  const results = [];
  for (const seed of [7, 17, 37, 71, 101, 127]) {
    const g = createGame(seed, 'standard');
    for (let i = 0; i < Math.ceil(DURATION / STEP) + 3 && g.status === 'running'; i++) {
      const angle = g.time * 0.54;
      const target = { x: WIDTH / 2 + WIDTH * 0.34 * Math.cos(angle), y: HEIGHT / 2 + HEIGHT * 0.31 * Math.sin(angle) };
      const dx = target.x - g.player.x, dy = target.y - g.player.y, mag = Math.hypot(dx, dy) || 1;
      const near = g.enemies.some(e => distance(e, g.player) < 72);
      step(g, { x: dx / mag, y: dy / mag, dash: near && g.player.dashCooldown <= STEP });
      if (i % 30 === 0) assertState(g);
    }
    assertState(g);
    assert(['won','lost'].includes(g.status));
    results.push({ seed, status: g.status, seconds: +g.time.toFixed(1), score: g.score });
  }
  const survivesFirstWave = results.filter(r => r.seconds >= 30).length;
  assert(survivesFirstWave >= 3, 'most simple evasive patrols died before wave two: ' + JSON.stringify(results));
  // A human can adjust the route much better than this open-loop patrol. Keep
  // wins diagnostic rather than requiring perfect play from a crude test bot.
  console.log('Patrol benchmark:', JSON.stringify(results));
});

test('spawn-warning grace prevents immediate contact damage, then expires', () => {
  const template = enemyTemplate(), g = createGame(25), hp = g.hp;
  g.player.invuln = 0;
  g.pulseReady = 999;
  const e = positionEnemy(g, template, g.player.x, g.player.y);
  e.warn = 0.5;
  step(g, STILL);
  assert.equal(g.hp, hp, 'newly warned threat caused immediate damage');
  assert(!g.events.some(ev => ev.type === 'hit'));
  Object.assign(e, { x: g.player.x, y: g.player.y, warn: 0, kvx: 0, kvy: 0 });
  step(g, STILL);
  assert(g.hp < hp, 'warned enemy remains harmless after warning');
});
test('invalid axes do not poison state and oversized finite input stays normalized', () => {
  const a = createGame(33), b = createGame(33), c = createGame(33);
  isolate(a, 30, { x: NaN, y: Infinity, dash: false });
  isolate(b, 30, { x: Number.MAX_VALUE, y: Number.MAX_VALUE, dash: false });
  isolate(c, 30, { x: 1, y: 1, dash: false });
  assertState(a);
  assertState(b);
  assert.deepEqual(a.player, createGame(33).player);
  assert(Math.abs(distance(b.player, createGame(33).player) - distance(c.player, createGame(33).player)) < 1e-5);
});
test('a pulse kill scores exactly once, releases a shard, and pickup cannot score twice', () => {
  const template = enemyTemplate(), g = createGame(26);
  const e = positionEnemy(g, template, g.player.x + g.player.r + template.r + 16, g.player.y, 1);
  g.pulseReady = 0;
  step(g, STILL);
  assert.equal(g.kills, 1);
  assert(!g.enemies.includes(e));
  assert(g.events.some(ev => ev.type === 'kill'));
  assert(g.score > 0 && g.shards.length > 0);
  for (const s of g.shards) { s.x = g.player.x; s.y = g.player.y; }
  step(g, STILL);
  assert(g.collected > 0);
  const old = { score: g.score, kills: g.kills, collected: g.collected };
  step(g, STILL);
  assert.deepEqual({ score: g.score, kills: g.kills, collected: g.collected }, old);
});
test('adaptive avoidance and shard routes can win seeded standard runs while idle cannot', () => {
  const seeds = [7, 17, 37];
  const results = [];
  const headings = Array.from({ length: 24 }, (_, i) => {
    const a = i * Math.PI / 12;
    return { x: Math.cos(a), y: Math.sin(a) };
  });
  for (const seed of seeds) {
    const idle = createGame(seed, 'standard');
    const active = createGame(seed, 'standard');
    while (idle.status === 'running') step(idle, STILL);
    for (let i = 0; i < Math.ceil(DURATION / STEP) + 3 && active.status === 'running'; i++) {
      const p = active.player;
      let bestScore = -Infinity, best = headings[0];
      for (const dir of headings) {
        const x = p.x + dir.x * 100, y = p.y + dir.y * 100;
        let score = x < 28 || x > WIDTH - 28 || y < 28 || y > HEIGHT - 28 ? -1000 : 0;
        score -= 0.014 * Math.hypot(x - WIDTH / 2, y - HEIGHT / 2);
        for (const e of active.enemies) {
          const d = Math.hypot(x - e.x, y - e.y);
          if (d < 145) score -= 240 * (1 - d / 145) ** 2;
        }
        for (const s of active.shards) score += 50 / (1 + Math.hypot(x - s.x, y - s.y) / 40);
        if (score > bestScore) { bestScore = score; best = dir; }
      }
      const near = active.enemies.some(e => distance(e, p) <= 65);
      step(active, { ...best, dash: near && p.dashCooldown <= STEP });
    }
    assertState(active);
    assert.equal(idle.status, 'lost', 'standing still won seed ' + seed);
    assert(idle.time < DURATION);
    assert.equal(active.status, 'won', 'adaptive evasion failed seed ' + seed);
    assert(active.hp > 0);
    results.push({ seed, idle: +idle.time.toFixed(1), active: +active.time.toFixed(1), hp: active.hp });
  }
  console.log('Adaptive-vs-idle benchmark:', JSON.stringify(results));
});

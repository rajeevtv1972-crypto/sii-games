// Void Relay ΓÇö deterministic headless simulation core (no DOM, no dependencies).

export const WIDTH = 960;
export const HEIGHT = 600;
export const STEP = 1 / 60;
export const DURATION = 90;
export const DASH_COOLDOWN = 2.2;

const MAX_ENEMIES = 80;
const MAX_SHARDS = 100;
const MAX_LEVEL = 5;
const EPS = 1e-9;

const PLAYER_RADIUS = 14;
const PLAYER_SPEED = 230;
const DASH_SPEED = 580;
const DASH_DURATION = 0.16;
const INVULN_DURATION = 1.1;

const PULSE_INTERVAL = 0.85;
const PULSE_BASE_RADIUS = 110;
const PULSE_RADIUS_STEP = 16;
const PULSE_TTL = 0.34;

const FIRST_SPAWN_DELAY = 0.7;
const ENEMY_WARN_TIME = 0.5;
const SHARD_RADIUS = 6;
const SHARD_ATTRACT_RADIUS = 115;
const SHARD_SCORE_VALUE = 25;

const DIFFICULTIES = {
  easy: { speed: 0.82, spawn: 1.3 },
  standard: { speed: 1.0, spawn: 1.0 },
  hard: { speed: 1.18, spawn: 0.78 },
};

const ENEMY_SPECS = {
  chaser: { r: 12, hp: 1, baseSpeed: 115, score: 100, kb: 280, drops: 1 },
  runner: { r: 9, hp: 1, baseSpeed: 180, score: 150, kb: 320, drops: 1 },
  brute: { r: 19, hp: 3, baseSpeed: 80, score: 300, kb: 210, drops: 2 },
};

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

function rand(g) {
  let t = (g._rng = (g._rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function unitDir(dx, dy, fallbackAngle = 0) {
  const d = Math.hypot(dx, dy);
  if (d > 1e-6) return { x: dx / d, y: dy / d, d };
  return { x: Math.cos(fallbackAngle), y: Math.sin(fallbackAngle), d: 0 };
}

const nextLevelThreshold = (level) => 5 + (level - 1) * 3;
const waveForTime = (time) => (time >= 60 ? 3 : time >= 30 ? 2 : 1);

function sanitizeInput(input) {
  const src = input && typeof input === 'object' ? input : {};
  let ix = Number.isFinite(src.x) ? src.x : 0;
  let iy = Number.isFinite(src.y) ? src.y : 0;
  // Scale down oversized finite axes before hypot to avoid Infinity overflow.
  const maxAxis = Math.max(Math.abs(ix), Math.abs(iy));
  if (maxAxis > 1) {
    ix /= maxAxis;
    iy /= maxAxis;
  }
  const mag = Math.hypot(ix, iy);
  if (mag > 1) {
    ix /= mag;
    iy /= mag;
  }
  return { ix, iy, mag: Math.min(1, mag), dash: Boolean(src.dash) };
}

function spawnEnemy(g) {
  if (g.enemies.length >= MAX_ENEMIES) return;
  const roll = rand(g);
  let kind = 'chaser';
  if (g.wave === 1) {
    if (g.time >= 18 && roll > 0.85) kind = 'brute';
    else if (g.time >= 8 && roll > 0.58) kind = 'runner';
  } else if (g.wave === 2) {
    kind = roll > 0.8 ? 'brute' : roll > 0.5 ? 'runner' : 'chaser';
  } else {
    kind = roll > 0.74 ? 'brute' : roll > 0.38 ? 'runner' : 'chaser';
  }

  const spec = ENEMY_SPECS[kind];
  const edge = Math.floor(rand(g) * 4);
  let x = spec.r;
  let y = spec.r;
  if (edge === 0) {
    x = spec.r + rand(g) * (WIDTH - spec.r * 2);
    y = spec.r;
  } else if (edge === 1) {
    x = spec.r + rand(g) * (WIDTH - spec.r * 2);
    y = HEIGHT - spec.r;
  } else if (edge === 2) {
    x = spec.r;
    y = spec.r + rand(g) * (HEIGHT - spec.r * 2);
  } else {
    x = WIDTH - spec.r;
    y = spec.r + rand(g) * (HEIGHT - spec.r * 2);
  }
  // Keep boundary spawns well away from a player hugging an edge.
  if (Math.hypot(x - g.player.x, y - g.player.y) < 180) {
    if (edge < 2) y = HEIGHT - y;
    else x = WIDTH - x;
  }

  g.enemies.push({
    id: g._nextId++,
    x,
    y,
    r: spec.r,
    kind,
    hp: spec.hp,
    maxHp: spec.hp,
    kvx: 0,
    kvy: 0,
    warn: ENEMY_WARN_TIME,
  });
}

function addShard(g, x, y, value = 1) {
  if (g.shards.length >= MAX_SHARDS) return;
  g.shards.push({
    id: g._nextId++,
    x: clamp(x, 18, WIDTH - 18),
    y: clamp(y, 18, HEIGHT - 18),
    r: SHARD_RADIUS,
    value,
  });
}

function spawnNeutralShard(g) {
  if (g.shards.length >= MAX_SHARDS) return;
  const margin = 48;
  let x = WIDTH - g.player.x;
  let y = HEIGHT - g.player.y;
  for (let i = 0; i < 8; i++) {
    const cx = margin + rand(g) * (WIDTH - margin * 2);
    const cy = margin + rand(g) * (HEIGHT - margin * 2);
    if (Math.hypot(cx - g.player.x, cy - g.player.y) >= 120) {
      x = cx;
      y = cy;
      break;
    }
  }
  addShard(g, clamp(x, margin, WIDTH - margin), clamp(y, margin, HEIGHT - margin), 1);
}

function nextSpawnInterval(g) {
  const diff = DIFFICULTIES[g._difficulty] || DIFFICULTIES.standard;
  const phaseT = clamp((g.time - (g.wave - 1) * 30) / 30, 0, 1);
  let base = 1.65 - phaseT * 0.5;
  if (g.wave === 2) base = 1.05 - phaseT * 0.27;
  else if (g.wave === 3) base = 0.62 - phaseT * 0.22;
  return base * diff.spawn;
}

export function createGame(seed = 1, difficulty = 'standard') {
  const s = typeof seed === 'number' ? seed : 1;
  const diffKey = typeof difficulty === 'string' && Object.hasOwn(DIFFICULTIES, difficulty) ? difficulty : 'standard';
  return {
    time: 0,
    score: 0,
    wave: 1,
    hp: 3,
    maxHp: 3,
    status: 'running',
    kills: 0,
    collected: 0,
    level: 1,
    charge: 0,
    nextLevel: nextLevelThreshold(1),
    pulseReady: PULSE_INTERVAL,
    player: {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      vx: 0,
      vy: 0,
      r: PLAYER_RADIUS,
      heading: 0,
      invuln: 0,
      dashRemaining: 0,
      dashCooldown: 0,
    },
    enemies: [],
    shards: [],
    pulses: [],
    events: [],
    _rng: Number.isFinite(s) ? Math.floor(s) >>> 0 : 1,
    _nextId: 1,
    _difficulty: diffKey,
    _spawnTimer: FIRST_SPAWN_DELAY,
    _shardTimer: 2.4,
    _dashHeld: false,
    _dashDx: 1,
    _dashDy: 0,
  };
}

function updatePlayer(g, inp, dt) {
  const p = g.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashRemaining = Math.max(0, p.dashRemaining - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);

  const dashEdge = inp.dash && !g._dashHeld;
  g._dashHeld = inp.dash;
  if (dashEdge && p.dashCooldown <= EPS && p.dashRemaining <= EPS) {
    const dir = inp.mag > 0.05 ? unitDir(inp.ix, inp.iy, p.heading) : unitDir(0, 0, p.heading);
    g._dashDx = dir.x;
    g._dashDy = dir.y;
    p.heading = Math.atan2(dir.y, dir.x);
    p.dashRemaining = DASH_DURATION;
    p.dashCooldown = DASH_COOLDOWN;
    p.invuln = Math.max(p.invuln, DASH_DURATION + 0.04);
    g.events.push({ type: 'dash', x: p.x, y: p.y });
  }

  if (p.dashRemaining > 0) {
    p.vx = g._dashDx * DASH_SPEED;
    p.vy = g._dashDy * DASH_SPEED;
  } else {
    const alpha = 1 - Math.exp(-(inp.mag > 0 ? 18 : 11) * dt);
    p.vx += (inp.ix * PLAYER_SPEED - p.vx) * alpha;
    p.vy += (inp.iy * PLAYER_SPEED - p.vy) * alpha;
    const spd = Math.hypot(p.vx, p.vy);
    if (spd > PLAYER_SPEED) {
      p.vx = (p.vx / spd) * PLAYER_SPEED;
      p.vy = (p.vy / spd) * PLAYER_SPEED;
    }
    if (inp.mag > 0.01) p.heading = Math.atan2(inp.iy, inp.ix);
  }

  const nx = clamp(p.x + p.vx * dt, p.r, WIDTH - p.r);
  const ny = clamp(p.y + p.vy * dt, p.r, HEIGHT - p.r);
  if (nx !== p.x + p.vx * dt) p.vx = 0;
  if (ny !== p.y + p.vy * dt) p.vy = 0;
  p.x = nx;
  p.y = ny;
}

function updateEnemies(g, dt) {
  const diff = DIFFICULTIES[g._difficulty] || DIFFICULTIES.standard;
  const ramp = 1 + (g.time / DURATION) * 0.25;
  const kbDecay = Math.exp(-8 * dt);
  const p = g.player;

  for (let i = 0; i < g.enemies.length; i++) {
    const e = g.enemies[i];
    const spec = ENEMY_SPECS[e.kind];
    e.warn = Math.max(0, e.warn - dt);
    const warnScale = e.warn > 0 ? 0.25 + 0.75 * (1 - e.warn / ENEMY_WARN_TIME) : 1;
    const dir = unitDir(p.x - e.x, p.y - e.y, 0);
    const moveSpd = spec.baseSpeed * diff.speed * ramp * warnScale;
    e.x += (dir.x * moveSpd + e.kvx) * dt;
    e.y += (dir.y * moveSpd + e.kvy) * dt;
    e.kvx *= kbDecay;
    e.kvy *= kbDecay;
  }

  // Lightweight pairwise circle separation to keep enemy silhouettes readable.
  for (let i = 0; i < g.enemies.length; i++) {
    const a = g.enemies[i];
    for (let j = i + 1; j < g.enemies.length; j++) {
      const b = g.enemies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minD = a.r + b.r;
      const d = Math.hypot(dx, dy);
      if (d < minD) {
        const n = d > 1e-6 ? { x: dx / d, y: dy / d } : { x: Math.cos(i * 2.39996), y: Math.sin(i * 2.39996) };
        const push = (minD - d) * 0.5;
        a.x -= n.x * push;
        a.y -= n.y * push;
        b.x += n.x * push;
        b.y += n.y * push;
      }
    }
    a.x = clamp(a.x, a.r, WIDTH - a.r);
    a.y = clamp(a.y, a.r, HEIGHT - a.r);
  }
}

function updatePulses(g, dt) {
  for (let i = g.pulses.length - 1; i >= 0; i--) {
    g.pulses[i].ttl -= dt;
    if (g.pulses[i].ttl <= EPS) g.pulses.splice(i, 1);
  }

  g.pulseReady = Math.max(0, g.pulseReady - dt);
  if (g.pulseReady > EPS) return;

  g.pulseReady = PULSE_INTERVAL;
  const p = g.player;
  const radius = PULSE_BASE_RADIUS + (g.level - 1) * PULSE_RADIUS_STEP;
  g.pulses.push({ x: p.x, y: p.y, r: radius, ttl: PULSE_TTL, maxTtl: PULSE_TTL });
  g.events.push({ type: 'pulse', x: p.x, y: p.y, amount: radius });

  for (let i = g.enemies.length - 1; i >= 0; i--) {
    const e = g.enemies[i];
    const dir = unitDir(e.x - p.x, e.y - p.y, p.heading);
    if (dir.d > radius + e.r) continue;
    const spec = ENEMY_SPECS[e.kind];
    e.hp -= 1;
    e.kvx += dir.x * spec.kb;
    e.kvy += dir.y * spec.kb;
    e.x = clamp(e.x + dir.x * 12, e.r, WIDTH - e.r);
    e.y = clamp(e.y + dir.y * 12, e.r, HEIGHT - e.r);

    if (e.hp <= 0) {
      g.kills += 1;
      g.score += spec.score;
      g.events.push({ type: 'kill', x: e.x, y: e.y, amount: spec.score });
      for (let d = 0; d < spec.drops; d++) {
        const ang = rand(g) * Math.PI * 2;
        const off = spec.drops > 1 ? 10 : 0;
        addShard(g, e.x + Math.cos(ang) * off, e.y + Math.sin(ang) * off, 1);
      }
      g.enemies.splice(i, 1);
    }
  }
}

function updateShards(g, dt) {
  const p = g.player;
  for (let i = g.shards.length - 1; i >= 0; i--) {
    const s = g.shards[i];
    const dir = unitDir(p.x - s.x, p.y - s.y, 0);
    if (dir.d < SHARD_ATTRACT_RADIUS && dir.d > 0) {
      const pull = (1 - dir.d / SHARD_ATTRACT_RADIUS) * 320 + 90;
      const stepD = Math.min(dir.d, pull * dt);
      s.x += dir.x * stepD;
      s.y += dir.y * stepD;
    }
    if (Math.hypot(p.x - s.x, p.y - s.y) <= p.r + s.r + 4) {
      g.collected += 1;
      g.score += SHARD_SCORE_VALUE * s.value;
      g.events.push({ type: 'pickup', x: s.x, y: s.y, amount: s.value });
      if (g.level < MAX_LEVEL) {
        g.charge += s.value;
        while (g.level < MAX_LEVEL && g.charge >= g.nextLevel) {
          g.charge -= g.nextLevel;
          g.level += 1;
          g.nextLevel = nextLevelThreshold(g.level);
          g.events.push({ type: 'level', x: p.x, y: p.y, amount: g.level });
        }
        if (g.level >= MAX_LEVEL) g.charge = Math.min(g.charge, g.nextLevel);
      }
      g.shards.splice(i, 1);
    }
  }
}

function resolveContacts(g) {
  const p = g.player;
  for (let i = 0; i < g.enemies.length; i++) {
    const e = g.enemies[i];
    const dir = unitDir(p.x - e.x, p.y - e.y, p.heading);
    const minD = p.r + e.r;
    if (dir.d >= minD) continue;

    const overlap = minD - dir.d;
    e.x = clamp(e.x - dir.x * overlap, e.r, WIDTH - e.r);
    e.y = clamp(e.y - dir.y * overlap, e.r, HEIGHT - e.r);

    // Grace period during early spawn telegraph avoids unfair pop-in hits.
    if (p.invuln > 0 || e.warn > 0.1) continue;

    g.hp = Math.max(0, g.hp - 1);
    p.invuln = INVULN_DURATION;
    p.vx = clamp(p.vx + dir.x * 220, -PLAYER_SPEED, PLAYER_SPEED);
    p.vy = clamp(p.vy + dir.y * 220, -PLAYER_SPEED, PLAYER_SPEED);
    g.events.push({ type: 'hit', x: p.x, y: p.y, amount: 1 });

    // Repel nearby enemies radially to give breathing room after damage.
    for (let j = 0; j < g.enemies.length; j++) {
      const o = g.enemies[j];
      const away = unitDir(o.x - p.x, o.y - p.y, p.heading);
      if (away.d < 110) {
        o.kvx += away.x * 340;
        o.kvy += away.y * 340;
        o.x = clamp(o.x + away.x * 16, o.r, WIDTH - o.r);
        o.y = clamp(o.y + away.y * 16, o.r, HEIGHT - o.r);
      }
    }

    if (g.hp === 0) {
      g.status = 'lost';
      g.events.push({ type: 'lost', x: p.x, y: p.y });
    }
    break;
  }
}

export function step(g, input = { x: 0, y: 0, dash: false }, dt = STEP) {
  g.events = [];
  if (g.status !== 'running') return g;

  const rawDt = typeof dt === 'number' ? dt : 0;
  const safeDt = Number.isFinite(rawDt) ? clamp(rawDt, 0, STEP) : 0;
  if (safeDt <= 0) return g;

  const inp = sanitizeInput(input);
  g.time = Math.min(DURATION, g.time + safeDt);

  const newWave = waveForTime(g.time);
  if (newWave > g.wave) {
    g.wave = newWave;
    g.events.push({ type: 'wave', x: g.player.x, y: g.player.y, amount: newWave });
  }

  updatePlayer(g, inp, safeDt);

  g._spawnTimer -= safeDt;
  if (g._spawnTimer <= EPS) {
    spawnEnemy(g);
    g._spawnTimer = nextSpawnInterval(g);
  }
  g._shardTimer -= safeDt;
  if (g._shardTimer <= EPS) {
    spawnNeutralShard(g);
    g._shardTimer = 3.2 + rand(g) * 0.9;
  }

  updateEnemies(g, safeDt);
  updatePulses(g, safeDt);
  updateShards(g, safeDt);
  resolveContacts(g);

  if (g.status === 'running' && g.time >= DURATION - EPS) {
    g.time = DURATION;
    g.status = 'won';
    g.events.push({ type: 'won', x: g.player.x, y: g.player.y });
  }
  return g;
}

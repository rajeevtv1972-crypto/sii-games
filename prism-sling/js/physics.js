/* global module, require */
(function (root) {
  'use strict';

  const CONFIG = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./config.js')
    : root.PrismSling.CONFIG;

  /**
   * Transform a circle center into an oriented box's local frame (center at origin),
   * find closest point, and return collision info if overlapping.
   */
  function circleVsOBB(cx, cy, cr, bx, by, bw, bh, angle) {
    const hw = bw * 0.5;
    const hh = bh * 0.5;
    const dx = cx - bx;
    const dy = cy - by;
    const cos = Math.cos(-(angle || 0));
    const sin = Math.sin(-(angle || 0));

    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    const clampedX = Math.max(-hw, Math.min(hw, lx));
    const clampedY = Math.max(-hh, Math.min(hh, ly));

    let diffX = lx - clampedX;
    let diffY = ly - clampedY;
    let distSq = diffX * diffX + diffY * diffY;

    if (distSq >= cr * cr) return null;

    let lnx = 0;
    let lny = 0;
    let penetration = 0;

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      lnx = diffX / dist;
      lny = diffY / dist;
      penetration = cr - dist;
    } else {
      // Center is inside box — push out along shallowest axis
      const overlapX = hw - Math.abs(lx);
      const overlapY = hh - Math.abs(ly);
      if (overlapX < overlapY) {
        lnx = lx >= 0 ? 1 : -1;
        lny = 0;
        penetration = overlapX + cr;
      } else {
        lnx = 0;
        lny = ly >= 0 ? 1 : -1;
        penetration = overlapY + cr;
      }
    }

    // Rotate normal back to world space
    const wcos = Math.cos(angle || 0);
    const wsin = Math.sin(angle || 0);
    return {
      nx: lnx * wcos - lny * wsin,
      ny: lnx * wsin + lny * wcos,
      penetration,
      hitX: bx + (clampedX * wcos - clampedY * wsin),
      hitY: by + (clampedX * wsin + clampedY * wcos),
    };
  }

  function getGatePosition(gate, time) {
    const period = gate.period || 3.2;
    const phase = gate.phase || 0;
    const s = Math.sin((time / period) * Math.PI * 2 + phase);
    return {
      x: gate.x + (gate.dx || 0) * s,
      y: gate.y + (gate.dy || 0) * s,
    };
  }

  function cloneLevelState(level) {
    return {
      levelId: level.id,
      launcher: { x: level.launcher.x, y: level.launcher.y },
      shotsLeft: level.shots,
      time: 0,
      flightTime: 0,
      settleTimer: 0,
      combo: 0,
      orbs: [],
      prisms: (level.prisms || []).map((p) => ({
        x: p.x,
        y: p.y,
        r: p.r || 22,
        shape: p.shape || 'hex',
        hp: p.hp || 1,
        maxHp: p.hp || 1,
        alive: true,
        hitFlash: 0,
        pulsePhase: Math.random() * Math.PI * 2,
      })),
      motes: (level.motes || []).map((m) => ({
        x: m.x,
        y: m.y,
        r: m.r || 12,
        alive: true,
        phase: Math.random() * Math.PI * 2,
      })),
      walls: (level.walls || []).map((w) => ({
        x: w.x,
        y: w.y,
        w: w.w,
        h: w.h,
        angle: w.angle || 0,
        kind: w.kind || 'solid',
      })),
      glass: (level.glass || []).map((g) => ({
        x: g.x,
        y: g.y,
        w: g.w,
        h: g.h,
        angle: g.angle || 0,
        hp: g.hp || 1,
        maxHp: g.hp || 1,
        alive: true,
        hitFlash: 0,
      })),
      bumpers: (level.bumpers || []).map((b) => ({
        x: b.x,
        y: b.y,
        r: b.r || 28,
        kick: 0,
      })),
      wells: (level.wells || []).map((wl) => ({
        x: wl.x,
        y: wl.y,
        r: wl.r || 26,
        range: wl.range || 215,
        strength: wl.strength || 155000,
        kind: wl.kind || 'gravity',
      })),
      portals: (level.portals || []).map((pt) => ({
        x1: pt.x1,
        y1: pt.y1,
        x2: pt.x2,
        y2: pt.y2,
        r: pt.r || 28,
        exitAngle1: typeof pt.exitAngle1 === 'number' ? pt.exitAngle1 : null,
        exitAngle2: typeof pt.exitAngle2 === 'number' ? pt.exitAngle2 : null,
        flash1: 0,
        flash2: 0,
      })),
      splitters: (level.splitters || []).map((sp) => ({
        x: sp.x,
        y: sp.y,
        r: sp.r || 22,
        used: false,
        angle: 0,
      })),
      bombs: (level.bombs || []).map((bm) => ({
        x: bm.x,
        y: bm.y,
        r: bm.r || 22,
        blastR: bm.blastR || 155,
        alive: true,
      })),
      gates: (level.gates || []).map((gt) => ({
        x: gt.x,
        y: gt.y,
        w: gt.w,
        h: gt.h,
        angle: gt.angle || 0,
        dx: gt.dx || 0,
        dy: gt.dy || 0,
        period: gt.period || 3.2,
        phase: gt.phase || 0,
        kind: gt.kind || 'solid',
        cx: gt.x,
        cy: gt.y,
      })),
    };
  }

  function createOrb(x, y, vx, vy, opts) {
    return {
      x,
      y,
      vx,
      vy,
      r: CONFIG.ORB_RADIUS,
      alive: true,
      bounces: 0,
      portalCooldown: 0,
      splitCooldown: (opts && opts.splitCooldown) || 0,
      isSplitChild: Boolean(opts && opts.isSplitChild),
      trail: [],
      age: 0,
    };
  }

  function clampOrbSpeed(orb) {
    const spSq = orb.vx * orb.vx + orb.vy * orb.vy;
    if (spSq > CONFIG.MAX_ORB_SPEED * CONFIG.MAX_ORB_SPEED) {
      const s = CONFIG.MAX_ORB_SPEED / Math.sqrt(spSq);
      orb.vx *= s;
      orb.vy *= s;
    }
  }

  function detonateBomb(state, bomb, events) {
    if (!bomb.alive) return;
    bomb.alive = false;
    events.push({ type: 'bomb', x: bomb.x, y: bomb.y, blastR: bomb.blastR });

    const queue = [bomb];
    while (queue.length > 0) {
      const b = queue.shift();
      const brSq = b.blastR * b.blastR;

      // Shatter nearby prisms
      for (let i = 0; i < state.prisms.length; i++) {
        const p = state.prisms[i];
        if (!p.alive) continue;
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const rad = b.blastR + p.r;
        if (dx * dx + dy * dy <= rad * rad) {
          p.hp = 0;
          p.alive = false;
          state.combo += 1;
          events.push({ type: 'prism', x: p.x, y: p.y, combo: state.combo, byBomb: true });
        }
      }

      // Shatter nearby glass
      for (let i = 0; i < state.glass.length; i++) {
        const g = state.glass[i];
        if (!g.alive) continue;
        const dx = g.x - b.x;
        const dy = g.y - b.y;
        const approxR = Math.hypot(g.w * 0.5, g.h * 0.5) * 0.72 + b.blastR;
        if (dx * dx + dy * dy <= approxR * approxR) {
          g.hp = 0;
          g.alive = false;
          events.push({ type: 'glassBreak', x: g.x, y: g.y, w: g.w, h: g.h, angle: g.angle });
        }
      }

      // Chain-react nearby bombs
      for (let i = 0; i < state.bombs.length; i++) {
        const other = state.bombs[i];
        if (!other.alive) continue;
        const dx = other.x - b.x;
        const dy = other.y - b.y;
        if (dx * dx + dy * dy <= brSq) {
          other.alive = false;
          events.push({ type: 'bomb', x: other.x, y: other.y, blastR: other.blastR });
          queue.push(other);
        }
      }

      // Push live orbs outward slightly
      for (let i = 0; i < state.orbs.length; i++) {
        const orb = state.orbs[i];
        if (!orb.alive) continue;
        const dx = orb.x - b.x;
        const dy = orb.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < b.blastR) {
          const push = (1 - dist / b.blastR) * 420;
          orb.vx += (dx / dist) * push;
          orb.vy += (dy / dist) * push;
          clampOrbSpeed(orb);
        }
      }
    }
  }

  /**
   * Advances simulation by one fixed step (dt).
   * Returns array of gameplay/visual events for renderer & audio.
   */
  function stepState(state, dt, isPreview) {
    const events = [];
    state.time += dt;

    // Update moving gates positions
    for (let i = 0; i < state.gates.length; i++) {
      const gt = state.gates[i];
      const pos = getGatePosition(gt, state.time);
      gt.cx = pos.x;
      gt.cy = pos.y;
    }

    if (!isPreview) {
      for (let i = 0; i < state.bumpers.length; i++) {
        if (state.bumpers[i].kick > 0) state.bumpers[i].kick = Math.max(0, state.bumpers[i].kick - dt * 5);
      }
      for (let i = 0; i < state.portals.length; i++) {
        if (state.portals[i].flash1 > 0) state.portals[i].flash1 = Math.max(0, state.portals[i].flash1 - dt * 3.5);
        if (state.portals[i].flash2 > 0) state.portals[i].flash2 = Math.max(0, state.portals[i].flash2 - dt * 3.5);
      }
      for (let i = 0; i < state.prisms.length; i++) {
        if (state.prisms[i].hitFlash > 0) state.prisms[i].hitFlash = Math.max(0, state.prisms[i].hitFlash - dt * 6);
      }
      for (let i = 0; i < state.glass.length; i++) {
        if (state.glass[i].hitFlash > 0) state.glass[i].hitFlash = Math.max(0, state.glass[i].hitFlash - dt * 6);
      }
    }

    const aliveOrbs = [];
    for (let i = 0; i < state.orbs.length; i++) {
      if (state.orbs[i].alive) aliveOrbs.push(state.orbs[i]);
    }
    if (aliveOrbs.length === 0) return events;

    state.flightTime += dt;
    const minX = CONFIG.ARENA_PAD;
    const maxX = CONFIG.WIDTH - CONFIG.ARENA_PAD;
    const minY = CONFIG.ARENA_PAD;
    const maxY = CONFIG.HEIGHT - CONFIG.ARENA_PAD;
    const dragFactor = Math.exp(-CONFIG.GLOBAL_DRAG * dt);
    const newlySpawned = [];

    for (let oi = 0; oi < aliveOrbs.length; oi++) {
      const orb = aliveOrbs[oi];
      if (!orb.alive) continue;

      orb.age += dt;
      if (orb.portalCooldown > 0) orb.portalCooldown -= dt;
      if (orb.splitCooldown > 0) orb.splitCooldown -= dt;

      // Apply gravity / repulsor wells smoothly
      for (let wi = 0; wi < state.wells.length; wi++) {
        const wl = state.wells[wi];
        const dx = wl.x - orb.x;
        const dy = wl.y - orb.y;
        const distSq = dx * dx + dy * dy;
        const range = wl.range;
        if (distSq < range * range && distSq > 4) {
          const dist = Math.sqrt(distSq);
          // Smooth falloff that vanishes cleanly at boundary
          const t = 1 - dist / range;
          const accel = (wl.strength / (distSq + 2600)) * (t * 0.85 + 0.15) * (wl.kind === 'repulsor' ? -1 : 1);
          const invD = 1 / dist;
          orb.vx += dx * invD * accel * dt;
          orb.vy += dy * invD * accel * dt;
        }
      }

      // Gentle air damping
      orb.vx *= dragFactor;
      orb.vy *= dragFactor;
      clampOrbSpeed(orb);

      // Integrate position
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      // Outer arena boundary bounce
      if (orb.x - orb.r < minX) {
        orb.x = minX + orb.r;
        orb.vx = Math.abs(orb.vx) * CONFIG.WALL_RESTITUTION;
        orb.bounces += 1;
        events.push({ type: 'wall', x: minX, y: orb.y, speed: Math.hypot(orb.vx, orb.vy), nx: 1, ny: 0 });
      } else if (orb.x + orb.r > maxX) {
        orb.x = maxX - orb.r;
        orb.vx = -Math.abs(orb.vx) * CONFIG.WALL_RESTITUTION;
        orb.bounces += 1;
        events.push({ type: 'wall', x: maxX, y: orb.y, speed: Math.hypot(orb.vx, orb.vy), nx: -1, ny: 0 });
      }
      if (orb.y - orb.r < minY) {
        orb.y = minY + orb.r;
        orb.vy = Math.abs(orb.vy) * CONFIG.WALL_RESTITUTION;
        orb.bounces += 1;
        events.push({ type: 'wall', x: orb.x, y: minY, speed: Math.hypot(orb.vx, orb.vy), nx: 0, ny: 1 });
      } else if (orb.y + orb.r > maxY) {
        orb.y = maxY - orb.r;
        orb.vy = -Math.abs(orb.vy) * CONFIG.WALL_RESTITUTION;
        orb.bounces += 1;
        events.push({ type: 'wall', x: orb.x, y: maxY, speed: Math.hypot(orb.vx, orb.vy), nx: 0, ny: -1 });
      }

      // Static walls (solid & hazard)
      for (let wi = 0; wi < state.walls.length; wi++) {
        const w = state.walls[wi];
        const hit = circleVsOBB(orb.x, orb.y, orb.r, w.x, w.y, w.w, w.h, w.angle);
        if (!hit) continue;
        if (w.kind === 'hazard') {
          orb.alive = false;
          events.push({ type: 'hazard', x: hit.hitX, y: hit.hitY });
          break;
        }
        orb.x += hit.nx * hit.penetration;
        orb.y += hit.ny * hit.penetration;
        const vn = orb.vx * hit.nx + orb.vy * hit.ny;
        if (vn < 0) {
          orb.vx -= (1 + CONFIG.WALL_RESTITUTION) * vn * hit.nx;
          orb.vy -= (1 + CONFIG.WALL_RESTITUTION) * vn * hit.ny;
          orb.bounces += 1;
          events.push({ type: 'wall', x: hit.hitX, y: hit.hitY, speed: Math.hypot(orb.vx, orb.vy), nx: hit.nx, ny: hit.ny });
        }
      }
      if (!orb.alive) continue;

      // Moving gates (solid & hazard)
      for (let gi = 0; gi < state.gates.length; gi++) {
        const gt = state.gates[gi];
        const hit = circleVsOBB(orb.x, orb.y, orb.r, gt.cx, gt.cy, gt.w, gt.h, gt.angle);
        if (!hit) continue;
        if (gt.kind === 'hazard') {
          orb.alive = false;
          events.push({ type: 'hazard', x: hit.hitX, y: hit.hitY });
          break;
        }
        orb.x += hit.nx * hit.penetration;
        orb.y += hit.ny * hit.penetration;
        const vn = orb.vx * hit.nx + orb.vy * hit.ny;
        if (vn < 0) {
          orb.vx -= (1 + CONFIG.WALL_RESTITUTION) * vn * hit.nx;
          orb.vy -= (1 + CONFIG.WALL_RESTITUTION) * vn * hit.ny;
          orb.bounces += 1;
          events.push({ type: 'wall', x: hit.hitX, y: hit.hitY, speed: Math.hypot(orb.vx, orb.vy), nx: hit.nx, ny: hit.ny });
        }
      }
      if (!orb.alive) continue;

      // Breakable glass blocks
      for (let gi = 0; gi < state.glass.length; gi++) {
        const g = state.glass[gi];
        if (!g.alive) continue;
        const hit = circleVsOBB(orb.x, orb.y, orb.r, g.x, g.y, g.w, g.h, g.angle);
        if (!hit) continue;
        orb.x += hit.nx * hit.penetration;
        orb.y += hit.ny * hit.penetration;
        const vn = orb.vx * hit.nx + orb.vy * hit.ny;
        if (vn < 0) {
          const rest = 0.84;
          orb.vx -= (1 + rest) * vn * hit.nx;
          orb.vy -= (1 + rest) * vn * hit.ny;
          orb.bounces += 1;
        }
        if (!isPreview) {
          g.hp -= 1;
          g.hitFlash = 1;
          if (g.hp <= 0) {
            g.alive = false;
            events.push({ type: 'glassBreak', x: g.x, y: g.y, w: g.w, h: g.h, angle: g.angle });
          } else {
            events.push({ type: 'glassCrack', x: hit.hitX, y: hit.hitY });
          }
        } else {
          events.push({ type: 'wall', x: hit.hitX, y: hit.hitY, speed: Math.hypot(orb.vx, orb.vy), nx: hit.nx, ny: hit.ny });
        }
      }

      // Bumpers (high-energy bounce!)
      for (let bi = 0; bi < state.bumpers.length; bi++) {
        const b = state.bumpers[bi];
        const dx = orb.x - b.x;
        const dy = orb.y - b.y;
        const minD = orb.r + b.r;
        const distSq = dx * dx + dy * dy;
        if (distSq < minD * minD && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          orb.x = b.x + nx * minD;
          orb.y = b.y + ny * minD;
          const speed = Math.max(CONFIG.BUMPER_MIN_SPEED, Math.hypot(orb.vx, orb.vy) * CONFIG.BUMPER_SPEED_BOOST);
          // Blend reflection with radial push so bumpers feel snappy & forgiving
          const vn = orb.vx * nx + orb.vy * ny;
          let rx = orb.vx - 2 * vn * nx;
          let ry = orb.vy - 2 * vn * ny;
          const rLen = Math.hypot(rx, ry) || 1;
          rx = rx / rLen * 0.4 + nx * 0.6;
          ry = ry / rLen * 0.4 + ny * 0.6;
          const outLen = Math.hypot(rx, ry) || 1;
          orb.vx = (rx / outLen) * speed;
          orb.vy = (ry / outLen) * speed;
          clampOrbSpeed(orb);
          orb.bounces += 1;
          b.kick = 1;
          events.push({ type: 'bumper', x: b.x + nx * b.r, y: b.y + ny * b.r, bx: b.x, by: b.y });
        }
      }

      // Portals
      if (orb.portalCooldown <= 0) {
        for (let pi = 0; pi < state.portals.length; pi++) {
          const pt = state.portals[pi];
          const d1 = Math.hypot(orb.x - pt.x1, orb.y - pt.y1);
          const d2 = Math.hypot(orb.x - pt.x2, orb.y - pt.y2);
          const enterR = pt.r + orb.r * 0.35;
          if (d1 < enterR) {
            const spd = Math.hypot(orb.vx, orb.vy);
            const ang = pt.exitAngle2 !== null ? pt.exitAngle2 : Math.atan2(orb.vy, orb.vx);
            orb.x = pt.x2 + Math.cos(ang) * (pt.r + orb.r + 4);
            orb.y = pt.y2 + Math.sin(ang) * (pt.r + orb.r + 4);
            orb.vx = Math.cos(ang) * Math.max(spd, 260);
            orb.vy = Math.sin(ang) * Math.max(spd, 260);
            orb.portalCooldown = 0.24;
            pt.flash1 = 1;
            pt.flash2 = 1;
            orb.trail = [];
            events.push({ type: 'portal', fromX: pt.x1, fromY: pt.y1, toX: pt.x2, toY: pt.y2 });
            break;
          } else if (d2 < enterR) {
            const spd = Math.hypot(orb.vx, orb.vy);
            const ang = pt.exitAngle1 !== null ? pt.exitAngle1 : Math.atan2(orb.vy, orb.vx);
            orb.x = pt.x1 + Math.cos(ang) * (pt.r + orb.r + 4);
            orb.y = pt.y1 + Math.sin(ang) * (pt.r + orb.r + 4);
            orb.vx = Math.cos(ang) * Math.max(spd, 260);
            orb.vy = Math.sin(ang) * Math.max(spd, 260);
            orb.portalCooldown = 0.24;
            pt.flash1 = 1;
            pt.flash2 = 1;
            orb.trail = [];
            events.push({ type: 'portal', fromX: pt.x2, fromY: pt.y2, toX: pt.x1, toY: pt.y1 });
            break;
          }
        }
      }

      // Preview skips destructive pickups/targets after checking bounce/portal path
      if (isPreview) continue;

      // Splitter prisms (single-use per level reset — spawns two orbs at ±24°)
      if (orb.splitCooldown <= 0 && (state.orbs.length + newlySpawned.length) < CONFIG.MAX_ORBS) {
        for (let si = 0; si < state.splitters.length; si++) {
          const sp = state.splitters[si];
          if (sp.used) continue;
          const dist = Math.hypot(orb.x - sp.x, orb.y - sp.y);
          if (dist < sp.r + orb.r) {
            sp.used = true;
            const ang = Math.atan2(orb.vy, orb.vx);
            const spd = Math.min(CONFIG.MAX_ORB_SPEED, Math.max(460, Math.hypot(orb.vx, orb.vy) * 1.06));
            const spread = 0.40; // ~23 degrees
            orb.vx = Math.cos(ang - spread) * spd;
            orb.vy = Math.sin(ang - spread) * spd;
            orb.splitCooldown = 0.25;
            const child = createOrb(
              sp.x + Math.cos(ang + spread) * 8,
              sp.y + Math.sin(ang + spread) * 8,
              Math.cos(ang + spread) * spd,
              Math.sin(ang + spread) * spd,
              { splitCooldown: 0.25, isSplitChild: true }
            );
            newlySpawned.push(child);
            events.push({ type: 'split', x: sp.x, y: sp.y });
            break;
          }
        }
      }

      // Explosive pulse bombs
      for (let bmi = 0; bmi < state.bombs.length; bmi++) {
        const bm = state.bombs[bmi];
        if (!bm.alive) continue;
        const dist = Math.hypot(orb.x - bm.x, orb.y - bm.y);
        if (dist < bm.r + orb.r) {
          detonateBomb(state, bm, events);
        }
      }

      // Prism targets — orbs slice straight through 1-HP prisms for juicy multi-kills!
      for (let pi = 0; pi < state.prisms.length; pi++) {
        const p = state.prisms[pi];
        if (!p.alive) continue;
        const dist = Math.hypot(orb.x - p.x, orb.y - p.y);
        if (dist < p.r + orb.r) {
          p.hp -= 1;
          p.hitFlash = 1;
          if (p.hp <= 0) {
            p.alive = false;
            state.combo += 1;
            // Subtle speed lift keeps momentum crisp during chains
            const spd = Math.hypot(orb.vx, orb.vy);
            if (spd > 1 && spd < 580) {
              orb.vx *= 1.04;
              orb.vy *= 1.04;
            }
            events.push({ type: 'prism', x: p.x, y: p.y, combo: state.combo, bounces: orb.bounces });
          } else {
            // Multi-HP crystal bounces once then breaks on next hit
            const dx = orb.x - p.x;
            const dy = orb.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            const nx = dx / d;
            const ny = dy / d;
            orb.x = p.x + nx * (p.r + orb.r);
            orb.y = p.y + ny * (p.r + orb.r);
            const vn = orb.vx * nx + orb.vy * ny;
            if (vn < 0) {
              orb.vx -= 1.88 * vn * nx;
              orb.vy -= 1.88 * vn * ny;
            }
            events.push({ type: 'prismCrack', x: p.x, y: p.y });
          }
        }
      }

      // Bonus star motes
      for (let mi = 0; mi < state.motes.length; mi++) {
        const m = state.motes[mi];
        if (!m.alive) continue;
        if (Math.hypot(orb.x - m.x, orb.y - m.y) < m.r + orb.r + 4) {
          m.alive = false;
          events.push({ type: 'mote', x: m.x, y: m.y });
        }
      }
    }

    for (let i = 0; i < newlySpawned.length; i++) {
      state.orbs.push(newlySpawned[i]);
    }

    return events;
  }

  /**
   * Computes a lightweight trajectory preview matching exact physics.
   * Stops at `maxSteps` or `maxBounces` (or hazard).
   */
  function predictTrajectory(state, launchVx, launchVy, maxSteps, maxBounces) {
    const sim = {
      time: state.time,
      flightTime: 0,
      orbs: [createOrb(state.launcher.x, state.launcher.y, launchVx, launchVy)],
      walls: state.walls,
      glass: state.glass.filter((g) => g.alive),
      bumpers: state.bumpers.map((b) => ({ x: b.x, y: b.y, r: b.r, kick: 0 })),
      wells: state.wells,
      portals: state.portals.map((pt) => ({ ...pt, flash1: 0, flash2: 0 })),
      splitters: state.splitters,
      bombs: state.bombs,
      prisms: state.prisms,
      motes: state.motes,
      gates: state.gates.map((gt) => ({ ...gt })),
    };

    const points = [{ x: sim.orbs[0].x, y: sim.orbs[0].y, jumped: false }];
    let bounces = 0;
    const steps = maxSteps || CONFIG.PREVIEW_STEPS;
    const bounceLimit = typeof maxBounces === 'number' ? maxBounces : CONFIG.PREVIEW_MAX_BOUNCES;

    for (let i = 0; i < steps; i++) {
      const evs = stepState(sim, CONFIG.FIXED_DT, true);
      const orb = sim.orbs[0];
      let jumped = false;
      let stopped = !orb.alive;

      for (let ei = 0; ei < evs.length; ei++) {
        const e = evs[ei];
        if (e.type === 'wall' || e.type === 'bumper') {
          bounces += 1;
          if (bounces > bounceLimit) stopped = true;
        } else if (e.type === 'portal') {
          jumped = true;
        } else if (e.type === 'hazard') {
          stopped = true;
        }
      }

      if (i % 3 === 0 || jumped || stopped) {
        points.push({ x: orb.x, y: orb.y, jumped });
      }
      if (stopped) break;
    }

    return points;
  }

  function countRemainingPrisms(state) {
    let n = 0;
    for (let i = 0; i < state.prisms.length; i++) {
      if (state.prisms[i].alive) n += 1;
    }
    return n;
  }

  function getAliveOrbCount(state) {
    let n = 0;
    for (let i = 0; i < state.orbs.length; i++) {
      if (state.orbs[i].alive) n += 1;
    }
    return n;
  }

  function getMaxOrbSpeed(state) {
    let maxS = 0;
    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      if (!o.alive) continue;
      const s = Math.hypot(o.vx, o.vy);
      if (s > maxS) maxS = s;
    }
    return maxS;
  }

  const Physics = {
    circleVsOBB,
    getGatePosition,
    cloneLevelState,
    createOrb,
    stepState,
    predictTrajectory,
    countRemainingPrisms,
    getAliveOrbCount,
    getMaxOrbSpeed,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Physics;
  } else {
    root.PrismSling = root.PrismSling || {};
    root.PrismSling.Physics = Physics;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

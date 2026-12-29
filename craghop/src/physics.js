/**
 * Pure fixed-60Hz 3D physics & character controller for CRAGHOP.
 * Implements platformer feel (tick-stamped coyote/buffer, variable jump height, apex hang,
 * double-hop, wall-grip/wall-kick), Cairn stamina, Big Hops elastic tongue-grapple,
 * moving platforms, crumbling shale, bounce mushrooms, piton checkpoints, and croak ping.
 *
 * Zero DOM or Three.js dependencies so Node.js tests run it deterministically!
 */

import { PHYSICS } from './config.js?v=2';

const NEVER_TICK = -1e9;

export function createSimulation(level) {
  const platformStates = level.platforms.map((p) => ({
    ...p,
    curX: p.x,
    curY: p.y,
    curZ: p.z,
    curTopY: p.topY,
    prevX: p.x,
    prevY: p.y,
    prevZ: p.z,
    shaleState: 'solid', // 'solid' | 'shaking' | 'gone'
    shaleTimer: 0,
  }));

  const checkpoints = level.checkpoints.map((c, idx) => ({
    ...c,
    activated: idx === 0,
  }));

  const fireflies = level.fireflies.map((f) => ({
    ...f,
    collected: false,
  }));

  const spawn = level.spawn;
  return {
    level,
    platforms: platformStates,
    anchors: level.anchors,
    mushrooms: level.mushrooms,
    checkpoints,
    fireflies,

    tick: 0,
    simTime: 0,
    runTime: 0,
    runStarted: false,
    summitReached: false,

    // Player body state (feet position = y)
    pos: { x: spawn.x, y: spawn.y, z: spawn.z },
    prevPos: { x: spawn.x, y: spawn.y, z: spawn.z },
    vel: { x: 0, y: 0, z: 0 },
    facingYaw: spawn.yaw || 0,

    // Contact & grace timers (tick-stamped per platformer skill!)
    onGround: false,
    groundPlatformId: null,
    groundKind: 'grass',
    lastGroundTick: NEVER_TICK,
    lastJumpPressTick: NEVER_TICK,
    lastWallTick: NEVER_TICK,
    wallNormal: { x: 0, z: 0 },
    isWallSliding: false,
    wallKickLockTimer: 0,
    hasDoubleJump: true,

    // Stamina (Cairn grip)
    stamina: PHYSICS.MAX_STAMINA,
    maxStamina: PHYSICS.MAX_STAMINA,

    // Tongue grapple (Big Hops!)
    grapple: {
      active: false,
      phase: 'idle', // 'idle' | 'firing' | 'pulling'
      anchorId: null,
      target: { x: 0, y: 0, z: 0 },
      timer: 0,
      cooldown: 0,
    },
    bestAnchorId: null,
    beaconTimer: 0,
    beaconAnchorId: null,

    // Croak state
    croakCooldown: 0,
    croakWaveTimer: 0,
    croakOrigin: { x: spawn.x, y: spawn.y, z: spawn.z },

    // Checkpoint & shadow probe
    activeCheckpoint: { x: spawn.x, y: spawn.y, z: spawn.z, label: checkpoints[0]?.label || 'Base' },
    shadowY: 0,
    firefliesCollected: 0,
    maxAltitude: 0,

    // Discrete event queue emitted per tick for audio, VFX, shake, and HUD
    events: [],
    _lastFireflyComboTick: NEVER_TICK,
    _fireflyCombo: 0,
  };
}

export function resetSimulation(sim) {
  const fresh = createSimulation(sim.level);
  Object.assign(sim, fresh);
  return sim;
}

/** Update moving platforms & crumbling shale states deterministically on the fixed tick. */
function updatePlatforms(sim, dt) {
  const t = sim.simTime;
  for (const p of sim.platforms) {
    p.prevX = p.curX;
    p.prevY = p.curY;
    p.prevZ = p.curZ;

    if (p.move) {
      const offset = Math.sin(t * p.move.speed + (p.move.phase || 0)) * p.move.amp;
      p.curX = p.x + (p.move.axis === 'x' ? offset : 0);
      p.curY = p.y + (p.move.axis === 'y' ? offset : 0);
      p.curZ = p.z + (p.move.axis === 'z' ? offset : 0);
      p.curTopY = p.curY + p.h / 2;
    }

    if (p.kind === 'shale') {
      if (p.shaleState === 'shaking') {
        p.shaleTimer -= dt;
        if (p.shaleTimer <= 0) {
          p.shaleState = 'gone';
          p.shaleTimer = PHYSICS.SHALE_RESPAWN_TIME;
          sim.events.push({ type: 'shaleFall', x: p.curX, y: p.curTopY, z: p.curZ });
        }
      } else if (p.shaleState === 'gone') {
        p.shaleTimer -= dt;
        if (p.shaleTimer <= 0) {
          p.shaleState = 'solid';
          p.shaleTimer = 0;
        }
      }
    }
  }
}

/** Pick best grapple anchor inside range & forward camera/player sight cone. */
export function selectBestAnchor(sim, camForward = { x: 0, z: -1 }) {
  const px = sim.pos.x;
  const py = sim.pos.y + 0.9;
  const pz = sim.pos.z;
  const fx = camForward.x;
  const fz = camForward.z;
  const fLen = Math.hypot(fx, fz) || 1;
  const nfx = fx / fLen;
  const nfz = fz / fLen;

  let best = null;
  let bestScore = -Infinity;

  for (const anc of sim.anchors) {
    const dx = anc.x - px;
    const dy = anc.y - py;
    const dz = anc.z - pz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > PHYSICS.GRAPPLE_RANGE || dist < 1.3) continue;

    // Slight bias toward anchors in front of camera and slightly above Pip
    const hLen = Math.hypot(dx, dz) || 1;
    const dot = (dx / hLen) * nfx + (dz / hLen) * nfz;
    const upBias = dy > -2 ? 0.35 : -0.25;
    const proximity = 1 - dist / PHYSICS.GRAPPLE_RANGE;
    const score = dot * 1.15 + proximity * 0.9 + upBias;

    if (dot > -0.55 && score > bestScore) {
      bestScore = score;
      best = anc;
    }
  }
  return best;
}

/** Find the next unreached higher anchor or summit direction for Croak wayfinding ping. */
function findNextWayfinderTarget(sim) {
  let bestAnc = null;
  let bestDist = Infinity;
  for (const anc of sim.anchors) {
    if (anc.y > sim.pos.y + 1.5) {
      const d = Math.hypot(anc.x - sim.pos.x, anc.y - sim.pos.y, anc.z - sim.pos.z);
      if (d < bestDist) {
        bestDist = d;
        bestAnc = anc;
      }
    }
  }
  return bestAnc;
}

function moveToward(cur, target, maxDelta) {
  const diff = target - cur;
  if (Math.abs(diff) <= maxDelta) return target;
  return cur + Math.sign(diff) * maxDelta;
}

function clampSpeed(sim) {
  const mag = Math.hypot(sim.vel.x, sim.vel.y, sim.vel.z);
  if (mag > PHYSICS.MAX_SPEED) {
    const s = PHYSICS.MAX_SPEED / mag;
    sim.vel.x *= s;
    sim.vel.y *= s;
    sim.vel.z *= s;
  }
}

function releaseGrapple(sim, boost) {
  const g = sim.grapple;
  if (!g.active) return;
  const dx = g.target.x - sim.pos.x;
  const dz = g.target.z - sim.pos.z;
  const hLen = Math.hypot(dx, dz) || 1;
  g.active = false;
  g.phase = 'idle';
  g.anchorId = null;
  g.cooldown = PHYSICS.GRAPPLE_COOLDOWN;
  sim.hasDoubleJump = true;

  if (boost) {
    sim.vel.y = Math.max(sim.vel.y, PHYSICS.GRAPPLE_RELEASE_BOOST_Y);
    sim.vel.x += (dx / hLen) * PHYSICS.GRAPPLE_RELEASE_BOOST_XZ;
    sim.vel.z += (dz / hLen) * PHYSICS.GRAPPLE_RELEASE_BOOST_XZ;
    sim.events.push({ type: 'slingshot', x: sim.pos.x, y: sim.pos.y + 0.6, z: sim.pos.z });
  } else {
    sim.vel.y = Math.max(sim.vel.y, 6.2);
    sim.events.push({ type: 'grappleRelease', x: sim.pos.x, y: sim.pos.y + 0.6, z: sim.pos.z });
  }
}

/** Resolve swept vertical + horizontal collision against solid platforms (prevents tunneling!). */
function resolveCollisions(sim, prevY, dt) {
  const r = PHYSICS.PLAYER_RADIUS;
  const h = PHYSICS.PLAYER_HEIGHT;
  let landedPlatform = null;
  let touchingWall = false;
  let wallNx = 0;
  let wallNz = 0;

  let highestUnder = -80;

  for (const p of sim.platforms) {
    if (p.kind === 'shale' && p.shaleState === 'gone') continue;

    const minX = p.curX - p.w / 2;
    const maxX = p.curX + p.w / 2;
    const minZ = p.curZ - p.d / 2;
    const maxZ = p.curZ + p.d / 2;
    const topY = p.curTopY;
    const botY = p.curY - p.h / 2;

    // Closest point on XZ box footprint
    const cx = Math.max(minX, Math.min(sim.pos.x, maxX));
    const cz = Math.max(minZ, Math.min(sim.pos.z, maxZ));
    const distXZ = Math.hypot(sim.pos.x - cx, sim.pos.z - cz);
    const overlapsXZ = distXZ < r;

    // Shadow probe straight down below Pip
    if (overlapsXZ && topY <= sim.pos.y + 0.15 && topY > highestUnder) {
      highestUnder = topY;
    }

    if (!overlapsXZ) continue;

    // 1. Landing on top surface (swept from prevY to current pos.y -> impossible to tunnel!)
    const wasAbove = prevY >= topY - PHYSICS.STEP_UP_HEIGHT - Math.max(0, p.curY - p.prevY);
    if (sim.vel.y <= 0 && wasAbove && sim.pos.y <= topY && sim.pos.y >= botY - 0.5) {
      sim.pos.y = topY;
      landedPlatform = p;
      continue;
    }

    // 2. Ceiling bump
    if (sim.vel.y > 0 && prevY + h <= botY + 0.35 && sim.pos.y + h >= botY && sim.pos.y < topY) {
      sim.pos.y = botY - h;
      sim.vel.y = 0;
      continue;
    }

    // 3. Side wall push-out & Cairn grip normal detection
    const verticallyOverlaps = sim.pos.y < topY - 0.12 && sim.pos.y + h > botY + 0.12;
    if (verticallyOverlaps) {
      let nx = 0;
      let nz = 0;
      let pen = 0;

      if (distXZ > 0.0001) {
        nx = (sim.pos.x - cx) / distXZ;
        nz = (sim.pos.z - cz) / distXZ;
        pen = r - distXZ;
      } else {
        // Inside box interior (safety fallback push out closest face)
        const dLeft = sim.pos.x - minX;
        const dRight = maxX - sim.pos.x;
        const dBack = sim.pos.z - minZ;
        const dFront = maxZ - sim.pos.z;
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) {
          nx = -1;
          pen = dLeft + r;
        } else if (m === dRight) {
          nx = 1;
          pen = dRight + r;
        } else if (m === dBack) {
          nz = -1;
          pen = dBack + r;
        } else {
          nz = 1;
          pen = dFront + r;
        }
      }

      sim.pos.x += nx * pen;
      sim.pos.z += nz * pen;

      const vn = sim.vel.x * nx + sim.vel.z * nz;
      if (vn < 0) {
        sim.vel.x -= nx * vn;
        sim.vel.z -= nz * vn;
      }

      touchingWall = true;
      wallNx = nx;
      wallNz = nz;
    }
  }

  sim.shadowY = highestUnder;

  const wasGrounded = sim.onGround;
  if (landedPlatform) {
    const impactSpeed = Math.abs(sim.vel.y);
    sim.vel.y = 0;
    sim.onGround = true;
    sim.groundPlatformId = landedPlatform.id;
    sim.groundKind = landedPlatform.kind;
    sim.hasDoubleJump = true;
    sim.lastGroundTick = sim.tick;
    sim.stamina = Math.min(sim.maxStamina, sim.stamina + PHYSICS.STAMINA_RECOVER_RATE * dt);

    if (landedPlatform.kind === 'shale' && landedPlatform.shaleState === 'solid') {
      landedPlatform.shaleState = 'shaking';
      landedPlatform.shaleTimer = PHYSICS.SHALE_SHAKE_TIME;
      sim.events.push({ type: 'shaleCrack', x: landedPlatform.curX, y: landedPlatform.curTopY, z: landedPlatform.curZ });
    }

    if (!wasGrounded && impactSpeed > 3.5) {
      sim.events.push({
        type: 'land',
        x: sim.pos.x,
        y: sim.pos.y,
        z: sim.pos.z,
        speed: impactSpeed,
        kind: landedPlatform.kind,
      });
    }
  } else {
    sim.onGround = false;
    sim.groundPlatformId = null;
  }

  if (touchingWall && !sim.onGround) {
    sim.lastWallTick = sim.tick;
    sim.wallNormal.x = wallNx;
    sim.wallNormal.z = wallNz;
  }

  return { touchingWall, wallNx, wallNz };
}

export function respawnAtCheckpoint(sim) {
  const cp = sim.activeCheckpoint;
  sim.pos.x = cp.x;
  sim.pos.y = cp.y + 1.0;
  sim.pos.z = cp.z;
  sim.prevPos.x = sim.pos.x;
  sim.prevPos.y = sim.pos.y;
  sim.prevPos.z = sim.pos.z;
  sim.vel.x = 0;
  sim.vel.y = 0;
  sim.vel.z = 0;
  sim.onGround = false;
  sim.hasDoubleJump = true;
  sim.stamina = sim.maxStamina;
  sim.grapple.active = false;
  sim.grapple.phase = 'idle';
  sim.grapple.anchorId = null;
  sim.lastGroundTick = NEVER_TICK;
  sim.lastJumpPressTick = NEVER_TICK;
  sim.lastWallTick = NEVER_TICK;
  // Reset any broken shale so player is never stranded
  for (const p of sim.platforms) {
    if (p.kind === 'shale') {
      p.shaleState = 'solid';
      p.shaleTimer = 0;
    }
  }
  sim.events.push({ type: 'fallRespawn', x: sim.pos.x, y: sim.pos.y, z: sim.pos.z });
}

/**
 * Advance simulation by one fixed tick (dt = 1/60s).
 * input: { moveX, moveY, jumpPressed, jumpHeld, jumpReleased, grapplePressed, grappleHeld, grappleReleased, croakPressed, respawnPressed }
 * camYaw: camera yaw in radians (0 = looking down -Z)
 */
export function stepSimulation(sim, input, camYaw = 0, dt = PHYSICS.FIXED_DT) {
  sim.events.length = 0;

  // Store previous position for smooth render interpolation
  sim.prevPos.x = sim.pos.x;
  sim.prevPos.y = sim.pos.y;
  sim.prevPos.z = sim.pos.z;

  sim.tick += 1;
  sim.simTime += dt;

  const movingInput = Math.hypot(input.moveX || 0, input.moveY || 0) > 0.08;
  if (!sim.runStarted && !sim.summitReached && (movingInput || input.jumpPressed || input.grapplePressed)) {
    sim.runStarted = true;
  }
  if (sim.runStarted && !sim.summitReached) {
    sim.runTime += dt;
  }

  // Cooldowns
  if (sim.grapple.cooldown > 0) sim.grapple.cooldown = Math.max(0, sim.grapple.cooldown - dt);
  if (sim.croakCooldown > 0) sim.croakCooldown = Math.max(0, sim.croakCooldown - dt);
  if (sim.croakWaveTimer > 0) sim.croakWaveTimer = Math.max(0, sim.croakWaveTimer - dt);
  if (sim.beaconTimer > 0) sim.beaconTimer = Math.max(0, sim.beaconTimer - dt);
  if (sim.wallKickLockTimer > 0) sim.wallKickLockTimer = Math.max(0, sim.wallKickLockTimer - dt);

  if (input.respawnPressed) {
    respawnAtCheckpoint(sim);
    return sim.events;
  }

  // Move platforms BEFORE carrying player so carrier delta applies once (no double velocity!)
  updatePlatforms(sim, dt);

  if (sim.onGround && sim.groundPlatformId) {
    const carrier = sim.platforms.find((p) => p.id === sim.groundPlatformId);
    if (carrier && carrier.move && carrier.shaleState !== 'gone') {
      sim.pos.x += carrier.curX - carrier.prevX;
      sim.pos.y += carrier.curY - carrier.prevY;
      sim.pos.z += carrier.curZ - carrier.prevZ;
    }
  }

  // Camera-basis horizontal movement vector
  const sinY = Math.sin(camYaw);
  const cosY = Math.cos(camYaw);
  const camFwdX = -sinY;
  const camFwdZ = -cosY;
  const moveYaw = Number.isFinite(input.moveBasisYaw) ? input.moveBasisYaw : camYaw;
  const moveSin = Math.sin(moveYaw);
  const moveCos = Math.cos(moveYaw);
  const wishX = (input.moveX || 0) * moveCos + (input.moveY || 0) * moveSin;
  const wishZ = -(input.moveX || 0) * moveSin + (input.moveY || 0) * moveCos;
  const wishMag = Math.min(1, Math.hypot(wishX, wishZ));
  const nWishX = wishMag > 0.01 ? wishX / wishMag : 0;
  const nWishZ = wishMag > 0.01 ? wishZ / wishMag : 0;

  // Update lock-on anchor target candidate
  const candidate = selectBestAnchor(sim, { x: camFwdX, z: camFwdZ });
  sim.bestAnchorId = candidate ? candidate.id : null;

  // Croak / resonant call (Dodo Duckie nod + wayfinding sightline!)
  if (input.croakPressed && sim.croakCooldown <= 0) {
    sim.croakCooldown = PHYSICS.CROAK_COOLDOWN;
    sim.croakWaveTimer = 1.1;
    sim.croakOrigin.x = sim.pos.x;
    sim.croakOrigin.y = sim.pos.y + 0.8;
    sim.croakOrigin.z = sim.pos.z;
    const nextTarget = findNextWayfinderTarget(sim);
    sim.beaconAnchorId = nextTarget ? nextTarget.id : null;
    sim.beaconTimer = PHYSICS.CROAK_BEACON_DURATION;
    sim.events.push({
      type: 'croak',
      x: sim.pos.x,
      y: sim.pos.y + 0.8,
      z: sim.pos.z,
      beaconAnchorId: sim.beaconAnchorId,
    });
  }

  // Refresh tick stamps
  if (sim.onGround && sim.vel.y >= 0) {
    sim.lastGroundTick = sim.tick;
  }
  if (input.jumpPressed) {
    sim.lastJumpPressTick = sim.tick;
  }

  const coyoteTicks = Math.round(PHYSICS.COYOTE_TIME * PHYSICS.TICK_RATE);
  const bufferTicks = Math.round(PHYSICS.JUMP_BUFFER * PHYSICS.TICK_RATE);
  const wallGraceTicks = 7;

  // ---------------------------------------------------------
  // TONGUE GRAPPLE (Big Hops elastic pull + slingshot release)
  // ---------------------------------------------------------
  if (input.grapplePressed && !sim.grapple.active && sim.grapple.cooldown <= 0 && candidate) {
    sim.grapple.active = true;
    sim.grapple.phase = 'firing';
    sim.grapple.anchorId = candidate.id;
    sim.grapple.target.x = candidate.x;
    sim.grapple.target.y = candidate.y;
    sim.grapple.target.z = candidate.z;
    sim.grapple.timer = 0;
    sim.onGround = false;
    sim.lastGroundTick = NEVER_TICK;
    sim.events.push({
      type: 'grappleFire',
      x: candidate.x,
      y: candidate.y,
      z: candidate.z,
    });
  }

  if (sim.grapple.active) {
    const g = sim.grapple;
    g.timer += dt;

    if (g.phase === 'firing' && g.timer >= PHYSICS.GRAPPLE_FIRE_TIME) {
      g.phase = 'pulling';
      sim.hasDoubleJump = true;
      sim.stamina = Math.min(sim.maxStamina, sim.stamina + 0.6);
      sim.events.push({ type: 'grappleLatch', x: g.target.x, y: g.target.y, z: g.target.z });
    }

    if (input.jumpPressed) {
      // Super-Slingshot out of tongue grapple!
      sim.lastJumpPressTick = NEVER_TICK;
      releaseGrapple(sim, true);
    } else if (input.grappleReleased || (!input.grappleHeld && g.timer > 0.14) || g.timer > PHYSICS.GRAPPLE_MAX_DURATION) {
      releaseGrapple(sim, true);
    } else if (g.phase === 'pulling') {
      const dx = g.target.x - sim.pos.x;
      const dy = g.target.y - (sim.pos.y + 0.9);
      const dz = g.target.z - sim.pos.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist <= PHYSICS.GRAPPLE_MIN_DIST) {
        releaseGrapple(sim, true);
      } else {
        const inv = 1 / dist;
        const targetVx = dx * inv * PHYSICS.GRAPPLE_PULL_SPEED + nWishX * 4.5;
        const targetVy = dy * inv * PHYSICS.GRAPPLE_PULL_SPEED + 3.0;
        const targetVz = dz * inv * PHYSICS.GRAPPLE_PULL_SPEED + nWishZ * 4.5;
        sim.vel.x = moveToward(sim.vel.x, targetVx, PHYSICS.GRAPPLE_REEL_ACCEL * dt);
        sim.vel.y = moveToward(sim.vel.y, targetVy, PHYSICS.GRAPPLE_REEL_ACCEL * dt);
        sim.vel.z = moveToward(sim.vel.z, targetVz, PHYSICS.GRAPPLE_REEL_ACCEL * dt);
        sim.facingYaw = Math.atan2(dx, dz);
      }
    }
  }

  // ---------------------------------------------------------
  // HORIZONTAL MOVEMENT (unless locked right after wall-kick)
  // ---------------------------------------------------------
  if (!sim.grapple.active && sim.wallKickLockTimer <= 0) {
    const accel = sim.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
    const decel = sim.onGround ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
    const targetVx = nWishX * wishMag * PHYSICS.RUN_SPEED;
    const targetVz = nWishZ * wishMag * PHYSICS.RUN_SPEED;

    const reversing = sim.vel.x * targetVx + sim.vel.z * targetVz < 0;
    const rate = wishMag > 0.05 ? accel * (reversing ? PHYSICS.TURN_BOOST : 1) : decel;

    sim.vel.x = moveToward(sim.vel.x, targetVx, rate * dt);
    sim.vel.z = moveToward(sim.vel.z, targetVz, rate * dt);

    if (wishMag > 0.1) {
      const targetYaw = Math.atan2(nWishX, nWishZ);
      let diff = targetYaw - sim.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      sim.facingYaw += diff * (1 - Math.exp(-14 * dt));
    }
  }

  // ---------------------------------------------------------
  // JUMP / COYOTE / BUFFER / WALL-KICK / DOUBLE-HOP
  // ---------------------------------------------------------
  if (!sim.grapple.active) {
    const wantJump = sim.tick - sim.lastJumpPressTick <= bufferTicks;
    const canCoyote = sim.tick - sim.lastGroundTick <= coyoteTicks;
    const canWallKick = !sim.onGround && sim.tick - sim.lastWallTick <= wallGraceTicks;

    if (wantJump && canCoyote) {
      sim.vel.y = PHYSICS.JUMP_VELOCITY;
      if (!input.jumpHeld) sim.vel.y *= PHYSICS.JUMP_CUT; // buffered tap-hop!
      sim.onGround = false;
      sim.lastGroundTick = NEVER_TICK;
      sim.lastJumpPressTick = NEVER_TICK;
      sim.events.push({ type: 'jump', x: sim.pos.x, y: sim.pos.y, z: sim.pos.z });
    } else if (wantJump && canWallKick) {
      sim.vel.y = PHYSICS.WALL_KICK_UP;
      sim.vel.x = sim.wallNormal.x * PHYSICS.WALL_KICK_OUT;
      sim.vel.z = sim.wallNormal.z * PHYSICS.WALL_KICK_OUT;
      sim.facingYaw = Math.atan2(sim.wallNormal.x, sim.wallNormal.z);
      sim.wallKickLockTimer = PHYSICS.WALL_KICK_LOCK;
      sim.lastWallTick = NEVER_TICK;
      sim.lastJumpPressTick = NEVER_TICK;
      sim.hasDoubleJump = true;
      sim.events.push({ type: 'wallKick', x: sim.pos.x, y: sim.pos.y + 0.5, z: sim.pos.z });
    } else if (
      input.jumpPressed &&
      !sim.onGround &&
      sim.hasDoubleJump &&
      !(sim.vel.y < 0 && sim.pos.y - sim.shadowY <= 1.25)
    ) {
      sim.vel.y = PHYSICS.DOUBLE_JUMP_VELOCITY;
      sim.hasDoubleJump = false;
      sim.lastJumpPressTick = NEVER_TICK;
      sim.events.push({ type: 'doubleJump', x: sim.pos.x, y: sim.pos.y + 0.2, z: sim.pos.z });
    } else if (input.jumpReleased && sim.vel.y > 0) {
      sim.vel.y *= PHYSICS.JUMP_CUT;
    }

    // Gravity with fall multiplier & apex hang
    let g = sim.vel.y > 0 ? PHYSICS.RISE_GRAVITY : PHYSICS.FALL_GRAVITY;
    if (input.jumpHeld && Math.abs(sim.vel.y) < PHYSICS.APEX_THRESHOLD) {
      g *= PHYSICS.APEX_HANG;
    }
    sim.vel.y = Math.max(sim.vel.y - g * dt, -PHYSICS.MAX_FALL_SPEED);
  }

  clampSpeed(sim);

  // Integrate & resolve collisions (swept top plane prevents tunneling)
  const prevY = sim.pos.y;
  sim.pos.x += sim.vel.x * dt;
  sim.pos.y += sim.vel.y * dt;
  sim.pos.z += sim.vel.z * dt;

  const { touchingWall } = resolveCollisions(sim, prevY, dt);

  // Cairn wall slide / scramble grip (drains stamina!)
  sim.isWallSliding = false;
  if (touchingWall && !sim.onGround && !sim.grapple.active && sim.stamina > 0) {
    const pushingTowardWall =
      nWishX * -sim.wallNormal.x + nWishZ * -sim.wallNormal.z > 0.35;
    if (pushingTowardWall) {
      sim.isWallSliding = true;
      if (sim.vel.y < 1.5 && wishMag > 0.2) {
        sim.vel.y = moveToward(sim.vel.y, PHYSICS.WALL_CLIMB_SPEED * 0.72, 26 * dt);
        sim.stamina = Math.max(0, sim.stamina - dt);
      } else {
        sim.vel.y = Math.max(sim.vel.y, -PHYSICS.WALL_SLIDE_MAX_SPEED);
        sim.stamina = Math.max(0, sim.stamina - dt * PHYSICS.STAMINA_SLIDE_COST);
      }
    } else if (sim.vel.y < 0) {
      sim.isWallSliding = true;
      sim.vel.y = Math.max(sim.vel.y, -PHYSICS.WALL_SLIDE_MAX_SPEED);
      sim.stamina = Math.max(0, sim.stamina - dt * PHYSICS.STAMINA_SLIDE_COST);
    }
  }

  // Track max altitude
  if (sim.pos.y > sim.maxAltitude) sim.maxAltitude = sim.pos.y;

  // Bounce mushrooms
  for (const m of sim.mushrooms) {
    const distXZ = Math.hypot(sim.pos.x - m.x, sim.pos.z - m.z);
    if (distXZ <= m.radius + PHYSICS.PLAYER_RADIUS * 0.6 && sim.pos.y >= m.y - 0.8 && sim.pos.y <= m.y + 1.1 && sim.vel.y <= 4) {
      sim.pos.y = m.y + 0.6;
      sim.vel.y = m.boost || PHYSICS.BOUNCE_VELOCITY;
      sim.onGround = false;
      sim.hasDoubleJump = true;
      sim.stamina = sim.maxStamina;
      sim.events.push({ type: 'bounce', x: m.x, y: m.y, z: m.z });
    }
  }

  // Sun-Firefly pickups
  for (const f of sim.fireflies) {
    if (f.collected) continue;
    const d = Math.hypot(sim.pos.x - f.x, sim.pos.y + 0.8 - f.y, sim.pos.z - f.z);
    if (d <= 1.95) {
      f.collected = true;
      sim.firefliesCollected += 1;
      if (sim.tick - sim._lastFireflyComboTick < 360) {
        sim._fireflyCombo += 1;
      } else {
        sim._fireflyCombo = 0;
      }
      sim._lastFireflyComboTick = sim.tick;
      sim.events.push({
        type: 'firefly',
        x: f.x,
        y: f.y,
        z: f.z,
        count: sim.firefliesCollected,
        total: sim.fireflies.length,
        combo: sim._fireflyCombo,
      });
    }
  }

  // Piton checkpoints
  for (const cp of sim.checkpoints) {
    if (cp.activated) continue;
    const d = Math.hypot(sim.pos.x - cp.x, sim.pos.y - cp.y, sim.pos.z - cp.z);
    if (d <= 3.2) {
      cp.activated = true;
      sim.activeCheckpoint = { x: cp.x, y: cp.y, z: cp.z, label: cp.label };
      sim.stamina = sim.maxStamina;
      sim.events.push({ type: 'checkpoint', x: cp.x, y: cp.y, z: cp.z, label: cp.label });
    }
  }

  // Golden Cairn Summit victory
  const s = sim.level.summit;
  if (!sim.summitReached && Math.hypot(sim.pos.x - s.x, sim.pos.z - s.z) <= s.radius && Math.abs(sim.pos.y - s.y) <= 4.5) {
    sim.summitReached = true;
    sim.events.push({
      type: 'summit',
      x: s.x,
      y: s.y + 1.5,
      z: s.z,
      timeSec: sim.runTime,
      fireflies: sim.firefliesCollected,
      totalFireflies: sim.fireflies.length,
    });
  }

  // Gentle cloud-sea rescue back to active piton checkpoint
  if (sim.pos.y < sim.activeCheckpoint.y - PHYSICS.FALL_RESPAWN_DROP) {
    respawnAtCheckpoint(sim);
  }

  return sim.events;
}

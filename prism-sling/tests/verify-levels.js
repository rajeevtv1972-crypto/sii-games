'use strict';

const CONFIG = require('../js/config.js');
const Physics = require('../js/physics.js');
const LEVELS = require('../js/levels.js');

/**
 * Verifies every level is solvable by simulating angular/power shot sweeps
 * using the exact live physics engine. Also outputs optimal single-shot
 * or first-shot hint vectors!
 */
function runShot(state, angleRad, powerRatio, maxSec = 7.5) {
  const pull = CONFIG.MIN_PULL + (CONFIG.MAX_PULL - CONFIG.MIN_PULL) * powerRatio;
  const speed = Math.max(CONFIG.MIN_LAUNCH_SPEED, pull * CONFIG.LAUNCH_SPEED_SCALE);
  state.orbs = [Physics.createOrb(state.launcher.x, state.launcher.y, Math.cos(angleRad) * speed, Math.sin(angleRad) * speed)];
  state.flightTime = 0;

  const steps = Math.floor(maxSec / CONFIG.FIXED_DT);
  for (let i = 0; i < steps; i++) {
    Physics.stepState(state, CONFIG.FIXED_DT, false);
    if (Physics.countRemainingPrisms(state) === 0) return true;
    if (Physics.getAliveOrbCount(state) === 0) return false;
    if (state.flightTime > 0.45 && Physics.getMaxOrbSpeed(state) < CONFIG.SETTLE_SPEED) return false;
  }
  return Physics.countRemainingPrisms(state) === 0;
}

function findBestFirstShot(level) {
  const total = level.prisms.length;
  let best = { cleared: -1, angleDeg: 0, power: 1.0, win: false };

  for (let deg = -88; deg <= 88; deg += 4) {
    for (let p = 0.45; p <= 1.001; p += 0.11) {
      const state = Physics.cloneLevelState(level);
      const win = runShot(state, (deg * Math.PI) / 180, Math.min(1, p), 6.5);
      const cleared = total - Physics.countRemainingPrisms(state);
      if (win && (!best.win || p < best.power)) {
        best = { cleared, angleDeg: deg, power: Number(Math.min(1, p).toFixed(2)), win: true };
      } else if (!best.win && cleared > best.cleared) {
        best = { cleared, angleDeg: deg, power: Number(Math.min(1, p).toFixed(2)), win: false };
      }
    }
  }
  return best;
}

function canSolveMultiShot(level, maxShots) {
  const first = findBestFirstShot(level);
  if (first.win) return { solvable: true, shotsUsed: 1, firstShot: first };

  // Greedy multi-shot simulation using remaining shots
  let state = Physics.cloneLevelState(level);
  // Apply best first shot
  runShot(state, (first.angleDeg * Math.PI) / 180, first.power, 6.5);

  for (let s = 2; s <= maxShots; s++) {
    if (Physics.countRemainingPrisms(state) === 0) {
      return { solvable: true, shotsUsed: s - 1, firstShot: first };
    }
    let bestRem = Physics.countRemainingPrisms(state);
    let bestNext = null;
    for (let deg = -88; deg <= 88; deg += 6) {
      for (let p = 0.55; p <= 1.001; p += 0.15) {
        const clone = JSON.parse(JSON.stringify(state));
        runShot(clone, (deg * Math.PI) / 180, Math.min(1, p), 6.0);
        const rem = Physics.countRemainingPrisms(clone);
        if (rem < bestRem) {
          bestRem = rem;
          bestNext = clone;
          if (rem === 0) break;
        }
      }
      if (bestRem === 0) break;
    }
    if (!bestNext) break;
    state = bestNext;
    if (Physics.countRemainingPrisms(state) === 0) {
      return { solvable: true, shotsUsed: s, firstShot: first };
    }
  }

  return {
    solvable: Physics.countRemainingPrisms(state) === 0,
    remaining: Physics.countRemainingPrisms(state),
    shotsUsed: maxShots,
    firstShot: first,
  };
}

let passed = 0;
const report = [];
for (const lvl of LEVELS) {
  const res = canSolveMultiShot(lvl, lvl.shots);
  const status = res.solvable ? 'PASS' : 'FAIL';
  if (res.solvable) passed++;
  console.log(
    `[${status}] L${String(lvl.id).padStart(2, '0')} ${lvl.name.padEnd(18)} | prisms=${lvl.prisms.length} shots=${lvl.shots} | used=${res.shotsUsed}${res.remaining ? ` rem=${res.remaining}` : ''} | hint=${res.firstShot.angleDeg}° @${res.firstShot.power} (1st clears ${res.firstShot.cleared})`
  );
  report.push({ id: lvl.id, angleDeg: res.firstShot.angleDeg, power: res.firstShot.power });
}

console.log(`\nSummary: ${passed}/${LEVELS.length} levels verified solvable within shot limit.`);
if (passed !== LEVELS.length) process.exitCode = 1;

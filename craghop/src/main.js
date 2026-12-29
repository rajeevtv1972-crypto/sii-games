/**
 * CRAGHOP main orchestrator (per threejs-scene-setup, threejs-materials-lighting,
 * camera-systems, game-feel, and performance-optimization skills).
 *
 * - WebGLRenderer + PCFShadowMap + ACESFilmicToneMapping + pixel ratio cap 1.5
 * - THREE.Timer (no deprecated Clock), update() with NO args, clamped dt <= 0.1
 * - Fixed-60Hz simulation accumulator + render interpolation between prevPos & pos
 * - Frame-rate independent exponential camera follow + additive decaying trauma^2 shake
 * - Overlapping-safe hit-stop using real time
 * - Clean WebGL context loss/restore support
 */

import * as THREE from 'three';
import { CAMERA, PHYSICS } from './config.js?v=3';
import { CameraMotion } from './camera-motion.js';
import { formatKeyLabel, InputManager } from './input.js?v=2';
import { loadSave, writeSave } from './save.js?v=3';
import { createSummitSpireLevel } from './level.js';
import { generateSeededSpire } from './procgen.js';
import { todaySeedString } from './rng.js';
import { createSimulation, resetSimulation, respawnAtCheckpoint, stepSimulation } from './physics.js?v=2';
import { createProceduralMaterials } from './textures.js?v=3';
import { createCinematicPass } from './cinematic.js';
import { createCloudSeaMaterial, createSkyDomeMaterial } from './shaders.js?v=3';
import { buildLevelWorld } from './worldBuilder.js?v=3';
import { AudioEngine } from './audio.js';
import { GameUI } from './ui.js?v=3';

const canvas = document.getElementById('game-canvas');

// ------------------------------------------------------------------
// 1. Renderer, Scene, Camera, Lighting Rig
// ------------------------------------------------------------------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  renderer = null;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x90ccd3);
scene.fog = new THREE.FogExp2(0xeadbc5, 0.0062);

const camera = new THREE.PerspectiveCamera(
  CAMERA.FOV,
  window.innerWidth / window.innerHeight,
  CAMERA.NEAR,
  CAMERA.FAR
);

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft since Three.js r182
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
}

// Sky Dome + Animated Cloud-Sea shaders
const skyMat = createSkyDomeMaterial();
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat);
scene.add(skyDome);

const cloudSeaMat = createCloudSeaMaterial();
const cloudSea = new THREE.Mesh(new THREE.PlaneGeometry(460, 460, 44, 44), cloudSeaMat);
cloudSea.rotation.x = -Math.PI / 2;
cloudSea.position.y = -18;
scene.add(cloudSea);

// Sunlit PBR Lighting Rig (Hemisphere fill + Shadow-casting Directional sun)
const hemi = new THREE.HemisphereLight(0xd7f1ff, 0x7a6a52, 1.15);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
sun.position.set(24, 38, 22);
sun.castShadow = true;
const mobileGraphics = matchMedia("(pointer: coarse)").matches || Math.min(innerWidth,innerHeight)<600;
sun.shadow.mapSize.set(mobileGraphics ? 1024 : 2048, mobileGraphics ? 1024 : 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
const sc = sun.shadow.camera;
sc.near = 1;
sc.far = 110;
sc.left = -28;
sc.right = 28;
sc.top = 28;
sc.bottom = -28;
scene.add(sun);
scene.add(sun.target);

// Subtle warm back rim light for crisp frog silhouette
const rim = new THREE.DirectionalLight(0xffcf99, 0.65);
rim.position.set(-20, 12, -24);
scene.add(rim);
const lanternFill=new THREE.PointLight(0xffd095, 7, 8, 2);
scene.add(lanternFill);
const daySun=new THREE.Color(0xfff2dd), duskSun=new THREE.Color(0xffb087);
const daySky=new THREE.Color(0xd7f1ff), duskSky=new THREE.Color(0xa7b2f2);

// ------------------------------------------------------------------
// 2. Save, Audio, Input, Assets, UI
// ------------------------------------------------------------------
const loaded = loadSave();
const saveState = loaded.data;
const cinematicPass=createCinematicPass(renderer);
let previousCinematic=null;
function applyGraphicsSettings(){
  if(!renderer || previousCinematic===saveState.accessibility.cinematicGraphics)return;
  previousCinematic=saveState.accessibility.cinematicGraphics;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, previousCinematic && !mobileGraphics ? 1.5 : 1.15));
  renderer.setSize(innerWidth,innerHeight);
  cinematicPass?.resize();
  lanternFill.visible=previousCinematic;
  skyMat.uniforms.uCinematic.value=cinematicPass && previousCinematic ? 1 : 0;
  cloudSeaMat.uniforms.uCinematic.value=skyMat.uniforms.uCinematic.value;
}
applyGraphicsSettings();
let activeSeed = todaySeedString();

const audio = new AudioEngine(saveState.audio);
const assets = createProceduralMaterials();

let currentLevel = null;
let sim = null;
let world = null;

// Camera & Game-Feel state
let camYaw = 0;
const cameraMotion = new CameraMotion();
let cameraArm = CAMERA.DEFAULT_DIST;
const cameraPivot = new THREE.Vector3();
const cameraDirection = new THREE.Vector3();
const cameraRay = new THREE.Raycaster();
const cameraHits = [];
const fadedObstacles = new Map();
const blockedObstacles = new Set();
let camPitch = CAMERA.DEFAULT_PITCH;
const camFocus = new THREE.Vector3(0, 2, 0);
const camPos = new THREE.Vector3(0, 8, 16);
let trauma = 0;
let shakeTime = 0;
let timeScale = 1.0;
let hitStopId = 0;
let accumulator = 0;
const pendingEdges = {
  jumpPressed: false, jumpReleased: false,
  grapplePressed: false, grappleReleased: false,
  croakPressed: false, respawnPressed: false,
};
function clearPendingEdges() {
  for (const key of Object.keys(pendingEdges)) pendingEdges[key] = false;
}
let titleOrbitAngle = 0;
let summitPetalTimer = 0;
const tmpVec = new THREE.Vector3();
const tmpStart = new THREE.Vector3();
const tmpEnd = new THREE.Vector3();

function triggerHitStop(durationSec = 0.055, slow = 0.08) {
  if (saveState.accessibility.reduceMotion) return;
  hitStopId += 1;
  const myId = hitStopId;
  timeScale = slow;
  window.setTimeout(() => {
    if (myId === hitStopId) timeScale = 1.0;
  }, durationSec * 1000);
}

function addTrauma(amount) {
  trauma = Math.min(1, trauma + amount);
}

function persistSave() {
  writeSave(saveState);
}

const input = new InputManager(saveState.bindings, (device) => {
  ui.updateDeviceHints(device, saveState.bindings);
});

const ui = new GameUI({
  onScreenChange(screen) {
    if (screen !== 'playing') {
      input.clearAll();
      cameraMotion.reset(camYaw);
      accumulator = 0;
      clearPendingEdges();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
  },
  onUiClick() {
    audio.unlock();
    audio.playUiClick();
  },
  onStartSpire() {
    audio.unlock();
    loadLevel(createSummitSpireLevel());
    ui.setStack(['playing']);
  },
  onStartDaily() {
    audio.unlock();
    activeSeed = todaySeedString();
    loadLevel(generateSeededSpire(activeSeed));
    ui.setStack(['playing']);
    ui.showToast(`Daily Spire · ${activeSeed}`);
  },
  onStartSeed(seed) {
    audio.unlock();
    activeSeed = seed;
    loadLevel(generateSeededSpire(seed));
    ui.setStack(['playing']);
    ui.showToast(`Seeded Spire · ${seed}`);
  },
  onRestart() {
    audio.unlock();
    summitPetalTimer = 0;
    resetSimulation(sim);
    snapCameraToPlayer();
    resetWorldVisuals();
  },
  onRespawn() {
    audio.unlock();
    respawnAtCheckpoint(sim);
    snapCameraToPlayer();
  },
  onToggleMute() {
    saveState.audio.muted = !saveState.audio.muted;
    audio.applySettings(saveState.audio);
    ui.syncMuteIcon(saveState.audio.muted);
    persistSave();
  },
  onSettingsChange(partial) {
    Object.assign(saveState.audio, partial.audio);
    Object.assign(saveState.accessibility, partial.accessibility);
    applyGraphicsSettings();
    audio.applySettings(saveState.audio);
    persistSave();
  },
  getBindings() {
    return saveState.bindings;
  },
  onBindingsUpdated(nextBindings) {
    saveState.bindings = { ...nextBindings };
    input.setBindings(saveState.bindings);
    ui.updateDeviceHints(input.activeDevice, saveState.bindings);
    persistSave();
  },
  onStartRebind(cb) {
    input.listenForRebind(cb);
  },
  onCancelRebind() {
    input.cancelRebind();
  },
  onTouchMove(x, y) {
    audio.unlock();
    input.setVirtualMove(x, y);
  },
  onTouchAction(action, pressed) {
    audio.unlock();
    input.setVirtualAction(action, pressed);
  },
});

if (!renderer) {
  ui.showError();
}

input.attach(window, canvas);
const pauseForInterruption = () => {
  if (ui.topScreen === 'playing') ui.pushScreen('pause');
};
window.addEventListener('blur', pauseForInterruption);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseForInterruption();
});

ui.populateSettings(saveState, activeSeed);
ui.updateTitleBest(saveState);
ui.updateDeviceHints(input.activeDevice, saveState.bindings);

// Expose for Playwright smoke & lighting checks (per threejs-scene-setup skill)
Object.assign(window, {
  renderer,
  scene,
  craghopDebug: () => ({
    screen: ui.topScreen,
    mode: currentLevel?.mode,
    altitude: sim ? Number(sim.pos.y.toFixed(2)) : 0,
    pos: sim ? { ...sim.pos } : null,
    onGround: sim?.onGround,
    fireflies: sim?.firefliesCollected,
    bestAnchorId: sim?.bestAnchorId,
    grappleActive: !!sim?.grapple.active,
    grapplePhase: sim?.grapple.phase,
    runTime: sim?.runTime,
    summitReached: sim?.summitReached,
    graphics: { cinematic: saveState.accessibility.cinematicGraphics, postPass: !!cinematicPass && saveState.accessibility.cinematicGraphics, fov:camera.fov, sunlight:sun.intensity, lantern:lanternFill.intensity },
    camera: { yaw: camYaw, arm: cameraArm, faded: fadedObstacles.size, position: camera.position.toArray(), focus: camFocus.toArray(), pitch: camPitch },
  }),
});

function snapCameraToPlayer() {
  cameraMotion.reset(sim.runTime > 0 ? sim.facingYaw + Math.PI : sim.level.spawn.yaw || 0);
  camYaw = cameraMotion.yaw;
  cameraArm = CAMERA.DEFAULT_DIST;
  camPitch = CAMERA.DEFAULT_PITCH;
  camFocus.set(sim.pos.x, sim.pos.y + CAMERA.TARGET_HEIGHT, sim.pos.z);
  const cx = camFocus.x + Math.sin(camYaw) * Math.cos(camPitch) * CAMERA.DEFAULT_DIST;
  const cy = camFocus.y + Math.sin(camPitch) * CAMERA.DEFAULT_DIST;
  const cz = camFocus.z + Math.cos(camYaw) * Math.cos(camPitch) * CAMERA.DEFAULT_DIST;
  camPos.set(cx, cy, cz);
  camera.position.copy(camPos);
  camera.lookAt(camFocus);
}

function resetWorldVisuals() {
  if (!world || !sim) return;
  for (const cp of sim.checkpoints) {
    const m = world.checkpointMeshes.get(cp.id);
    if (!m) continue;
    m.flag.position.y = cp.activated ? 1.6 : 0.65;
    m.flagMat.color.setHex(cp.activated ? 0xffe07a : 0x7a8a94);
    m.flagMat.emissive.setHex(cp.activated ? 0xd98f18 : 0x000000);
    m.flagMat.emissiveIntensity = cp.activated ? 0.55 : 0;
  }
  for (const f of sim.fireflies) {
    const m = world.fireflyMeshes.get(f.id);
    if (m) m.group.visible = !f.collected;
  }
}

function loadLevel(level) {
  clearCameraFades();
  if (world) world.dispose();
  summitPetalTimer = 0;
  trauma = 0;
  timeScale = 1.0;
  currentLevel = level;
  sim = createSimulation(level);
  world = buildLevelWorld(scene, level, assets);
  ui.updateModeLabel(level.name);
  resetWorldVisuals();
  snapCameraToPlayer();
}

// Start with sunlit Summit Spire live behind the title screen!
loadLevel(createSummitSpireLevel());

// ------------------------------------------------------------------
// 3. Discrete Event Handler (Audio + Particles + Squash + Hit-stop)
// ------------------------------------------------------------------
function handleSimEvent(ev) {
  const pip = world.pip;
  switch (ev.type) {
    case 'jump':
      audio.playJump();
      pip.scaleVec.set(0.76, 1.32, 0.76);
      world.particles.emit(ev.x, ev.y + 0.1, ev.z, 0xf2f0e4, 6, 3.2, 0.4, 0.9, 6);
      break;
    case 'doubleJump':
      audio.playDoubleJump();
      pip.scaleVec.set(0.72, 1.36, 0.72);
      world.particles.emit(ev.x, ev.y, ev.z, 0xfff5d4, 10, 4.4, 0.45, 0.85, 2);
      break;
    case 'land':
      audio.playLand(ev.speed, ev.kind);
      pip.scaleVec.set(1.28, 0.72, 1.28);
      addTrauma(Math.min(0.28, ev.speed * 0.012));
      world.particles.emit(ev.x, ev.y + 0.1, ev.z, ev.kind === 'grass' ? 0x9cd47d : 0xe3d6c0, 7, 3.5, 0.42, 0.8, 8);
      break;
    case 'grappleFire':
      audio.playGrappleFire();
      pip.scaleVec.set(0.84, 1.2, 0.84);
      break;
    case 'grappleLatch':
      audio.playGrappleLatch();
      addTrauma(0.2);
      triggerHitStop(0.032, 0.12);
      world.particles.emit(ev.x, ev.y, ev.z, 0xffe48a, 10, 5.2, 0.4, 0.8, 4);
      break;
    case 'slingshot':
      audio.playSlingshot();
      pip.scaleVec.set(0.7, 1.4, 0.7);
      addTrauma(0.24);
      world.particles.emit(ev.x, ev.y, ev.z, 0xff9ec2, 10, 5.5, 0.45, 0.9, 3);
      break;
    case 'wallKick':
      audio.playWallKick();
      pip.scaleVec.set(0.8, 1.28, 0.8);
      addTrauma(0.14);
      world.particles.emit(ev.x, ev.y, ev.z, 0xe8dcc6, 6, 3.6, 0.35, 0.7, 8);
      break;
    case 'bounce':
      audio.playBounce();
      pip.scaleVec.set(0.68, 1.45, 0.68);
      addTrauma(0.32);
      triggerHitStop(0.045, 0.08);
      world.particles.emit(ev.x, ev.y + 0.4, ev.z, 0xff9eb0, 14, 6.2, 0.55, 1.0, 5);
      for (const [id, m] of world.mushroomMeshes) {
        if (Math.hypot(sim.pos.x - ev.x, sim.pos.z - ev.z) < 4) {
          if (sim.mushrooms.find((x) => x.id === id && Math.hypot(x.x - ev.x, x.z - ev.z) < 0.5)) {
            m.bounceScale = 1.0;
          }
        }
      }
      break;
    case 'croak':
      audio.playCroak();
      pip.scaleVec.set(1.36, 0.86, 1.3);
      world.croakRing.visible = true;
      world.croakRing.position.set(ev.x, ev.y, ev.z);
      world.particles.emit(ev.x, ev.y + 0.3, ev.z, 0xffe48a, 5, 2.5, 0.45, 0.7, -1);
      break;
    case 'firefly': {
      audio.playFirefly(ev.combo);
      addTrauma(0.15);
      world.particles.emit(ev.x, ev.y, ev.z, 0xffe478, 14, 5.4, 0.6, 0.95, 1.5);
      ui.announce(`Sun-Firefly collected: ${ev.count} of ${ev.total}`);
      break;
    }
    case 'checkpoint': {
      audio.playCheckpoint();
      addTrauma(0.22);
      world.particles.emit(ev.x, ev.y + 1.2, ev.z, 0xffe07a, 18, 6.0, 0.75, 1.0, 5);
      const cp = sim.checkpoints.find((c) => c.label === ev.label);
      if (cp) {
        const m = world.checkpointMeshes.get(cp.id);
        if (m) {
          m.flag.position.y = 1.6;
          m.flagMat.color.setHex(0xffe07a);
          m.flagMat.emissive.setHex(0xd98f18);
          m.flagMat.emissiveIntensity = 0.65;
        }
      }
      ui.showToast(`Piton set · ${ev.label}`);
      break;
    }
    case 'shaleCrack':
      audio.playShaleCrack();
      world.particles.emit(ev.x, ev.y, ev.z, 0x998784, 5, 2.8, 0.45, 0.8, 14);
      break;
    case 'shaleFall':
      world.particles.emit(ev.x, ev.y, ev.z, 0x736362, 16, 4.8, 0.75, 1.1, 18);
      break;
    case 'fallRespawn':
      snapCameraToPlayer();
      ui.showToast(`Back to ${sim.activeCheckpoint.label}`, 1500);
      break;
    case 'summit': {
      audio.playSummitFanfare();
      addTrauma(0.45);
      summitPetalTimer = 4.0;
      world.particles.emit(ev.x, ev.y + 1.2, ev.z, 0xffe07a, 34, 9.5, 1.6, 1.25, 4);
      world.particles.emit(ev.x, ev.y + 1.2, ev.z, 0xff8ea4, 24, 8.0, 1.4, 1.0, 3);

      let bestTime = null;
      if (currentLevel.mode === 'spire') {
        if (saveState.bestSpireTimeSec === null || ev.timeSec < saveState.bestSpireTimeSec) {
          saveState.bestSpireTimeSec = Number(ev.timeSec.toFixed(2));
        }
        saveState.bestSpireFireflies = Math.max(saveState.bestSpireFireflies, ev.fireflies);
        saveState.totalSummits += 1;
        bestTime = saveState.bestSpireTimeSec;
      } else {
        const seed = currentLevel.seed;
        const prev = saveState.dailyRecords[seed];
        if (!prev || ev.timeSec < prev.timeSec) {
          saveState.dailyRecords[seed] = {
            timeSec: Number(ev.timeSec.toFixed(2)),
            fireflies: ev.fireflies,
          };
        }
        bestTime = saveState.dailyRecords[seed].timeSec;
      }
      persistSave();
      ui.updateTitleBest(saveState);
      ui.showVictory({
        timeSec: ev.timeSec,
        fireflies: ev.fireflies,
        totalFireflies: ev.totalFireflies,
        bestTimeSec: bestTime,
      });
      break;
    }
    default:
      break;
  }
}

// ------------------------------------------------------------------
// 4. Resize & Context Loss Handling
// ------------------------------------------------------------------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(window.innerWidth, window.innerHeight);
  cinematicPass?.resize();
});

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
});

// ------------------------------------------------------------------
// 5. Render Loop using THREE.Timer (exact r187 pattern!)
// ------------------------------------------------------------------
const timer = new THREE.Timer();
timer.connect(document);

const fogBaseColor = new THREE.Color(0xeadbc5);
const fogSummitColor = new THREE.Color(0xe6a58e);

function updateVisuals(realDt, gameDt, alpha) {
  const t = timer.getElapsed();
  const goalH = currentLevel.summit.height;
  const altProgress = Math.max(0, Math.min(1, sim.pos.y / goalH));

  // Sky Dome, Cloud-Sea & Fog smoothly evolve from sunlit cyan to coral-violet twilight!
  skyMat.uniforms.uTime.value = t;
  skyMat.uniforms.uProgress.value = altProgress;
  cloudSeaMat.uniforms.uTime.value = t;
  cloudSeaMat.uniforms.uProgress.value = altProgress;
  scene.fog.color.lerpColors(fogBaseColor, fogSummitColor, altProgress);
  audio.setAltitudeProgress(altProgress);

  // Interpolate Pip's visual position between previous and current physics ticks
  const ix = sim.prevPos.x + (sim.pos.x - sim.prevPos.x) * alpha;
  const iy = sim.prevPos.y + (sim.pos.y - sim.prevPos.y) * alpha;
  const iz = sim.prevPos.z + (sim.pos.z - sim.prevPos.z) * alpha;

  const pip = world.pip;
  pip.root.position.set(ix, iy, iz);
  pip.root.rotation.y = sim.facingYaw;

  // Recover squash-and-stretch smoothly back to (1, 1, 1)
  pip.scaleVec.lerp(pip.targetScale, 1 - Math.exp(-14 * realDt));
  pip.squash.scale.copy(pip.scaleVec);

  // Expressive limb / scarf / blink animation
  const hSpeed = Math.hypot(sim.vel.x, sim.vel.z);
  const runCycle = t * 14;
  if (sim.onGround && hSpeed > 0.6) {
    pip.leftFoot.rotation.x = Math.sin(runCycle) * 0.65;
    pip.rightFoot.rotation.x = -Math.sin(runCycle) * 0.65;
    pip.leftArm.rotation.x = -Math.sin(runCycle) * 0.45;
    pip.rightArm.rotation.x = Math.sin(runCycle) * 0.45;
    pip.squash.position.y = Math.abs(Math.sin(runCycle)) * 0.11;
  } else if (!sim.onGround) {
    pip.leftFoot.rotation.x = 0.55;
    pip.rightFoot.rotation.x = 0.4;
    pip.leftArm.rotation.x = -0.85;
    pip.rightArm.rotation.x = -0.85;
    pip.squash.position.y = 0;
  } else {
    pip.leftFoot.rotation.x = 0;
    pip.rightFoot.rotation.x = 0;
    pip.leftArm.rotation.x = 0;
    pip.rightArm.rotation.x = 0;
    pip.squash.position.y = Math.sin(t * 2.6) * 0.04; // calm idle breath
  }

  // Fluttering scarf reacts to velocity!
  pip.scarfTailPivot.rotation.x = 0.18 + Math.min(0.65, hSpeed * 0.05) + Math.sin(t * 9) * 0.08;
  pip.scarfTailPivot.rotation.z = Math.sin(t * 6.5) * (0.06 + hSpeed * 0.015);

  // Diegetic stamina lantern dims & shifts coral when grip is low
  const stamRatio = sim.stamina / sim.maxStamina;
  if (stamRatio < 0.35) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 16);
    pip.lanternMat.color.setHex(0xff7d73);
    pip.lanternMat.emissive.setHex(0xf44336);
    pip.lanternMat.emissiveIntensity = saveState.accessibility.reduceFlashing ? 0.9 : 0.7 + pulse * 1.1;
  } else {
    pip.lanternMat.color.setHex(0xffeb9e);
    pip.lanternMat.emissive.setHex(0xffb838);
    pip.lanternMat.emissiveIntensity = 0.6 + stamRatio * 0.85;
  }

  // Periodic blinking eyes
  pip.blinkTimer -= realDt;
  if (pip.blinkTimer <= 0) pip.blinkTimer = 2.6 + Math.random() * 2.2;
  const blinkScale = pip.blinkTimer < 0.13 ? 0.15 : 1.0;
  pip.leftEye.scale.y = blinkScale;
  pip.rightEye.scale.y = blinkScale;

  // Ground drop-shadow ring (razor-sharp 3D jump readability!)
  const distToShadow = Math.max(0, iy - sim.shadowY);
  pip.dropShadow.visible = distToShadow < 18 && sim.shadowY > -70;
  pip.dropShadow.position.set(ix, sim.shadowY + 0.04, iz);
  const sScale = Math.max(0.45, 1.0 - distToShadow * 0.045);
  pip.dropShadow.scale.setScalar(sScale);
  pip.dropShadow.material.opacity = Math.max(0.18, 0.72 - distToShadow * 0.04);

  // Update platforms (moving barges + crumbling shale wobble!)
  for (const p of sim.platforms) {
    const entry = world.platformMeshes.get(p.id);
    if (!entry) continue;
    entry.group.visible = !(p.kind === 'shale' && p.shaleState === 'gone');
    let jx = 0;
    let jz = 0;
    if (p.kind === 'shale' && p.shaleState === 'shaking') {
      jx = Math.sin(t * 48) * 0.12;
      jz = Math.cos(t * 53) * 0.12;
    }
    entry.group.position.set(p.curX + jx, p.curY, p.curZ + jz);
  }

  // Bounce mushrooms spring pop
  for (const [, m] of world.mushroomMeshes) {
    if (m.bounceScale > 0) {
      m.bounceScale = Math.max(0, m.bounceScale - realDt * 4.5);
      const wave = Math.sin(m.bounceScale * Math.PI * 3) * m.bounceScale * 0.25;
      m.group.scale.set(1 - wave, 1 + wave * 1.4, 1 - wave);
    } else {
      m.group.scale.set(1, 1, 1);
    }
  }

  // Grapple anchors hover & highlight active target + Croak beacon
  for (const anc of sim.anchors) {
    const entry = world.anchorMeshes.get(anc.id);
    if (!entry) continue;
    const isBest = anc.id === sim.bestAnchorId;
    const isBeacon = sim.beaconTimer > 0 && anc.id === sim.beaconAnchorId;
    entry.group.position.y = entry.baseY + Math.sin(t * 2.2 + anc.x) * 0.22;
    entry.ring.rotation.y += realDt * (isBest || isBeacon ? 2.6 : 0.9);
    entry.ring.rotation.x = Math.sin(t * 1.4 + anc.z) * 0.25;
    entry.haloMat.uniforms.uIntensity.value = isBeacon ? 1.45 : isBest ? 1.15 : 0.55;
  }

  // Banners flutter gently in alpine breeze
  for (const b of world.banners) {
    b.mesh.rotation.y = Math.sin(t * 3.8 + b.phase) * 0.24;
  }

  // Fireflies gently bob & spin
  for (const f of sim.fireflies) {
    const entry = world.fireflyMeshes.get(f.id);
    if (!entry) continue;
    entry.group.visible = !f.collected;
    if (!f.collected) {
      entry.group.position.y = entry.baseY + Math.sin(t * 2.8 + entry.phase) * 0.35;
      entry.group.rotation.y += realDt * 1.9;
    }
  }

  // Elastic Tongue Ribbon
  if (sim.grapple.active) {
    tmpStart.set(ix, iy + 0.88, iz);
    tmpEnd.set(sim.grapple.target.x, sim.grapple.target.y, sim.grapple.target.z);
    const sag = sim.grapple.phase === 'firing' ? 0.9 : 0.22;
    world.updateTongue(true, tmpStart, tmpEnd, sag);
  } else {
    world.updateTongue(false);
  }

  // Acoustic Croak Wave Ring
  if (sim.croakWaveTimer > 0) {
    const p = 1 - sim.croakWaveTimer / 1.1;
    world.croakRing.visible = true;
    world.croakRing.position.set(sim.croakOrigin.x, sim.croakOrigin.y, sim.croakOrigin.z);
    world.croakRing.scale.setScalar(1 + p * 18);
    world.croakMat.uniforms.uAlpha.value = (1 - p) * 0.85;
  } else {
    world.croakRing.visible = false;
  }

  // Victory petal shower
  if (summitPetalTimer > 0) {
    summitPetalTimer -= realDt;
    if (Math.random() < realDt * 16) {
      world.particles.emit(
        currentLevel.summit.x + (Math.random() - 0.5) * 10,
        currentLevel.summit.y + 6,
        currentLevel.summit.z + (Math.random() - 0.5) * 10,
        Math.random() > 0.5 ? 0xffe48a : 0xff9eb0,
        1,
        1.5,
        2.0,
        0.9,
        1.8
      );
    }
  }

  world.particles.update(gameDt);

  // Move directional light frustum smoothly with Pip (sharp shadows at every altitude!)
  sun.target.position.set(ix, iy, iz);
  const azimuth=0.72+altProgress*0.52;
  sun.position.set(ix+Math.cos(azimuth)*32,iy+36-altProgress*10,iz+Math.sin(azimuth)*32);
  sun.color.lerpColors(daySun,duskSun,altProgress);
  sun.intensity=2.6-altProgress*0.5;
  hemi.color.lerpColors(daySky,duskSky,altProgress);
  rim.intensity=0.55+altProgress*0.4;
  lanternFill.position.set(ix,iy+1.25,iz);
  lanternFill.intensity=(4+altProgress*8)*(0.6+0.4*stamRatio);

}

function updateScreenHUD() {
  const goalH = currentLevel.summit.height;
  const stamRatio = sim.stamina / sim.maxStamina;
  // Screen-space SVG grapple lock-on reticle
  if (sim.bestAnchorId && ui.topScreen === 'playing') {
    const anc = sim.anchors.find((a) => a.id === sim.bestAnchorId);
    if (anc) {
      tmpVec.set(anc.x, anc.y, anc.z).project(camera);
      const onScreen = tmpVec.z < 1 && Math.abs(tmpVec.x) <= 1.05 && Math.abs(tmpVec.y) <= 1.05;
      const sx = (tmpVec.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-tmpVec.y * 0.5 + 0.5) * window.innerHeight;
      const keyLabel = input.activeDevice === 'gamepad' ? 'X' : formatKeyLabel(saveState.bindings.grapple);
      ui.updateReticle(onScreen, sx, sy, saveState.accessibility.highContrastReticle, keyLabel);
    } else {
      ui.updateReticle(false);
    }
  } else {
    ui.updateReticle(false);
  }

  // Event-driven HUD sync (DOM only mutates when quantized values change!)
  ui.syncHUD({
    altitude: sim.pos.y,
    goalHeight: goalH,
    fireflies: sim.firefliesCollected,
    totalFireflies: sim.fireflies.length,
    runTime: sim.runTime,
    staminaRatio: stamRatio,
  });
}

function updateCamera(realDt) {
  const extraFov=saveState.accessibility.reduceMotion || ui.topScreen!=='playing' ? 0 : Math.min(3.8,Math.hypot(sim.vel.x,sim.vel.z)*0.16);
  const fov= camera.fov+(CAMERA.FOV+extraFov-camera.fov)*(1-Math.exp(-5*realDt));
  if(Math.abs(fov-camera.fov)>0.005){camera.fov=fov;camera.updateProjectionMatrix();}
  if (ui.topScreen === 'title' || ui.topScreen === 'victory') {
    clearCameraFades();
    const orbitSpeed = saveState.accessibility.reduceMotion ? 0.04 : 0.14;
    titleOrbitAngle += realDt * orbitSpeed;
    const isVic = ui.topScreen === 'victory';
    const center = isVic
      ? new THREE.Vector3(currentLevel.summit.x, currentLevel.summit.y + 3, currentLevel.summit.z)
      : new THREE.Vector3(2, 16, -6);
    const dist = isVic ? 18 : 34;
    const elev = isVic ? 7 : 10;
    camera.position.set(
      center.x + Math.cos(titleOrbitAngle) * dist,
      center.y + elev,
      center.z + Math.sin(titleOrbitAngle) * dist
    );
    camera.lookAt(center.x, isVic ? center.y : center.y + 6, center.z);
    camera.updateMatrixWorld();
    skyDome.position.copy(camera.position);
    return;
  }

  // Follow the interpolated body, not a lagging physics pivot. Keep the frog framed
  // in portrait and shorten the arm immediately when geometry blocks the view.
  const tFollow = 1 - Math.exp(-CAMERA.FOLLOW_RATE * realDt);
  cameraPivot.copy(world.pip.root.position);
  cameraPivot.y += 0.9;
  cameraDirection.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch),
    Math.cos(camYaw) * Math.cos(camPitch));
  world.worldGroup.updateMatrixWorld(true);
  const distance = CAMERA.DEFAULT_DIST;
  const hit = cameraObstructions(cameraPivot, cameraDirection, distance)[0];
  // Keep enough room to see the landing area instead of zooming into Pip’s face.
  const minArm = camera.aspect < 0.85 ? 7.5 : 5.0;
  const safeArm = hit ? Math.max(minArm, hit.distance - 0.5) : distance;
  cameraArm = safeArm < cameraArm ? safeArm : cameraArm + (safeArm - cameraArm) * tFollow;
  camPos.copy(cameraPivot).addScaledVector(cameraDirection, cameraArm);
  const lead = saveState.accessibility.reduceMotion ? 0 : Math.min(0.08, cameraArm * 0.005);
  camFocus.copy(cameraPivot);
  camFocus.y += Math.min(0.65, cameraArm * 0.075);
  camFocus.x += Math.max(-0.45, Math.min(0.45, sim.vel.x * lead));
  camFocus.z += Math.max(-0.45, Math.min(0.45, sim.vel.z * lead));

  // Additive decaying trauma^2 shake (real time so shake never freezes during hit-stop!)
  let shakeX = 0;
  let shakeY = 0;
  let shakeRoll = 0;
  if (trauma > 0) {
    trauma = Math.max(0, trauma - CAMERA.SHAKE_DECAY * realDt);
    const s = trauma * trauma * saveState.accessibility.shakeStrength * (saveState.accessibility.reduceMotion ? 0 : 1);
    shakeTime += realDt * 30;
    shakeX = Math.sin(shakeTime * 1.7) * CAMERA.SHAKE_MAX_OFFSET * s;
    shakeY = Math.sin(shakeTime * 2.3) * CAMERA.SHAKE_MAX_OFFSET * s;
    shakeRoll = Math.sin(shakeTime * 1.1) * CAMERA.SHAKE_MAX_ROLL * s;
  }

  camera.position.set(camPos.x + shakeX, camPos.y + shakeY, camPos.z);
  camera.lookAt(camFocus);
  camera.rotation.z += shakeRoll;
  camera.updateMatrixWorld();
  skyDome.position.copy(camera.position);
  // Fade only objects intersecting the actual sightline, including foliage and
  // scenic pillars. Never change shared materials or the physics geometry.
  blockedObstacles.clear();
  for (const height of [0.45, 1.05, 1.45]) {
    tmpVec.copy(world.pip.root.position);
    tmpVec.y += height;
    cameraDirection.subVectors(tmpVec, camera.position);
    const length = cameraDirection.length();
    cameraDirection.normalize();
    for (const intersection of cameraObstructions(camera.position, cameraDirection, length)) {
      blockedObstacles.add(intersection.object);
    }
  }
  for (const [mesh, entry] of fadedObstacles) {
    if (!blockedObstacles.has(mesh)) {
      mesh.material = entry.original;
      mesh.castShadow = entry.castShadow;
      entry.faded.dispose();
      fadedObstacles.delete(mesh);
    }
  }
  for (const mesh of blockedObstacles) {
    if (fadedObstacles.has(mesh)) continue;
    const original = mesh.material;
    const faded = original.clone();
    faded.transparent = true;
    faded.opacity = 0.13;
    faded.depthWrite = false;
    fadedObstacles.set(mesh, { original, faded, castShadow:mesh.castShadow });
    mesh.material = faded;
    mesh.castShadow = false;
  }
}

function cameraObstructions(origin, direction, distance) {
  cameraHits.length = 0;
  cameraRay.set(origin, direction);
  cameraRay.near = 0.02;
  cameraRay.far = Math.max(0.02, distance - 0.02);
  cameraRay.intersectObjects(world.cameraObstacles, true, cameraHits);
  return cameraHits.filter(({object}) => {
    if (!object.material || Array.isArray(object.material) || object.material.opacity === 0) return false;
    const original = fadedObstacles.get(object)?.original || object.material;
    if (original.transparent && original.opacity < 0.6) return false;
    for (let node = object; node; node = node.parent) if (!node.visible) return false;
    return true;
  });
}

function clearCameraFades() {
  for (const [mesh, entry] of fadedObstacles) {
    mesh.material = entry.original;
    mesh.castShadow = entry.castShadow;
    entry.faded.dispose();
  }
  fadedObstacles.clear();
}


if (renderer) {
  renderer.setAnimationLoop(() => {
    timer.update(); // NO arg per r187 visibility-reset fix
    const realDt = Math.min(Math.max(timer.getDelta(), 0), PHYSICS.MAX_FRAME_DT);
    const gameDt = realDt * timeScale;

    const top = ui.topScreen;
    const snap = input.consumeSnapshot(
      realDt,
      CAMERA.KEY_ORBIT_SPEED,
      saveState.accessibility.sensitivity,
      saveState.accessibility.invertY
    );

    if (snap.pausePressed) {
      if (top === 'playing') ui.pushScreen('pause');
      else if (top === 'pause' || top === 'settings') ui.popScreen();
    }

    if (top === 'playing' && ui.topScreen === 'playing') {
      const followYaw = sim.grapple.active && Math.hypot(sim.vel.x, sim.vel.z) > 1
        ? Math.atan2(-sim.vel.x, -sim.vel.z) : undefined;
      const moveBasisYaw = cameraMotion.update(snap, realDt,
        saveState.accessibility.autoFollowCamera, saveState.accessibility.reduceMotion, followYaw);
      camYaw = cameraMotion.yaw;
      camPitch = Math.max(CAMERA.MIN_PITCH, Math.min(CAMERA.MAX_PITCH, camPitch + snap.pitchDelta));

      // Preserve discrete presses across render frames that have no fixed tick.
      for (const key of Object.keys(pendingEdges)) pendingEdges[key] ||= snap[key];

      accumulator += gameDt;
      let steps = 0;
      while (accumulator >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_STEPS_PER_FRAME) {
        const events = stepSimulation(
          sim,
          {
            moveX: snap.moveX,
            moveY: snap.moveY,
            moveBasisYaw,
            ...pendingEdges,
            jumpHeld: snap.jumpHeld,
            grappleHeld: snap.grappleHeld,
          },
          camYaw,
          PHYSICS.FIXED_DT
        );
        for (const ev of events) handleSimEvent(ev);

        // Consume one-shot edges after first fixed tick
        clearPendingEdges();

        accumulator -= PHYSICS.FIXED_DT;
        steps += 1;
      }
      if (steps >= PHYSICS.MAX_STEPS_PER_FRAME) accumulator = 0;
    }

    const alpha = Math.max(0, Math.min(1, accumulator / PHYSICS.FIXED_DT));
    updateVisuals(realDt, ui.topScreen === 'playing' ? gameDt : 0, ui.topScreen === 'playing' ? alpha : 1);
    updateCamera(realDt);
    updateScreenHUD();
    if(cinematicPass && saveState.accessibility.cinematicGraphics)cinematicPass.render(scene,camera,Math.max(0,Math.min(1,sim.pos.y/currentLevel.summit.height)));
    else renderer.render(scene, camera);
  });
}

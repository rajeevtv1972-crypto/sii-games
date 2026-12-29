/**
 * Three.js world builder: sunlit floating spire geometry, expressive Pip frog rig
 * with diegetic stamina lantern & trailing scarf, ground drop-shadow ring, elastic
 * tongue ribbon, instanced trees, banners, mushrooms, pitons, fireflies, Golden Cairn
 * Summit Altar, and zero-allocation pooled particles.
 */

import * as THREE from 'three';
import { PALETTE } from './config.js';
import { createFresnelMaterial, createPulseRingMaterial } from './shaders.js';

/** Build stylized frog climber Pip with articulated limbs, blinking eyes, scarf, & stamina lantern. */
function buildPipRig(textures) {
  const root = new THREE.Group();
  root.name = 'PipRoot';

  const squash = new THREE.Group();
  root.add(squash);

  const bodyMat = new THREE.MeshStandardMaterial({ color: PALETTE.frogBody, normalMap:textures.skinNormal, roughnessMap:textures.skinRoughness, normalScale:new THREE.Vector2(0.32,0.32), roughness: 1, metalness: 0.05 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: PALETTE.frogBelly, roughness: 0.72, metalness: 0.0 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: PALETTE.frogScarf, roughness: 0.78, metalness: 0.0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: PALETTE.frogEye, roughness: 0.25, metalness: 0.1 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x162229, roughness: 0.18 });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff8ea0 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x8d5b3a, roughness: 0.85 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffeb9e,
    emissive: 0xffb838,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Plump frog torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 16), bodyMat);
  body.scale.set(1.06, 0.9, 0.96);
  body.position.y = 0.64;
  body.castShadow = true;
  squash.add(body);

  // Cream belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), bellyMat);
  belly.scale.set(0.92, 0.86, 0.56);
  belly.position.set(0, 0.56, 0.34);
  squash.add(belly);

  // Expressive bulging eyes (+ eyelids for blinking)
  const leftEye = new THREE.Group();
  leftEye.position.set(-0.27, 1.08, 0.26);
  const rightEye = new THREE.Group();
  rightEye.position.set(0.27, 1.08, 0.26);

  for (const eyeGroup of [leftEye, rightEye]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bodyMat);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), eyeMat);
    iris.position.set(0, 0.02, 0.12);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), pupilMat);
    pupil.position.set(0, 0.02, 0.22);
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    glint.position.set(0.038, 0.055, 0.27);
    eyeGroup.add(socket, iris, pupil, glint);
    squash.add(eyeGroup);
  }

  // Pink cheek blushes
  for (const sx of [-0.36, 0.36]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), cheekMat);
    cheek.scale.set(1.2, 0.65, 0.4);
    cheek.position.set(sx, 0.84, 0.43);
    squash.add(cheek);
  }

  // Explorer scarf collar + fluttering trailing tail
  const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.095, 10, 20), scarfMat);
  scarfCollar.rotation.x = Math.PI / 2 - 0.15;
  scarfCollar.position.set(0, 0.88, 0.02);
  scarfCollar.castShadow = true;
  squash.add(scarfCollar);

  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.12, 0.86, -0.42);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.72), scarfMat);
  scarfTail.position.set(0, 0, -0.34);
  scarfTail.castShadow = true;
  scarfTailPivot.add(scarfTail);
  squash.add(scarfTailPivot);

  // Tiny climbing backpack + diegetic stamina lantern!
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.34), packMat);
  pack.position.set(0, 0.66, -0.46);
  pack.castShadow = true;
  squash.add(pack);

  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 1), lanternMat);
  lantern.position.set(0, 0.94, -0.58);
  squash.add(lantern);

  // Limbs (animated in run / air / wall-slide poses)
  const makeFoot = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.2, 0.05);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), bodyMat);
    pad.scale.set(1.05, 0.55, 1.55);
    pad.position.set(0, -0.06, 0.12);
    pad.castShadow = true;
    g.add(pad);
    squash.add(g);
    return g;
  };
  const leftFoot = makeFoot(-0.34);
  const rightFoot = makeFoot(0.34);

  const makeArm = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.64, 0.18);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.28, 4, 8), bodyMat);
    limb.rotation.x = Math.PI / 2 - 0.3;
    limb.position.set(0, -0.05, 0.16);
    g.add(limb);
    squash.add(g);
    return g;
  };
  const leftArm = makeArm(-0.52);
  const rightArm = makeArm(0.52);

  // Ground drop-shadow ring (unlit, crisp depth readability for 3D platforming!)
  const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.shadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const dropShadow = new THREE.Mesh(shadowGeo, shadowMat);
  dropShadow.name = 'PipDropShadow';

  return {
    root,
    squash,
    leftEye,
    rightEye,
    scarfTailPivot,
    lantern,
    lanternMat,
    leftFoot,
    rightFoot,
    leftArm,
    rightArm,
    dropShadow,
    blinkTimer: 2.5,
    scaleVec: new THREE.Vector3(1, 1, 1),
    targetScale: new THREE.Vector3(1, 1, 1),
  };
}

/** Zero-allocation pooled particle system for bursts, dust, sparkles, & golden petals. */
function createParticlePool(scene, glowTexture, capacity = 160) {
  const geo = new THREE.SphereGeometry(0.14, 6, 5);
  const particles = [];

  for (let i = 0; i < capacity; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    particles.push({
      mesh,
      mat,
      active: false,
      age: 0,
      life: 0.5,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 10,
      startScale: 1,
    });
  }

  let cursor = 0;

  return {
    emit(x, y, z, color, count = 8, speed = 5, life = 0.55, scale = 1, gravity = 12) {
      for (let i = 0; i < count; i += 1) {
        const p = particles[cursor];
        cursor = (cursor + 1) % capacity;
        const a = Math.random() * Math.PI * 2;
        const up = Math.random() * 0.8 + 0.35;
        const spd = (0.4 + Math.random() * 0.8) * speed;
        p.active = true;
        p.age = 0;
        p.life = life * (0.75 + Math.random() * 0.5);
        p.vx = Math.cos(a) * spd * 0.7;
        p.vy = up * spd;
        p.vz = Math.sin(a) * spd * 0.7;
        p.gravity = gravity;
        p.startScale = scale * (0.7 + Math.random() * 0.6);
        p.mat.color.setHex(color);
        p.mat.opacity = 0.95;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(p.startScale);
        p.mesh.visible = true;
      }
    },
    update(dt) {
      for (const p of particles) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const t = p.age / p.life;
        p.mat.opacity = (1 - t) * 0.95;
        p.mesh.scale.setScalar(Math.max(0.01, p.startScale * (1 - t * 0.65)));
      }
    },
    dispose() {
      geo.dispose();
      for (const p of particles) p.mat.dispose();
    },
  };
}

/** Add cozy stylized alpine decor (pine tree, stone cairn, fluttering banner, wind bell). */
function addPlatformDecor(group, p, mats, banners, shared) {
  if (!p.decor) return;
  const topY = p.h / 2;

  for (let i = 0; i < p.decor.length; i += 1) {
    const type = p.decor[i];
    const angle = i * 2.15 + 0.6;
    const rad = Math.min(p.w, p.d) * 0.34;
    const ox = type === 'summit_cairn' ? 0 : Math.cos(angle) * rad;
    const oz = type === 'summit_cairn' ? 0 : Math.sin(angle) * rad;

    if (type === 'tree') {
      const tree = new THREE.Group();
      tree.position.set(ox, topY, oz);
      const trunk = new THREE.Mesh(shared.trunkGeo, mats.wood);
      trunk.position.y = 0.65;
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(shared.coneLowGeo, shared.foliageMat);
      c1.position.y = 1.9;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(shared.coneTopGeo, shared.foliageMat);
      c2.position.y = 3.0;
      c2.castShadow = true;
      tree.add(trunk, c1, c2);
      group.add(tree);
    } else if (type === 'cairn') {
      const cairn = new THREE.Group();
      cairn.position.set(ox, topY, oz);
      const sizes = [0.58, 0.42, 0.28, 0.16];
      let sy = 0;
      for (const s of sizes) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mats.limestone);
        stone.scale.set(1.2, 0.55, 1.1);
        stone.position.y = sy + s * 0.3;
        stone.castShadow = true;
        cairn.add(stone);
        sy += s * 0.52;
      }
      group.add(cairn);
    } else if (type === 'banner') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), mats.brass);
      pole.position.set(ox, topY + 1.6, oz);
      pole.castShadow = true;
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3, 0.62, 4, 1),
        new THREE.MeshStandardMaterial({
          color: p.isSummit ? 0xffcb57 : 0xf46d75,
          roughness: 0.72,
          side: THREE.DoubleSide,
        })
      );
      flag.position.set(ox + 0.65, topY + 2.75, oz);
      group.add(pole, flag);
      banners.push({ mesh: flag, phase: i * 1.3 + p.x * 0.1 });
    } else if (type === 'summit_cairn') {
      const shrine = new THREE.Group();
      shrine.position.set(0, topY, 0);
      // Stacked golden-inlaid monolith cairn
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.22, 12, 32), mats.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22;
      shrine.add(ring);

      let sy = 0;
      const stones = [1.45, 1.08, 0.76, 0.48];
      stones.forEach((s, idx) => {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(s, 0),
          idx === 3 ? mats.lotusGlow : mats.basalt
        );
        rock.scale.set(1.18, 0.62, 1.1);
        rock.position.y = sy + s * 0.45;
        rock.castShadow = true;
        shrine.add(rock);
        sy += s * 0.78;
      });

      // Vertical golden sunbeam visible from Meadow Base!
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 2.2, 46, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffe48f,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beam.position.y = 24;
      shrine.add(beam);
      group.add(shrine);
    }
  }
}

export function buildLevelWorld(scene, level, assets) {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'LevelWorld';
  scene.add(worldGroup);

  const mats = assets.materials;
  const platformMeshes = new Map();
  const cameraObstacles = [];
  const anchorMeshes = new Map();
  const mushroomMeshes = new Map();
  const checkpointMeshes = new Map();
  const fireflyMeshes = new Map();
  const banners = [];
  const disposableGeos = [];
  const disposableMats = [];
  const shared = {
    trunkGeo: new THREE.CylinderGeometry(0.18, 0.28, 1.3, 7),
    coneLowGeo: new THREE.ConeGeometry(1.15, 2.0, 8),
    coneTopGeo: new THREE.ConeGeometry(0.84, 1.65, 8),
    foliageMat: new THREE.MeshStandardMaterial({ color: 0x84bd82, map:assets.textures.grass, normalMap:assets.textures.grassNormalMap, roughnessMap:assets.textures.grassRoughnessMap, normalScale:new THREE.Vector2(0.45,0.45), roughness: 1 }),
  };
  disposableGeos.push(shared.trunkGeo, shared.coneLowGeo, shared.coneTopGeo);
  disposableMats.push(shared.foliageMat);

  // 1. Scenic towering central spire & distant monolith islets
  for (const pil of level.decorPillars) {
    const geo = new THREE.CylinderGeometry(pil.rTop, pil.rBot, pil.h, 9);
    const mesh = new THREE.Mesh(geo, mats.limestone);
    mesh.position.set(pil.x, pil.y, pil.z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    worldGroup.add(mesh);
    cameraObstacles.push(mesh);
    disposableGeos.push(geo);
  }

  // 2. Platforms
  for (const p of level.platforms) {
    const group = new THREE.Group();
    group.position.set(p.x, p.y, p.z);

    let bodyMat = mats.limestone;
    if (p.kind === 'shale') bodyMat = mats.shale;
    else if (p.kind === 'barge') bodyMat = mats.wood;
    else if (p.kind === 'basalt') bodyMat = mats.basalt;

    const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
    const body = new THREE.Mesh(geo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    disposableGeos.push(geo);

    // Lush turf cap or bevel rim for crisp landing readability
    if (p.kind === 'grass') {
      const capGeo = new THREE.BoxGeometry(p.w + 0.36, 0.42, p.d + 0.36);
      const cap = new THREE.Mesh(capGeo, mats.grassCap);
      cap.position.y = p.h / 2 - 0.14;
      cap.receiveShadow = true;
      group.add(cap);
      disposableGeos.push(capGeo);
    } else if (p.kind === 'barge') {
      // Brass side rails + tiny hanging lantern underneath
      const railGeo = new THREE.BoxGeometry(p.w + 0.25, 0.18, p.d + 0.25);
      const rail = new THREE.Mesh(railGeo, mats.brass);
      rail.position.y = p.h / 2 - 0.08;
      group.add(rail);
      disposableGeos.push(railGeo);
    } else if (p.kind === 'shale') {
      // Subtle amber rim cue on crumbling shale
      const rimGeo = new THREE.BoxGeometry(p.w + 0.16, 0.14, p.d + 0.16);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xe68c55, roughness: 0.7 });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = p.h / 2 - 0.07;
      group.add(rim);
      disposableGeos.push(rimGeo);
      disposableMats.push(rimMat);
    } else if (p.kind === 'basalt') {
      const trimGeo = new THREE.BoxGeometry(p.w + 0.28, 0.22, p.d + 0.28);
      const trim = new THREE.Mesh(trimGeo, mats.brass);
      trim.position.y = p.h / 2 - 0.09;
      group.add(trim);
      disposableGeos.push(trimGeo);
    }

    addPlatformDecor(group, p, mats, banners, shared);
    worldGroup.add(group);
    platformMeshes.set(p.id, { group, body, basePos: new THREE.Vector3(p.x, p.y, p.z) });
    cameraObstacles.push(group);
  }

  // 3. Glowing Lotus / Brass grapple anchor buoys
  const ancCoreGeo = new THREE.OctahedronGeometry(0.68, 1);
  const ancRingGeo = new THREE.TorusGeometry(1.12, 0.09, 10, 24);
  const ancHaloGeo = new THREE.SphereGeometry(1.38, 16, 12);
  disposableGeos.push(ancCoreGeo, ancRingGeo, ancHaloGeo);

  for (const anc of level.anchors) {
    const g = new THREE.Group();
    g.position.set(anc.x, anc.y, anc.z);
    const core = new THREE.Mesh(ancCoreGeo, anc.kind === 'brass' ? mats.brass : mats.lotusGlow);
    const ring = new THREE.Mesh(ancRingGeo, mats.brass);
    const haloMat = createFresnelMaterial(anc.kind === 'brass' ? 0xffe49c : 0xff9ec2, 2.2);
    const halo = new THREE.Mesh(ancHaloGeo, haloMat);
    g.add(core, ring, halo);
    worldGroup.add(g);
    disposableMats.push(haloMat);
    anchorMeshes.set(anc.id, { group: g, ring, haloMat, baseY: anc.y });
  }

  // 4. Giant spotted bounce mushrooms
  const stemGeo = new THREE.CylinderGeometry(0.45, 0.65, 1.15, 10);
  const capGeo = new THREE.SphereGeometry(1.9, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const spotGeo = new THREE.CircleGeometry(0.28, 10);
  const spotMat = new THREE.MeshBasicMaterial({ color: 0xfff5e6 });
  disposableGeos.push(stemGeo, capGeo, spotGeo);
  disposableMats.push(spotMat);

  for (const m of level.mushrooms) {
    const g = new THREE.Group();
    g.position.set(m.x, m.y - 0.55, m.z);
    const stem = new THREE.Mesh(stemGeo, mats.limestone);
    stem.position.y = 0.25;
    const cap = new THREE.Mesh(capGeo, mats.coralRim);
    cap.scale.set(m.radius / 1.9, 0.58, m.radius / 1.9);
    cap.position.y = 0.55;
    cap.castShadow = true;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      const spot = new THREE.Mesh(spotGeo, spotMat);
      spot.rotation.x = -Math.PI / 2 + 0.35;
      spot.position.set(Math.cos(a) * 0.85, 1.38, Math.sin(a) * 0.85);
      g.add(spot);
    }
    g.add(stem, cap);
    worldGroup.add(g);
    mushroomMeshes.set(m.id, { group: g, bounceScale: 0 });
    cameraObstacles.push(g);
  }

  // 5. Cairn Piton Checkpoints
  const spikeGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.9, 8);
  const cpFlagGeo = new THREE.BoxGeometry(0.85, 0.5, 0.08);
  disposableGeos.push(spikeGeo, cpFlagGeo);

  for (const cp of level.checkpoints) {
    const g = new THREE.Group();
    g.position.set(cp.x, cp.y, cp.z);
    const spike = new THREE.Mesh(spikeGeo, mats.brass);
    spike.position.y = 0.95;
    spike.castShadow = true;
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0x7a8a94,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.45,
    });
    const flag = new THREE.Mesh(cpFlagGeo, flagMat);
    flag.position.set(0.45, 0.65, 0);
    g.add(spike, flag);
    worldGroup.add(g);
    disposableMats.push(flagMat);
    checkpointMeshes.set(cp.id, { group: g, flag, flagMat });
  }

  // 6. Sun-Firefly collectibles
  const ffGeo = new THREE.OctahedronGeometry(0.38, 0);
  const ffSpriteMat = new THREE.SpriteMaterial({
    map: assets.textures.glow,
    color: 0xffe478,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposableGeos.push(ffGeo);
  disposableMats.push(ffSpriteMat);

  for (const f of level.fireflies) {
    const g = new THREE.Group();
    g.position.set(f.x, f.y, f.z);
    const gem = new THREE.Mesh(ffGeo, mats.lotusGlow);
    const halo = new THREE.Sprite(ffSpriteMat);
    halo.scale.set(2.1, 2.1, 1);
    g.add(gem, halo);
    worldGroup.add(g);
    fireflyMeshes.set(f.id, { group: g, baseY: f.y, phase: f.x * 0.4 + f.z * 0.3 });
  }

  // 7. Pip character rig + elastic tongue ribbon + Croak pulse ring
  const pip = buildPipRig(assets.textures);
  worldGroup.add(pip.root);
  worldGroup.add(pip.dropShadow);

  const tonguePoints = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tongueMat = new THREE.MeshStandardMaterial({
    color: PALETTE.tongue,
    emissive: 0x7a1e32,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const tongueMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tonguePoints), 10, 0.1, 6, false),
    tongueMat
  );
  tongueMesh.visible = false;
  worldGroup.add(tongueMesh);

  const croakGeo = new THREE.PlaneGeometry(2, 2);
  croakGeo.rotateX(-Math.PI / 2);
  const croakMat = createPulseRingMaterial();
  const croakRing = new THREE.Mesh(croakGeo, croakMat);
  croakRing.visible = false;
  worldGroup.add(croakRing);

  const particles = createParticlePool(worldGroup, assets.textures.glow, 160);

  return {
    worldGroup,
    pip,
    platformMeshes,
    cameraObstacles,
    anchorMeshes,
    mushroomMeshes,
    checkpointMeshes,
    fireflyMeshes,
    banners,
    particles,
    croakRing,
    croakMat,
    updateTongue(active, startPos, endPos, sagAmount) {
      if (!active) {
        tongueMesh.visible = false;
        return;
      }
      tongueMesh.visible = true;
      const mid = new THREE.Vector3().lerpVectors(startPos, endPos, 0.5);
      mid.y -= sagAmount;
      const curve = new THREE.CatmullRomCurve3([startPos.clone(), mid, endPos.clone()]);
      const old = tongueMesh.geometry;
      tongueMesh.geometry = new THREE.TubeGeometry(curve, 10, 0.1, 6, false);
      old.dispose();
    },
    dispose() {
      scene.remove(worldGroup);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      tongueMat.dispose();
      tongueMesh.geometry.dispose();
      croakGeo.dispose();
      croakMat.dispose();
      particles.dispose();
    },
  };
}

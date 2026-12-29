/**
 * Procedural PBR CanvasTextures (power-of-two, sRGB albedo + linear bump/roughness maps)
 * for a cohesive sunlit stylized alpine aesthetic (per create-game-assets & threejs-materials-lighting).
 */

import * as THREE from 'three';

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function seededNoise(x, y, seed = 1) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function configureTexture(canvas, isColor = true, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Sun-bleached limestone cliff with horizontal strata & subtle lichen flecks. */
function makeLimestoneTextures() {
  const size = 256;
  const col = makeCanvas(size);
  const bump = makeCanvas(size);
  const ctx = col.getContext('2d');
  const btx = bump.getContext('2d');

  ctx.fillStyle = '#ddd0ba';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, size, size);

  // Horizontal geological strata
  const strata = ['#e8dcc6', '#cbb89c', '#baa383', '#d7c6ae', '#a99173'];
  let y = 0;
  let row = 0;
  while (y < size) {
    const h = 14 + Math.floor(seededNoise(row, 1, 7) * 26);
    ctx.fillStyle = strata[row % strata.length];
    ctx.fillRect(0, y, size, h);
    const tone = 110 + Math.floor(seededNoise(row, 2, 11) * 60);
    btx.fillStyle = `rgb(${tone},${tone},${tone})`;
    btx.fillRect(0, y, size, h);
    // Crisp shadow seam between strata
    ctx.fillStyle = 'rgba(72, 56, 42, 0.24)';
    ctx.fillRect(0, y + h - 2, size, 2);
    btx.fillStyle = '#3a3a3a';
    btx.fillRect(0, y + h - 2, size, 2);
    y += h;
    row += 1;
  }

  // Soft speckles & vertical cracks
  for (let i = 0; i < 650; i += 1) {
    const px = seededNoise(i, 3, 2) * size;
    const py = seededNoise(i, 4, 5) * size;
    const r = 1 + seededNoise(i, 5, 8) * 3.5;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(98, 128, 76, 0.16)' : 'rgba(255, 248, 232, 0.18)';
    ctx.fillRect(px, py, r, r);
  }
  ctx.strokeStyle = 'rgba(70, 56, 40, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i += 1) {
    let cx = seededNoise(i, 1, 19) * size;
    let cy = seededNoise(i, 2, 23) * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s += 1) {
      cx += (seededNoise(i, s, 31) - 0.5) * 14;
      cy += 12 + seededNoise(i, s, 37) * 16;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return {
    map: configureTexture(col, true, 1.5),
    bumpMap: configureTexture(bump, false, 1.5),
  };
}

/** Lush alpine meadow grass cap with dappled sunlit patches & wildflower flecks. */
function makeGrassTextures() {
  const size = 256;
  const col = makeCanvas(size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#5fa85a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i += 1) {
    const x = seededNoise(i, 1, 41) * size;
    const y = seededNoise(i, 2, 43) * size;
    const r = 14 + seededNoise(i, 3, 47) * 28;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const light = i % 2 === 0;
    g.addColorStop(0, light ? 'rgba(136, 206, 110, 0.4)' : 'rgba(54, 118, 62, 0.34)');
    g.addColorStop(1, 'rgba(95, 168, 90, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized grass tufts
  for (let i = 0; i < 420; i += 1) {
    const x = seededNoise(i, 5, 53) * size;
    const y = seededNoise(i, 6, 59) * size;
    ctx.fillStyle = i % 3 === 0 ? '#7ec96e' : '#4a8f49';
    ctx.fillRect(x, y, 2, 6);
  }

  // Tiny cream/buttercup wildflower specks
  for (let i = 0; i < 36; i += 1) {
    const x = seededNoise(i, 7, 61) * size;
    const y = seededNoise(i, 8, 67) * size;
    ctx.fillStyle = i % 2 === 0 ? '#fff2a6' : '#ffe3ed';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return { map: configureTexture(col, true, 1.5) };
}

/** Cracked fragile shale pattern so crumbling ledges are unmistakable by shape+pattern, not just color. */
function makeShaleTextures() {
  const size = 256;
  const col = makeCanvas(size);
  const bump = makeCanvas(size);
  const ctx = col.getContext('2d');
  const btx = bump.getContext('2d');
  ctx.fillStyle = '#80716f';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#999999';
  btx.fillRect(0, 0, size, size);

  // Diagonal fracture lines
  ctx.strokeStyle = '#332829';
  btx.strokeStyle = '#181818';
  for (let i = 0; i < 18; i += 1) {
    let x = seededNoise(i, 1, 71) * size;
    let y = seededNoise(i, 2, 73) * size;
    ctx.lineWidth = 2 + seededNoise(i, 3, 79) * 2.5;
    btx.lineWidth = ctx.lineWidth + 1;
    ctx.beginPath();
    btx.beginPath();
    ctx.moveTo(x, y);
    btx.moveTo(x, y);
    for (let s = 0; s < 4; s += 1) {
      x += (seededNoise(i, s, 83) - 0.5) * 65;
      y += (seededNoise(i, s, 89) - 0.5) * 65;
      ctx.lineTo(x, y);
      btx.lineTo(x, y);
    }
    ctx.stroke();
    btx.stroke();
  }

  // Subtle amber warning edge cracks
  ctx.strokeStyle = 'rgba(244, 152, 92, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  return {
    map: configureTexture(col, true, 1),
    bumpMap: configureTexture(bump, false, 1),
  };
}

/** Dark violet-slate basalt stone with inlaid warm gold chevron motif for the Summit Shrine. */
function makeBasaltTextures() {
  const size = 256;
  const col = makeCanvas(size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#534d64';
  ctx.fillRect(0, 0, size, size);

  // Carved block seams
  ctx.strokeStyle = 'rgba(32, 26, 46, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, size - 16, size - 16);
  ctx.strokeRect(size * 0.5 - 40, 8, 80, size - 16);

  // Gold inlay border + chevron accent
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.beginPath();
  ctx.moveTo(size * 0.25, size * 0.62);
  ctx.lineTo(size * 0.5, size * 0.34);
  ctx.lineTo(size * 0.75, size * 0.62);
  ctx.stroke();

  for (let i = 0; i < 400; i += 1) {
    const px = seededNoise(i, 1, 97) * size;
    const py = seededNoise(i, 2, 101) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,16,32,0.12)';
    ctx.fillRect(px, py, 3, 3);
  }

  return { map: configureTexture(col, true, 1) };
}

/** Warm wooden planks with brass rivets for moving wind-barges. */
function makeWoodTextures() {
  const size = 256;
  const col = makeCanvas(size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#b97b46';
  ctx.fillRect(0, 0, size, size);

  const plankH = 32;
  for (let y = 0; y < size; y += plankH) {
    const shade = Math.floor((seededNoise(y, 1, 107) - 0.5) * 24);
    ctx.fillStyle = `rgb(${190 + shade}, ${126 + Math.floor(shade * 0.7)}, ${72 + Math.floor(shade * 0.4)})`;
    ctx.fillRect(0, y, size, plankH - 2);
    ctx.fillStyle = '#6f4321';
    ctx.fillRect(0, y + plankH - 2, size, 2);

    // Brass rivets
    ctx.fillStyle = '#f1c763';
    for (const rx of [16, size - 16]) {
      ctx.beginPath();
      ctx.arc(rx, y + plankH / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { map: configureTexture(col, true, 1) };
}

/** Soft radial glow texture for particles, drop shadows, and firefly halos. */
function makeRadialTexture(inner, outer) {
  const size = 128;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, inner.replace(/[\d.]+\)$/, '0.35)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Build linear data textures once, with wrapping at the height-field seams.
function materialMaps(set, seed, rough, strength, metalAccent = false) {
  const color = set.map.image, n = color.width, repeat = set.map.repeat.x;
  const ctx = color.getContext('2d', {willReadFrequently: true});
  const pixels = ctx.getImageData(0, 0, n, n);
  const prior = set.bumpMap?.image.getContext('2d').getImageData(0, 0, n, n).data;
  const height = new Float32Array(n * n);
  const normal = makeCanvas(n), roughness = makeCanvas(n), metalness = makeCanvas(n);
  const nc = normal.getContext('2d'), rc = roughness.getContext('2d'), mc = metalness.getContext('2d');
  const ni = nc.createImageData(n,n), ri = rc.createImageData(n,n), mi = mc.createImageData(n,n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k=y*n+x, i=k*4;
    const grain = seededNoise(x,y,seed) - 0.5;
    const fine = Math.sin(x*0.64 + Math.sin(y*0.26)*2.1)*Math.sin(y*0.53)*0.5;
    const lum = prior ? prior[i]/255 : (pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/765;
    height[k] = lum*strength + grain*0.032 + fine*0.025;
    const grit = 1 + grain*0.14 + fine*0.08;
    for(let c=0;c<3;c++) pixels.data[i+c] *= grit;
    const warm = metalAccent && pixels.data[i] > pixels.data[i+2]*1.55 && pixels.data[i+1] > pixels.data[i+2]*1.25 && pixels.data[i]>150;
    const r = Math.round(255*Math.max(0.28,Math.min(0.99, (warm?0.42:rough)+grain*0.16+fine*0.07)));
    ri.data.set([r,r,r,255],i);
    const m = warm ? 185 : 4;
    mi.data.set([m,m,m,255],i);
  }
  const h=(x,y)=>height[((y+n)%n)*n+(x+n)%n];
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const dx=(h(x-1,y)-h(x+1,y))*3.0, dy=(h(x,y+1)-h(x,y-1))*3.0;
    const len=Math.hypot(dx,dy,1);
    ni.data.set([128+127*dx/len,128+127*dy/len,128+127/len,255],(y*n+x)*4);
  }
  ctx.putImageData(pixels,0,0);set.map.needsUpdate=true;
  nc.putImageData(ni,0,0);rc.putImageData(ri,0,0);mc.putImageData(mi,0,0);
  const maps={normalMap:configureTexture(normal,false,repeat),roughnessMap:configureTexture(roughness,false,repeat)};
  if(metalAccent)maps.metalnessMap=configureTexture(metalness,false,repeat);
  return maps;
}

export function createProceduralMaterials() {
  const limestone = makeLimestoneTextures();
  const grass = makeGrassTextures();
  const shale = makeShaleTextures();
  const basalt = makeBasaltTextures();
  const wood = makeWoodTextures();
  const pbr = [materialMaps(limestone,13,0.86,0.75),materialMaps(grass,17,0.92,0.3),materialMaps(shale,19,0.9,0.85),materialMaps(basalt,23,0.76,0.48,true),materialMaps(wood,29,0.78,0.56,true)];
  const materialNames=["limestone","grass","shale","basalt","wood"];
  const dataTextures=Object.fromEntries(pbr.flatMap((m,i)=>Object.entries(m).map(([k,v])=>[materialNames[i]+k[0].toUpperCase()+k.slice(1),v])));
  const skinColor=makeCanvas(128); const skinCtx=skinColor.getContext("2d");skinCtx.fillStyle="#8b8b8b";skinCtx.fillRect(0,0,128,128);
  const skinBase=configureTexture(skinColor,true,3);
  const skin=materialMaps({map:skinBase},31,0.46,0.15);skinBase.dispose();

  return {
    textures: {
      ...dataTextures,
      skinNormal: skin.normalMap,
      skinRoughness: skin.roughnessMap,
      limestone: limestone.map,
      limestoneBump: limestone.bumpMap,
      grass: grass.map,
      shale: shale.map,
      shaleBump: shale.bumpMap,
      basalt: basalt.map,
      wood: wood.map,
      glow: makeRadialTexture('rgba(255, 240, 175, 1.0)', 'rgba(255, 200, 90, 0.0)'),
      shadow: makeRadialTexture('rgba(20, 32, 38, 0.62)', 'rgba(20, 32, 38, 0.0)'),
    },
    materials: {
      limestone: new THREE.MeshStandardMaterial({
        map: limestone.map,
        ...pbr[0],
        normalScale: new THREE.Vector2(0.82,0.82),
        roughness: 1,
        metalness: 0.02,
      }),
      grassCap: new THREE.MeshStandardMaterial({
        map: grass.map,
        ...pbr[1],
        normalScale: new THREE.Vector2(0.65,0.65),
        roughness: 1,
        metalness: 0.0,
      }),
      shale: new THREE.MeshStandardMaterial({
        map: shale.map,
        ...pbr[2],
        normalScale: new THREE.Vector2(0.9,0.9),
        roughness: 1,
        metalness: 0.04,
      }),
      basalt: new THREE.MeshStandardMaterial({
        map: basalt.map,
        ...pbr[3],
        roughness: 1,
        metalness: 1,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: wood.map,
        ...pbr[4],
        roughness: 1,
        metalness: 1,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: 0xe8b64c,
        roughness: 0.34,
        metalness: 0.78,
      }),
      coralRim: new THREE.MeshStandardMaterial({
        color: 0xf46d75,
        roughness: 0.42,
        metalness: 0.05,
        emissive: 0x5c1922,
        emissiveIntensity: 0.35,
      }),
      lotusGlow: new THREE.MeshStandardMaterial({
        color: 0xffe48a,
        emissive: 0xffb338,
        emissiveIntensity: 1.15,
        roughness: 0.25,
        metalness: 0.1,
      }),
    },
    dispose() {
      Object.values(this.textures).forEach((t) => t.dispose());
      Object.values(this.materials).forEach((m) => m.dispose());
    },
  };
}

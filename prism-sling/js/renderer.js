/* global document, window */
(function (root) {
  'use strict';

  const CONFIG = root.PrismSling.CONFIG;
  const C = CONFIG.COLORS;

  function makeGlowSprite(hex, innerAlpha, midAlpha, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const r = size / 2;
    const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
    // Parse hex
    const n = parseInt(hex.slice(1), 16);
    const rv = (n >> 16) & 255;
    const gv = (n >> 8) & 255;
    const bv = n & 255;
    grad.addColorStop(0, `rgba(255,255,255,${innerAlpha})`);
    grad.addColorStop(0.22, `rgba(${rv},${gv},${bv},${midAlpha})`);
    grad.addColorStop(0.55, `rgba(${rv},${gv},${bv},${midAlpha * 0.3})`);
    grad.addColorStop(1, `rgba(${rv},${gv},${bv},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  // Original procedural material maps, cached once. Canvas 2D PBR-inspired
  // roughness/reflectance approximations, not a physical 3D shader.
  function metalMap(size, brushed) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    let seed = 31277;
    const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < size * size * .42; i++) {
      const x = rand() * size, y = rand() * size;
      ctx.fillStyle = i % 3 ? 'rgba(181,220,250,.085)' : 'rgba(1,5,15,.15)';
      ctx.fillRect(x, y, brushed ? 2 + rand() * 27 : 1 + rand() * 2, .45 + rand() * .85);
    }
    if (!brushed) {
      // Subtle diamond-plate seams, like anodized floor panels.
      ctx.strokeStyle = '#789fc420'; ctx.lineWidth = .8;
      for (let y = 12; y < size; y += 24) for (let x = 12; x < size; x += 24) {
        ctx.beginPath();ctx.moveTo(x - 5,y);ctx.lineTo(x,y-2);ctx.lineTo(x+5,y);ctx.lineTo(x,y+2);ctx.closePath();ctx.stroke();
      }
    }
    return c;
  }
  function makeGradeMap() {
    const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d');
    const tint=g.createLinearGradient(0,0,320,180);
    tint.addColorStop(0,'rgba(41,168,220,.035)');tint.addColorStop(.5,'rgba(11,26,47,0)');tint.addColorStop(1,'rgba(44,15,68,.15)');
    g.fillStyle=tint;g.fillRect(0,0,320,180);
    const vignette=g.createRadialGradient(160,90,50,160,90,185);
    vignette.addColorStop(0,'rgba(2,8,20,0)');vignette.addColorStop(.75,'rgba(2,8,20,.05)');vignette.addColorStop(1,'rgba(2,8,20,.26)');g.fillStyle=vignette;g.fillRect(0,0,320,180);
    return c;
  }
  function createParticles() {
    return {
      sparks: [],
      rings: [],
      texts: [],
      ambient: Array.from({ length: 44 }, () => ({
        x: Math.random() * CONFIG.WIDTH,
        y: Math.random() * CONFIG.HEIGHT,
        r: 1 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 14,
        alpha: 0.14 + Math.random() * 0.28,
        hue: Math.random() < 0.6 ? C.prismPrimary : (Math.random() < 0.5 ? C.gravity : C.mote),
      })),
    };
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = 1;
      this.viewW = CONFIG.WIDTH;
      this.viewH = CONFIG.HEIGHT;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.flashColor = '#ffffff';
      this.fx = createParticles();
      this.motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion=this.motionPreference.matches;
      this.motionPreference.addEventListener('change',()=>{this.reducedMotion=this.motionPreference.matches;this.shakeMag=0;this.flashAlpha=0;this.cameraX=0;this.cameraY=0;});
      this.cameraX=0;this.cameraY=0;this.fxTime=0;this.fxDt=0;
      this.lightX=CONFIG.WIDTH*.4;this.lightY=CONFIG.HEIGHT*.42;
      this.floorMaterial=this.ctx.createPattern(metalMap(144,false),'repeat');
      this.brushMaterial=this.ctx.createPattern(metalMap(144,true),'repeat');
      this.gradeMap=makeGradeMap();

      // Cached offscreen glow sprites (fast on 4GB Chromebooks!)
      this.glows = {
        cyan: makeGlowSprite('#2df5ff', 0.9, 0.55, 128),
        white: makeGlowSprite('#ffffff', 0.95, 0.6, 128),
        green: makeGlowSprite('#3df5b5', 0.85, 0.52, 128),
        amber: makeGlowSprite('#ffb347', 0.85, 0.52, 128),
        purple: makeGlowSprite('#9d5cff', 0.85, 0.55, 192),
        magenta: makeGlowSprite('#ff4fd8', 0.85, 0.55, 192),
        teal: makeGlowSprite('#2ef2c9', 0.85, 0.55, 144),
        coral: makeGlowSprite('#ff7866', 0.85, 0.55, 144),
        red: makeGlowSprite('#ff3b5c', 0.85, 0.52, 128),
        orange: makeGlowSprite('#ff8a2b', 0.92, 0.62, 160),
        gold: makeGlowSprite('#ffe066', 0.9, 0.58, 128),
        split: makeGlowSprite('#56ff7f', 0.9, 0.55, 128),
      };

      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
      const h = Math.max(200, Math.floor(rect.height || window.innerHeight));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.viewW = w;
      this.viewH = h;

      const sx = w / CONFIG.WIDTH;
      const sy = h / CONFIG.HEIGHT;
      this.scale = Math.min(sx, sy);
      this.offsetX = (w - CONFIG.WIDTH * this.scale) * 0.5;
      this.offsetY = (h - CONFIG.HEIGHT * this.scale) * 0.5;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - this.offsetX) / this.scale,
        y: (sy - this.offsetY) / this.scale,
      };
    }

    addShake(amount) {
      if (!this.reducedMotion) this.shakeMag = Math.min(8, Math.max(this.shakeMag, amount));
    }

    addFlash(color, alpha) {
      if (this.reducedMotion) return;
      this.flashColor = color;
      this.flashAlpha = Math.min(.1,Math.max(this.flashAlpha, alpha));
    }

    clearLevelFX() {
      this.fx.sparks = [];
      this.fx.rings = [];
      this.fx.texts = [];
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.cameraX=0;this.cameraY=0;
    }

    spawnBurst(x, y, color, count, speedMin, speedMax, sizeMin, sizeMax, lifeMin, lifeMax, shape) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        this.fx.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: sizeMin + Math.random() * (sizeMax - sizeMin),
          color,
          life: lifeMin + Math.random() * (lifeMax - lifeMin),
          maxLife: lifeMax,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          shape: shape || 'shard',
        });
      }
    }

    spawnDirectionalSparks(x, y, nx, ny, color, count) {
      const base = Math.atan2(ny, nx);
      for (let i = 0; i < count; i++) {
        const ang = base + (Math.random() - 0.5) * 1.4;
        const spd = 90 + Math.random() * 240;
        this.fx.sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.5 + Math.random() * 3.5,
          color,
          life: 0.22 + Math.random() * 0.22,
          maxLife: 0.44,
          rot: ang,
          vrot: 0,
          shape: 'streak',
        });
      }
    }

    spawnRing(x, y, r0, r1, color, width, life) {
      this.fx.rings.push({ x, y, r0, r1, color, width, life, maxLife: life });
    }

    spawnText(x, y, text, color, scale) {
      let adjY = y;
      // Gently stagger nearby active popups so rapid prism+mote hits never overlap
      for (let i = 0; i < this.fx.texts.length; i++) {
        const t = this.fx.texts[i];
        if (Math.abs(t.x - x) < 110 && Math.abs(t.y - adjY) < 28) {
          adjY = t.y - 30;
        }
      }
      this.fx.texts.push({ x, y: adjY, text, color, scale: scale || 1, life: 0.95, maxLife: 0.95 });
    }

    handleEvent(ev) {
      switch (ev.type) {
        case 'wall':
          if (ev.speed > 260) {
            this.spawnDirectionalSparks(ev.x, ev.y, ev.nx, ev.ny, '#8fb4ff', 6);
            this.spawnRing(ev.x, ev.y, 4, 26, 'rgba(143,180,255,0.65)', 2, 0.24);
            this.addShake(Math.min(4.5, ev.speed / 280));
          }
          break;
        case 'bumper':
          this.spawnBurst(ev.bx, ev.by, C.bumper, 12, 90, 290, 3, 6, 0.22, 0.45, 'spark');
          this.spawnRing(ev.bx, ev.by, 24, 68, C.bumper, 3.5, 0.34);
          this.addShake(5.5);
          break;
        case 'prism':
          this.spawnBurst(ev.x, ev.y, C.prismPrimary, 20, 120, 420, 5, 11, 0.35, 0.72, 'shard');
          this.spawnBurst(ev.x, ev.y, C.prismCore, 8, 80, 260, 3, 6, 0.2, 0.42, 'spark');
          this.spawnRing(ev.x, ev.y, 12, 86, C.prismPrimary, 4.5, 0.42);
          this.addShake(ev.combo >= 3 ? 9 : 6.5);
          this.addFlash(C.prismPrimary, 0.08);
          this.spawnText(
            ev.x,
            ev.y - 24,
            ev.combo >= 2 ? `x${ev.combo} COMBO!` : (ev.bounces >= 2 ? 'BANK!' : `+${CONFIG.SCORE_PRISM}`),
            ev.combo >= 2 ? C.mote : C.prismCore,
            ev.combo >= 2 ? 1.18 : 0.95
          );
          break;
        case 'prismCrack':
          this.spawnBurst(ev.x, ev.y, C.prismAlt, 10, 90, 230, 3, 7, 0.22, 0.45, 'shard');
          this.spawnRing(ev.x, ev.y, 16, 46, C.prismAlt, 3, 0.28);
          this.addShake(4.5);
          break;
        case 'mote':
          this.spawnBurst(ev.x, ev.y, C.mote, 12, 70, 220, 3, 6, 0.26, 0.52, 'spark');
          this.spawnRing(ev.x, ev.y, 8, 42, C.mote, 2.5, 0.3);
          this.spawnText(ev.x, ev.y - 18, `+${CONFIG.SCORE_STAR_MOTE}`, C.mote, 0.88);
          break;
        case 'glassBreak':
          this.spawnBurst(ev.x, ev.y, C.glass, 18, 90, 320, 5, 11, 0.32, 0.65, 'shard');
          this.spawnRing(ev.x, ev.y, 12, 62, C.glass, 3, 0.32);
          this.addShake(5);
          break;
        case 'glassCrack':
          this.spawnBurst(ev.x, ev.y, C.glassStrong, 8, 60, 190, 3, 6, 0.2, 0.38, 'shard');
          this.addShake(3.5);
          break;
        case 'portal':
          this.spawnRing(ev.fromX, ev.fromY, 8, 58, C.portalA, 4, 0.38);
          this.spawnRing(ev.toX, ev.toY, 54, 10, C.portalB, 4, 0.38);
          this.spawnBurst(ev.toX, ev.toY, C.portalB, 14, 90, 260, 3, 6, 0.24, 0.45, 'spark');
          this.addShake(4);
          break;
        case 'split':
          this.spawnBurst(ev.x, ev.y, C.splitter, 18, 120, 310, 4, 8, 0.3, 0.55, 'shard');
          this.spawnRing(ev.x, ev.y, 10, 74, C.splitter, 4, 0.36);
          this.addShake(6.5);
          this.spawnText(ev.x, ev.y - 24, 'SPLIT!', C.splitter, 1.05);
          break;
        case 'bomb':
          this.spawnBurst(ev.x, ev.y, C.bomb, 36, 150, 520, 5, 13, 0.36, 0.78, 'shard');
          this.spawnBurst(ev.x, ev.y, '#ffe89a', 18, 80, 340, 3, 7, 0.24, 0.48, 'spark');
          this.spawnRing(ev.x, ev.y, 16, ev.blastR, C.bomb, 6, 0.45);
          this.spawnRing(ev.x, ev.y, 10, ev.blastR * 0.72, '#fff0b3', 3, 0.32);
          this.addShake(15);
          this.addFlash('#ffb85c', 0.22);
          this.spawnText(ev.x, ev.y - 30, 'BOOM!', C.mote, 1.3);
          break;
        case 'hazard':
          this.spawnBurst(ev.x, ev.y, C.hazard, 18, 100, 340, 4, 8, 0.25, 0.52, 'shard');
          this.spawnRing(ev.x, ev.y, 8, 54, C.hazard, 4, 0.35);
          this.addShake(9);
          this.addFlash(C.hazard, 0.14);
          break;
      }
    }

    updateFX(dt) {
      this.fxTime+=dt;this.fxDt=dt;
      // Ambient dust
      for (let i = 0; i < this.fx.ambient.length; i++) {
        const a = this.fx.ambient[i];
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        if (a.y < -12) { a.y = CONFIG.HEIGHT + 12; a.x = Math.random() * CONFIG.WIDTH; }
        if (a.x < -12) a.x = CONFIG.WIDTH + 12;
        if (a.x > CONFIG.WIDTH + 12) a.x = -12;
      }

      // Sparks / shards
      for (let i = this.fx.sparks.length - 1; i >= 0; i--) {
        const s = this.fx.sparks[i];
        s.life -= dt;
        if (s.life <= 0) { this.fx.sparks.splice(i, 1); continue; }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-3.0 * dt);
        s.vy *= Math.exp(-3.0 * dt);
        s.rot += s.vrot * dt;
      }

      // Rings
      for (let i = this.fx.rings.length - 1; i >= 0; i--) {
        const r = this.fx.rings[i];
        r.life -= dt;
        if (r.life <= 0) { this.fx.rings.splice(i, 1); }
      }

      // Floating text
      for (let i = this.fx.texts.length - 1; i >= 0; i--) {
        const t = this.fx.texts[i];
        t.life -= dt;
        t.y -= 44 * dt;
        if (t.life <= 0) { this.fx.texts.splice(i, 1); }
      }

      if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 24);
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }

    drawGlow(ctx, sprite, x, y, size, alpha) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, x - size * 0.5, y - size * 0.5, size, size);
      ctx.restore();
    }

    updateLight(state,ui) {
      const active=state.orbs.find(o=>o.alive);
      const px=active?active.x:ui.aim?.active?ui.aim.pullX:state.launcher.x;
      const py=active?active.y:ui.aim?.active?ui.aim.pullY:state.launcher.y;
      // Dynamic world-space key lamp. Hold steady on reduced motion.
      const ease=this.reducedMotion?1:1-Math.exp(-Math.max(this.fxDt,1/240)*15);
      this.lightX+=(px-this.lightX)*ease;this.lightY+=(py-this.lightY)*ease;
      const canMove=!this.reducedMotion&&!!active&&!ui.aim?.active&&!ui.overlayOpen;
      if (canMove) {
        const f=1-Math.exp(-this.fxDt*9);
        this.cameraX+=(Math.max(-4,Math.min(4,(CONFIG.WIDTH*.5-active.x)*.007))-this.cameraX)*f;
        this.cameraY+=(Math.max(-3,Math.min(3,(CONFIG.HEIGHT*.5-active.y)*.007))-this.cameraY)*f;
      } else this.cameraX=this.cameraY=0;
      return canMove;
    }

    drawLightPools(ctx,state) {
      const p=CONFIG.ARENA_PAD;
      ctx.save();ctx.beginPath();ctx.rect(p,p,CONFIG.WIDTH-2*p,CONFIG.HEIGHT-2*p);ctx.clip();
      // Broad directional overhead illumination plus moving in-scene light from charged orbs.
      let g=ctx.createRadialGradient(CONFIG.WIDTH*.3,CONFIG.HEIGHT*.19,35,CONFIG.WIDTH*.3,CONFIG.HEIGHT*.19,620);
      g.addColorStop(0,'rgba(146,190,239,.13)');g.addColorStop(.52,'rgba(76,111,174,.06)');g.addColorStop(1,'rgba(76,111,174,0)');
      ctx.fillStyle=g;ctx.fillRect(p,p,CONFIG.WIDTH-2*p,CONFIG.HEIGHT-2*p);
      g=ctx.createRadialGradient(this.lightX,this.lightY,5,this.lightX,this.lightY,265);
      g.addColorStop(0,'rgba(44,225,255,.22)');g.addColorStop(.48,'rgba(31,165,241,.10)');g.addColorStop(1,'rgba(31,165,241,0)');
      ctx.fillStyle=g;ctx.fillRect(this.lightX-265,this.lightY-265,530,530);
      for(let i=1;i<Math.min(4,state.orbs.length);i++){
        const o=state.orbs[i];if(o.alive)this.drawGlow(ctx,o.isSplitChild?this.glows.green:this.glows.cyan,o.x,o.y,245,.20);
      }
      // Warm/cool accent pools anchored to active gameplay geometry.
      for(const q of state.prisms)if(q.alive)this.drawGlow(ctx,q.hp>=2?this.glows.purple:this.glows.cyan,q.x,q.y,q.r*6.2,.13);
      ctx.restore();
    }

    drawProjectedShadows(ctx,state) {
      const p=CONFIG.ARENA_PAD;
      ctx.save();ctx.beginPath();ctx.rect(p,p,CONFIG.WIDTH-2*p,CONFIG.HEIGHT-2*p);ctx.clip();
      const offset=(x,y,extent)=>{
        const dx=x-this.lightX,dy=y-this.lightY,dist=Math.hypot(dx,dy)||1;
        const reach=4+Math.min(12,dist*.022)+extent*.04;
        return [dx/dist*reach,dy/dist*reach];
      };
      // Draw the shadows at the actual moved object positions. No collision geometry changes.
      const box=w=>{
        const [sx,sy]=offset(w.x,w.y,Math.min(w.w,w.h));
        ctx.save();ctx.translate(w.x+sx,w.y+sy);ctx.rotate(w.angle||0);
        // Layered soft edges instead of expensive full-canvas blur passes.
        ctx.fillStyle='rgba(1,5,13,.12)';ctx.fillRect(-w.w*.5-5,-w.h*.5-5,w.w+10,w.h+10);
        ctx.fillStyle='rgba(1,5,13,.32)';ctx.fillRect(-w.w*.5-2,-w.h*.5-2,w.w+4,w.h+4);ctx.restore();
      };
      for(const w of state.walls)box(w);
      for(const w of state.gates)box({x:w.cx,y:w.cy,w:w.w,h:w.h,angle:w.angle});
      for(const w of state.glass)if(w.alive)box(w);
      const disc=o=>{
        const [sx,sy]=offset(o.x,o.y,o.r);
        ctx.save();ctx.translate(o.x+sx,o.y+sy);
        const a=Math.atan2(sy,sx);ctx.rotate(a);ctx.scale(1.35,.85);
        const rad=o.r+7,g=ctx.createRadialGradient(0,0,o.r*.28,0,0,rad);
        g.addColorStop(0,'rgba(1,5,13,.55)');g.addColorStop(.48,'rgba(1,5,13,.38)');g.addColorStop(1,'rgba(1,5,13,0)');
        ctx.fillStyle=g;ctx.fillRect(-rad,-rad,rad*2,rad*2);ctx.restore();
      };
      for(const q of state.prisms)if(q.alive)disc(q);
      for(const q of state.bumpers)disc(q);
      for(const q of state.bombs)if(q.alive)disc(q);
      for(const q of state.wells)disc(q);
      for(const q of state.splitters)if(!q.used)disc(q);
      ctx.restore();
    }

    render(state, ui) {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Full-viewport ambient deep gradient so letterbox areas feel seamless!
      const bg = ctx.createRadialGradient(
        this.viewW * 0.5, this.viewH * 0.45, 20,
        this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72
      );
      bg.addColorStop(0, C.bgGlow);
      bg.addColorStop(0.55, C.bgMid);
      bg.addColorStop(1, C.bgDeep);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Cinematic drift/recoil is visual only, and held perfectly still while aiming.
      const canMove=this.updateLight(state,ui);
      const shakeX=canMove?Math.sin(this.fxTime*27)*this.shakeMag*.43+this.cameraX:0;
      const shakeY=canMove?Math.sin(this.fxTime*32+1.7)*this.shakeMag*.34+this.cameraY:0;
      ctx.translate(this.offsetX + shakeX * this.scale, this.offsetY + shakeY * this.scale);
      ctx.scale(this.scale, this.scale);

      this.drawBackgroundGrid(ctx, state.time);
      this.drawLightPools(ctx,state);
      this.drawProjectedShadows(ctx,state);
      this.drawArenaFrame(ctx, state.time);

      // Field rings (wells & bomb preview ranges)
      this.drawWells(ctx, state.wells, state.time);
      this.drawPortalLinks(ctx, state.portals, state.time);
      this.drawGateRails(ctx, state.gates);

      // Golden unlocked hint trajectory (drawn behind active aim)
      if (ui.hintPoints && ui.hintPoints.length > 1 && state.orbs.length === 0) {
        this.drawTrajectory(ctx, ui.hintPoints, true, state.time);
      }

      // Live aim preview trajectory
      if (ui.aim && ui.aim.active && ui.aim.points && ui.aim.points.length > 1) {
        this.drawTrajectory(ctx, ui.aim.points, false, state.time);
      }

      // Solid & hazard walls, glass, gates
      this.drawWalls(ctx, state.walls, state.time);
      this.drawWalls(
        ctx,
        state.gates.map((g) => ({ x: g.cx, y: g.cy, w: g.w, h: g.h, angle: g.angle, kind: g.kind })),
        state.time
      );
      this.drawGlass(ctx, state.glass);

      // Interactive entities
      this.drawBumpers(ctx, state.bumpers, state.time);
      this.drawPortals(ctx, state.portals, state.time);
      this.drawSplitters(ctx, state.splitters, state.time);
      this.drawBombs(ctx, state.bombs, state.time);
      this.drawMotes(ctx, state.motes, state.time);
      this.drawPrisms(ctx, state.prisms, state.time);

      // Launcher & slingshot band
      this.drawLauncher(ctx, state, ui);

      // Active orbs & comet trails
      this.drawOrbs(ctx, state.orbs);

      // Particles, shockwaves, floating popups
      this.drawFX(ctx);

      // Level 1 visual drag onboarding cue
      if (ui.showOnboarding && !ui.aim.active && state.orbs.length === 0 && !ui.overlayOpen) {
        this.drawOnboardingHand(ctx, state.launcher, state.time);
      }

      // Screen flash overlay
      if (!this.reducedMotion && this.flashAlpha > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = this.flashAlpha;
        ctx.fillStyle = this.flashColor;
        ctx.fillRect(CONFIG.ARENA_PAD, CONFIG.ARENA_PAD, CONFIG.WIDTH - CONFIG.ARENA_PAD * 2, CONFIG.HEIGHT - CONFIG.ARENA_PAD * 2);
        ctx.restore();
      }

      // Final restrained color-grade pass in viewport space, never applied to DOM controls.
      ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.drawImage(this.gradeMap,0,0,this.viewW,this.viewH);
      ctx.restore();
    }

    drawBackgroundGrid(ctx, t) {
      const pad = CONFIG.ARENA_PAD;
      const w = CONFIG.WIDTH - pad * 2;
      const h = CONFIG.HEIGHT - pad * 2;

      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, pad, w, h);
      ctx.clip();

      // Brushed composite floor with original cached reflectance/roughness detail.
      const floor=ctx.createLinearGradient(pad,pad,pad+w,pad+h);
      floor.addColorStop(0,'#24314c');floor.addColorStop(.43,'#141e35');floor.addColorStop(1,'#11172c');
      ctx.fillStyle=floor;ctx.fillRect(pad,pad,w,h);
      ctx.save();ctx.globalAlpha=.37;ctx.fillStyle=this.floorMaterial;ctx.fillRect(pad,pad,w,h);ctx.restore();
      ctx.strokeStyle='rgba(126,169,212,.09)';ctx.lineWidth=1;
      for(let x=pad+144;x<pad+w;x+=144){ctx.beginPath();ctx.moveTo(x,pad);ctx.lineTo(x,pad+h);ctx.stroke();}
      for(let y=pad+144;y<pad+h;y+=144){ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(pad+w,y);ctx.stroke();}


      // Crisp blueprint grid
      const step = 48;
      const ox = 0;
      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = pad - step + ox; x <= pad + w + step; x += step) {
        ctx.moveTo(x, pad);
        ctx.lineTo(x, pad + h);
      }
      for (let y = pad; y <= pad + h; y += step) {
        ctx.moveTo(pad, y);
        ctx.lineTo(pad + w, y);
      }
      ctx.stroke();

      // Ambient drifting particles
      for (let i = 0; i < this.fx.ambient.length; i++) {
        const a = this.fx.ambient[i];
        ctx.globalAlpha = a.alpha;
        ctx.fillStyle = a.hue;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    drawArenaFrame(ctx, t) {
      const p = CONFIG.ARENA_PAD;
      const w = CONFIG.WIDTH - p * 2;
      const h = CONFIG.HEIGHT - p * 2;

      ctx.save();
      // Subtle outer glow border
      ctx.strokeStyle = 'rgba(82, 115, 184, 0.28)';
      ctx.lineWidth = 8;
      ctx.strokeRect(p, p, w, h);

      // Anodized, chamfered rim with a lit face and darker inset lip.
      const rail=ctx.createLinearGradient(p,p,p+w,p+h);
      rail.addColorStop(0,'#3c6c9e');rail.addColorStop(.35,'#203e68');
      rail.addColorStop(.72,'#33567d');rail.addColorStop(1,'#182746');
      ctx.strokeStyle=rail;ctx.lineWidth=7;ctx.strokeRect(p,p,w,h);
      ctx.strokeStyle='#162d4d';ctx.lineWidth=2;ctx.strokeRect(p+4,p+4,w-8,h-8);
      ctx.strokeStyle='#78a4db';ctx.lineWidth=1.6;ctx.strokeRect(p-2,p-2,w+4,h+4);

      // Glowing corner brackets
      const pulse = 0.72 + Math.sin(t * 2.2) * 0.22;
      ctx.strokeStyle = `rgba(45, 245, 255, ${pulse})`;
      ctx.lineWidth = 3.5;
      const b = 24;
      const corners = [
        [p, p, 1, 1],
        [p + w, p, -1, 1],
        [p, p + h, 1, -1],
        [p + w, p + h, -1, -1],
      ];
      ctx.beginPath();
      for (const [cx, cy, dx, dy] of corners) {
        ctx.moveTo(cx + dx * b, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * b);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawWalls(ctx, walls, t) {
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        ctx.save();
        ctx.translate(w.x, w.y);
        ctx.rotate(w.angle || 0);
        const hw = w.w * 0.5;
        const hh = w.h * 0.5;

        if (w.kind === 'hazard') {
          const pulse = 0.65 + Math.sin(t * 9 + i) * 0.25;
          ctx.fillStyle = `rgba(255, 59, 92, ${0.24 + pulse * 0.14})`;
          ctx.fillRect(-hw - 5, -hh - 5, w.w + 10, w.h + 10);

          ctx.fillStyle = '#3d0c1c';
          ctx.fillRect(-hw, -hh, w.w, w.h);

          // Warning diagonal stripes
          ctx.save();
          ctx.beginPath();
          ctx.rect(-hw, -hh, w.w, w.h);
          ctx.clip();
          ctx.strokeStyle = `rgba(255, 70, 100, ${0.5 + pulse * 0.4})`;
          ctx.lineWidth = 5;
          const span = Math.max(w.w, w.h) + 60;
          const shift = (t * 26) % 24;
          for (let d = -span; d < span; d += 24) {
            ctx.beginPath();
            ctx.moveTo(d + shift, -span);
            ctx.lineTo(d + shift - 40, span);
            ctx.stroke();
          }
          ctx.restore();

          ctx.strokeStyle = C.hazard;
          ctx.lineWidth = 2.6;
          ctx.strokeRect(-hw, -hh, w.w, w.h);
        } else {
          // Soft outer rim glow
          ctx.strokeStyle = 'rgba(100, 148, 255, 0.22)';
          ctx.lineWidth = 7;
          ctx.strokeRect(-hw, -hh, w.w, w.h);

          // Anodized metal slab: tint, brushed roughness and a dynamic specular band.
          const ang=w.angle||0,c=Math.cos(ang),n=Math.sin(ang),dx=this.lightX-w.x,dy=this.lightY-w.y;
          const lx=dx*c+dy*n,ly=-dx*n+dy*c,d=Math.hypot(lx,ly)||1;
          const gx=lx/d*hw,gy=ly/d*hh,grad=ctx.createLinearGradient(gx,gy,-gx,-gy);
          grad.addColorStop(0,'#5a7493');grad.addColorStop(.24,'#394d73');grad.addColorStop(.5,'#283c60');grad.addColorStop(1,'#142038');
          ctx.fillStyle=grad;ctx.fillRect(-hw,-hh,w.w,w.h);
          ctx.save();ctx.globalAlpha=.62;ctx.fillStyle=this.brushMaterial;ctx.fillRect(-hw,-hh,w.w,w.h);ctx.restore();
          const spec=ctx.createRadialGradient(gx*.65,gy*.65,0,gx*.65,gy*.65,Math.max(hw,hh)*1.5+5);
          spec.addColorStop(0,'rgba(123,238,255,.27)');spec.addColorStop(.44,'rgba(123,238,255,.08)');spec.addColorStop(1,'rgba(123,238,255,0)');
          ctx.fillStyle=spec;ctx.fillRect(-hw,-hh,w.w,w.h);


          ctx.strokeStyle = C.wallHighlight;
          ctx.lineWidth = 2.2;
          ctx.strokeRect(-hw, -hh, w.w, w.h);

          // Inner specular bevel
          ctx.strokeStyle = 'rgba(143, 180, 255, 0.24)';
          ctx.lineWidth = 1;
          if (w.w > 10 && w.h > 10) {
            ctx.strokeRect(-hw + 4, -hh + 4, w.w - 8, w.h - 8);
          }
        }
        ctx.restore();
      }
    }

    drawGateRails(ctx, gates) {
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (!g.dx && !g.dy) continue;
        ctx.save();
        ctx.setLineDash([7, 9]);
        ctx.strokeStyle = g.kind === 'hazard' ? 'rgba(255, 59, 92, 0.35)' : 'rgba(125, 162, 255, 0.35)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(g.x - g.dx, g.y - g.dy);
        ctx.lineTo(g.x + g.dx, g.y + g.dy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = g.kind === 'hazard' ? 'rgba(255,59,92,0.55)' : 'rgba(125,162,255,0.55)';
        ctx.beginPath();
        ctx.arc(g.x - g.dx, g.y - g.dy, 4, 0, Math.PI * 2);
        ctx.arc(g.x + g.dx, g.y + g.dy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawGlass(ctx, glassList) {
      for (let i = 0; i < glassList.length; i++) {
        const g = glassList[i];
        if (!g.alive) continue;
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angle || 0);
        const hw = g.w * 0.5;
        const hh = g.h * 0.5;
        const strong = g.hp >= 2;
        const base = strong ? C.glassStrong : C.glass;

        const glassGrad=ctx.createLinearGradient(-hw,-hh,hw,hh);
        glassGrad.addColorStop(0,strong?'rgba(255,126,71,.54)':'rgba(255,225,153,.44)');
        glassGrad.addColorStop(.37,'rgba(255,210,130,.10)');glassGrad.addColorStop(.8,'rgba(255,174,77,.28)');glassGrad.addColorStop(1,'rgba(255,225,170,.42)');
        ctx.fillStyle=(!this.reducedMotion&&g.hitFlash>0.2)?'rgba(255,255,255,.55)':glassGrad;
        ctx.fillRect(-hw,-hh,g.w,g.h);
        ctx.fillStyle='rgba(255,248,205,.08)';ctx.fillRect(-hw+3,-hh+3,Math.max(0,g.w-6),Math.max(0,g.h*.28-3));

        ctx.strokeStyle = base;
        ctx.lineWidth = strong ? 3.2 : 2.2;
        ctx.strokeRect(-hw, -hh, g.w, g.h);

        // Specular diagonal glint
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.48)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh + 12);
        ctx.lineTo(hw - 4, -hh + 4);
        ctx.stroke();

        // Cracks if damaged
        if (g.maxHp >= 2 && g.hp === 1) {
          ctx.strokeStyle = 'rgba(255, 242, 210, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-hw * 0.5, -hh * 0.35);
          ctx.lineTo(0, 0);
          ctx.lineTo(hw * 0.6, hh * 0.3);
          ctx.moveTo(0, 0);
          ctx.lineTo(-hw * 0.3, hh * 0.55);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawBumpers(ctx, bumpers, t) {
      for (let i = 0; i < bumpers.length; i++) {
        const b = bumpers[i];
        const r = b.r * (1 + b.kick * 0.24 + Math.sin(t * 4 + i) * 0.03);
        this.drawGlow(ctx, this.glows.green, b.x, b.y, r * 3.2, 0.36 + b.kick * 0.3);
        ctx.save();
        const dx=this.lightX-b.x,dy=this.lightY-b.y,d=Math.hypot(dx,dy)||1;
        const g=ctx.createRadialGradient(b.x+dx/d*r*.5,b.y+dy/d*r*.5,1,b.x,b.y,r);
        g.addColorStop(0,'#7cd2ad');g.addColorStop(.42,'#326356');g.addColorStop(1,'#102a26');ctx.fillStyle=g;
        ctx.strokeStyle = b.kick > 0.2 ? '#e9fff6' : C.bumper;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(61, 245, 181, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.58, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = C.bumper;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawWells(ctx, wells, t) {
      for (let i = 0; i < wells.length; i++) {
        const wl = wells[i];
        const isRep = wl.kind === 'repulsor';
        const col = isRep ? C.repulsor : C.gravity;
        const glow = isRep ? this.glows.magenta : this.glows.purple;

        // Subtle field boundary
        ctx.save();
        ctx.strokeStyle = isRep ? 'rgba(255, 79, 216, 0.20)' : 'rgba(157, 92, 255, 0.22)';
        ctx.setLineDash([8, 10]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(wl.x, wl.y, wl.range, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Animated pulsing concentric wave rings
        for (let k = 0; k < 3; k++) {
          const p = ((t * 0.72 + k / 3) % 1);
          const frac = isRep ? p : (1 - p);
          const rad = wl.r + frac * (wl.range - wl.r) * 0.72;
          ctx.strokeStyle = col;
          ctx.globalAlpha = (1 - Math.abs(p - 0.5) * 2) * 0.34;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(wl.x, wl.y, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.restore();

        this.drawGlow(ctx, glow, wl.x, wl.y, wl.r * 5.2, 0.55);

        ctx.save();
        ctx.translate(wl.x, wl.y);
        ctx.rotate(t * (isRep ? -1.8 : 2.1));

        ctx.fillStyle = isRep ? '#3b0c34' : C.gravityCore;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, wl.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spiral arcs
        ctx.strokeStyle = isRep ? '#ffd1f5' : '#decaff';
        ctx.lineWidth = 2.2;
        for (let a = 0; a < 3; a++) {
          const ang = (a * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, wl.r * 0.58, ang, ang + 0.9);
          ctx.stroke();
        }
        ctx.fillStyle = isRep ? '#fff0fc' : '#0b0317';
        ctx.beginPath();
        ctx.arc(0, 0, wl.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawPortalLinks(ctx, portals, t) {
      for (let i = 0; i < portals.length; i++) {
        const pt = portals[i];
        ctx.save();
        ctx.setLineDash([6, 12]);
        ctx.lineDashOffset = -t * 28;
        ctx.strokeStyle = 'rgba(130, 240, 220, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pt.x1, pt.y1);
        ctx.lineTo(pt.x2, pt.y2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    drawPortals(ctx, portals, t) {
      for (let i = 0; i < portals.length; i++) {
        const pt = portals[i];
        this._drawSinglePortal(ctx, pt.x1, pt.y1, pt.r, C.portalA, this.glows.teal, pt.exitAngle1, pt.flash1, t);
        this._drawSinglePortal(ctx, pt.x2, pt.y2, pt.r, C.portalB, this.glows.coral, pt.exitAngle2, pt.flash2, -t * 1.1);
      }
    }

    _drawSinglePortal(ctx, x, y, r, color, glow, exitAngle, flash, t) {
      const rr = r * (1 + flash * 0.28);
      this.drawGlow(ctx, glow, x, y, rr * 3.8, 0.45 + flash * 0.35);

      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(9, 14, 30, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(t * 2.4);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.rotate(-t * 4.2);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 11]);
      ctx.beginPath();
      ctx.arc(0, 0, rr * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Exit chevron indicator if portal redirects orb direction
      if (exitAngle !== null) {
        const dist = rr + 14;
        const ax = x + Math.cos(exitAngle) * dist;
        const ay = y + Math.sin(exitAngle) * dist;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(exitAngle);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-6, -7);
        ctx.lineTo(5, 0);
        ctx.lineTo(-6, 7);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawSplitters(ctx, splitters, t) {
      for (let i = 0; i < splitters.length; i++) {
        const sp = splitters[i];
        if (sp.used) continue;
        const r = sp.r * (1 + Math.sin(t * 4.5 + i) * 0.06);
        this.drawGlow(ctx, this.glows.split, sp.x, sp.y, r * 3.6, 0.45);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.fillStyle = '#0d2e1b';
        ctx.strokeStyle = C.splitter;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Fork symbol inside
        ctx.strokeStyle = '#d4ffe0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, 0);
        ctx.lineTo(0, 0);
        ctx.lineTo(r * 0.42, -r * 0.36);
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.42, r * 0.36);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawBombs(ctx, bombs, t) {
      for (let i = 0; i < bombs.length; i++) {
        const bm = bombs[i];
        if (!bm.alive) continue;
        const pulse = Math.sin(t * 6.5 + i) * 0.5 + 0.5;

        // Subtle blast radius guide ring
        ctx.save();
        ctx.strokeStyle = `rgba(255, 138, 43, ${0.14 + pulse * 0.1})`;
        ctx.setLineDash([6, 10]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bm.x, bm.y, bm.blastR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        const r = bm.r * (1 + pulse * 0.08);
        this.drawGlow(ctx, this.glows.orange, bm.x, bm.y, r * 4.2, 0.55 + pulse * 0.25);

        ctx.save();
        ctx.translate(bm.x, bm.y);
        ctx.fillStyle = '#3b1505';
        ctx.strokeStyle = C.bomb;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spiked inner core star
        ctx.rotate(t * 1.4);
        ctx.fillStyle = '#ffe59c';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? r * 0.62 : r * 0.28;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    drawMotes(ctx, motes, t) {
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        if (!m.alive) continue;
        const bob = Math.sin(t * 3.4 + m.phase) * 3;
        this.drawGlow(ctx, this.glows.gold, m.x, m.y + bob, m.r * 4.2, 0.45);
        ctx.save();
        ctx.translate(m.x, m.y + bob);
        ctx.rotate(t * 1.8 + m.phase);
        ctx.fillStyle = C.mote;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? m.r * 1.08 : m.r * 0.4;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    drawPrisms(ctx, prisms, t) {
      for (let i = 0; i < prisms.length; i++) {
        const p = prisms[i];
        if (!p.alive) continue;
        const strong = p.hp >= 2;
        const pulse = 1 + Math.sin(t * 3.6 + p.pulsePhase) * 0.055;
        const r = p.r * pulse;
        const glow = strong ? this.glows.purple : this.glows.cyan;
        const col = !this.reducedMotion&&p.hitFlash > 0.2 ? '#ffffff' : (strong ? '#9ba8ff' : C.prismPrimary);

        this.drawGlow(ctx, glow, p.x, p.y, r * 4.2, 0.56);

        ctx.save();
        ctx.translate(p.x, p.y);
        const rotation=t*.75+p.pulsePhase*.3;ctx.rotate(rotation);

        // Armored outer ring for 2-HP prism
        if (strong) {
          ctx.strokeStyle = 'rgba(170, 185, 255, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
          ctx.stroke();
        }

        const sides = p.shape === 'diamond' ? 4 : 6;
        ctx.beginPath();
        for (let k = 0; k < sides; k++) {
          const ang = (k * Math.PI * 2) / sides - Math.PI * 0.5;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();

        // Faceted dielectric crystal: reflectance intensity changes with the nearest moving lamp.
        const dx=this.lightX-p.x,dy=this.lightY-p.y;
        const angle=Math.atan2(dy,dx)-rotation,lx=Math.cos(angle)*r,ly=Math.sin(angle)*r;
        const grad=ctx.createLinearGradient(lx,ly,-lx,-ly);
        grad.addColorStop(0,'#efffff');grad.addColorStop(.25,col);grad.addColorStop(.75,strong?'#545bd9':'#048298');
        grad.addColorStop(1,strong?'#292b76':'#07485d');ctx.fillStyle=grad;ctx.fill();
        // Explicit translucent facets suggest depth while keeping exact gameplay silhouette.
        for(let k=0;k<sides;k++){
          const a=(k*Math.PI*2)/sides-Math.PI*.5,bb=((k+1)*Math.PI*2)/sides-Math.PI*.5;
          const light=Math.cos((a+bb)*.5-angle);
          ctx.fillStyle=light>0?'rgba(246,255,255,'+(.07+light*.22)+')':'rgba(4,20,53,'+(.04-light*.18)+')';
          ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(bb)*r,Math.sin(bb)*r);ctx.closePath();ctx.fill();
        }
        // Rebuild outline after individual facets.
        ctx.beginPath();
        for(let k=0;k<sides;k++){
          const a=(k*Math.PI*2)/sides-Math.PI*.5;const x=Math.cos(a)*r,y=Math.sin(a)*r;
          if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }
        ctx.closePath();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Inner crystal facet diamond
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.48);
        ctx.lineTo(r * 0.36, 0);
        ctx.lineTo(0, r * 0.48);
        ctx.lineTo(-r * 0.36, 0);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    }

    drawTrajectory(ctx, points, isHint, t) {
      ctx.save();
      for (let i = 1; i < points.length; i++) {
        const pt = points[i];
        if (pt.jumped) continue;
        const frac = i / points.length;
        if (isHint) {
          const pulse = 0.42 + Math.sin(t * 6 - i * 0.35) * 0.25;
          ctx.globalAlpha = pulse * (1 - frac * 0.5);
          ctx.fillStyle = C.hintGold;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const alpha = (1 - frac * 0.85) * 0.92;
          const rad = Math.max(2.1, 5.2 * (1 - frac * 0.58));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = frac < 0.35 ? '#ffffff' : C.prismPrimary;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawLauncher(ctx, state, ui) {
      const lx = state.launcher.x;
      const ly = state.launcher.y;
      const aim = ui.aim;
      const ready = state.orbs.length === 0 && state.shotsLeft > 0;

      // Subtle anchor rings
      ctx.save();
      ctx.strokeStyle = 'rgba(89, 232, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 34, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(89, 232, 255, 0.48)';
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw elastic neon bands while pulling
      if (aim && aim.active) {
        const px = aim.pullX;
        const py = aim.pullY;
        const power = aim.powerRatio;
        const bandCol = power > 0.82 ? '#ff5fd2' : (power > 0.52 ? '#ffe066' : C.slingBand);

        // Two lateral slingshot anchor posts perpendicular to aim
        const ang = Math.atan2(ly - py, lx - px);
        const perpX = Math.cos(ang + Math.PI * 0.5) * 18;
        const perpY = Math.sin(ang + Math.PI * 0.5) * 18;

        ctx.strokeStyle = bandCol;
        ctx.lineWidth = 3.5 + power * 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lx + perpX, ly + perpY);
        ctx.lineTo(px, py);
        ctx.lineTo(lx - perpX, ly - perpY);
        ctx.stroke();

        // Power gauge ring
        ctx.strokeStyle = bandCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(lx, ly, 42, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * power);
        ctx.stroke();

        // Pulled orb sitting in the sling
        this.drawGlow(ctx, this.glows.cyan, px, py, 56 + power * 24, 0.72);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, CONFIG.ORB_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      } else if (ready) {
        // Ready idle orb hovering gently on pad
        const bob = Math.sin(state.time * 4) * 2.5;
        this.drawGlow(ctx, this.glows.cyan, lx, ly + bob, 54, 0.65);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(lx, ly + bob, CONFIG.ORB_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawOrbs(ctx, orbs) {
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        if (!o.alive) continue;

        // Luminous tapering comet trail
        if (o.trail && o.trail.length > 1) {
          ctx.save();
          ctx.lineCap = 'round';
          for (let k = 1; k < o.trail.length; k++) {
            const p0 = o.trail[k - 1];
            const p1 = o.trail[k];
            const frac = k / o.trail.length;
            ctx.strokeStyle = o.isSplitChild ? C.splitter : C.orbTrail;
            ctx.globalAlpha = frac * 0.62;
            ctx.lineWidth = Math.max(1.5, o.r * 1.65 * frac);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Glow + crisp white-hot core
        this.drawGlow(ctx, o.isSplitChild ? this.glows.split : this.glows.cyan, o.x, o.y, 64, 0.78);
        ctx.save();
        const dx=this.lightX-o.x,dy=this.lightY-o.y,d=Math.hypot(dx,dy)||1;
        const g=ctx.createRadialGradient(o.x+dx/d*o.r*.42,o.y+dy/d*o.r*.42,.1,o.x,o.y,o.r);
        g.addColorStop(0,'#fff');g.addColorStop(.64,'#e0ffff');g.addColorStop(.9,o.isSplitChild?'#7affac':'#63dfff');g.addColorStop(1,'#296b91');
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.fill();
        ctx.restore();
      }
    }

    drawFX(ctx) {
      // Shockwave rings
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.fx.rings.length; i++) {
        const r = this.fx.rings[i];
        const p = 1 - r.life / r.maxLife;
        const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - p) * (1 - p));
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1, r.width * (1 - p * 0.7));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Sparks & shards
      for (let i = 0; i < this.fx.sparks.length; i++) {
        const s = this.fx.sparks[i];
        const alpha = Math.max(0, s.life / s.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        if (s.shape === 'shard') {
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.65, 0);
          ctx.lineTo(0, s.size * 0.85);
          ctx.lineTo(-s.size * 0.5, 0);
          ctx.closePath();
          ctx.fill();
        } else if (s.shape === 'streak') {
          ctx.fillRect(-s.size * 1.4, -1.5, s.size * 2.8, 3);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, s.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();

      // Floating score/combo texts
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.fx.texts.length; i++) {
        const t = this.fx.texts[i];
        const p = 1 - t.life / t.maxLife;
        const alpha = p < 0.2 ? p / 0.2 : (1 - (p - 0.2) / 0.8);
        const pop = p < 0.14 ? 0.75 + (p / 0.14) * 0.35 : 1.0;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `800 ${Math.round(22 * t.scale * pop)}px "Segoe UI", system-ui, sans-serif`;
        ctx.strokeStyle = 'rgba(5, 8, 20, 0.88)';
        ctx.lineWidth = 5;
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    drawOnboardingHand(ctx, launcher, t) {
      const cycle = (t % 2.1) / 2.1;
      const pull = cycle < 0.65 ? Math.sin((cycle / 0.65) * Math.PI * 0.5) * 98 : 98;
      const alpha = cycle < 0.75 ? Math.min(1, cycle * 4) : (1 - cycle) / 0.25;
      const hx = launcher.x - pull * 0.96;
      const hy = launcher.y + pull * 0.18;

      ctx.save();
      ctx.globalAlpha = alpha * 0.82;
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([5, 6]);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(launcher.x, launcher.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(45, 245, 255, 0.28)';
      ctx.strokeStyle = '#2df5ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(hx, hy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  root.PrismSling = root.PrismSling || {};
  root.PrismSling.Renderer = Renderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);

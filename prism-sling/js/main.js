/* global window, document, requestAnimationFrame */
(function (root) {
  'use strict';

  const { CONFIG, CrazyGamesBridge, AudioEngine, Physics, LEVELS, HINTS, Renderer } = root.PrismSling;

  // --- Persistent Save State ---
  function defaultSave() {
    return {
      unlockedLevel: 1, // 1-indexed
      stars: {},        // { [levelId]: 1..3 }
      bestScores: {},   // { [levelId]: number }
      muted: false,
    };
  }

  function loadSave() {
    try {
      const raw = CrazyGamesBridge.loadData(CONFIG.SAVE_KEY);
      if (!raw) return defaultSave();
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(parsed.unlockedLevel) || 1)),
        stars: parsed.stars && typeof parsed.stars === 'object' ? parsed.stars : {},
        bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
        muted: Boolean(parsed.muted),
      };
    } catch (_e) {
      return defaultSave();
    }
  }

  function persistSave() {
    try {
      CrazyGamesBridge.saveData(CONFIG.SAVE_KEY, JSON.stringify(save));
    } catch (_e) { /* noop */ }
  }

  function totalStars() {
    let sum = 0;
    for (const lvl of LEVELS) sum += save.stars[lvl.id] || 0;
    return sum;
  }

  // --- DOM refs ---
  const canvas = document.getElementById('game-canvas');
  const hud = document.getElementById('hud');
  const bottomBar = document.getElementById('bottom-bar');
  const tipPill = document.getElementById('tip-pill');
  const btnRecall = document.getElementById('btn-recall');

  const elLevelNum = document.getElementById('hud-level-num');
  const elLevelName = document.getElementById('hud-level-name');
  const elShots = document.getElementById('hud-shots');
  const elPrisms = document.getElementById('hud-prisms');
  const elScore = document.getElementById('hud-score');
  const btnHint = document.getElementById('btn-hint');
  const btnHintLabel = document.getElementById('btn-hint-label');

  const overlayTitle = document.getElementById('overlay-title');
  const overlayLevels = document.getElementById('overlay-levels');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayWin = document.getElementById('overlay-win');
  const overlayFail = document.getElementById('overlay-fail');
  const overlayAd = document.getElementById('overlay-ad');

  const levelsGrid = document.getElementById('levels-grid');
  const levelsTotalStars = document.getElementById('levels-total-stars');
  const titleStars = document.getElementById('title-stars');

  // --- Game State ---
  let save = loadSave();
  const renderer = new Renderer(canvas);
  let currentLevelIdx = Math.min(LEVELS.length - 1, Math.max(0, save.unlockedLevel - 1));
  let state = Physics.cloneLevelState(LEVELS[currentLevelIdx]);
  let mode = 'title'; // 'title' | 'playing' | 'paused' | 'win' | 'fail' | 'levels'
  let prevModeBeforeLevels = 'title';

  let score = 0;
  let motesCollected = 0;
  let shotsTaken = 0;
  let failsOnCurrentLevel = 0;
  let hintUnlocked = false;
  let hintPoints = null;

  let hitStopTimer = 0;
  let pendingOutcome = null; // null | { kind: 'win'|'fail', timer: number }
  let accumulator = 0;
  let lastFrameTs = 0;
  let bonusShotUsedThisAttempt = false;

  // Pointer aiming state
  let activePointerId = null;
  let dragStartWorld = null;
  const aim = {
    active: false,
    pullX: 0,
    pullY: 0,
    launchVx: 0,
    launchVy: 0,
    powerRatio: 0,
    points: null,
  };

  // --- Helpers ---
  function syncMuteUI() {
    const muted = AudioEngine.muted;
    document.querySelectorAll('.icon-sound-on').forEach((el) => el.classList.toggle('hidden', muted));
    document.querySelectorAll('.icon-sound-off').forEach((el) => el.classList.toggle('hidden', !muted));
  }

  function updateTitleMeta() {
    const s = totalStars();
    titleStars.textContent = `★ ${s} / ${LEVELS.length * 3}`;
    levelsTotalStars.textContent = `★ ${s} / ${LEVELS.length * 3}`;
  }

  function hideAllOverlays() {
    overlayTitle.classList.add('hidden');
    overlayLevels.classList.add('hidden');
    overlayPause.classList.add('hidden');
    overlayWin.classList.add('hidden');
    overlayFail.classList.add('hidden');
  }

  function updateHUD() {
    const lvl = LEVELS[currentLevelIdx];
    elLevelNum.textContent = `LVL ${lvl.id}`;
    elLevelName.textContent = lvl.name;
    elShots.textContent = String(state.shotsLeft);
    elPrisms.textContent = String(Physics.countRemainingPrisms(state));
    elScore.textContent = String(score);

    const orbActive = Physics.getAliveOrbCount(state) > 0;
    btnRecall.classList.toggle('hidden', !orbActive || mode !== 'playing');
    tipPill.classList.toggle('hidden', orbActive || !lvl.tip || mode !== 'playing');
    if (lvl.tip) tipPill.textContent = lvl.tip;

    // Hint button state (free after 2 fails on the same level, or via rewarded ad)
    const freeHint = failsOnCurrentLevel >= 2 || !CrazyGamesBridge.hasRewardedAdsAvailable();
    btnHint.classList.toggle('active', hintUnlocked);
    btnHintLabel.textContent = hintUnlocked ? 'Hint On' : (freeHint ? 'Hint' : 'Hint (AD)');
  }

  function computeHintPoints() {
    const lvl = LEVELS[currentLevelIdx];
    const h = HINTS[lvl.id];
    if (!h) return null;
    const pull = CONFIG.MIN_PULL + (CONFIG.MAX_PULL - CONFIG.MIN_PULL) * h.power;
    const speed = Math.max(CONFIG.MIN_LAUNCH_SPEED, pull * CONFIG.LAUNCH_SPEED_SCALE);
    const rad = (h.angleDeg * Math.PI) / 180;
    const vx = Math.cos(rad) * speed;
    const vy = Math.sin(rad) * speed;
    return Physics.predictTrajectory(state, vx, vy, CONFIG.HINT_STEPS, 4);
  }

  function loadLevel(idx, keepFailCounter) {
    window.SiiContinue?.reset();
    currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    const lvl = LEVELS[currentLevelIdx];
    state = Physics.cloneLevelState(lvl);
    score = 0;
    motesCollected = 0;
    shotsTaken = 0;
    bonusShotUsedThisAttempt = false;
    pendingOutcome = null;
    hitStopTimer = 0;
    if (!keepFailCounter) failsOnCurrentLevel = 0;
    hintUnlocked = false;
    hintPoints = null;
    resetAim();
    renderer.clearLevelFX();
    updateHUD();
  }

  function startLevel(idx, keepFailCounter) {
    loadLevel(idx, keepFailCounter);
    mode = 'playing';
    hideAllOverlays();
    hud.classList.remove('hidden');
    bottomBar.classList.remove('hidden');
    updateHUD();
    CrazyGamesBridge.gameplayStart();
  }

  function resetAim() {
    activePointerId = null;
    dragStartWorld = null;
    aim.active = false;
    aim.points = null;
    aim.powerRatio = 0;
  }

  function buildLevelsGrid() {
    levelsGrid.innerHTML = '';
    for (let i = 0; i < LEVELS.length; i++) {
      const lvl = LEVELS[i];
      const unlocked = lvl.id <= save.unlockedLevel;
      const earned = save.stars[lvl.id] || 0;
      const btn = document.createElement('button');
      btn.className = 'level-tile';
      if (!unlocked) btn.classList.add('locked');
      if (i === currentLevelIdx && unlocked) btn.classList.add('current');
      btn.disabled = !unlocked;
      btn.title = unlocked ? `Level ${lvl.id}: ${lvl.name}` : 'Locked';

      const starsHtml = [1, 2, 3]
        .map((n) => `<span class="${n <= earned ? 'on' : ''}">★</span>`)
        .join('');
      const lockSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
      btn.innerHTML = `<span class="tile-num">${lvl.id}</span><span class="tile-stars">${unlocked ? starsHtml : lockSvg}</span>`;
      if (unlocked) {
        btn.addEventListener('click', () => {
          AudioEngine.unlock();
          AudioEngine.playClick();
          startLevel(i, false);
        });
      }
      levelsGrid.appendChild(btn);
    }
    updateTitleMeta();
  }

  function openLevelsModal(fromMode) {
    prevModeBeforeLevels = fromMode || mode;
    mode = 'levels';
    CrazyGamesBridge.gameplayStop();
    hideAllOverlays();
    buildLevelsGrid();
    overlayLevels.classList.remove('hidden');
  }

  function openPause() {
    if (mode !== 'playing') return;
    mode = 'paused';
    resetAim();
    CrazyGamesBridge.gameplayStop();
    const lvl = LEVELS[currentLevelIdx];
    document.getElementById('pause-level-label').textContent = `Level ${lvl.id} — ${lvl.name}`;
    overlayPause.classList.remove('hidden');
  }

  function closePause() {
    if (mode !== 'paused') return;
    mode = 'playing';
    overlayPause.classList.add('hidden');
    CrazyGamesBridge.gameplayStart();
  }

  function triggerWin() {
    mode = 'win';
    resetAim();
    CrazyGamesBridge.gameplayStop();

    const lvl = LEVELS[currentLevelIdx];
    const bonus = state.shotsLeft * CONFIG.SCORE_UNUSED_SHOT;
    const finalScore = score + bonus;
    score = finalScore;

    // 3 stars for clearing in 1 shot OR with >=2 shots left; 2 stars for 1 shot left or all motes; else 1 star
    const allMotes = lvl.motes && lvl.motes.length > 0 && motesCollected >= lvl.motes.length;
    let earnedStars = 1;
    if (shotsTaken <= 1 || state.shotsLeft >= 2) earnedStars = 3;
    else if (state.shotsLeft >= 1 || allMotes) earnedStars = 2;

    const prevStars = save.stars[lvl.id] || 0;
    const prevBest = save.bestScores[lvl.id] || 0;
    if (earnedStars > prevStars) save.stars[lvl.id] = earnedStars;
    if (finalScore > prevBest) save.bestScores[lvl.id] = finalScore;
    if (lvl.id >= save.unlockedLevel && lvl.id < LEVELS.length) {
      save.unlockedLevel = lvl.id + 1;
    }
    persistSave();
    updateTitleMeta();

    AudioEngine.playWin();
    if (earnedStars === 3 || lvl.id === LEVELS.length) {
      CrazyGamesBridge.happytime();
    }

    document.getElementById('win-kicker').textContent = lvl.id === LEVELS.length ? 'GAME COMPLETE!' : 'LEVEL CLEAR';
    document.getElementById('win-title').textContent = lvl.name;
    document.getElementById('win-score').textContent = String(finalScore);
    document.getElementById('win-best').textContent = String(save.bestScores[lvl.id]);
    document.getElementById('win-shots-left').textContent = String(state.shotsLeft);

    const starEls = document.querySelectorAll('#win-stars .star');
    starEls.forEach((el, i) => {
      el.classList.remove('earned');
      setTimeout(() => {
        if (i < earnedStars) el.classList.add('earned');
      }, 90 + i * 140);
    });

    const nextBtn = document.getElementById('btn-win-next');
    nextBtn.textContent = lvl.id === LEVELS.length ? 'All Levels' : 'Next Level';

    overlayWin.classList.remove('hidden');
    updateHUD();
  }

  function triggerFail() {
    mode = 'fail';
    resetAim();
    failsOnCurrentLevel += 1;
    CrazyGamesBridge.gameplayStop();
    AudioEngine.playFail();

    const rem = Physics.countRemainingPrisms(state);
    document.getElementById('fail-title').textContent = rem === 1 ? 'So Close!' : 'Try Again';
    document.getElementById('fail-sub').textContent = `${rem} prism${rem === 1 ? '' : 's'} remaining`;

    const bonusBtn = document.getElementById('btn-bonus-shot');
    bonusBtn.classList.toggle('hidden', bonusShotUsedThisAttempt || !CrazyGamesBridge.hasRewardedAdsAvailable());

    overlayFail.classList.remove('hidden');
    const watch = document.getElementById('sii-continue');
    if (watch && !bonusShotUsedThisAttempt) window.SiiContinue?.offer(
      'prism-sling-shot', watch, overlayFail,
      () => mode === 'fail' && !overlayFail.classList.contains('hidden') && !bonusShotUsedThisAttempt,
      () => {
        bonusShotUsedThisAttempt = true;
        state.shotsLeft += 1;
        state.orbs = [];
        pendingOutcome = null;
        mode = 'playing';
        overlayFail.classList.add('hidden');
        updateHUD();
        CrazyGamesBridge.gameplayStart();
      }, AudioEngine.ctx);
    updateHUD();
  }

  function recallActiveOrbs() {
    if (mode !== 'playing') return;
    if (Physics.getAliveOrbCount(state) === 0) return;
    state.orbs = [];
    state.flightTime = 0;
    state.settleTimer = 0;
    state.combo = 0;
    if (Physics.countRemainingPrisms(state) === 0) {
      pendingOutcome = { kind: 'win', timer: 0.2 };
    } else if (state.shotsLeft <= 0) {
      pendingOutcome = { kind: 'fail', timer: 0.25 };
    }
    updateHUD();
  }

  // --- Gameplay Events ---
  function handlePhysicsEvent(ev) {
    renderer.handleEvent(ev);
    switch (ev.type) {
      case 'wall':
        AudioEngine.playWallBounce(ev.speed / 950);
        break;
      case 'bumper':
        AudioEngine.playBumper();
        score += CONFIG.SCORE_BOUNCE_BONUS;
        break;
      case 'prism':
        AudioEngine.playPrismShatter(ev.combo);
        score += CONFIG.SCORE_PRISM + (ev.combo >= 2 ? (ev.combo - 1) * 120 : 0) + (ev.bounces >= 2 ? 75 : 0);
        hitStopTimer = Math.max(hitStopTimer, 0.036);
        break;
      case 'prismCrack':
        AudioEngine.playGlassCrack();
        break;
      case 'mote':
        AudioEngine.playMote();
        motesCollected += 1;
        score += CONFIG.SCORE_STAR_MOTE;
        break;
      case 'glassBreak':
        AudioEngine.playGlassBreak();
        score += CONFIG.SCORE_GLASS;
        break;
      case 'glassCrack':
        AudioEngine.playGlassCrack();
        break;
      case 'portal':
        AudioEngine.playPortal();
        break;
      case 'split':
        AudioEngine.playSplit();
        hitStopTimer = Math.max(hitStopTimer, 0.032);
        break;
      case 'bomb':
        AudioEngine.playBomb();
        score += CONFIG.SCORE_BOMB;
        hitStopTimer = Math.max(hitStopTimer, 0.055);
        break;
      case 'hazard':
        AudioEngine.playHazard();
        break;
    }
  }

  // --- Aiming Input (works seamlessly with mouse & touch anywhere in arena!) ---
  function updateAimFromPoint(worldPt) {
    const lx = state.launcher.x;
    const ly = state.launcher.y;

    // Allow dragging from anywhere on screen relative to grab point OR direct slingshot pull
    const dx = dragStartWorld.x - worldPt.x;
    const dy = dragStartWorld.y - worldPt.y;
    const dist = Math.hypot(dx, dy);

    if (dist < CONFIG.MIN_PULL) {
      aim.pullX = lx;
      aim.pullY = ly;
      aim.powerRatio = 0;
      aim.points = null;
      return;
    }

    const clamped = Math.min(CONFIG.MAX_PULL, dist);
    const nx = dx / dist;
    const ny = dy / dist;
    const powerRatio = (clamped - CONFIG.MIN_PULL) / (CONFIG.MAX_PULL - CONFIG.MIN_PULL);
    const speed = Math.max(CONFIG.MIN_LAUNCH_SPEED, clamped * CONFIG.LAUNCH_SPEED_SCALE);

    aim.pullX = lx - nx * clamped;
    aim.pullY = ly - ny * clamped;
    aim.launchVx = nx * speed;
    aim.launchVy = ny * speed;
    aim.powerRatio = Math.max(0.05, Math.min(1, powerRatio));
    aim.points = Physics.predictTrajectory(state, aim.launchVx, aim.launchVy, CONFIG.PREVIEW_STEPS, CONFIG.PREVIEW_MAX_BOUNCES);
    AudioEngine.playStretch(aim.powerRatio);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) {
      resetAim();
      return;
    }
    AudioEngine.unlock();
    if (mode !== 'playing' || pendingOutcome) return;
    if (Physics.getAliveOrbCount(state) > 0) return;
    if (state.shotsLeft <= 0) return;
    if (activePointerId !== null) return;

    const pt = renderer.screenToWorld(e.clientX, e.clientY);
    activePointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (_err) { /* noop */ }

    // If user grabs close to launcher, anchor directly on launcher center for ultra-precise pull
    const distToLauncher = Math.hypot(pt.x - state.launcher.x, pt.y - state.launcher.y);
    dragStartWorld = distToLauncher <= 95 ? { x: state.launcher.x, y: state.launcher.y } : pt;
    aim.active = true;
    aim.pullX = state.launcher.x;
    aim.pullY = state.launcher.y;
    aim.powerRatio = 0;
    aim.points = null;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!aim.active || e.pointerId !== activePointerId) return;
    const pt = renderer.screenToWorld(e.clientX, e.clientY);
    updateAimFromPoint(pt);
  });

  function finishPointer(e, cancel) {
    if (!aim.active || e.pointerId !== activePointerId) return;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_err) { /* noop */ }
    if (!cancel && aim.powerRatio > 0 && aim.points) {
      state.orbs = [Physics.createOrb(state.launcher.x, state.launcher.y, aim.launchVx, aim.launchVy)];
      state.shotsLeft -= 1;
      shotsTaken += 1;
      state.flightTime = 0;
      state.settleTimer = 0;
      state.combo = 0;
      AudioEngine.playLaunch(aim.powerRatio);
      renderer.spawnRing(state.launcher.x, state.launcher.y, 12, 46, '#2df5ff', 3, 0.25);
      renderer.addShake(2.2 + aim.powerRatio * 2.5);
      updateHUD();
    }
    resetAim();
  }

  canvas.addEventListener('pointerup', (e) => finishPointer(e, false));
  canvas.addEventListener('pointercancel', (e) => finishPointer(e, true));
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    resetAim();
  });

  // --- UI Button Wiring ---
  document.getElementById('btn-play').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    const target = Math.min(LEVELS.length - 1, Math.max(0, save.unlockedLevel - 1));
    startLevel(target, false);
  });

  document.getElementById('btn-title-levels').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    openLevelsModal('title');
  });

  document.getElementById('btn-home').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    openLevelsModal('playing');
  });

  document.getElementById('btn-levels-close').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    overlayLevels.classList.add('hidden');
    if (prevModeBeforeLevels === 'playing') {
      mode = 'playing';
      CrazyGamesBridge.gameplayStart();
    } else {
      mode = 'title';
      hud.classList.add('hidden');
      bottomBar.classList.add('hidden');
      overlayTitle.classList.remove('hidden');
    }
  });

  document.getElementById('btn-restart').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    startLevel(currentLevelIdx, true);
  });

  document.getElementById('btn-recall').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    recallActiveOrbs();
  });

  document.getElementById('btn-pause').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    openPause();
  });

  document.getElementById('btn-resume').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    closePause();
  });

  document.getElementById('btn-pause-restart').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    startLevel(currentLevelIdx, true);
  });

  document.getElementById('btn-pause-levels').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    openLevelsModal('paused');
  });

  document.getElementById('btn-win-retry').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    startLevel(currentLevelIdx, false);
  });

  document.getElementById('btn-win-next').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    const completedNum = LEVELS[currentLevelIdx].id;
    const goNext = () => {
      if (currentLevelIdx + 1 < LEVELS.length) {
        startLevel(currentLevelIdx + 1, false);
      } else {
        openLevelsModal('title');
      }
    };
    if (CrazyGamesBridge.canRequestMidgame(completedNum)) {
      CrazyGamesBridge.requestAd('midgame', goNext);
    } else {
      goNext();
    }
  });

  document.getElementById('btn-fail-retry').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    startLevel(currentLevelIdx, true);
  });

  document.getElementById('btn-fail-levels').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    openLevelsModal('title');
  });

  document.getElementById('btn-bonus-shot').addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    CrazyGamesBridge.requestAd('rewarded', (rewarded) => {
      if (rewarded) {
        bonusShotUsedThisAttempt = true;
        state.shotsLeft += 1;
        state.orbs = [];
        pendingOutcome = null;
        mode = 'playing';
        overlayFail.classList.add('hidden');
        updateHUD();
        CrazyGamesBridge.gameplayStart();
      }
    });
  });

  btnHint.addEventListener('click', () => {
    AudioEngine.unlock();
    AudioEngine.playClick();
    if (hintUnlocked || mode !== 'playing') return;

    const unlockNow = () => {
      hintUnlocked = true;
      hintPoints = computeHintPoints();
      updateHUD();
    };

    if (failsOnCurrentLevel >= 2 || !CrazyGamesBridge.hasRewardedAdsAvailable()) {
      unlockNow();
    } else {
      CrazyGamesBridge.requestAd('rewarded', (rewarded) => {
        if (rewarded) {
          mode = 'playing';
          unlockNow();
          CrazyGamesBridge.gameplayStart();
        }
      });
    }
  });

  function toggleMute() {
    AudioEngine.unlock();
    AudioEngine.setMuted(!AudioEngine.muted);
    save.muted = AudioEngine.muted;
    persistSave();
    syncMuteUI();
  }

  document.getElementById('btn-mute').addEventListener('click', toggleMute);
  document.getElementById('btn-title-mute').addEventListener('click', toggleMute);

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (overlayFail.inert || e.target.id === 'sii-continue') return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      toggleMute();
    } else if (k === 'escape' || k === 'p') {
      if (aim.active) resetAim();
      else if (mode === 'playing') openPause();
      else if (mode === 'paused') closePause();
      else if (mode === 'levels') document.getElementById('btn-levels-close').click();
    } else if (k === 'r' && (mode === 'playing' || mode === 'fail' || mode === 'paused')) {
      startLevel(currentLevelIdx, true);
    } else if (k === ' ' && mode === 'playing') {
      e.preventDefault();
      recallActiveOrbs();
    }
  });

  const pauseOnInterruption = () => { if (mode === 'playing' && !CrazyGamesBridge.adInProgress) openPause(); };
  window.addEventListener('blur', pauseOnInterruption);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnInterruption(); });
  window.addEventListener('resize', () => renderer.resize());

  // CrazyGames ad & mute hooks
  CrazyGamesBridge.onAdStateChange = (isPlayingAd) => {
    AudioEngine.setTempMuted(isPlayingAd);
    overlayAd.classList.toggle('hidden', !isPlayingAd);
  };
  CrazyGamesBridge.onMuteSettingChange = (muted) => {
    AudioEngine.setMuted(muted);
    save.muted = muted;
    syncMuteUI();
  };

  // --- Main Fixed-Timestep Loop ---
  function tick(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const rawDt = Math.min(CONFIG.MAX_FRAME_DT, Math.max(0, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (mode !== 'paused' && !CrazyGamesBridge.adInProgress) {
      if (hitStopTimer > 0) {
        hitStopTimer = Math.max(0, hitStopTimer - rawDt);
        renderer.updateFX(rawDt * 0.25);
      } else {
        accumulator += rawDt;
        while (accumulator >= CONFIG.FIXED_DT) {
          accumulator -= CONFIG.FIXED_DT;

          if (mode === 'playing') {
            const evs = Physics.stepState(state, CONFIG.FIXED_DT, false);
            for (let i = 0; i < evs.length; i++) handlePhysicsEvent(evs[i]);

            // Record trails smoothly
            for (let i = 0; i < state.orbs.length; i++) {
              const o = state.orbs[i];
              if (!o.alive) continue;
              if (!o.trail.length || Math.hypot(o.x - o.trail[o.trail.length - 1].x, o.y - o.trail[o.trail.length - 1].y) > 4.5) {
                o.trail.push({ x: o.x, y: o.y });
                if (o.trail.length > 22) o.trail.shift();
              }
            }

            // Win / settle / out-of-shots checks
            const remPrisms = Physics.countRemainingPrisms(state);
            const aliveCount = Physics.getAliveOrbCount(state);

            if (remPrisms === 0 && !pendingOutcome) {
              pendingOutcome = { kind: 'win', timer: 0.62 };
            } else if (aliveCount > 0 && !pendingOutcome) {
              const maxSpd = Physics.getMaxOrbSpeed(state);
              if (maxSpd < CONFIG.SETTLE_SPEED) {
                state.settleTimer += CONFIG.FIXED_DT;
              } else {
                state.settleTimer = 0;
              }
              if (state.settleTimer >= CONFIG.SETTLE_HOLD || state.flightTime >= CONFIG.MAX_FLIGHT_TIME) {
                state.orbs = [];
                state.flightTime = 0;
                state.settleTimer = 0;
                state.combo = 0;
                updateHUD();
              }
            } else if (aliveCount === 0 && state.orbs.length > 0 && !pendingOutcome) {
              state.orbs = [];
              state.flightTime = 0;
              state.settleTimer = 0;
              state.combo = 0;
              updateHUD();
            }

            if (aliveCount === 0 && remPrisms > 0 && state.shotsLeft <= 0 && !pendingOutcome) {
              pendingOutcome = { kind: 'fail', timer: 0.45 };
            }

            if (pendingOutcome) {
              pendingOutcome.timer -= CONFIG.FIXED_DT;
              if (pendingOutcome.timer <= 0) {
                const outcome = pendingOutcome.kind;
                pendingOutcome = null;
                if (outcome === 'win') triggerWin();
                else triggerFail();
              }
            }
          } else {
            // Keep world gently animated on title / win / fail / levels screens
            state.time += CONFIG.FIXED_DT;
            for (let i = 0; i < state.gates.length; i++) {
              const pos = Physics.getGatePosition(state.gates[i], state.time);
              state.gates[i].cx = pos.x;
              state.gates[i].cy = pos.y;
            }
          }
        }

        if (mode === 'playing') updateHUD();
        renderer.updateFX(rawDt);
      }
    }

    renderer.render(state, {
      aim,
      hintPoints,
      showOnboarding: mode === 'playing' && LEVELS[currentLevelIdx].id === 1 && shotsTaken === 0,
      overlayOpen: mode !== 'playing',
    });

    requestAnimationFrame(tick);
  }

  // --- Bootstrap ---
  async function boot() {
    AudioEngine.setMuted(save.muted);
    syncMuteUI();
    updateTitleMeta();
    loadLevel(0, false); // Crisp animated Level 1 behind title screen!
    requestAnimationFrame(tick);

    await CrazyGamesBridge.init();
    // Re-sync save in case SDK cloud data had newer progress
    const fresh = loadSave();
    if (fresh.unlockedLevel > save.unlockedLevel) {
      save = fresh;
      AudioEngine.setMuted(save.muted);
      syncMuteUI();
      updateTitleMeta();
    }
  }

  boot();
})(typeof globalThis !== 'undefined' ? globalThis : window);

/**
 * Event-driven UI controller & screen stack (per game-ui-ux & frontend-ui-engineering skills).
 * - Explicit screen stack: ['title'] -> ['playing'] -> ['playing', 'pause'] -> ['playing', 'pause', 'settings']
 * - Updates DOM ONLY when values change (never polls every frame!)
 * - Focus management, Escape back, device-aware glyph labels, touch joystick, and ARIA announcements
 */

import { DEFAULT_BINDINGS } from './config.js?v=3';
import { formatKeyLabel, rebindAction } from './input.js';

const ACTION_LABELS = Object.freeze({
  moveForward: 'Move Forward',
  moveBack: 'Move Back',
  moveLeft: 'Move Left',
  moveRight: 'Move Right',
  jump: 'Jump / Slingshot',
  grapple: 'Tongue Grapple',
  croak: 'Croak Call',
  camLeft: 'Orbit Left',
  camRight: 'Orbit Right',
  respawn: 'To Checkpoint',
});

export function formatTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

export class GameUI {
  constructor(handlers) {
    this.h = handlers;
    this.stack = ['title'];
    this._toastTimer = null;
    this._last = { alt: -1, goal: -1, ff: -1, ffTotal: -1, timeStr: '', stam: -1, device: '' };
    this._isTouchCapable =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

    this.el = {
      hud: document.getElementById('hud'),
      alt: document.getElementById('hud-alt'),
      altGoal: document.getElementById('hud-alt-goal'),
      altFill: document.getElementById('hud-alt-fill'),
      staminaWrap: document.getElementById('hud-stamina-wrap'),
      staminaFill: document.getElementById('hud-stamina-fill'),
      fireflies: document.getElementById('hud-fireflies'),
      timer: document.getElementById('hud-timer'),
      muteBtn: document.getElementById('btn-mute'),
      audioIcon: document.getElementById('icon-audio'),
      pauseBtn: document.getElementById('btn-pause'),
      toast: document.getElementById('toast'),
      sr: document.getElementById('sr-announce'),
      hints: document.getElementById('hints'),
      hintMove: document.getElementById('hint-move'),
      hintJump: document.getElementById('hint-jump'),
      hintGrapple: document.getElementById('hint-grapple'),
      hintCroak: document.getElementById('hint-croak'),
      hintCam: document.getElementById('hint-cam'),
      reticle: document.getElementById('reticle'),
      reticleKey: document.getElementById('reticle-key'),
      touchWrap: document.getElementById('touch-controls'),
      touchStick: document.getElementById('touch-stick'),
      touchKnob: document.getElementById('touch-knob'),
      titleBest: document.getElementById('title-best'),
      pauseMode: document.getElementById('pause-mode'),
      victoryMode: document.getElementById('victory-mode'),
      vicTime: document.getElementById('vic-time'),
      vicFireflies: document.getElementById('vic-fireflies'),
      vicBest: document.getElementById('vic-best'),
      bindingsList: document.getElementById('bindings-list'),
      inputSeed: document.getElementById('input-seed'),
      screens: {
        title: document.getElementById('screen-title'),
        pause: document.getElementById('screen-pause'),
        settings: document.getElementById('screen-settings'),
        victory: document.getElementById('screen-victory'),
        error: document.getElementById('screen-error'),
      },
      opts: {
        master: document.getElementById('opt-master'),
        music: document.getElementById('opt-music'),
        sfx: document.getElementById('opt-sfx'),
        shake: document.getElementById('opt-shake'),
        sens: document.getElementById('opt-sens'),
        cinematic: document.getElementById('opt-cinematic'),
        autoCamera: document.getElementById('opt-auto-camera'),
        invertY: document.getElementById('opt-invert-y'),
        reduceMotion: document.getElementById('opt-reduce-motion'),
        reduceFlash: document.getElementById('opt-reduce-flash'),
        contrastReticle: document.getElementById('opt-contrast-reticle'),
      },
    };

    this._bindEvents();
    this._bindTouchControls();
    this.syncScreens();
  }

  get topScreen() {
    return this.stack[this.stack.length - 1] || 'title';
  }

  setStack(next) {
    this.stack = [...next];
    this.syncScreens();
  }

  pushScreen(name) {
    if (this.topScreen === name) return;
    this.stack.push(name);
    this.syncScreens();
  }

  popScreen() {
    if (this.stack.length <= 1) return false;
    this.stack.pop();
    this.syncScreens();
    return true;
  }

  syncScreens() {
    const top = this.topScreen;
    const playing = top === 'playing';
    this.el.hud.hidden = !this.stack.includes('playing');
    this.el.hints.hidden = !playing || this._isTouchCapable;
    this.el.touchWrap.hidden = !playing || !this._isTouchCapable;
    if (!playing) {
      this.el.reticle.hidden = true;
      this.el.touchKnob.style.transform = 'translate(-50%, -50%)';
    }

    for (const [name, node] of Object.entries(this.el.screens)) {
      node.hidden = name !== top;
    }

    // Focus first actionable button on modal/overlay open (gamepad + keyboard UX)
    if (top === 'title') document.getElementById('btn-play-spire').focus({ preventScroll: true });
    else if (top === 'pause') document.getElementById('btn-resume').focus({ preventScroll: true });
    else if (top === 'settings') document.getElementById('btn-settings-close').focus({ preventScroll: true });
    else if (top === 'victory') document.getElementById('btn-vic-replay').focus({ preventScroll: true });
    else if (top === 'error') document.getElementById('btn-error-arcade').focus({ preventScroll: true });

    if (this.h.onScreenChange) this.h.onScreenChange(top);
  }

  showError() {
    this.setStack(['error']);
  }

  announce(text) {
    this.el.sr.textContent = '';
    requestAnimationFrame(() => {
      this.el.sr.textContent = text;
    });
  }

  showToast(text, durationMs = 2200) {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this.el.toast.textContent = text;
    this.el.toast.hidden = false;
    this.announce(text);
    this._toastTimer = setTimeout(() => {
      this.el.toast.hidden = true;
    }, durationMs);
  }

  updateTitleBest(save) {
    if (save.bestSpireTimeSec) {
      this.el.titleBest.textContent = `Best Summit: ${formatTime(save.bestSpireTimeSec)} · ${save.bestSpireFireflies} / 12 Fireflies`;
      this.el.titleBest.hidden = false;
    } else {
      this.el.titleBest.hidden = true;
    }
  }

  updateModeLabel(label) {
    this.el.pauseMode.textContent = label;
    this.el.victoryMode.textContent = `${label} — Golden Cairn lit`;
  }

  showVictory({ timeSec, fireflies, totalFireflies, bestTimeSec }) {
    this.el.vicTime.textContent = formatTime(timeSec);
    this.el.vicFireflies.textContent = `${fireflies} / ${totalFireflies}`;
    this.el.vicBest.textContent = bestTimeSec ? formatTime(bestTimeSec) : formatTime(timeSec);
    this.announce(`Summit reached in ${formatTime(timeSec)} with ${fireflies} fireflies!`);
    this.setStack(['victory']);
  }

  /** Push quantized HUD state only when values differ from previous render. */
  syncHUD({ altitude, goalHeight, fireflies, totalFireflies, runTime, staminaRatio }) {
    const altInt = Math.max(0, Math.round(altitude));
    const goalInt = Math.max(1, Math.round(goalHeight));
    if (altInt !== this._last.alt || goalInt !== this._last.goal) {
      this._last.alt = altInt;
      this._last.goal = goalInt;
      this.el.alt.textContent = `${altInt} m`;
      this.el.altGoal.textContent = `${goalInt} m`;
      const pct = Math.min(100, Math.max(0, (altitude / goalHeight) * 100));
      this.el.altFill.style.width = `${pct.toFixed(1)}%`;
    }

    if (fireflies !== this._last.ff || totalFireflies !== this._last.ffTotal) {
      this._last.ff = fireflies;
      this._last.ffTotal = totalFireflies;
      this.el.fireflies.textContent = `${fireflies} / ${totalFireflies}`;
    }

    const tStr = formatTime(runTime);
    if (tStr !== this._last.timeStr) {
      this._last.timeStr = tStr;
      this.el.timer.textContent = tStr;
    }

    const stamQ = Math.round(staminaRatio * 100);
    if (stamQ !== this._last.stam) {
      this._last.stam = stamQ;
      this.el.staminaFill.style.width = `${stamQ}%`;
      this.el.staminaFill.style.backgroundColor = stamQ < 32 ? '#f46d75' : '#ffe07a';
      this.el.staminaWrap.classList.toggle('visible', stamQ < 99);
    }
  }

  updateReticle(visible, screenX, screenY, highContrast = false, keyLabel = 'F') {
    if (!visible || this.topScreen !== 'playing') {
      this.el.reticle.hidden = true;
      return;
    }
    this.el.reticle.hidden = false;
    this.el.reticle.style.left = `${screenX}px`;
    this.el.reticle.style.top = `${screenY}px`;
    this.el.reticle.classList.toggle('high-contrast', highContrast);
    this.el.reticleKey.textContent = keyLabel;
  }

  updateDeviceHints(device, bindings) {
    if (device === this._last.device && !bindings) return;
    this._last.device = device;
    const b = bindings || DEFAULT_BINDINGS;
    if (device === 'gamepad') {
      this.el.hintMove.textContent = 'L-Stick';
      this.el.hintJump.textContent = 'A';
      this.el.hintGrapple.textContent = 'X / RB';
      this.el.hintCroak.textContent = 'B';
      this.el.hintCam.textContent = 'R-Stick';
    } else {
      this.el.hintMove.textContent = `${formatKeyLabel(b.moveForward)}${formatKeyLabel(b.moveLeft)}${formatKeyLabel(b.moveBack)}${formatKeyLabel(b.moveRight)}`;
      this.el.hintJump.textContent = formatKeyLabel(b.jump);
      this.el.hintGrapple.textContent = formatKeyLabel(b.grapple);
      this.el.hintCroak.textContent = formatKeyLabel(b.croak);
      this.el.hintCam.textContent = `Drag / ${formatKeyLabel(b.camLeft)} ${formatKeyLabel(b.camRight)}`;
    }
  }

  populateSettings(save, activeSeed) {
    const o = this.el.opts;
    o.master.value = String(save.audio.masterVolume);
    o.music.value = String(save.audio.musicVolume);
    o.sfx.value = String(save.audio.sfxVolume);
    o.shake.value = String(save.accessibility.shakeStrength);
    o.sens.value = String(save.accessibility.sensitivity);
    o.cinematic.checked = save.accessibility.cinematicGraphics;
    o.autoCamera.checked = save.accessibility.autoFollowCamera;
    o.invertY.checked = save.accessibility.invertY;
    o.reduceMotion.checked = save.accessibility.reduceMotion;
    o.reduceFlash.checked = save.accessibility.reduceFlashing;
    o.contrastReticle.checked = save.accessibility.highContrastReticle;
    this.el.inputSeed.value = activeSeed;
    this.syncMuteIcon(save.audio.muted);
    this.renderBindingsList(save.bindings);
  }

  syncMuteIcon(muted) {
    this.el.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.el.audioIcon.innerHTML = muted
      ? '<path d="M11 5L6 9H3v6h3l5 4V5z" /><path d="M16 9l5 6M21 9l-5 6" />'
      : '<path d="M11 5L6 9H3v6h3l5 4V5z" /><path d="M15.5 8.5a5 5 0 010 7M18.8 5.5a9.5 9.5 0 010 13" />';
  }

  renderBindingsList(bindings) {
    const container = this.el.bindingsList;
    container.innerHTML = '';
    for (const [action, label] of Object.entries(ACTION_LABELS)) {
      const row = document.createElement('div');
      row.className = 'bind-row';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = label;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bind-btn';
      btn.textContent = formatKeyLabel(bindings[action]);
      btn.addEventListener('click', () => {
        btn.classList.add('listening');
        btn.textContent = 'Press key...';
        this.h.onStartRebind((code) => {
          btn.classList.remove('listening');
          const res = rebindAction(this.h.getBindings(), action, code, true);
          if (res.ok) {
            this.h.onBindingsUpdated(res.bindings);
            this.renderBindingsList(res.bindings);
            if (res.conflictAction) {
              this.showToast(`Swapped with ${ACTION_LABELS[res.conflictAction] || res.conflictAction}`);
            }
          } else {
            btn.textContent = formatKeyLabel(this.h.getBindings()[action]);
          }
        });
      });
      row.append(nameSpan, btn);
      container.appendChild(row);
    }
  }

  _bindEvents() {
    const click = (id, fn) => {
      document.getElementById(id).addEventListener('click', () => {
        this.h.onUiClick();
        fn();
      });
    };

    click('btn-play-spire', () => this.h.onStartSpire());
    click('btn-play-daily', () => this.h.onStartDaily());
    click('btn-title-settings', () => this.pushScreen('settings'));
    click('btn-pause', () => this.pushScreen('pause'));
    click('btn-resume', () => this.popScreen());
    click('btn-respawn', () => {
      this.popScreen();
      this.h.onRespawn();
    });
    click('btn-restart', () => {
      this.setStack(['playing']);
      this.h.onRestart();
    });
    click('btn-pause-settings', () => this.pushScreen('settings'));
    click('btn-quit', () => this.setStack(['title']));
    click('btn-settings-close', () => {
      this.h.onCancelRebind();
      this.popScreen();
    });
    click('btn-vic-replay', () => {
      this.setStack(['playing']);
      this.h.onRestart();
    });
    click('btn-vic-daily', () => this.h.onStartDaily());
    click('btn-vic-title', () => this.setStack(['title']));
    click('btn-mute', () => this.h.onToggleMute());
    click('btn-reset-bindings', () => {
      this.h.onBindingsUpdated({ ...DEFAULT_BINDINGS });
      this.renderBindingsList(DEFAULT_BINDINGS);
      this.showToast('Bindings reset to defaults');
    });
    click('btn-load-seed', () => {
      const seed = this.el.inputSeed.value.trim() || '2026-12-29';
      this.h.onStartSeed(seed);
    });

    const emitOpt = () => {
      const o = this.el.opts;
      this.h.onSettingsChange({
        audio: {
          masterVolume: Number(o.master.value),
          musicVolume: Number(o.music.value),
          sfxVolume: Number(o.sfx.value),
        },
        accessibility: {
          shakeStrength: Number(o.shake.value),
          sensitivity: Number(o.sens.value),
          invertY: o.invertY.checked,
          autoFollowCamera: o.autoCamera.checked,
          cinematicGraphics: o.cinematic.checked,
          reduceMotion: o.reduceMotion.checked,
          reduceFlashing: o.reduceFlash.checked,
          highContrastReticle: o.contrastReticle.checked,
        },
      });
    };

    Object.values(this.el.opts).forEach((el) => {
      el.addEventListener('input', emitOpt);
      el.addEventListener('change', emitOpt);
    });

    // Trap Tab focus inside active modal dialogs (pause, settings, victory)
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const top = this.topScreen;
      if (top !== 'pause' && top !== 'settings' && top !== 'victory') return;
      const dialog = this.el.screens[top];
      if (!dialog || dialog.hidden) return;
      const focusable = Array.from(
        dialog.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ).filter((n) => !n.disabled && n.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  _bindTouchControls() {
    const stick = this.el.touchStick;
    const knob = this.el.touchKnob;
    let activeId = null;
    const maxR = 36;

    const updateKnob = (clientX, clientY) => {
      const rect = stick.getBoundingClientRect();
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const ox = Math.cos(ang) * clamped;
      const oy = Math.sin(ang) * clamped;
      knob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
      this.h.onTouchMove(ox / maxR, oy / maxR);
    };

    stick.addEventListener('pointerdown', (e) => {
      activeId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      updateKnob(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId === activeId) updateKnob(e.clientX, e.clientY);
    });
    const resetStick = () => {
      activeId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      this.h.onTouchMove(0, 0);
    };
    stick.addEventListener('pointerup', resetStick);
    stick.addEventListener('pointercancel', resetStick);
    stick.addEventListener('lostpointercapture', resetStick);

    const bindBtn = (id, action) => {
      const btn = document.getElementById(id);
      let pointerId = null;
      btn.addEventListener('pointerdown', (e) => {
        if (pointerId !== null) return;
        e.preventDefault();
        pointerId = e.pointerId;
        btn.setPointerCapture(e.pointerId);
        this.h.onTouchAction(action, true);
      });
      const release = (e) => {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        this.h.onTouchAction(action, false);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    };
    bindBtn('touch-jump', 'jump');
    bindBtn('touch-grapple', 'grapple');
    bindBtn('touch-croak', 'croak');
  }
}

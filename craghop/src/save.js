/**
 * Versioned JSON save system with backup mirror (.bak) and strict migration/validation
 * (per save-systems skill). Works with localStorage or any injected key-value store for testing.
 */

import {
  ACCESSIBILITY_DEFAULTS,
  AUDIO_DEFAULTS,
  DEFAULT_BINDINGS,
  SAVE_BAK_KEY,
  SAVE_KEY,
  SAVE_VERSION,
} from './config.js?v=3';

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    bestSpireTimeSec: null,
    bestSpireFireflies: 0,
    totalSummits: 0,
    dailyRecords: {}, // seed -> { timeSec, fireflies }
    audio: { ...AUDIO_DEFAULTS },
    accessibility: { ...ACCESSIBILITY_DEFAULTS },
    bindings: { ...DEFAULT_BINDINGS },
  };
}

/** Future migrations live here forever (v -> v+1 pure functions). */
export const MIGRATIONS = Object.freeze({
  // Example when bumping to v2: 1: (d) => ({ ...d, newField: defaultVal })
});

function clamp01(v, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

function clampRange(v, min, max, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

export function validateAndNormalize(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Save data must be a plain object');
  }
  const base = createDefaultSave();
  const data = { ...raw };
  let v = Number.isInteger(data.version) ? data.version : 1;

  if (v > SAVE_VERSION) {
    throw new Error(`Save version ${v} is newer than supported version ${SAVE_VERSION}`);
  }
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (typeof step !== 'function') {
      throw new Error(`Missing save migration from version ${v}`);
    }
    Object.assign(data, step(data));
    v += 1;
    data.version = v;
  }

  const audio = data.audio && typeof data.audio === 'object' ? data.audio : {};
  const acc = data.accessibility && typeof data.accessibility === 'object' ? data.accessibility : {};
  const bind = data.bindings && typeof data.bindings === 'object' ? data.bindings : {};

  const dailyRecords = {};
  if (data.dailyRecords && typeof data.dailyRecords === 'object' && !Array.isArray(data.dailyRecords)) {
    for (const [seed, rec] of Object.entries(data.dailyRecords).slice(0, 64)) {
      if (rec && typeof rec === 'object' && typeof rec.timeSec === 'number' && Number.isFinite(rec.timeSec) && rec.timeSec > 0) {
        dailyRecords[String(seed).slice(0, 32)] = {
          timeSec: rec.timeSec,
          fireflies: Math.max(0, Math.floor(Number(rec.fireflies) || 0)),
        };
      }
    }
  }

  const bindings = { ...base.bindings };
  for (const action of Object.keys(base.bindings)) {
    if (typeof bind[action] === 'string' && bind[action].length > 0 && bind[action].length <= 24) {
      bindings[action] = bind[action];
    }
  }
  // Never allow pause to become unbindable
  if (!bindings.pause) bindings.pause = DEFAULT_BINDINGS.pause;

  return {
    version: SAVE_VERSION,
    bestSpireTimeSec:
      typeof data.bestSpireTimeSec === 'number' && Number.isFinite(data.bestSpireTimeSec) && data.bestSpireTimeSec > 0
        ? data.bestSpireTimeSec
        : null,
    bestSpireFireflies: Math.max(0, Math.floor(Number(data.bestSpireFireflies) || 0)),
    totalSummits: Math.max(0, Math.floor(Number(data.totalSummits) || 0)),
    dailyRecords,
    audio: {
      masterVolume: clamp01(audio.masterVolume, base.audio.masterVolume),
      musicVolume: clamp01(audio.musicVolume, base.audio.musicVolume),
      sfxVolume: clamp01(audio.sfxVolume, base.audio.sfxVolume),
      muted: Boolean(audio.muted),
    },
    accessibility: {
      shakeStrength: clamp01(acc.shakeStrength, base.accessibility.shakeStrength),
      reduceMotion: Boolean(acc.reduceMotion),
      reduceFlashing: Boolean(acc.reduceFlashing),
      highContrastReticle: Boolean(acc.highContrastReticle),
      invertY: Boolean(acc.invertY),
      autoFollowCamera: acc.autoFollowCamera !== false,
      cinematicGraphics: acc.cinematicGraphics !== false,
      sensitivity: clampRange(acc.sensitivity, 0.4, 2.0, base.accessibility.sensitivity),
    },
    bindings,
  };
}

function defaultStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadSave(storage = defaultStorage()) {
  if (!storage) return { data: createDefaultSave(), source: 'default', error: null };
  let lastError = null;

  for (const [key, source] of [
    [SAVE_KEY, 'primary'],
    [SAVE_BAK_KEY, 'backup'],
  ]) {
    try {
      const text = storage.getItem(key);
      if (!text) continue;
      const parsed = JSON.parse(text);
      const data = validateAndNormalize(parsed);
      return { data, source, error: null };
    } catch (err) {
      lastError = err;
    }
  }

  return {
    data: createDefaultSave(),
    source: 'default',
    error: lastError ? String(lastError.message || lastError) : null,
  };
}

export function writeSave(data, storage = defaultStorage()) {
  if (!storage) return { ok: false, error: 'Storage unavailable' };
  try {
    const normalized = validateAndNormalize(data);
    const serialized = JSON.stringify(normalized);
    // Keep last valid primary save as .bak before overwriting
    const prev = storage.getItem(SAVE_KEY);
    if (prev) {
      try {
        JSON.parse(prev);
        storage.setItem(SAVE_BAK_KEY, prev);
      } catch {
        // Don't clobber a good backup with corrupted primary data
      }
    }
    storage.setItem(SAVE_KEY, serialized);
    return { ok: true, error: null, data: normalized };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}

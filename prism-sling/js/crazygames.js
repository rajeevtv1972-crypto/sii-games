/* global window, localStorage */
(function (root) {
  'use strict';

  const CONFIG = root.PrismSling.CONFIG;

  /**
   * CrazyGames SDK v3 wrapper with graceful fallback for local testing,
   * offline play, Basic Launch toggle, and adblockers.
   */
  const CrazyGamesBridge = {
    sdk: null,
    ready: false,
    enabled: Boolean(CONFIG.enableCrazyGamesSDK),
    env: 'local', // 'crazygames' | 'local' | 'disabled'
    gameplayActive: false,
    lastMidgameAt: 0,
    adInProgress: false,
    onAdStateChange: null, // (isPlayingAd: boolean) => void
    onMuteSettingChange: null, // (muted: boolean) => void

    async init() {
      if (!this.enabled) {
        this.env = 'disabled';
        this.ready = true;
        return;
      }

      const cg = typeof window !== 'undefined' ? window.CrazyGames : null;
      if (!cg || !cg.SDK || typeof cg.SDK.init !== 'function') {
        this.env = 'local';
        this.ready = true;
        return;
      }

      try {
        await Promise.race([
          cg.SDK.init(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('SDK init timeout')), 3500)),
        ]);
        this.sdk = cg.SDK;
        this.env = this.sdk.environment || 'crazygames';
        this.ready = true;

        // Respect CrazyGames platform mute setting if exposed
        if (this.sdk.game && this.sdk.game.settings && typeof this.sdk.game.settings.muteAudio === 'boolean') {
          if (typeof this.onMuteSettingChange === 'function') {
            this.onMuteSettingChange(this.sdk.game.settings.muteAudio);
          }
        }
        if (this.sdk.game && typeof this.sdk.game.addSettingsChangeListener === 'function') {
          this.sdk.game.addSettingsChangeListener((newSettings) => {
            if (newSettings && typeof newSettings.muteAudio === 'boolean' && typeof this.onMuteSettingChange === 'function') {
              this.onMuteSettingChange(newSettings.muteAudio);
            }
          });
        }
      } catch (_err) {
        this.sdk = null;
        this.env = 'local';
        this.ready = true;
      }
    },

    getLocale() {
      try {
        if (this.sdk && this.sdk.game && this.sdk.game.systemInfo && this.sdk.game.systemInfo.locale) {
          return this.sdk.game.systemInfo.locale;
        }
      } catch (_e) { /* noop */ }
      return (typeof navigator !== 'undefined' && navigator.language) ? navigator.language : 'en';
    },

    gameplayStart() {
      if (this.gameplayActive || this.adInProgress) return;
      this.gameplayActive = true;
      try {
        if (this.sdk && this.sdk.game && typeof this.sdk.game.gameplayStart === 'function') {
          this.sdk.game.gameplayStart();
        }
      } catch (_e) { /* noop */ }
    },

    gameplayStop() {
      if (!this.gameplayActive) return;
      this.gameplayActive = false;
      try {
        if (this.sdk && this.sdk.game && typeof this.sdk.game.gameplayStop === 'function') {
          this.sdk.game.gameplayStop();
        }
      } catch (_e) { /* noop */ }
    },

    happytime() {
      try {
        if (this.sdk && this.sdk.game && typeof this.sdk.game.happytime === 'function') {
          this.sdk.game.happytime();
        }
      } catch (_e) { /* noop */ }
    },

    canRequestMidgame(completedLevelNumber) {
      if (!this.enabled) return false;
      if (completedLevelNumber < CONFIG.midgameMinLevel) return false;
      if (!this.sdk || !this.sdk.ad || this.env === 'disabled') return false;
      const elapsedSec = (Date.now() - this.lastMidgameAt) / 1000;
      return elapsedSec >= CONFIG.midgameCooldownSec;
    },

    hasRewardedAdsAvailable() {
      // In local preview mode we allow simulating rewarded buttons cleanly so UI can be tested.
      return this.enabled;
    },

    requestAd(type, onComplete) {
      const done = (rewarded) => {
        this.adInProgress = false;
        if (typeof this.onAdStateChange === 'function') this.onAdStateChange(false);
        if (typeof onComplete === 'function') onComplete(Boolean(rewarded));
      };

      if (!this.enabled || this.adInProgress) {
        done(type === 'rewarded' ? false : true);
        return;
      }

      // If SDK isn't present (local test or offline), handle cleanly without blocking gameplay
      if (!this.sdk || !this.sdk.ad || typeof this.sdk.ad.requestAd !== 'function') {
        if (type === 'rewarded') {
          // Helpful graceful fallback during local dev testing only on localhost / file://
          const isLocalHost = typeof window !== 'undefined' && (
            window.location.protocol === 'file:' ||
            window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1'
          );
          if (isLocalHost) {
            setTimeout(() => done(true), 250);
          } else {
            done(false);
          }
        } else {
          done(true);
        }
        return;
      }

      this.adInProgress = true;
      const wasActive = this.gameplayActive;
      this.gameplayStop();
      if (typeof this.onAdStateChange === 'function') this.onAdStateChange(true);

      let finished = false;
      const finishOnce = (rewarded) => {
        if (finished) return;
        finished = true;
        if (type === 'midgame') {
          this.lastMidgameAt = Date.now();
        }
        this.adInProgress = false;
        if (typeof this.onAdStateChange === 'function') this.onAdStateChange(false);
        if (wasActive && typeof onComplete !== 'function') {
          this.gameplayStart();
        }
        if (typeof onComplete === 'function') onComplete(Boolean(rewarded));
      };

      try {
        this.sdk.ad.requestAd(type, {
          adStarted: () => {
            if (typeof this.onAdStateChange === 'function') this.onAdStateChange(true);
          },
          adFinished: () => {
            finishOnce(true);
          },
          adError: () => {
            finishOnce(type === 'midgame');
          },
        });
      } catch (_err) {
        finishOnce(type === 'midgame');
      }
    },

    loadData(key) {
      try {
        if (this.sdk && this.sdk.data && typeof this.sdk.data.getItem === 'function') {
          const val = this.sdk.data.getItem(key);
          if (val != null) return val;
        }
      } catch (_e) { /* noop */ }
      try {
        return localStorage.getItem(key);
      } catch (_e) {
        return null;
      }
    },

    saveData(key, value) {
      try {
        if (this.sdk && this.sdk.data && typeof this.sdk.data.setItem === 'function') {
          this.sdk.data.setItem(key, value);
        }
      } catch (_e) { /* noop */ }
      try {
        localStorage.setItem(key, value);
      } catch (_e) { /* noop */ }
    },
  };

  root.PrismSling = root.PrismSling || {};
  root.PrismSling.CrazyGamesBridge = CrazyGamesBridge;
})(typeof globalThis !== 'undefined' ? globalThis : window);

// Google H5 Games Ads. A new attempt invalidates any previous offer.
(() => {
  const queue = window.adsbygoogle = window.adsbygoogle || [];
  const request = options => queue.push(options);
  let current = null;
  function reset() {
    if (current) current.finish(false);
  }
  function offer(name, button, panel, valid, grant, audio) {
    reset();
    button.style.display = 'none';
    let started = false, viewed = false, suspended = false, timer;
    const entry = current = { finish };
    function finish(success) {
      if (entry !== current) return;
      current = null;
      clearTimeout(timer);
      button.style.display = 'none';
      button.onclick = null;
      panel.inert = false;
      if (suspended) audio.resume().catch(() => {});
      if (success && viewed && started && valid()) grant();
    }
    try {
      request({
        type: 'reward', name,
        beforeReward(show) {
          if (entry !== current || started || !valid()) return;
          button.style.display = '';
          button.onclick = () => {
            if (entry !== current || started || !valid()) return;
            started = true;
            button.style.display = 'none';
            timer = setTimeout(() => finish(false), 15000);
            try { show(); } catch { finish(false); }
          };
        },
        beforeAd() {
          if (entry !== current || !started) return;
          clearTimeout(timer);
          timer = setTimeout(() => finish(false), 180000);
          panel.inert = true;
          if (audio?.state === 'running') {
            suspended = true;
            audio.suspend().catch(() => {});
          }
        },
        adViewed() { viewed = true; },
        adDismissed() { viewed = false; },
        afterAd() {},
        adBreakDone(info) { finish(info?.breakStatus === 'viewed'); }
      });
    } catch { finish(false); }
  }
  window.SiiContinue = { offer, reset };
  try { request({preloadAdBreaks:'on'}); } catch {}
})();

(() => {
  'use strict';
  const seconds = 12;

  function hold(param, now) {
    const value = param.value;
    if (param.cancelAndHoldAtTime) {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
    }
    // Anchor even a steady gain so the next ramp starts now, not at a past event.
    param.setValueAtTime(value, now);
    return value;
  }

  function crossfade(ctx, fromGain, toGain, duration = seconds) {
    const now = ctx.currentTime;
    const from = hold(fromGain.gain, now);
    const to = hold(toGain.gain, now);
    const angle = Math.atan2(to, from);
    const level = Math.hypot(from, to);
    // Follow the equal-power arc. If playback just started, finish its
    // short fade-in while mixing instead of jumping to full volume.
    const steps = 120;
    for (let i = 1; i <= steps; i++) {
      const progress = i / steps;
      const time = now + duration * progress;
      const phase = angle + (Math.PI / 2 - angle) * progress;
      const volume = level + (1 - level) * Math.min(1, progress * Math.max(1, duration / .7));
      fromGain.gain.linearRampToValueAtTime(i === steps ? 0 : volume * Math.cos(phase), time);
      toGain.gain.linearRampToValueAtTime(i === steps ? 1 : volume * Math.sin(phase), time);
    }
  }

  function release(ctx, gainNode, duration = .12) {
    const now = ctx.currentTime;
    hold(gainNode.gain, now);
    gainNode.gain.linearRampToValueAtTime(0, now + duration);
  }

  globalThis.StudyFade = {seconds, crossfade, release};
})();

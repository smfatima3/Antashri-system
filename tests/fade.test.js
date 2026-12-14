const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../docs/fade.js');

function gainNode(ctx, initial, nativeHold = true) {
  let events = [[ctx.currentTime, initial]];
  const gain = {
    get value() {
      let [start, value] = events[0];
      for (const [end, target] of events) {
        if (end > ctx.currentTime) {
          return value + (target - value) * (ctx.currentTime - start) / (end - start);
        }
        [start, value] = [end, target];
      }
      return value;
    },
    linearRampToValueAtTime(value, time) {
      assert(time >= ctx.currentTime && time >= events.at(-1)[0]);
      events.push([time, value]);
    },
    cancelScheduledValues(time) { events = events.filter(([t]) => t < time); },
    setValueAtTime(value, time) { events.push([time, value]); }
  };
  if (nativeHold) gain.cancelAndHoldAtTime = time => {
    if (events.at(-1)[0] > time) events = [[time, gain.value]];
  };
  return {gain};
}

test('mix takes 12 seconds, maintains power and ends at exact silence for the old track', () => {
  const ctx = {currentTime: 0};
  const a = gainNode(ctx, 1), b = gainNode(ctx, 0);
  ctx.currentTime = 8;
  assert.equal(StudyFade.seconds, 12);
  StudyFade.crossfade(ctx, a, b);
  for (let i = 0; i <= 480; i++) {
    ctx.currentTime = 8 + i / 40;
    const angle = Math.PI / 2 * i / 480;
    assert(Math.abs(a.gain.value - Math.cos(angle)) < .00003);
    assert(Math.abs(b.gain.value - Math.sin(angle)) < .00003);
  }
  assert.equal(a.gain.value, 0);
  assert.equal(b.gain.value, 1);
});

for (const nativeHold of [true, false]) {
  test('preserves an interrupted fade-in and stops both tracks during a mix ' +
       (nativeHold ? 'with native hold' : 'with fallback'), () => {
    const ctx = {currentTime: 0};
    const a = gainNode(ctx, 0, nativeHold), b = gainNode(ctx, 0, nativeHold);
    a.gain.linearRampToValueAtTime(1, .7);
    ctx.currentTime = .35;
    StudyFade.crossfade(ctx, a, b, 4);
    assert.equal(a.gain.value, .5);
    assert.equal(b.gain.value, 0);
    ctx.currentTime += 2;
    for (const node of [a, b]) {
      assert(Math.abs(node.gain.value - Math.SQRT1_2) < .00001);
      const before = node.gain.value;
      StudyFade.release(ctx, node, .2);
      assert.equal(node.gain.value, before);
    }
    ctx.currentTime += .1;
    for (const node of [a, b]) assert(Math.abs(node.gain.value - Math.SQRT1_2 / 2) < .00001);
    for (const t of [2.56, 5]) {
      ctx.currentTime = t;
      for (const node of [a, b]) assert.equal(node.gain.value, 0);
    }
  });
}

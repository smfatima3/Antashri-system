// Run with node tests/music.test.js. This drives a virtual audio clock so all
// sections, the loop boundary and device sleep can be exercised in seconds.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../docs/music.js'), 'utf8');

function harness() {
  const active = new Set();
  const timers = new Set();
  const scope = {
    setInterval(fn) { timers.add(fn); return fn; },
    clearInterval(fn) { timers.delete(fn); }
  };
  vm.runInNewContext(code, scope);
  function parameter() {
    function check(v, t) {
      assert(Number.isFinite(v) && v >= 0 && v < 1);
      assert(Number.isFinite(t) && t >= ctx.currentTime);
    }
    return {setValueAtTime:check, linearRampToValueAtTime:check};
  }
  const node = () => ({connect(){},disconnect(){}});
  const ctx = {
    sampleRate:44100, currentTime:0, state:'running',
    createGain:() => ({...node(),gain:parameter()}),
    createStereoPanner:() => ({...node(),pan:{}}),
    createBiquadFilter:() => ({...node(),frequency:{},Q:{}}),
    createConvolver:node,
    createBuffer(channels, length) {
      const samples = Array.from({length:channels}, () => new Float32Array(length));
      return {length, getChannelData:i => samples[i]};
    },
    createBufferSource() {
      return {
        ...node(), playbackRate:{},
        start(t) {
          assert(Number.isFinite(t) && t >= ctx.currentTime);
          assert(this.playbackRate.value >= .8 && this.playbackRate.value <= 1.25);
          assert(this.buffer.getChannelData(0).subarray(0,4800).some(x=>Math.abs(x)>.001));
          active.add(this);
        },
        stop(t) { this.end = t; },
        disconnect() { active.delete(this); }
      };
    }
  };
  function jump(t) {
    ctx.currentTime = t;
    for (const voice of active) if (voice.end <= t) voice.onended();
    for (const schedule of timers) schedule();
  }
  return {music:scope.Music,ctx,active,timers,jump};
}

test('six playable arrangements survive looping and shut down cleanly', () => {
  const {music,ctx,active,timers,jump} = harness();
  assert.equal(new Set(music.tracks.map(t=>t.id)).size,6);
  assert.throws(()=>music.play(ctx,{},'missing'),/Unknown/);
  for (const track of music.tracks) {
    const playing = music.play(ctx,{},track.id);
    for (let i = 0; i < 850; i++) {
      jump(ctx.currentTime+.36);
      assert(active.size > 0 && active.size < 125, track.id);
      assert.equal(timers.size,1);
    }
    jump(ctx.currentTime+7200);
    assert(active.size > 0 && active.size < 125);
    playing.stop();
    playing.stop();
    assert.equal(active.size,0);
    assert.equal(timers.size,0);
  }
});

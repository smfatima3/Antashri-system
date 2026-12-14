const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../docs/library.js');

function signal(f,noteLength=1){
  const rate=44100;
  return Float32Array.from({length:rate*8},(_,i)=>{
    const t=i/rate;
    return .6*Math.sin(2*Math.PI*f*t)*Math.exp(-14*(t%noteLength));
  });
}
test('estimated pulse and relative brightness of known test tones',()=>{
  const low=Library.measure(signal(220,.5),44100);
  const high=Library.measure(signal(2800,.5),44100);
  assert.equal(low.bpm,120);
  assert.ok(high.brightness>low.brightness);
  assert.ok(high.energy>low.energy && high.energy<=1);
});
test('reject very short and silent recordings',()=>{
  assert.throws(()=>Library.measure(new Float32Array(5),44100),/five seconds/);
  assert.throws(()=>Library.measure(new Float32Array(44100*7),44100),/clear sound/);
});

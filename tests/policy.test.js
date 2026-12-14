const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../docs/detector.js');
require('../docs/music.js');
require('../docs/policy.js');
const run=(text,overrides={})=>Policy.decide({text,evidence:Detector.detect(text),...overrides},Music.tracks);
test('the browser detector handles ambiguous feelings and negation',()=>{
  for(const [phrase,mood] of [
    ["I miss my family back home.","sad"],["I’m overwhelmed","stressed"],
    ["I am furious","angry"],["I'm in love","romantic"],["I feel at ease","calm"],
    ["I just got promoted!","happy"],["Time for my workout","energetic"],
    ["I was nervous but now I feel relieved","calm"],["I'm not sad","neutral"],
    ["She is sad and lonely.","neutral"],["My friend is happy but I am sad.","sad"],
    ["I'm happy and sad","neutral"],["I want to feel happy.","neutral"],
    ["I was anxious yesterday.","neutral"],["Please play a sad song","neutral"]
  ]) assert.equal(Detector.detect(phrase).emotion,mood,phrase);
});
test('silence and shared surroundings beat an automatic start',()=>{
  const ready={auto:true,history:['stressed']};
  for(const phrase of ['No music please','I need some quiet','I am in a meeting','Please stop','I don’t want any music','Turn off the music','I am driving','We are talking']){
    assert.equal(run('I am stressed. '+phrase,ready).action,'quiet',phrase);
  }
  assert.equal(run("I can't stop worrying",ready).action,'play');
  assert.equal(run('I feel stressed',{...ready,room:'shared'}).action,'offer');
});
test('stability, cooldown, consent, uncertainty and active playback are separate gates',()=>{
  const t='I feel overwhelmed';
  const ready={auto:true,history:['stressed']};
  assert.equal(run(t,ready).action,'play');
  for(const change of [{elapsed:14},{auto:false},{history:[]},{history:['sad']},{active:true}]){
    assert.equal(run(t,{...ready,...change}).action,'offer');
  }
  assert.equal(run('What time is it?',ready).action,'hold');
  assert.equal(run('Play Blue Hour').ranked[0].track.id,'haze');
  assert.equal(run('My day',{correction:'calm'}).state,'calm');
});
test('individual goal, setting, track feedback and semantics influence real scores',()=>{
  const top=d=>d.ranked[0].track;
  const t='I am very happy';
  const a=run(t,{goal:'match'}), b=run(t,{goal:'ease'}), c=run(t,{goal:'match',room:'busy'});
  assert.ok(top(b).energy<top(a).energy && top(c).energy<top(a).energy);
  const disliked=run(t,{goal:'ease',feedback:{[top(b).id]:-1}});
  assert.ok(disliked.ranked.find(r=>r.track.id===top(b).id).score<b.ranked[0].score);
  const semantic=run(t,{semantic:{gold:.75}});
  assert.equal(semantic.ranked.find(r=>r.track.id==='gold').parts.context,.12);
  for(const r of semantic.ranked)assert.equal(r.score,Object.values(r.parts).reduce((a,b)=>a+b,0));
});

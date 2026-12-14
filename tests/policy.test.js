const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../docs/detector.js');
require('../docs/music.js');
require('../docs/youtube.js');
require('../docs/readiness.js');
require('../docs/policy.js');
const run=(text,overrides={})=>Policy.decide({text,evidence:Detector.detect(text),...overrides},Music.tracks);
test('ready-to-study check-ins can request focus without a previous track',()=>{
  for(const phrase of ['I feel motivated to study','I am ready to study','I’ve started studying']){
    const d=run(phrase);
    assert.equal(d.goal,'focus');
    assert.equal(d.action,'offer');
    assert.equal(d.ranked[0].track.title,'First Light');
  }
  assert.equal(run('I am ready to study. No music please.').action,'quiet');
});
test('the new focus ranking keeps the room and ratings, leaving earlier requests behind',()=>{
  const previous=run('Play Golden Mile while I study, I feel demotivated');
  const {input,d,target}=Policy.studyFocus('quiet',{},Music.tracks);
  assert.equal(previous.ranked[0].track.title,'Golden Mile');
  assert.equal(target.title,'First Light');
  assert.equal(d.target.energy,.24);
  assert.ok(target.bpm<previous.ranked[0].track.bpm);
  assert.ok(target.energy<previous.ranked[0].track.energy);
  assert.equal(input.auto,false);
  assert.ok(d.ranked.every(c=>!c.parts.context && !c.parts.request));
  const reranked=Policy.studyFocus('shared',{drift:-1,window:1},Music.tracks);
  assert.equal(reranked.d.room,'shared');
  assert.equal(reranked.target.title,'Rain on Glass');
  assert.ok(YoutubePicks.suggestions(d).every(p=>p.instrumental));
});
test('low drive plus studying offers a motivational start and a focus alternative',()=>{
  for(const phrase of [
    "I feel demotivated. I want to study but I'm feeling dull.",
    "I have no motivation to study.", "I’m unmotivated but I have to revise.",
    "I can’t get started on my homework.", "I don't feel motivated to study."
  ]){
    const d=run(phrase,{goal:'auto'});
    assert.equal(d.state,'demotivated',phrase);
    assert.equal(d.goal,'motivate');
    assert.equal(d.action,'offer');
    assert.equal(d.ranked[0].track.id,'gold');
    const songs=YoutubePicks.suggestions(d);
    assert.deepEqual(songs.map(p=>p.title),['Hall of Fame','Unstoppable','Experience']);
    assert.ok(songs.at(-1).instrumental);
    for(const {url} of songs)assert.match(url,/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  }
});
test('focus, manual goal, explicit music preferences and quiet override inferred motivation',()=>{
  const text="I need to study but I feel demotivated.";
  const yt=phrase=>YoutubePicks.suggestions(run(phrase));
  assert.equal(run('I want to study').goal,'focus');
  assert.equal(run('Play motivational songs').goal,'motivate');
  assert.equal(run(text,{goal:'ease'}).goal,'ease');
  assert.equal(run(text,{goal:'focus'}).goal,'focus');
  assert.equal(run("I'm not demotivated, I want to study.").goal,'focus');
  assert.ok(yt(text+' No lyrics.').length>0);
  assert.ok(yt(text+' No lyrics.').every(x=>x.instrumental));
  for(const suffix of [' No music please.', ' I am in a meeting.', ' I need silence.']){
    assert.deepEqual(yt(text+suffix),[]);
  }
  assert.deepEqual(yt('This book is dull.'),[]);
  assert.equal(run(text,{room:'shared',history:['demotivated'],auto:true}).action,'offer');
});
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
test('contrast reflects the score trace, including when a goal switch changes the winner',()=>{
  const text='I have to study but I am feeling unmotivated.';
  const boost=run(text), focus=run(text,{goal:'focus'});
  assert.notEqual(boost.ranked[0].track.id,focus.ranked[0].track.id);
  assert.ok(boost.target.energy>focus.target.energy);
  for(const decision of [boost,focus,run(text,{feedback:{gold:-1}}),run('Play Golden Mile')]){
    const c=Policy.contrast(decision);
    const [first,second]=decision.ranked;
    assert.equal(c.winner,first.track.title);
    assert.equal(c.runner,second.track.title);
    assert.equal(c.advantage,Math.max(...Object.values(c.delta)));
    assert.ok(Math.abs(Object.values(c.delta).reduce((a,b)=>a+b,0)-c.margin)<1e-10);
    assert.equal(c.margin,first.score-second.score);
  }
  assert.equal(Policy.contrast(run('No music')),null);
});

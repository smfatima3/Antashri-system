/* Shared by the web and desktop builds. No microphone or storage here.
 * All weights are design choices to test, not clinical or learned effects. */
(() => {
  'use strict';
  const rooms = ['quiet', 'busy', 'shared'];
  const goals = ['ease', 'match', 'lift', 'focus', 'motivate'];
  const profiles = {
    stressed:[.78,.28], angry:[.86,.23], sad:[.21,.25], calm:[.2,.62],
    happy:[.63,.87], energetic:[.82,.78], romantic:[.36,.69], neutral:[.36,.52],
    demotivated:[.22,.37]
  };
  const phrases = {
    ease:'settle into a gentler pace', match:'stay close to your current mood',
    lift:'move toward a brighter sound', focus:'keep the music in the background',
    motivate:'give you a steady beat to get started'
  };
  function intent(text) {
    const t = text.toLowerCase().replace(/’/g, "'")
      .replace(/\b(?:not (?:feeling )?motivated|don't feel motivated|can't get started|can't motivate myself|can't focus)\b/g,'low drive');
    const optOut = /\b(?:no (?:more |background |loud |other |more of this )?(?:music|sound|songs?|audio|tunes?)|(?:please )?(?:stop|pause|mute|silence|hush|shut it off|turn (?:it|the music|this) off|turn off (?:the )?(?:music|sound|song))|(?:don't|do not|dont|never|won't|wouldn't|can't|cannot|not|avoid|without|rather than|no need (?:for|to))\b[^.!?]{0,55}\b(?:music|songs?|playing|play|sound|listen|audio)|(?:need|prefer|keep|want|stay|some|be|like|in|please) (?:it |some |a little |the room )?quiet|quiet please|leave me alone|too loud)\b/.test(t.replace(/\b(?:can't|cannot|won't|couldn't) stop (?:worrying|thinking|crying|smiling|laughing)\b/g,''))
        || /^(?:quiet|nothing|no thanks|no|quiet time)[.!\s]*$/.test(t.trim());
    const talking = /\b(?:in (?:a |the )?(?:call|meeting|conversation|class)|on (?:a |the )?(?:call|phone|meeting)|we're talking|we are talking|someone is (?:speaking|talking|sleeping)|(?:i am|i'm) (?:driving|talking|speaking)|baby is asleep)\b/.test(t);
    const request = /\b(?:play|put on|listen to|suggest (?:a |some )?(?:track|music|song)|(?:want|need|would like|i'd like) (?:some |a |to hear |something )?(?:\w+ ){0,2}(?:music|song|track|piano|guitar|ambient|acoustic))\b/.test(t);
    const study = /\b(?:study|studying|schoolwork|homework|revise|revising|exam prep|assignment|coursework|revision)\b/.test(t);
    const motivate = /\b(?:motivat(?:ional|ing) (?:songs?|music|tracks?|playlist|beats?)|(?:need|want|give me|looking for|play) (?:a |some |more )?(?:motivation|motivational|a boost|an energy boost)|motivate me|pump me up|help me get started|need a boost)\b/.test(t);
    const focus = /\b(?:help me (?:study|focus|concentrate)|(?:need|want|trying|time|have) to (?:study|concentrate|focus|revise)|(?:study|focus) (?:music|songs?|beats?|playlist)|music (?:for|to) (?:studying|study|focus)|(?:doing|finishing) my homework)\b/.test(t)
      || (study && Readiness.detect(text)==='ready');
    const instrumental = /\b(?:instrumentals?|lyric[- ]?free|(?:without|no|avoid) (?:any )?(?:words|lyrics|vocals|singing)|no singing|music without words)\b/.test(t);
    return {optOut,talking,request:request||motivate||focus||instrumental,study,motivate,focus,instrumental};
  }
  function decide(input, tracks) {
    const {text, evidence, semantic={}, history=[], correction='', feedback={}, auto=false,
        elapsed=Infinity, active=false} = input;
    const room = rooms.includes(input.room) ? input.room : 'quiet';
    const state = Object.hasOwn(profiles,correction) ? correction : evidence.emotion;
    const agreed = Boolean(correction);
    const clear = agreed || (state!=='neutral' && evidence.confidence>=.55);
    const {optOut,talking,request,study,motivate,focus,instrumental} = intent(text);
    const inferred = motivate || state==='demotivated' ? 'motivate' :
      focus || (study && state==='neutral' && request) ? 'focus' : 'ease';
    const goal = goals.includes(input.goal) ? input.goal : inferred;
    const stable = clear && history.length>0 && history.at(-1)===state && state!=='neutral';
    const why = agreed ? 'You chose '+state+' as your current mood.' : evidence.reasoning;
    const base = {state,stable,why,room,goal,study,instrumental,ranked:[],action:'hold',clear};
    if (optOut) return {...base,action:'quiet',reason:'You asked for quiet. Playback and automatic starts are off.'};
    if (talking) return {...base,action:'quiet',reason:'This sounds like a time to keep the room quiet.'};
    if (!clear && !request) return {...base,reason:'Choose a feeling or add a little more context. Nothing will start.'};
    let [energy,warmth]=profiles[state]||profiles.neutral;
    if (goal==='ease') {
      energy = state==='sad' ? .21 : state==='stressed' || state==='angry' ? .15 : .25;
      warmth = state==='sad' ? .36 : state==='stressed' || state==='angry' ? .42 : .71;
    } else if (goal==='lift') {
      energy = state==='sad'||state==='stressed' ? .42 : .61;
      warmth=.86;
    } else if (goal==='motivate') {
      energy=study ? .69 : .78; warmth=.84;
    } else if (goal==='focus') {
      energy=.24; warmth=.49;
    } else if (!correction && evidence.intensity) {
      energy=Math.min(.92,energy*(.85+.25*evidence.intensity));
    }
    if (room==='busy') energy=Math.min(energy,goal==='motivate' ? .55 : .32);
    const name=text.toLowerCase();
    const ranked=tracks.map(track=>{
      const pace=1-Math.abs(track.energy-energy), tone=1-Math.abs(track.warmth-warmth);
      const fit=goal==='focus' ? ({ambient:1,piano:.78,acoustic:.48,rhythm:.1}[track.style]??.5)
        : room==='busy' ? ({ambient:1,piano:.75,acoustic:.35,rhythm:.12}[track.style]??.5) : .5;
      const bonus = Math.min(.17,Math.max(-.25, (feedback[track.id]||0)*.13));
      const cosine=Number.isFinite(semantic[track.id])?semantic[track.id]:0;
      const exact=request && name.includes(track.title.toLowerCase());
      const instruments=track.description.toLowerCase().split(/[^a-z]+/).filter(w=>w.length>=4);
      const cue=track.id!=='local' && (instruments.some(w=>name.split(/\W+/).includes(w)) || name.split(/\W+/).includes(track.style));
      const parts={energy:.50*pace,brightness:.30*tone,setting:.20*fit,
        context:.16*cosine,feedback:bonus,request:exact?2:cue?.22:0};
      return {track,parts,score:Object.values(parts).reduce((a,b)=>a+b,0)};
    }).sort((a,b)=> b.score-a.score || a.track.bpm-b.track.bpm);
    const best=ranked[0];
    const reason = best.parts.request===2 ? 'You asked for this piece by name.' :
      best.track.id==='local' ? 'Your recording ranked first using its estimated energy and brightness.' :
      goal==='motivate' && study ?
        'Try a motivational track to start studying, then switch to an instrumental when you want to focus.' :
      'To '+phrases[goal]+', I chose '+best.track.description.toLowerCase()+' at '+best.track.bpm+' BPM.'+
      (room==='busy'?' The room setting favors lower energy.':'')+
      (best.parts.request===.22?' Your instrument request added weight.':'')+
      (best.parts.feedback>0?' Your earlier feedback favored this piece.':'');
    let gate = '';
    if (best.track.id==='local') gate='Tracks from your device require manual play.';
    else if (room==='shared') gate='Shared space. Press play only when it suits everyone.';
    else if (active) gate='Music is already playing. Switch only if you want to.';
    else if (!auto) gate='Press play when you’re ready.';
    else if (elapsed<30) gate='Waiting at least 30 seconds between starts.';
    else if (!stable) gate='Automatic play waits for two consistent check-ins.';
    else if (state==='neutral' && !request) gate='You can start this one manually.';
    return {...base,ranked,reason,gate,action:gate?'offer':'play',target:{energy,warmth}};
  }
  // Compare real additive contributions, accounting for both gains and losses.
  function contrast(decision){
    const [first,second]=decision.ranked;
    if(!second)return null;
    const delta=Object.fromEntries(Object.keys(first.parts).map(k=>[k,first.parts[k]-second.parts[k]]));
    const factor=Object.keys(delta).sort((a,b)=>delta[b]-delta[a])[0];
    return {winner:first.track.title,runner:second.track.title,margin:first.score-second.score,
      factor,advantage:delta[factor],delta};
  }
  // A new goal has its own evidence. Do not carry over a title request,
  // inferred emotion or semantic matches from the motivational check-in.
  function studyFocus(room, feedback, catalog) {
    const input={text:'study music',goal:'focus',room,feedback:{...feedback},
      evidence:{emotion:'neutral',confidence:0},auto:false};
    const d=decide(input,catalog);
    const target=d.ranked[0].track;
    return {input,d,target};
  }
  globalThis.Policy = {decide, intent, contrast, studyFocus};
})();

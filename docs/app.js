/* Per-tab session. No analytics, persistent storage, cross-tab state or remote APIs. */
'use strict';
const $ = id => document.getElementById(id);
const tracks = [...Music.tracks];
let importVersion=0;
let audio, master, current, selected=tracks[0], historyLabels=[], feedback={}, turn=0;
let lastStart=-Infinity, quiet=false, latest=0, capabilities=null, recording=null;
let timer=null, previousTurn='', voted=false;
const goals={ease:'Wind down',match:'Match my mood',lift:'Lift my mood',motivate:'Get motivated',focus:'Stay focused'};
const outcomes={
  motivate:['Ready to get started?','More ready','Less ready'],
  focus:['How is your focus?','More focused','Less focused'],
  lift:['How is your mood?','Brighter','Lower'],
  match:['Does the music fit?','Good fit','Poor fit'],
  ease:['How do you feel?','More at ease','Less at ease']
};
let listeningGoal='ease';
let studyBoost=false, transition=null, returning=null, external=false;
const local = ['127.0.0.1','localhost'].includes(location.hostname);
const icon = mode => '<svg aria-hidden="true"><use href="#'+mode+'"/></svg>';
const capitalize = s => s.slice(0,1).toUpperCase()+s.slice(1);
$('menu').onclick=()=> $('menu').setAttribute('aria-expanded',String($('links').classList.toggle('open')));
$('links').onclick=()=>{$('links').classList.remove('open');$('menu').setAttribute('aria-expanded','false')};
for(let i=0;i<25;i++){
  const bar=document.createElement('i');
  bar.style.height=(4+Math.pow(Math.sin(i*.45),2)*20+Math.sin(i*2.5)*6+5)+'px';
  bar.style.animationDelay=(-i*.13)+'s';
  $('wave').append(bar);
}
function streamUI(){
  const playing=Boolean(current);
  $('playState').textContent=transition?'Fading into focus':playing?'Now playing':quiet?'Quiet mode':'Ready to preview';
  $('listenBtn').innerHTML=icon(playing?'stop':'play');
  $('preview').querySelector('.circle').innerHTML=icon(playing?'stop':'play');
  $('prevLabel').textContent=playing?'Now playing':quiet?'Leave quiet mode':'Listen to a sample';
  $('prevTitle').textContent=selected.title;
  $('preview').classList.toggle('playing',playing);
  for(const id of ['preview','listenBtn']){
    $(id).setAttribute('aria-label',(playing?'Stop ':quiet?'Leave quiet mode and play ':'Play ')+selected.title);
  }
  $('title').textContent=selected.title;
  $('tempo').textContent=selected.bpm?(selected.id==='local'?'≈ ':'')+selected.bpm+' BPM':'Free pulse';
  $('instruments').textContent=selected.description;
  $('art').dataset.track=selected.id;
  studyUI();
  $('compare').onchange?.();
}
function voice(track){
  const gain=audio.createGain();
  gain.gain.value=0;
  gain.connect(master);
  try{
    const handle=track.play?track.play(gain):Music.play(audio,gain,track.id);
    return {gain,handle,track};
  }catch(error){gain.disconnect();throw error}
}
function dispose(source){
  source.handle.stop();
  source.gain.disconnect();
}
function releaseVoice(source,fade){
  StudyFade.release(audio,source.gain,fade);
  setTimeout(()=>dispose(source),fade*1000+80);
}
function stop(fade=.12){
  if(returning){
    clearTimeout(returning.timer);
    releaseVoice(returning.source,fade);
    returning=null;
  }
  if(transition){
    releaseVoice(transition.next,fade);
    clearTransition();
  }
  if(current)releaseVoice(current,fade);
  current=null;
  if(studyBoost)$('rate').hidden=true;
  clearTimeout(timer);
  streamUI();
}
async function enableSound(){
  if(!audio){
    audio=new AudioContext();
    master=audio.createGain();
    master.gain.value=Number($('volume').value)/100;
    master.connect(audio.destination);
  }
  await audio.resume();
}
async function start(){
  const version=++latest;
  try{
    await enableSound();
    if(version!==latest||recording)return;
    stop();
    if(quiet){
      quiet=false;
      $('gate').textContent='You chose to start playback. Automatic play remains off.';
      $('why').textContent='You can return to quiet at any time.';
      $('result').textContent='Manual preview';
    }
    current=voice(selected);
    current.study=studyBoost;
    current.gain.gain.linearRampToValueAtTime(1,audio.currentTime+.7);
    external=false;
    if(studyBoost)$('gate').textContent='';
    beginPreview();
  }catch(e){$('error').textContent='Audio could not start. Try pressing play in a current browser.';stop()}
}
function beginPreview(){
  ratingLabels();
  lastStart=performance.now();
  $('rate').hidden=false;
  $('feedback').textContent='';
  voted=false;
  $('rate').querySelectorAll('button').forEach(b=>b.disabled=false);
  streamUI();
  clearTimeout(timer);
  timer=setTimeout(()=>stop(1.2),180000);
}
function ratingLabels(){
  const [question,positive,negative]=outcomes[listeningGoal];
  $('rateQuestion').textContent=question;
  $('rate').querySelector('[data-fb="1"]').textContent=canFade()?'Ready → Focus':positive;
  $('rate').querySelector('[data-fb="-1"]').textContent=negative;
  $('rate').querySelector('[data-fb="0"]').textContent=listeningGoal==='match'?'Unsure':'Same';
}
function toggle(){
  if(recording)return;
  if(current){latest++;stop();$('auto').checked=false;}
  else start();
}
$('listenBtn').onclick=toggle;
$('preview').onclick=toggle;
$('volume').oninput=()=>{if(master)master.gain.setTargetAtTime(+$('volume').value/100,audio.currentTime,.04)};
function describe(title,why,gate=''){
  $('result').textContent=title;
  $('why').textContent=why;
  $('gate').textContent=gate;
}
function focusPlan(){
  return Policy.studyFocus($('room').value,feedback,Music.tracks);
}
function canFade(plan){
  if(!studyBoost || !current?.study || current.track.id==='local')return false;
  const {target}=plan || focusPlan();
  return current.track.bpm>target.bpm && current.track.energy>target.energy;
}
function studyUI(){
  const show=studyBoost && !quiet && (!current || canFade());
  $('study').hidden=!show;
  $('study').closest('.player').classList.toggle('mixing',!!transition);
  if(!show)return;
  $('mix').value=0;
  $('playerCaption').textContent=transition?'Changing tracks':current?'Study session':'Suggested for you';
  $('keep').hidden=!transition;
  $('ready').hidden=!!transition;
  if(transition){
    $('keep').textContent='Keep '+selected.title;
    $('studyHint').textContent=transition.signal+' Fading from '+selected.title+' to '+
      transition.target.title+' over '+StudyFade.seconds+' seconds. '+transition.purpose;
    return;
  }
  $('ready').textContent=current?'I’m ready to focus':'Show focus picks';
  const cue=$('room').value==='shared' || $('mood').value?'tap below':'tap below or submit “I feel motivated now”';
  $('studyHint').textContent=current?
    'When you’re ready, '+cue+' to fade into '+focusPlan().target.title+' over '+StudyFade.seconds+' seconds.':
    external?'Pause YouTube in its tab before starting a new track. You can switch to focus suggestions here.':
    'Press play to start. You decide when to fade into focus music.';
}
function clearTransition(){
  clearInterval(transition.tick);
  transition=null;
  $('error').textContent='';
  $('study').closest('.player').classList.remove('mixing');
}
function keepTrack(){
  if(transition){
    const {next}=transition;
    StudyFade.crossfade(audio,next.gain,current.gain,.65);
    returning={source:next,timer:setTimeout(()=>{dispose(next);returning=null},750)};
    clearTransition();
    streamUI();
    $('ready').focus({preventScroll:true});
    timer=setTimeout(()=>stop(1.2),Math.max(1,180000-(performance.now()-lastStart)));
  }
  $('studyHint').textContent='Keeping '+selected.title+'. Choose focus whenever you’re ready.';
}
function finishFocus(plan){
  const {target,input,d,signal,purpose,next,typed}=plan;
  const previous=selected, youtube=external;
  if(next){
    clearTransition();
    dispose(current);
    current=next;
    if(plan.rated)feedback[previous.id]=1;
  }
  discardResults();
  selected=target;
  listeningGoal='focus';
  $('goal').value='focus';
  $('mood').value='';
  if(typed)turn++;
  $('history').textContent=turn+' check-in'+(turn===1?'':'s')+' · focus';
  // Readiness describes a goal. It does not confirm the last inferred mood.
  previousTurn='';
  historyLabels=[];
  $('playerCaption').textContent=next?'Focus session':'Suggested for focus';
  const change=next?'I faded from '+previous.title+' ('+previous.bpm+' BPM) to ':'Try ';
  const energy='The focus target is '+Math.round(d.target.energy*100)+'/100 for energy. '+
    target.title+' scores '+Math.round(target.energy*100)+'/100'+
    (next?', down from '+Math.round(previous.energy*100)+'/100.':'.');
  describe(next?'From motivation to focus':'Music for focus',
    signal+' '+change+target.title+' ('+target.bpm+' BPM). '+purpose,
    youtube?'Pause the previous song in YouTube before playing a new one.':next?
    energy:'Press play when you’re ready.');
  showYoutube(d);
  explain(input,d,Music.tracks,signal);
  options(d,signal);
  $('decision').after($('rate'),$('feedback'));
  if(next)beginPreview();
  else streamUI();
}
function toFocus(signal,{typed=false,rated=false}={}){
  if(!studyBoost || transition || recording || quiet || $('find').disabled)return;
  const plan=focusPlan();
  if(current && !canFade(plan))return;
  latest++;
  $('auto').checked=false;
  const {target}=plan;
  plan.signal=signal;
  plan.typed=typed;
  plan.rated=rated;
  plan.purpose=current?'I chose a slower instrumental so the music can stay in the background while you study.':
    'For studying, I looked for a lower-energy instrumental that can stay in the background.';
  if(!current)return finishFocus(plan);
  try{
    if(returning && returning.source.track===target){
      clearTimeout(returning.timer);
      plan.next=returning.source;
      returning=null;
    }else plan.next=voice(target);
    plan.start=audio.currentTime;
    StudyFade.crossfade(audio,current.gain,plan.next.gain);
  }catch{
    if(plan.next)dispose(plan.next);
    $('studyHint').textContent='Couldn’t start the focus track. Try again or choose another piece.';
    return;
  }
  clearTimeout(timer);
  transition=plan;
  streamUI();
  $('keep').focus({preventScroll:true});
  plan.tick=setInterval(()=>{
    if(transition!==plan)return;
    // Follow the audio clock, including any pauses imposed by the browser.
    const progress=(audio.currentTime-plan.start)/StudyFade.seconds;
    $('mix').value=Math.min(1,progress);
    if(progress>=1)finishFocus(plan);
  },100);
}
$('ready').onclick=()=>toFocus(current?'You said you’re ready to focus.':'You asked for focus suggestions.');
$('keep').onclick=keepTrack;
function discardResults(){
  listeningGoal='ease';
  studyBoost=false;
  external=false;
  $('study').hidden=true;
  $('options').after($('rate'),$('feedback'));
  $('explain').hidden=true;
  $('explain').open=false;
  $('compare').onchange=null;
  $('applyGoal').onclick=null;
  for(const id of ['compare','evidence','winner','difference'])$(id).replaceChildren();
  $('options').replaceChildren();
  $('youtube').hidden=true;
  $('ytLinks').replaceChildren();
  $('scores').replaceChildren();
  $('math').hidden=true;
  $('math').open=false;
  $('playerCaption').textContent='Original instrumental';
  $('rate').hidden=true;
  $('feedback').textContent='';
}
function silence(reason){
  latest++;
  if(recording)recording.cancel();
  quiet=true;
  $('auto').checked=false;
  historyLabels=[];
  previousTurn='';
  discardResults();
  stop();
  describe('Space for quiet',reason,'Only a manual play will restart the music.');
}
$('silence').onclick=()=>silence('Playback and automatic starts are off.');
$('auto').onchange=()=>{
  if($('auto').checked && quiet){
    quiet=false;
    streamUI();
    describe('Ready for a fresh check-in','You enabled automatic playback again.');
  }
};
$('reset').onclick=()=>{
  latest++;
  if(recording)recording.cancel();
  HTMLFormElement.prototype.reset.call($('checkin'));
  importVersion++;tracks.splice(Music.tracks.length);$('fileStatus').textContent='';
  document.querySelector('.library').open=false;
  historyLabels=[];turn=0;feedback={};quiet=false;previousTurn='';
  selected=tracks[0];lastStart=-Infinity;
  stop();discardResults();
  $('history').textContent='No check-ins yet';
  $('roomHint').textContent='Optional 3-second level check';
  $('playerCaption').textContent='Original instrumental';
  $('error').textContent='';
  describe('Your listening session','Try an example or write a few words. You can correct the feeling, choose a goal and decide when to play.');
};
$('file').onchange=async()=>{
  const file=$('file').files[0];
  if(!file || recording)return;
  const generation=++importVersion;
  $('fileStatus').textContent='Measuring the recording in this tab…';
  try{
    await enableSound();
    const localTrack=await Library.importFile(file,audio);
    if(generation!==importVersion)return;
    latest++;
    stop();discardResults();delete feedback.local;
    tracks.splice(Music.tracks.length,1,localTrack);
    selected=localTrack;
    streamUI();
    $('playerCaption').textContent='On this device';
    $('fileStatus').textContent='Added for this session. Estimated brightness '+Math.round(100*localTrack.warmth)+'%.';
    describe('Your recording','Press play to preview, or submit a check-in to compare this piece with the six instrumentals.');
  }catch(e){
    if(generation===importVersion)$('fileStatus').textContent=e.name==='EncodingError'?'Unsupported audio. Try an MP3 or WAV.':e.message;
  }
};
for(const b of document.querySelectorAll('[data-sample]')){
  b.onclick=()=>{$('text').value=b.dataset.sample;$('mood').value='';$('text').focus();$('error').textContent=''};
}
$('rate').onclick=e=>{
  const button=e.target.closest('[data-fb]');
  if(!button || voted || transition)return;
  const vote=Number(button.dataset.fb);
  if(vote>0 && canFade()){
    toFocus('You marked yourself ready to focus.',{rated:true});
    return;
  }
  voted=true;
  feedback[selected.id]=vote;
  if(vote<0){$('auto').checked=false;stop()}
  $('feedback').textContent=vote===0?'No preference applied.':vote<0?
    'Music stopped. This piece will rank lower in this session.':'This piece will get a small boost in this session.';
  $('rate').querySelectorAll('button').forEach(b=>b.disabled=true);
};
function showYoutube(d){
  const picks=YoutubePicks.suggestions(d);
  if(!picks.length || quiet)return;
  $('ytGoal').textContent=d.goal==='motivate' && d.study?'Study motivation':goals[d.goal];
  for(const pick of picks){
    const a=document.createElement('a');
    a.href=pick.url;
    a.target='_blank';
    a.rel='noopener noreferrer';
    const badge=document.createElement('span');
    badge.className='ytPlay';
    badge.innerHTML=icon('play');
    const meta=document.createElement('span');
    const title=document.createElement('strong');
    title.textContent=pick.title;
    const by=document.createElement('small');
    by.textContent=pick.artist+(pick.instrumental?' · Instrumental':'');
    meta.append(title,by);
    a.append(badge,meta);
    a.insertAdjacentHTML('beforeend',icon('out'));
    a.setAttribute('aria-label',pick.title+' by '+pick.artist+' on YouTube, opens in a new tab');
    a.onclick=()=>{
      latest++;
      if(recording)recording.cancel();
      external=true;
      stop();
      $('auto').checked=false;
      $('gate').textContent='Local playback is off. Use the YouTube tab to control that song.';
    };
    $('ytLinks').append(a);
  }
  $('youtube').hidden=false;
}
function explain(input,d,catalog=tracks,signal=''){
  // Reuse the original evidence and ratings. A preview never triggers sound,
  // calls a model, or adds a check-in.
  const factors={energy:'energy fit',brightness:'brightness fit',setting:'setting fit',
    context:'text similarity',feedback:'earlier feedback',request:'a requested instrument or title'};
  const c=Policy.contrast(d);
  if(!c)return;
  $('explain').hidden=false;
  const evidence=signal || (d.clear?d.why:'The request gives a goal without a clear mood.');
  const goalSource=input.goal==='auto'?'Suggested goal':'Your goal';
  $('evidence').textContent=evidence+' '+goalSource+' · '+goals[d.goal]+'.';
  $('winner').textContent=c.margin<.000001 ?
    c.winner+' and '+c.runner+' tied on total score.' :
    c.winner+' beat '+c.runner+' by '+c.margin.toFixed(3)+' points. Its largest advantage came from '+
    factors[c.factor]+' (+'+c.advantage.toFixed(3)+').';
  const compare=$('compare');
  for(const [id,label] of Object.entries(goals)){
    if(id!==d.goal)compare.add(new Option(label,id));
  }
  compare.value=d.goal==='motivate'?'focus':d.goal==='focus'?'motivate':d.goal==='ease'?'lift':'ease';
  compare.onchange=()=>{
    const fade=compare.value==='focus' && canFade();
    const other=fade?focusPlan().d:Policy.decide({...input,goal:compare.value,auto:false},catalog);
    $('applyGoal').firstChild.textContent=fade?'Fade into focus ':'Use this goal ';
    const next=other.ranked[0].track;
    const change=next.id===d.ranked[0].track.id ? next.title+' would still rank first.' :
      next.title+' would replace '+c.winner+' as the top local pick.';
    const energy=x=>Math.round(x.target.energy*100);
    $('difference').textContent=change+' Target energy on a 0–100 scale would '+
      (energy(d)===energy(other)?'stay at '+energy(d):'move from '+energy(d)+' to '+energy(other))+'.'+
      (fade?' The fade ranks built-in music for a new study goal, leaving earlier song requests behind.':'');
  };
  compare.onchange();
  $('applyGoal').onclick=()=>{
    if(recording || transition || $('find').disabled)return;
    if(compare.value==='focus' && canFade()){
      toFocus('You changed your listening goal to focus.');
      return;
    }
    $('goal').value=compare.value;
    $('auto').checked=false;
    $('checkin').requestSubmit();
  };
}
function options(d,signal=''){
  $('math').hidden=false;
  for(const candidate of d.ranked){
    const p=document.createElement('p');
    const strong=document.createElement('strong');
    strong.textContent=candidate.track.title+'  '+candidate.score.toFixed(3);
    p.append(strong,document.createElement('br'),Object.entries(candidate.parts)
      .filter(([,v])=>v!==0).map(([k,v])=>capitalize(k)+' '+v.toFixed(3)).join(' · '));
    $('scores').append(p);
  }
  for(const {track} of d.ranked){
    const b=document.createElement('button');
    b.textContent=track.title;
    b.classList.toggle('chosen',track.id===selected.id);
    b.setAttribute('aria-pressed',String(track.id===selected.id));
    b.onclick=()=>{
      if(recording || transition)return;
      latest++;
      if(selected!==track){
        stop();selected=track;streamUI();$('rate').hidden=true;$('feedback').textContent='';
      }
      for(const other of $('options').children){
        other.classList.toggle('chosen',other===b);
        other.setAttribute('aria-pressed',String(other===b));
      }
      $('playerCaption').textContent=track===d.ranked[0].track?'Suggested for you':'Your selection';
      describe(signal?'Music for focus':capitalize(d.state)+' cue',(signal||d.why)+' '+(track===d.ranked[0].track?d.reason:
        'You chose an alternative. The ranking below shows how it compared.'),current?'Playing.':'Press play when you’re ready.');
    };
    $('options').append(b);
  }
}
async function post(url,body,kind='application/json'){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':kind,'X-Antashri':'1'},body,cache:'no-store'});
  if(!response.ok) throw Error('offline');
  return response.json();
}
$('checkin').onsubmit=async e=>{
  e.preventDefault();
  if(recording)return;
  const text=$('text').value.trim();
  const correction=$('mood').value;
  const goal=$('goal').value,room=$('room').value;
  const key=(text.toLowerCase()+'|'+correction);
  const auto=$('auto').checked && !quiet;
  $('error').textContent='';
  if(!text && !correction){$('error').textContent='Add a few words or choose a current feeling.';return}
  const version=++latest;
  const flags=Policy.intent(text);
  const signal=Readiness.detect(text);
  if(studyBoost && current && signal==='wait'){
    keepTrack();
    return;
  }
  if(flags.optOut || flags.talking){
    silence(flags.optOut?'You asked for quiet. The music has stopped.':'This sounds like a time to keep the room quiet.');
    $('history').textContent='Listening paused';return;
  }
  if(transition){
    $('error').textContent='A transition is in progress. Let it finish, keep the first track or stop playback.';
    return;
  }
  if(goal==='focus' && key===previousTurn && canFade()){
    toFocus('You changed your listening goal to focus.');
    return;
  }
  if(studyBoost && signal==='ready' && (!current || canFade()) &&
      ['auto','motivate','focus'].includes(goal)){
    if(correction){
      $('studyHint').textContent='You selected a current feeling. Choose focus below to confirm the change.';
    }else if(current && room==='shared'){
      $('studyHint').textContent='You’re in a shared space. Choose focus below if a change suits everyone.';
    }else{
      toFocus('You said you’re ready to study.',{typed:true});
    }
    if(matchMedia('(max-width:820px)').matches)$('art').scrollIntoView({block:'start'});
    return;
  }
  if(auto)enableSound().catch(()=>{});
  let evidence=Detector.detect(text), semantic={};
  if(capabilities && text){
    $('find').disabled=true;
    $('error').textContent='Checking locally…';
    try{
      const data=await post('/api/analyze',JSON.stringify({text,history:historyLabels.slice(-4)}));
      evidence=data.evidence; semantic=data.semantic;
      $('error').textContent=data.notice||'';
    }catch{
      $('error').textContent='Local model unavailable. Using the browser rules.';
    }finally{$('find').disabled=false}
  }
  if(version!==latest || text!==$('text').value.trim() || correction!==$('mood').value ||
    goal!==$('goal').value || room!==$('room').value){if($('error').textContent==='Checking locally…')$('error').textContent='';return}
  const duplicate=key===previousTurn;
  const input={text,evidence,semantic,history:[...historyLabels],goal,room,correction,feedback:{...feedback},
    auto:auto && $('auto').checked && !duplicate,elapsed:(performance.now()-lastStart)/1000,active:!!current};
  const d=Policy.decide(input,tracks);
  if(!duplicate){
    previousTurn=key;
    historyLabels.push(d.clear?d.state:'neutral');
    historyLabels=historyLabels.slice(-5);
    turn++;
  }
  $('history').textContent=turn+' check-in'+(turn===1?'':'s')+' · '+(d.stable && !duplicate?'steady':d.clear?d.state:'unsure');
  if(d.action==='hold' && canFade()){
    $('studyHint').textContent='Keeping '+selected.title+'. Use the button below when you’re ready to focus.';
    return;
  }
  discardResults();
  if(d.action==='hold'){
    describe('A little more context?',d.why,d.reason);
    if(matchMedia('(max-width:820px)').matches)$('decision').scrollIntoView({block:'center'});
    return;
  }
  if(d.action==='quiet')return silence(d.reason);
  // Keep the current piece playing until the listener explicitly switches.
  const keepPlaying=Boolean(current);
  if(!keepPlaying) selected=d.ranked[0].track;
  $('playerCaption').textContent=keepPlaying?'Now playing':'Suggested for you';
  studyBoost=d.goal==='motivate' && d.study;
  streamUI();
  describe(studyBoost?'A boost to start studying':correction?'You chose '+correction:d.clear?'Possible mood · '+d.state:'Music request',
    (d.clear && !correction?(studyBoost && d.state==='demotivated'?'Getting started sounds difficult. ':d.why+' '):'')+
    (keepPlaying?'Suggested next: '+d.ranked[0].track.title+'. ':'')+d.reason,quiet?'Automatic play is off. Press play to leave quiet mode.':
    d.action==='play'?'Automatic playback started. You can stop at any time.':
    (auto && duplicate ? 'Repeated input. Add a different check-in or press play.' : d.gate));
  listeningGoal=d.goal;
  showYoutube(d);
  explain(input,d);
  options(d);
  if(keepPlaying){
    ratingLabels();
    $('rate').hidden=false;
  }
  if(matchMedia('(max-width:820px)').matches)$('art').scrollIntoView({block:'start'});
  if(d.action==='play')await start();
};
if(local){
  fetch('/api/status',{cache:'no-store'}).then(r=>r.json()).then(data=>{
    if(!data.antashri)return;
    capabilities=data;
    $('dictate').hidden=!data.speech;
    $('privacy').textContent='Local mode · '+(data.model?'Mistral requested':'English cues')+
      (data.semantic?' + MiniLM':'')+(data.speech?' + Whisper':'')+
      '. Speech is sent only to your computer. Review the transcript before submitting.';
  }).catch(()=>{});
}
// Room checks use RMS only. Speech is opt-in and goes to loopback as PCM16.
async function capture(speech){
  if(recording){recording.finish();return}
  const button=speech?$('dictate'):$('listenRoom');
  const other=speech?$('listenRoom'):$('dictate');
  const label=button.innerHTML;
  const version=++latest;
  stop();
  $('auto').checked=false;
  let ctx,stream,processor,source,tick,finished=false;
  const rows=[];let seconds=speech?15:3;
  function release(){
    clearInterval(tick);
    if(processor){processor.onaudioprocess=null;processor.disconnect()}
    if(source)source.disconnect();
    if(stream)stream.getTracks().forEach(t=>t.stop());
    if(ctx && ctx.state!=='closed')ctx.close().catch(()=>{});
    button.innerHTML=label;button.disabled=false;other.disabled=false;
    $('find').disabled=false;$('preview').disabled=false;$('listenBtn').disabled=false;
    recording=null;
  }
  async function finish(cancel=false){
    if(finished)return;
    finished=true;
    release();
    if(cancel||version!==latest){$('error').textContent='';return}
    if(!rows.length){$('error').textContent='No audio detected. Check microphone access or enter text.';return}
    if(!speech){
      const rms=rows.sort((a,b)=>a-b)[Math.floor(rows.length/2)];
      const db=Math.round(20*Math.log10(Math.max(.00001,rms)));
      const busy=db>=-35;
      if($('room').value!=='shared')$('room').value=busy?'busy':'quiet';
      $('roomHint').textContent=db+' dBFS · '+(busy?'higher':'lower')+' mic level, uncalibrated';
      $('error').textContent='Microphone off. Adjust the room setting if needed.';
    }else{
      const merged=new Float32Array(rows.reduce((n,x)=>n+x.length,0));
      let offset=0;
      for(const row of rows){merged.set(row,offset);offset+=row.length}
      const ratio=ctx.sampleRate/16000;
      const bytes=new DataView(new ArrayBuffer(2*Math.floor(merged.length/ratio)));
      for(let i=0;i<bytes.byteLength/2;i++){
        const a=Math.floor(i*ratio), b=Math.max(a+1,Math.floor((i+1)*ratio));
        let v=0;for(let j=a;j<b;j++)v+=merged[j]||0;
        bytes.setInt16(i*2,Math.round(32767*Math.max(-1,Math.min(1,v/(b-a)))),true);
      }
      $('error').textContent='Microphone off. Transcribing locally…';
      try{
        const {text}=await post('/api/speech',bytes.buffer,'application/octet-stream');
        if(version!==latest)return;
        if(text){$('text').value=text.slice(0,600);$('mood').value=''}
        $('error').textContent=text?'Review your words before submitting.':'No clear speech found. Please try again.';
      }catch{if(version===latest)$('error').textContent='Could not transcribe. Please type your check-in.'}
    }
  }
  recording={finish:()=>finish(),cancel:()=>finish(true)};
  other.disabled=true;$('find').disabled=true;$('preview').disabled=true;$('listenBtn').disabled=true;
  $('error').textContent='Waiting for microphone access…';
  button.textContent='Cancel';
  try{
    ctx=new AudioContext();
    await ctx.resume();
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if(finished){stream.getTracks().forEach(t=>t.stop());return}
    source=ctx.createMediaStreamSource(stream);
    processor=ctx.createScriptProcessor(4096,1,1);
    processor.onaudioprocess=e=>{
      const a=e.inputBuffer.getChannelData(0);
      if(speech){if(rows.length*4096<ctx.sampleRate*15)rows.push(a.slice())}
      else rows.push(Math.sqrt(a.reduce((n,v)=>n+v*v,0)/a.length));
    };
    source.connect(processor);processor.connect(ctx.destination);
    $('error').textContent=speech?'Speak in English, then press Done.':'Checking room level only. Please stay quiet.';
    const update=()=>{button.textContent=(speech?'Done':'End')+' · '+seconds+'s'};
    update();
    tick=setInterval(()=>{seconds--;if(seconds<=0)finish();else update()},1000);
  }catch{
    if(finished)return;
    finished=true;release();
    $('error').textContent='Microphone unavailable. Choose the room or type a check-in instead.';
  }
}
$('dictate').onclick=()=>capture(true);
$('listenRoom').onclick=()=>capture(false);
document.addEventListener('visibilitychange',()=>{if(document.hidden && recording)recording.cancel()});
window.addEventListener('pagehide',()=>{if(recording)recording.cancel();stop()});
streamUI();

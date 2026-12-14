// Optional real-browser integration test. Pass a served URL or open docs directly.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

(async()=>{
  const url=process.argv[2] || pathToFileURL(path.join(__dirname,'../docs/index.html')).href;
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try{
    const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:850}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.context().route('https://www.youtube.com/**',r=>r.fulfill({body:'External song'}));
    await page.goto(url,{waitUntil:'networkidle',timeout:60000});
    const el=id=>page.locator('#'+id);
    const text=id=>el(id).innerText();
    const click=id=>el(id).click();
    const submit=async message=>{
      await el('text').fill(message);
      await click('find');
      await page.waitForFunction(()=>!document.getElementById('find').disabled);
    };
    const boost=async()=>{
      await click('reset');
      await submit('I feel demotivated, I want to study but keep feeling dull');
      assert.equal(await text('title'),'Golden Mile');
      await click('listenBtn');
      await page.waitForFunction(()=>document.getElementById('playState').textContent==='Now playing');
      assert.equal(await text('ready'),'I’m ready to focus');
    };
    await boost();
    for(const phrase of ['Not yet',"Don't change the music please.","I'm ready to study tomorrow"]){
      await submit(phrase);
      assert.equal(await text('title'),'Golden Mile');
      assert.equal(await text('playState'),'Now playing');
    }
    await click('ready');
    assert.match(await text('studyHint'),/Golden Mile to First Light/);
    await page.waitForFunction(()=>document.getElementById('mix').value>.45);
    // Sample the scheduled Web Audio gains, independently of the UI progress bar.
    const gains=await page.evaluate(()=>[current.gain.gain.value,transition.next.gain.gain.value]);
    assert.ok(gains.every(g=>g>.5 && g<.85),gains.join(','));
    assert.ok(Math.abs(Math.hypot(...gains)-1)<.01);
    await page.waitForFunction(()=>document.getElementById('title').textContent==='First Light');
    assert.deepEqual(await page.evaluate(()=>[current.gain.gain.value,transition]),[1,null]);
    assert.match(await text('why'),/ready.*Golden Mile \(104 BPM\).*First Light \(66 BPM\).*slower instrumental/);
    assert.match(await text('gate'),/24\/100.*25\/100.*76\/100/);
    assert.equal(await text('rateQuestion'),'How is your focus?');
    assert.equal(await text('ytGoal'),'Stay focused');
    assert.equal(await el('ytLinks').getByText(/Instrumental/).count(),3);
    await el('options').getByText('Rain on Glass').click();
    assert.doesNotMatch(await text('decision'),/undefined|Neutral cue/);
    console.log('12-second crossfade, explanation and focus suggestions passed. Mid-fade gains',gains);

    await boost();
    await el('goal').selectOption('focus');
    await click('find');
    assert.equal(await text('playState'),'Fading into focus');
    await click('keep');
    await el('goal').selectOption('auto');
    await el('room').selectOption('shared');
    await submit('I feel motivated now');
    assert.equal(await text('playState'),'Now playing');
    await el('room').selectOption('quiet');
    await submit('I feel motivated now');
    assert.equal(await text('playState'),'Fading into focus');
    await click('keep');
    assert.equal(await text('playState'),'Now playing');
    await el('rate').getByText('Ready → Focus').click();
    assert.equal(await text('playState'),'Fading into focus');
    await submit('Not yet');
    await el('rate').getByText('Ready → Focus').click();
    assert.equal(await text('playState'),'Fading into focus');
    await submit('No music please');
    assert.equal(await text('playState'),'Quiet mode');
    assert.equal(await el('study').isHidden(),true);
    assert.equal(await page.evaluate(()=>!current && !transition && !returning),true);

    await boost();
    await click('ready');
    await click('reset');
    assert.equal(await text('title'),'Blue Hour');
    assert.equal(await el('study').isHidden(),true);
    await boost();
    const popup=page.waitForEvent('popup');
    await el('ytLinks').locator('a').first().click();
    await (await popup).close();
    assert.equal(await text('ready'),'Show focus picks');
    await click('ready');
    assert.equal(await text('playState'),'Ready to preview');
    assert.equal(await text('ytGoal'),'Stay focused');
    assert.match(await text('gate'),/YouTube/);
    for(const width of [320,390,820,960,1280]){
      await page.setViewportSize({width,height:800});
      await boost();
      await click('ready');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await click('listenBtn');
      assert.equal(await page.evaluate(()=>!current && !transition),true);
    }
    assert.deepEqual(errors,[]);
    console.log('Typed readiness, shared room, undo, quiet, reset, YouTube and responsive layout passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

/* ANTASHri original instrumental scores. No network access or audio assets.
 * The player owns its sources and effects only; the caller owns the context,
 * device volume and output bus. Energy and warmth are composer's annotations.
 */
(() => {
  'use strict';

  const tracks = [
    {id:'haze',   title:'Blue Hour',     description:'Airy pads, glass harp',           bpm:54,  energy:0.12, warmth:0.34, style:'ambient'},
    {id:'window', title:'Rain on Glass', description:'Felt piano, cello',              bpm:62,  energy:0.23, warmth:0.29, style:'piano'},
    {id:'drift',  title:'First Light',   description:'Warm pads, soft bells',           bpm:66,  energy:0.25, warmth:0.78, style:'ambient'},
    {id:'cedar',  title:'Cedar Steps',   description:'Nylon guitar, upright bass',       bpm:78,  energy:0.43, warmth:0.65, style:'acoustic'},
    {id:'garden', title:'Open Garden',   description:'Piano, plucked strings',          bpm:93,  energy:0.58, warmth:0.87, style:'piano'},
    {id:'gold',   title:'Golden Mile',   description:'Electric keys, bass, brushes',     bpm:104, energy:0.76, warmth:0.84, style:'rhythm'}
  ];

  // Open voicings, written as bass plus inner voices in MIDI note numbers.
  const chords = {
    C:[36,48,55,64,67,74], E:[40,48,55,60,64,67], F:[41,48,57,64,67,72],
    G:[43,50,55,59,64,69], a:[45,52,55,60,64,71], d:[38,50,57,60,65,76],
    e:[40,47,55,59,62,67], S:[43,50,55,60,62,69], A:[45,48,53,60,64,67],
    D:[38,45,53,60,64,69], B:[35,47,55,59,62,67], g:[43,48,55,60,64,67]
  };

  // Each half contains eight bars. A space marks a bar line in the lead part,
  // a comma a new note, and a dash a rest. The B section changes the harmony.
  const scores = {
    haze: {
      key:2, meter:4, form:['dEFaFECG','aGFEDeFS'],
      lead:['76 72,67 - 71 69,64 - 67 64,62', '72,71 - 69 67,64 65 - 64,67 62']
    },
    window: {
      key:-3, meter:3, form:['aeFCdEaG','FCGeFEDS'],
      lead:['76,74,72 71,67 69,72 67 65,64,62 64,67 69 67,71',
            '72,76,79 76,74 71,69,67 71 69,72,76 67,64 65,64,62 62']
    },
    drift: {
      key:4, meter:4, form:['FEDGCEFG','CGaFFEdS'],
      lead:['69,72 67 65,69,72 71,67 64 67,72 76,72 74',
            '72,67,64 62 64,69 67 69,72,76 72,67 65,69 67']
    },
    cedar: {
      key:0, meter:4, form:['CEFaDeFG','aGFEdeFS'],
      lead:['67,64,62 60,64 65,67,69 64 65,64,62 59,62,67 69,72 71,67',
            '72,71,69 67,62 64,65,69 67,64 62,65,69 67,71 72,69,65 62']
    },
    garden: {
      key:2, meter:3, form:['CBAgFEdG','FaGeFCDS'],
      lead:['72,76,79 79,74,71 72,69 67,64 65,69,72 76,72 69,65,62 67,71',
            '76,77,81 79,76,72 74,71 67,71,74 76,72,69 67,64 65,64,62 67']
    },
    gold: {
      key:-2, meter:4, form:['FGeaDgCG','aEFGeaDS'],
      lead:['72,69,67 71,74 67,71,74 76,72 69,65,62 64,67 72,74,76 74,71',
            '76,72 67,72,76 77,76,72 74,71,67 71,74 76,79,76 69,72,69 67']
    }
  };

  function randomStream(seed) {
    let state = seed;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  // Named instruments share a small, on-demand multisample bank. Each partial
  // is [frequency ratio, relative level, optional independent decay in seconds].
  // The decay and stretch of the upper partials give the attacks their color.
  const voices = {
    felt:   [0.007, 2.4, [[1,.72],[1.0016,.25],[2.001,.37,1.4],[3.005,.125,.67],[4.01,.09,.42],[5.03,.06,.2],[7.04,.038,.055]]],
    pad:    [0.56,  12,  [[.997,.41],[1.003,.41],[2.003,.14],[2.992,.055],[4.004,.025]]],
    glass:  [0.065, 2.1, [[1,.81],[1.0022,.19],[2.003,.09,1.5],[2.756,.09,.58],[4.11,.035,.25]]],
    chime:  [0.018, 1.4, [[1,.89],[2.004,.15,.8],[3.01,.06,.4],[4.07,.05,.21],[5.52,.02,.16]]],
    cello:  [0.23, 9,    [[1,.52],[.999,.13],[2,.33],[3,.21],[4,.096],[5,.066],[6,.039],[7,.038],[8,.022]]],
    nylon:  [0.004, 1.1, [[1,.69],[2,.45,.67],[3,.17,.48],[4,.08,.3],[6,.06,.23],[7,.07,.12],[9,.03,.085]]],
    pluck:  [0.006, .34, [[1,.75],[2,.34,.16],[3,.13,.1],[4,.08,.12],[5,.035,.05]]],
    bass:   [0.013, 1.4, [[1,.85],[2,.32,.71],[3,.21,.42],[4,.09,.17],[5,.058,.1]]],
    keys:   [0.006, 1.9, [[1,.85],[1.002,.15],[2.007,.09,.71],[3.004,.18,.37],[6.95,.041,.095]]]
  };

  function makeSample(ctx, name, root) {
    const rate = 24000;
    const spec = voices[name];
    const seconds = spec ? Math.min(9, 5 * spec[1]) : .53;
    const buffer = ctx.createBuffer(1, Math.ceil(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    const rand = randomStream(4329 + root);
    const tau = Math.PI * 2;
    if (!spec) {
      let previous = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        const noise = 2 * rand() - 1;
        if (name === 'kick') {
          data[i] = Math.sin(tau * (59 * t + 1.58 * (1 - Math.exp(-39*t)))) *
            Math.exp(-10*t) * Math.min(1, t * 270);
        } else {
          const brush = name === 'brush';
          const texture = brush ? noise*.45 + previous*.55 : (noise-previous)*.56;
          previous = brush ? texture : noise;
          data[i] = texture * Math.min(1, t * (brush ? 100 : 255)) * Math.exp(-(brush ? 15 : 36)*t);
        }
      }
    } else {
      const [attack, decay, spectrum] = spec;
      const frequency = 440 * 2 ** ((root - 69) / 12);
      for (const [partial, amplitude, duration] of spectrum) {
        const step = tau * frequency * partial / rate;
        if (step >= 2.8) continue;
        const fade = Math.exp(-1 / (rate * (duration || decay)));
        const c = Math.cos(step) * fade, s = Math.sin(step) * fade;
        const startPhase = rand() * .5;
        let a = amplitude * Math.cos(startPhase), b = amplitude * Math.sin(startPhase);
        const until = Math.min(data.length, Math.ceil(rate*(duration || decay)*7));
        for (let i = 0; i < until; i++) {
          data[i] += b;
          const x = a * c - b * s;
          b = a * s + b * c;
          a = x;
        }
      }
      let noise = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        if (t < .065 && ['felt','nylon','pluck'].includes(name)) {
          noise = .78 * noise + .22 * (2 * rand() - 1);
          data[i] += noise * .13 * (1 - t / .065);
        }
        data[i] *= Math.min(1, t / attack, (data.length-1-i) / (rate * .12));
      }
    }
    return buffer;
  }

  function room(ctx, length) {
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate*length), ctx.sampleRate);
    const rand = randomStream(391);
    for (let channel = 0; channel < 2; channel++) {
      const data = ir.getChannelData(channel);
      for (let i = Math.round(.022 * ctx.sampleRate); i < data.length; i++) {
        data[i] = (2*rand()-1) * (1 - i/data.length)**3;
      }
    }
    return ir;
  }

  function scoreBar(track, index, rand, note) {
    const id = track.id;
    const {key, meter, form, lead} = scores[id];
    const bar = index % 8;
    const section = Math.floor(index / 8) % 8;
    const half = [0,0,1,0,1,1,0,0][section];
    const sparse = section === 3 || section === 7;
    const swell = [1,.9,1.1,.84,1,1.06,1.05,.9][section];
    const h = chords[form[half][bar]];
    const line = lead[half].split(' ')[bar].split(',').map(Number);
    const add = (voice, pitch, beat, length, volume, pan = 0) => {
      if (!Number.isFinite(pitch)) return;
      const isDrum = !voices[voice];
      const offset = Math.max(0, beat + (rand()-.5) * (isDrum ? .007 : .036));
      note(voice, isDrum ? 0 : pitch + key, offset, length,
        volume * swell * (.9 + .16*rand()), pan);
    };
    const melody = (voice, beats, volume, pan) => {
      if (sparse && (bar === 1 || bar === 5)) return;
      const ornament = section % 3 === 1 && bar % 2 === 0;
      line.forEach((p, i) => {
        const at = beats[i] + (ornament && i === 1 ? .21 : 0);
        const next = i+1 === line.length ? meter : beats[i+1];
        add(voice, p, at, next - at, volume * (i === 0 ? 1 : .84), pan);
      });
      if (ornament) add(voice, h[4], meter - .45, .44, volume*.39, -pan);
    };
    if (id === 'haze' || id === 'drift') {
      h.slice(0,5).forEach((p,i) => {
        add('pad', p, i*.073, 3.7, i === 0 ? .098 : .059, [0,-.51,.46,-.21,.34][i]);
      });
      if (id === 'haze') {
        melody('glass', [bar % 2 ? 1.15 : .18, 2.63], .101, -.21);
        if (!sparse && bar % 2) add('glass', h[3], 3.22, 2.5, .048, .56);
      } else {
        melody('chime', [.08,1.52,2.51], .11, .24);
        if (!sparse) {
          const sequence = section % 2 ? [4,2,3] : [2,3,4];
          sequence.forEach((n,i) => add('chime', h[n], .94 + i, 1.6, .046, -.52 + .19*i));
        }
      }
    } else if (id === 'window') {
      add('felt', h[0], 0, 2.65, .122, -.22);
      add('felt', h[2], .54, 1.8, .077, -.35);
      add('felt', h[3], 1.07, 1.71, .069, -.08);
      if (!sparse && bar % 2 === 0) add('felt', h[2], 2.43, .52, .053, -.28);
      melody('felt', bar % 2 ? [.32,1.54,2.08] : [0,.96,1.98], .152, .18);
      if (section || bar >= 2) add('cello', section % 2 ? h[1] : h[0], .03, 2.56, .083, .25);
    } else if (id === 'cedar') {
      add('bass', h[0], 0, 1.52, .127);
      if (!sparse) add('bass', h[2]-12, 2.04, 1.26, .092);
      const pattern = bar % 2 ? [1,2,3,2,1,3,2,3] : [1,3,2,3,1,2,3,2];
      pattern.forEach((n,i) => {
        if (sparse && i % 2) return;
        add('nylon', h[n], i*.5 + (i%2 ? .034 : 0), .92, i%2 ? .062 : .083, -.4);
      });
      melody('nylon', bar % 2 ? [.55,1.52,3] : [.03,1.54,2.55], .162, .26);
      if (section % 2 && !sparse) add('nylon', h[4], 3.55, .5, .056, .52);
    } else if (id === 'garden') {
      add('pluck', h[0], 0, .93, .153, -.05);
      add('felt', h[0]+12, .03, 1.32, .091, -.24);
      for (let i=1; i<=2; i++) {
        add('pluck', h[2], i, .38, .077, -.4);
        add('pluck', h[3], i+.024, .4, .08, .39);
        if (i===1 && !sparse) add('felt', h[4], i+.06, 1.21, .061, .12);
      }
      melody('felt', bar % 2 ? [0,.58,1.54] : [.02,1,2.03], .165, .2);
      if (section % 2 && bar%2) add('pluck', h[4], 2.5, .35, .074, -.37);
    } else {
      add('bass', h[0]-5 < 36 ? h[0] : h[0]-12, .015, 1.29, .149);
      add('bass', h[2]-12, 1.58, .4, .102);
      add('bass', h[0], 2.55, .84, .122);
      if (bar % 2) add('bass', h[1], 3.6, .31, .083);
      const comp = bar % 2 ? [0,1.57,3.03] : [.57,2.02,3.56];
      comp.forEach(at => [2,3,4].forEach((n,i) =>
        add('keys', h[n], at+.017*i, at === 3.56 ? .34 : .79, .065, -.32+.2*i)));
      melody('keys', bar % 2 ? [.58,1.55,2.55] : [0,1.57,2.58], .132, .34);
      if (!sparse) {
        [0,2.55].forEach(t => add('kick',0,t,.72,.135));
        [1,3].forEach(t => add('brush',0,t+.026,.63,.132,-.12));
        for (let i=0; i<8; i++) add('hat',0,i*.5+(i%2 ? .066 : 0),.31,i%2 ? .049 : .027,.43);
      }
    }
  }

  function play(ctx, output, trackId) {
    const track = tracks.find(item => item.id === trackId);
    if (!track) throw new RangeError('Unknown music track');
    const {meter} = scores[trackId];
    const period = 60 / track.bpm;
    const rand = randomStream(193 + track.bpm);
    const samples = new Map();
    const active = new Map();
    const mix = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3450 + 4300*track.energy;
    tone.Q.value = -.7;
    const convolver = ctx.createConvolver();
    convolver.buffer = room(ctx, track.style === 'ambient' ? 3.9 : 1.95);
    const wet = ctx.createGain();
    wet.gain.value = track.style === 'ambient' ? .37 : .16;
    const out = ctx.createGain();
    // Balance the measured output levels across the six arrangements without
    // compressing the natural changes in dynamics within a piece.
    out.gain.value = {haze:2.15, window:1.4, drift:1.98, cedar:1.7, garden:1.34, gold:1.29}[trackId];
    mix.connect(tone);
    tone.connect(out);
    tone.connect(convolver);
    convolver.connect(wet);
    wet.connect(out);
    out.connect(output);

    let timer, stopped = false;
    function sampleFor(voice, midi) {
      const root = Math.round(midi/5)*5;
      const key = voice + root;
      if (!samples.has(key)) samples.set(key, makeSample(ctx,voice,root));
      return samples.get(key);
    }
    // Build the opening samples before setting the clock, so a slower device
    // still hears the entire first attack. The later bars use spare lead time.
    scoreBar(track, 0, randomStream(193 + track.bpm), sampleFor);
    let next = ctx.currentTime + .075, index = 0;
    function schedule(voice, midi, beat, beats, volume, pan) {
      const root = Math.round(midi/5)*5;
      const source = ctx.createBufferSource();
      source.buffer = sampleFor(voice,midi);
      source.playbackRate.value = 2 ** ((midi - root) / 12);
      const envelope = ctx.createGain();
      const spread = ctx.createStereoPanner();
      spread.pan.value = pan;
      const start = next + beat*period;
      const end = start + beats*period;
      const release = ({pad:1.6,cello:.65,glass:1.17,felt:.47,chime:.73,nylon:.19})[voice] || .11;
      envelope.gain.setValueAtTime(volume,start);
      envelope.gain.setValueAtTime(volume,end);
      envelope.gain.linearRampToValueAtTime(0,end+release);
      source.connect(envelope);
      envelope.connect(spread);
      spread.connect(mix);
      const cleanup = () => {
        source.onended = null;
        source.disconnect();
        envelope.disconnect();
        spread.disconnect();
        active.delete(source);
      };
      active.set(source,cleanup);
      source.onended = cleanup;
      source.start(start);
      source.stop(end + release + .02);
    }

    function stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      for (const [source, cleanup] of active) {
        source.stop();
        cleanup();
      }
      for (const node of [mix,tone,convolver,wet,out]) node.disconnect();
      convolver.buffer = null;
      samples.clear();
    }
    function tick() {
      if (stopped || ctx.state === 'closed') return stop();
      const now = ctx.currentTime;
      // Never replay a backlog after a sleeping laptop or a frozen tab.
      if (next < now) next = now + .045;
      while (next < now + 3.5) {
        scoreBar(track,index++,rand,schedule);
        next += meter * period;
      }
    }
    tick();
    timer = setInterval(tick,360);
    return {stop};
  }
  globalThis.Music = {tracks, play};
})();

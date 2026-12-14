/* Acoustics of one listener-selected recording. No upload or persistence.
 * Features use a middle excerpt of up to 45 seconds on channel one. Their
 * mapping to catalog energy is a design heuristic, not an emotion estimate.
 */
(() => {
  'use strict';
  const clamp=v=>Math.max(0,Math.min(1,v));
  function measure(pcm, sampleRate) {
    const hop=Math.round(sampleRate*.01);
    const count=Math.min(Math.floor(pcm.length/hop),4500);
    if(count<500)throw Error('Choose a recording at least five seconds long.');
    const offset=Math.floor((pcm.length-count*hop)/2);
    const rises=[];
    let previous=0, envelope=0, diff=0, power=0;
    for(let i=0;i<count;i++){
      let sum=0,high=0;
      const first=offset+i*hop;
      for(let j=first;j<first+hop;j++){
        const v=pcm[j];
        sum+=v*v;
        high+=(v-previous)**2;
        previous=v;
      }
      power+=sum;diff+=high;
      const rms=Math.sqrt(sum/hop);
      rises.push(Math.max(0,rms-envelope));
      envelope=.58*envelope+.42*rms;
    }
    const rms=Math.sqrt(power/(hop*count));
    if(!Number.isFinite(rms) || rms<.0001)throw Error('No clear sound in the middle of the recording.');
    const mean=rises.reduce((a,b)=>a+b,0)/count;
    const centered=rises.map(v=>v-mean);
    let best=0,lag=0;
    // Autocorrelation of amplitude attacks at plausible beat intervals.
    for(let k=34;k<=100;k++){
      let xy=0,xx=0,yy=0;
      for(let j=k;j<count;j++){
        const x=centered[j],y=centered[j-k];
        xy+=x*y;xx+=x*x;yy+=y*y;
      }
      const c=xy/Math.sqrt(xx*yy+1e-18);
      if(c>best+.005){lag=k;best=c}
    }
    const bpm=best>=.18 ? Math.round(6000/lag) : null;
    const brightness=clamp(Math.sqrt(diff/power)*sampleRate/17500);
    const attacks=clamp(mean/rms*9);
    const pace=bpm ? clamp((bpm-55)/115) : attacks;
    const energy=clamp(.40*attacks+.35*pace+.25*brightness);
    return {bpm,energy,brightness,rms};
  }

  async function importFile(file,ctx){
    if(file.size>16*1024*1024)throw Error('Choose a file under 16 MB.');
    const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
    const features=measure(buffer.getChannelData(0),buffer.sampleRate);
    const {bpm,energy,brightness,rms}=features;
    const title=file.name.replace(/.[^.]+$/,'').slice(0,55)||'My recording';
    return {id:'local',title,bpm,energy,warmth:brightness,style:'local',
      description:'Your track · estimated energy '+Math.round(energy*100)+'%',
      play(output){
        const source=ctx.createBufferSource();
        source.buffer=buffer;
        const trim=ctx.createGain();
        trim.gain.value=Math.min(1,.09/rms);
        source.connect(trim);trim.connect(output);source.loop=true;
        source.start();
        return {stop(){source.stop();source.disconnect();trim.disconnect()}};
      }};
  }
  globalThis.Library={measure,importFile};
})();

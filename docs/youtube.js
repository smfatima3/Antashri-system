/* Hand-picked public video links. The listener's words are never used in URLs. */
(() => {
  'use strict';
  const catalog = {
    hall: ['mk48xRzuNvA','Hall of Fame','The Script ft. will.i.am'],
    unstoppable: ['YaEG2aWJnZ8','Unstoppable','Sia'],
    journey: ['1k8craCGpgs','Don’t Stop Believin’','Journey'],
    happy: ['ZbZSe6N_BXs','Happy','Pharrell Williams'],
    best: ['Y66j_BUCBMY','Best Day of My Life','American Authors'],
    queen: ['HgzGwKwLmgM','Don’t Stop Me Now','Queen'],
    perfect: ['2Vv-BfVoq4g','Perfect','Ed Sheeran'],
    all: ['450p7goxZqg','All of Me','John Legend'],
    better: ['i-kHleNYIDc','Better Days','Goo Goo Dolls'],
    fix: ['k4V3Mo61fJM','Fix You','Coldplay'],
    high: ['TW9d8vYrVFQ','Sky High','Elektronomia',true],
    experience: ['O9wjmEhMKFw','Experience','Ludovico Einaudi',true],
    river: ['7maJOI3QMu0','River Flows in You','Yiruma',true],
    gym: ['2WfaotSK3mI','Gymnopédie No. 1','Rousseau',true],
    weightless: ['UfcAVejslrU','Weightless','Marconi Union',true],
    flying: ['1ZYbU82GVz4','Flying','Peder B. Helland',true]
  };
  function suggestions(d) {
    if(!['offer','play'].includes(d.action))return [];
    let ids;
    if(d.goal==='motivate') ids=d.study ? ['hall','unstoppable','experience'] : ['unstoppable','hall','journey'];
    else if(d.goal==='focus') ids=['experience','gym','river'];
    else if(d.goal==='lift') ids=['best','happy','journey'];
    else if(d.goal==='match' && d.state==='romantic') ids=['perfect','all','river'];
    else if(d.goal==='match' && ['energetic','happy'].includes(d.state)) ids=['queen','happy','high'];
    else if(d.goal==='match' && ['sad','demotivated'].includes(d.state)) ids=['fix','better','river'];
    else ids=['weightless','gym','flying'];
    if(d.instrumental){
      ids=d.goal==='motivate'||d.goal==='lift' ? ['high','experience','river'] :
        d.goal==='focus' ? ['experience','gym','river'] : ['river','weightless','gym'];
    }
    return ids.map(key=>{
      const [id,title,artist,instrumental=false]=catalog[key];
      return {title,artist,instrumental,url:'https://www.youtube.com/watch?v='+id};
    });
  }
  globalThis.YoutubePicks={suggestions};
})();

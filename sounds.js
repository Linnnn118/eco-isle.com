(() => {
  let audio;
  function unlock(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    audio??=new Context();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  }
  for(const event of ['pointerdown','keydown'])window.addEventListener(event,unlock,{capture:true});
  window.islandSound=kind=>{
    if(!audio)return;
    if(audio.state!=='running'){
      if(['journal','gift','buy','paper'].includes(kind)){
        const at=performance.now();
        audio.resume().then(()=>{if(audio.state==='running'&&performance.now()-at<900)window.islandSound(kind)}).catch(()=>{});
      }
      return;
    }
    if(window.islandMusic)window.islandMusic.duck(kind);
    const t=audio.currentTime;
    // Filtered noise with overlapping short attacks for dry, irregular strokes.
    function brush(freq,delay,length,level,q=.78){
      const start=t+delay, end=start+length;
      const source=audio.createBufferSource(), filter=audio.createBiquadFilter(), gain=audio.createGain();
      const buffer=audio.createBuffer(1,Math.ceil(length*audio.sampleRate),audio.sampleRate);
      const samples=buffer.getChannelData(0);
      let grain=1;
      for(let i=0;i<samples.length;i++){
        if(i%194===0)grain=.34+.66*Math.random();
        samples[i]=(Math.random()*2-1)*grain;
      }
      source.buffer=buffer;
      filter.type='bandpass';filter.Q.value=q;
      filter.frequency.value=freq*(.9+.2*Math.random());
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(level,start+length*.22);
      gain.gain.exponentialRampToValueAtTime(.00001,end);
      source.connect(filter).connect(gain).connect(audio.destination);
      source.start(start);source.stop(end);
    }
    function wood(freq,delay,volume,decay){
      const start=t+delay, tone=audio.createOscillator(), gain=audio.createGain();
      tone.frequency.value=freq;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume,start+.008);
      gain.gain.exponentialRampToValueAtTime(.00001,start+decay);
      tone.connect(gain).connect(audio.destination);tone.start(start);tone.stop(start+decay);
    }
    if(kind==='step'){
      brush(2050,0,.14,.014);brush(3200,.036,.09,.006);
    }else if(kind==='bamboo'){
      brush(2500,0,.17,.07);brush(860,.045,.08,.096,4);brush(1150,.12,.083,.08,4);
    }else if(kind==='oldtree'){
      brush(360,0,.31,.18);brush(870,.054,.42,.11);brush(1850,.16,.33,.067);
    }else if(kind==='broadleaf'||kind==='mixed'){
      brush(710,0,.27,.125);brush(1830,.048,.32,.092);brush(2300,.16,.18,.052);
      if(kind==='mixed')brush(1030,.24,.28,.078);
    }else if(kind==='shrub'||kind==='groundcover'){
      brush(1430,0,.2,.092);brush(2550,.08,.22,.072);
    }else if(kind==='grass'){
      brush(2650,0,.16,.088);brush(3550,.078,.18,.062);
    }else if(kind==='flower'){
      [0,.05,.125].forEach(d=>brush(3200,d,.105,.064,1.55));
    }else if(kind==='leaf'){
      // One continuous dry sweep, with a soft trailing rustle.
      brush(4200,0,.245,.047,.9);
      brush(6100,.032,.139,.021,1.2);
      brush(3550,.092+Math.random()*.027,.19,.026,.85);
    }else if(['reed','saltmarsh','dryfarm','paddy'].includes(kind)){
      brush(950,0,.35,.083);brush(3150,.096,.36,.075);
    }else if(kind==='house'){
      for(const d of [0,.105,.215]){brush(320,d,.17,.21,2.3);brush(1180,d,.065,.082,1.3)}
    }else if(kind==='wall'){
      brush(460,0,.12,.2,1.86);brush(930,.07,.19,.12,2);
    }else if(kind==='stone'||kind==='rock'){
      brush(260,0,.23,.23,1.6);brush(2180,.01,.092,.105,4);brush(1460,.095,.069,.09,3);
    }else if(kind==='deadwood'){
      brush(620,0,.18,.19,3);brush(1330,.035,.08,.08,2.5);
    }else if(kind==='lamp'){
      brush(2100,0,.074,.103,2);wood(1380,.032,.013,.29);wood(2070,.032,.006,.19);
    }else if(kind==='mud'||kind==='mudflat'){
      brush(310,0,.29,.175);brush(700,.061,.24,.09);
    }else if(kind==='stream'){
      brush(1770,0,.61,.085);brush(3100,.129,.56,.049);
    }else if(kind==='aquatic'){
      brush(680,0,.23,.084);brush(2450,.051,.24,.068);
    }else if(kind==='paper'){
      brush(1100,0,.38,.075);brush(2450,.29,.44,.05);
    }else if(kind==='journal'){
      brush(490,0,.16,.12);brush(1830,.022,.105,.068);
      [392,494,587].forEach((hz,i)=>wood(hz,.035+i*.04,.028,.52));
    }else if(kind==='book'){
      // Thin sheet flex, a moving friction band, then two short edge snaps.
      const paper=(delay,length,from,to,level)=>{
        const n=Math.ceil(audio.sampleRate*length),buf=audio.createBuffer(1,n,audio.sampleRate);
        const data=buf.getChannelData(0);
        let last=0;
        for(let i=0;i<n;i++){
          const x=i/n,r=Math.random()*2-1;
          data[i]=(r-.72*last)*Math.sin(Math.PI*x)**1.45*(.73+.27*Math.cos(39*x*x));
          last=r;
        }
        const src=audio.createBufferSource(),bp=audio.createBiquadFilter(),gain=audio.createGain();
        bp.type='bandpass';bp.Q.value=.94;gain.gain.value=level;
        bp.frequency.setValueAtTime(from,t+delay);
        bp.frequency.exponentialRampToValueAtTime(to,t+delay+length);
        src.buffer=buf;src.connect(bp).connect(gain).connect(audio.destination);src.start(t+delay);
      };
      paper(.32,.62,1150,6700,.098);
      paper(.77,.53,5300,840,.119);
      paper(.91,.046,4400,1240,.14);
      paper(1.16,.062,3900,910,.105);
      paper(1.29,.16,1400,380,.18);
    }else if(kind==='bookClose'){
      brush(1820,0,.24,.05,.85);
      brush(610,.075,.22,.12,1.55);
      wood(118,.15,.019,.28);
      brush(320,.2,.1,.042,1.12);
    }else if(kind==='gift'){
      [659,831,988,1319,1661].forEach((f,i)=>wood(f,i*.095,.027,.55));
      brush(3100,.29,.47,.042);
    }else if(kind==='buy'){
      brush(1760,0,.12,.065);wood(784,.02,.024,.24);wood(1175,.094,.018,.28);
    }else if(['fresh','tidal'].includes(kind)){
      brush(860,0,.43,.11);brush(3400,.082,.32,.043);
    }else brush(1250,0,.19,.078);
  };
})();

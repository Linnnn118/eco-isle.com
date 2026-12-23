(() => {
  // Background music: "海风慢慢 · 笛声修订". The OGG version loops more cleanly
  // in Chrome/Edge; Safari falls back to the MP3 copy next to it.
  const TRACK='assets/music/sea-breeze-v2';
  const STORAGE_KEY='tide3-music-enabled';
  const BASE_VOLUME=.34;
  const DUCK_RULES={
    step:null,
    paper:[.78,.3],journal:[.78,.35],book:[.72,.9],bookClose:[.8,.28],buy:[.78,.3]
  };
  const audio=new Audio();
  audio.loop=true;
  audio.preload='auto';
  audio.volume=0;
  const probe=document.createElement('audio');
  const canOgg=!!probe.canPlayType('audio/ogg; codecs="vorbis"');
  audio.src=TRACK+(canOgg?'.ogg':'.mp3');
  let enabled=true;
  try{if(localStorage.getItem(STORAGE_KEY)==='off')enabled=false}catch{}
  const toggle=document.getElementById('music-toggle');
  let currentVolume=0,duckFactor=1,duckUntil=0;
  let islandActive=false,primed=false,restartAtIsland=false;

  function syncToggle(){
    if(toggle)toggle.checked=enabled;
  }
  // This only covers the actual playing state; the audible level is controlled
  // separately so the track can be prepared silently during the opening.
  function ensurePlaying(){
    if(!enabled||!(islandActive||primed)||!audio.paused)return;
    audio.play().catch(()=>{});
  }
  // Called directly from the title button gesture. Starting the element now
  // (at zero volume) keeps later playback allowed by autoplay policies.
  function prime(){
    if(!enabled)return;
    primed=true;
    restartAtIsland=true;
    currentVolume=0;
    audio.volume=0;
    ensurePlaying();
  }
  // Called by app.js only after the opening transition has cleared and the
  // island (not the title globe) is on screen.
  function show(){
    islandActive=true;
    if(restartAtIsland){
      restartAtIsland=false;
      currentVolume=0;
      audio.volume=0;
      try{audio.currentTime=0}catch{}
    }
    ensurePlaying();
  }
  function setEnabled(next){
    enabled=!!next;
    try{localStorage.setItem(STORAGE_KEY,enabled?'on':'off')}catch{}
    syncToggle();
    if(enabled)ensurePlaying();else audio.pause();
  }
  if(toggle){
    syncToggle();
    toggle.addEventListener('change',()=>setEnabled(toggle.checked));
  }

  // Retry silently after a gesture if the browser blocked the preload/play.
  // Before the island is active this is a no-op, so the title stays silent.
  const retry=()=>ensurePlaying();
  window.addEventListener('pointerdown',retry,{capture:true});
  window.addEventListener('keydown',retry,{capture:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)audio.pause();
    else ensurePlaying();
  });
  audio.addEventListener('error',()=>{
    if(audio.src.includes('.ogg')){
      audio.src=TRACK+'.mp3';
      audio.load();
      ensurePlaying();
    }
  });

  // Smooth volume envelope. Building sounds shorten the music's shadow for a
  // moment instead of letting the continuous track mask the dry tool sounds.
  setInterval(()=>{
    const now=performance.now();
    if(now>=duckUntil)duckFactor=1;
    const target = enabled && islandActive ? BASE_VOLUME * (now < duckUntil ? duckFactor : 1) : 0;
    const rate = target < currentVolume ? .38 : .085;
    currentVolume+=(target-currentVolume)*rate;
    if(Math.abs(target-currentVolume)<.0015)currentVolume=target;
    audio.volume=Math.max(0,Math.min(1,currentVolume));
  },40);

  window.islandMusic={
    audio,
    get enabled(){return enabled},
    get islandActive(){return islandActive},
    setEnabled,
    prime,
    show,
    duck(kind){
      if(!enabled)return;
      const rule=Object.prototype.hasOwnProperty.call(DUCK_RULES,kind)?DUCK_RULES[kind]:[.55,.45];
      if(!rule)return;
      duckFactor=Math.min(duckFactor,rule[0]);
      duckUntil=Math.max(duckUntil,performance.now()+rule[1]*1000);
    }
  };

  syncToggle();
})();

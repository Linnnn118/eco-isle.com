/* 潮汐手记 · 我的岛 3.0 — 3D free-build UI and game loop. */
(function () {
  'use strict';

  const DATA = window.DEMO;
  const EngineClass = window.IslandEngine.IslandEngine;
  const engine = new EngineClass(DATA);
  const IDX = engine.typeIndex;
  const TYPE_KEYS = engine.typeKeys;
  const SPECIES = DATA.species;
  const SPECIES_BY_ID = new Map(SPECIES.map(sp => [sp.id, sp]));
  const PLANTS = DATA.plants || [];
  const PLANTS_BY_CODE = new Map(PLANTS.map(p => [p.code, p]));
  const PLANTS_SORTED = PLANTS.slice().sort((a, b) => a.code.localeCompare(b.code));

  const GRADE_LABEL = { A: '最难', B: '较难', C: '较易', D: '最易' };
  // The field manual describes habitats independently of Lyra's build guidance.
  const SOFT_HABITAT_LABELS = Object.fromEntries(Object.entries(DATA.types).map(([id,t])=>[id,t.name]));
  const SOFT_HABITAT_ORDER=Object.values(SOFT_HABITAT_LABELS);
  function conditionTypes(cond, out = new Set()) {
    if (!cond) return out;
    for (const group of cond.groups || []) for (const type of group) out.add(type);
    for (const type of cond.left || []) out.add(type);
    for (const type of cond.right || []) out.add(type);
    for (const type of cond.types || []) out.add(type);
    for (const option of cond.options || []) conditionTypes(option, out);
    return out;
  }
  function softLabelsFor(cond, limit = 2) {
    const labels = [...new Set([...conditionTypes(cond)].map(type => SOFT_HABITAT_LABELS[type]).filter(Boolean))];
    return labels.slice(0, limit);
  }
  function preferenceLabels(sp) {
    const counts = new Map();
    const add = type => {
      const label = SOFT_HABITAT_LABELS[type];
      if (label) counts.set(label, (counts.get(label) || 0) + 1);
    };
    for (const bucket of [sp.gates, sp.c, sp.f, sp.r, sp.s]) {
      for (const cond of bucket || []) stateConditionTypes(cond, add);
    }
    const hosts = [...new Set((sp.gates || []).filter(c => c.kind === 'host').map(c => c.name))];
    const ranked = [...counts.entries()].sort((a, b) =>
      b[1] - a[1] || SOFT_HABITAT_ORDER.indexOf(a[0]) - SOFT_HABITAT_ORDER.indexOf(b[0]));
    const picked = ranked.map(([label]) => label).slice(0, hosts.length ? 3 : 4);
    for (const host of hosts) picked.push(`${host}来过的岛`);
    return picked;
  }
  function stateConditionTypes(cond, add) {
    if (!cond) return;
    for (const group of cond.groups || []) for (const type of group) add(type);
    for (const type of cond.left || []) add(type);
    for (const type of cond.right || []) add(type);
    for (const type of cond.types || []) add(type);
    for (const option of cond.options || []) stateConditionTypes(option, add);
  }
  function preferencePlain(sp) {
    const labels = preferenceLabels(sp);
    return labels.length ? labels.join('、') : '安静又合适的地方';
  }
  function preferenceSummary(sp) {
    return `喜欢${preferencePlain(sp)}这类地方`;
  }
  function gentleConditionNeed(cond, sp) {
    if (!cond) return `再多一点${preferencePlain(sp)}，它会更喜欢这里哦~`;
    if (cond.kind === 'host') return `它想先等${cond.name}来岛上住下，才好来串门呢~`;
    if (cond.kind === 'human') {
      return cond.mode === 'far'
        ? '它喜欢安静一点，把屋舍挪远一些会更好~'
        : '它喜欢离屋舍近一点，有点人气的地方~';
    }
    if (cond.kind === 'distance') {
      const left = SOFT_HABITAT_LABELS[(cond.left || [])[0]] || '这边';
      const right = SOFT_HABITAT_LABELS[(cond.right || [])[0]] || '那边';
      return `它喜欢${left}离${right}近一点~`;
    }
    if (cond.kind === 'edge') {
      const labels = softLabelsFor(cond, 2);
      return `它喜欢${labels[0] || '这两种地方'}和${labels[1] || '别的地面'}挨在一起~`;
    }
    if (cond.kind === 'patch') return `它喜欢连成一大片的${softLabelsFor(cond, 1)[0] || '生境'}~`;
    const labels = softLabelsFor(cond, 2);
    return `还需要更多${labels.join('和') || '合适的地方'}哦~`;
  }
  const BEHAVIOR_PHASE_LABELS = {
    'spring:day': '春·昼', 'spring:night': '春·夜',
    'springRain:day': '春雨·昼', 'springRain:night': '春雨·夜',
    'summer:day': '夏·昼', 'summer:night': '夏·夜',
    'summerRain:day': '夏雨·昼', 'summerRain:night': '夏雨·夜',
    'autumn:day': '秋·昼', 'autumn:night': '秋·夜',
    'autumnRain:day': '秋雨·昼', 'autumnRain:night': '秋雨·夜',
    'winterSnow:day': '冬雪·昼', 'winterSnow:night': '冬雪·夜',
    'winterSun:day': '冬晴·昼', 'winterSun:night': '冬晴·夜',
  };
  let behaviorCatalogCache = null;
  function behaviorCatalog() {
    if (behaviorCatalogCache) return behaviorCatalogCache;
    behaviorCatalogCache = new Map(SPECIES.map(sp => [sp.id, new Map()]));
    for (const [phase, group] of Object.entries(window.WILDLIFE_BEHAVIOR || {})) {
      for (const [id, entry] of Object.entries(group || {})) {
        const map = behaviorCatalogCache.get(id);
        if (!map || !entry?.type) continue;
        let item = map.get(entry.type);
        if (!item) {
          item = { type: entry.type, description: '', phases: [], order: map.size };
          map.set(entry.type, item);
        }
        const description = String(entry.description || '').trim();
        if (description.length > item.description.length) item.description = description;
        const phaseLabel = BEHAVIOR_PHASE_LABELS[phase] || phase;
        if (!item.phases.includes(phaseLabel)) item.phases.push(phaseLabel);
      }
    }
    for (const map of behaviorCatalogCache.values()) {
      for (const item of map.values()) item.phases.sort((a, b) => {
        const order = Object.values(BEHAVIOR_PHASE_LABELS);
        return order.indexOf(a) - order.indexOf(b);
      });
    }
    return behaviorCatalogCache;
  }
  function behaviorsFor(id) {
    return [...(behaviorCatalog().get(id)?.values() || [])].sort((a, b) => a.order - b.order);
  }
  function observedBehaviors(id) {
    const stored = state.behaviors?.[id];
    return new Set(Array.isArray(stored) ? stored : []);
  }
  function weatherGift(id,info,seen=observedBehaviors(id)){
    if(!seen.size||!info?.visible||!info.type||seen.has(info.type))return null;
    const sky=String(info.preset||'')+state.season;
    const [key,name]=/rain|雨/i.test(sky)?['mistHat','雾蓝雨帽']:/snow|雪/i.test(sky)?['snowHat','霜白冬帽']:['honeyHat','蜜糖金帽子'];
    return state.weatherGifts[key]||state.wardrobe.owned.includes(key)?null:{key,name};
  }
  function recordBehavior(id, { quiet = false, info = world?.currentBehavior?.(id) } = {}) {
    if (info?.type) world?.clearBehaviorTarget?.(id);
    if (!info?.type || !info.visible) return null;
    const observed = observedBehaviors(id);
    if (observed.has(info.type)) return null;
    state.behaviors ||= {};
    state.behaviors[id] = [...observed, info.type];
    world?.behaviorGlow?.(id,false);
    const keepsake=weatherGift(id,info,observed);
    if(keepsake){
      state.weatherGifts[keepsake.key]=id;
      giftSummary();
      showToast(SPECIES_BY_ID.get(id).name+'送来了「'+keepsake.name+'」'+'，去装扮页领取吧。',4400);
    }
    updateEcoScore();
    const sp = SPECIES_BY_ID.get(id);
    if (sp) pushLog('behavior', `观察到 ${sp.name} 的新行为：${info.type}`);
    if (!quiet) showToast(`观察到新行为：${info.type}`, 3400);
    saveIsland();
    if ($('field-journal')?.open) renderJournalBehaviors(id);
    return info;
  }
  function renderJournalBehaviors(id) {
    const box = $('journal-behaviors');
    if (!box) return;
    if (!state.everHosted.has(id)) {
      box.innerHTML = '<h4>行为观察</h4><p class="behavior-locked">先见到它、把它记入手记，才会慢慢认识它的行为。</p>';
      return;
    }
    const behaviors = behaviorsFor(id);
    const observed = observedBehaviors(id);
    if (!behaviors.length) {
      box.innerHTML = '<h4>行为观察</h4><p class="behavior-locked">关于它的行为，还需要再多观察一阵子。</p>';
      return;
    }
    const current = world?.currentBehavior?.(id);
    box.innerHTML = `<h4>行为观察 <small>${behaviors.filter(item => observed.has(item.type)).length}/${behaviors.length}</small></h4>` +
      '<ul class="behavior-list">' + behaviors.map(item => {
        const seen = observed.has(item.type);
        const active = current?.visible && current.type === item.type;
        return `<li class="behavior-item${seen ? ' observed' : ''}${active ? ' current' : ''}">
          <span class="behavior-mark" aria-hidden="true">${seen ? '✓' : '○'}</span>
          <div><b>${esc(item.type)}</b>${active ? '<em>此刻</em>' : ''}
          <small>${esc(item.phases.join('、'))}</small>
          ${item.description ? `<p>${esc(item.description)}</p>` : ''}</div>
          <span class="journal-sr-only">${seen ? '已观察到' : '尚未观察到'}</span>
        </li>`;
      }).join('') + '</ul>';
  }
  // Social species: the first visit brings a small family; a later visit from an
  // already-recorded group adds companions and makes the gathering livelier.
  // Additional companions require the island's C/F/R/S suitability for that
  // species to reach the capacity margin (all four >= 0.80) and all hard gates
  // to pass. The 0.80 value is a game-scale capacity parameter anchored to the
  // reviewed species-specific conditions, not a field-measured minimum.
  const SOCIAL_GROWTH = { c: .80, f: .80, r: .80, s: .80 };
  const SOCIAL_GROUPS = {
    SHW007: { base: 3, step: 2, max: 9, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW008: { base: 2, step: 2, max: 8, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW009: { base: 2, step: 1, max: 7, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW014: { base: 2, step: 1, max: 6, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW018: { base: 2, step: 1, max: 5, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW019: { base: 2, step: 1, max: 5, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW020: { base: 2, step: 1, max: 5, maxRevisits: 1, growth: SOCIAL_GROWTH },
    SHW021: { base: 2, step: 1, max: 5, maxRevisits: 1, growth: SOCIAL_GROWTH },
  };
  function revisitCap(id) {
    return SOCIAL_GROUPS[id]?.maxRevisits ?? 0;
  }
  function groupSize(id) {
    const config = SOCIAL_GROUPS[id];
    if (!config) return 1;
    const revisits = Math.max(0, Number(state.revisits?.[id]) || 0);
    const allowed = Math.min(revisits, revisitCap(id));
    return Math.min(config.max, config.base + allowed * config.step);
  }
  function socialReady(id) {
    const config = SOCIAL_GROUPS[id];
    const result = state.lastEval?.results?.[id];
    if (!config || !result || !result.gatePass) return false;
    return ['c', 'f', 'r', 's'].every(key =>
      (result[key]?.score ?? 0) >= (config.growth?.[key] ?? SOCIAL_GROWTH[key])
    );
  }
  function socialCanGrow(id) {
    const config = SOCIAL_GROUPS[id];
    if (!config) return false;
    const used = Math.max(0, Number(state.revisits?.[id]) || 0);
    return used < revisitCap(id) && groupSize(id) < config.max && socialReady(id);
  }
  function groupSummary(id) {
    const config = SOCIAL_GROUPS[id];
    if (!config) return '';
    const size = groupSize(id);
    if (size <= 1) return '';
    const used = Math.max(0, Number(state.revisits?.[id]) || 0);
    const canStillGrow = used < revisitCap(id) && size < config.max;
    if (!canStillGrow || !state.lastEval?.results?.[id]) return ` · 族群 ${size} 位`;
    return ` · 族群 ${size} 位 · ${socialReady(id) ? '环境达标，可再添同伴' : '环境未达扩容条件'}`;
  }
  const MAX_SIZE = 150;
  const START_SIZE = 80;
  const MAP_SIZE = MAX_SIZE;
  const BASE_OFFSET = (MAP_SIZE - START_SIZE) / 2;
  const testing=new URLSearchParams(location.search).get('dev')==='1';
  // Local development slots are deliberately unavailable on the published site.
  const replay=!testing&&new URLSearchParams(location.search).has("journey");
  const localSlot=testing&&location.protocol==='file:'?new URLSearchParams(location.search).get('slot'):null;
  const slotKey=/^[a-z0-9-]{1,40}$/.test(localSlot||'')?'tide3-local-'+localSlot:'';
  // A personal save may only be opened from disk or a local development
  // server. Even if one were accidentally published, the public site must
  // never adopt its embedded save as the player's own.
  const localSave = !!window.localThirty &&
    (location.protocol==='file:' || location.hostname==='localhost' || location.hostname==='127.0.0.1');
  const SAVE_KEY = localSave && !replay && !testing ? 'eco-local-thirty-v1' : replay?"eco-journey-v1":slotKey || (testing?'tide3-test-island-v1':'tide3-3d-island-v4');
  let savedTarget=null, testRevision=null, saveConflict=false, restoredVisit=null, exportCopy=null;
  const SETTINGS_KEY = replay?"eco-journey-settings":slotKey?slotKey+'-settings':'tide3-3d-settings-v1';
  const climates={'春晴':['❀','初春和风'],'春雨':['☂','烟雨惊蛰'],'夏晴':['☀','盛夏浓荫'],'夏雨':['☔','盛夏阵雨'],'秋晴':['❧','霜秋晴空'],'秋雨':['☂','梧桐秋雨'],'冬晴':['◒','凛冬暖阳'],'冬雪':['❄','暮雪寒林']};
  const SEASONS=Object.keys(climates);
  let emptyHand=true, mapDirty=true;
  function disarm(){
    if(paint)endPaint();
    if(state.expanding)exitExpandMode({quiet:true});
    emptyHand=true;state.clearing=false;state.plantCode=null;
    world.setBrush(null,1,false);
    renderRack();renderClear();renderToolOptions();updateHintText();
  }
  let photo=null;
  function giftSummary(id){
    const records=Array.from(state.everHosted,k=>SPECIES_BY_ID.get(k)).filter(Boolean);
    const gifts=Wardrobe.reward(records);
    const owned=state.wardrobe.owned;
    state.newGifts=gifts.filter(g=>!owned.includes(g.key)).map(g=>g.key);
    document.querySelectorAll('.bookmarks button:last-child').forEach(b=>{
      b.classList.toggle('has-parcel',!!state.newGifts.length);
      b.setAttribute('aria-label','装扮'+(state.newGifts.length?'，待领取 '+state.newGifts.length+' 件':''));
    });
    const icons=$('gift-icons');
    icons.replaceChildren();
    const shapes={coat:'M9 3l-7 4 3 6 3-2v10h12V11l3 2 3-6-7-4q-5 6-10 0Z',bag:'M10 7V3h8v4M6 8q8-5 16 0v14H6ZM9 13h10v6H9Z',face:'M3 9h9v8H3ZM16 9h9v8h-9ZM12 12h4',hat:'M6 14Q6 3 14 3t8 11M2 14h24v4H2Z'};
    for(const g of gifts.filter(g=>owned.includes(g.key)).reverse()){
      const chip=document.createElement('button');
      chip.title=g.text;chip.setAttribute('aria-label',g.text);
      chip.innerHTML='<svg viewBox="0 0 28 25"><path stroke="#624831" stroke-linejoin="round" stroke-width="1.4" fill="'+g.color+'" d="'+shapes[g.kind]+'"/></svg>';
      chip.onclick=()=>showToast(g.text);
      icons.append(chip);
    }
    
    $('journal-title').textContent='我的礼物 · '+icons.childElementCount;
    return gifts.find(g=>g.id===id)?.text;
  }
  function syncHelp(){
    for(const b of $('advice').children)b.setAttribute('aria-pressed',b.value===state.settings.mode);
    $('ask-now').hidden=false;
    $('help-news').checked=state.settings.announceGuests;
  }
  function switchHints(mode){
    state.settings.mode=mode;
    glowScan=-Infinity;
    world?.setHintLights?.(true);
    buildSteps=0;closeLyraDialogue();
    $('suggestion').textContent='';
    $('news-card').hidden=true;
    $('visit-mail').hidden=true;
    $('visit-button').setAttribute('aria-expanded','false');
    delete $('visit-mail').dataset.status;
    syncHelp();updateCabin();updateVisitBadge();clockLabel();refreshTasks();saveSettings();
  }
  function openHelp(news){
    closeLyraDialogue();
    syncHelp();
    $('help-news').checked=state.settings.announceGuests;
    $('lyra-help').scrollTop=0;
    $('gift-news').textContent=news||'';
    $('suggestion').textContent='';
    if(!$('lyra-help').open)$('lyra-help').showModal();
  }
  function rotatePhoto(dx,dy,wheel=0){
    photo.yaw-=dx*.005;
    photo.polar=Math.min(1.52,Math.max(.02,photo.polar-dy*.005));
    photo.distance=Math.min(state.activeSize*world.cell*2,Math.max(2,photo.distance*Math.exp(wheel*.0015)));
    world.setCameraOrbit(photo);
  }
  function framePhoto(cell){
    if(cell===null)return;
    const point=cell?world.cellCenter(cell.x,cell.y):Wardrobe.stand();
    if(!point)return;
    photo.target=[point.x,world.getSceneRefs().heightAt(point.x,point.z)+.93,point.z];
    if(!cell){photo.distance=7.1;photo.polar=1.31;photo.yaw=(point.yaw||0)+Math.PI}
    rotatePhoto(0,0);
  }
  function installExtras(){
    const book=$('field-journal'),closet=$('closet');
    for(const page of [book,closet]){
      const nav=document.createElement('nav');nav.className='bookmarks';
      nav.innerHTML='<button>动物</button><button>装扮</button>';
      nav.children[page===book?0:1].disabled=true;
      nav.firstChild.onclick=()=>{page.close();openJournal(null,false)};
      nav.lastChild.onclick=()=>{if(world.indoors)return showToast('走出木屋就可以换装了');giftSummary();page.close();Wardrobe.open()};
      page.append(nav);
    }

    for(const [key,action] of [
      ['按住左键拖动','放下材料后旋转视角。按住右键或 Shift 加左键拖动，可平移到扩建的海岸。'],
      ['滚轮向上 / 向下','指向要建造的位置滚动，围绕鼠标拉近或拉远。'],
      ['俯视 · 左键单击','点右上角材料筐 → 分类 → 材料 → 笔刷大小，再点地面放置。按住左键拖动可连续铺设，溪水会沿着笔迹流过。'],
      ['再点同一材料 / Esc','放下材料。收回默认用单格笔刷，先移除叠种的植物，再收底层。误操作可点「撤销」。'],
      ['天气','点已解锁的天气切换，观察不同动物和新行为。'],
      ['商店图标 / 时钟','商店用生机值解锁材料。点时钟依次切换 2、5、10、1 倍速。'],
      ['左上角「主视角」','双击可走的陆地自动前往。W / S 前进或后退，A / D 左右移动。按住 Shift 加速，按移动键可中止引路。'],
      ['码头旁的小屋','单击场景里的小屋会打开小屋面板，不会直接把你传进屋里；点面板里的「走进木屋」才进得去。面板里能调提示模式和收录提醒；屋里可以点书架看动物档案墙、看墙上的上海观测地图，还能和 Lyra 当面聊天，聊天记录会保存在本机。'],
      ['信封 → 左键点动物','三种模式都会通过信封和荧光提醒动物来访与新行为。主视角下走近发光的动物，点击它并录入图鉴。点小地图回俯视。'],
      ['左下手册 → 书签','切换动物与装扮。动物按上海观测数分级，100 条起三星，20–99 条四星，0–19 条五星。'],
      ['右下角 Lyra','详细模式说明现有数量和缺口，每完成三笔建造或收回，会复查当前目标。简短模式只说材料类别，不会隔几笔提醒。无提示时只在进屋时介绍地图和书架，来信和荧光照常。'],
      ['向 Lyra 问建造','走近 Lyra，点她聊天。说出动物名和遇到的问题，例如“我在你屋后种了林子，狗獾为什么还没来？”她会核对全岛情况，也能接着问“还缺什么？”'],
      ['查看记录','点右下角头像，可重看教程、查聊天记录和调整收录提醒。'],
      ['合照 → 拍照','单击地面选景或点「对准我」，拖动构图，滚轮变焦，选姿势、转身，点「拍照」保存。Esc 退出。'],
      ['♫ / P / Ctrl + S','开关背景音乐 / 暂停 / 快速保存。']
    ]){
      const li=document.createElement('li'),kbd=document.createElement('kbd');
      kbd.textContent=key;li.append(kbd,action);$('directions').append(li);
    }
    const chatEntry=document.createElement('button');
    chatEntry.id='ask-area';chatEntry.type='button';chatEntry.textContent='和 Lyra 聊聊 · 框选区域';
    chatEntry.onclick=()=>{$('lyra-help').close();talkToLyra()};
    $('gift-news').after(chatEntry);
    const replay=document.createElement('button');replay.textContent='重看新手教程';
    replay.onclick=()=>{$('lyra-help').close();$('tour-start').click()};$('lyra-help').append(replay);
    for(const b of $('advice').children)b.onclick=()=>switchHints(b.value);
    $('help-news').onchange=e=>{state.settings.announceGuests=e.target.checked;if(!e.target.checked)$('news-card').hidden=true;saveSettings();updateCabin()};
    $('ask-now').onclick=()=>{$('suggestion').textContent=hintSpeech()};
    const music=$('mute-btn');
    function syncMusic(){music.textContent=islandMusic.enabled?'♫':'♩×';music.title=islandMusic.enabled?'关闭背景音乐':'开启背景音乐'}
    music.onclick=()=>{islandMusic.setEnabled(!islandMusic.enabled);syncMusic()};
    $('music-toggle').addEventListener('change',syncMusic);syncMusic();
    $('photo-btn').onclick=()=>{
      if(world.indoors)return showToast('请先走出木屋');
      const resume=world.following;
      clearTap();disarm();leaveWalk();closeLyraDialogue();
      photo={resume,turn:0,pose:'idle',distance:6,yaw:0,polar:1.2};
      window.photoPose=photo;$('stance').value='idle';
      document.body.classList.add('shooting');$('photo-bar').hidden=false;framePhoto();
    };
    $('stance').onchange=e=>photo.pose=e.target.value;
    $('turn').onclick=()=>photo.turn+=Math.PI/4;
    $('selfie').onclick=()=>framePhoto();
    $('snap').onclick=()=>{
      const {renderer,scene,camera}=world.getSceneRefs();
      renderer.render(scene,camera);
      const a=document.createElement('a');a.download='小岛栖遇记-'+Date.now()+'.png';
      a.href=renderer.domElement.toDataURL('image/png');a.click();
    };
    $('done').onclick=()=>{
      const resume=photo.resume;
      world.restoreFocusCamera();photo=window.photoPose=null;
      document.body.classList.remove('shooting');$('photo-bar').hidden=true;
      if(resume)enterView(true);
    };
    window.addEventListener('keydown',e=>{
      if(!photo)return;
      if(e.key==='Escape')$('done').click();
      e.stopImmediatePropagation();
    },true);
  }
  function initHud(){
    installExtras();
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!modalDialogOpen()&&!world.indoors)disarm();
    });
    $('basket-btn').onclick=()=>{
      const box=$('materials');
      box.hidden=!box.hidden;
      $('basket-btn').setAttribute('aria-expanded',!box.hidden);
      if(box.hidden)disarm();
    };
    const mini=$('mini'),ctx=mini.getContext('2d'),base=document.createElement('canvas');
    base.width=base.height=360;
    const ink=base.getContext('2d');
    const span=()=>Math.min(MAP_SIZE,state.activeSize+6);
    const project=v=>180+(v-MAP_SIZE/2)*360/span();
    let lastMapRender=-Infinity;
    function drawMap(){
      $('map-frame').hidden=false;
      if(document.hidden||startupGate||introActive||!world.shadersReady)return;
      const now=performance.now();
      if(modalDialogOpen()||world.indoors)return;
      if(mapDirty&&now-lastMapRender<650)return;
      if(mapDirty){
        world.drawMap(ink,span());
        lastMapRender=now;
        mapDirty=false;
      }
      ctx.drawImage(base,0,0);
      const pos=world.walking?world.player:Wardrobe.stand();
      mini.title=world.indoors?'点击离开木屋，俯瞰全岛':world.following?'点击返回俯瞰全岛':'点击进入主视角';
      if(pos){
        const {x,z,yaw=0}=pos;
        ctx.save();ctx.translate(project(x/world.cell+75),project(z/world.cell+75));ctx.rotate(-yaw);
        ctx.fillStyle='#fffce1';ctx.strokeStyle='#244536';ctx.lineWidth=3;ctx.beginPath();
        ctx.moveTo(0,-16);ctx.lineTo(11,11);ctx.lineTo(0,6);ctx.lineTo(-11,11);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      }
    }
    mini.onclick=()=>world.indoors||world.following?leaveWalk():$('follow-btn').click();
    setInterval(drawMap,100);
    for(const key of SEASONS){
      const b=document.createElement('button');b.className='weather-btn';b.textContent=climates[key][0];b.title=climates[key][1];
      b.setAttribute('aria-label',b.title);b.dataset.weather=key;
      b.onclick=()=>changeSeason(key);
      $('weather').append(b);
    }
    renderWeatherControls();
  }
  const WATER_TYPES = new Set(['fresh', 'tidal', 'stream', 'aquatic']);
  // Multi-storey planting: one canopy, one shrub layer and one surface layer
  // may share a cell. 37 is the non-plant code for the leaf-litter surface.
  const STACK_LEAF_CODE = 37;
  const STACK_SHRUB_CODES = new Set(
    PLANTS.filter(p => p.stackLayer === 'shrub' && p.stackUnderstory).map(p => Number(p.code.slice(1)))
  );
  const STACK_GROUND_CODES = new Set([
    STACK_LEAF_CODE,
    ...PLANTS.filter(p => p.stackLayer === 'ground' && p.stackUnderstory).map(p => Number(p.code.slice(1)))
  ]);
  const RACKS = {
    land: { label: '水陆', kind: 'type', items: ['bare', 'grass', 'fresh', 'stream', 'tidal', 'mud', 'mudflat', 'rock'] },
    plant: { label: 'E 植物', kind: 'plant', items: PLANTS_SORTED.map(p => p.code) },
    structure: { label: 'G 构件', kind: 'type', items: ['oldtree', 'deadwood', 'leaf', 'stone', 'house', 'wall', 'lamp'] },
  };
  const LAST_TOOL = { land: 'fresh', plant: 'E01', structure: 'oldtree' };

  const D_TYPES = (() => {
    const types = new Set();
    const collect = cond => {
      if (!cond) return;
      if (cond.groups) for (const group of cond.groups) for (const t of group) types.add(t);
      if (cond.left) for (const t of cond.left) types.add(t);
      if (cond.right) for (const t of cond.right) types.add(t);
      for (const option of cond.options || []) collect(option);
      for (const type of cond.types || []) types.add(type);
    };
    for (const sp of SPECIES.filter(s => s.tier === 'D')) {
      for (const bucket of [sp.c, sp.f, sp.r, sp.s, sp.gates]) {
        for (const cond of bucket || []) collect(cond);
      }
    }
    return types;
  })();
  const STARTER_PLANTS = new Set([...new Set(PLANTS.filter(p => D_TYPES.has(p.type)).map(p => p.type))]
    .map(type => {
      const options = PLANTS_SORTED.filter(p => p.type === type);
      return (options.find(p => p.mvp) || options[0])?.code;
    }).filter(Boolean));
  const STARTER_MATERIALS = new Set([
    ...RACKS.land.items.filter(k => k!=='grass' && (D_TYPES.has(k) || k === 'bare')),
    ...RACKS.structure.items.filter(k => D_TYPES.has(k)),
    ...STARTER_PLANTS,
  ]);
  const PLACEMENTS_BY_ID = new Map((window.WILDLIFE_PLACEMENTS || []).map(item => [item.id, item]));
  const SURFACE_TYPES = {
    branch: ['broadleaf', 'mixed', 'oldtree'],
    trunk: ['oldtree', 'broadleaf', 'mixed'],
    wall: ['wall', 'house'],
    shrub: ['shrub'],
    mud: ['mud', 'mudflat'],
    reed: ['reed', 'saltmarsh'],
    water: ['fresh', 'aquatic', 'stream', 'tidal'],
    brook: ['stream'],
    grass: ['grass', 'paddy', 'dryfarm', 'flower'],
    burrow: ['grass', 'leaf', 'bare', 'mud', 'paddy'],
    leaf: ['reed', 'paddy', 'leaf', 'groundcover'],
    rock: ['rock', 'stone'],
    air: ['grass', 'paddy', 'dryfarm', 'flower'],
    litter: ['leaf', 'broadleaf', 'mixed', 'grass', 'oldtree'],
  };
  const SURFACE_CONTEXT = {
    branch: ['broadleaf', 'mixed', 'oldtree', 'bamboo'],
    trunk: ['broadleaf', 'mixed', 'oldtree'],
    wall: ['wall', 'house', 'lamp'],
    shrub: ['grass', 'leaf', 'flower', 'shrub'],
    mud: ['fresh', 'stream', 'tidal', 'aquatic', 'mudflat', 'reed'],
    reed: ['fresh', 'stream', 'tidal', 'aquatic', 'reed'],
    water: ['mud', 'mudflat', 'fresh', 'aquatic', 'reed', 'paddy'],
    brook: ['stream', 'broadleaf', 'stone'],
    grass: ['fresh', 'shrub', 'flower', 'dryfarm', 'paddy'],
    burrow: ['grass', 'leaf', 'shrub', 'bare', 'mud'],
    leaf: ['fresh', 'paddy', 'reed', 'leaf', 'groundcover'],
    rock: ['grass', 'shrub', 'stone', 'deadwood'],
    air: ['grass', 'paddy', 'dryfarm', 'flower', 'house'],
    litter: ['broadleaf', 'mixed', 'oldtree', 'leaf', 'shrub'],
  };
  // Legacy batch table, kept only to migrate older saves into free permits.
  const MATERIAL_BATCHES = [
    ['mud','E24','E30'],       // 浅塘
    ['wall','lamp','E35'],     // 屋檐
    ['stone','rock','E33'],    // 石隙
    ['mudflat','E28','E29'],   // 潮滩
    ['E25','E26'], ['E31','E32'], ['E04','E05'], ['E12','E13'],
    ['E18','E19'], ['E02','E03'], ['E11','E15'], ['E21','E23'],
    ['E27','E34'], ['E06','E07'], ['E14','E36']
  ];
  // Keep earned tools in old saves by swapping them into earlier slots.
  const standardOrder=MATERIAL_BATCHES.flat();
  function restoreOrder(order=standardOrder){
    const valid=Array.isArray(order)?order.filter(id=>standardOrder.includes(id)):[];
    const queue=[...new Set([...valid,...standardOrder])];
    for(const batch of MATERIAL_BATCHES)batch.splice(0,batch.length,...queue.splice(0,batch.length));
  }
  function materialBatchCount(hosted = state.everHosted.size) {
    return Math.min(MATERIAL_BATCHES.length, Math.floor(hosted / 3));
  }
  function unlockedMaterials() {
    return new Set(state.permits);
  }
  function materialLabel(id) {
    return PLANTS_BY_CODE.get(id)?.name || DATA.types[id]?.name || id;
  }
  const ALL_MATERIAL_ITEMS = new Set([...RACKS.land.items, ...RACKS.plant.items, ...RACKS.structure.items]);
  function renderMaterialProgress() {
    const el = $('material-progress');
    if (!el) return;
    const p = ecoScoreParts();
    const have = state.permits.size;
    el.innerHTML = `<div>已拥有材料 <b>${have}</b> / ${ALL_MATERIAL_ITEMS.size} · 可用生机值 <b>${p.available}</b></div>`;
  }
  function weatherName(label) {
    return climates[label]?.[1] || label;
  }

  function renderWeatherControls() {
    const row = $('weather');
    if (!row) return;
    for (const button of row.children) {
      button.hidden = !state.unlockedWeathers.has(button.dataset.weather);
      button.setAttribute('aria-pressed', String(button.dataset.weather === state.season));
    }
  }
  function markWeatherNew(labels) {
    for (const label of labels) {
      const button = [...($('weather')?.children || [])].find(item => item.dataset.weather === label);
      if (!button) continue;
      button.classList.add('is-new');
      clearTimeout(button._newTimer);
      button._newTimer = setTimeout(() => button.classList.remove('is-new'), 2400);
    }
  }
  function unlockWeathersForSpecies(ids, { announce = false } = {}) {
    if (!world?.weathersFor) return new Map();
    const discovered = new Map();
    for (const id of new Set(ids)) {
      const list = world.weathersFor(id);
      for (const label of list) {
        if (state.unlockedWeathers.has(label)) continue;
        state.unlockedWeathers.add(label);
        if (!discovered.has(label)) discovered.set(label, SPECIES_BY_ID.get(id));
      }
    }
    if (!discovered.size) return discovered;
    for(const [key,sp] of discovered){
      const button=$('weather').querySelector('[data-weather="'+key+'"]');
      if(button)button.title=weatherName(key)+' · 由'+sp.name+'解锁';
    }
    renderWeatherControls();
    markWeatherNew([...discovered.keys()]);
    if (announce) announceWeatherDiscoveries(discovered);
    return discovered;
  }
  function announceWeatherDiscoveries(discovered) {
    if (!discovered?.size) return;
    const labels = [...discovered.keys()].sort((a, b) => SEASONS.indexOf(a) - SEASONS.indexOf(b));
    const sourceIds = [...new Set([...discovered.values()].map(sp => sp?.id).filter(Boolean))];
    const sourceNames = sourceIds.length ? shortNames(sourceIds, 2) : '这些来客';
    if (labels.length === 1) {
      setLyra(`${sourceNames}也在${weatherName(labels[0])}出现——右上角解锁了「${weatherName(labels[0])}」。`, { urgent: true });
    } else if (labels.length <= 3) {
      setLyra(`${sourceNames}的行踪，让右上角亮起了${labels.map(label => `「${weatherName(label)}」`).join('')}。`, { urgent: true });
    } else {
      setLyra(`${sourceNames}的行踪，让右上角又亮起了 ${labels.length} 个新天色图标。`, { urgent: true });
    }
  }
  function changeSeason(key) {
    if (!state.unlockedWeathers.has(key)) return;
    if (state.season === key) {
      setLyra(`现在就是${weatherName(key)}。天色会自己走，不用一直点。`);
      return;
    }
    state.season = key;
    syncLyraPortrait();
    world.setSeason(key);mapDirty=true;
    updateHeader();
    setLyra(state.settings.mode==='short'?'换成'+weatherName(key)+'了，看看谁出来了吧。':window.LyraVoice?.seasonChange?.(lyraContext(), key) || `换成了${weatherName(key)}。`);

    saveIsland();
  }
  const MATERIAL_SLOTS = ['bare', 'fresh', 'stream', 'tidal', 'mud', 'mudflat', 'rock',
      'oldtree', 'deadwood', 'leaf', 'stone', 'house', 'wall', 'lamp'];
  const G_LIBRARY_INFO = {
    grass:{group:'水陆',use:'在扩建的土块上铺设草皮，形成开阔草地。',extra:'可用不同大小的笔刷连续铺设'},
    bare: { group: '地形工具', use: '土块/裸地，扩岛和平整地面；也是土坡、裸土生境的基础。', extra: '从海岸往海里拖土块，可以扩出新的草地。' },
    fresh: { group: '水陆 · 基底', use: '淡水浅水：两栖类、水鸟、昆虫、饮水与繁殖的核心水面。', extra: '1–3 格深，岸线曲折，留开阔水面。' },
    stream: { group: '水陆 · 基底', use: '溪流：流水、鱼蛙、饮水和捕食；两岸可接林地、石块、草地和落叶。', extra: '1–2 格宽，连接上游林地和下游湖/湿地。' },
    tidal: { group: '水陆 · 基底', use: '潮汐水/潮沟：咸淡水界面，必须与海连通；适合和泥滩、盐沼相邻。', extra: '不能做成内陆死水。' },
    mud: { group: '水陆 · 基底', use: '淡水泥岸：浅水边缘的湿泥；隐蔽、巢材和觅食。', extra: '夹在淡水与草甸之间 1–2 格曲线。' },
    mudflat: { group: '水陆 · 基底', use: '潮间泥滩：鸻鹬类觅食和停歇；与潮汐水共享边。', extra: '保留光滩，不必铺满盐沼。' },
    rock: { group: '水陆 · 岩壁', use: '岩岸/石壁：岩缝、晒背、亲海；和潮水留干湿梯度。', extra: '东南/南向优先。' },
    oldtree: { group: '构件 · 结构', use: '老树/树洞：洞巢、昆虫、攀爬；是树洞类动物的关键门槛。', extra: '阔叶林里保留；不必每棵树都带洞。' },
    deadwood: { group: '构件 · 结构', use: '枯木/倒木：昆虫、啄木鸟、蛇类；不是死素材，是结构。', extra: '林下/林缘，≥2 处，不横跨溪流。' },
    leaf: { group: '构件 · 地表', use: '落叶层：保湿、蚯蚓和昆虫、林下鸟类与爬行动物。', extra: '林下/灌丛下成片保留不扫；可叠在树下或灌丛下。' },
    stone: { group: '构件 · 结构', use: '石堆：晒背、躲避、越冬；和草甸相邻形成明暗、干湿梯度。', extra: '3×3 以上散置，不在水下。' },
    house: { group: '构件 · 结构', use: '屋宇：屋檐/墙缝提供巢位、遮蔽和亲人类背景。', extra: '成组 3–8 格；家燕、壁虎等会用。' },
    wall: { group: '构件 · 结构', use: '墙缝：粗糙墙缝/岩缝，给壁虎、爬行类和昆虫藏身。', extra: '自然岩壁可以替代部分人工墙面。' },
    lamp: { group: '构件 · 夜灯', use: '夜灯：夜间昆虫聚集，给壁虎提供捕食点；别直射水面和林地。', extra: '距墙/岩 ≤10 格，每 20×20 格 ≤1 盏。' }
  };
  const LICENSE_TIERS = [
    { tier: 'I', price: 6, items: ['grass','mud','E21','E23','E24','E28','E29','E33','E35'] },
    { tier: 'II', price: 10, items: ['mudflat','rock','stone','wall','lamp','E18','E19','E25','E26','E27','E30','E31','E32','E34','E36'] },
    { tier: 'III', price: 16, items: ['E04','E05','E11','E12','E13','E14','E15'] },
    { tier: 'IV', price: 24, items: ['E02','E03','E06','E07'] }
  ];
  const LICENSE_INFO = new Map();
  for (const group of LICENSE_TIERS) for (const id of group.items) LICENSE_INFO.set(id, { tier: group.tier, price: group.price, starter: false });
  for (const id of STARTER_MATERIALS) LICENSE_INFO.set(id, { tier: '开局', price: 0, starter: true });
  let libraryKind = 'all';
  let libraryBusy = false;
  let lastEcoEarned = null;

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hashStr = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  const state = {
    size: MAP_SIZE,
    activeSize: START_SIZE,
    owners: new Uint16Array(MAP_SIZE * MAP_SIZE),
    substrate: new Uint8Array(MAP_SIZE * MAP_SIZE),
    grid: new Uint8Array(MAP_SIZE * MAP_SIZE),
    touched: new Uint8Array(MAP_SIZE * MAP_SIZE),
    plantKinds: new Uint8Array(MAP_SIZE * MAP_SIZE),
    stackShrub: new Uint8Array(MAP_SIZE * MAP_SIZE),
    stackGround: new Uint8Array(MAP_SIZE * MAP_SIZE),
    permits: new Set(STARTER_MATERIALS),
    licenseSpent: 0,
    wardrobe: Wardrobe.read(),
    expanding: false,
    capWarned: false,
    everHosted: new Set(),
    absent: new Set(),
    lowStrikes: {},
    behaviors: {},weatherGifts:{},
    revisits: {},
    animalCells: new Map(),
    lastEval: null,
    logs: [],
    rack: 'plant',
    tool: 'broadleaf',
    plantCode: 'E01',
    clearing: false,
    brush: 1,
    season: '春晴',
    unlockedWeathers: new Set(['春晴']),
    minute:480, night: false,
    history: [],
    settings: { mode: 'short', hint: 'direction', announceGuests: true, clockRate: 1 },
    journalFilter: 'all',
    newsId: null,
    chatHistory: [],
    letters: [],
  };
  // #lyra-chat is deliberately modeless: it floats over the island without
  // dimming or blocking the rest of the interface. Only real modal pages stop play.
  const blockingDialog = () => document.querySelector('dialog[open]:not(#lyra-chat)');
  const modalDialogOpen = () => !!blockingDialog();
  const isAway = id => state.everHosted.has(id) && state.absent.has(id);
  const residents = () => new Set([...state.everHosted].filter(id => !state.absent.has(id)));

  function layerEvalArrays(){
    const n=state.size, shrub=new Int16Array(n*n), ground=new Int16Array(n*n);
    shrub.fill(-1); ground.fill(-1);
    let anyShrub=false, anyGround=false;
    for(let i=0;i<n*n;i++){
      if(state.stackShrub[i]){shrub[i]=IDX.shrub;anyShrub=true;}
      const code=state.stackGround[i];
      if(!code)continue;
      let type='leaf';
      if(code!==STACK_LEAF_CODE){
        const plant=PLANTS_BY_CODE.get('E'+String(code).padStart(2,'0'));
        type=plant?.type;
      }
      const ti=IDX[type];
      if(ti!=null){ground[i]=ti;anyGround=true;}
    }
    return [anyShrub?shrub:null, anyGround?ground:null];
  }

  let world;
  let paint = null;
  let orbit = null;
  let newsTimer = null;
  let toastTimer = null;
  let startupGate = false;
  let introActive = false;
  let titleChoice = null;
  let pendingTitleWelcome = false;
  let titleEntered = false;
  let paused = false;
  let lastSaveAt = null;
  const SAVE_STAMP_KEY = replay?"eco-journey-stamp":slotKey?slotKey+'-saved-at':'tide3-3d-saved-at';

  // ---------- persistence ----------
  function safeGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function safeSet(key, value) { if(testing)return true; try { localStorage.setItem(key, value); return true; } catch (_) { return false; } }

  function loadSettings() {
    try {
      const raw = JSON.parse(safeGet(SETTINGS_KEY) || '{}');
      if (['detailed', 'short', 'quiet'].includes(raw.mode)) state.settings.mode = raw.mode;
      if (['direction', 'vague'].includes(raw.hint)) state.settings.hint = raw.hint;
      if (typeof raw.announceGuests === 'boolean') state.settings.announceGuests = raw.announceGuests;
      if ([1, 2, 5, 10].includes(raw.clockRate)) state.settings.clockRate = raw.clockRate;
    } catch (_) { /* use defaults */ }
  }
  function saveSettings() {
    safeSet(SETTINGS_KEY, JSON.stringify(state.settings));
  }

  function loadIsland() {
    const raw = safeGet(SAVE_KEY) || (SAVE_KEY==='eco-local-thirty-v1' && localSave && window.localThirty);
    if (!raw) return false;
    try {
      const p = JSON.parse(raw);
      if (!p || p.size !== MAP_SIZE) return false;
      if (!Array.isArray(p.grid) || p.grid.length !== MAP_SIZE * MAP_SIZE) return false;
      if (!Array.isArray(p.touched) || p.touched.length !== MAP_SIZE * MAP_SIZE) return false;
      const grid = new Uint8Array(p.grid.length);
      for (let i = 0; i < grid.length; i++) {
        const v = Number(p.grid[i]);
        if (!Number.isInteger(v) || v < 0 || v >= TYPE_KEYS.length) return false;
        grid[i] = v;
      }
      const touched = new Uint8Array(p.touched.length);
      for (let i = 0; i < touched.length; i++) touched[i] = p.touched[i] ? 1 : 0;
      state.size = MAP_SIZE;
      state.activeSize = clamp(Math.round(Number(p.activeSize) || START_SIZE), START_SIZE, MAX_SIZE);
      state.grid = grid;
      state.substrate = new Uint8Array(p.substrate?.length===grid.length?p.substrate:grid.length);
      state.owners = new Uint16Array(p.owners?.length === grid.length ? p.owners : grid.length);
      state.touched = touched;
      state.plantKinds = new Uint8Array(grid.length);
      if (Array.isArray(p.plantKinds) && p.plantKinds.length === grid.length) {
        for (let i = 0; i < grid.length; i++) {
          const kind = Number(p.plantKinds[i]);
          if (Number.isInteger(kind) && kind >= 0 && kind <= 36) state.plantKinds[i] = kind;
        }
      }
      state.stackShrub = new Uint8Array(grid.length);
      state.stackGround = new Uint8Array(grid.length);
      if (Array.isArray(p.stackShrub) && p.stackShrub.length === grid.length) {
        for (let i = 0; i < grid.length; i++) {
          const code = Number(p.stackShrub[i]);
          if (STACK_SHRUB_CODES.has(code)) state.stackShrub[i] = code;
        }
      }
      if (Array.isArray(p.stackGround) && p.stackGround.length === grid.length) {
        for (let i = 0; i < grid.length; i++) {
          const code = Number(p.stackGround[i]);
          if (STACK_GROUND_CODES.has(code)) state.stackGround[i] = code;
        }
      }
      for (let i = 0; i < grid.length; i++) normalizeStackAt(i);
      state.everHosted = new Set([...(p.everHosted || []).filter(id => SPECIES_BY_ID.has(id))]);
      state.permits = new Set(STARTER_MATERIALS);
      state.wardrobe=Wardrobe.read(p.wardrobe);state.newGifts=Array.isArray(p.newGifts)?p.newGifts:[];
      // Preserve worn and previously acknowledged items when migrating automatic gifts.
      state.wardrobe.owned=state.wardrobe.owned.filter(k=>!state.newGifts.includes(k)||Object.values(state.wardrobe.look).includes(k));
      state.licenseSpent = 0;
      if (Array.isArray(p.permits)) {
        for (const id of p.permits) if (ALL_MATERIAL_ITEMS.has(id)) state.permits.add(id);
        state.licenseSpent = Math.max(0, Math.floor(Number(p.licenseSpent) || 0));
      } else {
        // Older saves granted a material batch per three recorded species.
        // Keep those tools by turning them into free licenses, never charging
        // the player retroactively.
        for (const batch of MATERIAL_BATCHES.slice(0, materialBatchCount(state.everHosted.size))) {
          for (const id of batch) if (ALL_MATERIAL_ITEMS.has(id)) state.permits.add(id);
        }
      }
      state.absent = new Set([...(Array.isArray(p.absent) ? p.absent : [])].filter(id => state.everHosted.has(id)));
      state.lowStrikes = {};
      if (p.lowStrikes && typeof p.lowStrikes === 'object') {
        for (const [id, count] of Object.entries(p.lowStrikes)) {
          if (!state.everHosted.has(id) || state.absent.has(id)) continue;
          const n = Math.floor(Number(count));
          if (Number.isFinite(n) && n > 0) state.lowStrikes[id] = Math.min(2, n);
        }
      }
      state.revisits = {};
      if (p.revisits && typeof p.revisits === 'object') {
        for (const [id, count] of Object.entries(p.revisits)) {
          if (SPECIES_BY_ID.has(id) && Number.isFinite(Number(count)) && Number(count) >= 0) {
            state.revisits[id] = Math.min(Math.floor(Number(count)), revisitCap(id));
          }
        }
      }
      state.behaviors = {};state.weatherGifts={...(p.weatherGifts||{})};
      if (p.behaviors && typeof p.behaviors === 'object') {
        for (const [id, list] of Object.entries(p.behaviors)) {
          if (!SPECIES_BY_ID.has(id) || !Array.isArray(list)) continue;
          const valid = list.filter(type => typeof type === 'string' && type);
          if (valid.length) state.behaviors[id] = [...new Set(valid)];
        }
      }
      state.animalCells = new Map();
      for(const id of state.everHosted){
        if(state.absent.has(id))continue;
        const cell=p.residentCells?.[id];
        if(Number.isInteger(cell)&&cell>=0&&cell<grid.length)state.animalCells.set(id,cell);
      }
      // A visitor who was on the island when the page closed should still be
      // there after a reload. Only the pending visit itself is restored; its
      // countdown resumes from the stored number of seconds.
      const pending = p.pending;
      if (pending && SPECIES_BY_ID.has(pending.id) && Number.isFinite(pending.left) && pending.left > 0 &&
          Number.isInteger(pending.cell) && pending.cell >= 0 && pending.cell < grid.length &&
          (pending.returning || !state.absent.has(pending.id))) {
        restoredVisit = {
          id: pending.id,
          left: Math.min(600, pending.left),
          revisit: !!pending.revisit,
          returning: !!pending.returning,
          cell: pending.cell,
        };
      }
      state.logs = Array.isArray(p.logs)
        ? p.logs.slice(0, 40).filter(e => e && !['arrive','leave'].includes(e.type) && typeof e.text === 'string')
        : [];
      state.chatHistory = Array.isArray(p.chatHistory)
        ? p.chatHistory.filter(m => m && (m.role === 'me' || m.role === 'lyra') &&
            typeof m.text === 'string' && m.text.trim())
            .slice(-200).map(m => ({ role: m.role, text: m.text, at: Number(m.at) || 0 }))
        : [];
      state.letters = Array.isArray(p.letters)
        ? p.letters.filter(letter => letter && typeof letter.text === 'string' && letter.text.trim())
            .slice(0, 40).map(letter => ({
              text: letter.text,
              at: Number(letter.at) || 0,
              kind: ['visit', 'behavior', 'notice'].includes(letter.kind) ? letter.kind : 'notice',
              unread: !!letter.unread,
            }))
        : [];
      state.season = SEASONS.includes(p.season) ? p.season : '春晴';
      state.unlockedWeathers=new Set(['春晴',...(p.unlockedWeathers||[]).filter(k=>SEASONS.includes(k))]);
      const oldOrder=['wall','lamp','stone','mud','mudflat','rock','E24','E25','E26','E27','E28','E29','E30','E31','E32','E33','E34','E35','E36','E02','E03','E04','E05','E06','E07','E11','E12','E13','E14','E15','E18','E19','E21','E23'];
      const earned=MATERIAL_BATCHES.slice(0,materialBatchCount()).flat().length;
      restoreOrder(p.materialOrder||oldOrder.slice(0,earned));
      state.minute=Number.isFinite(p.minute)?p.minute:480;
      if (!state.unlockedWeathers.has(state.season)) state.season = state.unlockedWeathers.has('春晴') ? '春晴' : [...state.unlockedWeathers][0];
      state.night=state.minute<360||state.minute>=1080;
      if(testing){
        testRevision=p.revision;savedTarget=p.target;
      }
      state.lastEval = null;
      state.expanding = false;
      state.capWarned = state.activeSize >= MAX_SIZE;
      return true;
    } catch (_) {
      return false;
    }
  }

  function markSaved() {
    lastSaveAt = Date.now();
    try { localStorage.setItem(SAVE_STAMP_KEY, String(lastSaveAt)); } catch (_) { /* private mode */ }
  }

  function saveIsland() {
    if(startupGate)return false;
    try {
      const payload = {
        v: 2,
        size: state.size,
        activeSize: state.activeSize,
        substrate: Array.from(state.substrate), owners: Array.from(state.owners), grid: Array.from(state.grid),
        touched: Array.from(state.touched), plantKinds: Array.from(state.plantKinds),
        stackShrub: Array.from(state.stackShrub), stackGround: Array.from(state.stackGround),
        permits: Array.from(state.permits), licenseSpent: state.licenseSpent, wardrobe:state.wardrobe,newGifts:state.newGifts,

        everHosted: Array.from(state.everHosted),
        absent: Array.from(state.absent),
        lowStrikes: state.lowStrikes,
        behaviors: state.behaviors,weatherGifts:state.weatherGifts,
        revisits: state.revisits,
        residentCells: Object.fromEntries([...state.animalCells].filter(([id])=>state.everHosted.has(id)&&!state.absent.has(id))),

        logs: state.logs.slice(0, 30),
        chatHistory: state.chatHistory.slice(-200),
        letters: state.letters.slice(0, 40),
        season: state.season,
        unlockedWeathers: Array.from(state.unlockedWeathers),
        minute:state.minute, materialOrder:MATERIAL_BATCHES.flat(),
        night: state.night,
        pending: visit ? {
          id: visit.id, left: Math.max(0, visit.left),
          revisit: !!visit.revisit, returning: !!visit.returning,
          cell: state.animalCells.get(visit.id),
        } : null,
      };
      if(testing){
        payload.target=$('test-species').value;
        payload.revision=Date.now()+'-'+Math.random();
        exportCopy=JSON.stringify(payload);
        if(saveConflict)return;
        const prior=localStorage.getItem(SAVE_KEY);
        if(prior&&JSON.parse(prior).revision!==testRevision){
          saveConflict=true;
          $('test-title').textContent='另一页已存档，请刷新';
          return false;
        }
        localStorage.setItem(SAVE_KEY,exportCopy);
        testRevision=payload.revision;
        $('test-title').textContent=slotKey?'临时岛 · 已保存':'测试岛 · 已保存';
      }else if(!safeSet(SAVE_KEY, JSON.stringify(payload))) throw new Error('本机存储不可用');
      markSaved();
      return true;
    }catch(_){if(testing)$('test-title').textContent='保存失败，请导出备份';return false}
  }

  function formatSavedAt(value) {
    if (!value) return '尚未存档';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '尚未存档';
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return value > Date.now() - 90000
        ? '刚刚'
        : [date.getHours(), date.getMinutes(), date.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
    }
    return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  function updatePausePanel() {
    if (!$('pause-dialog')) return;
    $('pause-journal').textContent = `${state.everHosted.size} / ${SPECIES.length}`;
    $('pause-guests').textContent = `${Math.max(0, state.everHosted.size - state.absent.size + Number(!!visit))} 位`;
    $('pause-season').textContent = weatherName(state.season) || state.season;
    $('pause-last-save').textContent = formatSavedAt(lastSaveAt);
  }

  function saveFromPause() {
    const ok = saveIsland();
    const status = $('pause-save-state');
    if (status) {
      status.classList.toggle('is-error', !ok);
      status.classList.toggle('is-saved', ok);
      status.textContent = ok ? '已保存到本机（' + formatSavedAt(lastSaveAt) + '）' : '保存失败：请检查浏览器是否允许本地存储';
    }
    if (!ok) showToast('保存失败：请检查浏览器是否允许本地存储。', 4200);
    else if (!$('pause-dialog')?.open) showToast('已保存到本机。', 2200);
    updatePausePanel();
    return ok;
  }

  function setPaused(next) {
    paused = !!next;
    document.body.classList.toggle('game-paused', paused);
    world?.setPaused?.(paused);
    lastVisitTick = null;
    if (paused && document.pointerLockElement) document.exitPointerLock();
    if (paused && paint) endPaint();
  }

  function openPausePanel() {
    if (startupGate || introActive) return;
    const dialog = $('pause-dialog');
    if (!dialog || dialog.open) return;
    setPaused(true);
    closeLyraDialogue();
    updatePausePanel();
    const status = $('pause-save-state');
    if (status) {
      status.classList.remove('is-error');
      status.textContent = '正在自动存档…';
    }
    dialog.showModal();
    const ok = saveFromPause();
    if (status) {
      status.classList.remove('is-error', 'is-saved');
      status.textContent = ok ? '已自动存档' : '自动存档失败';
      if (!ok) status.classList.add('is-error');
    }
    $('pause-resume')?.focus({ preventScroll: true });
  }

  function closePausePanel() {
    const dialog = $('pause-dialog');
    if (dialog?.open) dialog.close();
    else setPaused(false);
  }

  function downloadTestSave(){
    if(!testing)return;
    saveIsland();
    const raw=exportCopy;
    if(!raw)return showToast('没有可导出的当前存档。');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    a.download='测试岛-'+Date.now()+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  function restoreTestSave(file){
    if(!file||!testing)return;
    file.text().then(raw=>{
      const data=JSON.parse(raw);
      if(slotKey&&data.v===2&&!data.revision){
        data.revision='local-'+Date.now();
        raw=JSON.stringify(data);
      }
      if(!Array.isArray(data.grid)||data.grid.length!==MAP_SIZE**2||data.size!==MAP_SIZE||
        !Array.isArray(data.touched)||data.touched.length!==data.grid.length||
        !data.grid.every(k=>Number.isInteger(k)&&TYPE_KEYS[k])||
        !Array.isArray(data.everHosted)||!data.everHosted.every(id=>SPECIES_BY_ID.has(id))||
        !Array.isArray(data.unlockedWeathers)||!data.revision)throw Error();
      if(!confirm('用这份备份替换当前测试岛？正式岛不受影响。'))return;
      const old=safeGet(SAVE_KEY);
      if(old)localStorage.setItem(SAVE_KEY+'-before-import',old);
      localStorage.setItem(SAVE_KEY,raw);
      saveConflict=true;
      location.reload();
    }).catch(()=>showToast('备份无法读取或保存，请检查文件和浏览器存储空间。'));
  }

  // ---------- starter island ----------
  function coastOf(x, y, n) {
    const u = (x + .5) / n * 2 - 1;
    const v = (y + .5) / n * 2 - 1;
    const a = Math.atan2(v, u);
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const radius = (1 + .038 * Math.sin(3 * a + .4) + .036 * Math.sin(5 * a - 1.15) + .023 * Math.cos(7 * a + .65)) /
      Math.pow(c ** 2.42 + s ** 2.42, 1 / 2.42);
    return Math.hypot(u, v) / radius;
  }

  function landTypeAt(x, y, n) {
    const coast = coastOf(x, y, n);
    if (coast >= .86) return null;
    return coast > .80 ? 'bare' : 'grass';
  }

  // The base island is always the original 80×80 shape, centred in the
  // future 150×150 field. Expanding later fills sea cells around this base.
  function baseLandKindAt(x, y) {
    const lx = x - BASE_OFFSET, ly = y - BASE_OFFSET;
    if (lx < 0 || ly < 0 || lx >= START_SIZE || ly >= START_SIZE) return null;
    return landTypeAt(lx, ly, START_SIZE);
  }

  function makeStarter() {
    const n = MAP_SIZE;
    const grid = new Uint8Array(n * n).fill(IDX.tidal);
    const touched = new Uint8Array(n * n);
    for (let ly = 0; ly < START_SIZE; ly++) for (let lx = 0; lx < START_SIZE; lx++) {
      const k = landTypeAt(lx, ly, START_SIZE);
      if (k) grid[(ly + BASE_OFFSET) * n + lx + BASE_OFFSET] = IDX[k];
    }
    return { grid, touched };
  }

  function computeActiveSize() {
    const n = MAP_SIZE;
    const c = (n - 1) / 2;
    let maxR = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const name = TYPE_KEYS[state.grid[y * n + x]];
      if (WATER_TYPES.has(name)) continue;
      const r = Math.max(Math.abs(x - c), Math.abs(y - c));
      if (r > maxR) maxR = r;
    }
    return Math.min(MAX_SIZE, Math.max(START_SIZE, 2 * Math.ceil(maxR)));
  }

  function cabinSpotFor(size) {
    const width = size * world.cell;
    return { x: -0.25 * width, z: 0.25 * width, rotation: -Math.PI / 4 };
  }

  // ---------- UI helpers ----------
  function showToast(text, ms = 3400) {
    const el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  const LYRA_PORTRAITS = { 春: '100% 0%', 夏: '0% 0%', 秋: '0% 100%', 冬: '100% 100%' };
  const lyraState = { lines: [], index: 0, chars: [], position: 0, timer: null };

  function syncLyraPortrait() {
    const season = String(state.season || '').trim().charAt(0);
    document.documentElement.style.setProperty('--lyra-avatar-position', LYRA_PORTRAITS[season] || '100% 0%');
  }

  function clampLyraChatPosition() {
    const dialog = $('lyra-chat');
    if (!dialog || !dialog.open || !dialog.style.left) return;
    const rect = dialog.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(Math.max(margin, parseFloat(dialog.style.left) || margin),
      Math.max(margin, innerWidth - rect.width - margin));
    const top = Math.min(Math.max(margin, parseFloat(dialog.style.top) || margin),
      Math.max(margin, innerHeight - rect.height - margin));
    dialog.style.left = left + 'px';
    dialog.style.top = top + 'px';
  }

  function syncLyraChrome(open) {
    const dialogue = $('lyra-dialogue');
    if (!dialogue) return;
    dialogue.hidden = !open;
    document.body.classList.toggle('lyra-active', open);
    if (open) {
      const unread = $('lyra-unread');
      if (unread) unread.hidden = true;
    }
  }

  function lyraNextLabel() {
    const next = $('lyra-next');
    if (!next) return;
    next.setAttribute('aria-label', lyraState.index >= lyraState.lines.length - 1 ? '结束对话' : '下一句');
  }

  function lyraComplete() {
    clearInterval(lyraState.timer);
    lyraState.timer = null;
    lyraState.position = lyraState.chars.length;
    const line = $('lyra-line');
    if (line) line.textContent = lyraState.chars.join('');
    const spoken = document.querySelector('#lyra-dialogue .lyra-spoken');
    if (spoken) spoken.textContent = lyraState.lines[lyraState.index] || '';
    lyraNextLabel();
  }

  function lyraType() {
    clearInterval(lyraState.timer);
    lyraState.timer = null;
    const text = lyraState.lines[lyraState.index] || '';
    lyraState.chars = Array.from(text);
    lyraState.position = 0;
    const line = $('lyra-line');
    if (line) line.textContent = '';
    const spoken = document.querySelector('#lyra-dialogue .lyra-spoken');
    if (spoken) spoken.textContent = '';
    const next = $('lyra-next');
    if (next) next.setAttribute('aria-label', '显示整句');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      lyraComplete();
      return;
    }
    const lineStart = performance.now();
    lyraState.timer = setInterval(() => {
      lyraState.position = Math.min(lyraState.chars.length, Math.floor((performance.now()-lineStart)/8));
      if (line) line.textContent = lyraState.chars.slice(0, lyraState.position).join('');
      if (lyraState.position >= lyraState.chars.length) lyraComplete();
    }, 16);
  }

  function lyraAdvance() {
    if (lyraState.timer || lyraState.position < lyraState.chars.length) {
      lyraComplete();
      return;
    }
    if (lyraState.index + 1 < lyraState.lines.length) {
      lyraState.index++;
      lyraType();
      return;
    }
    closeLyraDialogue();
  }

  function closeLyraDialogue() {
    clearInterval(lyraState.timer);
    lyraState.timer = null;
    const dialogue = $('lyra-dialogue');
    const hadFocus = dialogue?.contains(document.activeElement);
    lyraState.lines = [];
    lyraState.index = 0;
    lyraState.chars = [];
    lyraState.position = 0;
    syncLyraChrome(false);
    if (hadFocus) $('lyra-avatar')?.focus({ preventScroll: true });
  }

  function showLyraLines(messages, { replace = false, force = false, cabinWelcome = false } = {}) {
    if((state.settings.mode==='quiet'&&!cabinWelcome)||(!force&&(photo||tourActive)))return;
    const dialogue = $('lyra-dialogue');
    if (!dialogue) return;
    syncLyraPortrait();
    if (replace) {
      lyraState.lines = [];
      lyraState.index = 0;
    }
    let added = false;
    for (const message of messages) {
      const text = String(message || '').trim();
      if (!text || lyraState.lines.includes(text)) continue;

      lyraState.lines.push(text);
      added = true;
    }
    if (!added) return;
    const wasHidden = dialogue.hidden;
    if (wasHidden) lyraState.index = 0;
    syncLyraChrome(true);
    if (wasHidden || replace) lyraType();
    else if (!lyraState.timer) lyraNextLabel();
  }

  function setLyra(text, { urgent = false, force = false } = {}) {
    const message = String(text || '').trim();
    if (!message) return;
    if(state.settings.mode==='quiet')return;
    if(state.settings.mode==='short'){
      if(message.includes('天色图标'))return showLyraLines(['有新天气可以选择了，点右上角看看吧。']);
      if(message.includes('上限'))return showLyraLines(['岛已经扩到边界了。']);
      if(message.includes('收回工具'))return showLyraLines(['点选要收回的景物，叠种的植物会先被移除。']);
    }
    showLyraLines([message]);
  }

  function syncAtlasDiscoveries() {
    if (startupGate) return;
    window.wildlifeDiscoveries?.sync?.(state.everHosted);
  }

  function shortNames(ids, max = 4) {
    const names = ids.map(id => SPECIES_BY_ID.get(id)?.name || id);
    if (names.length <= max) return names.join('、');
    return names.slice(0, max).join('、') + ` 等 ${names.length} 位`;
  }

  function pushLog(type, text) {
    state.logs.unshift({ type, text });
    if (state.logs.length > 30) state.logs.length = 30;
  }

  // ---------- rack ----------
  function renderRack() {
    const box = $('rack-list');
    const keepScroll = box.scrollTop;
    box.replaceChildren();
    const rack = RACKS[state.rack];
    if (!rack) return;
    const available = unlockedMaterials();
    if (rack.kind === 'plant') {
      if (!state.plantCode || !available.has(state.plantCode)) {
        const first = rack.items.find(id => available.has(id));
        if (first) {
          state.plantCode = first;
          state.tool = PLANTS_BY_CODE.get(first)?.type || 'grass';
        }
      }
    } else if (!available.has(state.tool)) {
      const first = rack.items.find(id => available.has(id));
      if (first) {
        state.plantCode = null;
        state.tool = first;
      }
    }
    let lastGroup = null;
    for (const item of rack.items) {
      if (!available.has(item)) continue;
      if (rack.kind === 'plant') {
        const p = PLANTS_BY_CODE.get(item);
        if (!p) continue;
        const group = p.role || p.group;
        if (group && group !== lastGroup) {
          const header = document.createElement('div');
          header.className = 'rack-group';
          header.textContent = group.replace('/', ' · ');
          box.append(header);
          lastGroup = group;
        }
        const on = !emptyHand && state.plantCode === p.code && !state.clearing && !state.expanding;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.item = p.code;
        button.className = 'rack-item plant-card' + (on ? ' on' : '');
        const stackHint = p.stackLayer
          ? (p.stackUnderstory
            ? (p.stackLayer === 'shrub' ? ' · 可叠在树冠下' : ' · 可叠在树下或灌丛下')
            : ' · 喜光，适林缘或空地')
          : '';
        button.title = `${p.name} · ${p.functions} · 占地 ${p.footprint} × ${p.footprint} 格${stackHint}`;
        button.innerHTML = `<i class="botanical" style="background-position:${(Number(item.slice(1))-1)%6*20}% ${Math.floor((Number(item.slice(1))-1)/6)*20}%"></i><span>${esc(p.name)}</span><small>${p.footprint ** 2} 格</small>`;
        button.addEventListener('click', () => {
          if(on)return disarm();
          if (state.expanding) exitExpandMode({ quiet: true });
          if(!constructionView())return;
          state.plantCode = p.code;
          emptyHand=false;state.tool = p.type;
          state.clearing = false;
          LAST_TOOL.plant = p.code;
          renderRack();
          renderClear();
          renderToolOptions();
          updateHintText();
        });
        box.append(button);
      } else {
        const meta = DATA.types[item];
        if (!meta) continue;
        const on = !emptyHand && state.plantCode === null && state.tool === item && !state.clearing && !state.expanding;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.item = item;
        button.className = 'rack-item' + (on ? ' on' : '');
        const side = STRUCTURE_SIDE[item];
        button.title = meta.name + (side ? ' · '+side*side+' 格' : ' · 可调笔刷') + (item === 'leaf' ? ' · 可叠在树下或灌丛下' : '');
        const slot=MATERIAL_SLOTS.indexOf(item); const icon=slot>=0;
        button.innerHTML = item==='grass'?'<i style="font-size:26px">🌱</i><span>草地</span>':icon ? `<i class="item-symbol" style="background-position:${slot%7*100/6}% ${slot<7?26:74}%"></i><span>${esc(meta.name)}${side ? " "+side*side+"格":""}</span>`
          : `<i style="background:${meta.color}"></i><span>${esc(meta.name)}${side ? " "+side*side+"格":""}</span>`;
        button.addEventListener('click', () => {
          if(on)return disarm();
          if (state.expanding) exitExpandMode({ quiet: true });
          state.plantCode = null;
          if(!constructionView())return;
          emptyHand=false;state.tool = item;
          state.clearing = false;
          LAST_TOOL[state.rack] = item;
          renderRack();
          renderClear();
          renderToolOptions();
          updateHintText();
        });
        box.append(button);
      }
    }
    const unlockedPlantCount = RACKS.plant.items.filter(id => available.has(id)).length;
    for (const tab of $('rack-tabs').querySelectorAll('button')) {
      const on = tab.dataset.rack === state.rack;
      tab.classList.toggle('on', on);
      tab.setAttribute('aria-selected', String(on));
      if (tab.dataset.rack === 'plant') {
        tab.textContent = `植物 ${unlockedPlantCount}`;
        tab.title = `已拥有 ${unlockedPlantCount} / ${RACKS.plant.items.length} 种 E 植物`;
      }
    }
    const note = $('rack-scroll-note');
    note.hidden = state.rack !== 'plant' || unlockedPlantCount <= 8;
    note.textContent = `上下滑动查看 ${unlockedPlantCount} 种植物`;
    renderMaterialProgress();
    box.scrollTop = keepScroll;
  }

  // ---------- material library ----------
  function materialLibraryItems() {
    const land = RACKS.land.items.map(item => {
      const meta = DATA.types[item] || {}, info = G_LIBRARY_INFO[item] || {};
      return {
        kind: 'land', key: item, name: meta.name || item, meta: info.group || '水陆',
        use: info.use || '', extra: info.extra ? '放置：' + info.extra : '',
        icon: 'symbol', slot: MATERIAL_SLOTS.indexOf(item)
      };
    });
    const plants = PLANTS_SORTED.map(p => ({
      kind: 'plant', key: p.code, code: p.code, name: p.name, meta: `${p.group} · ${p.life}`,
      use: p.functions, extra: p.animals ? '常见来客：' + p.animals : '',
      icon: 'plant', iconSrc: p.icon
    }));
    const structures = RACKS.structure.items.map(item => {
      const meta = DATA.types[item] || {}, info = G_LIBRARY_INFO[item] || {};
      return {
        kind: 'structure', key: item, name: meta.name || item, meta: info.group || '构件',
        use: info.use || '', extra: info.extra ? '放置：' + info.extra : '',
        icon: 'symbol', slot: MATERIAL_SLOTS.indexOf(item)
      };
    });
    return [...land, ...plants, ...structures].map(item => {
      const license = LICENSE_INFO.get(item.key) || { tier: '—', price: 0, starter: false };
      return { ...item, tier: license.tier, price: license.price, starter: license.starter, owned: state.permits.has(item.key) };
    });
  }
  const LIBRARY_SECTIONS = [['land', '水陆'], ['plant', '植物'], ['structure', '构件']];
  const LICENSE_STAMP = `<span class="library-stamp" aria-label="已购" title="已购"><svg viewBox="0 0 76 36" aria-hidden="true"><path class="stamp-ring" d="M6 17C7 8 20 3 36 3C53 2 68 8 67 18C66 28 50 32 33 31C17 30 4 25 7 15"/><path class="stamp-ring" d="M15 29C25 34 50 34 62 27M62 7C69 11 72 16 70 22"/><path class="stamp-ring" d="M20 8C29 4 40 4 48 5M12 22C19 27 27 28 34 28"/><text x="37" y="23" text-anchor="middle">已购</text></svg></span>`;
  function materialLibraryArt(item) {
    if(item.key==='grass')return '<div class="library-art"><span style="font-size:30px">🌱</span></div>';
    const art = item.icon === 'plant'
      ? `<img src="${esc(item.iconSrc)}" alt="" loading="lazy">`
      : `<i class="item-symbol" style="background-position:${item.slot % 7 * 100 / 6}% ${item.slot < 7 ? 26 : 74}%" aria-hidden="true"></i>`;
    return `<div class="library-art">${art}</div>`;
  }
  function materialLibraryCard(item) {
    const owned = item.owned;
    return `<article class="library-card${owned ? ' is-owned' : ''}" data-key="${esc(item.key)}" data-kind="${item.kind}" data-status="${owned ? 'owned' : 'unowned'}">
      ${materialLibraryArt(item)}
      <div class="library-copy">
        <h3>${esc(item.name)}${item.code ? `<small>${esc(item.code)}</small>` : ''}</h3>
        <p class="library-meta">${esc(item.meta)}</p>
        <p class="library-use">${esc(item.use)}</p>
        ${item.extra ? `<p class="library-extra">${esc(item.extra)}</p>` : ''}
        ${owned ? '' : `<div class="library-buyrow">
          <span class="library-license">${item.price} 生机值</span>
          <button type="button" class="library-buy" data-buy="${esc(item.key)}">购买</button>
        </div>`}
      </div>
      ${owned ? LICENSE_STAMP : ''}
    </article>`;
  }
  function renderMaterialLibrary(kind = libraryKind) {
    const items = materialLibraryItems();
    const counts = { all: items.length };
    for (const [key] of LIBRARY_SECTIONS) counts[key] = items.filter(item => item.kind === key).length;
    const labels = Object.fromEntries([['all', '全部'], ...LIBRARY_SECTIONS]);
    const scoped = kind === 'all' ? items : items.filter(item => item.kind === kind);
    $('library-count').textContent = `${items.length} 种材料`;
    $('library-vitality').textContent = String(ecoScoreParts().available);
    $('library-filter').innerHTML = `<span class="library-filter-label">分类</span>` + ['all', ...LIBRARY_SECTIONS.map(([key]) => key)].map(key =>
      `<button type="button" data-library-kind="${key}" aria-pressed="${key === kind}">${labels[key]} ${counts[key]}</button>`
    ).join('');
    const visibleKinds = kind === 'all' ? LIBRARY_SECTIONS : LIBRARY_SECTIONS.filter(([key]) => key === kind);
    const sections = [];
    for (const [kindKey, label] of visibleKinds) {
      const kindItems = scoped.filter(item => item.kind === kindKey);
      sections.push(`<section class="library-section" data-kind="${kindKey}"><h3>${label}<small>${kindItems.length} 种</small></h3>
        <div class="library-cards">${kindItems.map(materialLibraryCard).join('')}</div></section>`);
    }
    $('library-grid').innerHTML = sections.join('') || `<p class="library-empty">没有符合条件的材料。</p>`;
  }
  function playPermitDrop(item) {
    return new Promise(resolve => {
      const overlay = $('permit-drop');
      if (!overlay || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { resolve(); return; }
      $('permit-drop-item').innerHTML = materialLibraryArt(item);
      $('permit-drop-copy').textContent = `−${item.price} 生机值 · 已购入，可无限放置`;
      overlay.hidden = false;
      overlay.classList.remove('play');
      void overlay.offsetWidth;
      overlay.classList.add('play');
      setTimeout(() => {
        overlay.hidden = true;
        overlay.classList.remove('play');
        resolve();
      }, 1250);
    });
  }
  function showLibraryNotice(text) {
    const el = $('library-notice');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(showLibraryNotice.timer);
    showLibraryNotice.timer = setTimeout(() => {
      el.hidden = true;
      el.classList.remove('show');
    }, 4600);
  }
  function purchaseLicense(key) {
    if (libraryBusy) return;
    const item = materialLibraryItems().find(entry => entry.key === key);
    if (!item || item.owned) return;
    const wallet = ecoScoreParts();
    if (wallet.available < item.price) {
      showLibraryNotice(`还差 ${item.price - wallet.available} 生机值。记录新物种、观察新行为或成功群居回访都能获得生机值。`);
      const pill = document.querySelector('#material-library .library-wallet');
      if (pill) {
        pill.classList.remove('shake');
        void pill.offsetWidth;
        pill.classList.add('shake');
        setTimeout(() => pill.classList.remove('shake'), 520);
      }
      return;
    }
    window.islandSound('buy');
    state.permits.add(key);
    state.licenseSpent += item.price;
    libraryBusy = true;
    updateEcoScore();
    renderRack();
    renderMaterialProgress();
    saveIsland();
    const finish = () => {
      libraryBusy = false;
      renderMaterialLibrary(libraryKind);
    };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    playPermitDrop(item).then(finish);
  }
  function openMaterialLibrary() {
    libraryKind = 'all';
    libraryBusy = false;
    const notice = $('library-notice');
    if (notice) notice.hidden = true;
    renderMaterialLibrary(libraryKind);
    const dialog = $('material-library');
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.library-scroll').scrollTop = 0;
    dialog.querySelector('.library-close')?.focus();
  }
  function initMaterialLibrary() {
    $('library-btn').addEventListener('click', openMaterialLibrary);
    $('library-filter').addEventListener('click', event => {
      const button = event.target.closest('button[data-library-kind]');
      if (!button) return;
      libraryKind = button.dataset.libraryKind;
      renderMaterialLibrary(libraryKind);
      const dialog = $('material-library');
      dialog.querySelector('.library-scroll').scrollTop = 0;
      dialog.querySelector('#library-filter [aria-pressed="true"]')?.focus();
    });
    $('library-grid').addEventListener('click', event => {
      const button = event.target.closest('button[data-buy]');
      if (button) purchaseLicense(button.dataset.buy);
    });
    $('material-library').addEventListener('click', event => {
      if (event.target === $('material-library')) $('material-library').close();
    });
  }

  function setRack(key) {
    if (!RACKS[key]) return;
    if (state.expanding) exitExpandMode({ quiet: true });
    state.rack = key;emptyHand=true;
    const available = unlockedMaterials();
    if (RACKS[key].kind === 'plant') {
      let code = LAST_TOOL.plant;
      if (!available.has(code)) code = RACKS.plant.items.find(id => available.has(id)) || null;
      state.plantCode = code;
      state.tool = code ? PLANTS_BY_CODE.get(code).type : 'grass';
    } else {
      state.plantCode = null;
      state.tool = available.has(LAST_TOOL[key]) ? LAST_TOOL[key] : RACKS[key].items.find(id => available.has(id));
    }
    state.clearing = false;
    renderRack();
    if (state.rack === 'plant') {
      const chosen = $('rack-list').querySelector('.rack-item.on');
      if (chosen) requestAnimationFrame(() => chosen.scrollIntoView({ block: 'nearest' }));
    }
    renderClear();
    renderToolOptions();
    updateHintText();
  }

  function selectedPlant() {
    return state.plantCode ? PLANTS_BY_CODE.get(state.plantCode) || null : null;
  }

  const STRUCTURE_SIDE = {oldtree:3,house:3,stone:2,deadwood:2,lamp:1,wall:1};
  function fixedMaterial() {
    if (state.expanding || state.clearing) return null;
    const side = STRUCTURE_SIDE[state.tool];
    return selectedPlant() || (side && {footprint:side,footprintM:'每次放置一个完整单元'});
  }

  function currentBrushSize() {
    const p = fixedMaterial();
    return (p && !state.expanding && !state.clearing) ? p.footprint : state.brush;
  }

  // ---------- multi-storey planting ----------
  // A cell has three independent slots: canopy (primary grid), shrub layer
  // (stackShrub) and surface layer (stackGround, including leaf litter). Only
  // shade-tolerant shrubs and groundcovers may enter a shaded understory.
  function selectedStack() {
    if (emptyHand || state.clearing || state.expanding) return null;
    if (state.tool === 'leaf') return {layer:'ground', code:STACK_LEAF_CODE, eligible:true, name:'落叶层'};
    if (state.rack !== 'plant') return null;
    const p = selectedPlant();
    if (!p || !p.stackLayer) return null;
    return {
      layer: p.stackLayer, code: Number(p.code.slice(1)),
      eligible: !!p.stackUnderstory, name: p.name,
    };
  }
  function isTreeCanopyCell(i) {
    const k = TYPE_KEYS[state.grid[i]];
    return k === 'broadleaf' || k === 'mixed' || k === 'oldtree';
  }
  function isBaseShrubCell(i) {
    return TYPE_KEYS[state.grid[i]] === 'shrub';
  }
  function stackHostAt(i, layer) {
    if (layer === 'shrub') return isTreeCanopyCell(i);
    return isTreeCanopyCell(i) || isBaseShrubCell(i) || !!state.stackShrub[i];
  }
  function normalizeStackAt(i) {
    let changed = false;
    if (state.stackShrub[i] && (!isTreeCanopyCell(i) || !STACK_SHRUB_CODES.has(state.stackShrub[i]))) {
      state.stackShrub[i] = 0;
      changed = true;
    }
    if (state.stackGround[i] && (!STACK_GROUND_CODES.has(state.stackGround[i]) || !stackHostAt(i, 'ground'))) {
      state.stackGround[i] = 0;
      changed = true;
    }
    return changed;
  }
  function stackOverlayStatus(i, candidate) {
    if (!candidate) return null;
    if (!stackHostAt(i, candidate.layer)) return { host: false };
    if (!candidate.eligible) return { host: true, status: 'light' };
    const occupied = candidate.layer === 'shrub' ? state.stackShrub[i] : state.stackGround[i];
    if (!occupied) return { host: true, status: 'empty' };
    return { host: true, status: occupied === candidate.code ? 'same' : 'occupied' };
  }
  function leafOverlayPlan(cx, cy) {
    const candidate = selectedStack();
    if (!candidate || candidate.layer !== 'ground' || candidate.code !== STACK_LEAF_CODE) return null;
    const b = currentBrushSize(), off = Math.floor(b / 2), cells = [];
    for (let y = cy - off; y < cy - off + b; y++) for (let x = cx - off; x < cx - off + b; x++) {
      if (outside(x, y) || !isActiveCell(x, y)) return null;
      const i = y * MAP_SIZE + x, status = stackOverlayStatus(i, candidate);
      if (!status.host || (status.status !== 'empty' && status.status !== 'same')) return null;
      cells.push(i);
    }
    return cells.length ? { b, cells, candidate } : null;
  }

  function renderToolOptions() {
    const p = emptyHand?null:fixedMaterial();
    const useFootprint = !!(p && !state.expanding && !state.clearing);
    $('brush-caption').textContent = useFootprint ? '占地' : '笔刷';
    $('brush-buttons').hidden = useFootprint;
    $('footprint-readout').hidden = !useFootprint;
    if (useFootprint) {
      $('footprint-readout').textContent = `${p.footprint} × ${p.footprint} 格`;
      $('footprint-readout').title = p.footprintM || (p.footprint * 4) + ' m 见方（按 1 格=4m）';
    }
  }

  function renderClear() {
    const b = $('clear-btn');
    if (!b) return;
    b.classList.toggle('on', state.clearing);
    b.textContent = state.clearing ? '收回中' : '收回';
  }

  function renderBrush() {
    for (const b of $('brush-buttons').querySelectorAll('button')) {
      b.classList.toggle('on', Number(b.dataset.brush) === state.brush);
    }
  }

  // ---------- top / cabin / journal counts ----------
  function expandButtonLabel(el){el.hidden=true}
  function ecoScoreParts() {
    const species = state.everHosted.size;
    let behaviors = 0;
    for (const id of state.everHosted) behaviors += observedBehaviors(id).size;
    let revisits = 0;
    for (const id of state.everHosted) revisits += Math.max(0, Math.floor(Number(state.revisits?.[id]) || 0));
    const earned = species * 10 + behaviors + revisits * 2;
    const spent = Math.max(0, Math.floor(Number(state.licenseSpent) || 0));
    const available = Math.max(0, earned - spent);
    return { species, behaviors, revisits, earned, spent, available, total: available };
  }
  function ecoScoreDetail() {
    const p = ecoScoreParts();
    const earned = `新记录物种 ${p.species}×10 + 新观察行为 ${p.behaviors}×1 + 成功群居回访 ${p.revisits}×2 = ${p.earned}`;
    return p.spent
      ? `生机值 ${p.available} = （${earned}） − 购买材料 ${state.licenseSpent}`
      : `生机值 ${p.available} = ${earned}`;
  }
  function showEcoGain(amount) {
    if (!amount || amount <= 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const gain = $('eco-gain'), btn = $('eco-btn');
    if (!gain || !btn) return;
    gain.textContent = `+${amount}`;
    gain.classList.remove('show');
    btn.classList.remove('gain');
    void gain.offsetWidth;
    gain.classList.add('show');
    btn.classList.add('gain');
    clearTimeout(showEcoGain.timer);
    showEcoGain.timer = setTimeout(() => {
      gain.classList.remove('show');
      btn.classList.remove('gain');
    }, 1150);
    // Behavior observations open the field journal immediately, covering the
    // top bar. Show the same gain as a floating chip inside the open journal
    // so earning points always has visible feedback.
    clearTimeout(showEcoGain.modalTimer);
    showEcoGain.modalTimer = setTimeout(() => {
      const dialog = [...document.querySelectorAll('dialog[open]:not(#lyra-chat)')].pop();
      if (!dialog) return;
      dialog.querySelector('.eco-gain-chip')?.remove();
      const chip = document.createElement('div');
      chip.className = 'eco-gain-chip';
      chip.setAttribute('aria-hidden', 'true');
      chip.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-7"/><path d="M12 14c0-4-2-7-7-8 .5 4 3 7 7 8Z"/><path d="M12 12c0-3 2-6 6-7 0 4-2 6-6 7Z"/></svg><b>+${amount}</b><span>生机值</span>`;
      dialog.append(chip);
      setTimeout(() => chip.remove(), 1200);
    }, 480);
  }
  function updateEcoScore() {
    const p = ecoScoreParts();
    if (lastEcoEarned !== null && p.earned > lastEcoEarned) showEcoGain(p.earned - lastEcoEarned);
    lastEcoEarned = p.earned;
    const value = $('eco-value');
    if (value) value.textContent = String(p.available);
    const libraryValue = $('library-vitality');
    if (libraryValue) libraryValue.textContent = String(p.available);
    const btn = $('eco-btn');
    if (btn) {
      btn.title = `${ecoScoreDetail()}（点击查看明细）`;
      btn.setAttribute('aria-label', `生机值 ${p.available}`);
    }
    renderMaterialProgress();
  }
  function updateHeader() {
    $('size-label').textContent = `${state.activeSize} × ${state.activeSize}`;
    $('guest-count').textContent = `已记录 ${state.everHosted.size} 位`;
    $('journal-count').textContent = `${state.everHosted.size}/47`;
    expandButtonLabel($('expand-btn'));
    $('undo-btn').disabled = state.history.length === 0;
    updateEcoScore();
    renderWeatherControls();
  }

  function cabinSpot() {
    return world ? cabinSpotFor(START_SIZE) : null;
  }

  function updateCabin() {
    $('cabin-size').textContent = `${state.activeSize} × ${state.activeSize}`;
    $('cabin-guests').textContent = String(Math.max(0, state.everHosted.size - state.absent.size + Number(!!visit)));
    $('cabin-journal').textContent = `${state.everHosted.size} / 47`;
    expandButtonLabel($('cabin-expand'));
    document.querySelectorAll('.mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.settings.mode));
    $('announce-guests').checked = state.settings.announceGuests;
    const log = $('cabin-log');
    log.replaceChildren();
    if (!state.logs.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = '还没有手记。点中访客后，它会入住并收入手记。';
      log.append(li);
    } else {
      for (const entry of state.logs.slice(0, 8)) {
        const li = document.createElement('li');
        li.textContent = entry.text;
        log.append(li);
      }
    }
  }

  // ---------- journal ----------
  function speciesStatus(sp) {
    if (visit?.id===sp.id) return { text: isAway(sp.id) ? '暂别后回访 · 待观测' : '来访中 · 待观测', cls: 'seen' };
    if (isAway(sp.id)) return { text: '已记录 · 暂别岛上', cls: 'seen' };
    if (state.everHosted.has(sp.id)) return { text: '已记录 · 已入住' + groupSummary(sp.id), cls: 'seen' };
    return { text: '未记录', cls: 'seen never' };
  }



  const habitats=['梧桐荫里','田舍炊烟','水泽芦影','溪林叠翠','滩涂潮音','滴水湖畔'];
  const habitatPages=[[23,20,14,2,5,10,15,16,21,24,25,26,27,40],[4,13,28],[17,46,47],[12,36,3],[7,8,33],[21,23,13]];
  for(const sp of SPECIES){
    const n=Number(sp.id.slice(3));
    if(habitatPages.some(list=>list.includes(n)))continue;
    const group=sp.biome.split('/')[0];
    habitatPages[({'林缘':0,'田舍':1,'淡水湿地':2,'溪谷':3,'潮滩':4})[group]??5].push(n);
  }
  const habitatOf=new Map();
  habitatPages.forEach((list,i)=>{
    for(const n of list){
      const id=SPECIES[n-1].id;
      if(!habitatOf.has(id)) habitatOf.set(id,habitats[i]);
    }
  });
  const starLabels=['五星','四星','三星'];
  const starCount=sp=>sp.stars;
  const pages=starLabels.map((_,i)=>SPECIES.filter(sp=>starCount(sp)===5-i).map(sp=>Number(sp.id.slice(3))));
  let page=0,selectedRecord;
  const journalArt=new Map();
  function sketch(sp,found=true){
    const key=sp.id+':'+found;
    if(!journalArt.has(key))journalArt.set(key,window.drawJournalAnimal(Number(sp.id.slice(3))-1,found));
    const src=journalArt.get(key),copy=src.cloneNode(false);
    copy.getContext('2d').drawImage(src,0,0);
    return copy;
  }
  function warmJournal(){
    const list=pages[0].slice().reverse();
    function next(){
      if(!list.length)return;
      const sp=SPECIES[list.pop()-1],found=state.everHosted.has(sp.id);
      if(!journalArt.has(sp.id+':'+found))sketch(sp,found);
      if(list.length)window.requestIdleCallback?requestIdleCallback(next,{timeout:800}):setTimeout(next,150);
    }
    setTimeout(next,900);
  }
  function buildJournalFilters(){
    const box=$('journal-habitats');box.replaceChildren();
    pages.forEach((list,i)=>{
      const b=document.createElement('button'),count=list.filter(n=>state.everHosted.has(SPECIES[n-1].id)).length;
      b.className='journal-habitat';
      b.innerHTML=`<span>${starMarkup(5-i)}<small>${count}/${list.length}</small></span><progress value="${count}" max="${list.length}"></progress>`;
      b.setAttribute('aria-label',starLabels[i]+'，已记录 '+count+' / '+list.length);
      b.setAttribute('aria-pressed',i===page);
      b.onclick=()=>{page=i;selectedRecord=null;buildJournalFilters();renderJournalGrid()};
      box.append(b);
    });
    $('journal-states').innerHTML=`<span>${starMarkup(5-page)}<span class="journal-sr-only">${starLabels[page]}</span>　·　彩色已记录，灰色未记录</span>`;
    $('journal-total').textContent=state.everHosted.size+' / 47';$('journal-percent').textContent=Math.round(state.everHosted.size/47*100)+'%';
    $('journal-progress').max=47;$('journal-progress').value=state.everHosted.size;
  }
  function starMarkup(n) {
    return '<span class="stars" aria-hidden="true">' + '★'.repeat(n) + '</span>';
  }

  const attractionHints={
    "SHW001": "在草甸边种一圈灌丛，给灌丛底下铺些落叶。花草地也能为它提供觅食的地方。",
    "SHW002": "在灌丛间留出小路，路旁堆几块石头或一截枯木，给它留个藏身处。",
    "SHW003": "把树种成一片安静的林子，林缘留出灌丛和草甸。屋宇和夜灯尽量放远一些。",
    "SHW004": "在旱作农田边留一带低矮的灌丛，让它能从田里很快跑回藏身处。",
    "SHW005": "让树冠连成一片，给林子深处留些远离屋宇和灯光的安静角落。",
    "SHW006": "先沿浅水种一片芦苇。等东方大苇莺被收录，大杜鹃才有机会来访。",
    "SHW007": "把淡水浅水接到湿软的泥岸，留一段开阔的岸线，方便它涉水觅食。",
    "SHW008": "把潮汐水引到岛边的泥滩，保留一条与大海相通的水道。",
    "SHW009": "在海岸铺出一大片潮间泥滩，给它留足沿水边走动的空间。",
    "SHW010": "在林中保留枯木，再添几棵带树洞的老树。不要把所有旧树都清走。",
    "SHW011": "多种几排高大的乔木，连起树冠，让林地远离喧闹的屋宇。",
    "SHW012": "在溪谷旁留一片清静的树林，尽量别让夜灯照进林子深处。",
    "SHW013": "沿田埂种些带刺的灌丛，旁边留一棵老树或一截枯木，供它停栖。",
    "SHW014": "在树林边缘种一带能结浆果的灌丛，树冠和灌丛都要有一定规模。",
    "SHW015": "在阔叶林或混交林旁留出草甸或旱作农田，让它能从树梢飞到开阔地觅食。",
    "SHW016": "让带树洞的老树留在林子里，周围再添些能招来昆虫的树木。",
    "SHW017": "把芦苇沿淡水浅水种成一片，让苇丛贴着水面，留出足够的巢位。",
    "SHW018": "在淡水旁建屋，附近留一片草甸或旱作农田。屋檐和开阔的水面都很重要。",
    "SHW019": "让屋宇靠近淡水，屋前保留旱作农田或草甸，给它留一条开阔的飞行路线。",
    "SHW020": "在阔叶乔木或竹林旁种一片灌丛。让灌丛和林地共用一条边，再添几株能结浆果的植物。",
    "SHW021": "给它留一棵有树洞的老树，或一处能落脚的屋檐。林子旁边最好有草甸。",
    "SHW022": "把落叶铺在阔叶林下，让林地一侧挨着草甸，留些松软的地面供它翻找食物。",
    "SHW023": "让阔叶林或混交林直接连着草甸，再沿林缘留些落叶。",
    "SHW024": "把溪流引到林地边缘，林下留一层湿润的落叶。",
    "SHW025": "让结浆果的灌丛紧挨林缘，地上保留落叶，再给树林留一侧开阔的草坡。",
    "SHW026": "在墙缝或岩缝附近点一盏夜灯，让它能躲在缝里，等小虫靠近。",
    "SHW027": "给墙面留几条缝隙，或搭一处有岩缝的石壁。附近的夜灯能吸引小虫。",
    "SHW028": "在草甸边种一带低灌丛，两块地紧挨着，方便它从草间钻进灌丛。",
    "SHW029": "把几堆石头放在草甸边缘，让石堆一侧紧贴草地。",
    "SHW030": "在灌丛和草甸交界处放石堆或枯木，给它留些隐蔽的缝隙。",
    "SHW031": "在阔叶林边开一条小溪，岸边铺些落叶，让水边的林下保持湿润。",
    "SHW032": "沿溪流摆几堆石头，石堆旁留出一小片草甸。",
    "SHW033": "让林下的落叶积成一层，林缘留一片与阔叶树相接的草甸。",
    "SHW034": "给淡水浅水接上一片草甸或水稻田，留出水陆相连的缓坡。",
    "SHW035": "在淡水浅水种些水生植物，沿水边保留泥岸，让它有地方潜藏。",
    "SHW036": "让小溪从阔叶林旁流过，在溪岸摆些有缝隙的石堆。",
    "SHW037": "在草甸上摆放石堆，再沿草坡种一带相连的灌丛。",
    "SHW038": "让树木连成一整片林地，保留几截枯木，林缘接上草甸。",
    "SHW039": "在旱作农田旁留一片草甸，让田埂和草地连成一条通道。",
    "SHW040": "在林子里保留带树洞的老树，林缘最好有一片相连的草甸。",
    "SHW041": "把石堆摆在草甸边上，给石头之间留出能藏身的缝隙。",
    "SHW042": "让泥岸贴着淡水浅水铺开，多留一些水陆交界的地方。",
    "SHW043": "在旱作农田旁挖一片淡水浅水，让水边直接挨着田埂。",
    "SHW044": "多种几丛枝叶茂密的灌丛，附近让阔叶林和草甸相接。",
    "SHW045": "在草甸上留些石堆或枯木，草坡的一边可以接到淡水浅水。",
    "SHW046": "挖一片淡水浅水，岸边保留连片草甸，让它能从水里爬上草坡。",
    "SHW047": "把水稻田和淡水浅水连在一起，沿田边保留湿润的草丛。"
};
  const journalHabitats={
  "SHW001": "草甸与灌丛交接的地方，灌木下积着厚厚的落叶。",
  "SHW002": "草甸边的密灌丛，石堆或倒下的枯木能藏身。",
  "SHW003": "远离屋舍的连片阔叶林，林缘有灌丛和开阔草甸。",
  "SHW004": "旱作农田旁的灌丛，田埂外还有一片草甸。",
  "SHW005": "远离屋舍的阔叶林或混交林，林下散落着枯木。",
  "SHW006": "东方大苇莺已经在手册留名的芦苇荡，浅水边有树林。",
  "SHW007": "安静的淡水浅滩，泥岸从水草间延伸到草甸。",
  "SHW008": "潮水漫过的开阔泥滩，潮汐水与滩面交错。",
  "SHW009": "远离人家的潮间泥滩，退潮后露出大片软泥。",
  "SHW010": "阔叶林里既有带树洞的老树，也有朽坏的枯木。",
  "SHW011": "远离人家的阔叶林或混交林，林缘有花草，林下有枯木。",
  "SHW012": "清静的阔叶林或混交林，林下灌丛茂密，偶见枯木。",
  "SHW013": "屋旁草甸上的浓密灌丛，间杂老树或枯木。",
  "SHW014": "村边的阔叶林或混交林，向阳的林缘长着浆果灌丛。",
  "SHW015": "阔叶林或混交林与草甸、农田相接的村郊。",
  "SHW016": "屋旁的阔叶林或混交林，灌丛上方有带树洞的老树。",
  "SHW017": "远离屋舍的淡水浅滩，水边长着连片芦苇。",
  "SHW018": "紧邻淡水浅滩的屋宇，屋前是开阔的草甸或农田。",
  "SHW019": "淡水浅滩边的村舍，周围有成片草甸或农田。",
  "SHW020": "村边的阔叶林或竹林，林下有浓密的浆果灌丛。",
  "SHW021": "草甸或田地旁的林缘，老树洞或屋宇都能安家。",
  "SHW022": "清静的阔叶林边，草甸旁的灌丛下积着厚厚的落叶。",
  "SHW023": "村旁阔叶林或混交林与草甸交界处，灌木下落叶丰富。",
  "SHW024": "远离屋舍的溪畔阔叶林，林下灌丛间铺满落叶。",
  "SHW025": "近水的林间草甸，浆果灌丛底下积满了落叶。",
  "SHW026": "草甸旁的旧墙，夜灯照得到墙缝，墙脚有花草。",
  "SHW027": "屋边灌丛掩映的墙面，墙缝附近有夜灯引来飞虫。",
  "SHW028": "草甸紧挨着灌丛，野花在草丛间成片开放。",
  "SHW029": "草甸边的石堆，石隙里积着落叶，附近有花草。",
  "SHW030": "草甸旁的灌丛或林下，石堆或枯木间散落着树叶。",
  "SHW031": "静谧的阔叶林里，溪流穿过积满落叶的石堆。",
  "SHW032": "溪边草甸上的石堆，附近有灌丛和枯木。",
  "SHW033": "安静的阔叶林里，厚厚的落叶盖住了林下的石堆。",
  "SHW034": "清静的淡水浅滩，岸边是草甸或水稻田，附近有灌丛。",
  "SHW035": "静水中的淡水浅滩，泥岸旁长着茂密的水生植物。",
  "SHW036": "阔叶林间的溪流，岸边石堆间夹着泥土和落叶。",
  "SHW037": "草甸与灌丛相接的地方，草间有可供躲藏的石堆。",
  "SHW038": "连片阔叶林里的枯木，林下有灌丛，附近有溪流或浅水。",
  "SHW039": "开阔的草甸一直延伸到旱作农田，田边散落着石块。",
  "SHW040": "清静的阔叶林与草甸交界处，林里有带树洞的老树。",
  "SHW041": "草甸旁灌丛里的石堆，石头底下积着落叶。",
  "SHW042": "安静的淡水浅滩，泥岸旁是水稻田或草甸。",
  "SHW043": "紧靠淡水浅滩的旱作农田，田边长着青草。",
  "SHW044": "草甸旁的浓密灌丛，灌木下有落叶，向阳处开着野花。",
  "SHW045": "淡水浅滩旁的草甸，草丛间有石堆或枯木。",
  "SHW046": "淡水浅滩与草甸相接的地方，岸边有花草和落叶。",
  "SHW047": "清静的水稻田紧挨淡水浅滩，田边长着芦苇。"
};
  function journalNotes(sp){
    const profile=window.ISLAND_PROFILES[sp.id];
    const fact=(k,v)=>v?`<dt>${k}</dt><dd>${esc(v)}</dd>`:'';
    const habitat=habitatOf.get(sp.id)||'岛上';
    if(state.everHosted.has(sp.id)){
      return {
        before: fact('栖息档案 · '+habitat,isAway(sp.id)?'暂别岛上':'已入住')+fact('吸引指南',journalHabitats[sp.id])+fact('出没天气',world.weathersFor(sp.id).map(weatherName).join('、')),
        after: fact('学名',sp.latin)+fact('生境与习性',profile.habitat||sp.evidence)+fact('辨认特征',profile.bodyFeatures)+fact('食性',profile.diet)
      };
    }
    return {
      before: fact('生境 · '+habitat,sp.biome)+'<dt class="attract">吸引指南</dt><dd>'+esc(journalHabitats[sp.id])+'</dd>',
      after: fact('学名',sp.latin)
    };
  }
  let artBatch;
  function renderJournalGrid(){
    cancelAnimationFrame(artBatch);
    const pending=[];
    const grid=$('journal-cards');grid.replaceChildren();
    const list=pages[page].map(n=>SPECIES[n-1]).sort((a,b)=>Number(state.everHosted.has(b.id))-Number(state.everHosted.has(a.id)));
    grid.scrollTop=0;
    for(const sp of list){
      const card=document.createElement('button');
      card.className='journal-card';card.dataset.id=sp.id;card.title=sp.name;
      card.setAttribute('aria-label',sp.name+'，难度'+(sp.stars)+'星');
      card.dataset.found=state.everHosted.has(sp.id);
      card.innerHTML='<span class="journal-art"></span>';
      const found=state.everHosted.has(sp.id);
      const draw=()=>card.firstChild.append(sketch(sp,found));
      if(journalArt.has(sp.id+':'+found))draw();else pending.push(draw);
      const label=document.createElement('small');label.textContent=sp.name;card.append(label);
      card.onclick=()=>{showJournalDetail(sp.id);if(innerWidth<=680)document.querySelector('.journal-detail').scrollIntoView()};
      grid.append(card);
    }
    showJournalDetail(list.find(sp=>sp.id===selectedRecord)?.id||list[0].id);
    function fill(){
      const start=performance.now();
      while(pending.length&&performance.now()-start<7)pending.shift()();
      if(pending.length)artBatch=requestAnimationFrame(fill);
    }
    if(pending.length)artBatch=requestAnimationFrame(fill);
  }
  window.bindAnimalJump=function(button,id){
    const available=()=>{
      const m=world?.getSceneRefs().animals.get(id);
      return m && !m.userData.noWall && m.userData.mode!=='away';
    };
    button.disabled=!available();
    button.textContent=button.disabled?'暂不在场':'到场景观测 ↗';
    button.onclick=()=>{
      if(!available()){window.bindAnimalJump(button,id);return;}
      for(const key of ['wildlife-atlas','field-journal','caretaker-wall']){
        const dialog=$(key);
        if(dialog?.open)dialog.close();
      }
      if(world.indoors)world.exitRoom();
      disarm();
      if(paused)setPaused(false);
      if(!world.observe(id))return;
      syncView();
      $('view-btn').classList.add('on');
      updateHintText();
    };
  };
  function showJournalDetail(id){
    selectedRecord=id;
    window.bindAnimalJump($('journal-jump'),id);
    const sp=SPECIES_BY_ID.get(id);
    for(const c of $('journal-cards').children)c.setAttribute('aria-pressed',c.dataset.id===id);
    const art=document.createElement('span');art.className='journal-art';art.append(sketch(sp,state.everHosted.has(id)));
    document.querySelector('.journal-detail').dataset.found=state.everHosted.has(id);
    $('journal-detail-art').replaceChildren(art);
    $('journal-detail-name').textContent=sp.name;
    $('journal-detail-status').hidden=false; $('journal-detail-status').textContent=speciesStatus(sp).text+' · 上海观测 '+sp.observations+' 条';
    $('journal-read-archive').hidden=false;
    const notes=journalNotes(sp);
    $('journal-detail-facts').innerHTML=notes.before;
    $('journal-detail-facts-after').innerHTML=notes.after;
    renderJournalBehaviors(id);
    document.querySelector('.journal-detail').scrollTop=0;
  }
  let journalAnimToken=0;
  function reducedJournalMotion(){
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function playJournalBook(dialog){
    const intro=$('journal-book-intro');
    if(!intro)return;
    const token=++journalAnimToken;
    intro.hidden=false;
    const timeline={duration:Math.round(650+dialog.clientWidth*.32),fill:'both',easing:'linear'};
    // Unfold the live spread from its spine. No intermediate bitmap.
    dialog.style.setProperty("--depth",dialog.clientWidth*1.5+"px");
    const opening=dialog.animate([
      {clipPath:'inset(0 49.98% round 14px)',opacity:0},
      {clipPath:'inset(0 48% round 14px)',opacity:1,offset:.14,easing:'cubic-bezier(.35,.04,.19,1)'},
      {clipPath:'inset(-3% -7% round 16px)',opacity:1}
    ],timeline);
    const bend=[...dialog.children].filter(el=>el!==intro&&!el.matches('.bookmarks')).map(el=>el.animate([
      {transform:'perspective(var(--depth)) rotateY(-8deg) scaleX(.94)',filter:'brightness(.88)'},
      {transform:'perspective(var(--depth)) rotateY(-8deg) scaleX(.94)',filter:'brightness(.88)',offset:.32},
      {transform:'perspective(var(--depth)) rotateY(5deg) scaleX(.97)',filter:'brightness(.95)',offset:.64,easing:'ease-out'},
      {transform:'perspective(var(--depth)) rotateY(0deg) scaleX(1)',filter:'brightness(1)'}
    ],timeline));
    const shadow=intro.animate([{opacity:.92},{opacity:.68,offset:.54},{opacity:0}],timeline);
    opening.finished.then(()=>{
      if(token===journalAnimToken){intro.hidden=true;dialog.classList.remove('journal-arriving')}
      for(const anim of [opening,shadow,...bend])anim.cancel();
    },()=>{});

  }
  function closeJournal(){
    const dialog=$('field-journal');
    if(!dialog?.open||dialog.classList.contains('journal-closing'))return;
    window.islandSound('bookClose');
    if(reducedJournalMotion()){dialog.close();return;}
    dialog.classList.add('journal-closing');
    const anim=dialog.animate([
      {opacity:1,transform:'perspective(900px) rotateY(0deg) scale(1)'},
      {opacity:0,transform:'perspective(900px) rotateY(7deg) scale(.95)'}
    ],{duration:230,easing:'cubic-bezier(.4,0,.7,.2)',fill:'forwards'});
    anim.finished.catch(()=>{}).then(()=>{
      if(dialog.open&&dialog.classList.contains('journal-closing'))dialog.close();
    });
  }
  function openJournal(id,animate=true){
    giftSummary();Wardrobe.portrait($("player-face"));
    if(id){page=pages.findIndex(a=>a.includes(Number(id.slice(3))));selectedRecord=id}
    buildJournalFilters();renderJournalGrid();
    $('journal-back-to-cards').onclick=()=>document.querySelector('.journal-collection').scrollIntoView();
    const dialog=$('field-journal');
    if(dialog.open)return;
    journalAnimToken++;
    dialog.classList.remove('journal-closing');
    const animateBook=animate&&!reducedJournalMotion()&&document.visibilityState!=='hidden';
    if(animateBook)dialog.classList.add('journal-arriving');
    window.islandSound('book');
    dialog.showModal();
    if(animateBook)playJournalBook(dialog);
  }
  // ---------- cabin ----------
  // Clicking the cabin on the island opens its info panel instead of jumping
  // the player indoors. Entering the room stays an explicit panel action.
  function openCabinDialog() {
    if (world.indoors) return;
    closeLyraDialogue();
    updateCabin();
    setCabinTab('guide');
    const dialog = $('cabin-dialog');
    if (!dialog.open) dialog.showModal();
  }
  function enterHouse() {
    if(world.indoors || enteringHouse)return;
    enteringHouse=true;
    $('map-frame').classList.remove('large');
    if($('lyra-chat').open)$('lyra-chat').close();
    $('cabin-dialog').close();
    world.openDoor();
    setTimeout(()=>{
      enteringHouse=false;
      world.enterRoom();
    },390);
  }
  let enteringHouse=false;
  function setCabinTab(tab) {
    document.querySelectorAll('.cabin-tabs button').forEach(b => {
      const on = b.dataset.cabinTab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.cabin-panel').forEach(p => p.hidden = p.dataset.cabinPanel !== tab);
  }

  // ---------- history ----------
  function snapshot() {
    return {
      size: state.size,
      activeSize: state.activeSize,
      substrate: state.substrate.slice(), owners: state.owners.slice(), grid: state.grid.slice(),
      touched: state.touched.slice(), plantKinds: state.plantKinds.slice(),
      stackShrub: state.stackShrub.slice(), stackGround: state.stackGround.slice(),

    };
  }

  function pushHistory(snap) {
    if (!snap) return;
    state.history.push(snap);
    if (state.history.length > 24) state.history.shift();
    updateHeader();
  }

  function restoreSnapshot(snap) {
    state.size = MAP_SIZE;
    state.activeSize = snap.activeSize || START_SIZE;
    state.substrate = snap.substrate.slice(); state.owners = snap.owners.slice(); state.grid = snap.grid.slice();
    state.touched = snap.touched.slice(); state.plantKinds = snap.plantKinds.slice();
    state.stackShrub = (snap.stackShrub || new Uint8Array(state.grid.length)).slice();
    state.stackGround = (snap.stackGround || new Uint8Array(state.grid.length)).slice();

    state.history.pop();
    state.newsId = null;
    state.capWarned = state.activeSize >= MAX_SIZE;
    $('news-card').hidden = true;
    closeNewsTimer();
    refreshWorldGrid();
    refreshUI();
    world.fitCameraSize(state.expanding ? MAX_SIZE : state.activeSize, false);
    evaluateIsland();
    setLyra('撤回了上一笔。', { force: true });
  }

  function undo() {
    if (!state.history.length) return;
    restoreSnapshot(state.history[state.history.length - 1]);
  }

  // ---------- engine / guests ----------
  const OPEN_TYPES = new Set([
    'grass', 'flower', 'dryfarm', 'paddy', 'bare', 'mud', 'mudflat', 'rock',
    'fresh', 'stream', 'tidal', 'aquatic', 'reed', 'stone', 'deadwood', 'leaf',
    'groundcover', 'saltmarsh', 'vine',
  ]);

  function cellOpenScore(cell) {
    const n = state.size;
    const x = cell % n, y = Math.floor(cell / n);
    const name = TYPE_KEYS[state.grid[cell]];
    if (OPEN_TYPES.has(name)) return 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
      if (OPEN_TYPES.has(TYPE_KEYS[state.grid[Y * n + X]])) return 1;
    }
    return 2;
  }

  function placementInfo(id) {
    return PLACEMENTS_BY_ID.get(id) || null;
  }
  function allowedPlacementTypes(sp, metrics) {
    const surface = placementInfo(sp.id)?.surface;
    const choices=sp.gates.some(g=>g.kind==='human'&&g.mode==='far')?['broadleaf','mixed']:sp.id==='SHW020'?['broadleaf','shrub','bamboo']:
      sp.id==='SHW046'?['grass','mud','bare']:sp.id==='SHW034'?['mud','grass','paddy']:
      sp.id==='SHW028'?['grass','flower']:sp.id==='SHW042'?['mud','grass']:
      surface==='water'?['fresh','stream','aquatic']:SURFACE_TYPES[surface]||[];
    const preferred = choices.filter(type => {
      const ti = IDX[type];
      return ti != null && metrics.positions[ti]?.length;
    });
    if (preferred.length||surface==='wall') return preferred;
    return (sp.coreTypes || []).filter(type => {
      const ti = IDX[type];
      return ti != null && metrics.positions[ti]?.length;
    });
  }
  function cellHasHabitatType(i, types) {
    const base = TYPE_KEYS[state.grid[i]];
    const baseType = DATA.types[base]?.scoreAs || base;
    if (types.includes(baseType)) return true;
    if (state.stackShrub[i] && types.includes('shrub')) return true;
    const ground = state.stackGround[i];
    if (!ground) return false;
    if (ground === STACK_LEAF_CODE) return types.includes('leaf');
    const plant = PLANTS_BY_CODE.get('E' + String(ground).padStart(2, '0'));
    const groundType = plant ? DATA.types[plant.type]?.scoreAs || plant.type : null;
    return !!groundType && types.includes(groundType);
  }
  function cellHabitatScore(surface, cell) {
    const n = state.size, x = cell % n, y = Math.floor(cell / n);
    const around = SURFACE_CONTEXT[surface] || [];
    if (!around.length) return 0;
    const radius = surface === 'wall' ? 3 : ['branch', 'trunk', 'litter', 'air'].includes(surface) ? 2 : 1;
    let score = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        if (around.includes(TYPE_KEYS[state.grid[Y * n + X]])) score += 1;
      }
    }
    return score;
  }
  // A feeding patch and a landing site must be near each other.
  const nearbyCover={
    SHW001:['leaf'],SHW002:['shrub'],SHW003:['shrub'],SHW004:['shrub'],
    SHW005:['deadwood'],SHW006:['reed'],SHW007:['fresh'],SHW008:['tidal'],
    SHW009:['mud'],SHW010:['deadwood'],SHW011:['flower'],SHW012:['shrub'],
    SHW013:['shrub'],SHW014:['shrub'],SHW015:['grass','dryfarm','paddy'],
    SHW016:['oldtree'],SHW017:['fresh'],SHW018:['house'],SHW019:['house'],
    SHW020:['shrub'],SHW021:['oldtree','house'],SHW022:['leaf'],SHW023:['leaf'],
    SHW024:['leaf'],SHW025:['shrub'],SHW026:['lamp'],SHW027:['lamp'],
    SHW028:['flower'],SHW029:['leaf'],SHW030:['shrub'],SHW031:['stream'],
    SHW032:['stone'],SHW033:['leaf'],SHW034:['fresh'],SHW035:['aquatic'],
    SHW036:['stone'],SHW037:['shrub'],SHW038:['deadwood'],SHW039:['dryfarm'],
    SHW040:['oldtree'],SHW041:['leaf'],SHW042:['mud'],SHW043:['dryfarm'],
    SHW044:['shrub'],SHW045:['fresh'],SHW046:['fresh'],SHW047:['paddy']
  };
  const siteCache=new Map();
  function cellsForSpecies(sp,ev,used,settled=false,inside=null){
    const types=allowedPlacementTypes(sp,ev.metrics);
    const wood=engine.quietWood(sp,ev.metrics);
    const surface=placementInfo(sp.id)?.surface;
    const cover=nearbyCover[sp.id]||[];
    const n=state.size, spacing=5;
    const key=cover.join('/');
    if(!siteCache.has(key)){
      const dist=new Uint8Array(n*n).fill(255);
      // Only distances within eight cells are relevant.
      for(const k of cover)for(const i of ev.metrics.positions[IDX[k]]||[])dist[i]=0;
      for(let i=0;i<dist.length;i++){
        if(i%n)dist[i]=Math.min(dist[i],dist[i-1]+1);
        if(i>=n)dist[i]=Math.min(dist[i],dist[i-n]+1);
      }
      for(let i=dist.length-1;i>=0;i--){
        if(i%n<n-1)dist[i]=Math.min(dist[i],dist[i+1]+1);
        if(i<dist.length-n)dist[i]=Math.min(dist[i],dist[i+n]+1);
      }
      siteCache.set(key,dist);
    }
    const distance=siteCache.get(key);
    let best=null,score=-Infinity;
    for(const [priority,type] of types.entries()){
      for(const i of ev.metrics.positions[IDX[type]]||[]){
        if(inside&&!inside(i))continue;
        if(wood&&!wood.sites[i])continue;
        if(!settled&&distance[i]>8&&surface!=='wall')continue;
        const x=i%n,y=Math.floor(i/n);
        if(Math.hypot(x-55,y-95)<4)continue;
        let gap=12;
        for(const j of used){
          gap=Math.min(gap,Math.hypot(x-j%n,y-Math.floor(j/n)));
          if(gap<spacing&&!settled)break;
        }
        if(!settled&&gap<(surface==='wall'?1:spacing))continue;
        const value=gap*2-Math.min(15,distance[i])*3-priority*2-cellOpenScore(i)*5+
          Math.min(6,cellHabitatScore(surface,i))+(hashStr(sp.id+':'+i)%100)/100;
        if(value>score){score=value;best=i}
      }
    }
    return best;
  }

  // The journal keeps every record; animals away from the island stay only in the journal.
  function ensureAnimalCells(){
    const present=residents();
    if(visit)present.add(visit.id);
    for(const id of state.animalCells.keys())if(!present.has(id))state.animalCells.delete(id);
    const used=new Set();
    for(const id of present){
      const sp=SPECIES_BY_ID.get(id);
      const prior=state.animalCells.get(id);
      const types=allowedPlacementTypes(sp,state.lastEval.metrics);
      const valid=prior!=null&&cellHasHabitatType(prior,types)&&(engine.quietWood(sp,state.lastEval.metrics)?.sites[prior]!==0);
      if(valid&&![...used].some(j=>Math.hypot(j%MAP_SIZE-prior%MAP_SIZE,Math.floor(j/MAP_SIZE)-Math.floor(prior/MAP_SIZE))<5)){
        used.add(prior);continue;
      }
      let cell=cellsForSpecies(sp,state.lastEval,used);
      if(cell==null&&prior!=null){used.add(prior);continue}
      if(cell==null&&state.everHosted.has(id))cell=cellsForSpecies(sp,state.lastEval,used,true);
      if(cell==null&&state.everHosted.has(id)){
        cell=state.grid.findIndex((t,i)=>!used.has(i)&&!WATER_TYPES.has(TYPE_KEYS[t]));
        if(cell<0)cell=Math.floor(state.size/2)*(state.size+1);
      }
      if(cell!=null){
        state.animalCells.set(id,cell);
        used.add(cell);
      }
    }
  }

  function animalList() {
    const out = [];
    if (!world) return out;
    for (const [id, cell] of state.animalCells) {
      if (!state.everHosted.has(id)&&visit?.id!==id) continue;
      if (state.absent.has(id)&&visit?.id!==id) continue;
      const x = cell % state.size;
      const y = Math.floor(cell / state.size);
      if (x < 0 || y < 0 || x >= state.size || y >= state.size) continue;
      const p = world.cellCenter(x, y);
      const surface = placementInfo(id)?.surface;
      if ((state.stackShrub[cell] || state.stackGround[cell]) && !['branch','trunk','wall','air'].includes(surface)) {
        const a = ((Math.imul(cell + 1, 2654435761) >>> 0) % 1000) / 1000 * Math.PI * 2;
        p.x += Math.cos(a) * .72;
        p.z += Math.sin(a) * .72;
      }
      out.push({
        id,
        x: p.x,
        z: p.z,
        pending: visit?.id===id,
        group: groupSize(id),
        yaw: (hashStr(id) % 360) * Math.PI / 180,
      });
    }
    return out;
  }

  function gentleAdvice(sp) {
    const r = state.lastEval?.results?.[sp.id];
    if (!r) return preferenceSummary(sp) + '。';
    if (isAway(sp.id)) return '它暂时离岛了。把住处恢复到它喜欢的样子，它会再回来。';
    if (state.everHosted.has(sp.id)) return '它已经在岛上住下啦。';
    if (visit?.id === sp.id) return visitHint(sp);
    const favorite = preferenceLabels(sp)[0] || '生境';
    if (r.total >= r.upper) return `这里对它来说有点太热闹了，少一点${favorite}，它会更自在哦~`;
    const prepared = engine.prepared.find(item => item.id === sp.id);
    const failedGate = r.gates.findIndex(gate => !gate.pass);
    if (failedGate >= 0 && prepared?.gates?.[failedGate]) {
      return gentleConditionNeed(prepared.gates[failedGate], sp);
    }
    if (r.eligible && !allowedPlacementTypes(sp, state.lastEval.metrics).length) {
      return `它喜欢${preferencePlain(sp)}，还需要一块安静的落脚处~`;
    }
    if (r.spaceBlocked) return '它想找一处离其他动物稍远的地方落脚，给它留一点空地吧~';
    if (r.eligible) return state.settings.mode==='detailed'?'它的生境已经很合心意啦，接下来就等它来访吧~':'来信会显示在左上角信封下方。';
    const details = [r.c, r.r, r.f, r.s].flatMap(group => group.details).filter(detail => !detail.pass);
    const nearest = details.filter(detail => detail.sat != null).sort((a, b) => a.sat - b.sat)[0];
    return nearest?.raw ? gentleConditionNeed(nearest.raw, sp) : preferenceSummary(sp) + '。';
  }

  function friendlyHint(text) {
    try { return window.LyraLibrary?.generalizeHint ? window.LyraLibrary.generalizeHint(text) : text; }
    catch (_) { return text; }
  }

  function hintSpeech(){
    if(!state.lastEval)return '先看看手册里的生境说明吧。';
    if(visit)return visitHint(SPECIES_BY_ID.get(visit.id));
    const chosen=testing&&!$('test-panel').hidden?SPECIES_BY_ID.get($('test-species').value):null;
    if(chosen&&!state.everHosted.has(chosen.id))return chosen.name+'喜欢什么环境？'+buildAdvice(chosen);
    const plan=taskPlan();
    return plan.title.startsWith('迎接')?'想见'+plan.title.slice(2)+'吗？'+plan.speech:plan.speech;
  }

  function askLyra() {
    showLyraLines([currentLyraHint()], { replace: true });
  }

  function closeNewsTimer() {
    if (newsTimer) { clearTimeout(newsTimer); newsTimer = null; }
  }

  function showNews(id) {
    const sp = SPECIES_BY_ID.get(id);
    if (!sp) return;
    state.newsId = id;
    $('news-photo').src = sketch(sp).toDataURL();
    $('news-name').textContent = sp.name;
    const kicker = $('news-card').querySelector('.news-copy span');
    kicker.textContent = '已收入手记：';
    $('news-card').hidden = false;
    closeNewsTimer();
    newsTimer = setTimeout(() => { $('news-card').hidden = true; }, 12000);
  }

  // Only the test island resumes a pending visit. A successful pick adds a resident.
  let visit=null, lastVisitTick=null, timeRate=1;
  let residentCheckTimer=null;
  let lastBehaviorScan=0, behaviorQuietSince=0, behaviorNextAt=0;
  const behaviorNotices=new Map();


  let glowScan=-Infinity,glowUntil=0,glowWeather='',glowIndex=0,lit=[];
  function checkBehaviorNews(now){
    const sky=state.season+':'+state.night;
    if(world&&(sky!==glowWeather||now-glowScan>=400)){
      glowScan=now;
      if(sky!==glowWeather){glowWeather=sky;glowIndex=0;glowUntil=0}
      if(now>=glowUntil){
        const pool=[];
        for(const id of state.everHosted){
          const b=world.currentBehavior(id);
          if(b?.visible&&b.type&&!state.absent.has(id)&&!observedBehaviors(id).has(b.type))pool.push(id);
        }
        lit=pool.length?pool.slice(glowIndex%pool.length,glowIndex%pool.length+2):[];
        glowIndex=pool.length?(glowIndex+lit.length)%pool.length:0;
        glowUntil=now+(lit.length?20800:900);
      }
      for(const id of state.everHosted){
        const b=lit.includes(id)&&world.currentBehavior(id);
        world.behaviorGlow(id,!!(b?.visible&&b.type&&now<glowUntil-800&&!observedBehaviors(id).has(b.type)));
      }
    }
    if(state.settings.mode==='quiet'){
      // Report the glowing animals without waiting for Lyra to leave home.
      if(paused||!world||!canVisit()||paint||now>=glowUntil-800)return;
      const lines=[];
      for(const id of lit){
        const b=world.currentBehavior(id),sp=SPECIES_BY_ID.get(id);
        if(!sp||state.absent.has(id)||!b?.visible||!b.type||observedBehaviors(id).has(b.type))continue;
        const key=id+':'+b.type;
        if(now-(behaviorNotices.get(key)??-Infinity)<600000)continue;
        behaviorNotices.set(key,now);
        lines.push(sp.name+' · '+behaviorPlace(sp)+' · '+b.type);
      }
      if(lines.length)mail('新行为\n'+lines.join('\n'),{kind:'behavior',fresh:true});
      return;
    }
    if(paused||!world||!canVisit()||visit||paint||state.expanding){ behaviorQuietSince=0; return; }
    // Wait for a genuinely quiet screen: no active visit, no open panel,
    // no Lyra line still typing/queued, and a few seconds of calm.
    const typing=!!lyraState.timer||lyraState.position<lyraState.chars.length;
    const unread=lyraState.index<lyraState.lines.length-1;
    const quiet=!typing&&!unread&&$('materials').hidden&&$('visit-mail').hidden;
    if(!quiet){ behaviorQuietSince=0; return; }
    if(!behaviorQuietSince) behaviorQuietSince=now;
    if(now-behaviorQuietSince<7000) return;
    if(now<behaviorNextAt) return;
    if(now-lastBehaviorScan<2000) return;
    lastBehaviorScan=now;
    if(state.settings.mode!=='quiet'&&!world.lyra?.isAwayFromHome?.()) return;
    const candidates=[];
    for(const id of state.everHosted){
      if(state.absent.has(id))continue;
      const info=world.currentBehavior?.(id);
      if(!info?.visible||!info.type||observedBehaviors(id).has(info.type))continue;
      const key=id+':'+info.type;
      const noticed=behaviorNotices.get(key);
      if(noticed!=null&&noticed>now-600000)continue;
      candidates.push({id,info,key});
    }
    if(!candidates.length)return;
    const pick=candidates[Math.floor(Math.random()*candidates.length)];
    const sp=SPECIES_BY_ID.get(pick.id);
    if(!sp)return;
    behaviorNotices.set(pick.key,now);
    behaviorNextAt=now+90000+Math.random()*90000;
    mail(state.settings.mode==='short'?sp.name+'在'+behaviorPlace(sp)+'有了新动静。':'新行为 · '+sp.name+'正在'+behaviorPlace(sp)+'展示「'+pick.info.type+'」',{kind:'behavior',fresh:true});
    world.markBehaviorTarget?.(pick.id, 75000);
    const where=behaviorPlace(sp);
    const behaviorLine = state.settings.mode==='short'?sp.name+'在'+where+'有了新动静，去看看它的「'+pick.info.type+'」吧。':window.LyraVoice?.behaviorWatch
      ? window.LyraVoice.behaviorWatch(lyraContext(), { id: pick.id, species: sp.name, type: pick.info.type, place: where })
      : behaviorSpeech(sp,pick.info.type,where);
    showLyraLines([behaviorLine], { replace: true });
  }
  function waitingLabel(){
    if(visit)return;
    $('visit-time').textContent='';
    if(state.settings.mode!=='detailed'){delete $('visit-mail').dataset.status;return}
    $('visit-mail').dataset.status=state.everHosted.size===SPECIES.length
      ? (state.absent.size?`47 种都已记录；还有 ${state.absent.size} 种暂别岛上，正在等它们回来。`:'47 种动物都已入住。')
      : waiting.size?'正在等信，点右上角时钟可切换 ×2 / ×5 / ×10。':'暂无符合条件的访客。看看手记里它们喜欢什么，慢慢调整生境再等来信吧。';
  }
  const waiting=new Map();
  const randomSeconds=(min,max)=>min+Math.random()*(max-min);
  function visitHint(sp){
    const cell=state.animalCells.get(sp.id);
    const x=cell%state.size,y=Math.floor(cell/state.size);
    const direction=cell==null?'':(x<68?'西':x>81?'东':'')+(y<68?'北':y>81?'南':'');
    const place=cell==null?sp.biome:((direction?direction+'侧':'中央')+'的'+materialLabel(TYPE_KEYS[state.grid[cell]]));
    const above=placementInfo(sp.id)?.surface==='branch';
    const again=visit?.revisit&&state.everHosted.has(sp.id);
    const returning=!!visit?.returning;
    if(state.settings.mode==='short')return sp.name+(returning?'回来了。':again?'带着同伴来了。':'来访了。')+'去岛上'+place+'附近看看吧。';
    return sp.name+(again?'又带着同伴来看你啦。':returning?'回来啦。':'来访了。')+'去岛上'+place+'附近，'+(above?'抬头看树冠下伸出的枝条。':'留意发光的身影。')+(again?'点中它，族群会变得更热闹~':returning?'点中它就能回到岛上~':'点中它就能入住。');
  }
  function behaviorPlace(sp){
    const cell=state.animalCells.get(sp.id);
    if(cell==null)return (sp.biome||'岛')+'一带';
    const x=cell%state.size,y=Math.floor(cell/state.size);
    const direction=(x<68?'西':x>81?'东':'')+(y<68?'北':y>81?'南':'');
    const label=materialLabel(TYPE_KEYS[state.grid[cell]])||sp.biome||'生境';
    let where=(direction?'岛'+direction+'侧':'岛中央')+'的'+label;
    const surface=placementInfo(sp.id)?.surface;
    if(surface==='branch')where+='树冠附近';
    else if(surface==='air')where+='上空';
    else if(surface==='wall'||surface==='trunk')where+='一带';
    else where+='附近';
    return where;
  }
  function behaviorSpeech(sp,type,where){
    const subject=groupSize(sp.id)>1?'它们':'它';
    const lines=[
      `我看到${sp.name}在${where}，好像正在${type}，你快来看~~`,
      `${subject}好像在${where}，正在${type}呢，像是个新行为，要不要来看看？`,
      `欸，${where}传来${sp.name}的新动静，好像在${type}，快来看~~`,
      `${sp.name}好像跑到${where}去了，正在${type}，我看到新行为啦，你快来~~`,
      `刚才路过${where}，${sp.name}好像正在${type}，好像是个新行为，你去看看？`,
    ];
    return lines[Math.floor(Math.random()*lines.length)];
  }
  let letterTimer;
  function dismissLetter(){
    clearTimeout(letterTimer);
    const note=$('letter-preview');note.hidden=true;note.replaceChildren();
  }
  function relativeLetterAge(at){
    const seconds=Math.max(0,Math.floor((Date.now()-(Number(at)||Date.now()))/1000));
    if(seconds<10)return '刚刚';
    if(seconds<60)return seconds+'秒前';
    const minutes=Math.floor(seconds/60);
    if(minutes<60)return minutes+'分钟前';
    const hours=Math.floor(minutes/60);
    if(hours<24)return hours+'小时前';
    return Math.floor(hours/24)+'天前';
  }
  function updateVisitBadge(){
    const box=$('visit-mail'),dot=$('visit-dot'),age=$('visit-age'),button=$('visit-button');
    if(!box||!dot)return;
    const lines=[...box.children].filter(line=>line.dataset&&line.dataset.at);
    for(const line of lines){
      const stamp=line.querySelector('.letter-age');
      if(stamp)stamp.textContent=relativeLetterAge(line.dataset.at);
    }
    const unread=lines.filter(line=>line.dataset.unread);
    dot.hidden=unread.length===0;
    if(age){
      if(unread.length){
        const newest=Math.max(...unread.map(line=>Number(line.dataset.at)||0));
        age.textContent=relativeLetterAge(newest);
        age.hidden=false;
        age.title='最新未读来信 · '+age.textContent;
      }else{
        age.hidden=true;age.textContent='';age.removeAttribute('title');
      }
    }
    if(button)button.setAttribute('aria-label',unread.length?'动物来访信箱，'+unread.length+' 封未读，最新一封'+relativeLetterAge(Math.max(...unread.map(line=>Number(line.dataset.at)||0))):'动物来访信箱');
  }
  function createLetterLine(letter){
    const line=document.createElement('div');
    line.textContent=letter.text;
    line.dataset.at=String(letter.at);
    line.dataset.kind=letter.kind;
    if(letter.unread)line.dataset.unread='1';
    const stamp=document.createElement('small');
    stamp.className='letter-age';
    stamp.textContent=relativeLetterAge(letter.at);
    line.append(stamp);
    return line;
  }
  function renderLetters(){
    const box=$('visit-mail');
    if(!box)return;
    box.replaceChildren(...state.letters.slice(0,40).map(createLetterLine));
    updateVisitBadge();
  }
  function markLettersRead(){
    const box=$('visit-mail');
    if(!box)return;
    for(const letter of state.letters)letter.unread=false;
    for(const line of box.children)if(line.dataset.unread)delete line.dataset.unread;
    updateVisitBadge();
    saveIsland();
  }
  function mail(text,{kind='notice',fresh=false}={}){
    const box=$('visit-mail'),at=Date.now();
    const entry={text,at,kind,unread:box.hidden};
    state.letters.unshift(entry);
    if(state.letters.length>40)state.letters.length=40;
    const line=createLetterLine(entry);
    box.prepend(line);
    if(box.children.length>40)box.lastChild.remove();
    box.scrollTop=0;
    updateVisitBadge();
    saveIsland();
    if(!box.hidden)return;
    if(!fresh||!['visit','behavior'].includes(kind))return;
    const note=$('letter-preview');
    clearTimeout(letterTimer);
    if(note.hidden)note.replaceChildren();
    note.prepend(line.cloneNode(true));
    while(note.children.length>3)note.lastChild.remove();
    note.hidden=false;note.scrollTop=0;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)note.animate([{opacity:0,transform:'translateY(-7px) scale(.96)'},{opacity:1,transform:'none'}],{duration:210});
    letterTimer=setTimeout(dismissLetter,Math.min(18000,5800+note.textContent.length*90));
  }
  function clockLabel(){
    const n=Math.ceil(visit?.left||0);
    $('visit-time').textContent=n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'';
  }
  function scheduleResidentCheck(delay=4500){
    if(residentCheckTimer!==null)return;
    const wait=Math.max(500,Math.round(delay/Math.max(1,timeRate)));
    residentCheckTimer=setTimeout(()=>{
      residentCheckTimer=null;
      if(paused){scheduleResidentCheck(1200);return;}
      if(paint){scheduleResidentCheck(2500);return;}
      evaluateIsland();
    },wait);
  }
  function evaluateIsland({initial=false}={}){
    if(residentCheckTimer!==null){clearTimeout(residentCheckTimer);residentCheckTimer=null}
    if(initial){
      visit=null; waiting.clear(); clockLabel();
      $('visit-button').setAttribute('aria-expanded','false');
      
      $('visit-mail').hidden=true;dismissLetter();renderLetters();
      if(restoredVisit){
        const {id,cell,left,revisit,returning}=restoredVisit;
        restoredVisit=null;
        visit={id,left,revisit:!!revisit,returning:!!returning};
        state.animalCells.set(id,cell);
        delete $('visit-mail').dataset.status;
        const guest=SPECIES_BY_ID.get(id);
        if(!state.letters.some(letter=>letter.kind==='visit'&&letter.unread))
          mail('访客还在等你 · '+visitHint(guest),{kind:'visit'});
        clockLabel();
      }
    }
    let ev=state.lastEval=engine.evaluateAll(state.grid,state.size,residents(),layerEvalArrays());
    const leaving=[];
    // Keep the old maintenance-line behaviour: an essential gate failure or a
    // score ten points below the admission line must persist for three checks.
    for(const id of state.everHosted){
      if(state.absent.has(id))continue;
      const r=ev.results[id];
      if(!r)continue;
      if(!r.gatePass||r.total<r.threshold-10){
        if(paint)continue;
        const strikes=Math.min(3,(Number(state.lowStrikes[id])||0)+1);
        if(strikes>=3){
          leaving.push(id);
          state.absent.add(id);
          state.animalCells.delete(id);
          delete state.lowStrikes[id];
          waiting.delete(id);
          if(visit?.id===id){visit=null;clockLabel()}
        }else{
          state.lowStrikes[id]=strikes;
        }
      }else delete state.lowStrikes[id];
    }
    if(leaving.length){
      ev=engine.evaluateAll(state.grid,state.size,residents(),layerEvalArrays());
      const names=leaving.map(id=>SPECIES_BY_ID.get(id)?.name).filter(Boolean);
      const shown=names.slice(0,3).join('、')+(names.length>3?'等':'');
      if(shown){
        pushLog('leave',shown+'暂别了小岛');
        mail(`${shown}的住处不再合适，暂别了小岛。手记里还留着${names.length>1?'它们':'它'}。`);
        showToast(`${shown}暂别了小岛，手记仍保留。`,4200);
      }
    }
    state.lastEval=ev;
    if(Object.keys(state.lowStrikes).length)scheduleResidentCheck();
    siteCache.clear();
    ensureAnimalCells();
    const used=new Set(state.animalCells.values());
    const pool=SPECIES.filter(sp=>{
      const r=ev.results[sp.id];
      if(!r.eligible)return false;
      if(state.everHosted.has(sp.id)){
        if(!state.absent.has(sp.id))return !visit&&socialCanGrow(sp.id);
        r.spaceBlocked=visit?.id!==sp.id&&cellsForSpecies(sp,ev,used)==null;
        return !r.spaceBlocked;
      }
      r.spaceBlocked=visit?.id!==sp.id&&cellsForSpecies(sp,ev,used)==null;
      return !r.spaceBlocked;
    });
    for(const id of waiting.keys())if(!pool.some(sp=>sp.id===id))waiting.delete(id);
    if(!visit)for(const sp of pool){
      const returning=state.absent.has(sp.id);
      if(!waiting.has(sp.id))waiting.set(sp.id,{left:null,revisit:state.everHosted.has(sp.id)&&!returning,returning});
    }

    waitingLabel();
    renderBuildGuide();
    updateHeader(); updateCabin();
    if(world)world.syncAnimals(animalList());
    syncAtlasDiscoveries();
    saveIsland();
  }
  function canVisit(){
    return world&&!startupGate&&!introActive&&!document.hidden&&!world.indoors&&!modalDialogOpen();
  }
  function tickVisits(){
    if(paused)return;
    const now=performance.now();
    const dt=lastVisitTick===null?0:(now-lastVisitTick)/1000;
    lastVisitTick=canVisit()?now:null;
    if(lastVisitTick===null)return;
    if(visit){
      visit.left-=dt*timeRate;
      if(visit.left<=0){
        const leaving=SPECIES_BY_ID.get(visit.id);
        mail(visit.revisit?leaving.name+'这次没带来新同伴，改天再等等它':leaving.name+'已经离开');
        if(!state.everHosted.has(visit.id)||state.absent.has(visit.id))state.animalCells.delete(visit.id);
        visit=null;
        evaluateIsland();
      }
      clockLabel();
      return;
    }
    if(paint)return;
    const fresh=[], ready=[];
    for(const [id,w] of waiting){
      if(w.left===null)fresh.push(id);
      else if((w.left-=dt*timeRate)<=0)ready.push(id);
    }
    if(fresh.length){
      const delay=state.everHosted.size?randomSeconds(12,25):randomSeconds(6,12);
      for(const id of fresh){
        const entry=waiting.get(id);
        entry.left=entry.revisit?randomSeconds(90,170):delay;
      }
      const freshNew=fresh.filter(id=>!waiting.get(id).revisit);
      if(freshNew.length){
        const message='已满足'+shortNames(freshNew,4)+'的生存条件，正在等待'+(freshNew.length>1?'它们':'它')+'来访。';
        if(state.settings.mode==='detailed')showLyraLines([message],{replace:true});
      }
    }

    if(!ready.length)return;
    evaluateIsland();
    const ids=ready.filter(id=>waiting.has(id));
    if(!ids.length)return;
    const newIds=ids.filter(id=>!state.everHosted.has(id));
    const returnIds=ids.filter(id=>isAway(id));
    const againIds=ids.filter(id=>state.everHosted.has(id)&&!state.absent.has(id));
    const freshIds=newIds.concat(returnIds);
    const pickFrom=freshIds.length&&againIds.length
      ? (Math.random()<.75?freshIds:againIds)
      : (freshIds.length?freshIds:againIds.length?againIds:ids);
    const id=pickFrom[Math.floor(Math.random()*pickFrom.length)];
    const returning=isAway(id);
    const revisit=state.everHosted.has(id)&&!returning;
    visit={id,left:state.everHosted.size?randomSeconds(90,180):180,revisit,returning};
    ensureAnimalCells();
    if(!state.animalCells.has(id)){visit=null;waiting.delete(id);return}
    waiting.clear();
    world.syncAnimals(animalList());
    const sp=SPECIES_BY_ID.get(id);
    delete $('visit-mail').dataset.status;
    mail('访客来信 · '+visitHint(sp),{kind:'visit',fresh:true});
    if(testing)saveIsland();
    clockLabel(); updateCabin();
    const arrivalLine = state.settings.mode==='short'?visitHint(sp):window.LyraVoice?.arrival ? window.LyraVoice.arrival(lyraContext(), sp) : visitHint(sp);
    showLyraLines([arrivalLine],{replace:true});
    renderBuildGuide();
  }
  let pendingTap,lastPosition;
  function previousStand(){
    const pos=Wardrobe.stand()||lastPosition;
    if(!pos)return null;
    const cell=v=>Math.floor(v/world.cell+state.size/2);
    return world.canWalk(cell(pos.x),cell(pos.z))?{...pos}:null;
  }
  function clearTap(){
    clearTimeout(pendingTap?.timer);pendingTap=null;
  }
  function syncView(){
    $('view-btn').hidden=true; $('follow-btn').hidden=world.walking;
    $('map-frame').hidden=false;
    updateHintText();
  }
  function constructionView(){
    if(world.indoors){showToast('请先走出木屋');return false}
    world.cancelGuide();
    if(world.walking)leaveWalk();
    return true;
  }
  function enterView(follow){
    if(!world.walking)disarm();
    clearTap();
    world.cancelGuide();
    if(follow&&document.pointerLockElement)document.exitPointerLock();
    if(!world.walking){
      const start=previousStand();
      if(!world.toggleWalking(true,start))return false;
    }
    world.follow(follow);syncView();return true;
  }
  function mapTap(e,second){
    const cell=world.pickCell(e.clientX,e.clientY);
    const px=e.clientX,py=e.clientY;
    clearTap();
    if(photo)return framePhoto(cell);
    if(world.indoors){
      if(world.hitsWallMap(px,py))window.openObservationIsland?.();
      else if(world.hitsShelf(px,py))window.openArchiveShelf();
      else if(world.pickLyra(px,py))talkToLyra();
      return;
    }
    if(world.following&&!second){
      const id=world.pickAnimal(px,py);
      if(id)return observeVisitor(id);
      if(world.pickLyra(px,py))return talkToLyra();
      if(world.pickCabin(px,py))return openCabinDialog();
    }
    if(second){
      const goal=second.cell||cell;
      if(!goal||!world.canWalk(goal.x,goal.y))return showToast('引路需要一处可行走的陆地');

      if(!world.following&&!enterView(true))return showToast('没有可用的起点');
      if(!world.navigate(goal.x,goal.y)){
        if(!world.following)leaveWalk();
        return showToast('找不到通路，请双击附近的空地');
      }
      $('guide-status').hidden=false;
      $('guide-status').textContent='引路中 · 还剩 '+Math.ceil(world.guideDistance)+' 米';
      $('guide-status').title='点击或按 WASD 停止引路';
      return;
    }
    // Only Lyra responds to single taps in empty-hand map mode.
    const tap={x:px,y:py,cell,time:e.timeStamp};
    pendingTap=tap;
    tap.timer=setTimeout(()=>{
      if(pendingTap!==tap)return;
      clearTap();
      if(world.walking||!emptyHand||state.clearing||state.expanding||!canVisit()||paused||orbit)return;
      if(world.pickLyra(px,py))return talkToLyra();
      if(world.pickAnimal(px,py))showToast('切到主视角，点击动物收集');
    },580);
  }
  const fieldMarks=`背部密生棕白相间的硬刺，吻部尖长
体形细长，毛色黄褐，尾毛蓬松
体形粗壮，面部有黑白相间的纵纹
耳长而直立，背毛棕褐，腹毛较浅
尾长，腹部白色，具深色横斑
上体多青灰色，胸腹具细密横斑
嘴长而直，尾端黑色，腰部白色
嘴短直，繁殖羽的脸和喉呈栗红色
嘴端微下弯，繁殖羽腹部有大片黑斑
肩部有大片白斑，尾下覆羽鲜红
体羽以黄色为主，黑色贯眼纹延伸至后枕
头部具羽冠，成年雄鸟中央尾羽特长
背部棕褐，黑色贯眼纹宽，嘴端有钩
头顶黑色，翼和长尾呈蓝灰色
肩腹白色，黑色长尾泛蓝绿色金属光泽
头部黑色，颊白，胸腹中央有黑色纵带
体羽以褐色为主，眉纹浅，嘴较长而粗
额及喉部栗红，尾羽深叉，上体蓝黑
腰部棕红，尾羽深叉，腹部具细纵纹
眼后至后枕白色，背部橄榄绿色
嘴基上方有直立羽冠，翼具白斑
黄褐色羽毛边缘有黑色新月形斑纹
成年雄鸟通体黑色，嘴和眼圈橙黄
腹部白色，两胁橙棕色
眉纹浅色，胸腹有明显暗色斑纹
体色灰褐，趾端膨大，具攀附结构
背部散布突起的疣鳞，趾端膨大
身体细长，背鳞具棱，尾长超过头体长
鳞片光滑有光泽，体侧具深色纵带
幼体背部具浅色纵线，尾部鲜蓝
体形较小，鳞片光滑，四肢较短
体形细长，鳞片光滑，体侧具深色纵纹
头颈分界不明显，尾部短钝
颈背具颈槽及黑色斑块，常有橙红色斑
背部有深色横斑，斑间常显红色
背部颜色较暗，体侧可见浅色斑纹
背部深色斑块呈两行纵向排列
头顶黑纹常呈王字形，体背有网状纹
体背灰褐，具浅色纵条纹
眼后黑色条纹向后延伸，尾部具纵纹
背部黑褐，具多条红色横斑
头背有深色箭形斑，体背前段有斑列
体形修长，背部呈乌褐色，尾细长
背部鲜绿，腹部黄白色，头形狭长
头呈三角形，背有交错暗斑，尾短
背部布满疣粒，眼后有显著耳后腺
背部多呈绿色，趾端具吸盘`.split('\n');
  const fieldActions={
    "spring:day":{17:"抓握芦苇秆，仰头鸣唱求偶",35:"在浅滩露出头颈，晒背调节体温",4:"伏在草丛中，竖起双耳警戒",19:"衔取湿泥，在屋檐下修补巢穴",28:"四肢展开，攀附在倾斜的草茎上",12:"停在枝头，舒展长尾羽求偶",23:"在地面跳行，用喙翻动落叶寻找蚯蚓"},
    "spring:night":{46:"雄蟾以前肢抱住雌蟾，进行繁殖抱对",1:"结束冬眠后，贴近地表搜寻食物",26:"贴附墙面，伺机捕捉昆虫",3:"从洞口探出身体，嗅探周围气味"},
    "springRain:day":{34:"隐伏于田埂草丛中，弯曲颈部抬头",36:"盘在溪边石块上避雨",29:"从潮湿的石缝中探出上半身",25:"在积水中振翅洗浴"},
    "springRain:night":{47:"抓握芦苇叶，鼓起鸣囊鸣叫",42:"在泥岸草丛中游走",2:"压低身体，沿灌丛根部潜行",33:"藏在潮湿的腐叶层下"},
    "summer:day":{7:"涉入浅水，以长喙探取底栖动物",35:"左右摆动躯干，在水面游动",13:"停在枯枝顶端，摆动尾羽四处张望",18:"在空中滑翔转向，追捕飞虫",5:"停栖枝头，身体前倾鸣叫",14:"在树冠间跳跃，长尾上下摆动",40:"身体缠绕树干，头部向前探伸",38:"在枯木旁盘曲身体，抬头警戒",44:"缠绕在细枝上休息",47:"贴伏在叶片背面避光"},
    "summer:night":{46:"蹲伏在池塘边，张口捕食",1:"在草丛间穿行觅食",21:"收拢双翼，与同伴聚集夜栖",27:"贴伏在路灯旁的墙面上",37:"贴地蜿蜒穿过落叶层，巡查猎物",47:"在叶面守候，伺机前扑捕虫"},
    "autumn:day":{8:"沿浅水边缘快步行走，啄食甲壳类",9:"单腿站立，头埋入背羽中休息",4:"蹲坐在草地上，咀嚼草籽和嫩叶",10:"以尾羽支撑身体，用喙凿击树干",16:"倒挂在细枝上，啄取树皮缝隙中的虫卵",22:"用喙翻动落叶，搜寻昆虫"},
    "autumn:night":{9:"缩颈夜栖，将喙藏入翼下",41:"沿石堆和墙根游走觅食",26:"贴附墙面，缓慢接近猎物",3:"在落叶层中翻找果实和昆虫"},
    "autumnRain:day":{17:"停栖在芦苇丛中避雨",30:"隐匿在石缝中，仅探出头部",23:"在积水中抖动双翼，清洗羽毛",24:"在落叶层中静立，蓬起羽毛",43:"在湿润的落叶间快速游走巡猎"},
    "autumnRain:night":{7:"在暗处涉水，以长喙探入泥中觅食",1:"拱开湿土，搜寻蜗牛和蚯蚓",2:"压低身体，快速穿过水洼",45:"盘伏不动，等待猎物靠近"},
    "winterSnow:day":{4:"后肢蹬地，在积雪上跳跃前进",16:"倒挂在雪枝上啄食浆果",15:"衔取枝条，在树杈上搭建圆顶巢",24:"在雪地上静立，蓬起羽毛保温"},
    "winterSnow:night":{1:"蜷成球状，在隐蔽处冬眠",2:"贴近雪面快速潜行",3:"在洞口探出身体，冬季活动减少"},
    "winterSun:day":{7:"在潮间带集群越冬，收喙停歇",13:"在向阳枯枝上蓬起羽毛晒太阳",10:"以喙凿击树干，寻找越冬虫蛹",25:"在枯草与落叶间跳行，寻找干果",9:"在浅水边探食，间歇停步理羽"},
    "winterSun:night":{42:"在泥岸深处盘曲身体越冬",41:"在石缝深处缠绕聚集冬眠",27:"贴伏在墙体缝隙中休眠",45:"在枯木下的深洞中盘伏越冬"}
  };
  function observeVisitor(id){
    if(!world.following)return showToast('请切到主视角收集动物');
    if(!canVisit())return;
    if(world.animalDistance(id)>3.6)return showToast('再靠近一些，走到动物身边再观察');
    world.cancelGuide();
    const known=state.everHosted.has(id);
    if(visit?.id===id){
      tickVisits();
      if(visit?.id!==id)return;
    }else if(!known)return;
    const sp=SPECIES_BY_ID.get(id),info=world.currentBehavior(id);
    const growing=known&&visit?.id===id&&visit.revisit&&!state.absent.has(id);
    const social=growing||(!known&&groupSize(id)>1);
    if(known&&!growing&&(!info?.visible||!info.type||observedBehaviors(id).has(info.type))){
      return finishKnown(id,info,false);
    }
    const card=$('found'), canvas=$('found-pose'), stage=$('found-stage');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const portrait=world.portrait(id,canvas,reduced,social);
    if(!portrait)return known?finishKnown(id,info,true):undefined;
    const about=fieldMarks[Number(id.slice(3))-1]||'';
    const title=$('found-title'), action=$('found-action'), text=$('found-about'), button=$('found-save');
    title.textContent='恭喜你找到了'+sp.name+'！';
    action.textContent='识别特征 · '+about+'。';
    const behavior=info?.poseText||(info?.activity==='alert'&&info.mode!=='alert'?'保持警戒，留意周围动静':
      fieldActions[info?.preset+':'+info?.light]?.[Number(id.slice(3))]||info?.type||'在原地停留');
    text.textContent='当前行为 · '+behavior+'。';
    if(!state.everHosted.has(id)){
      const next=Wardrobe.reward([...Array.from(state.everHosted,k=>SPECIES_BY_ID.get(k)).filter(Boolean),sp],true).find(g=>g.id===id);
      if(next){
        text.textContent+='  '+next.text+'，去装扮书签领取。';
        const revealGift=setTimeout(()=>{if(card.open)window.islandSound('buy')},reduced?250:1860);
        card.addEventListener('close',()=>clearTimeout(revealGift),{once:true});
      }
    }
    button.textContent=known?'收录行为':'录入图鉴';
    if(known){
      title.textContent='发现新行为！';
      action.textContent=sp.name+' · '+info.type;
      text.textContent=info.description||behavior+'。';
    }
    if(social){
      const count=growing?Math.min(SOCIAL_GROUPS[id].max,groupSize(id)+SOCIAL_GROUPS[id].step):groupSize(id);
      title.textContent=growing?'又有新伙伴来了！':sp.name+'结伴上岛了！';
      action.textContent=sp.name+' · '+count+' 只';
      text.textContent=growing?'小岛上的'+sp.name+'又多了伙伴，一起记下这次相聚吧。':'它们一起来到了小岛，看看谁先向同伴打招呼？';
      button.textContent=growing?'记录群居扩大':'录入图鉴';
    }else if(known){
      title.textContent='发现新行为！';action.textContent=sp.name+' · '+info.type;
      text.textContent=info.description||behavior;button.textContent='记录行为';
    }else button.textContent='录入图鉴';
    const souvenir=known&&weatherGift(id,info);
    if(souvenir)text.textContent+='  '+sp.name+'送来了「'+souvenir.name+'」！';
    card.oncancel=e=>e.preventDefault();
    card.classList.remove('filing');
    button.disabled=false;
    card.showModal();
    window.islandSound(known?'journal':'gift');
    const rect=stage.getBoundingClientRect();
    const x=portrait.x-rect.x-rect.width/2,y=portrait.y-rect.y-rect.height/2;
    if(!reduced){
      stage.animate([
        {transform:'translate('+x+'px,'+y+'px) scale(.13)',filter:'brightness(1.6)',opacity:.4},
        {transform:'translate('+x+'px,'+y+'px) scale(.21)',filter:'brightness(3.5) drop-shadow(0 0 25px #fff4a0)',opacity:1,offset:.19},
        {transform:'scale(1.045)',filter:'brightness(1.1)',offset:.83},
        {transform:'scale(1)',filter:'brightness(1)'}
      ],{duration:1390,easing:'cubic-bezier(.33,.06,.26,1)'});
      for(let i=0;i<6;i++){
        const star=document.createElement('i'),a=i*2.4,r=rect.width*(.32+.13*(i%3)/2);
        star.textContent='·';star.setAttribute('aria-hidden','true');stage.append(star);
        const drift='translate('+Math.cos(a)*r+'px,'+Math.sin(a)*r+'px)';
        star.animate([{opacity:0,transform:'scale(.1)'},{opacity:1,offset:.32},
          {opacity:0,transform:drift+' rotate(75deg) scale(.4)'}],
          {duration:1360,delay:260+i*87,easing:'ease-out'}).onfinish=()=>star.remove();
      }
      for(const [el,delay] of [[title,1080],[action,1530],[text,action.textContent?1860:1550],[button,2210]]){
        el.animate([{opacity:0,transform:'translateY(13px)'},{opacity:1,transform:'none'}],
          {duration:480,delay,fill:'backwards',easing:'ease-out'});
      }
      title.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 -4% 0 0)'}],
        {duration:840,delay:1080,fill:'backwards',easing:'ease-out'});
    }
    button.onclick=async()=>{
      if(button.disabled)return;
      button.disabled=true;
      card.classList.add('filing');
      const book=$('journal-btn'), cover=book.querySelector('.journal-cover');
      const r=cover.getBoundingClientRect(), b=card.getBoundingClientRect();
      const dx=r.x+r.width/2-b.x-b.width/2,dy=r.y+r.height/2-b.y-b.height/2;
      const fly=(u,v,s,a)=>'translate('+dx*u+'px,'+dy*v+'px) scale('+s+') rotate('+a+'deg)';
      if(!reduced){
        cover.animate([{transform:'none'},{transform:'translateY(-10px) scale(1.3,1.12) rotate(-9deg)',offset:.61},
          {transform:'scale(1.22,.76) rotate(3deg)',offset:.77},{transform:'scale(.94,1.14)',offset:.9},{transform:'none'}],
          {duration:1110,easing:'linear'});
        cover.querySelector('img').animate([{transform:'none'},{transform:'perspective(260px) rotateY(-58deg)',offset:.62},
          {transform:'none',offset:.8},{transform:'none'}],{duration:1110,easing:'linear'});
      }
      window.islandSound('paper');
      const flight=card.animate([{transform:'none'},{transform:'translateY(-14px) scale(1.03)',offset:.14},
        {transform:fly(.65,.25,.44,-9),offset:.57},{transform:fly(1,1,.09,5),offset:.92},
        {transform:fly(1,1,.005,0),opacity:0}],
        {duration:reduced?1:815,easing:'ease-in-out',fill:'forwards'});
      await flight.finished.catch(()=>{});
      portrait.stop();
      card.close();flight.cancel();
      window.islandSound('journal');
      if(known)finishKnown(id,info,true);else finishObservation(id,info);
    };
  }
  function finishKnown(id,info,fresh){
    const visiting=visit?.id===id,sp=SPECIES_BY_ID.get(id);
    if(visiting){visit=null;clockLabel()}
    if(info?.type)recordBehavior(id,{quiet:true,info});
    if(!visiting){if(!fresh)openJournal(id);return}
    const returned=state.absent.delete(id);
    if(returned)delete state.lowStrikes[id];
    else state.revisits[id]=(Number(state.revisits[id])||0)+1;
    const note=sp.name+(returned?'回来啦！':'的族群更热闹啦！');
    pushLog(returned?'record':'group',note);
    evaluateIsland();saveIsland();showToast(note,3600);
  }
  function finishObservation(id,info){
    visit=null;
    clockLabel();
    const guided=tourActive;stopTour();
    state.everHosted.add(id);
    const gift=giftSummary(id);
    recordBehavior(id,{quiet:true,info});
    const weatherFound=unlockWeathersForSpecies([id],{announce:false});

    pushLog('record','已收入手记：'+SPECIES_BY_ID.get(id).name);
    evaluateIsland();
    saveIsland();
    if($('test-species').value===id){
      recommendTarget();
      if(testing)saveIsland();
    }
    if(!waiting.size&&state.settings.mode!=='quiet')showLyraLines([currentLyraHint()],{replace:true});
    if(state.settings.announceGuests)showNews(id);
    announceWeatherDiscoveries(weatherFound);if(guided||state.everHosted.size===1&&!skipTasks)openHelp(gift);

  }

  // ---------- world refresh ----------
  function refreshWorldGrid(bounds=null) {
    if (!world) return;
    mapDirty=true;
    world.setIsland(state.grid,state.size,state.season,state.touched,state.plantKinds,state.stackShrub,state.stackGround,bounds);
    const spot = cabinSpot();
    if (spot) world.setCabin(spot.x, spot.z, spot.rotation);
    Wardrobe.checkStand();
    if (state.night) world.setNight(true);
  }

  function refreshUI() {
    updateHintText();
    updateHeader();
    updateCabin();
    if ($('field-journal').open) {
      buildJournalFilters();
      renderJournalGrid();
    }
  }

  function updateHintText(){
    $('hint-pill').textContent='双击地面引路 · WASD 行走 · 按住 Shift 加速';
  }

  function updateActiveSize() {
    const next = computeActiveSize();
    const changed = next !== state.activeSize;
    state.activeSize = next;
    if (next < MAX_SIZE) state.capWarned = false;
    if (changed) {
      updateHeader();
      updateCabin();
    }
    return changed;
  }

  function enterExpandMode({ quiet = false } = {}) {
    if (state.activeSize >= MAX_SIZE) {
      showToast('已经到 150×150 上限了。');
      return;
    }
    if(!constructionView())return;
    emptyHand=true;state.expanding = true;
    state.clearing = false;
    state.capWarned = false;
    renderRack();
    renderClear();
    renderToolOptions();
    world.updateBuildLimit(MAX_SIZE);
    world.setMaxGuide(true);
    world.setBrush(null, currentBrushSize(), false);
    updateHeader();
    updateCabin();
    updateHintText();
    if (!quiet) setLyra('扩岛：从现在的海岸往海里拖，把海岸线拖出去；虚线框是上限，到 150×150 会提醒你。', { force: true });
  }

  function exitExpandMode({ quiet = false } = {}) {
    if (!state.expanding) return;
    state.expanding = false;
    world.updateBuildLimit(state.activeSize);
    world.setMaxGuide(false);
    world.setBrush(null, currentBrushSize(), false);
    renderToolOptions();
    updateHeader();
    updateCabin();
    updateHintText();
    if (!quiet) setLyra('扩到这儿就够了。点材料继续搭。', { force: true });
  }

  function toggleExpandMode() {
    if (state.expanding) exitExpandMode();
    else enterExpandMode();
  }

  function noteCapReached() {
    if (!state.expanding || state.activeSize < MAX_SIZE) return;
    state.expanding = false;
    state.capWarned = true;
    world.updateBuildLimit(MAX_SIZE);
    world.setMaxGuide(false);
    world.setBrush(null, currentBrushSize(), false);
    renderToolOptions();
    updateHeader();
    updateCabin();
    updateHintText();
    showToast('已到 150×150 上限，不能再往外扩了。');
    setLyra('岛已经扩到 150×150 上限。再往外，就没有海可以填了。', { force: true });
  }

  function isActiveCell(x, y) {
    const c = (MAP_SIZE - 1) / 2;
    return Math.max(Math.abs(x - c), Math.abs(y - c)) <= state.activeSize / 2 + .001;
  }

  function leaveWalk() {
    if (!world?.walking) return;
    if(document.pointerLockElement)document.exitPointerLock();
    if(world.indoors)world.exitRoom();
    if(world.walking){lastPosition=world.player;Wardrobe.park(lastPosition)}
    $('map-frame').hidden=false;
    disarm();
    world.toggleWalking(false);
    const b = $('view-btn');
    b.classList.remove('on');
    b.textContent='俯视';
    syncView();
  }

  // ---------- island actions ----------
  function resetIslandState({ announce = true } = {}) {
    leaveWalk();lastPosition=null;Wardrobe.park(null);
    state.wardrobe=Wardrobe.read();
    const fresh = makeStarter();
    state.size = MAP_SIZE;
    state.substrate.fill(0); state.owners.fill(0); state.grid = fresh.grid;
    state.plantKinds.fill(0);
    state.stackShrub.fill(0); state.stackGround.fill(0);
    state.touched = fresh.touched;
    state.activeSize = computeActiveSize();
    state.expanding = false;
    state.capWarned = false;
    state.clearing = false;
    state.everHosted = new Set();
    state.permits = new Set(STARTER_MATERIALS);
    state.licenseSpent = 0;
    state.absent = new Set();
    state.lowStrikes = {};
    state.behaviors = {};state.weatherGifts={};
    state.revisits = {};
    document.querySelectorAll('.delivery').forEach(b=>b.classList.remove('delivery'));
    restoreOrder();state.minute=480;state.night=false;world?.setNight(false);
    state.unlockedWeathers = new Set(['春晴']);
    state.season = '春晴';
    state.animalCells = new Map();
    state.lastEval = null;
    state.logs = [];
    state.history = [];
    state.chatHistory = [];
    state.letters = [];
    state.newsId = null;
    if ($('lyra-history')?.open) $('lyra-history').close();
    closeNewsTimer();
    $('news-card').hidden = true;
    if ($('cabin-dialog').open) $('cabin-dialog').close();
    renderRack();
    renderClear();
    renderToolOptions();
    updateHintText();
    refreshWorldGrid();
    world.fitCameraSize(state.activeSize, true);
    world.setMaxGuide(false);
    evaluateIsland({ announce: false, initial: true });
    if (announce) setLyra('岛又空出来了。海风刚好，慢慢搭。', { force: true });
    if ($('field-journal').open) {
      buildJournalFilters();
      renderJournalGrid();
    }
    return true;
  }

  function restartIsland() {
    if (visit || state.everHosted.size > 0) {
      if (!window.confirm('重新开始会清空岛上的搭建和手记。继续吗？')) return false;
    }
    resetIslandState();
    return true;
  }

  // Read-only guide. The selected species never affects eligibility or visitor selection.
  function guideMaterial(rule){
    const types=(rule.options||[rule]).flatMap(o=>o.groups?.flat()||o.types||[]).map(t=>TYPE_KEYS[t]);
    const available=unlockedMaterials();
    const lockedCandidates=[...ALL_MATERIAL_ITEMS].filter(item=>!available.has(item))
      .sort((a,b)=>(LICENSE_INFO.get(a)?.price||0)-(LICENSE_INFO.get(b)?.price||0));
    const candidates=[...available,...lockedCandidates];
    const id=candidates.find(item=>{
      const type=PLANTS_BY_CODE.get(item)?.type||item;
      return types.includes(DATA.types[type]?.scoreAs||type);
    });
    if(!id)return null;
    const plant=PLANTS_BY_CODE.get(id);
    const type=plant?.type||id;
    const rack=plant?'植物':RACKS.land.items.includes(id)?'水陆':'构件';
    const locked=!available.has(id);
    const price=LICENSE_INFO.get(id)?.price || 0;
    const category=DATA.types[type]?.name;
    return {type,plant,locked,price,label:rack+' → '+materialLabel(id),category};
  }

  function ruleName(rule){
    if(rule.kind==='patch')return '连成片的林地';
    const raw=(rule.text||'').split(/[≥≤<>＝=]/)[0].replace(/单块林/,'连片林地').trim();
    return raw==='林'?'林地':raw||'合适的生境';
  }
  function buildStep(rule,detail,short=false,metrics=state.lastEval.metrics){
    if(rule.kind==='or'){
      const options=rule.options.map(raw=>({raw,...engine.evalCondition(raw,metrics,{},residents())}));
      const best=options.sort((a,b)=>b.sat-a.sat)[0];
      return buildStep(best.raw,best,short,metrics);
    }
    if(rule.kind==='host')return '先吸引'+rule.name+'来岛上，见到它后记得录入图鉴。';
    if(rule.kind==='human'){
      if(rule.mode==='far'){
        if(detail.actual>=1e9)return '先补齐它需要的生境，再检查附近有没有屋宇。';
        return short?'屋宇离栖息地太近了，试着把屋宇移远些。':'屋宇离核心生境最近只有'+detail.actual+'格，至少要隔开'+(rule.radius+1)+'格。请把附近的屋宇移远些。';
      }
      return short?'在栖息地旁添些屋宇吧。':'在核心生境'+rule.radius+'格内放一座屋宇。';
    }
    if(rule.kind==='distance'){
      const pair=ruleName(rule).replace(/[–—-]/,'和');
      return short?'让'+pair+'靠得近些。':'让'+pair+'相距不超过'+detail.target+'格。';
    }
    const need=Math.max(0,detail.target-detail.actual),name=ruleName(rule);
    if(rule.kind==='patch')return short?'把零散的树林连起来，树与树之间别留空地。':'最大一片林地有'+detail.actual+'格，需要'+detail.target+'格。沿林缘补足'+need+'格，或把附近的树林接起来。斜角相接不算连片。';
    if(rule.kind==='edge'){
      const pair=name.replace('共享边','').replace(/[–—-]/,'和');
      return '让'+pair+'贴着彼此铺开'+(short?'。':'，还差'+need+'条相邻的格边。');
    }
    const item=guideMaterial(rule);
    const unit=item&&DATA.types[item.type]?.measure==='count'?'个':'格';
    if(rule.op==='≤')return name+'太多了，请收回'+(short?'一些':(detail.actual-detail.target)+unit)+'。';
    if(short)return '还需要更多'+name+'。'+(item?.locked?'可以去材料库看看。':'');
    const progress=name+'已有'+detail.actual+unit+'，还差'+need+unit+'。';
    if(!item)return progress;
    const {plant,type,label}=item;
    const amount=plant?Math.ceil(need/plant.footprint**2):need;
    const action=item.locked?'先到材料库用'+item.price+'点生机值给'+materialLabel(plant?.code||type)+'盖章。':'';
    const where={fresh:'在空地挖浅塘，岸边留些草甸。',reed:'沿淡水岸种植。',aquatic:'种在淡水里，留出开阔水面。',mudflat:'贴着海岸铺。',shrub:'尽量种在它落脚的地方附近。',tidal:'留出和外海相连的水面。'}[type]||'';
    return progress+action+label+'，再'+(plant?'种':'放')+amount+(plant?'株':unit)+'。'+where;
  }

  function buildAdvice(sp,short=state.settings.mode==='short',full=false,evaluation=state.lastEval){
    const r=evaluation.results[sp.id],spec=engine.prepared.find(x=>x.id===sp.id);
    if(visit?.id===sp.id)return visitHint(sp);
    if(state.everHosted.has(sp.id)&&!isAway(sp.id))return '它已经住在岛上了。换个时段或天气观察它吧。';
    const forest=engine.quietWood(spec,evaluation.metrics);
    if(forest&&sp.id!=='SHW003'&&forest.area<forest.target)return '距屋宇超过'+forest.radius+'格的林地有'+forest.area+'格，还差'+(forest.target-forest.area)+'格。请在远离屋宇的地方补种阔叶林或混交林。';
    if(forest&&forest.area<forest.target)return '距屋宇超过'+forest.radius+'格的连片林最多有'+forest.area+'格，还差'+(forest.target-forest.area)+'格。往远离屋宇的一侧连接阔叶林或混交林，斜角不算相连。';
    const failures=r.gates.flatMap((g,i)=>g.pass?[]:[{raw:spec.gates[i],...g}]);
    const details=[r.c,r.r,r.f,r.s].flatMap(g=>g.details);
    if(failures.length){
      if(full)failures.sort((a,b)=>Number(b.raw.kind==='patch')-Number(a.raw.kind==='patch'));
      return failures.slice(0,full?failures.length:1).map(d=>buildStep(d.raw,d,short)).join(full?'\n':'');
    }
    if(r.total>=r.upper){
      const excess=details.filter(d=>d.pass&&d.raw.kind==='area'&&d.actual>=d.target&&d.raw.op==='≥')
        .filter(d=>d.raw.groups.flat().some(t=>!['tidal','grass'].includes(TYPE_KEYS[t])))
        .sort((a,b)=>(a.actual-a.target)-(b.actual-b.target))[0];
      const name=excess?ruleName(excess.raw):'重复的材料';
      return (short?'布置得有些密了。':'生境得分为'+r.total.toFixed(1)+'，需要低于'+r.upper+'。')+'先试着收回'+(short?'少量':'一处')+name+'，保留必要的生境。';
    }
    if(r.eligible){
      if(!allowedPlacementTypes(sp,evaluation.metrics).length)return '还缺合适的落脚点。'+attractionHints[sp.id];
      if(r.spaceBlocked){
        const type=allowedPlacementTypes(sp,evaluation.metrics)[0];
        if(placementInfo(sp.id)?.surface==='wall')return '附近的墙面没有空位，试着在另一处添一段墙。';
        return '还缺能落脚的地方。让'+materialLabel(type)+'靠近'+nearbyCover[sp.id].map(materialLabel).join('或')+(short?'，避开其他动物。':'，两者相距不超过8格，离其他动物至少5格。');
      }
      return visit?'这里已经合适了，先等当前的访客入住或离开吧。':'住处已经合适了，来访还要等一会儿，不用继续加材料。';
    }
    const unmet=details.filter(d=>!d.pass);
    const next=unmet.find(d=>guideMaterial(d.raw)?.locked===false)||unmet[0];
    return next?(full?'必要条件都满足了，目前生境得分'+r.total.toFixed(1)+'，还需达到'+r.threshold+'。可以这样改善：':'')+buildStep(next.raw,next,short):attractionHints[sp.id];
  }

  function pickHabitatArea(previous, done){
    const panel=document.createElement('dialog');
    panel.style.cssText='padding:18px;border:1px solid #bcaf89;border-radius:22px;background:#fff8e6;color:#395747;text-align:center;max-height:94dvh;overflow:auto;width:fit-content;margin:auto;position:fixed;inset:0';
    panel.innerHTML='<strong>框选想问 Lyra 的区域</strong><p style="margin:6px">上北下南 · 拖动框选，轻点选附近 15 × 15 格</p><canvas style="display:block;margin:auto;width:min(76vw,57dvh,520px);height:auto;touch-action:none;cursor:crosshair;border-radius:10px"></canvas><p></p><button>取消</button> <button>询问这片区域</button>';
    document.body.append(panel);
    const map=panel.querySelector('canvas'),ctx=map.getContext('2d'),label=panel.querySelectorAll('p')[1];
    const [cancel,accept]=panel.querySelectorAll('button');
    for(const b of [cancel,accept])b.style.cssText='border:0;border-radius:18px;padding:8px 16px;background:#416a55;color:white;cursor:pointer';
    const n=state.size,scale=5;
    map.width=map.height=n*scale;
    const base=document.createElement('canvas');
    base.width=base.height=map.width;
    const ink=base.getContext('2d');
    for(let i=0;i<n*n;i++){
      ink.fillStyle=DATA.types[TYPE_KEYS[state.grid[i]]]?.color||'#acd8db';
      ink.fillRect(i%n*scale,Math.floor(i/n)*scale,scale,scale);
      if(state.stackShrub[i]){
        ink.fillStyle=DATA.types.shrub.color;
        ink.fillRect(i%n*scale,Math.floor(i/n)*scale,2,2);
      }
    }
    let box=previous,start=null;
    function render(){
      ctx.drawImage(base,0,0);
      accept.disabled=!box||!!start;
      accept.style.opacity=accept.disabled?'.5':'1';
      label.textContent='选好后，输入动物名或询问适合吸引谁';
      if(!box)return;
      const {x,y,w,h}=box;
      ctx.fillStyle='#112f3859';ctx.fillRect(0,0,map.width,map.height);
      ctx.drawImage(base,x*scale,y*scale,w*scale,h*scale,x*scale,y*scale,w*scale,h*scale);
      ctx.strokeStyle='#fff6b7';ctx.lineWidth=3;
      ctx.strokeRect(x*scale,y*scale,w*scale,h*scale);
      label.textContent=w+' × '+h+' 格 · '+w*h+' 格';
    }
    function point(e){
      const r=map.getBoundingClientRect(),cell=v=>Math.max(0,Math.min(n-1,Math.floor(v*n/r.width)));
      return [cell(e.clientX-r.left),cell(e.clientY-r.top)];
    }
    map.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      map.setPointerCapture(e.pointerId);start=point(e);map.onpointermove(e);
    };
    map.onpointermove=e=>{
      if(!start||!e.isPrimary)return;
      const [a,b]=start,[c,d]=point(e);
      box={x:Math.min(a,c),y:Math.min(b,d),w:Math.abs(a-c)+1,h:Math.abs(b-d)+1};
      render();
    };
    map.onpointerup=e=>{
      if(!start||!e.isPrimary)return;
      map.onpointermove(e);start=null;
      if(box.w===1&&box.h===1){
        const edge=v=>Math.max(0,Math.min(n-15,v-7));
        box={x:edge(box.x),y:edge(box.y),w:15,h:15};
      }
      render();
    };
    map.onpointercancel=()=>{start=null;box=previous;render()};
    cancel.onclick=()=>panel.close();
    accept.onclick=()=>{panel.close();done(box)};
    panel.onclose=()=>panel.remove();
    render();panel.showModal();
  }

  const inHabitatBox=(box,n)=>i=>i%n>=box.x&&i%n<box.x+box.w&&Math.floor(i/n)>=box.y&&Math.floor(i/n)<box.y+box.h;

  function suggestAreaVisitors(box){
    const m=engine.analyze(state.grid,state.size,layerEvalArrays()),inside=inHabitatBox(box,m.size);
    const local=regionMetrics(m,inside),used=new Set(state.animalCells.values()),present=residents();
    siteCache.clear();
    const choices=[];
    for(const spec of engine.prepared){
      if(present.has(spec.id))continue;
      const r=engine.evaluateSpecies(spec,m,present),here=engine.evaluateSpecies(spec,local,present);
      const site=cellsForSpecies(SPECIES_BY_ID.get(spec.id),{metrics:m},used,false,inside);
      const core=spec.coreTypes.some(t=>local.positions[t].length);
      if(site==null&&!core)continue;
      const ready=r.eligible&&site!=null;
      choices.push({name:spec.name,ready,score:(ready?500:0)+(site!=null?120:0)+here.total+r.total*.25});
    }
    choices.sort((a,b)=>b.score-a.score);
    return choices.slice(0,3);
  }

  function regionMetrics(m,inside){
    const local=engine.analyze(m.raw.map((v,i)=>inside(i)?v:engine.invalid),m.size,m.extra,true);
    local.nearestHouse=m.nearestHouse;
    local.nearestLamp=m.nearestLamp;
    return local;
  }

  function areaAdvice(q,sp,m,spec,box){
    const n=m.size, brook=/溪|河流/.test(q);
    const dir=q.replaceAll("东西","").match(/东北|西北|东南|西南|南|北|东|西|下方|下面|上方|上面|左边|右边/)?.[0];
    if(!box&&!dir&&!brook)return '';
    const stream=m.positions[IDX.stream];
    if(!box&&brook&&!stream.length)return '岛上还没有溪流，我先查全岛。';
    const x=i=>i%n,y=i=>Math.floor(i/n);
    const center=f=>brook?stream.reduce((sum,i)=>sum+f(i),0)/stream.length:(n-1)/2;
    const cx=center(x),cy=center(y);
    const inside=box?inHabitatBox(box,n):i=>!dir?stream.some(j=>Math.hypot(x(i)-x(j),y(i)-y(j))<=12):
      (!/[南下]/.test(dir)||y(i)>cy)&&(!/[北上]/.test(dir)||y(i)<cy)&&
      (!/[东西左右]/.test(dir)||(/[东右]/.test(dir)?x(i)>cx:x(i)<cx));
    const local=regionMetrics(m,inside);
    const result=engine.evaluateSpecies(spec,local,residents());
    const used=new Set(state.animalCells.values());
    const site=cellsForSpecies(sp,{metrics:m},used,false,inside);
    const wood=engine.quietWood(spec,m);
    const connected=wood&&wood.sites.some((v,i)=>v&&inside(i));
    const farthest=m.nearestHouse.reduce((d,v,i)=>inside(i)?Math.max(d,v):d,0);
    let info=box?'框选的'+box.w+' × '+box.h+'格内：':(brook?(dir?'以溪流中心为界，往'+dir+'看':'溪流周围12格'):'小岛'+dir)+'：';
    if(wood&&farthest<=wood.radius){
      info+='这里最远也只离屋宇'+farthest+'格，林地要离屋宇超过'+wood.radius+'格。可以换个位置或移走附近的屋宇。';
    }else if(local.badgerForest){
      const f=local.badgerForest;
      info+='最大连片林有'+result.gates.find((g,i)=>spec.gates[i].kind==='patch').actual+'格。只算距屋宇超过'+f.radius+'格的部分，最大连片林有'+f.area+'格，'+(f.area>=f.target?'达到'+f.target+'格要求。':connected?'林地延伸到区域外，合起来已经达标，无需补树。':'若只靠这一区域，还差'+(f.target-f.area)+'格，往远离屋宇的方向补林吧。');
    }else{
      const localWood=engine.quietWood(spec,local);
      const gaps=result.gates.flatMap((g,i)=>{
        const gate=spec.gates[i];
        if(g.pass)return [];
        if(localWood&&gate.kind==='human'&&connected)return [];
        if(localWood&&gate.kind==='human')return ['距屋宇超过'+localWood.radius+'格的林地有'+localWood.area+'格，还缺'+(localWood.target-localWood.area)+'格。'];
        return [buildStep(gate,g,false,local)];
      });
      info+=gaps.length?'单看这片区域，'+gaps.join(''):'这片区域满足必要条件。';
    }
    if(!residents().has(sp.id)){
      if(site!=null)info+='这里有可用的落脚点。';
      else if(connected){
        const cover=nearbyCover[sp.id]||[];
        const distances=siteCache.get(cover.join('/'));
        let nearest=Infinity;
        for(let i=0;i<wood.sites.length;i++)if(wood.sites[i]&&inside(i))nearest=Math.min(nearest,distances[i]);
        info+=nearest>8?'在这片林地8格内补上'+cover.map(materialLabel).join('或')+'，才能落脚。':'落脚点还要离其他动物至少5格，试着把林地往空处延伸。';
      }else if(!wood)info+='这里暂时没有合适的空位。';
    }
    return info+'选区外的生境也计入全岛判定。\n全岛来看，';
  }

  function habitatQuestion(q,last,box=null){
    if(!state.lastEval||/怎么收回材料|提示模式|讲解模式|提示强度/.test(q))return null;
    const named=SPECIES.filter(s=>q.includes(s.name)).sort((a,b)=>b.name.length-a.name.length)[0];
    if(!(box&&(named||(last&&/这儿|适合|可以吗|怎么弄|能住|合适|行吗|呢$/.test(q))))&&!/为什么|南边|北边|东边|西边|下方|下面|上方|左边|右边|不满足|不符合|达标|能来|这片|那片|溪|没来|没到|没出现|不来|没有来|没有出现|不出现|没能来|引来|来不了|不肯来|等不到|怎么才能|还没|想见|没见|没找到|吸引|条件|搭建|建造|种|铺|放了|缺|太多|多少|几格|还差|生境|连片|收回|不够|来访|入住|怎么改|怎么办|还要|还需/.test(q))return null;
    const sp=named||last||(/还差|还缺|还需要|下一步/.test(q)?SPECIES_BY_ID.get(taskTarget):null);
    if(!sp)return null;
    const spec=engine.prepared.find(s=>s.id===sp.id);
    const metrics=engine.analyze(state.grid,state.size,layerEvalArrays());
    const fresh=engine.evaluateSpecies(spec,metrics,residents());
    siteCache.clear();
    if(fresh.eligible&&!residents().has(sp.id))fresh.spaceBlocked=cellsForSpecies(sp,{metrics},new Set(state.animalCells.values()))==null;
    const region=areaAdvice(q.replaceAll(sp.name,''),sp,metrics,spec,box);
    const nearCabin=/小屋|木屋|你.*屋|屋后|屋子/.test(q);
    const extra=nearCabin&&spec.gates.some(g=>g.kind==='human')?'我的小屋不计入屋宇距离，只有你建的屋宇才算。':'';
    let intro=extra+'我查了'+sp.name+'的来访条件。';
    if(!box&&nearCabin&&/林|树/.test(q)){
      const m=metrics,n=m.size;
      const nearby=[...m.positions[IDX.broadleaf],...m.positions[IDX.mixed]].filter(i=>{
        const x=i%n+.5-(n/2-START_SIZE/4),y=Math.floor(i/n)+.5-(n/2+START_SIZE/4);
        return x>y&&Math.hypot(x,y)<=20;
      }).length;
      intro='我屋后20格内的阔叶林和混交林合计'+nearby+'格。'+extra;
    }
    const overall=region&&fresh.eligible&&!fresh.spaceBlocked&&!residents().has(sp.id)&&visit?.id!==sp.id
      ?'岛上已有合适的住处，来访位置不一定在这片区域。'
      :buildAdvice(sp,false,true,{metrics,results:{[sp.id]:fresh}});
    return {sp,text:intro+region+overall,suggestions:box?['这里适合吸引谁？','还缺什么材料？']:['还缺什么材料？','怎么切换提示模式？','怎么收回材料？']};
  }

  let taskTarget=null;
  function taskPlan(){
    const n=state.everHosted.size;
    const pending=[...waiting.keys()].find(id=>!state.everHosted.has(id));
    if(visit){
      const sp=SPECIES_BY_ID.get(visit.id);
      return {title:'找到'+sp.name,speech:visitHint(sp),button:'读来信',action:()=>$('visit-button').click()};
    }
    if(pending&&state.settings.mode!=='detailed')return {title:'观察小岛',speech:'先留意岛上的动静吧，也可以翻翻手册。',button:'翻手册',action:()=>openJournal()};
    if(pending){
      const name=SPECIES_BY_ID.get(pending).name;
      return {title:'等'+name+'来访',speech:'住处已备好。点右上角时钟切换倍率，留意信封下方的消息。也可以先翻手记，看看下一种动物喜欢什么。',button:'翻手记',action:()=>$('journal-btn').click()};
    }
    const options=SPECIES.filter(sp=>!state.everHosted.has(sp.id)).map(sp=>{
      const r=state.lastEval.results[sp.id],speech=buildAdvice(sp);
      const blocked=r.spaceBlocked||r.total>=r.upper||/许可|未解锁|先选/.test(speech);
      const cost=(blocked?1000:0)+r.gates.filter(g=>!g.pass).length*25+Math.max(0,r.threshold-r.total);
      return {sp,speech,cost,blocked};
    }).sort((a,b)=>a.cost-b.cost);
    const chosen=options.find(o=>o.sp.id===(taskTarget||(!n?'SHW046':null)))||options[0];
    if(!chosen)return {title:'手记已集齐',speech:'点手记重温观察记录。',button:'翻手记',action:()=>$('journal-btn').click()};
    const {sp,speech}=chosen;
    taskTarget=sp.id;
    const tool=[...unlockedMaterials()].find(id=>speech.includes('→ '+materialLabel(id)+'，'));
    const select=()=>{
      if($('materials').hidden)$('basket-btn').click();
      setRack(Object.keys(RACKS).find(key=>RACKS[key].items.includes(tool)));
      const button=$('rack-list').querySelector('[data-item="'+tool+'"]');
      button?.click();button?.scrollIntoView({block:'nearest'});
      if(!fixedMaterial())document.querySelector(speech.includes('5×5')?'[data-brush="5"]':'[data-brush="1"]').click();
    };
    const needShop=speech.includes('材料库');
    return {title:'迎接'+sp.name,speech,button:tool?'选用材料':needShop?'去材料库':'看习性',action:tool?select:needShop?openMaterialLibrary:()=>openJournal(sp.id)};
  }

  function refreshTasks(){
    const n=state.everHosted.size,box=$('first-tasks');
    box.hidden=state.settings.mode==='quiet'||skipTasks||n>=1||!state.lastEval||!$('test-panel').hidden;
    if(box.hidden)return;
    const plan=taskPlan();
    $('task-count').textContent=n+' / 1 种';
    $('task-meter').value=n;
    $('task-title').textContent=plan.title;
    $('task-tip').textContent=plan.speech;
    $('task-action').textContent=plan.button;
    $('task-action').onclick=plan.action;
    $('task-unlock').textContent='新记录会转换为生机值，可在「材料库」购买材料';
  }

  let tourActive=false,skipTasks=false,stopTour=()=>{};
  function installTour(){
    const panel=$('island-tour'),next=$('tour-next'),back=$('tour-back');
    let step=-1,target,timer;
    function stop(){
      clearInterval(timer);target?.classList.remove('tour-focus');
      panel.hidden=true;step=-1;tourActive=false;
      document.body.classList.remove('tutoring');
    }
    stopTour=stop;
    function skip(){
      stop();skipTasks=true;refreshTasks();disarm();closeLyraDialogue();
      if($('welcome').open)$('welcome').close();
    }
    const introSteps=[
      ['#lyra-avatar','嗨，我是小岛管理员 Lyra！','我帮你打理小岛，平时爱沿着海岸找脚印、画自然手记。岛上的动物喜欢住在哪儿，我可熟啦！有问题就来岛上找我，走近后点击我，就能提问、聊天。也可以点右下角我的头像，翻翻上岛指南。'],
      ['#follow-btn','切换视角与移动','点击主视角或小地图，双击地面引路，按 WASD 接管移动，按住 Shift 加速。走近动物再点击它。切回俯瞰全岛就能建造。'],
      ['#weather','换个天气再观察','点击已解锁的天气切换。不同天气会有不同的动物出现，熟悉的动物也可能展示新行为。多收集物种还能解锁更多天气。'],
      ['#lyra-avatar','随时找 Lyra','需要调整提示时，点右下角 Lyra 头像。详细会报数量，每建三笔复查一次。简短只提示材料类别。无提示时 Lyra 不主动说话，来信和荧光照常。'],
      [null,'直接问建造问题','靠近 Lyra，点她聊天。试着问“我在小屋后种了树林，狗獾怎么还没来？”她会核对岛上的林地、灌丛和落脚点。也可以追问还缺什么。'],
      ['#basket-btn','在海岸建造','右键拖动平移，指向目标滚轮缩放。按住左键拖画溪水。收回默认一格，叠种时先收上层，点撤销能恢复上一笔。'],
      [null,'走进小屋','码头旁的小屋，单击会打开小屋面板，点「走进木屋」才进门。面板里能调讲解和提示；进去后点书架看动物档案墙、看墙上的上海观测地图，还能和 Lyra 当面聊天；聊天记录会保存。'],
      ['#pause-btn','时间、音乐与存档','点时钟切换 2、5、10、1 倍速。♫ 开关音乐，P 暂停或继续，Ctrl + S 存档。暂停菜单可存档回标题。'],
      ['#journal-btn','手册和装扮','左下角翻开手册，查动物习性、收集进度和礼物。点装扮书签试穿，拖动人物转身，选好后保存。'],
      ['#photo-btn','和动物合照','点合照，再点地面取景或「对准我」。拖动旋转、滚轮变焦，选姿势或转身，点「拍照」保存，Esc 退出。'],
      ['#library-btn','建造与撤销','右上角商店可用生机值解锁材料。材料筐里点「收回」移除景物，「撤销」退回上一步，Esc 放下材料。']
    ];
    const controls=[
      ['#basket-btn','先认识小岛','空手左键拖动旋转，右键拖动平移。俯视负责建造，主视角负责收集。点右上角材料筐。'],
      ['[data-rack="land"]','为中华蟾蜍准备家园','在材料筐中点「水陆」。我们先挖一片浅塘。'],
      ['[data-item="fresh"]','选择淡水浅水','点淡水浅水。再点一次可放下，拿着材料时也能用右键平移。'],
      ['[data-brush="5"]','选择 5 格笔刷','点击数字 5，一次就能挖出 5 × 5 格浅塘。'],
      [null,'亲手挖一片浅塘','在岛中央没有建筑的草地上单击左键，岸边留草。等动物觉得这里适合居住，我们再继续。'],
      ['#day-btn','浅塘准备好了','等待第一位访客。可以点时钟加速，信封下方会弹出来访消息。'],
      ['#visit-button','收到来信','点击信封读线索。点「带我去」切换到主视角，走近这位访客。'],
      [null,'收录第一位访客','点击发光的动物身体，再点「录入图鉴」。拖动转向，双击陆地引路，WASD 行走。']
    ];
    function show(n){
      target?.classList.remove('tour-focus');step=n;
      const [selector,title,tip]=n<0?introSteps[n+introSteps.length]:controls[n];target=selector&&document.querySelector(selector);
      if(n===4){$('materials').hidden=true;$('basket-btn').setAttribute('aria-expanded','false')}
      if(n===5)disarm();
      target?.classList.add('tour-focus');target?.scrollIntoView({block:'nearest'});
      $('tour-title').textContent=title;$('tour-tip').textContent=tip;
      $('tour-index').textContent='Lyra  ·  '+(n+1+introSteps.length)+' / '+(controls.length+introSteps.length);
      panel.hidden=false;back.hidden=n===-introSteps.length||n>3;next.hidden=n===4||n===5;
      next.textContent=n<0?'下一步':['打开材料筐','选择水陆','选择淡水','选择 5 格','','','带我去','重新定位'][n];
      positionTour();
    }
    function positionTour(){
      if(panel.hidden)return;
      const r=target?.getBoundingClientRect(),w=panel.offsetWidth,h=panel.offsetHeight;
      const maxX=innerWidth-w-10,maxY=innerHeight-h-10;
      let x=maxX,y=innerHeight*.22;
      if(r&&r.width&&r.height){
        const cx=(r.left+r.right-w)/2,cy=(r.top+r.bottom-h)/2;
        const options=[[r.right+16,cy],[r.left-w-16,cy],[cx,r.bottom+16],[cx,r.top-h-16]];
        [x,y]=options.find(([a,b],i)=>i<2?a>=10&&a<=maxX:b>=10&&b<=maxY)||options[2];
      }
      Object.assign(panel.style,{right:'auto',bottom:'auto',left:Math.max(10,Math.min(x,maxX))+'px',top:Math.max(10,Math.min(y,maxY))+'px'});
    }
    window.addEventListener('resize',positionTour);
    document.addEventListener('scroll',positionTour,true);
    function check(){
      positionTour();
      if(!tourActive||step<4)return;
      if(visit){
        if(step<6)show(6);
        if(step===6&&world.following)show(7);
      }else if(waiting.size){if(step!==5)show(5)}
      else if(step!==4){leaveWalk();equip();show(4)}
    }
    function equip(){
      setRack('land');document.querySelector('[data-item="fresh"]')?.click();
      document.querySelector('[data-brush="5"]').click();
    }
    $('tour-start').onclick=()=>{
      stop();leaveWalk();disarm();closeLyraDialogue();
      if(!$('materials').hidden)$('basket-btn').click();
      document.body.classList.add('tutoring');tourActive=true;skipTasks=false;
      show(-introSteps.length);timer=setInterval(check,350);
    };
    $('skip-intro').onclick=skip;
    $('welcome').querySelector('.dialog-close').onclick=skip;
    $('welcome').oncancel=skip;
    $('tour-end').onclick=skip;
    next.onclick=()=>{
      if(step<0){show(step+1);return}
      if(step<4){target?.click();return}
      if(visit){
        disarm();$('visit-mail').hidden=true;
        if(world.observe(visit.id)){syncView();show(7)}
      }
    };
    back.onclick=()=>{if(step===1)$('basket-btn').click();if(step===3)disarm();show(step-1)};
    document.addEventListener('click',e=>{
      if(!tourActive||step<0||step>3||!target?.contains(e.target))return;
      if(step===0&&$('materials').hidden||step===2&&emptyHand)return;
      show(step+1);
    });
    document.addEventListener('keydown',e=>{if(tourActive&&e.key==='Escape'&&!modalDialogOpen())skip()});
    window.addEventListener('cabin-crossing',stop);
  }
  function renderBuildGuide(){
    refreshTasks();
    if($('test-panel').hidden||!state.lastEval)return;
    const select=$('test-species');
    for(const opt of select.options){
      opt.textContent=(state.everHosted.has(opt.value)?'✓ ':visit?.id===opt.value?'来访 · ':waiting.has(opt.value)?'候选 · ':'')+SPECIES_BY_ID.get(opt.value).name;
    }
    const sp=SPECIES_BY_ID.get(select.value),r=state.lastEval.results[sp.id];
    $('test-progress').textContent='已记录 '+state.everHosted.size+'/47';
    const advice=buildAdvice(sp);
    $('test-status').textContent=advice;
    const tool=[...unlockedMaterials()].find(id=>advice.includes('→ '+materialLabel(id)+'，'));
    const needShop=!tool && advice.includes('材料库');
    $('guide-tool').hidden=!tool && !needShop;
    if(tool){
      $('guide-tool').textContent='选用「'+materialLabel(tool)+'」';
      $('guide-tool').onclick=()=>{
        if($('materials').hidden)$('basket-btn').click();
        setRack(Object.keys(RACKS).find(key=>RACKS[key].items.includes(tool)));
        $('rack-list').querySelector('[data-item="'+tool+'"]')?.click();
        if(advice.includes('5×5'))document.querySelector('[data-brush="5"]').click();
        else if(!fixedMaterial())document.querySelector('[data-brush="1"]').click();
      };
    } else if(needShop){
      $('guide-tool').textContent='打开材料库';
      $('guide-tool').onclick=openMaterialLibrary;
    }
    $('test-range').textContent='生境分 '+(Math.floor(r.total*10)/10)+' · 来访需 ≥'+r.threshold+(r.upper<=100?' 且 <'+r.upper:'');
    $('test-gates').replaceChildren(...r.gates.map(g=>{
      const row=document.createElement('li');
      row.className=g.pass?'met':'';
      row.textContent=(g.pass?'✓ ':'○ ')+g.text+(g.actual<1e8&&g.target>1?'（当前 '+g.actual+'）':'');
      return row;
    }));
    $('test-habitat').textContent=attractionHints[sp.id];
    $('guide-now').textContent=visit?(visit.id===sp.id?'访客已到 · 留意信封旁的剩余时间':visitHint(SPECIES_BY_ID.get(visit.id))):waiting.size?
      '等待来访 · '+shortNames([...waiting.keys()],2)+'。点右上角时钟切换倍率。':'每建一笔都会更新条件。点「推荐目标」查看下一步。';
  }

  function recommendTarget(){
    const remaining=SPECIES.filter(sp=>!state.everHosted.has(sp.id));
    const ranked=remaining.map(sp=>{
      const r=state.lastEval.results[sp.id];
      const text=buildAdvice(sp);
      const cost=(r.spaceBlocked||r.total>=r.upper||text.includes('许可')||text.includes('未解锁')||text.includes('先选')?500:0)+
        30*r.gates.filter(g=>!g.pass).length+Math.max(0,r.threshold-r.total);
      return {id:sp.id,cost};
    }).sort((a,b)=>a.cost-b.cost);
    const pond=state.lastEval.results.SHW046;
    const id=visit?.id||waiting.keys().next().value||
      (!state.everHosted.has('SHW046')&&pond.total<pond.upper?'SHW046':ranked[0]?.id);
    if(id)$('test-species').value=id;
    renderBuildGuide();
  }

  function initTestPanel(){
    const panel=$('test-panel'),toggle=$('guide-toggle');
    $('guide-tools').hidden=!testing;
    $('test-link').hidden=testing;
    $('test-title').textContent=slotKey?'临时岛':testing?'测试岛':'建造提示';
    $('test-files').hidden=!testing;
    $('test-export').onclick=downloadTestSave;
    $('test-import').onchange=e=>{restoreTestSave(e.target.files[0]);e.target.value=''};
    for(const sp of SPECIES)$('test-species').add(new Option(sp.name,sp.id));
    $('test-species').value=SPECIES_BY_ID.has(savedTarget)?savedTarget:'SHW046';
    $('test-species').onchange=()=>{renderBuildGuide();if(testing)saveIsland()};
    $('test-next').onclick=()=>{recommendTarget();askLyra();if(testing)saveIsland()};
    toggle.onclick=()=>{
      panel.hidden=!panel.hidden;
      toggle.setAttribute('aria-expanded',String(!panel.hidden));
      toggle.textContent=panel.hidden?'建造提示':'收起提示';
      renderBuildGuide();
    };
    if(testing)toggle.click();
  }

  function makeSampleIsland() {
    // A relaxed demonstration island. The old 50×50 sample layout is scaled
    // to the new 80×80 base, but every cell must stay inside that base.
    const n = MAP_SIZE;
    const grid = makeStarter().grid;
    const touched = new Uint8Array(n * n);
    const scale = START_SIZE / 50;
    const at = (lx, ly) => {
      if (lx < 0 || ly < 0 || lx >= START_SIZE || ly >= START_SIZE) return null;
      const gx = lx + BASE_OFFSET, gy = ly + BASE_OFFSET;
      if (!baseLandKindAt(gx, gy)) return null;
      return [gx, gy];
    };
    const put = (lx, ly, t) => {
      const p = at(lx, ly);
      if (p) grid[p[1] * n + p[0]] = IDX[t];
    };
    const rect = (x0, y0, w, h, t) => {
      const X0 = Math.round(x0 * scale), Y0 = Math.round(y0 * scale);
      const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
      for (let y = Y0; y < Y0 + H; y++) for (let x = X0; x < X0 + W; x++) put(x, y, t);
    };
    const ellipse = (cx, cy, rx, ry, t) => {
      const CX = cx * scale, CY = cy * scale, RX = rx * scale, RY = ry * scale;
      for (let y = 0; y < START_SIZE; y++) for (let x = 0; x < START_SIZE; x++) {
        const d = ((x - CX) / RX) ** 2 + ((y - CY) / RY) ** 2;
        if (d <= 1) put(x, y, t);
      }
    };
    const scatter = (x0, y0, x1, y1, t, prob) => {
      const X0 = Math.round(x0 * scale), X1 = Math.round(x1 * scale);
      const Y0 = Math.round(y0 * scale), Y1 = Math.round(y1 * scale);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        if (h - Math.floor(h) < prob) put(x, y, t);
      }
    };
    ellipse(13, 13, 10, 9, 'broadleaf');
    rect(19, 5, 8, 7, 'mixed');
    rect(7, 22, 4, 6, 'bamboo');
    scatter(6, 6, 24, 22, 'leaf', .12);
    scatter(8, 8, 23, 21, 'deadwood', .025);
    scatter(8, 8, 23, 21, 'oldtree', .022);
    scatter(7, 7, 23, 21, 'stone', .018);
    ellipse(17, 31, 7, 4.5, 'fresh');
    for (let y = 0; y < START_SIZE; y++) for (let x = 0; x < START_SIZE; x++) {
      const gx = x + BASE_OFFSET, gy = y + BASE_OFFSET;
      if (grid[gy * n + gx] === IDX.fresh) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          const p = at(X, Y);
          if (p && grid[p[1] * n + p[0]] === IDX.grass) grid[p[1] * n + p[0]] = IDX.mud;
        }
      }
    }
    rect(24, 25, 2, 10, 'reed');
    scatter(11, 27, 22, 35, 'aquatic', .18);
    rect(4, 35, 22, 10, 'grass');
    scatter(7, 37, 23, 43, 'flower', .35);
    scatter(5, 36, 24, 43, 'shrub', .14);
    rect(27, 26, 9, 8, 'dryfarm');
    rect(27, 36, 9, 6, 'paddy');
    rect(28, 27, 3, 3, 'house');
    scatter(26, 24, 37, 43, 'shrub', .1);
    rect(30, 31, 1, 1, 'lamp');
    rect(27, 33, 1, 4, 'wall');
    rect(32, 34, 1, 2, 'stone');
    rect(34, 38, 1, 1, 'deadwood');
    for (let i = 0; i < 4; i++) rect(31 + i, 23, 1, 1, 'wall');
    // A small tidal inlet connecting to the southeast edge.
    ellipse(44, 43, 5, 4, 'tidal');
    scatter(39, 43, 48, 48, 'mudflat', .45);
    scatter(36, 45, 40, 48, 'rock', .25);
    // A short clear run between the grove and the pond shows off flowing water.
    for (let x = 17; x <= 34; x++) put(x, 36, 'stream');
    for(let y=91;y<=98;y++)for(let x=51;x<=58;x++)
      grid[y*n+x]=IDX[baseLandKindAt(x,y)||'tidal'];
    return { grid, touched };
  }

  function loadSample() {
    if (visit || state.everHosted.size > 0) {
      if (!window.confirm('铺一个示例会替换现在的岛。继续吗？')) return;
    }
    leaveWalk();lastPosition=null;Wardrobe.park(null);
    state.wardrobe=Wardrobe.read();
    const sample = makeSampleIsland();
    state.size = MAP_SIZE;
    state.substrate.fill(0); state.owners.fill(0); state.grid = sample.grid;
    state.plantKinds.fill(0);
    state.stackShrub.fill(0); state.stackGround.fill(0);
    state.touched = sample.touched;
    state.activeSize = computeActiveSize();
    state.expanding = false;
    state.capWarned = false;
    state.clearing = false;
    state.everHosted = new Set();
    state.permits = new Set(STARTER_MATERIALS);
    state.licenseSpent = 0;
    state.absent = new Set();
    state.lowStrikes = {};
    state.behaviors = {};state.weatherGifts={};
    state.revisits = {};
    document.querySelectorAll('.delivery').forEach(b=>b.classList.remove('delivery'));
    restoreOrder();state.minute=480;state.night=false;world?.setNight(false);
    state.unlockedWeathers = new Set(['春晴']);
    state.season = '春晴';
    state.animalCells = new Map();
    state.lastEval = null;
    state.logs = [];
    state.history = [];
    state.chatHistory = [];
    state.letters = [];
    state.newsId = null;
    if ($('lyra-history')?.open) $('lyra-history').close();
    closeNewsTimer();
    $('news-card').hidden = true;
    if ($('cabin-dialog').open) $('cabin-dialog').close();
    renderRack();
    renderClear();
    renderToolOptions();
    updateHintText();
    refreshWorldGrid();
    world.fitCameraSize(state.activeSize, true);
    world.setMaxGuide(false);
    evaluateIsland({ announce: false, initial: true });
    setLyra('这是一个示例岛，不是唯一答案。看看景色，再删掉几块重新搭也可以。', { force: true });
    if ($('field-journal').open) {
      buildJournalFilters();
      renderJournalGrid();
    }
  }

  // ---------- brush / input ----------
  function markTouched(x, y) {
    if (x >= 0 && y >= 0 && x < state.size && y < state.size) {
      state.touched[y * state.size + x] = 1;
    }
  }

  function soil(){return !emptyHand&&!state.clearing&&state.tool==='bare'}
  function outside(x,y){return x<0||y<0||x>=MAP_SIZE||y>=MAP_SIZE}
  function joinsLand(x,y){
    return [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>!outside(x+dx,y+dy)&&!WATER_TYPES.has(TYPE_KEYS[state.grid[(y+dy)*MAP_SIZE+x+dx]]));
  }
  // Bare soil is buildable. Water may support wetland plants.
  function overlaps(cx,cy){
    if(state.clearing||state.expanding)return false;
    if(leafOverlayPlan(cx,cy))return false;
    const stack=selectedStack();
    if(stack&&stack.code!==STACK_LEAF_CODE&&currentBrushSize()===1){
      const status=stackOverlayStatus(cy*MAP_SIZE+cx,stack);
      if(status?.host)return status.status!=='empty'&&status.status!=='same';
    }
    const b=currentBrushSize(),o=Math.floor(b/2);
    for(let y=cy-o;y<cy-o+b;y++)for(let x=cx-o;x<cx-o+b;x++){
      if(outside(x,y))continue;
      const i=y*MAP_SIZE+x,k=TYPE_KEYS[state.grid[i]];
      if(state.owners[i])return true;
      if(k==='bare'||k==='tidal'||(k==='grass'&&!(state.plantKinds[i]||state.stackShrub[i]||state.stackGround[i])))continue;
      if(!fixedMaterial()&&k===state.tool)continue;
      if((k==='fresh'||k==='stream')&&state.rack==='plant'&&['reed','aquatic','saltmarsh'].includes(state.tool))continue;
      return true;
    }
    return false;
  }
  function warnOverlap(x,y){
    if(paint?.warned)return;
    if(paint)paint.warned=true;
    const stack=selectedStack();
    if(stack&&x!=null&&currentBrushSize()===1){
      const i=y*MAP_SIZE+x,status=stackOverlayStatus(i,stack);
      if(status?.host){
        if(status.status==='light'){
          showToast(stack.layer==='shrub'
            ? stack.name+'喜光，不适合叠在浓密树冠下；可种在林缘或空地，林下灌丛可用女贞、海桐、接骨木。'
            : stack.name+'需要更多光照，不适合密林下；林下可改铺落叶、苔藓或井栏边草。');
          return;
        }
        if(status.status==='occupied'){
          showToast(stack.layer==='shrub'
            ? '这一格已经有灌丛层了；同一格只能叠一种灌丛。'
            : '这一格已经有地表层了；同一格只能铺一种落叶或地被。');
          return;
        }
        if(status.status==='same')return;
      }
    }
    showToast('这里已有景观。可以试试在树下叠放耐阴灌丛、地被或落叶，或先用「收回」移除原来的景观。');
  }
  function allowed(cx,cy){
    if(state.clearing)return true;
    const b=currentBrushSize(),o=Math.floor(b/2);
    let valid=false;
    for(let y=cy-o;y<cy-o+b;y++)for(let x=cx-o;x<cx-o+b;x++){
      if(outside(x,y)){if(fixedMaterial())return false;continue}
      const k=TYPE_KEYS[state.grid[y*MAP_SIZE+x]];
      const u=(x+y+1-150)*world.cell*Math.SQRT1_2;
      const v=(y-x-40)*world.cell*Math.SQRT1_2;
      if((Math.abs(u)<3.3&&Math.abs(v)<2.7)||(Math.abs(u)<1&&v>2&&v<8.5))return false;
      if(soil()){if(k!=='tidal'||joinsLand(x,y))valid=true;continue}
      if(k==='tidal'&&(state.tool!=='mudflat'||!joinsLand(x,y)))return false;
      if(state.rack==='plant'){
        if(['broadleaf','mixed','bamboo'].includes(state.tool)&&['mudflat','mud','rock'].includes(k))return false;
        if(state.tool==='aquatic'&&!['fresh','stream','aquatic'].includes(k))return false;
        if(WATER_TYPES.has(k)&&!['reed','aquatic','saltmarsh'].includes(state.tool))return false;
      }
      if(state.rack==='structure'&&WATER_TYPES.has(k))return false;
      valid=true;
    }
    return valid;
  }
  function preview(cell){
    world.setBrush(cell,currentBrushSize(),!!cell&&allowed(cell.x,cell.y)&&!overlaps(cell.x,cell.y));
  }
  function markEdit(i){
    const b=paint.bounds,x=i%MAP_SIZE,y=Math.floor(i/MAP_SIZE);
    b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);
    b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);
    const old=paint.snapshot.grid[i],next=state.grid[i];
    b.coast||=old===IDX.tidal||next===IDX.tidal;
    b.water||=b.coast||WATER_TYPES.has(TYPE_KEYS[old])||WATER_TYPES.has(TYPE_KEYS[next])||old===IDX.paddy||next===IDX.paddy;
    world.previewCell(i,state.clearing);
  }
  function applyBrush(cx, cy) {
    const b=currentBrushSize();
    if(fixedMaterial()&&paint?.stamp&&Math.max(Math.abs(cx-paint.stamp.x),Math.abs(cy-paint.stamp.y))<b)return false;
    if(overlaps(cx,cy)){warnOverlap(cx,cy);return false}
    if(!allowed(cx,cy))return false;
    const erase = state.clearing;
    const expanding = state.expanding;
    const planted = !erase && !expanding && state.rack==='plant' ? selectedPlant() : null;
    const plantKind = planted ? Number(planted.code.slice(1)) : 0;
    const off = Math.floor(b / 2);
    // The cabin and dock stay clear even when dragging across them.
    const home=cabinSpot();
    for(let y=cy-off;y<cy-off+b;y++)for(let x=cx-off;x<cx-off+b;x++){
      const p=world.cellCenter(x,y);
      const dx=p.x-home.x,dz=p.z-home.z;
      const u=(dx+dz)*Math.SQRT1_2,v=(dz-dx)*Math.SQRT1_2;
      if((Math.abs(u)<3.3&&Math.abs(v)<2.7)||(Math.abs(u)<1&&v>2&&v<8.5))return false;
    }
    if (fixedMaterial()) {
      if (!isActiveCell(cx-off,cy-off) || !isActiveCell(cx-off+b-1,cy-off+b-1)) return false;

      if (paint) paint.stamp = {x:cx,y:cy};
    }
    const leafPlan=!erase&&!expanding?leafOverlayPlan(cx,cy):null;
    if(leafPlan){
      let changed=false;
      for(const i of leafPlan.cells){
        if(state.stackGround[i]===STACK_LEAF_CODE)continue;
        state.stackGround[i]=STACK_LEAF_CODE;
        markEdit(i);
        state.touched[i]=1;
        changed=true;
      }
      return changed;
    }
    const stack=selectedStack();
    if(!erase&&!expanding&&stack&&stack.code!==STACK_LEAF_CODE&&b===1){
      const i=cy*MAP_SIZE+cx,status=stackOverlayStatus(i,stack);
      if(status?.host){
        if(status.status==='same')return false;
        if(status.status==='empty'){
          state.touched[i]=1;
          if(stack.layer==='shrub')state.stackShrub[i]=stack.code;
          else state.stackGround[i]=stack.code;
          markEdit(i);
          if(paint)paint.stamp={x:cx,y:cy};
          return true;
        }
      }
    }
    let changed = false;
    if(erase){
      const restore=i=>{
        if(paint.erased.has(i)||paint.layerCleared.has(i))return;
        if(!paint.removeLand&&!state.owners[i]&&!state.plantKinds[i]&&
          (state.grid[i]===IDX.grass||state.grid[i]===IDX.bare))return;
        paint.erased.add(i);
        const below=state.substrate[i],base=baseLandKindAt(i%MAP_SIZE,Math.floor(i/MAP_SIZE));
        // Old saves did not record the grass beneath plants on reclaimed land.
        const onFill=!base&&state.grid[i]!==IDX.tidal&&(state.plantKinds[i]||state.owners[i]||![IDX.bare,IDX.grass,IDX.mudflat].includes(state.grid[i]));
        const type=below?below-1:onFill?IDX.grass:IDX[base||'tidal'];
        if(!state.owners[i]&&state.grid[i]===type&&!state.touched[i]&&!state.plantKinds[i]&&!state.stackShrub[i]&&!state.stackGround[i])return;
        state.grid[i]=type;
        state.touched[i]=below||onFill?1:0;
        state.owners[i]=state.substrate[i]=state.plantKinds[i]=0;
        state.stackShrub[i]=state.stackGround[i]=0;
        markEdit(i);changed=true;
      };
      for(let y=cy-off;y<cy-off+b;y++)for(let x=cx-off;x<cx-off+b;x++){
        if(outside(x,y)||!isActiveCell(x,y))continue;
        const i=y*MAP_SIZE+x,owner=state.owners[i];
        {
          if(paint.erased.has(i))continue;
          if(state.stackShrub[i]||state.stackGround[i]){
            if(paint.layerCleared?.has(i))continue;
            if(state.stackShrub[i])state.stackShrub[i]=0;
            else state.stackGround[i]=0;
            paint.layerCleared.add(i);markEdit(i);
            changed=true;
            continue;
          }
          if(!owner){restore(i);continue;}
        }
        const anchor=owner-1;
        // A multi-cell trunk must not take its understory with it.
        let protectedLayer=false;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
          const j=anchor+dy*MAP_SIZE+dx;
          if(state.owners[j]===owner&&(state.stackGround[j]||state.stackShrub[j]||paint.layerCleared.has(j)))protectedLayer=true;
        }
        if(protectedLayer)continue;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
          const j=anchor+dy*MAP_SIZE+dx;
          if(state.owners[j]===owner)restore(j);
        }
      }
      return changed;
    }
    for (let y = cy - off; y <= cy + (b - 1 - off); y++) {
      for (let x = cx - off; x <= cx + (b - 1 - off); x++) {
        if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
        if (!soil()&&!expanding && !isActiveCell(x, y)) continue;
        if(soil()&&state.grid[y*MAP_SIZE+x]===IDX.tidal&&!joinsLand(x,y))continue;
        const i = y * MAP_SIZE + x;
        if (expanding) {
          if (state.grid[i] !== IDX.tidal) continue;
          let touchesLand = false;
          for (let dy = -1; dy <= 1 && !touchesLand; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= MAP_SIZE || ny >= MAP_SIZE) continue;
              if (!WATER_TYPES.has(TYPE_KEYS[state.grid[ny * MAP_SIZE + nx]])) {
                touchesLand = true;
                break;
              }
            }
          }
          if (!touchesLand) continue;
          state.grid[i] = IDX.grass;
          state.plantKinds[i] = 0;
          state.stackShrub[i] = 0;
          state.stackGround[i] = 0;
          markTouched(x, y);markEdit(i);
          changed = true;
          continue;
        }
        const building=state.rack==='structure'&&b>1&&fixedMaterial();
        const type=building&&(x!==cx||y!==cy)?IDX.bare:IDX[state.tool];
        if(!fixedMaterial()&&state.grid[i]===type&&!state.plantKinds[i])continue;
        const previous=TYPE_KEYS[state.grid[i]];
        if((previous==='bare'&&state.touched[i])||(previous==='grass'&&state.touched[i]&&!state.plantKinds[i])||previous==='fresh'||previous==='stream'){
          state.substrate[i]=state.grid[i]+1;
        }
        if(fixedMaterial()&&b>1)state.owners[i]=cy*MAP_SIZE+cx+1;
        state.touched[i]=1;
        state.plantKinds[i]=plantKind;
        changed=true;
        state.grid[i]=type;
        normalizeStackAt(i);markEdit(i);
      }
    }
    return changed;
  }

  function paintLine(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    let changed = false;
    if (steps === 0) return applyBrush(to.x, to.y);
    for (let i = 1; i <= steps; i++) {
      const x = Math.round(from.x + dx * i / steps);
      const y = Math.round(from.y + dy * i / steps);
      changed = applyBrush(x, y) || changed;
    }
    return changed;
  }

  function beginPaint(e) {
    if(world.walking||photo)return false;
    const cell = world.pickCell(e.clientX, e.clientY);
    if (!cell) return false;
    if(overlaps(cell.x,cell.y)){warnOverlap(cell.x,cell.y);return false}
    if(!allowed(cell.x,cell.y)){
      showToast(soil()?'从紧挨岸边的水格开始铺土。':state.tool==='aquatic'?'先挖一片淡水，再种水生植物。':'整个占地都要放在合适的地面上，海边可先铺土块。');
      return false;
    }
    world.cancelGuide();
    const snap = snapshot();
    paint = {
      pointerId: e.pointerId,
      last: cell, stamp: null, erased:new Set(), layerCleared:new Set(),
      changed:false, snapshot: snap,bounds:{x0:MAP_SIZE,y0:MAP_SIZE,x1:0,y1:0,water:false,coast:false},
    };
    const start=cell.y*MAP_SIZE+cell.x;
    paint.removeLand=state.clearing&&!state.plantKinds[start]&&!state.owners[start]&&
      !state.stackGround[start]&&!state.stackShrub[start]&&
      (state.grid[start]===IDX.grass||state.grid[start]===IDX.bare);
    paint.changed=applyBrush(cell.x,cell.y);
    preview(cell);
    return true;
  }

  let buildSteps=0;
  function endPaint() {
    if (!paint) return;
    const { changed, snapshot: snap,bounds } = paint;
    world.clearStroke();
    paint = null;
    if (!changed) {
      if (state.expanding) showToast('要从现有的海岸往海里拖；点空海面不会长地。');
      return;
    }
    world.cancelGuide();Wardrobe.work(state.clearing?'clear':state.tool);
    window.islandSound(state.clearing?'clear':state.tool);
    pushHistory(snap);
    const resized = updateActiveSize();
    if(soil()&&!state.grid.includes(IDX.tidal))showToast('岛上的方块已达到上限。');
    else if(soil()&&state.activeSize===MAX_SIZE&&!state.capWarned){
      state.capWarned=true;showToast('这一侧已到地图边缘，其他海岸还可以继续铺土。');
    }

    refreshWorldGrid(bounds);
    evaluateIsland({ announce: true });
    if(!tourActive&&state.settings.mode==='detailed'&&++buildSteps>=3){
      buildSteps=0;
      const target=SPECIES_BY_ID.get(taskTarget);
      const tip=target&&!state.everHosted.has(target.id)&&target.id!==visit?.id
        ?'想吸引'+target.name+'的话，'+buildAdvice(target):currentLyraHint();
      if(tip&&($('lyra-dialogue').hidden||lyraState.lines[lyraState.index]!==tip))showLyraLines([tip],{replace:true});
    }
    if (state.expanding) {
      if (state.activeSize >= MAX_SIZE) noteCapReached();
    } else if(resized&&!world.walking){
      world.updateBuildLimit(state.activeSize);
    }
    updateHeader();
    updateCabin();
    updateHintText();
    world.setBrush(null, state.brush, false);
  }

  function lyraContext() {
    let plan = null;
    try { plan = state.lastEval ? taskPlan() : null; } catch (_) { plan = null; }
    const adviceSpeech = plan&&!testing?plan.title+'。'+plan.speech:hintSpeech();
    return {
      version: '3.0',
      hosted: state.everHosted.size,
      total: SPECIES.length,
      everHosted: state.everHosted,
      absent: state.absent,
      lostAnimals: state.absent,
      visit: visit ? {
        id: visit.id,
        name: SPECIES_BY_ID.get(visit.id)?.name || '',
        left: visit.left,
        revisit: !!visit.revisit,
        returning: !!visit.returning,
      } : null,
      hasPending: !!visit,
      waitingCount: waiting.size,
      season: weatherName(state.season),
      clockLabel: (state.night ? '☾ ' : '☀ ') + [Math.floor(state.minute / 60), state.minute % 60].map(v => String(v).padStart(2, '0')).join(':'),
      timeRate,
      night: !!state.night,
      permits: state.permits,
      materialsUnlocked: state.permits.size,
      currentTask: plan,
      nextAdviceGeneral: adviceSpeech,
      nextAdvice: adviceSpeech,
      attractionHints,
      speciesAdvice: id => {
        const sp = SPECIES_BY_ID.get(id);
        if (!sp) return '';
        if (visit?.id === id) return visitHint(sp);
        if (isAway(id)) return '已经记录过，现在暂时离岛了。把住处恢复到它喜欢的样子，它会再回来。';
        return buildAdvice(sp);
      },
      room: !!world?.indoors,
      tutorialActive: !$('island-tour').hidden,
      currentSpecies: taskTarget || visit?.id || '',
      testing,
      sample: new URLSearchParams(location.search).get('sample') === '1',
    };
  }

  function currentLyraHint(){
    return state.settings.mode==='quiet'?'':hintSpeech();
  }

  function applyWelcomeCopy() {
    const context = lyraContext();
    const intro = $('welcome-project');
    if (intro) intro.textContent = window.LyraVoice?.projectIntro?.(context) || '《潮汐手记》把上海湿地的潮汐、城市野生动物和长期观测记录，缩成一座能亲手搭的小岛：为不同动物留下它们真正需要的水面、岸边和隐蔽处。';
    const list = $('welcome-steps');
    const steps = window.LyraVoice?.welcomeSteps?.(context) || [];
    if (list && steps.length) {
      list.replaceChildren(...steps.map(text => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
      }));
    }
  }

  let lyraChatIntroShown = false;
  function formatLyraChatStamp(at) {
    const date = new Date(Number(at) || 0);
    if (!at || Number.isNaN(date.getTime())) return '';
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    const clock = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
    return sameDay ? clock : `${date.getMonth() + 1}/${date.getDate()} ${clock}`;
  }
  function recordLyraChat(role, text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    state.chatHistory.push({ role, text: clean, at: Date.now() });
    if (state.chatHistory.length > 200) state.chatHistory.splice(0, state.chatHistory.length - 200);
    if ($('lyra-history')?.open) renderLyraHistory();
    saveIsland();
  }
  function renderLyraHistory() {
    const log = $('lyra-history-log'), empty = $('lyra-history-empty');
    if (!log) return;
    const items = state.chatHistory || [];
    if (empty) empty.hidden = items.length > 0;
    log.replaceChildren(...items.map(item => {
      const row = document.createElement('div');
      row.className = 'lyra-history-row' + (item.role === 'me' ? ' mine' : '');
      const who = document.createElement('strong');
      who.textContent = item.role === 'me' ? '我' : 'Lyra';
      const text = document.createElement('p');
      text.textContent = item.text;
      row.append(who, text);
      const stamp = formatLyraChatStamp(item.at);
      if (stamp) {
        const time = document.createElement('time');
        time.textContent = stamp;
        row.append(time);
      }
      return row;
    }));
    log.scrollTop = log.scrollHeight;
  }
  function openLyraHistory() {
    renderLyraHistory();
    const dialog = $('lyra-history');
    if (dialog && !dialog.open) dialog.showModal();
  }
  function talkToLyra(){
    const dialog=$('lyra-chat'),log=$('chat-log'),input=$('chat-input'),actor=world.lyra||{};
    if(dialog.open)return;
    if(document.pointerLockElement)document.exitPointerLock();
    closeLyraDialogue();
    actor.chatting=true;
    const activity=actor.inside?actor.mode:actor.explore?.phase==='walk'?'walk':actor.explore?.action||actor.outsideAction;
    const work={desk:'我在把今天看到的动物画进手记。你也可以翻翻背后的书架。',bed:'我在读一本夜行动物图鉴。你猜，壁虎为什么喜欢守在灯旁？飞来的小虫正好是它的晚餐。',walk:'我正在沿小径找新脚印。一起走一段吗？',paint:'我在画海岸线。潮水每退一点，画上的滩涂就得再添一笔。',notes:'我在记刚才听见的鸟叫。你有什么新发现？',telescope:'我在用望远镜看远处的访客。'}[activity]||'我在听海风。';
    function say(line,mine=false,remember=true){
      const p=document.createElement('p');
      p.className=mine?'mine':'';p.textContent=line;log.append(p);log.scrollTop=log.scrollHeight;
      if(remember)recordLyraChat(mine?'me':'lyra',line);
    }
    function refreshTopics(suggestions){
      const box=$('chat-topics');
      if(!box)return;
      const list=(Array.isArray(suggestions)&&suggestions.length?suggestions:['狗獾怎么还没来？',...(window.LyraLibrary?.suggestions?.(lyraContext())||[])]).slice(0,5);
      box.replaceChildren(...list.map(label=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=label;
        return button;
      }));
    }
    let lastSpecies=null,lastArea='',box=null;
    const scope=document.createElement('button'),clear=document.createElement('button');
    const bar=document.createElement('div');
    bar.style.cssText='display:flex;gap:6px;flex-wrap:wrap';
    for(const b of [scope,clear]){
      b.type='button';
      b.style.cssText='border:1px solid #b9c7a0;background:#edf1db;color:#345947;border-radius:18px;padding:5px 12px;font-size:13px;cursor:pointer';
      bar.append(b);
    }
    $('chat-scope')?.remove();
    bar.id='chat-scope';
    $('chat-topics').before(bar);
    const originalPlaceholder=input.placeholder;
    function setBox(value){
      box=value;lastArea='';
      scope.textContent=box?'重新框选 · '+box.w+' × '+box.h+' 格':'在地图上框选区域';
      clear.hidden=!box;clear.textContent='切回全岛';
      input.placeholder=box?'输入动物名，或问这里适合吸引谁':originalPlaceholder;
    }
    setBox(null);
    clear.onclick=()=>{setBox(null);refreshTopics();input.focus()};
    scope.onclick=()=>pickHabitatArea(box,value=>{
      setBox(value);
      refreshTopics(['这里适合吸引谁？',...(lastSpecies?[lastSpecies.name+'还缺什么？']:['狗獾还缺什么？'])]);
      input.focus();
    });
    function ask(q){
      if(!q)return;
      if(box&&/全岛/.test(q))setBox(null);
      if(box&&!SPECIES.some(s=>q.includes(s.name))&&/吸引谁|吸引哪|能吸引哪些|谁会来|适合哪|适合谁|哪些动物|什么动物|推荐|适合什么|吸引什么|能来什么/.test(q)){
        const picks=suggestAreaVisitors(box);
        say(picks.length?'这片区域可以考虑：'+picks.map(p=>p.name+(p.ready?'（已满足来访条件）':'（还需改善）')).join('、')+'。点名字看具体条件。':'这片区域暂时没有匹配的未入住动物，可以扩大范围，或输入想吸引的动物名。');
        refreshTopics(picks.map(p=>p.name+'还缺什么？'));return;
      }
      const follow=!box&&lastArea&&/这片|那片|这里|那里|还差|还缺|还要/.test(q)&&!/[南北东西溪]|上方|下方|左边|右边|全岛/.test(q);
      const query=follow?lastArea+' '+q:q;
      const custom=habitatQuestion(query,lastSpecies,box);
      if(custom){
        lastSpecies=custom.sp;
        const direction=query.replaceAll(custom.sp.name,'').replaceAll('东西','').match(/东北|西北|东南|西南|南|北|东|西|下方|下面|上方|上面|左边|右边/)?.[0]||'';
        lastArea=(/溪|河流/.test(query)?'溪流':'')+direction;
        if(!state.everHosted.has(lastSpecies.id)){taskTarget=lastSpecies.id;buildSteps=0;refreshTasks();}
        say(custom.text);refreshTopics(custom.suggestions);return;
      }
      const context=lyraContext();
      let result;
      if(window.LyraLibrary?.answer){
        result=window.LyraLibrary.answer(q,context);
      }else{
        result={text:'我的回答库还在加载，稍等一下再来问我吧。',suggestions:['这个游戏是什么？','新手第一步做什么？','怎么保存和暂停？']};
      }
      say(result?.text||'我一时没想好怎么回答，换个问法再试试？');
      refreshTopics(result?.suggestions);
    }
    const send=q=>{if(!q)return;say(q,true);ask(q);input.value='';input.focus();};
    $('chat-send').onsubmit=e=>{e.preventDefault();send(input.value.trim())};
    $('chat-topics').onclick=e=>{if(e.target.tagName==='BUTTON')send(e.target.textContent)};
    dialog.onclose=()=>{actor.chatting=false;input.value='';input.placeholder=originalPlaceholder;bar.remove()};
    log.replaceChildren();dialog.show();
    const context=lyraContext();
    if(!lyraChatIntroShown && window.LyraVoice?.projectIntro){
      say(window.LyraVoice.projectIntro(context), false, false);
      lyraChatIntroShown=true;
    }
    say(work, false, false);
    refreshTopics();
    requestAnimationFrame(clampLyraChatPosition);
  }

  function onCanvasPointerDown(e) {
    if(paint||orbit)return;
    if(e.pointerType==='mouse'&&![0,1,2].includes(e.button))return;
    const pan=!world.walking&&!photo&&(e.button===2||e.button===1||e.shiftKey);
    if(e.button===1&&!pan)return;
    if(pan||e.button===2||world.walking||photo||(emptyHand&&!state.clearing&&!state.expanding)){
      e.preventDefault();
      const radius=e.pointerType==='touch'?38:22;
      const second=e.button===0&&pendingTap&&e.timeStamp-pendingTap.time<=560&&
        Math.hypot(e.clientX-pendingTap.x,e.clientY-pendingTap.y)<=radius?pendingTap:null;
      clearTap();
      orbit = { pan,second,click:!pan&&e.button===0, distance:0, pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      world.canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    const cell = world.pickCell(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();
    world.canvas.setPointerCapture?.(e.pointerId);
    if (beginPaint(e)) {
      e.stopPropagation();
    }
  }

  function onCanvasPointerMove(e) {
    if(world.indoors&&!orbit){
      if(!modalDialogOpen()){
        world.canvas.style.cursor = (world.hitsWallMap(e.clientX,e.clientY)||world.hitsShelf(e.clientX,e.clientY)) ? 'pointer' : '';
      }
      return;
    }
    if((!orbit&&emptyHand&&!state.clearing&&!state.expanding))return;
    if (orbit) {
      if (e.pointerId !== orbit.pointerId) return;
      const dx = e.clientX - orbit.x, dy = e.clientY - orbit.y;
      orbit.distance=Math.max(orbit.distance,Math.hypot(dx,dy));
      if(orbit.click&&orbit.distance<(e.pointerType==="touch"?16:8))return;
      if(orbit.pan)world.panView(orbit.x,orbit.y,e.clientX,e.clientY);
      else if(photo)rotatePhoto(dx,dy);else if(world.following||world.indoors)world.walkLook(dx,dy);
      else world.rotate(dx, dy);
      orbit.x = e.clientX; orbit.y = e.clientY;
      return;
    }
    if (paint && e.pointerId === paint.pointerId) {
      const cell = world.pickCell(e.clientX, e.clientY);
      const rect=world.canvas.getBoundingClientRect();
      if(!cell||e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom){
        paint.last=null;world.setBrush(null,1,false);return;
      }
      if(paint.last&&cell.x===paint.last.x&&cell.y===paint.last.y)return;
      const changed=paint.last?paintLine(paint.last,cell):applyBrush(cell.x,cell.y);
      paint.changed = paint.changed || changed;
      paint.last = cell;
      preview(cell);
      return;
    }
    const cell = world.pickCell(e.clientX, e.clientY);
    preview(cell);
  }

  function onCanvasPointerUp(e) {
    if (orbit && e.pointerId === orbit.pointerId) {
      if(orbit.click&&orbit.distance<(e.pointerType==="touch"?16:8)){
        if(e.type==='pointerup')mapTap(e,orbit.second);
      }
      orbit = null;
      try { world.canvas.releasePointerCapture?.(e.pointerId); } catch (_) { /* noop */ }
      return;
    }
    if (paint && e.pointerId === paint.pointerId) {
      try { world.canvas.releasePointerCapture?.(e.pointerId); } catch (_) { /* noop */ }
      endPaint();
    }
  }

  function onCanvasPointerLeave() {
    if (!paint && !orbit) world.setBrush(null, state.brush, false);
  }

  function bindCanvas() {
    const canvas = world.canvas;

    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    canvas.addEventListener('pointermove', onCanvasPointerMove);
    canvas.addEventListener('pointerup', onCanvasPointerUp);
    canvas.addEventListener('pointercancel', onCanvasPointerUp);
    canvas.addEventListener('pointerleave', onCanvasPointerLeave);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      if(paint)return;
      if(photo)rotatePhoto(0,0,e.deltaY);else if(world.following||world.indoors)world.walkZoom(e.deltaY);
      else world.zoom(e.deltaY,e.clientX,e.clientY);
    }, { passive: false });
  }

  // ---------- settings ----------
  function bindSettings() {
    document.querySelectorAll('.mode-seg button').forEach(btn=>btn.onclick=()=>switchHints(btn.dataset.mode));
    $('announce-guests').addEventListener('change', () => {
      state.settings.announceGuests = $('announce-guests').checked;
      saveSettings();
    });
  }

  // ---------- boot ----------
  async function init() {
    if(slotKey&&!replay){
      document.title='临时岛 · '+localSlot;
      $('pause-title-return').textContent='存档并重新载入临时岛';
    }
    loadSettings();
    lastSaveAt = Number(safeGet(SAVE_STAMP_KEY)) || null;
    const params = new URLSearchParams(location.search);
    const requestSample = params.get('sample') === '1';
    const forceFresh = params.get('fresh') === '1';
    const skipOpening = testing || requestSample || forceFresh;
    startupGate = !skipOpening;
    introActive = startupGate;
    if (skipOpening) document.documentElement.dataset.skipOpening = 'true';
    const loaded = (testing||!skipOpening)&&loadIsland();
    pendingTitleWelcome = !loaded && !requestSample && startupGate;
    let queuedChoice=null;
    if(startupGate){
      const summary=$('save-summary'),resume=$('continue-game'),fresh=$('new-game');
      resume.disabled=!loaded;
      summary.textContent=loaded?'本机存档 · 已记录 '+state.everHosted.size+' / 47 种':'尚无存档 · 从新游戏开始';
      if(loaded&&!replay)fresh.textContent='独立新旅程';
      const queue=value=>{queuedChoice=value;summary.textContent='正在准备岛屿…'};
      resume.onclick=()=>queue(false);fresh.onclick=()=>queue(true);
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    }
    if (!loaded) {
      const starter = requestSample ? makeSampleIsland() : makeStarter();
      state.size = MAP_SIZE;
      state.substrate.fill(0); state.owners.fill(0); state.grid = starter.grid;
      state.plantKinds.fill(0);
      state.stackShrub.fill(0); state.stackGround.fill(0);
      state.touched = starter.touched;
      state.activeSize = START_SIZE;
      state.expanding = false;
      state.capWarned = false;
      state.everHosted = new Set();
      state.permits = new Set(STARTER_MATERIALS);
      state.licenseSpent = 0;
      state.absent = new Set();
      state.lowStrikes = {};
      state.behaviors = {};state.weatherGifts={};
      state.revisits = {};
      state.chatHistory = [];
      state.letters = [];
      if ($('lyra-history')?.open) $('lyra-history').close();
      document.querySelectorAll('.delivery').forEach(b=>b.classList.remove('delivery'));
    restoreOrder();state.minute=480;state.night=false;world?.setNight(false);
    state.unlockedWeathers = new Set(['春晴']);
      state.season = '春晴';
      state.animalCells = new Map();
      state.lastEval = null;
      state.logs = [];
    }

    state.activeSize = computeActiveSize();
    state.expanding = false;
    state.capWarned = state.activeSize >= MAX_SIZE;

    world = window.World3D.init($('scene'), {
      typeKeys: TYPE_KEYS,
      typeIndex: IDX,
    });
    window.islandWorld = world;
    window.addEventListener('keydown',e=>{
      if(e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]'))return;
      if(!world.walking||world.following||world.indoors||e.altKey||e.ctrlKey||e.metaKey||modalDialogOpen())return;
      if(/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright)$/i.test(e.key))enterView(true);
    });


    DATA.types.grass.name='草地';DATA.types.bare.name='土块';
    initHud();warmJournal();
    initMaterialLibrary();
    initTestPanel();
    syncLyraPortrait();
    installTour();
    $('start-build').onclick=()=>{
      $('welcome').close();if(world.indoors)world.exitRoom();leaveWalk();disarm();
      $('tour-start').click();
    };
    // The welcome copy is filled from LyraVoice after the first island evaluation.
    // The cabin only belongs to the player's side of the shore; it scores nothing.
    renderRack();
    renderBrush();
    renderClear();
    renderToolOptions();
    bindCanvas();
    bindSettings();

    world.setIsland(state.grid,MAP_SIZE,state.season,state.touched,state.plantKinds,state.stackShrub,state.stackGround);
    const spot = cabinSpotFor(START_SIZE);
    world.setCabin(spot.x, spot.z, spot.rotation);
    world.fitCameraSize(state.activeSize, true);
    Wardrobe.init({world,state,giftSummary,save:saveIsland,update:updateEcoScore,toast:showToast});giftSummary();syncView();
    if (state.night) world.setNight(true);

    evaluateIsland({ announce: false, initial: true });
    unlockWeathersForSpecies([...state.everHosted], { announce: false });
    if(!loaded)saveIsland();
    refreshUI();
    world.prepareScene();
    applyWelcomeCopy();
    if(!testing&&!loaded&&!requestSample&&!startupGate)$('tour-start').click();

    // UI events
    $('rack-tabs').addEventListener('click', e => {
      const b = e.target.closest('button[data-rack]');
      if (b){setRack(b.dataset.rack);b.classList.remove('delivery');if(!$('rack-tabs').querySelector('.delivery'))$('basket-btn').classList.remove('delivery')}
    });
    $('brush-buttons').addEventListener('click', e => {
      const b = e.target.closest('button[data-brush]');
      if (!b) return;
      state.brush = Number(b.dataset.brush);
      renderBrush();
      if (paint) world.setBrush(paint.last, currentBrushSize(), true);
    });
    $('undo-btn').addEventListener('click', undo);
    $('clear-btn').addEventListener('click', () => {
      if (state.expanding) exitExpandMode({ quiet: true });
      if(!state.clearing&&!constructionView())return;
      state.clearing = !state.clearing;emptyHand=true;
      if(state.clearing){state.brush=1;renderBrush();}
      renderRack();
      renderClear();
      renderToolOptions();
      updateHintText();
      if (state.clearing) {
        setLyra('收回工具：点中景观即可移除，多格植物和构件会整件收回。再点一次“收回中”退出。', { force: true });
      }
    });
    $('view-btn').onclick=leaveWalk;
    $('follow-btn').onclick=()=>{
      if(world.following)return leaveWalk();
      if(world.indoors)return showToast('请先走出木屋');
      if(state.expanding)exitExpandMode({quiet:true});
      enterView(true);
    };
    $('guide-status').onclick=()=>world.cancelGuide();
    window.addEventListener('guide-end',e=>{
      $('guide-status').hidden=true;
      queueMicrotask(()=>{if(world.walking&&!world.following&&!world.indoors&&!world.guiding)leaveWalk()});
      if(e.detail==='blocked')showToast('前方有障碍，请重新选择落脚点');
      if(e.detail==='arrived')showToast('已到达引路终点');
    });
    setInterval(()=>{
      if(world.guiding)$('guide-status').textContent='引路中 · 还剩 '+Math.ceil(world.guideDistance)+' 米';
    },180);
    $('expand-btn').addEventListener('click', toggleExpandMode);
    $('cabin-expand').addEventListener('click', () => {
      if ($('cabin-dialog').open) $('cabin-dialog').close();
      if (state.expanding) exitExpandMode();
      else enterExpandMode();
    });
    $('enter-room').onclick=enterHouse;
    // The archive-shelf script binds this too; the panel action stays reliable
    // even if that script fails to load or the button is re-rendered.
    $('shelf-prompt').addEventListener('click', () => {
      if (!$('caretaker-wall').open) window.openArchiveShelf?.();
    });

    window.addEventListener('cabin-crossing',({detail:inside})=>{
      mapDirty=true;
      document.body.classList.toggle('indoors',inside);
      if(inside){
        syncView();
        showLyraLines(['点墙上的地图，可以查看上海的观测记录。点书架，还能翻阅动物档案哦！'],{replace:true,force:true,cabinWelcome:true});
        updateHintText();
      }else{
        syncView();
        world.canvas.style.cursor='';
        updateHintText();
      }
    });
    $('eco-btn').onclick=()=>showToast(ecoScoreDetail(), 5200);
    $('pause-btn').addEventListener('click', openPausePanel);
    $('pause-resume').addEventListener('click', closePausePanel);
    $('pause-save').addEventListener('click', () => saveFromPause());
    $('pause-title-return').addEventListener('click', () => {
      saveIsland();
      setPaused(false);
      $('pause-dialog').close();
      // Drop dev-only query switches (sample/dev/fresh) so the reload really
      // lands on the title screen instead of skipping the opening again.
      if(slotKey||replay)location.reload();else location.href = location.pathname;
    });
    $('pause-dialog').addEventListener('close', () => {
      if (paused) setPaused(false);
    });
    window.addEventListener('keydown', e => {
      const target = e.target;
      const typing = target instanceof HTMLElement && !!target.closest('input, textarea, select, [contenteditable="true"]');
      const modifier = e.ctrlKey || e.metaKey;
      if (modifier && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (startupGate || introActive) return;
        saveFromPause();
        return;
      }
      if (modifier || e.altKey || e.key.toLowerCase() !== 'p' || typing) return;
      const openDialog = blockingDialog();
      if (openDialog && openDialog.id !== 'pause-dialog') return;
      if (startupGate || introActive) return;
      e.preventDefault();
      if (paused) closePausePanel();
      else openPausePanel();
    });
    $('lyra-avatar').addEventListener('click', () => {
      const unread = $('lyra-unread');
      if (unread) unread.hidden = true;
      openHelp();
    });
    $('lyra-history-open').onclick = openLyraHistory;
    $('lyra-next').addEventListener('click', lyraAdvance);
    $('lyra-close').addEventListener('click', closeLyraDialogue);
    $('lyra-dialogue').addEventListener('click', event => {
      if (event.target.closest('button')) return;
      lyraAdvance();
    });
    const lyraChat = $('lyra-chat');
    let lyraChatDrag = null;
    let lyraChatSuppressClickUntil = 0;
    lyraChat.addEventListener('click', event => {
      if (performance.now() < lyraChatSuppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
    lyraChat.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      if (event.target.closest('button,input,a,select,textarea,label,form')) return;
      const rect = lyraChat.getBoundingClientRect();
      lyraChatDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        left: rect.left,
        top: rect.top,
        moved: false,
      };
      lyraChat.setPointerCapture(event.pointerId);
    });
    lyraChat.addEventListener('pointermove', event => {
      if (!lyraChatDrag || lyraChatDrag.pointerId !== event.pointerId) return;
      const dx = event.clientX - lyraChatDrag.startX;
      const dy = event.clientY - lyraChatDrag.startY;
      if (!lyraChatDrag.moved && Math.hypot(dx, dy) < 5) return;
      lyraChatDrag.moved = true;
      lyraChat.classList.add('dragging');
      const rect = lyraChat.getBoundingClientRect();
      const margin = 8;
      const left = Math.min(Math.max(margin, lyraChatDrag.left + dx),
        Math.max(margin, innerWidth - rect.width - margin));
      const top = Math.min(Math.max(margin, lyraChatDrag.top + dy),
        Math.max(margin, innerHeight - rect.height - margin));
      lyraChat.style.left = left + 'px';
      lyraChat.style.top = top + 'px';
      lyraChat.style.right = 'auto';
      lyraChat.style.bottom = 'auto';
      lyraChat.style.transform = 'none';
    });
    const endLyraChatDrag = event => {
      if (!lyraChatDrag || (event && lyraChatDrag.pointerId !== event.pointerId)) return;
      const dragged = lyraChatDrag.moved;
      const pointerId = lyraChatDrag.pointerId;
      lyraChatDrag = null;
      lyraChat.classList.remove('dragging');
      if (lyraChat.hasPointerCapture(pointerId)) lyraChat.releasePointerCapture(pointerId);
      if (dragged) lyraChatSuppressClickUntil = performance.now() + 320;
    };
    lyraChat.addEventListener('pointerup', endLyraChatDrag);
    lyraChat.addEventListener('pointercancel', endLyraChatDrag);
    window.addEventListener('resize', clampLyraChatPosition);
    $('journal-btn').addEventListener('click', () => openJournal());
    $('journal-read-archive').addEventListener('click', () => {
      if (!selectedRecord) return;
      syncAtlasDiscoveries();
      if (window.openWildlifeAtlas) window.openWildlifeAtlas(selectedRecord, 'journal');
      else window.openArchiveShelf?.();
    });
    $('news-open').addEventListener('click', () => {
      if (state.newsId) openJournal(state.newsId);
      $('news-card').hidden = true;
    });

    $('cabin-sample').addEventListener('click', loadSample);
    $('cabin-restart').addEventListener('click', restartIsland);

    // One game day takes six minutes. The clock button cycles 1×→2×→5×→10×→1×.
    const clockButton=$('day-btn');
    const CLOCK_RATES=[2,5,10,1];
    if([1,2,5,10].includes(state.settings.clockRate))timeRate=state.settings.clockRate;
    function changeRate(rate){
      timeRate=rate;
      state.settings.clockRate=rate;
      saveSettings();
      clockButton.classList.toggle('fast',rate>1);
      clockButton.dataset.speed=rate>1?'×'+rate:'';
      clockButton.setAttribute('aria-label','游戏时间 ×'+rate+'，点击切换速度');
      daylight();
      tickVisits();
    }
    clockButton.removeAttribute('aria-pressed');
    clockButton.addEventListener('click',()=>{
      const index=CLOCK_RATES.indexOf(timeRate);
      changeRate(CLOCK_RATES[(index+1)%CLOCK_RATES.length]||1);
    });
    clockButton.oncontextmenu=e=>e.preventDefault();
    let lastTick=Date.now();
    let lastLight=-1;
    function daylight(){
      if(startupGate || introActive || paused || $('found').open){ lastTick=Date.now(); clockButton.textContent=(state.night?'☾ ':'☀ ')+[Math.floor(state.minute/60),state.minute%60].map(v=>String(v).padStart(2,'0')).join(':'); return; }
      const now=Date.now();
      const ticks=Math.max(0,Math.floor((now-lastTick)/250));
      lastTick+=ticks*250;
      state.minute=(state.minute+ticks*timeRate)%1440;
      const minute=state.minute;
      const level=Math.max(0,Math.min(1,(Math.abs(minute-720)-300)/120));
      const night=minute<360||minute>=1080;
      if(night!==state.night){state.night=night;world.setNight(night);syncLyraPortrait();if($('field-journal').open)showJournalDetail(selectedRecord)}
      world.setDusk(level,minute);
      if(Math.abs(level-lastLight)>=.03||level!==lastLight&&(level===0||level===1)){
        lastLight=level;mapDirty=true;
      }
      $('day-btn').textContent=(night?'☾ ':'☀ ')+[Math.floor(minute/60),minute%60].map(v=>String(v).padStart(2,'0')).join(':')+(timeRate>1?' ×'+timeRate:'');
    }
    changeRate(timeRate);
    daylight();
    setInterval(daylight,250);
    setInterval(()=>{tickVisits();checkBehaviorNews(performance.now());},250);
    setInterval(updateVisitBadge,1000);
    document.addEventListener('visibilitychange',()=>{lastVisitTick=null});
    $('visit-button').onclick=()=>{
      const box=$('visit-mail');
      box.hidden=!box.hidden;
      if(!box.hidden)markLettersRead();
      dismissLetter();waitingLabel();
      $('visit-button').setAttribute('aria-expanded',String(!box.hidden));
    };
    window.openIslandRecord=id=>{
      if(!SPECIES_BY_ID.has(id))return;
      syncAtlasDiscoveries();
      if (window.openWildlifeAtlas) window.openWildlifeAtlas(id, 'wall');
      else openJournal(id);
    };
    // Dialogs
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dlg = $(btn.dataset.close);
        if (dlg?.open) dlg.close();
      });
    });
    const journalDialog=$('field-journal');
    journalDialog.addEventListener('click', e => {
      if (e.target === journalDialog) closeJournal();
    });
    journalDialog.addEventListener('cancel', e => {
      e.preventDefault();
      closeJournal();
    });
    journalDialog.addEventListener('submit', e => {
      e.preventDefault();
      closeJournal();
    });
    journalDialog.addEventListener('close', () => {
      if(journalDialog.open)return;
      journalAnimToken++;
      journalDialog.classList.remove('journal-arriving','journal-closing');
      const intro=$('journal-book-intro');
      if(intro)intro.hidden=true;
      for(const anim of journalDialog.getAnimations({subtree:true}))anim.cancel();
    });
    $('cabin-dialog').addEventListener('click', e => {
      if (e.target === $('cabin-dialog')) $('cabin-dialog').close();
    });
    document.querySelectorAll('.cabin-tabs button').forEach(btn => {
      btn.addEventListener('click', () => setCabinTab(btn.dataset.cabinTab));
    });
    // Clicking the 3D cabin is handled by pickCabin in onCanvasPointerDown.

    // Dismiss the left-bottom news stamp when the island changes underneath it.
    window.addEventListener('beforeunload', saveIsland);
    if(testing){
      window.addEventListener('pagehide',saveIsland);
      document.addEventListener('visibilitychange',()=>{if(document.hidden)saveIsland()});
    }

    function showEntryGreeting() {
      const context = lyraContext();
      const line = state.lastEval?currentLyraHint():window.LyraVoice?.entryGreeting?.(context) || (
        testing
          ? (visit ? visitHint(SPECIES_BY_ID.get(visit.id)) : loaded ? '已接着上次的测试岛。点「推荐目标」查看下一步。' : '测试岛会独立保存。先用 5×5 淡水笔刷在空草地上点一下，再沿岸留下草甸。')
          : requestSample
            ? '这是一个示例岛，不是唯一答案。看看景色，再删掉几块重新搭也可以。'
            : !state.everHosted.size && !visit
              ? '嗨，我是 Lyra！码头旁是我的小屋。先在空地上添一小片浅水，岸边留些草地，说不定会有小动物喜欢这里。点我的头像可以问我下一步。'
              : '岛上的搭建还在。慢慢补，或者去小屋看看手记。'
      );
      setLyra(line, { force: true });
    }

    let dressingFromTitle=false;
    window.enterIsland = async (cover, reduced) => {
      if (titleEntered) return;
      titleEntered = true;
      const menu = $('title-menu');
      if (menu) menu.hidden = true;
      const loading = $('loading');
      if (loading) {
        loading.classList.add('is-hidden');
        setTimeout(() => { loading.hidden = true; }, 450);
      }
      const veil = cover?.querySelector('.opening-cloud-veil');
      if (veil && !reduced) veil.style.opacity = '1';
      if (cover) {
        cover.classList.add('is-leaving');
        await new Promise(resolve => setTimeout(resolve, reduced ? 120 : 1100));
        cover.remove();
      }
      introActive = false;
      window.islandMusic?.show?.();
      lastTick = Date.now();
      daylight();
      setTimeout(() => window.IslandData?.warmAtlas?.(), 2200);
      if (titleChoice) {
        saveIsland();
        syncAtlasDiscoveries();
        showEntryGreeting();
      }
      if(dressingFromTitle){
        if(pendingTitleWelcome)$('closet').addEventListener('close',()=>$('tour-start').click(),{once:true});
        pendingTitleWelcome=false;
        Wardrobe.open();
      }
      if (pendingTitleWelcome && titleChoice === 'new') {
        pendingTitleWelcome = false;
        $('tour-start').click();
      }
    };

    const titleMenu = $('title-menu');
    const opening = $('opening');
    if (startupGate) {
      const titleContinue = $('continue-game');
      const titleNew = $('new-game');
      if(replay){
        const back=document.createElement('button');back.textContent='返回原岛';
        back.onclick=()=>{const url=new URL(location.href);url.searchParams.delete('journey');location.href=url};
        titleNew.after(back);titleContinue.textContent='继续新旅程';
      }else if(loaded)titleNew.textContent='独立新旅程';
      const titleSummary = $('save-summary');
      titleContinue.disabled = !loaded;
      titleSummary.textContent = loaded
        ? `本机存档 · 已记录 ${state.everHosted.size} / 47 种`
        : '尚无存档 · 从新游戏开始';

      function startFromTitle(startNew) {
        if (!startupGate || titleChoice) return;
        if (!startNew && !loaded) return;
        if(startNew&&loaded&&!replay){
          const url=new URL(location.href);url.searchParams.set('journey','1');location.href=url;return;
        }
        if (startNew && loaded &&
            !window.confirm('重新开始将覆盖这段新旅程，原岛不受影响。确定重新开始吗？')) return;
        titleChoice = startNew ? 'new' : 'continue';
        pendingTitleWelcome=startNew;
        // Prime the track silently inside the click; it only becomes audible
        // once enterIsland() finishes and the island is actually on screen.
        window.islandMusic?.prime?.();
        titleMenu.hidden = true;
        startupGate = false;
        if (startNew) resetIslandState({ announce: false });
        else syncAtlasDiscoveries();
        saveIsland();
        if (opening?.dataset.ready) opening.click();
        else if (opening) opening.dataset.enterRequested = 'true';
        else window.enterIsland(null, false);
      }

      titleContinue.onclick=titleNew.onclick=null;
      titleContinue.addEventListener('click', () => startFromTitle(false));
      titleNew.addEventListener('click', () => startFromTitle(true));
      opening?.addEventListener('click', event => {
        if (!titleMenu.hidden) {
          event.stopImmediatePropagation();
          event.preventDefault();
          (titleContinue.disabled ? titleNew : titleContinue).click();
        }
      }, true);
      if(queuedChoice!==null)startFromTitle(queuedChoice);
    } else if (skipOpening) {
      opening?.remove();
      titleMenu?.remove();
    }

    // Greet before the heavy first frames can delay the requestAnimationFrame
    // callback; otherwise a behaviour prompt could race the opening line.
    if (!startupGate) showEntryGreeting();
    // Dev/sample/fresh shortcuts skip the title transition and show the island
    // immediately, so they explicitly mark the music as island-active.
    if (!startupGate) window.islandMusic?.show?.();
    // Let the first frame paint before removing the loading screen.
    requestAnimationFrame(function ready(){
      if(!world.shadersReady){requestAnimationFrame(ready);return}
      requestAnimationFrame(() => {
        $('loading').classList.add('is-hidden');
        setTimeout(() => { $('loading').hidden = true; }, 450);
      });
    });
    if (!startupGate) setTimeout(() => window.IslandData?.warmAtlas?.(), 2600);
    if (params.get('qa') === '1') {
      window.islandQA = {
        state, world, params,
        pause(value = true) { setPaused(value); },
        isPaused() { return paused; },
        openPause: openPausePanel,
        saveNow: saveFromPause,
        setTime(minute, { season = '', night = null } = {}) {
          const value = ((Math.round(Number(minute)) % 1440) + 1440) % 1440;
          state.minute = value;
          if (season && SEASONS.includes(season) && state.season !== season) {
            state.unlockedWeathers.add(season);
            state.season = season;
            syncLyraPortrait();
            world.setSeason(season);
            renderWeatherControls();
            updateHeader();
          }
          state.night = night == null ? (value < 360 || value >= 1080) : !!night;
          world.setNight(state.night);
          const level = Math.max(0, Math.min(1, (Math.abs(value - 720) - 300) / 120));
          world.setDusk(level, value);
          $('day-btn').textContent = (state.night ? '☾ ' : '☀ ') + [Math.floor(value / 60), value % 60].map(v => String(v).padStart(2, '0')).join(':');
          mapDirty = true;
          return value;
        },
        refreshWorld() { refreshWorldGrid(); updateHeader(); updateCabin(); },
        evaluate() { evaluateIsland(); },
        stageAnimals(list) { world.syncAnimals(list); },
        addAllPermits() {
          state.permits = new Set(ALL_MATERIAL_ITEMS);
          renderRack();
          renderMaterialProgress();
          updateEcoScore();
          return state.permits.size;
        },
        hideHud(hidden = true) { document.body.classList.toggle('qa-clean', !!hidden); return hidden; },
        focusAnimal(id, options) { return world.focusAnimal?.(id, options) ?? false; },
        focusPoint(x, z, y, options) { return world.focusPoint?.(x, z, y, options) ?? false; },
        focusLyra(options) { return world.focusLyra?.(options) ?? false; },
        greetLyra() { return world.greetLyra?.() ?? false; },
        hintText() { return currentLyraHint(); },
        lyraChat: talkToLyra,
        saveMeta() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (_) { return null; } },
        diagnostic() {
          return {
            paused, startupGate, introActive, hosted: state.everHosted.size, absent: state.absent.size,
            visit: visit?.id || null, free: world?.lyra?.ready ?? false, lyraAvailable: !!world?.lyra,
            worldPaused: world?.getPaused?.() ?? null,
            activeSize: state.activeSize, lastEval: !!state.lastEval,
          };
        },
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

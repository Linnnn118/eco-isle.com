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
  const GRADES = ['A', 'B', 'C', 'D'];
  const GRADE_LABEL = { A: '最难', B: '较难', C: '较易', D: '最易' };
  // Building hints stay deliberately general: an animal "likes" a kind of place,
  // never an exact tree species or a count. Lyra and the field manual share this list.
  const SOFT_HABITAT_LABELS = {
    bare: '泥土地', fresh: '浅水', stream: '溪流', tidal: '潮水', mud: '湿泥岸', mudflat: '泥滩',
    rock: '石岸', grass: '草地', flower: '花草地', shrub: '灌丛', broadleaf: '树荫', mixed: '树荫',
    bamboo: '竹林', reed: '芦苇丛', paddy: '水田', dryfarm: '农田', stone: '石堆', deadwood: '枯木',
    leaf: '落叶', oldtree: '老树和树洞', house: '屋舍', wall: '墙缝', lamp: '夜灯',
    groundcover: '地被', saltmarsh: '水边草丛', aquatic: '水草', vine: '藤蔓',
  };
  const SOFT_HABITAT_ORDER = ['树荫', '浅水', '溪流', '潮水', '湿泥岸', '泥滩', '芦苇丛', '水草', '水边草丛', '灌丛', '草地', '花草地', '落叶', '老树和树洞', '枯木', '竹林', '水田', '农田', '石堆', '石岸', '墙缝', '屋舍', '夜灯', '地被', '藤蔓', '泥土地'];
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
  function recordBehavior(id, { quiet = false } = {}) {
    const info = world?.currentBehavior?.(id);
    if (info?.type) world?.clearBehaviorTarget?.(id);
    if (!info?.type || !info.visible) return null;
    const observed = observedBehaviors(id);
    if (observed.has(info.type)) return null;
    state.behaviors ||= {};
    state.behaviors[id] = [...observed, info.type];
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
  const SOCIAL_GROUPS = {
    SHW007: { base: 3, step: 2, max: 9, maxRevisits: 1 },
    SHW008: { base: 2, step: 2, max: 8, maxRevisits: 1 },
    SHW009: { base: 2, step: 1, max: 7, maxRevisits: 1 },
    SHW014: { base: 2, step: 1, max: 6, maxRevisits: 1 },
    SHW018: { base: 2, step: 1, max: 5, maxRevisits: 1 },
    SHW019: { base: 2, step: 1, max: 5, maxRevisits: 1 },
    SHW020: { base: 2, step: 1, max: 5, maxRevisits: 1 },
    SHW021: { base: 2, step: 1, max: 5, maxRevisits: 1 },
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
  function socialCanGrow(id) {
    const config = SOCIAL_GROUPS[id];
    if (!config) return false;
    const used = Math.max(0, Number(state.revisits?.[id]) || 0);
    return used < revisitCap(id) && groupSize(id) < config.max;
  }
  function groupSummary(id) {
    const config = SOCIAL_GROUPS[id];
    if (!config) return '';
    const size = groupSize(id);
    return size > 1 ? ` · 族群 ${size} 位` : '';
  }
  const MAX_SIZE = 150;
  const START_SIZE = 80;
  const MAP_SIZE = MAX_SIZE;
  const BASE_OFFSET = (MAP_SIZE - START_SIZE) / 2;
  const testing=new URLSearchParams(location.search).get('dev')==='1';
  const SAVE_KEY = testing?'tide3-test-island-v1':'tide3-3d-island-v4';
  let savedTarget=null, testRevision=null, saveConflict=false, restoredVisit=null, exportCopy=null;
  const SETTINGS_KEY = 'tide3-3d-settings-v1';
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
  function syncPanelOffset(){
    const panel=$('materials');
    if(!panel)return;
    const open=!panel.hidden;
    document.body.classList.toggle('panel-open',open);
    const width=open?panel.getBoundingClientRect().width:0;
    document.documentElement.style.setProperty('--panel-offset',Math.round(width+24)+'px');
  }
  function initHud(){
    $('empty-hand').onclick=disarm;
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!world.indoors)disarm();
    });
    $('basket-btn').onclick=()=>{
      const box=$('materials');
      box.hidden=!box.hidden;
      $('basket-btn').setAttribute('aria-expanded',!box.hidden);
      if(box.hidden)disarm();
      syncPanelOffset();
    };
    const mini=$('mini'),ctx=mini.getContext('2d'),base=document.createElement('canvas');
    base.width=base.height=360;
    const ink=base.getContext('2d');
    const span=()=>Math.min(MAP_SIZE,state.activeSize+6);
    const project=v=>180+(v-MAP_SIZE/2)*360/span();
    let lastMapRender=-Infinity;
    function drawMap(){
      if(world.indoors||document.hidden||startupGate||introActive)return;
      const now=performance.now();
      if(now-lastMapRender>=1500)mapDirty=true;
      if(mapDirty){
        world.drawMap(ink,span());
        lastMapRender=now;
        mapDirty=false;
      }
      ctx.drawImage(base,0,0);
      if(world.walking){
        const {x,z,yaw}=world.player;
        ctx.save();ctx.translate(project(x/world.cell+75),project(z/world.cell+75));ctx.rotate(-yaw);
        ctx.fillStyle='#fffce1';ctx.strokeStyle='#244536';ctx.lineWidth=3;ctx.beginPath();
        ctx.moveTo(0,-16);ctx.lineTo(11,11);ctx.lineTo(0,6);ctx.lineTo(-11,11);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      }
    }
    $('zoom-map').onclick=()=>$('map-frame').classList.toggle('large');
    mini.onclick=e=>{
      const r=mini.getBoundingClientRect();
      const x=Math.floor(75+((e.clientX-r.left)/r.width-.5)*span());
      const y=Math.floor(75+((e.clientY-r.top)/r.height-.5)*span());
      if(!isActiveCell(x,y)||!world.canWalk(x,y))return showToast('请点岛上的陆地。');
      disarm();
      if(Math.hypot(x-55,y-95)<3){$('cabin-btn').click();return}
      world.teleport(x,y);$('view-btn').textContent='俯视';
      $('map-frame').classList.remove('large');updateHintText();drawMap();
    };
    setInterval(drawMap,100);drawMap();
    for(const key of SEASONS){
      const b=document.createElement('button');b.className='weather-btn';b.textContent=climates[key][0];b.title=climates[key][1];
      b.setAttribute('aria-label',b.title);b.dataset.weather=key;
      b.onclick=()=>changeSeason(key);
      $('weather').append(b);
    }
    renderWeatherControls();
  }
  const WATER_TYPES = new Set(['fresh', 'tidal', 'stream', 'aquatic']);
  const RACKS = {
    land: { label: '水陆', kind: 'type', items: ['bare', 'fresh', 'stream', 'tidal', 'mud', 'mudflat', 'rock'] },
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
    ...RACKS.land.items.filter(k => D_TYPES.has(k) || k === 'bare'),
    ...RACKS.structure.items.filter(k => D_TYPES.has(k)),
    ...STARTER_PLANTS,
  ]);
  const PLACEMENTS_BY_ID = new Map((window.WILDLIFE_PLACEMENTS || []).map(item => [item.id, item]));
  const SURFACE_TYPES = {
    branch: ['broadleaf', 'mixed', 'oldtree'],
    trunk: ['oldtree', 'broadleaf', 'mixed'],
    wall: ['wall', 'house', 'rock'],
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
  // One themed delivery per three distinct species, through 45 species.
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
  function unlockedMaterials(hosted = state.everHosted.size) {
    const set = new Set(STARTER_MATERIALS);
    for (const batch of MATERIAL_BATCHES.slice(0, materialBatchCount(hosted))) {
      for (const id of batch) set.add(id);
    }
    return set;
  }
  function materialLabel(id) {
    return PLANTS_BY_CODE.get(id)?.name || DATA.types[id]?.name || id;
  }
  const ALL_MATERIAL_ITEMS = new Set([...RACKS.land.items, ...RACKS.plant.items, ...RACKS.structure.items]);
  function renderMaterialProgress() {
    const el = $('material-progress');
    if (!el) return;
    const batch = materialBatchCount();
    const unlocked = unlockedMaterials().size;
    if (batch >= MATERIAL_BATCHES.length) {
      el.textContent = `已解锁 ${unlocked} / ${ALL_MATERIAL_ITEMS.size} · 材料筐已经齐全。`;
      return;
    }
    const need = Math.max(1, (batch + 1) * 3 - state.everHosted.size);
    const upcoming=MATERIAL_BATCHES[batch].map(materialLabel);
    el.innerHTML=`<div>材料 ${unlocked}/${ALL_MATERIAL_ITEMS.size} · 还差 <b>${need}</b> 种</div>
      <progress max="3" value="${3-need}"></progress><div>下批　${esc(upcoming.join('、'))}</div>`;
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
  function materialUnlockMessage(fromBatch, toBatch) {
    const added = MATERIAL_BATCHES.slice(fromBatch, toBatch).flat();
    if (!added.length) return '';
    const names = added.map(materialLabel);
    return added.length <= 3
      ? `材料筐添了：${names.join('、')}。`
      : `新记录让材料筐添了 ${added.length} 种新工具。`;
  }
  function changeSeason(key) {
    if (!state.unlockedWeathers.has(key)) return;
    if (state.season === key) {
      setLyra(`现在就是${weatherName(key)}。天色会自己走，不用一直点。`);
      return;
    }
    state.season = key;
    syncLyraPortrait();
    world.setSeason(key);
    updateHeader();
    setLyra(`换成了${weatherName(key)}。`);

    saveIsland();
  }
  const MATERIAL_ICON_DATA = {"bare":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik04IDUwIEMxNyA0MSAyMCAzNSAzMSAzNSBDNDIgMzUgNDcgNDIgNTYgNTAgWiIgZmlsbD0iI2M5YTk3NyIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS42IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik04IDUwIEMxNyA0MSAyMCAzNSAzMSAzNSBDNDIgMzUgNDcgNDIgNTYgNTAgWiIvPjxwYXRoIGQ9Ik0xMSA1MGg0MiIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS4zNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTcgNDlsMy00bTggNWwzLTVtNSA1bDMtNW00IDRsMi0zTTIyIDQxbDItM204IDNsMi0zbTcgM2wyLTIiLz48L2c+PC9zdmc+","deadwood":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik03IDQ2YzktNyAyMi0xMCAzNS05bDkgNS01IDljLTEzIDMtMjcgMi0zOS01WiIgZmlsbD0iI2EwODA1OCIvPjxwYXRoIGQ9Ik01MSA0MmMtMi0yLTQtMS01IDAtMiAxLTEgNCAxIDUgMyAxIDQtMiA0LTVaIiBmaWxsPSIjN2Q2MDQzIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTcgNDZjOS03IDIyLTEwIDM1LTlsOSA1LTUgOWMtMTMgMy0yNyAyLTM5LTVaIi8+PHBhdGggZD0iTTUxIDQyYy0yLTItNC0xLTUgMC0yIDEtMSA0IDEgNSAzIDEgNC0yIDQtNVoiLz48cGF0aCBkPSJNMTcgMzhjMyA0IDcgNCAxMSAyIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjM1IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0xNyA0M2wyIDJtNy01bDIgMm02LTNsMiAybTYtMWwxIDJtLTI0IDRsMiAxbTgtM2wyIDFtNy0ybDIgMSIvPjxwYXRoIGQ9Ik01MSA0MmMtMSAyLTIgMy00IDQiLz48L2c+PC9zdmc+","fresh":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik04IDUxaDQ4Yy0yLTYtOS01LTE0LTItNi00LTE1LTQtMjEgMS01LTMtMTEtMy0xMyAxWiIgZmlsbD0iIzhkYzFjYyIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS42IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik03IDM1YzUtNSAxMCA1IDE1IDBzMTAtNSAxNSAwIDEwIDUgMTUgMCIvPjxwYXRoIGQ9Ik03IDQzYzUtNSAxMCA1IDE1IDBzMTAtNSAxNSAwIDEwIDUgMTUgMCIvPjxwYXRoIGQ9Ik04IDUxaDQ4Yy0yLTYtOS01LTE0LTItNi00LTE1LTQtMjEgMS01LTMtMTEtMy0xMyAxWiIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS4zNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMjQgMjhjMC01IDQtOCA3LTEwIDEgNSA0IDggNCAxMU0yNyAyOGMxLTIgMi0zIDQtNCIvPjxwYXRoIGQ9Ik0xMyA0MmMwIDIgMyAyIDMgME0zMCA0NGMwIDIgMyAyIDMgMCIvPjwvZz48L3N2Zz4=","house":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0xMyAyOSAzMiAxNGwyMCAxNXYyNUgxM1oiIGZpbGw9IiNmOGYxZGYiLz48cGF0aCBkPSJNMjYgNTVWMzZoMTJ2MTlaIiBmaWxsPSIjN2Q2MDQzIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTEzIDI5IDMyIDE0bDIwIDE1djI1SDEzWiIvPjxwYXRoIGQ9Ik0xMCAzMGwyMi0xOCAyNCAxOCIvPjxwYXRoIGQ9Ik0yNiA1NVYzNmgxMnYxOU0yNiA0M2gxMk00MyAxOHYtN2g1djExIi8+PHBhdGggZD0iTTggNTVoNDgiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuMzUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTE4IDM0aDZ2NmgtNnptMjEgNWg3djdoLTd6TTIxIDUxaDNtLTMtMjYgOC02bTE1IDE0aDZtLTEyIDBoMyIvPjxwYXRoIGQ9Ik0zMSA0OGMxLTEgMi0xIDMgMCIvPjwvZz48L3N2Zz4=","lamp":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0yNyAzNGgxMGw0IDE1SDIzWiIgZmlsbD0iI2Q4Yjc1ZSIgb3BhY2l0eT0iLjgiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuNiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMjcgNTVoMTBNMzIgNTVWMzRNMjcgMzRoMTBsNCAxNUgyM1oiLz48cGF0aCBkPSJNMzIgMzBjLTMgMC01IDItNSA1aDEwYzAtMy0yLTUtNS01WiIvPjxwYXRoIGQ9Ik0yMyA0OWgxOCIvPjxwYXRoIGQ9Ik0yMCAxN2wxIDJtMTAtMTB2M205IDUgMi0ybS05IDkgMyAwIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjM1IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0yNyAzOGwtMiA4bTUtOC0xIDhtNS04djhNMzIgNTV2LTNNMTcgNTJsMiAxbTI1LTJsMiAxIi8+PC9nPjwvc3ZnPg==","leaf":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0yMyA0NGMxLTkgNi0xNiAxNC0xOSA0IDggMCAxNS05IDIwWiIgZmlsbD0iIzlhYWU2NyIvPjxwYXRoIGQ9Ik00NiA0MmMtMS03LTUtMTItMTEtMTUtMyA2LTEgMTEgNSAxNVoiIGZpbGw9IiM3MDhjNTUiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuNiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNOSA0NmM0LTggMTItMTIgMjAtMTEgNSAxIDggNSAxMSA1IDQgMCA5LTEgMTMgMS00IDQtOCA3LTE0IDgtMTEgMi0xOSAxLTMwLTNaIi8+PHBhdGggZD0iTTIzIDQ0YzEtOSA2LTE2IDE0LTE5IDQgOCAwIDE1LTkgMjAiLz48cGF0aCBkPSJNNDYgNDJjLTEtNy01LTEyLTExLTE1LTMgNi0xIDExIDUgMTUiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuMzUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTI2IDQxYzItNSA1LTkgOS0xMk0zOSAzOWMtMS0zLTItNi0zLThNMTYgNDZjNS0zIDktNCAxNC00bTkgMmM0IDAgNy0xIDEwLTMiLz48L2c+PC9zdmc+","mud":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik05IDQ0YzUtOCAxNS0xMCAyNS04IDkgMiAxNyA1IDIxIDEyLTkgNy0zMyA3LTQ2LTRaIiBmaWxsPSIjYWU5MjcwIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTkgNDRjNS04IDE1LTEwIDI1LTggOSAyIDE3IDUgMjEgMTItOSA3LTMzIDctNDYtNFoiLz48cGF0aCBkPSJNMTUgNTBjMy0zIDctMyAxMS0xbTQtNWMzIDIgNyAyIDEwIDBtNSA0YzIgMiA1IDIgNyAxIi8+PHBhdGggZD0iTTMwIDM1Yy0xLTggMi0xNCA2LTE5IDMgOCAxIDE0LTIgMTkiLz48cGF0aCBkPSJNMzQgMjZjNC0zIDgtNCAxMi00LTQgNC03IDUtMTEgNSIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS4zNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTcgNDRjMi00IDctNSAxMS0zbTExIDFjMy0xIDYgMCA4IDJNMjQgNDljMiAtMiA0IC0yIDcgLTJtMTEgMGMxIDEgMyAxIDQgMCIvPjwvZz48L3N2Zz4=","mudflat":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik03IDM5YzgtNCAxNS00IDI0LTIgMTAgMyAxNiAxIDI2IDR2MTZIOFoiIGZpbGw9IiNhZTkyNzAiIG9wYWNpdHk9Ii44Ii8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTcgMzljOC00IDE1LTQgMjQtMiAxMCAzIDE2IDEgMjYgNCIvPjxwYXRoIGQ9Ik04IDQ4YzktMyAxNy0yIDI1IDBzMTUgMiAyMyAwIi8+PHBhdGggZD0iTTEzIDU1YzctMiAxMi0xIDE4IDBzMTQgMSAyMC0xIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjM1IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0xNCA0M2w0LTFtNyAzbDQtMW04IDJsNC0xbTctMmwzIDEiLz48cGF0aCBkPSJNMzAgMzBjMi01IDctNyAxMS01LTIgNC02IDYtMTEgNVptMCAwYy0yLTQtNS02LTktNSAyIDQgNSA1IDkgNVoiLz48L2c+PC9zdmc+","oldtree":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0yNCA1NWMyLTExIDAtMjAgMy0zMCAyLTcgMC0xMS0zLTE2IDcgMSAxMCA0IDEyIDExIDItNCA1LTggMTAtOS0yIDYtNSAxMC02IDE2LTEgOSAwIDE4IDIgMjhaIiBmaWxsPSIjYTA4MDU4Ii8+PHBhdGggZD0iTTMxIDQ2Yy0yLTMtMi02IDAtOSAyIDIgMyA1IDIgOVoiIGZpbGw9IiM3ZDYwNDMiIG9wYWNpdHk9Ii44Ii8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTI0IDU1YzItMTEgMC0yMCAzLTMwIDItNyAwLTExLTMtMTYgNyAxIDEwIDQgMTIgMTEgMi00IDUtOCAxMC05LTIgNi01IDEwLTYgMTYtMSA5IDAgMTggMiAyOFoiLz48cGF0aCBkPSJNMzEgMzNjLTQtMy05LTQtMTUtNE0zNiAyOGM0LTMgOC00IDEzLTQiLz48cGF0aCBkPSJNMjIgNTVoMjciLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuMzUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTMwIDIwbDMtM20wIDhsMy0yTTI4IDM0YzItMSA0LTEgNiAwbS02IDZjMiAyIDQgMiA2IDBNNDQgMTJjLTMgNS01IDktNiAxNU0yNyA1NXYtNW0xMiAydjUiLz48L2c+PC9zdmc+","rock":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0xNCA0OSA4IDM2bDEwLTEzIDE1IDMgNCAxNC05IDExWiIgZmlsbD0iI2I4YjZhYSIvPjxwYXRoIGQ9Ik0zMSA0OWw5LTE3IDExIDIgNiAxMi04IDZaIiBmaWxsPSIjYjhiNmFhIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTE0IDQ5IDggMzZsMTAtMTMgMTUgMyA0IDE0LTkgMTFaIi8+PHBhdGggZD0iTTMxIDQ5bDktMTcgMTEgMiA2IDEyLTggNloiLz48cGF0aCBkPSJNMjMgMjZsNCAxMm0tMTEtOCA5IDYiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuMzUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTE2IDQ3bDQtMTBtMTYgOWw0LTdtLTEzLTFsMy0xbS0xMyAxMGw0LTEiLz48L2c+PC9zdmc+","stone":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0xOCA0N2MtNC02IDAtMTQgOS0xNSAzLTMgOS0yIDEyIDIgNiAxIDkgOCA1IDE0WiIgZmlsbD0iI2I4YjZhYSIvPjxwYXRoIGQ9Ik0yMiAzM2MtMy01IDEtMTAgNy0xMCAzLTMgOS0xIDEwIDQgNCAyIDQgOCAxIDExWiIgZmlsbD0iI2I4YjZhYSIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS42IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0xOCA0N2MtNC02IDAtMTQgOS0xNSAzLTMgOS0yIDEyIDIgNiAxIDkgOCA1IDE0WiIvPjxwYXRoIGQ9Ik0yMiAzM2MtMy01IDEtMTAgNy0xMCAzLTMgOS0xIDEwIDQgNCAyIDQgOCAxIDExIi8+PHBhdGggZD0iTTE5IDQ4aDM1Ii8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjM1IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0yNSA0M2w0LTVtMyA2bDMtNG04IDNsMi0zTTI5IDI3bDMtMm03IDNsMiAyTTE2IDQ4aDQwIi8+PC9nPjwvc3ZnPg==","stream":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0xNyA4YzE3IDYgMiAxNSAxMCAyMiA5IDgtNSAxMSAxMiAyNiAxNS00IDktMTMgMS0xOS03LTYgNi0xNS05LTIzWiIgZmlsbD0iIzhkYzFjYyIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS42IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0xNyA4YzE3IDYgMiAxNSAxMCAyMiA5IDgtNSAxMSAxMiAyNiIvPjxwYXRoIGQ9Ik0xOSA4YzE3IDYgNCAxNSAxMiAyMiA5IDgtMyAxMSAxMyAyNiIvPjxwYXRoIGQ9Ik0yNCAxM2MzIDUgMCA3LTMgOU0yOSAzMWMzIDQgMSA3LTMgOU0zMSA0M2M0IDQgMiA4IDAgMTEiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuMzUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTggMjdjNC0zIDcgMCA4IDJNMTIgMzJsMy0xTTQzIDI0YzQgMCA3IDIgOCA1TTQ1IDMwbDItMU0xNyA0OGM0LTIgNy0yIDEwLTFNNDIgNDdsNSAyIi8+PC9nPjwvc3ZnPg==","tidal":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik03IDQ1YzctNiAxMiA0IDE5IDBzMTAgNCAxNiAwIDEwIDIgMTQtMXY4SDhaIiBmaWxsPSIjOGRjMWNjIi8+PC9nPjxnIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQ2NTM0MyIgc3Ryb2tlLXdpZHRoPSIxLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PHBhdGggZD0iTTYgMzZjNi04IDEyLTcgMTctMiA0LTcgMTEtOCAxNi0yIDUtNCAxMS00IDE3IDEiLz48cGF0aCBkPSJNNyA0NWM3LTYgMTIgNCAxOSAwczEwIDQgMTYgMCAxMCAyIDE0LTEiLz48cGF0aCBkPSJNOCA1Mmg0OCIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS4zNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48Y2lyY2xlIGN4PSI0OSIgY3k9IjE3IiByPSI1Ii8+PHBhdGggZD0iTTQ5IDl2Mm0wIDEydjJtOC04aDJtLTIwIDBoMk01NSAxMWwyLTJtLTE2IDE2bDItMm0tMi0xMmwyIDJtMTIgMTJsMiAyIi8+PC9nPjwvc3ZnPg==","wall":"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGcgZmlsbD0iIzlhYWU2NyIgb3BhY2l0eT0iLjM4IiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik0xMSAyMGg0MnYzNEgxMVoiIGZpbGw9IiNkY2U4Y2EiLz48L2c+PGcgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDY1MzQzIiBzdHJva2Utd2lkdGg9IjEuNiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMTEgMjBoNDJ2MzRIMTFaIi8+PHBhdGggZD0iTTExIDMwaDQyTTExIDQwaDQyTTIwIDIwdjEwbTE0IDB2MTBtLTE3IDB2MTBtMTctMTB2MTBtMTMtMjB2MTBtLTYgMHYxMCIvPjwvZz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiM0NjUzNDMiIHN0cm9rZS13aWR0aD0iMS4zNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMzEgMjN2NW01IDB2NG0tNyA4djVtMTEgMXY1TTE2IDIybDMtMm0tMiAxMiAzLTJtMjIgMiAzLTIiLz48L2c+PC9zdmc+"};
  const TYPE_ICONS = Object.fromEntries(
    ['bare', 'fresh', 'stream', 'tidal', 'mud', 'mudflat', 'rock',
      'oldtree', 'deadwood', 'leaf', 'stone', 'house', 'wall', 'lamp']
      .map(key => [key, MATERIAL_ICON_DATA[key] || `assets/material-icons/${key}.svg`])
  );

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
    expanding: false,
    capWarned: false,
    everHosted: new Set(),
    behaviors: {},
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
    settings: { mode: 'short', hint: 'direction', announceGuests: true },
    journalFilter: 'all',
    newsId: null,
  };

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

  // ---------- persistence ----------
  function safeGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function safeSet(key, value) { if(testing)return; try { localStorage.setItem(key, value); } catch (_) { /* demo convenience */ } }

  function loadSettings() {
    try {
      const raw = JSON.parse(safeGet(SETTINGS_KEY) || '{}');
      if (['detailed', 'short', 'quiet'].includes(raw.mode)) state.settings.mode = raw.mode;
      if (['direction', 'vague'].includes(raw.hint)) state.settings.hint = raw.hint;
      if (typeof raw.announceGuests === 'boolean') state.settings.announceGuests = raw.announceGuests;
    } catch (_) { /* use defaults */ }
  }
  function saveSettings() {
    safeSet(SETTINGS_KEY, JSON.stringify(state.settings));
  }

  function loadIsland() {
    const raw = safeGet(SAVE_KEY);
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
      state.everHosted = new Set([...(p.everHosted || []).filter(id => SPECIES_BY_ID.has(id))]);
      state.revisits = {};
      if (p.revisits && typeof p.revisits === 'object') {
        for (const [id, count] of Object.entries(p.revisits)) {
          if (SPECIES_BY_ID.has(id) && Number.isFinite(Number(count)) && Number(count) >= 0) {
            state.revisits[id] = Math.min(Math.floor(Number(count)), revisitCap(id));
          }
        }
      }
      state.behaviors = {};
      if (p.behaviors && typeof p.behaviors === 'object') {
        for (const [id, list] of Object.entries(p.behaviors)) {
          if (!SPECIES_BY_ID.has(id) || !Array.isArray(list)) continue;
          const valid = list.filter(type => typeof type === 'string' && type);
          if (valid.length) state.behaviors[id] = [...new Set(valid)];
        }
      }
      state.animalCells = new Map();
      for(const id of state.everHosted){
        const cell=p.residentCells?.[id];
        if(Number.isInteger(cell)&&cell>=0&&cell<grid.length)state.animalCells.set(id,cell);
      }
      state.logs = Array.isArray(p.logs)
        ? p.logs.slice(0, 40).filter(e => e && !['arrive','leave'].includes(e.type) && typeof e.text === 'string')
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
        const v=p.pending;
        if(v&&SPECIES_BY_ID.has(v.id)&&!state.everHosted.has(v.id)&&Number.isFinite(v.left)&&v.left>0&&
          Number.isInteger(v.cell)&&v.cell>=0&&v.cell<grid.length)restoredVisit=v;
      }
      state.lastEval = null;
      state.expanding = false;
      state.capWarned = state.activeSize >= MAX_SIZE;
      return true;
    } catch (_) {
      return false;
    }
  }

  function saveIsland() {
    if(startupGate)return;
    try {
      const payload = {
        v: 2,
        size: state.size,
        activeSize: state.activeSize,
        substrate: Array.from(state.substrate), owners: Array.from(state.owners), grid: Array.from(state.grid),
        touched: Array.from(state.touched), plantKinds: Array.from(state.plantKinds),

        everHosted: Array.from(state.everHosted),
        behaviors: state.behaviors,
        revisits: state.revisits,
        residentCells: Object.fromEntries([...state.animalCells].filter(([id])=>state.everHosted.has(id))),

        logs: state.logs.slice(0, 30),
        season: state.season,
        unlockedWeathers: Array.from(state.unlockedWeathers),
        minute:state.minute, materialOrder:MATERIAL_BATCHES.flat(),
        night: state.night,
      };
      if(testing){
        payload.target=$('test-species').value;
        payload.pending=visit?{...visit,cell:state.animalCells.get(visit.id)}:null;
        payload.revision=Date.now()+'-'+Math.random();
        exportCopy=JSON.stringify(payload);
        if(saveConflict)return;
        const prior=localStorage.getItem(SAVE_KEY);
        if(prior&&JSON.parse(prior).revision!==testRevision){
          saveConflict=true;
          $('test-title').textContent='另一页已存档，请刷新';
          return;
        }
        localStorage.setItem(SAVE_KEY,exportCopy);
        testRevision=payload.revision;
        $('test-title').textContent='测试岛 · 已保存';
      }else safeSet(SAVE_KEY, JSON.stringify(payload));
    }catch(_){if(testing)$('test-title').textContent='保存失败，请导出备份'}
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

  function syncLyraChrome(open) {
    const dialogue = $('lyra-dialogue');
    if (!dialogue) return;
    dialogue.hidden = !open;
    document.body.classList.toggle('lyra-active', open);
    const avatar = $('lyra-avatar');
    if (avatar) avatar.hidden = open;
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
    lyraState.timer = setInterval(() => {
      lyraState.position++;
      if (line) line.textContent = lyraState.chars.slice(0, lyraState.position).join('');
      if (lyraState.position >= lyraState.chars.length) lyraComplete();
    }, 37);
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

  function showLyraLines(messages, { replace = false } = {}) {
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
    if (!force && !urgent && state.settings.mode === 'quiet') {
      const unread = $('lyra-unread');
      if (unread) unread.hidden = false;
      return;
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
        button.title = `${p.name} · ${p.functions} · 占地 ${p.footprint} × ${p.footprint} 格`;
        button.innerHTML = `<i class="botanical" style="background-position:${(Number(item.slice(1))-1)%6*20}% ${Math.floor((Number(item.slice(1))-1)/6)*20}%"></i><span>${esc(p.name)}</span><small>${p.footprint ** 2} 格</small>`;
        button.addEventListener('click', () => {
          if (state.expanding) exitExpandMode({ quiet: true });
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
        button.title = meta.name + (side ? ' · '+side*side+' 格' : ' · 可调笔刷');
        const slot=Object.keys(TYPE_ICONS).indexOf(item); const icon=slot>=0;
        button.innerHTML = icon
          ? `<i class="item-symbol" style="background-position:${slot%7*100/6}% ${slot<7?27:75}%"></i><span>${esc(meta.name)}${side ? " "+side*side+"格":""}</span>`
          : `<i style="background:${meta.color}"></i><span>${esc(meta.name)}${side ? " "+side*side+"格":""}</span>`;
        button.addEventListener('click', () => {
          if (state.expanding) exitExpandMode({ quiet: true });
          state.plantCode = null;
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
        tab.title = `已解锁 ${unlockedPlantCount} / ${RACKS.plant.items.length} 种 E 植物`;
      }
    }
    const note = $('rack-scroll-note');
    note.hidden = state.rack !== 'plant' || unlockedPlantCount <= 8;
    note.textContent = `上下滑动查看 ${unlockedPlantCount} 种植物`;
    renderMaterialProgress();
    box.scrollTop = keepScroll;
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
  function updateHeader() {
    $('size-label').textContent = `${state.activeSize} × ${state.activeSize}`;
    $('guest-count').textContent = `已记录 ${state.everHosted.size} 位`;
    $('journal-count').textContent = `${state.everHosted.size}/47`;
    expandButtonLabel($('expand-btn'));
    $('undo-btn').disabled = state.history.length === 0;
    mapDirty=true;
    renderWeatherControls();
  }

  function cabinSpot() {
    return world ? cabinSpotFor(START_SIZE) : null;
  }

  function updateCabin() {
    $('cabin-size').textContent = `${state.activeSize} × ${state.activeSize}`;
    $('cabin-guests').textContent = String(state.everHosted.size + Number(!!visit));
    $('cabin-journal').textContent = `${state.everHosted.size} / 47`;
    expandButtonLabel($('cabin-expand'));
    document.querySelectorAll('.mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.settings.mode));
    document.querySelectorAll('.hint-seg button').forEach(b => b.classList.toggle('on', b.dataset.hint === state.settings.hint));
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
    if (visit?.id===sp.id) return { text: '来访中 · 待观测', cls: 'seen' };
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
  const starLabels=['一星','二星','三星','四星'];
  const starCount=sp=>4-GRADES.indexOf(sp.tier);
  const pages=starLabels.map((_,i)=>SPECIES.filter(sp=>starCount(sp)===i+1).map(sp=>Number(sp.id.slice(3))));
  let page=0,selectedRecord;
  function sketch(sp,found=true){return window.drawJournalAnimal(Number(sp.id.slice(3))-1,found)}
  function buildJournalFilters(){
    const box=$('journal-habitats');box.replaceChildren();
    pages.forEach((list,i)=>{
      const b=document.createElement('button'),count=list.filter(n=>state.everHosted.has(SPECIES[n-1].id)).length;
      b.className='journal-habitat';
      b.innerHTML=`<span>${starMarkup(i+1)}<small>${count}/${list.length}</small></span><progress value="${count}" max="${list.length}"></progress>`;
      b.setAttribute('aria-label',starLabels[i]+'，已记录 '+count+' / '+list.length);
      b.setAttribute('aria-pressed',i===page);
      b.onclick=()=>{page=i;selectedRecord=null;buildJournalFilters();renderJournalGrid()};
      box.append(b);
    });
    $('journal-states').innerHTML=`<span>${starMarkup(page+1)}<span class="journal-sr-only">${starLabels[page]}</span>　·　彩色已记录，灰色未记录</span>`;
    $('journal-total').textContent=state.everHosted.size+' / 47';
    $('journal-progress').max=47;$('journal-progress').value=state.everHosted.size;
  }
  function starMarkup(n) {
    return '<span class="stars" aria-hidden="true">' + '★'.repeat(n) + '☆'.repeat(4-n) + '</span>';
  }

  const attractionHints={
    "SHW001": "在草甸边种一圈灌木，给灌丛底下铺些落叶。花草地也能为它提供觅食的地方。",
    "SHW002": "在灌木间留出小路，路旁堆几块石头或一截枯木，给它留个藏身处。",
    "SHW003": "把树种成一片安静的林子，林缘留出灌丛和草甸。屋宇和夜灯尽量放远一些。",
    "SHW004": "在旱田边留一带低矮的灌木，让它能从田里很快跑回藏身处。",
    "SHW005": "让树冠连成一片，给林子深处留些远离屋宇和灯光的安静角落。",
    "SHW006": "先沿浅水种一片芦苇。等东方大苇莺被收录，大杜鹃才有机会来访。",
    "SHW007": "把淡水浅滩接到湿软的泥岸，留一段开阔的岸线，方便它涉水觅食。",
    "SHW008": "把潮汐水引到岛边的泥滩，保留一条与大海相通的水道。",
    "SHW009": "在海岸铺出一大片潮间泥滩，给它留足沿水边走动的空间。",
    "SHW010": "在林中保留枯木，再添几棵带树洞的老树。不要把所有旧树都清走。",
    "SHW011": "多种几排高大的乔木，连起树冠，让林地远离喧闹的屋宇。",
    "SHW012": "在溪谷旁留一片清静的树林，尽量别让夜灯照进林子深处。",
    "SHW013": "沿田埂种些带刺的灌木，旁边留一棵老树或一截枯木，供它停栖。",
    "SHW014": "在树林边缘种一带能结浆果的灌木，树冠和灌丛都要有一定规模。",
    "SHW015": "在阔叶林或混交林旁留出草甸或农田，让它能从树梢飞到开阔地觅食。",
    "SHW016": "让带树洞的老树留在林子里，周围再添些能招来昆虫的树木。",
    "SHW017": "把芦苇沿淡水浅滩种成一片，让苇丛贴着水面，留出足够的巢位。",
    "SHW018": "在淡水旁建屋，附近留一片草甸或农田。屋檐和开阔的水面都很重要。",
    "SHW019": "让屋宇靠近淡水，屋前保留农田或草甸，给它留一条开阔的飞行路线。",
    "SHW020": "在阔叶乔木或竹林旁种一片灌木。让灌丛和林地共用一条边，再添几株能结浆果的植物。",
    "SHW021": "给它留一棵有树洞的老树，或一处能落脚的屋檐。林子旁边最好有草甸。",
    "SHW022": "把落叶铺在阔叶林下，让林地一侧挨着草甸，留些松软的地面供它翻找食物。",
    "SHW023": "让阔叶林或混交林直接连着草甸，再沿林缘留些落叶。",
    "SHW024": "把溪流引到林地边缘，林下留一层湿润的落叶。",
    "SHW025": "让结浆果的灌丛紧挨林缘，地上保留落叶，再给树林留一侧开阔的草坡。",
    "SHW026": "在墙缝或岩缝附近点一盏夜灯，让它能躲在缝里，等小虫靠近。",
    "SHW027": "给墙面留几条缝隙，或搭一处有岩缝的石壁。附近的夜灯能吸引小虫。",
    "SHW028": "在草甸边种一带低灌木，两块地紧挨着，方便它从草间钻进灌丛。",
    "SHW029": "把几堆石头放在草甸边缘，让石堆一侧紧贴草地。",
    "SHW030": "在灌丛和草甸交界处放石堆或枯木，给它留些隐蔽的缝隙。",
    "SHW031": "在阔叶林边开一条小溪，岸边铺些落叶，让水边的林下保持湿润。",
    "SHW032": "沿溪流摆几堆石头，石堆旁留出一小片草甸。",
    "SHW033": "让林下的落叶积成一层，林缘留一片与阔叶树相接的草甸。",
    "SHW034": "给淡水浅滩接上一片草甸或水稻田，留出水陆相连的缓坡。",
    "SHW035": "在淡水浅滩种些水生植物，沿水边保留泥岸，让它有地方潜藏。",
    "SHW036": "让小溪从阔叶林旁流过，在溪岸摆些有缝隙的石堆。",
    "SHW037": "在草甸上摆放石堆，再沿草坡种一带相连的灌丛。",
    "SHW038": "让树木连成一整片林地，保留几截枯木，林缘接上草甸。",
    "SHW039": "在农田旁留一片草甸，让田埂和草地连成一条通道。",
    "SHW040": "在林子里保留带树洞的老树，林缘最好有一片相连的草甸。",
    "SHW041": "把石堆摆在草甸边上，给石头之间留出能藏身的缝隙。",
    "SHW042": "让泥岸贴着淡水浅滩铺开，多留一些水陆交界的地方。",
    "SHW043": "在旱作农田旁挖一片淡水浅滩，让水边直接挨着田埂。",
    "SHW044": "多种几丛枝叶茂密的灌木，附近让阔叶林和草甸相接。",
    "SHW045": "在草甸上留些石堆或枯木，草坡的一边可以接到淡水浅滩。",
    "SHW046": "挖一片淡水浅滩，岸边保留连片草甸，让它能从水里爬上草坡。",
    "SHW047": "把水稻田和淡水浅滩连在一起，沿田边保留湿润的草丛。"
};
  function journalNotes(sp){
    const profile=window.ISLAND_PROFILES[sp.id];
    const fact=(k,v)=>v?`<dt>${k}</dt><dd>${esc(v)}</dd>`:'';
    const habitat=habitatOf.get(sp.id)||'岛上';
    if(state.everHosted.has(sp.id)){
      return {
        before: fact('栖息档案 · '+habitat,'已入住')+fact('它喜欢',preferencePlain(sp))+fact('出没天气',world.weathersFor(sp.id).map(weatherName).join('、')),
        after: fact('学名',sp.latin)+fact('生境与习性',profile.habitat||sp.evidence)+fact('辨认特征',profile.bodyFeatures)+fact('食性',profile.diet)
      };
    }
    return {
      before: fact('生境 · '+habitat,sp.biome)+'<dt class="attract">它喜欢</dt><dd>'+esc(preferencePlain(sp))+'</dd>',
      after: fact('学名',sp.latin)
    };
  }
  function renderJournalGrid(){
    const grid=$('journal-cards');grid.replaceChildren();
    const list=pages[page].map(n=>SPECIES[n-1]);
    for(const sp of list){
      const card=document.createElement('button');
      card.className='journal-card';card.dataset.id=sp.id;card.title=sp.name;
      card.setAttribute('aria-label',sp.name+'，难度'+(4-GRADES.indexOf(sp.tier))+'星');
      card.dataset.found=state.everHosted.has(sp.id);
      card.innerHTML='<span class="journal-art"></span>';
      card.firstChild.append(sketch(sp,state.everHosted.has(sp.id)));
      card.onclick=()=>{showJournalDetail(sp.id);if(innerWidth<=680)document.querySelector('.journal-detail').scrollIntoView()};
      grid.append(card);
    }
    showJournalDetail(list.find(sp=>sp.id===selectedRecord)?.id||list[0].id);
  }
  function showJournalDetail(id){
    selectedRecord=id;
    const sp=SPECIES_BY_ID.get(id);
    for(const c of $('journal-cards').children)c.setAttribute('aria-pressed',c.dataset.id===id);
    const art=document.createElement('span');art.className='journal-art';art.append(sketch(sp,state.everHosted.has(id)));
    document.querySelector('.journal-detail').dataset.found=state.everHosted.has(id);
    $('journal-detail-art').replaceChildren(art);
    $('journal-detail-name').textContent=sp.name;
    $('journal-detail-status').hidden=false; $('journal-detail-status').textContent=speciesStatus(sp).text;
    $('journal-read-archive').hidden=!state.everHosted.has(id);
    const notes=journalNotes(sp);
    $('journal-detail-facts').innerHTML=notes.before;
    $('journal-detail-facts-after').innerHTML=notes.after;
    renderJournalBehaviors(id);
    document.querySelector('.journal-detail').scrollTop=0;
  }
  function openJournal(id){
    if(id){page=pages.findIndex(a=>a.includes(Number(id.slice(3))));selectedRecord=id}
    buildJournalFilters();renderJournalGrid();
    $('journal-back-to-cards').onclick=()=>document.querySelector('.journal-collection').scrollIntoView();
    $('field-journal').showModal();
  }
  // ---------- cabin ----------
  function openCabin() {
    updateCabin();
    const dialog = $('cabin-dialog');
    if (!dialog.open) dialog.showModal();
  }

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
    const choices=sp.id==='SHW020'?['broadleaf','shrub','bamboo']:
      sp.id==='SHW046'?['grass','mud','bare']:sp.id==='SHW034'?['mud','grass','paddy']:
      sp.id==='SHW028'?['grass','flower']:sp.id==='SHW042'?['mud','grass']:
      surface==='water'?['fresh','stream','aquatic']:SURFACE_TYPES[surface]||[];
    const preferred = choices.filter(type => {
      const ti = IDX[type];
      return ti != null && metrics.positions[ti]?.length;
    });
    if (preferred.length) return preferred;
    return (sp.coreTypes || []).filter(type => {
      const ti = IDX[type];
      return ti != null && metrics.positions[ti]?.length;
    });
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
    SHW001:['leaf'],SHW002:['shrub'],SHW003:['shrub'],SHW004:['dryfarm'],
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
  function cellsForSpecies(sp,ev,used,settled=false){
    const types=allowedPlacementTypes(sp,ev.metrics);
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
        if(!settled&&distance[i]>8)continue;
        const x=i%n,y=Math.floor(i/n);
        if(Math.hypot(x-55,y-95)<4)continue;
        let gap=12;
        for(const j of used){
          gap=Math.min(gap,Math.hypot(x-j%n,y-Math.floor(j/n)));
          if(gap<spacing&&!settled)break;
        }
        if(!settled&&gap<spacing)continue;
        const value=gap*2-Math.min(15,distance[i])*3-priority*2-cellOpenScore(i)*5+
          Math.min(6,cellHabitatScore(surface,i))+(hashStr(sp.id+':'+i)%100)/100;
        if(value>score){score=value;best=i}
      }
    }
    return best;
  }

  // The journal is the permanent resident list. Only the pending guest is timed.
  function ensureAnimalCells(){
    const present=new Set(state.everHosted);
    if(visit)present.add(visit.id);
    for(const id of state.animalCells.keys())if(!present.has(id))state.animalCells.delete(id);
    const used=new Set();
    for(const id of present){
      const sp=SPECIES_BY_ID.get(id);
      const prior=state.animalCells.get(id);
      const types=allowedPlacementTypes(sp,state.lastEval.metrics);
      const rawType=TYPE_KEYS[state.grid[prior]];
      const valid=prior!=null&&types.includes(DATA.types[rawType]?.scoreAs||rawType);
      if(valid&&![...used].some(j=>Math.hypot(j%MAP_SIZE-prior%MAP_SIZE,Math.floor(j/MAP_SIZE)-Math.floor(prior/MAP_SIZE))<5)){
        used.add(prior);continue;
      }
      let cell=cellsForSpecies(sp,state.lastEval,used);
      if(cell==null&&prior!=null){used.add(prior);continue}
      if(cell==null&&state.everHosted.has(id))cell=cellsForSpecies(sp,state.lastEval,used,true);
      // Landscaping and legacy saves must never evict a recorded animal.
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
      const x = cell % state.size;
      const y = Math.floor(cell / state.size);
      if (x < 0 || y < 0 || x >= state.size || y >= state.size) continue;
      const p = world.cellCenter(x, y);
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
    if (r.eligible) return '它的生境已经很合心意啦，接下来就等它来访吧~';
    const details = [r.c, r.r, r.f, r.s].flatMap(group => group.details).filter(detail => !detail.pass);
    const nearest = details.filter(detail => detail.sat != null).sort((a, b) => a.sat - b.sat)[0];
    return nearest?.raw ? gentleConditionNeed(nearest.raw, sp) : preferenceSummary(sp) + '。';
  }

  function hintSpeech(){
    if(visit)return visitHint(SPECIES_BY_ID.get(visit.id));
    if(testing&&!$('test-panel').hidden){
      const target=SPECIES_BY_ID.get($('test-species').value);
      if(!state.everHosted.has(target.id))return target.name+'：'+buildAdvice(target);
    }
    const choices=SPECIES.filter(sp=>!state.everHosted.has(sp.id)).map(sp=>{
      const r=state.lastEval.results[sp.id], advice=buildAdvice(sp);
      const cost=(advice.includes('解锁')||r.total>=r.upper?200:0)+(sp.tier==='D'?0:10)+
        r.gates.filter(g=>!g.pass).length*20+Math.max(0,r.threshold-r.total);
      return {sp,advice,cost};
    }).sort((a,b)=>a.cost-b.cost);
    if(!choices.length)return '47 种动物都已记录！它们都在岛上住下啦。';
    const {sp}=choices[0];
    const need=gentleAdvice(sp);
    const extra=state.settings.hint==='vague'&&!need.includes('喜欢')?` ${preferenceSummary(sp)}。`:'';
    return `想见见${sp.name}吗？${need}${extra}`;
  }

  function askLyra() {
    showLyraLines([hintSpeech()], { replace: true });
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
  let lastBehaviorScan=0, behaviorQuietSince=0, behaviorNextAt=0;
  const behaviorNotices=new Map();
  function checkBehaviorNews(now){
    if(!world||!canVisit()||visit||paint||state.expanding){ behaviorQuietSince=0; return; }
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
    if(!world.lyra?.isAwayFromHome?.()) return;
    const candidates=[];
    for(const id of state.everHosted){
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
    world.markBehaviorTarget?.(pick.id, 75000);
    const where=behaviorPlace(sp);
    showLyraLines([behaviorSpeech(sp,pick.info.type,where)], { replace: true });
  }
  function waitingLabel(){
    if(visit)return;
    $('visit-time').textContent='';
    $('visit-mail').dataset.status=state.everHosted.size===SPECIES.length?'47 种动物都已入住。':waiting.size?'正在等信，长按右上角时钟可加速。':'暂无符合条件的访客。看看手记里它们喜欢什么，慢慢调整生境再等来信吧。';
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
    return sp.name+(again?'又带着同伴来看你啦。':'来访了。')+'去岛上'+place+'附近，'+(above?'抬头看树冠下伸出的枝条。':'留意发光的身影。')+(again?'点中它，族群会变得更热闹~':'点中它就能入住。');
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
  function mail(text){
    const box=$('visit-mail');
    const line=document.createElement('div');
    line.textContent=text;
    box.prepend(line);
    if(box.children.length>40)box.lastChild.remove();
    box.scrollTop=0;
    $('visit-dot').hidden=!box.hidden;
  }
  function clockLabel(){
    const n=Math.ceil(visit?.left||0);
    $('visit-time').textContent=n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'';
  }
  function evaluateIsland({initial=false}={}){
    if(initial){
      visit=null; waiting.clear(); clockLabel();
      $('visit-button').setAttribute('aria-expanded','false');
      $('visit-mail').replaceChildren();
      $('visit-mail').hidden=$('visit-dot').hidden=true;
      if(restoredVisit){
        const {id,cell,left}=restoredVisit;
        restoredVisit=null;
        visit={id,left};
        state.animalCells.set(id,cell);
        delete $('visit-mail').dataset.status;
        mail(SPECIES_BY_ID.get(id).name+'还在等你，点中它就能入住。');
        clockLabel();
      }
    }
    const ev=state.lastEval=engine.evaluateAll(state.grid,state.size,state.everHosted);
    siteCache.clear();
    ensureAnimalCells();
    const used=new Set(state.animalCells.values());
    const pool=SPECIES.filter(sp=>{
      const r=ev.results[sp.id];
      if(!r.eligible)return false;
      if(state.everHosted.has(sp.id))return !visit&&socialCanGrow(sp.id);
      r.spaceBlocked=visit?.id!==sp.id&&cellsForSpecies(sp,ev,used)==null;
      return !r.spaceBlocked;
    });
    for(const id of waiting.keys())if(!pool.some(sp=>sp.id===id))waiting.delete(id);
    if(!visit)for(const sp of pool){
      if(!waiting.has(sp.id))waiting.set(sp.id,{left:null,revisit:state.everHosted.has(sp.id)});
    }

    waitingLabel();
    renderBuildGuide();
    updateHeader(); updateCabin();
    if(world)world.syncAnimals(animalList());
    syncAtlasDiscoveries();
    saveIsland();
  }
  function canVisit(){
    return world&&!startupGate&&!introActive&&!document.hidden&&!world.indoors&&!document.querySelector('dialog[open]');
  }
  function tickVisits(){
    const now=performance.now();
    const dt=lastVisitTick===null?0:(now-lastVisitTick)/1000;
    lastVisitTick=canVisit()?now:null;
    if(lastVisitTick===null)return;
    if(visit){
      visit.left-=dt*timeRate;
      if(visit.left<=0){
        const leaving=SPECIES_BY_ID.get(visit.id);
        mail(visit.revisit?leaving.name+'这次没带来新同伴，改天再等等它':leaving.name+'已经离开');
        if(!state.everHosted.has(visit.id))state.animalCells.delete(visit.id);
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
        showLyraLines([message],{replace:true});
      }
    }

    if(!ready.length)return;
    evaluateIsland();
    const ids=ready.filter(id=>waiting.has(id));
    if(!ids.length)return;
    const newIds=ids.filter(id=>!state.everHosted.has(id));
    const againIds=ids.filter(id=>state.everHosted.has(id));
    const pickFrom=newIds.length&&againIds.length
      ? (Math.random()<.75?newIds:againIds)
      : (newIds.length?newIds:againIds.length?againIds:ids);
    const id=pickFrom[Math.floor(Math.random()*pickFrom.length)];
    const revisit=state.everHosted.has(id);
    visit={id,left:state.everHosted.size?randomSeconds(90,180):180,revisit};
    ensureAnimalCells();
    if(!state.animalCells.has(id)){visit=null;waiting.delete(id);return}
    waiting.clear();
    world.syncAnimals(animalList());
    const sp=SPECIES_BY_ID.get(id);
    delete $('visit-mail').dataset.status;
    mail(revisit?sp.name+'带着同伴又来到岛上了，快去找找它':sp.name+'到访了，及时点中它就会入住');
    if(testing)saveIsland();
    clockLabel(); updateCabin();
    showLyraLines([visitHint(sp)],{replace:true});
    renderBuildGuide();
  }
  function observeVisitor(id){
    if(!canVisit())return;
    if(state.everHosted.has(id)&&visit?.id!==id){
      recordBehavior(id);
      return openJournal(id);
    }
    if(visit?.id!==id)return;
    tickVisits();
    if(visit?.id!==id)return;
    if(state.everHosted.has(id)){
      const sp=SPECIES_BY_ID.get(id);
      visit=null;
      clockLabel();
      state.revisits[id]=(Number(state.revisits[id])||0)+1;
      recordBehavior(id,{quiet:true});
      pushLog('group',`${sp.name}的族群更热闹了`);
      evaluateIsland();
      showToast(`${sp.name}的族群更热闹啦！`,3600);
      return;
    }
    visit=null;
    clockLabel();
    const beforeBatches=materialBatchCount();
    state.everHosted.add(id);
    recordBehavior(id);
    const weatherFound=unlockWeathersForSpecies([id],{announce:false});
    const afterBatches = materialBatchCount(state.everHosted.size);
    if (afterBatches > beforeBatches) {
      renderRack();
      const additions=MATERIAL_BATCHES.slice(beforeBatches,afterBatches).flat();
      const text=materialUnlockMessage(beforeBatches,afterBatches);
      pushLog('material',text);
      showToast(text,5200);
      for(const tab of $('rack-tabs').children){
        if(RACKS[tab.dataset.rack].items.some(id=>additions.includes(id)))tab.classList.add('delivery');
      }
      $('basket-btn').classList.add('delivery');
    }
    else renderMaterialProgress();

    pushLog('record','已收入手记：'+SPECIES_BY_ID.get(id).name);
    evaluateIsland();
    if(state.settings.announceGuests)showNews(id);
    if($('test-species').value===id){
      recommendTarget();
      if(testing)saveIsland();
    }
    if(!waiting.size&&state.settings.mode!=='quiet')showLyraLines([hintSpeech()],{replace:true});
    announceWeatherDiscoveries(weatherFound);

  }

  // ---------- world refresh ----------
  function refreshWorldGrid() {
    if (!world) return;
    mapDirty=true;
    world.setIsland(state.grid,state.size,state.season,state.touched,state.plantKinds);
    const spot = cabinSpot();
    if (spot) world.setCabin(spot.x, spot.z, spot.rotation);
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

  function updateHintText() {
    if(soil())setLyra('贴着沙滩向海里拖动土块，就能接出新的陆地。按 Esc 放下材料。',{force:true});
    const idle=emptyHand&&!state.expanding&&!state.clearing;
    $('empty-hand').setAttribute('aria-pressed',idle);
    $('hint-pill').textContent = idle?(world?.walking?'WASD 行走 · 贴边持续转头 · F 锁定鼠标 · Esc 释放 · Alt 暂停':'空手拖动旋转 · 滚轮缩放 · 点小地图瞬移 · 右上角选材料') : state.expanding
      ? '扩岛：从现在的海岸往海里拖成草地；虚线框是 150×150 上限。'
      : state.clearing
        ? '收回：点击或拖动移除已有景观。再点“收回中”退出。'
        : world?.walking
          ? 'WASD 行走 · 移动鼠标环顾 · 左键建造 · Esc 空手'
          : '选材料后点击地面 · 按住拖动可连片 · 右键拖动环顾 · 滚轮缩放';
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
    if (world?.walking) leaveWalk();
    emptyHand=true;state.expanding = true;
    state.clearing = false;
    state.capWarned = false;
    renderRack();
    renderClear();
    renderToolOptions();
    world.fitCameraSize(MAX_SIZE, true);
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
    world.fitCameraSize(state.activeSize, true);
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
    world.fitCameraSize(MAX_SIZE, true);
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
    world.toggleWalking(false);
    const b = $('view-btn');
    b.classList.remove('on');
    b.textContent = '第一人称';
    updateHintText();
  }

  // ---------- island actions ----------
  function resetIslandState({ announce = true } = {}) {
    leaveWalk();
    const fresh = makeStarter();
    state.size = MAP_SIZE;
    state.substrate.fill(0); state.owners.fill(0); state.grid = fresh.grid;
    state.plantKinds.fill(0);
    state.touched = fresh.touched;
    state.activeSize = computeActiveSize();
    state.expanding = false;
    state.capWarned = false;
    state.clearing = false;
    state.everHosted = new Set();
    state.behaviors = {};
    state.revisits = {};
    document.querySelectorAll('.delivery').forEach(b=>b.classList.remove('delivery'));
    restoreOrder();state.minute=480;state.night=false;world?.setNight(false);
    state.unlockedWeathers = new Set(['春晴']);
    state.season = '春晴';
    state.animalCells = new Map();
    state.lastEval = null;
    state.logs = [];
    state.history = [];
    state.newsId = null;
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
    const candidates=[...available,...MATERIAL_BATCHES.flat()];
    const id=candidates.find(item=>{
      const type=PLANTS_BY_CODE.get(item)?.type||item;
      return types.includes(DATA.types[type]?.scoreAs||type);
    });
    if(!id)return null;
    const plant=PLANTS_BY_CODE.get(id);
    const type=plant?.type||id;
    const rack=plant?'植物':RACKS.land.items.includes(id)?'水陆':'构件';
    const unlock=available.has(id)?0:3*(1+MATERIAL_BATCHES.findIndex(batch=>batch.includes(id)));
    return {type,plant,unlock,label:rack+' → '+materialLabel(id)};
  }

  function buildStep(rule,detail){
    if(rule.kind==='host')return '先选「'+rule.name+'」为目标，等它来访并点中它。';
    if(rule.kind==='human')return rule.mode==='far'?'用「收回」移走附近屋宇，离栖息地至少 '+(rule.radius+1)+' 格。':'在栖息地 '+rule.radius+' 格内放一座屋宇。';
    if(rule.kind==='distance')return '把'+materialLabel(TYPE_KEYS[rule.left[0]])+'放在'+materialLabel(TYPE_KEYS[rule.right[0]])+'旁，相距不超过 '+rule.value+' 格。';
    if(rule.kind==='edge')return '让'+rule.text.split('共享边')[0].replace('–','和')+'贴边相邻，沿边延长 '+(detail.target-detail.actual)+' 格。';
    const item=guideMaterial(rule);
    if(!item)return rule.text;
    if(item.unlock)return item.label+' 还未解锁。再记录 '+(item.unlock-state.everHosted.size)+' 种，或点「推荐目标」换一种。';
    const {plant,type,label}=item;
    const missing=Math.max(1,detail.target-detail.actual);
    const amount=plant?Math.ceil(missing/plant.footprint**2):missing;
    const unit=plant?'株':DATA.types[type].measure==='count'?'个':'格';
    let where='放在空草地上';
    if(type==='fresh')where=missing>=20?'用 5×5 笔刷点空草地，沿岸留草甸':'用小笔刷在空草地上补水，沿岸留草甸';
    if(type==='mudflat')where='用 1 格笔刷沿海岸铺，旁边留海水';
    if(type==='mud')where='贴着淡水边缘铺在陆地上';
    if(type==='aquatic')where='先挖淡水，再把它种在水面上，另留一片开阔水面';
    if(type==='reed')where='沿淡水岸种在陆地上，保留水面';
    if(rule.kind==='patch')where='贴着最大林地往外种，树丛之间不留空格';
    if(type==='house')where='靠近淡水放置，预留 3×3 空地';
    if(type==='grass')where='也可以用「收回」恢复原来的草地';
    if(type==='tidal')where='沿海岸挖，保持和外海连通';
    if(type==='lamp')where='放在墙边，与墙相距不超过 10 格';
    return label+'，再'+(plant?'种':'放')+amount+unit+'。'+where+'。';
  }

  function buildAdvice(sp){
    const r=state.lastEval.results[sp.id];
    if(state.everHosted.has(sp.id))return '已经入住。点「推荐目标」继续，也可以自行选一种。';
    if(visit?.id===sp.id)return visitHint(sp);
    if(r.total>=r.upper){
      const type=sp.coreTypes.find(k=>!['grass','tidal'].includes(k)&&state.lastEval.metrics.positions[IDX[k]]?.length);
      return '超过来访区间。试着用「收回」移除少量'+(type?materialLabel(type):'材料')+'，每次只收一处，留意下方落脚条件。';
    }
    const spec=engine.prepared.find(x=>x.id===sp.id);
    const gate=r.gates.findIndex(g=>!g.pass);
    if(gate>=0)return buildStep(spec.gates[gate],r.gates[gate]);
    if(r.eligible&&!allowedPlacementTypes(sp,state.lastEval.metrics).length)return '还缺落脚点。'+attractionHints[sp.id];
    if(r.spaceBlocked){
      const habitat=allowedPlacementTypes(sp,state.lastEval.metrics)[0];
      return '换一片离其他动物至少 5 格的位置，给「'+materialLabel(habitat)+'」留出落脚点，周围 8 格内要有'+nearbyCover[sp.id].map(materialLabel).join('或')+'。';
    }
    if(r.eligible)return visit?'条件已满足，等当前访客入住或离开后再抽取。':'已进入候选。保持现有生境，留意信封。长按时钟可加速。';
    const options=[r.c,r.r,r.f,r.s].flatMap(group=>group.details).filter(d=>!d.pass);
    const step=options.find(d=>guideMaterial(d.raw)?.unlock===0)||options[0];
    return step?'落脚条件已满足，再提高生境分。'+buildStep(step.raw,step):attractionHints[sp.id];
  }

  function renderBuildGuide(){
    if($('test-panel').hidden||!state.lastEval)return;
    const select=$('test-species');
    for(const opt of select.options){
      opt.textContent=(state.everHosted.has(opt.value)?'✓ ':visit?.id===opt.value?'来访 · ':waiting.has(opt.value)?'候选 · ':'')+SPECIES_BY_ID.get(opt.value).name;
    }
    const sp=SPECIES_BY_ID.get(select.value),r=state.lastEval.results[sp.id];
    $('test-progress').textContent='已入住 '+state.everHosted.size+'/47';
    const advice=buildAdvice(sp);
    $('test-status').textContent=advice;
    const tool=[...unlockedMaterials()].find(id=>advice.includes('→ '+materialLabel(id)+'，'));
    $('guide-tool').hidden=!tool;
    if(tool){
      $('guide-tool').textContent='选用「'+materialLabel(tool)+'」';
      $('guide-tool').onclick=()=>{
        if($('materials').hidden)$('basket-btn').click();
        setRack(Object.keys(RACKS).find(key=>RACKS[key].items.includes(tool)));
        $('rack-list').querySelector('[data-item="'+tool+'"]')?.click();
        if(advice.includes('5×5'))document.querySelector('[data-brush="5"]').click();
        else if(!fixedMaterial())document.querySelector('[data-brush="1"]').click();
      };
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
      '等待来访 · '+shortNames([...waiting.keys()],2)+'。长按右上角时钟加速。':'每建一笔都会更新条件。点「推荐目标」查看下一步。';
  }

  function recommendTarget(){
    const remaining=SPECIES.filter(sp=>!state.everHosted.has(sp.id));
    const ranked=remaining.map(sp=>{
      const r=state.lastEval.results[sp.id];
      const text=buildAdvice(sp);
      const cost=(r.spaceBlocked||r.total>=r.upper||text.includes('未解锁')||text.includes('先选')?500:0)+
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
    $('test-title').textContent=testing?'测试岛':'建造提示';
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
    leaveWalk();
    const sample = makeSampleIsland();
    state.size = MAP_SIZE;
    state.substrate.fill(0); state.owners.fill(0); state.grid = sample.grid;
    state.plantKinds.fill(0);
    state.touched = sample.touched;
    state.activeSize = computeActiveSize();
    state.expanding = false;
    state.capWarned = false;
    state.clearing = false;
    state.everHosted = new Set();
    state.behaviors = {};
    state.revisits = {};
    document.querySelectorAll('.delivery').forEach(b=>b.classList.remove('delivery'));
    restoreOrder();state.minute=480;state.night=false;world?.setNight(false);
    state.unlockedWeathers = new Set(['春晴']);
    state.season = '春晴';
    state.animalCells = new Map();
    state.lastEval = null;
    state.logs = [];
    state.history = [];
    state.newsId = null;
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
    const b=currentBrushSize(),o=Math.floor(b/2);
    for(let y=cy-o;y<cy-o+b;y++)for(let x=cx-o;x<cx-o+b;x++){
      if(outside(x,y))continue;
      const i=y*MAP_SIZE+x,k=TYPE_KEYS[state.grid[i]];
      if(state.owners[i])return true;
      if(k==='bare'||k==='tidal'||(k==='grass'&&!state.touched[i]))continue;
      if(!fixedMaterial()&&k===state.tool)continue;
      if((k==='fresh'||k==='stream')&&state.rack==='plant'&&['reed','aquatic','saltmarsh'].includes(state.tool))continue;
      return true;
    }
    return false;
  }
  function warnOverlap(){
    if(paint?.warned)return;
    if(paint)paint.warned=true;
    showToast('这里已有景观。请换个位置，或先用「收回」移除原来的景观。');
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
  function applyBrush(cx, cy) {
    const b=currentBrushSize();
    if(fixedMaterial()&&paint?.stamp&&Math.max(Math.abs(cx-paint.stamp.x),Math.abs(cy-paint.stamp.y))<b)return false;
    if(overlaps(cx,cy)){warnOverlap();return false}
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
    let changed = false;
    if(erase){
      const restore=i=>{
        if(paint.erased.has(i))return;
        paint.erased.add(i);
        const below=state.substrate[i];
        const type=below?below-1:IDX[baseLandKindAt(i%MAP_SIZE,Math.floor(i/MAP_SIZE))||'tidal'];
        if(state.owners[i]||state.grid[i]!==type||state.touched[i]||state.plantKinds[i])changed=true;
        state.grid[i]=type;
        state.touched[i]=below?1:0;
        state.owners[i]=state.substrate[i]=state.plantKinds[i]=0;
      };
      for(let y=cy-off;y<cy-off+b;y++)for(let x=cx-off;x<cx-off+b;x++){
        if(!isActiveCell(x,y))continue;
        const i=y*MAP_SIZE+x,owner=state.owners[i];
        if(!owner){restore(i);continue}
        const anchor=owner-1;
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
          markTouched(x, y);
          changed = true;
          continue;
        }
        const building=state.rack==='structure'&&b>1&&fixedMaterial();
        const type=building&&(x!==cx||y!==cy)?IDX.bare:IDX[state.tool];
        if(!fixedMaterial()&&state.grid[i]===type&&!state.plantKinds[i])continue;
        const previous=TYPE_KEYS[state.grid[i]];
        if((previous==='bare'&&state.touched[i])||previous==='fresh'||previous==='stream'){
          state.substrate[i]=state.grid[i]+1;
        }
        if(fixedMaterial()&&b>1)state.owners[i]=cy*MAP_SIZE+cx+1;
        state.touched[i]=1;
        state.plantKinds[i]=plantKind;
        changed=true;
        state.grid[i]=type;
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
    const cell = world.pickCell(e.clientX, e.clientY);
    if (!cell) return false;
    if(overlaps(cell.x,cell.y)){warnOverlap();return false}
    if(!allowed(cell.x,cell.y)){
      showToast(soil()?'从紧挨岸边的水格开始铺土。':state.tool==='aquatic'?'先挖一片淡水，再种水生植物。':'整个占地都要放在合适的地面上，海边可先铺土块。');
      return false;
    }
    const snap = snapshot();
    paint = {
      pointerId: e.pointerId,
      last: cell, stamp: null, erased:new Set(),
      changed:false, snapshot: snap,
    };
    paint.changed=applyBrush(cell.x,cell.y);
    preview(cell);
    return true;
  }

  function endPaint() {
    if (!paint) return;
    const { changed, snapshot: snap } = paint;
    paint = null;
    if (!changed) {
      if (state.expanding) showToast('要从现有的海岸往海里拖；点空海面不会长地。');
      return;
    }
    pushHistory(snap);
    const resized = updateActiveSize();
    if(soil()&&!state.grid.includes(IDX.tidal))showToast('岛上的方块已达到上限。');
    else if(soil()&&state.activeSize===MAX_SIZE&&!state.capWarned){
      state.capWarned=true;showToast('这一侧已到地图边缘，其他海岸还可以继续铺土。');
    }

    refreshWorldGrid();
    evaluateIsland({ announce: true });
    if(!visit&&!waiting.size&&state.settings.mode!=='quiet'){
      const tip=hintSpeech();
      if(lyraState.lines[lyraState.index]!==tip)showLyraLines([tip],{replace:true});
    }
    if (state.expanding) {
      if (state.activeSize >= MAX_SIZE) noteCapReached();
    } else if (resized&&!world.walking) {
      world.fitCameraSize(state.activeSize, false);
    }
    updateHeader();
    updateCabin();
    updateHintText();
    world.setBrush(null, state.brush, false);
  }

  function onCanvasPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    if (e.button === 2 && world.walking)return;
    if (e.button === 2 || (!world.walking&&emptyHand&&!state.clearing&&!state.expanding)) {
      e.preventDefault();
      orbit = { click:e.button===0, distance:0, pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      world.canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    if(world.indoors){
      if(world.hitsShelf(e.clientX,e.clientY))window.openArchiveShelf();
      return;
    }
    if(emptyHand&&!state.clearing&&!state.expanding){
      const id=world.pickAnimal(e.clientX,e.clientY);
      if(id){observeVisitor(id);return}
      if(!world.pickCabin(e.clientX,e.clientY))return;
    }
    if(visit && world.pickAnimal(e.clientX,e.clientY)===visit.id){
      e.preventDefault(); observeVisitor(visit.id); return;
    }
    if (world.pickCabin(e.clientX, e.clientY)) {
      e.preventDefault();
      openCabin();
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
    if(world.walking&&!document.pointerLockElement&&!paint&&!e.altKey&&e.pointerType==='mouse'&&!document.querySelector('dialog[open]')){
      world.walkLook(e.movementX,e.movementY);
    }
    if(world.indoors||(!orbit&&emptyHand&&!state.clearing&&!state.expanding))return;
    if (orbit) {
      if (e.pointerId !== orbit.pointerId) return;
      const dx = e.clientX - orbit.x, dy = e.clientY - orbit.y;
      orbit.distance+=Math.hypot(dx,dy);
      if (world.walking) world.walkLook(dx, dy);
      else world.rotate(dx, dy);
      orbit.x = e.clientX; orbit.y = e.clientY;
      return;
    }
    if (paint && e.pointerId === paint.pointerId) {
      const cell = world.pickCell(e.clientX, e.clientY);
      if (!cell) return;
      const changed = paintLine(paint.last, cell);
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
      if(orbit.click&&orbit.distance<5){
        const id=world.pickAnimal(e.clientX,e.clientY);
        if(id)observeVisitor(id);else if(world.pickCabin(e.clientX,e.clientY))openCabin();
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
    // Edge scrolling also works in embedded browsers without pointer lock.
    let edgeX=0,edgeY=0,last=0,paused=false;
    const stopEdge=()=>{edgeX=edgeY=0};
    const speed=(p,size)=>Math.max(0,1-Math.max(0,size-p)/34)**2-Math.max(0,1-Math.max(0,p)/34)**2;
    window.addEventListener('pointermove',e=>{
      if(e.target!==canvas||e.pointerType!=='mouse'||!world.walking||document.pointerLockElement||e.altKey)return stopEdge();
      edgeX=speed(e.clientX,innerWidth);
      edgeY=speed(e.clientY,innerHeight);
    });
    function turn(now){
      const dt=Math.min(.05,(now-last)/1000);last=now;
      if(!world.walking||paint||paused||document.hidden||document.pointerLockElement||document.querySelector('dialog[open]'))stopEdge();
      if(edgeX||edgeY)world.walkLook(edgeX*dt*500,edgeY*dt*385);
      requestAnimationFrame(turn);
    }
    requestAnimationFrame(turn);
    window.addEventListener('blur',()=>{stopEdge();paused=false});
    document.addEventListener('keydown',e=>{
      if(e.key==='Alt'){paused=true;stopEdge()}
      if(!world.walking||e.repeat||e.code!=='KeyF'||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
      if(document.pointerLockElement)return document.exitPointerLock();
      if(canvas.requestPointerLock)canvas.requestPointerLock()?.catch(()=>showToast('可把鼠标移到屏幕边缘持续转头。'));
    });
    window.addEventListener('keyup',e=>{if(e.key==='Alt')paused=false});
    document.addEventListener('pointerlockerror',()=>showToast('当前浏览器未开启鼠标锁定，可贴边持续转头。'));
    document.addEventListener('pointerlockchange',()=>{
      stopEdge();
      document.body.classList.toggle('aiming',document.pointerLockElement===canvas);
    });
    document.addEventListener('mousemove',e=>{
      if(document.pointerLockElement===canvas&&!paused&&!paint&&world.walking)world.walkLook(e.movementX,e.movementY);
    });
    new MutationObserver(()=>{
      if(document.pointerLockElement&&document.querySelector('dialog[open]'))document.exitPointerLock();
    }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    canvas.addEventListener('pointermove', onCanvasPointerMove);
    canvas.addEventListener('pointerup', onCanvasPointerUp);
    canvas.addEventListener('pointercancel', onCanvasPointerUp);
    canvas.addEventListener('pointerleave', onCanvasPointerLeave);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      if (!world.walking) world.zoom(e.deltaY);
    }, { passive: false });
  }

  // ---------- settings ----------
  function bindSettings() {
    document.querySelectorAll('.mode-seg button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.settings.mode = btn.dataset.mode;
        saveSettings();
        updateCabin();
      });
    });
    document.querySelectorAll('.hint-seg button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.settings.hint = btn.dataset.hint;
        saveSettings();
        updateCabin();
      });
    });
    $('announce-guests').addEventListener('change', () => {
      state.settings.announceGuests = $('announce-guests').checked;
      saveSettings();
    });
  }

  // ---------- boot ----------
  function init() {
    loadSettings();
    const params = new URLSearchParams(location.search);
    const requestSample = params.get('sample') === '1';
    const forceFresh = params.get('fresh') === '1';
    const skipOpening = testing || requestSample || forceFresh;
    startupGate = !skipOpening;
    introActive = startupGate;
    if (skipOpening) document.documentElement.dataset.skipOpening = 'true';
    const loaded = (testing||!skipOpening)&&loadIsland();
    pendingTitleWelcome = !loaded && !requestSample && startupGate;
    if (!loaded) {
      const starter = requestSample ? makeSampleIsland() : makeStarter();
      state.size = MAP_SIZE;
      state.substrate.fill(0); state.owners.fill(0); state.grid = starter.grid;
      state.plantKinds.fill(0);
      state.touched = starter.touched;
      state.activeSize = START_SIZE;
      state.expanding = false;
      state.capWarned = false;
      state.everHosted = new Set();
      state.behaviors = {};
      state.revisits = {};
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


    DATA.types.bare.name='土块';
    initHud();
    initTestPanel();
    syncLyraPortrait();
    $('start-build').onclick=()=>{
      $('welcome').close();if(world.indoors)$('exit-room').click();leaveWalk();disarm();
      if($('materials').hidden)$('basket-btn').click();
      setRack('land');
      $('rack-list').querySelector('[data-item="fresh"]')?.click();
      document.querySelector('[data-brush="5"]').click();
      setLyra('已选好淡水和 5 格笔刷。在空草地上点一下，等中华蟾蜍来访。',{force:true});
    };
    if(!testing&&!loaded&&!requestSample&&!startupGate)$('welcome').showModal();
    // The cabin only belongs to the player's side of the shore; it scores nothing.
    renderRack();
    renderBrush();
    renderClear();
    renderToolOptions();
    syncPanelOffset();
    bindCanvas();
    bindSettings();
    window.addEventListener('resize', syncPanelOffset);

    world.setIsland(state.grid,MAP_SIZE,state.season,state.touched,state.plantKinds);
    const spot = cabinSpotFor(START_SIZE);
    world.setCabin(spot.x, spot.z, spot.rotation);
    world.fitCameraSize(state.activeSize, true);
    if (state.night) world.setNight(true);
    world.syncAnimals([]);
    evaluateIsland({ announce: false, initial: true });
    unlockWeathersForSpecies([...state.everHosted], { announce: false });
    saveIsland();
    refreshUI();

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
      state.clearing = !state.clearing;emptyHand=true;
      renderRack();
      renderClear();
      renderToolOptions();
      updateHintText();
      if (state.clearing) {
        setLyra('收回工具：点中景观即可移除，多格植物和构件会整件收回。再点一次“收回中”退出。', { force: true });
      }
    });
    $('view-btn').onclick=()=>{
      if(world.walking) return leaveWalk();
      if(state.expanding) exitExpandMode({quiet:true});
      disarm();
      if(world.toggleWalking(true,null)){
        $('view-btn').textContent='俯视';
        world.setBrush(null,1,false);
        updateHintText();
        setLyra('鼠标停在屏幕边缘就能一直转头。按 F 自由环顾，用准星点击动物，Esc 释放鼠标。',{force:true});
      }
    };
    $('expand-btn').addEventListener('click', toggleExpandMode);
    $('cabin-expand').addEventListener('click', () => {
      if ($('cabin-dialog').open) $('cabin-dialog').close();
      if (state.expanding) exitExpandMode();
      else enterExpandMode();
    });
    $('enter-room').onclick=()=>{
      $('map-frame').classList.remove('large');
      $('cabin-dialog').close();
      world.enterRoom();
      document.body.classList.add('indoors');
      $('exit-room').hidden=false;
      $('hint-pill').textContent='WASD 走动 · 移动鼠标环顾 · 点击书架翻阅档案';
      setLyra('欢迎来我的小屋。正对门的那排书，收着岛上动物的档案。',{force:true});
    };
    $('exit-room').onclick=()=>{
      world.exitRoom();mapDirty=true;
      document.body.classList.remove('indoors');
      $('exit-room').hidden=true;
      updateHintText();
      setLyra("海风又吹起来了。想在岛上添些什么呢？",{force:true});
    };
    $('cabin-btn').onclick=()=>{disarm();$('enter-room').click()};
    $('lyra-avatar').addEventListener('click', () => {
      const unread = $('lyra-unread');
      if (unread) unread.hidden = true;
      askLyra();
    });
    $('lyra-next').addEventListener('click', lyraAdvance);
    $('lyra-close').addEventListener('click', closeLyraDialogue);
    $('lyra-dialogue').addEventListener('click', event => {
      if (event.target.closest('button')) return;
      lyraAdvance();
    });
    $('journal-btn').addEventListener('click', () => openJournal());
    $('journal-read-archive').addEventListener('click', () => {
      if (!state.everHosted.has(selectedRecord)) return;
      syncAtlasDiscoveries();
      if (window.openWildlifeAtlas) window.openWildlifeAtlas(selectedRecord, 'journal');
      else window.openArchiveShelf?.();
    });
    $('news-open').addEventListener('click', () => {
      if (state.newsId) openJournal(state.newsId);
      $('news-card').hidden = true;
    });
    $('house-settings').onclick=openCabin;
    $('cabin-sample').addEventListener('click', loadSample);
    $('cabin-restart').addEventListener('click', restartIsland);

    // One game day takes six minutes. Reload resumes at the saved minute.
    const clockButton=$('day-btn');
    let holdTimer=null, heldBy=null;
    function changeRate(rate){
      daylight();
      tickVisits();
      timeRate=rate;
      clockButton.classList.toggle('fast',rate>1);
      clockButton.setAttribute('aria-pressed',String(rate>1));
    }
    function holdClock(key){
      if(heldBy!==null||!canVisit())return;
      heldBy=key;
      holdTimer=setTimeout(()=>{if(canVisit())changeRate(5)},350);
    }
    function releaseClock(){
      clearTimeout(holdTimer);
      heldBy=null;
      if(timeRate!==1)changeRate(1);
    }
    clockButton.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary)return;
      clockButton.setPointerCapture(e.pointerId);
      holdClock(e.pointerId);
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture']){
      clockButton.addEventListener(name,e=>{if(heldBy===e.pointerId)releaseClock()});
    }
    clockButton.oncontextmenu=e=>e.preventDefault();
    clockButton.onkeydown=e=>{
      if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)holdClock(e.code)}
    };
    clockButton.onkeyup=e=>{if(heldBy===e.code)releaseClock()};
    clockButton.onblur=releaseClock;
    window.addEventListener('blur',releaseClock);
    document.addEventListener('visibilitychange',releaseClock);
    let lastTick=Date.now();
    let lastLight=-1;
    function daylight(){
      if(startupGate || introActive){ lastTick=Date.now(); return; }
      const now=Date.now();
      const ticks=Math.max(0,Math.floor((now-lastTick)/250));
      lastTick+=ticks*250;
      state.minute=(state.minute+ticks*timeRate)%1440;
      const minute=state.minute;
      const level=Math.max(0,Math.min(1,(Math.abs(minute-720)-300)/120));
      const night=minute<360||minute>=1080;
      if(night!==state.night){state.night=night;world.setNight(night);syncLyraPortrait();if($('field-journal').open)showJournalDetail(selectedRecord)}
      world.setDusk(level);
      if(Math.abs(level-lastLight)>=.03||level!==lastLight&&(level===0||level===1)){
        lastLight=level;mapDirty=true;
      }
      $('day-btn').textContent=(night?'☾ ':'☀ ')+[Math.floor(minute/60),minute%60].map(v=>String(v).padStart(2,'0')).join(':');
    }
    daylight();
    setInterval(()=>{if(heldBy!==null&&!canVisit())releaseClock();daylight()},250);
    setInterval(()=>{tickVisits();checkBehaviorNews(performance.now());},250);
    document.addEventListener('visibilitychange',()=>{lastVisitTick=null});
    $('visit-button').onclick=()=>{
      const box=$('visit-mail');
      box.hidden=!box.hidden;
      $('visit-dot').hidden=true;
      $('visit-button').setAttribute('aria-expanded',String(!box.hidden));
    };
    window.openIslandRecord=id=>{
      if(!state.everHosted.has(id))return;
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
    $('field-journal').addEventListener('click', e => {
      if (e.target === $('field-journal')) $('field-journal').close();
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
      if(testing){
        setLyra(visit?visitHint(SPECIES_BY_ID.get(visit.id)):loaded?'已接着上次的测试岛。点「推荐目标」查看下一步。':'测试岛会独立保存。先用 5×5 淡水笔刷在空草地上点一下，再沿岸留下草甸。',{force:true});
      }else if (requestSample) {
        setLyra('这是一个示例岛，不是唯一答案。看看景色，再删掉几块重新搭也可以。', { force: true });
      } else if (!state.everHosted.size && !visit) {
        setLyra('嗨，我是 Lyra！码头旁是我的小屋。先在空地上添一小片浅水，岸边留些草地，说不定会有小动物喜欢这里。点我的头像可以问我下一步。', { force: true });
      } else {
        setLyra('岛上的搭建还在。慢慢补，或者去小屋看看手记。', { force: true });
      }
    }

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
      lastTick = Date.now();
      daylight();
      if (titleChoice) {
        saveIsland();
        syncAtlasDiscoveries();
        showEntryGreeting();
      }
      if (pendingTitleWelcome && titleChoice === 'new') {
        pendingTitleWelcome = false;
        const welcome = $('welcome');
        if (welcome && !welcome.open) welcome.showModal();
      }
    };

    const titleMenu = $('title-menu');
    const opening = $('opening');
    if (startupGate) {
      const titleContinue = $('continue-game');
      const titleNew = $('new-game');
      const titleSummary = $('save-summary');
      titleContinue.disabled = !loaded;
      titleSummary.textContent = loaded
        ? `本机存档 · 已记录 ${state.everHosted.size} / 47 种`
        : '尚无存档 · 从新游戏开始';

      function startFromTitle(startNew) {
        if (!startupGate || titleChoice) return;
        if (!startNew && !loaded) return;
        if (startNew && loaded &&
            !window.confirm('新游戏将覆盖本机存档、岛上的搭建和手记，确定重新开始吗？')) return;
        titleChoice = startNew ? 'new' : 'continue';
        titleMenu.hidden = true;
        startupGate = false;
        if (startNew) resetIslandState({ announce: false });
        else syncAtlasDiscoveries();
        saveIsland();
        if (opening?.dataset.ready) opening.click();
        else if (opening) opening.dataset.enterRequested = 'true';
        else window.enterIsland(null, false);
      }

      titleContinue.addEventListener('click', () => startFromTitle(false));
      titleNew.addEventListener('click', () => startFromTitle(true));
      opening?.addEventListener('click', event => {
        if (!titleMenu.hidden) {
          event.stopImmediatePropagation();
          event.preventDefault();
          (titleContinue.disabled ? titleNew : titleContinue).click();
        }
      }, true);
    } else if (skipOpening) {
      opening?.remove();
      titleMenu?.remove();
    }

    // Greet before the heavy first frames can delay the requestAnimationFrame
    // callback; otherwise a behaviour prompt could race the opening line.
    if (!startupGate) showEntryGreeting();
    // Show the finished scene.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        $('loading').classList.add('is-hidden');
        setTimeout(() => { $('loading').hidden = true; }, 450);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

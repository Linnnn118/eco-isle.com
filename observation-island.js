(() => {
  'use strict';

  const dialog = document.querySelector('#observation-island');
  if (!dialog) return;

  const mapFrame = dialog.querySelector('#obs-map');
  const closeButton = dialog.querySelector('#obs-close');
  const groups = dialog.querySelector('#obs-groups');
  const legend = dialog.querySelector('#obs-species');
  const detail = dialog.querySelector('#obs-detail');
  const status = dialog.querySelector('#obs-status');
  const pointTotal = dialog.querySelector('#obs-point-total');
  const pointMeta = dialog.querySelector('#obs-point-meta');
  const defaultDetail = detail ? detail.innerHTML : '';
  const mapOrigin = location.protocol === 'file:' || location.origin === 'null' ? '*' : location.origin;

  const fallbackColor = index => {
    const hue = (index * 137.507764 + 12) % 360;
    const saturation = [72, 58, 66][(index * 7) % 3];
    const lightness = [42, 50, 37][index % 3];
    return `hsl(${hue.toFixed(1)}, ${saturation}%, ${lightness}%)`;
  };
  const formatNumber = value => Number(value || 0).toLocaleString('zh-CN');
  const mark = name => { try { performance.mark(name); } catch {} };
  const link = (text, url) => {
    const anchor = document.createElement('a');
    anchor.textContent = text;
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  };
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  };
  const definitionList = entries => {
    const list = document.createElement('dl');
    for (const [term, value] of entries) {
      if (!value) continue;
      list.append(element('dt', term), element('dd', String(value)));
    }
    return list;
  };

  // 这些引用在用户真正打开地图前保持为空；脚本加载时不再依赖大文件。
  let species = [];
  let byId = new Map();
  let points = [];
  let mappedSpecies = [];
  let pointById = new Map();
  let groupNames = [];
  let totalRecords = 0;
  let dataReady = false;
  let loadingPromise = null;
  const scriptCache = new Map();

  let activeGroup = '';
  let activeSpecies = '';
  let hoverSpecies = '';
  let selectedPoint = null;
  let mapReady = false;
  const switchMap=dialog.querySelector('#obs-switch'),loadText=dialog.querySelector('#obs-load');
  let localMap=false,loadTimer,startTime,loadStage;
  function displayProgress(){
    clearInterval(loadTimer);
    if(mapReady){loadText.textContent='';return;}
    if(loadStage==='error'){loadText.textContent='街道地图加载失败，可切换本地地图';return;}
    const tick=()=>{
      const seconds=Math.floor((performance.now()-startTime)/1000);
      const label=localMap?'正在加载本地点位':loadStage==='tiles'?'正在加载街道和观测点':'正在加载上海街道底图';
      loadText.textContent=label+' · '+seconds+' 秒'+(seconds>=8&&!localMap?' · 可先用本地地图':'');
    };
    tick();
    if(dialog.open)loadTimer=setInterval(tick,1000);
  }
  function loadWallMap(local){
    mapReady=false;
    localMap=local;
    loadStage='start';
    startTime=performance.now();
    switchMap.hidden=false;
    switchMap.textContent=local?'返回在线街道地图':'切换本地地图';
    displayProgress();
    mark('atlas:iframe-src');
    mapFrame.src=(local?'上海分区油画地图.html':'atlas-shanghai.html')+'?atlas=1&all=1';
  }
  switchMap.onclick=()=>loadWallMap(!localMap);
  dialog.addEventListener('close',()=>clearInterval(loadTimer));
  let openSeq = 0;
  let pendingSpecies = '';

  // ---------- 本地脚本加载（不使用 fetch，也不访问网络） ----------
  function loadLocalScript(src) {
    if (scriptCache.has(src)) return scriptCache.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.lazyData = '';
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('无法读取 ' + src));
      };
      document.head.append(script);
    }).catch(error => {
      scriptCache.delete(src);
      throw error;
    });
    scriptCache.set(src, promise);
    return promise;
  }

  function hasCompleteColors() {
    const colors = window.WILDLIFE_OBSERVATION_COLORS;
    if (!colors || !Array.isArray(window.SPECIES) || !window.SPECIES.length) return false;
    return window.SPECIES.every(animal => typeof colors[animal.id] === 'string' && colors[animal.id]);
  }

  async function loadColorsIfNeeded() {
    if (hasCompleteColors()) return;
    scriptCache.delete('data/wildlife-observation-colors.js');
    try {
      await loadLocalScript('data/wildlife-observation-colors.js');
    } catch {}
    if (hasCompleteColors()) return;
    // 颜色文件依赖 window.SPECIES。如果它此前在物种脚本之前执行过，这里补一份
    // 与 data/wildlife-observation-colors.js 相同算法的兜底色，不让地图失效。
    const colors = {};
    (window.SPECIES || []).forEach((animal, index) => { colors[animal.id] = fallbackColor(index); });
    window.WILDLIFE_OBSERVATION_COLORS = colors;
  }

  // 这就是要求中的 ensureData()：打开地图时才按需加载物种（若缺失）、观测数据
  // 和颜色。已经存在于窗口上的数据直接复用，并优先使用全站共享的 IslandData
  // 加载器，避免和动物档案重复解析 3.37MB 的观测数据。
  function ensureData() {
    if (dataReady) return Promise.resolve();
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async () => {
      if (!Array.isArray(window.SPECIES) || !window.SPECIES.length) {
        scriptCache.delete('data/species.js');
        await loadLocalScript('data/species.js');
      }
      if (!Array.isArray(window.SPECIES) || !window.SPECIES.length) throw new Error('物种数据未载入');
      if (!window.WILDLIFE_OBSERVATIONS) {
        try {
          if (window.IslandData?.ensureObservations) await window.IslandData.ensureObservations();
        } catch {}
        if (!window.WILDLIFE_OBSERVATIONS) {
          scriptCache.delete('data/wildlife-observations.js');
          await loadLocalScript('data/wildlife-observations.js');
        }
      }
      if (!window.WILDLIFE_OBSERVATIONS || typeof window.WILDLIFE_OBSERVATIONS !== 'object') {
        throw new Error('观测数据未载入');
      }
      await loadColorsIfNeeded();
      initializeData();
    })().catch(error => {
      loadingPromise = null;
      throw error;
    });
    return loadingPromise;
  }

  function initializeData() {
    if (dataReady) return;
    if (!Array.isArray(window.SPECIES) || !window.SPECIES.length) throw new Error('物种数据未载入');
    if (!window.WILDLIFE_OBSERVATIONS || typeof window.WILDLIFE_OBSERVATIONS !== 'object') {
      throw new Error('观测数据未载入');
    }
    const colors = window.WILDLIFE_OBSERVATION_COLORS || {};
    byId = new Map();
    pointById = new Map();
    species = window.SPECIES.map((animal, index) => {
      const observation = window.WILDLIFE_OBSERVATIONS[animal.id] || { total: 0, points: [] };
      return {
        id: animal.id, name: animal.name, scientificName: animal.scientificName || '', group: animal.group,
        color: colors[animal.id] || fallbackColor(index),
        total: Number(observation.total) || 0,
        rawPoints: Array.isArray(observation.points) ? observation.points : []
      };
    });
    for (const animal of species) byId.set(animal.id, animal);
    points = [];
    for (const animal of species) {
      animal.points = animal.rawPoints.map(point => ({ ...point, species: animal }));
      for (const point of animal.points) pointById.set(point.id, point);
      points.push(...animal.points);
    }
    mappedSpecies = species.filter(animal => animal.points.length);
    groupNames = [...new Set(species.map(animal => animal.group))];
    totalRecords = 0;
    for (const animal of species) totalRecords += animal.total;
    dataReady = true;
    hoverSpecies = '';
    renderStats();
    renderGroups();
    renderLegend();
    if (legend) legend.setAttribute('aria-busy', 'false');
    mark('atlas:data-ready');
    syncState();
  }

  function renderStats() {
    if (!dataReady) return;
    if (pointTotal) pointTotal.textContent = formatNumber(points.length) + ' 个点';
    if (pointMeta) {
      pointMeta.textContent = `${formatNumber(mappedSpecies.length)} / ${species.length} 种可定位 · 上海记录 ${formatNumber(totalRecords)} 条`;
    }
  }

  function matchesSpecies(animal) {
    return (!activeGroup || animal.group === activeGroup) && (!activeSpecies || animal.id === activeSpecies);
  }
  function activePointCount() {
    return points.reduce((count, point) => count + (matchesSpecies(point.species) ? 1 : 0), 0);
  }

  function postState() {
    if (!dataReady || !mapReady || !dialog.open || !mapFrame || !mapFrame.hasAttribute('src')) return;
    const target = mapFrame.contentWindow;
    if (!target) return;
    target.postMessage({
      type: 'atlas-map-all-state',
      species: activeSpecies,
      group: activeGroup,
      hover: activeSpecies || activeGroup ? '' : hoverSpecies,
      pointId: selectedPoint?.id || ''
    }, mapOrigin);
  }

  function renderGroups() {
    if (!dataReady || !groups) return;
    groups.replaceChildren(...['', ...groupNames].map(group => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = group || '全部物种';
      button.setAttribute('aria-pressed', String(activeGroup === group));
      button.addEventListener('click', () => {
        activeGroup = group;
        activeSpecies = '';
        selectedPoint = null;
        hoverSpecies = '';
        renderGroups();
        renderLegend();
        syncState();
      });
      return button;
    }));
  }

  function renderLegend() {
    if (!dataReady || !legend) return;
    legend.replaceChildren(...species.map(animal => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.species = animal.id;
      button.setAttribute('aria-pressed', String(activeSpecies === animal.id));
      button.disabled = !animal.points.length;
      button.title = animal.points.length
        ? `${animal.name} · ${formatNumber(animal.points.length)} 条可定位记录`
        : `${animal.name} · 暂无公开可定位记录`;
      const dot = document.createElement('i');
      dot.className = 'obs-dot';
      dot.style.setProperty('--dot', animal.color);
      const name = document.createElement('span');
      name.className = 'obs-species-name';
      name.textContent = animal.name;
      const count = document.createElement('small');
      count.textContent = formatNumber(animal.points.length);
      button.append(dot, name, count);
      button.addEventListener('click', () => {
        activeGroup = '';
        activeSpecies = activeSpecies === animal.id ? '' : animal.id;
        selectedPoint = null;
        hoverSpecies = '';
        renderGroups();
        renderLegend();
        syncState();
      });
      const highlight = on => {
        const next = on && animal.points.length ? animal.id : '';
        if (next === hoverSpecies) return;
        hoverSpecies = next;
        postState();
      };
      button.addEventListener('pointerenter', () => highlight(true));
      button.addEventListener('pointerleave', () => highlight(false));
      button.addEventListener('focus', () => highlight(true));
      button.addEventListener('blur', () => highlight(false));
      item.append(button);
      return item;
    }));
  }

  function syncState() {
    if (!dataReady) return;
    if (activeSpecies) {
      const animal = byId.get(activeSpecies);
      if (status && animal) status.textContent = `${animal.name} · ${formatNumber(activePointCount())} 个公开点位`;
    } else if (activeGroup) {
      if (status) status.textContent = `${activeGroup} · ${formatNumber(activePointCount())} 个公开点位`;
    } else if (status) {
      status.textContent = `全部物种 · ${formatNumber(points.length)} 个公开点位 · ${formatNumber(mappedSpecies.length)} 种可定位`;
    }
    if (selectedPoint && (
      (activeSpecies && selectedPoint.species.id !== activeSpecies) ||
      (activeGroup && selectedPoint.species.group !== activeGroup)
    )) selectedPoint = null;
    updateDetail();
    postState();
  }

  function renderPointDetail(point) {
    const animal = point.species;
    const fragment = document.createDocumentFragment();
    const kicker = element('p', '观测记录');
    kicker.className = 'obs-kicker';
    fragment.append(kicker);
    const head = document.createElement('div');
    head.className = 'obs-species-head';
    const dot = document.createElement('i');
    dot.className = 'obs-dot';
    dot.style.setProperty('--dot', animal.color);
    head.append(dot, element('h3', animal.name));
    fragment.append(head);
    if (animal.scientificName) {
      const latin = element('p', animal.scientificName);
      latin.style.color = 'var(--muted)';
      latin.style.fontStyle = 'italic';
      fragment.append(latin);
    }
    fragment.append(definitionList([
      ['日期', point.date], ['地点', point.place], ['观察者', point.observer],
      ['学名', point.taxon],
      ['公开坐标', `${Number(point.lat).toFixed(5)}°N，${Number(point.lon).toFixed(5)}°E`],
      ['定位精度', point.accuracy > 0 ? `公开位置约 ${formatNumber(point.accuracy)} 米内` : '']
    ]));
    const animalLine = element('p', `这个物种在地图上有 ${formatNumber(animal.points.length)} 个公开点位，上海共 ${formatNumber(animal.total)} 条记录。`);
    animalLine.className = 'obs-note';
    fragment.append(animalLine);

    // 观测点的逐条照片只存在于远端 iNaturalist；本地未随包分发这些照片。
    // 若共享的物种媒体库已经加载（例如刚翻阅过动物档案），就用它作安全配图；
    // 否则保持纯文字详情，不发出任何会失败的本地图片请求，也不为一张配图
    // 额外拉取 12MB 的媒体包。
    const cover = window.WILDLIFE_MEDIA && window.WILDLIFE_MEDIA[animal.id];
    if (cover && cover.path) {
      const image = document.createElement('img');
      image.src = cover.path;
      image.alt = animal.name + '的物种照片';
      image.loading = 'lazy';
      image.addEventListener('error', () => { image.hidden = true; });
      fragment.append(image);
      const credit = element('p', '');
      credit.className = 'obs-credit';
      credit.append(
        `${cover.photographer || ''} · `,
        link(cover.license || '照片许可', cover.licenseUrl || '#'),
        ' · ',
        link('照片原页', cover.source || '#')
      );
      fragment.append(credit);
    }

    const links = document.createElement('div');
    links.className = 'obs-detail-links';
    links.append(
      link('iNaturalist 原始观察 ↗', `https://www.inaturalist.org/observations/${point.id}`),
      link('OpenStreetMap 核对点位 ↗', `https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lon}#map=18/${point.lat}/${point.lon}`)
    );
    fragment.append(links);
    detail.replaceChildren(fragment);
    detail.scrollTop = 0;
  }

  function renderSpeciesDetail(animal) {
    const fragment = document.createDocumentFragment();
    const kicker = element('p', '物种概览');
    kicker.className = 'obs-kicker';
    fragment.append(kicker);
    const head = document.createElement('div');
    head.className = 'obs-species-head';
    const dot = document.createElement('i');
    dot.className = 'obs-dot';
    dot.style.setProperty('--dot', animal.color);
    head.append(dot, element('h3', animal.name));
    fragment.append(head);
    if (animal.scientificName) {
      const latin = element('p', animal.scientificName);
      latin.style.color = 'var(--muted)';
      latin.style.fontStyle = 'italic';
      fragment.append(latin);
    }
    fragment.append(definitionList([
      ['动物类群', animal.group],
      ['上海记录', `${formatNumber(animal.total)} 条`],
      ['可定位点位', `${formatNumber(animal.points.length)} 个`]
    ]));
    const text = element('p', animal.points.length
      ? '地图上的每一个点都是一条公开观测记录。点击任意一个点，查看拍摄日期、地点和原始记录。'
      : '这个物种暂无可在地图上标出的记录，可能是因为公开坐标的精度不足。它的完整资料仍保留在物种档案中。');
    text.className = 'obs-detail-lead';
    fragment.append(text);
    detail.replaceChildren(fragment);
    detail.scrollTop = 0;
  }

  function updateDetail() {
    if (!dataReady || !detail) return;
    if (selectedPoint) {
      renderPointDetail(selectedPoint);
    } else if (activeSpecies) {
      renderSpeciesDetail(byId.get(activeSpecies));
    } else {
      detail.innerHTML = defaultDetail;
      detail.scrollTop = 0;
    }
  }

  // ---------- 加载/失败状态 ----------
  function showLoadingState() {
    if (pointTotal) pointTotal.textContent = '载入中…';
    if (pointMeta) pointMeta.textContent = '本地观测数据';
    if (status) status.textContent = '正在载入本地观测数据…';
    if (groups) groups.replaceChildren();
    if (legend) {
      legend.setAttribute('aria-busy', 'true');
      const li = element('li', '正在载入本地观测数据，首次打开会读取本地文件，不需要联网。');
      li.style.cssText = 'padding:6px 4px;color:var(--muted);font-size:11px;line-height:1.55';
      legend.replaceChildren(li);
    }
    if (detail) detail.innerHTML = defaultDetail;
  }

  function retryLoad() {
    if (!dialog.open) return;
    const token = ++openSeq;
    showLoadingState();
    ensureData().then(() => {
      if (token !== openSeq || !dialog.open) return;
      prepareOpen(token);
    }).catch(error => {
      if (token !== openSeq || !dialog.open) return;
      showLoadError(error);
    });
  }

  function showLoadError(error) {
    if (pointTotal) pointTotal.textContent = '载入失败';
    if (pointMeta) pointMeta.textContent = '本地数据';
    if (status) status.textContent = '本地观测数据载入失败。请确认 data 目录完整后重试。';
    if (groups) groups.replaceChildren();
    if (legend) {
      legend.setAttribute('aria-busy', 'false');
      const li = document.createElement('li');
      li.style.cssText = 'padding:6px 4px;color:var(--muted);font-size:11px;line-height:1.55';
      const message = element('p', '无法载入本地观测数据。');
      message.style.cssText = 'margin:0 0 6px';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '重试载入';
      retry.style.cssText = 'display:inline-block;padding:3px 9px;border:1px solid #c4cfb8;border-radius:999px;background:#e6ebdd;color:#30482f;font:inherit;cursor:pointer';
      retry.addEventListener('click', retryLoad);
      li.append(message, retry);
      legend.replaceChildren(li);
    }
    console.warn('Observation island data failed:', error?.message || error);
  }

  // ---------- 打开 / 关闭 ----------
  function prepareOpen(token) {
    if (token !== openSeq || !dialog.open) return;
    activeGroup = '';
    activeSpecies = pendingSpecies && byId.has(pendingSpecies) && byId.get(pendingSpecies).points.length
      ? pendingSpecies
      : '';
    selectedPoint = null;
    hoverSpecies = '';
    renderStats();
    renderGroups();
    renderLegend();
    syncState();
    if (!mapFrame.hasAttribute('src')||loadStage==='error') loadWallMap(false);
    else displayProgress();
    closeButton?.focus({ preventScroll: true });
  }

  function open(speciesId) {
    if (dialog.open) return;
    mark('atlas:open');
    pendingSpecies = typeof speciesId === 'string' ? speciesId : '';
    const token = ++openSeq;
    dialog.showModal();
    closeButton?.focus({ preventScroll: true });
    if (dataReady) {
      prepareOpen(token);
      return;
    }
    showLoadingState();
    ensureData().then(() => {
      if (token !== openSeq || !dialog.open) return;
      prepareOpen(token);
    }).catch(error => {
      if (token !== openSeq || !dialog.open) return;
      showLoadError(error);
    });
  }

  window.addEventListener('message', event => {
    if (event.source !== mapFrame?.contentWindow) return;
    if (mapOrigin !== '*' && event.origin !== mapOrigin) return;
    const message = event.data;
    if (!message) return;
    if(message.type==='atlas-map-loading'&&!localMap){
      loadStage=message.stage;
      displayProgress();
      return;
    }
    if (message.type === 'atlas-map-ready') {
      mapReady = true;
      displayProgress();
      mark('atlas:map-ready');
      if (dialog.open && dataReady) postState();
      return;
    }
    if (message.type === 'atlas-map-close') {
      if (dialog.open) dialog.close();
      return;
    }
    if (message.type !== 'atlas-map-point' || !dialog.open || !dataReady) return;
    let point = pointById.get(message.pointId);
    if (!point) {
      point = mappedSpecies.find(item => item.points.some(candidate => candidate.id === message.pointId))
        ?.points.find(candidate => candidate.id === message.pointId);
      if (!point) return;
    }
    const resolved = point.species;
    if ((activeSpecies && activeSpecies !== resolved.id) || (activeGroup && resolved.group !== activeGroup)) {
      activeSpecies = '';
      activeGroup = '';
      renderGroups();
      renderLegend();
    }
    selectedPoint = point;
    syncState();
  });

  closeButton?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    openSeq++;
    hoverSpecies = '';
    document.querySelector('#wall-map-prompt')?.focus({ preventScroll: true });
  });
  window.addEventListener('pagehide', event => {
    if (!event.persisted) openSeq++;
  });

  window.openObservationIsland = open;
  document.querySelector('#wall-map-prompt')?.addEventListener('click', () => open());

  // 如果页面启动时（例如旧版 index.html）数据已经在全局，仍然保留立即初始化
  // 的兼容行为；否则首屏不读取任何大数据脚本。
  if (Array.isArray(window.SPECIES) && window.SPECIES.length &&
      window.WILDLIFE_OBSERVATIONS && hasCompleteColors()) {
    try {
      initializeData();
    } catch (error) {
      console.warn('Observation island eager init failed:', error?.message || error);
    }
  }
})();

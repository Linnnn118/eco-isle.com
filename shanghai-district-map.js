/* 上海观测地图 · 本地 Canvas 渲染器
 *
 * 这个文件不依赖 MapLibre、在线样式或瓦片。16 区边界来自本地
 * data/shanghai-districts-osm.js，观测点来自本地 data/wildlife-observations.js，
 * 周边海岸线来自本地 assets/map/east-china-coast.js（由仓库内 Natural Earth
 * 1:50m 数据裁切而来）。所有图层都在浏览器内绘制，断网时也能使用。
 *
 * 与父窗口的 postMessage 协议保持不变：
 *   atlas-map-ready / atlas-map-all-state / atlas-map-state /
 *   atlas-map-point / atlas-map-close
 */
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const embedded = window.parent !== window && params.get('atlas') === '1';
  const allMode = embedded && params.get('all') === '1';
  const parentOrigin = location.protocol === 'file:' || location.origin === 'null' ? '*' : location.origin;

  const container = document.querySelector('#district-map');
  const canvas = document.querySelector('#map-canvas');
  if (!container || !canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  const messageEl = document.querySelector('#map-message');
  const statusEl = document.querySelector('#selection');
  const listEl = document.querySelector('#districts');
  const speciesSelect = document.querySelector('#map-species');
  const tallyEl = document.querySelector('#point-key');
  const tooltipEl = document.querySelector('#map-tooltip');
  const popupEl = document.querySelector('#map-popup');
  const zoomInBtn = document.querySelector('#zoom-in');
  const zoomOutBtn = document.querySelector('#zoom-out');
  const zoomResetBtn = document.querySelector('#zoom-reset');
  const mapEl = document.querySelector('.map');

  // ---------- 常量：投影、范围与手绘参数 ----------
  const TAU = Math.PI * 2;
  const BASE = 1e6;                    // 本地墨卡托坐标单位（每 1 个世界宽度 = 1,000,000 单位）
  const ZOOM_MIN = 7.5;
  const ZOOM_MAX = 18;
  const NAME_ORDER = ['黄浦区','徐汇区','长宁区','静安区','普陀区','虹口区','杨浦区','闵行区',
    '宝山区','嘉定区','浦东新区','金山区','松江区','青浦区','奉贤区','崇明区'];
  const SHAPE_KEYS = ['Huangpu','Xuhui','Changning','Jing.an','Putuo','Hongkou','Yangpu','Minhang',
    'Baoshan','Jiading','Pudong','Jinshan','Songjiang','Qingpu','Fengxian','Chongming'];
  // 只保留上海主城与近郊范围内的行政多边形。OSM 关系里包含远在苏北/皖南的农场飞地
  // 以及大片海域边界；那部分不属于本手绘底图的表现范围。
  const CORE_PART_BBOX = [120.0, 30.2, 123.2, 32.4];
  // 初始取景框扩大了一点，把最南、最东的公开观测点也包含进来。
  const FIT_FRAME = [[120.80, 30.56], [122.20, 31.92]];
  const PAN_FRAME = [[120.15, 30.0], [122.90, 32.4]];
  const FIT_PADDING = 24;
  const CENTRAL_LABELS = new Set(['黄浦区','徐汇区','长宁区','静安区','普陀区','虹口区','杨浦区']);
  // 区名位置是手绘标注位置（lon, lat），不是精确行政中心。
  const LABEL_POSITIONS = {
    '黄浦区':[121.485,31.221], '徐汇区':[121.423,31.181], '长宁区':[121.389,31.216],
    '静安区':[121.445,31.245], '普陀区':[121.384,31.257], '虹口区':[121.493,31.270],
    '杨浦区':[121.536,31.302], '闵行区':[121.391,31.097], '宝山区':[121.477,31.382],
    '嘉定区':[121.252,31.365], '浦东新区':[121.620,31.185], '金山区':[121.330,30.740],
    '松江区':[121.198,31.038], '青浦区':[121.100,31.158], '奉贤区':[121.468,30.906],
    '崇明区':[121.372,31.635]
  };
  // 上海郡色调色盘：低饱和的草绿、赭石、米黄，叠加纸纹后接近旧地图上的油画底色。
  const TINTS = ['#dcd0a2','#d0d8ad','#e1caa3','#d6c4a5','#c9d2ba','#e1d0aa','#c9d2a3',
    '#d7d2b2','#d1d5aa','#e2d3ab','#d4d9ab','#d9c8a3','#dcd6b5','#d2d7b0','#e0d0a7','#cdd7ae'];
  // 手绘水系示意（lon, lat）。只作定位参考，不参与任何地理精度声明。
  const RIVERS = [
    [[121.08,31.12],[121.15,31.11],[121.22,31.09],[121.28,31.06],[121.34,31.04],[121.39,31.02],
      [121.44,31.02],[121.47,31.04],[121.49,31.07],[121.49,31.13],[121.47,31.16],[121.46,31.19],
      [121.47,31.22],[121.48,31.235],[121.50,31.24],[121.51,31.26],[121.52,31.29],[121.53,31.32],
      [121.52,31.36],[121.51,31.39]],
    [[121.33,31.245],[121.37,31.245],[121.40,31.242],[121.43,31.245],[121.46,31.244],[121.485,31.244]]
  ];

  // 墨卡托投影。Base 坐标相对取景框中心，数值都在 ±几千，缩放时不会损失 Canvas 精度。
  function mercX(lon){ return lon / 360; }
  function mercYDown(lat){ return -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI); }
  const ORIGIN = {
    x: mercX((FIT_FRAME[0][0] + FIT_FRAME[1][0]) / 2),
    y: mercYDown((FIT_FRAME[0][1] + FIT_FRAME[1][1]) / 2)
  };
  function baseX(lon){ return (mercX(lon) - ORIGIN.x) * BASE; }
  function baseY(lat){ return (mercYDown(lat) - ORIGIN.y) * BASE; }
  function toBase(lon, lat){ return [baseX(lon), baseY(lat)]; }

  const fitWest = baseX(FIT_FRAME[0][0]);
  const fitEast = baseX(FIT_FRAME[1][0]);
  const fitNorth = baseY(FIT_FRAME[1][1]);
  const fitSouth = baseY(FIT_FRAME[0][1]);
  const panBounds = {
    minX: baseX(PAN_FRAME[0][0]), maxX: baseX(PAN_FRAME[1][0]),
    minY: baseY(PAN_FRAME[1][1]), maxY: baseY(PAN_FRAME[0][1])
  };

  // ---------- 运行状态 ----------
  let width = 0, height = 0, dpr = 1;
  let view = null;            // { zoom, cx, cy }
  let home = null;            // 复位/总览视图
  let atHome = true;
  let geometryReady = false;
  let dataReady = false;
  let readySent = false;
  let renderedOnce = false;
  let data = null;
  let districts = [];
  let districtButtons = [];
  let landPath = null;
  let landHitRings = [];
  let cityOutlinePath = null;
  let riverPaths = [];
  let selectedDistrict = null;
  let hoveredDistrict = null;
  let hoveredDistrictFromMap = false;
  let hoveredPoint = null;
  let activePoint = '';
  let showAllPoints = true;
  let allHidden = false;
  const allFocus = { species:'', group:'', hover:'' };
  let pendingParentState = null;
  let popupEntry = null;
  let pointerX = 0, pointerY = 0;
  let drag = null;
  let animation = null;
  let frameScheduled = false;
  let baseKey = '';
  let baseCanvas = null, baseCtx = null;
  let washPattern = null, seaPattern = null;
  let grainInstalled = false;
  let resizeObserver = null;
  let visibilityReady = false;
  let firstRenderMs = null;
  let lastRenderMs = 0;
  let lastBaseMs = 0;
  let renderCount = 0;

  // ---------- 小工具 ----------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fallbackColor = index => {
    const hue = (index * 137.507764 + 12) % 360;
    const saturation = [72, 58, 66][(index * 7) % 3];
    const lightness = [42, 50, 37][index % 3];
    return `hsl(${hue.toFixed(1)}, ${saturation}%, ${lightness}%)`;
  };
  const formatCount = n => Number(n || 0).toLocaleString('zh-CN');

  const mark = name => { try { performance.mark(name); } catch {} };

  function setMessage(text){
    if (!messageEl) return;
    if (text) {
      messageEl.textContent = text;
      messageEl.hidden = false;
    } else {
      messageEl.hidden = true;
      messageEl.textContent = '';
    }
  }

  function scale(){
    return (256 * Math.pow(2, view ? view.zoom : 9)) / BASE;
  }
  function effectiveMinZoom(){
    return Math.min(ZOOM_MIN, home ? home.zoom : ZOOM_MIN);
  }
  function effectiveMaxZoom(){
    return Math.max(ZOOM_MAX, home ? home.zoom : ZOOM_MAX);
  }
  function clampZoom(z){
    return clamp(z, effectiveMinZoom(), effectiveMaxZoom());
  }
  function clampCenter(cx, cy){
    return [clamp(cx, panBounds.minX, panBounds.maxX), clamp(cy, panBounds.minY, panBounds.maxY)];
  }
  function screenToBase(x, y, s = scale()){
    return [(x - width / 2) / s + view.cx, (y - height / 2) / s + view.cy];
  }
  function baseToScreen(bx, by, s = scale()){
    return [(bx - view.cx) * s + width / 2, (by - view.cy) * s + height / 2];
  }
  function localPoint(event){
    const rect = container.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  function makeHomeView(w, h){
    const pad = Math.min(FIT_PADDING, Math.min(w, h) * 0.1);
    const dx = Math.max(1, fitEast - fitWest);
    const dy = Math.max(1, fitSouth - fitNorth);
    const usableW = Math.max(1, w - pad * 2);
    const usableH = Math.max(1, h - pad * 2);
    const s = Math.min(usableW / dx, usableH / dy);
    return {
      zoom: Math.log2((s * BASE) / 256),
      cx: (fitWest + fitEast) / 2,
      cy: (fitNorth + fitSouth) / 2
    };
  }

  function makeRing(flat){
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < flat.length; i += 2) {
      const x = flat[i], y = flat[i + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { coords: flat, minX, minY, maxX, maxY };
  }
  function pointInRings(rings, x, y){
    let inside = false;
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      if (x < ring.minX || x > ring.maxX || y < ring.minY || y > ring.maxY) continue;
      const c = ring.coords;
      let hit = false;
      for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
        const xi = c[i], yi = c[i + 1], xj = c[j], yj = c[j + 1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
      if (hit) inside = !inside;
    }
    return inside;
  }

  // ---------- 数据：边界、岸线、河流 ----------
  function filterParts(geometry){
    const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    if (!Array.isArray(parts)) return [];
    const kept = [];
    for (const poly of parts) {
      let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
      for (const ring of poly) for (const p of ring) {
        if (p[0] < minLon) minLon = p[0];
        if (p[0] > maxLon) maxLon = p[0];
        if (p[1] < minLat) minLat = p[1];
        if (p[1] > maxLat) maxLat = p[1];
      }
      if (maxLon < CORE_PART_BBOX[0] || minLon > CORE_PART_BBOX[2] ||
          maxLat < CORE_PART_BBOX[1] || minLat > CORE_PART_BBOX[3]) continue;
      kept.push(poly);
    }
    return kept.length ? kept : parts;
  }

  function buildDistrict(name, key, tintIndex, feature){
    const parts = filterParts(feature.geometry);
    const path = new Path2D();
    const hitRings = [];
    const flatList = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const poly of parts) {
      for (const ring of poly) {
        if (!ring || ring.length < 3) continue;
        const flat = new Float64Array(ring.length * 2);
        for (let i = 0; i < ring.length; i++) {
          const x = baseX(ring[i][0]);
          const y = baseY(ring[i][1]);
          flat[i * 2] = x;
          flat[i * 2 + 1] = y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
        path.closePath();
        hitRings.push(makeRing(flat));
        flatList.push(flat);
      }
    }
    const label = LABEL_POSITIONS[name]
      ? toBase(LABEL_POSITIONS[name][0], LABEL_POSITIONS[name][1])
      : [ (minX + maxX) / 2, (minY + maxY) / 2 ];
    return {
      name, key, index: tintIndex, color: TINTS[tintIndex % TINTS.length],
      path, hitRings, flatList, label,
      bbox: { minX, minY, maxX, maxY },
      parts,
      feature
    };
  }

  function buildCityOutline(){
    const segments = new Map();
    const coordKey = p => p[0].toFixed(6) + ',' + p[1].toFixed(6);
    for (const d of districts) {
      for (const poly of d.parts) {
        for (const ring of poly) {
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1], b = ring[i];
            if (a[0] === b[0] && a[1] === b[1]) continue;
            const ka = coordKey(a), kb = coordKey(b);
            const key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
            const found = segments.get(key);
            if (found) found.count++;
            else segments.set(key, { a, b, count: 1 });
          }
        }
      }
    }
    const path = new Path2D();
    for (const entry of segments.values()) {
      if (entry.count !== 1) continue;
      path.moveTo(baseX(entry.a[0]), baseY(entry.a[1]));
      path.lineTo(baseX(entry.b[0]), baseY(entry.b[1]));
    }
    return path;
  }

  function buildLand(){
    const coast = window.SHANGHAI_MAP_COAST;
    if (!coast || !Array.isArray(coast.land) || !coast.land.length) return false;
    const path = new Path2D();
    const rings = [];
    for (const polygon of coast.land) {
      if (!Array.isArray(polygon)) continue;
      for (const ring of polygon) {
        if (!ring || ring.length < 3) continue;
        const flat = new Float64Array(ring.length * 2);
        for (let i = 0; i < ring.length; i++) {
          const x = baseX(ring[i][0]);
          const y = baseY(ring[i][1]);
          flat[i * 2] = x;
          flat[i * 2 + 1] = y;
          if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
        path.closePath();
        rings.push(makeRing(flat));
      }
    }
    landPath = path;
    landHitRings = rings;
    return rings.length > 0;
  }

  function smoothPath(pointsLonLat){
    const pts = pointsLonLat.map(([lon, lat]) => toBase(lon, lat));
    const path = new Path2D();
    if (!pts.length) return path;
    path.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const cx = pts[i][0], cy = pts[i][1];
      const nx = pts[i + 1][0], ny = pts[i + 1][1];
      path.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    const last = pts[pts.length - 1];
    path.lineTo(last[0], last[1]);
    return path;
  }

  function buildGeometry(){
    const source = window.SHANGHAI_DISTRICTS;
    const features = source && Array.isArray(source.features) ? source.features : [];
    if (!features.length) throw new Error('上海行政区边界数据不可用');
    const built = [];
    NAME_ORDER.forEach((name, index) => {
      const key = SHAPE_KEYS[index] || '';
      let feature = features.find(item => item?.properties?.name === name);
      if (!feature && key) {
        try { feature = features.find(item => new RegExp(key, 'i').test(item?.properties?.shapeName || '')); } catch {}
      }
      if (!feature) return;
      const district = buildDistrict(name, key, index, feature);
      if (district.hitRings.length) built.push(district);
    });
    if (!built.length) throw new Error('无法识别上海 16 区边界');
    districts = built;
    cityOutlinePath = buildCityOutline();
    buildLand();
    riverPaths = RIVERS.map(smoothPath);
    buildPatterns();
  }

  function buildPatterns(){
    if (!baseCtx) baseCtx = baseCanvas.getContext('2d', { alpha: false });
    if (!baseCtx) return;
    if (!washPattern) washPattern = baseCtx.createPattern(makeWashTile(), 'repeat');
    if (!seaPattern) seaPattern = baseCtx.createPattern(makeSeaTile(), 'repeat');
  }

  function seededRandom(seedValue){
    let seed = seedValue >>> 0;
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }

  function makeWashTile(){
    const tile = document.createElement('canvas');
    tile.width = 220; tile.height = 180;
    const c = tile.getContext('2d');
    const rand = seededRandom(17713);
    const palette = [
      'rgba(255,247,226,.24)', 'rgba(255,236,196,.18)', 'rgba(98,76,45,.055)',
      'rgba(76,106,80,.075)', 'rgba(54,94,104,.06)', 'rgba(190,150,104,.10)',
      'rgba(248,231,195,.16)'
    ];
    for (let i = 0; i < 150; i++) {
      const x = rand() * 220, y = rand() * 180;
      const w = 6 + rand() * 52, h = 2 + rand() * 11;
      c.save();
      c.translate(x, y);
      c.rotate(-0.55 + rand() * 1.1);
      c.globalAlpha = 0.5 + rand() * 0.5;
      c.fillStyle = palette[Math.floor(rand() * palette.length)];
      c.beginPath();
      c.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 90; i++) {
      const x = rand() * 220, y = rand() * 180;
      c.strokeStyle = i % 3 ? 'rgba(96,112,68,.08)' : 'rgba(255,243,214,.20)';
      c.lineWidth = 0.6 + rand() * 2.4;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 8, y - 3, x + 16 + rand() * 30, y - 4 - rand() * 8);
      c.stroke();
    }
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = rand() > 0.45 ? 'rgba(102,80,48,.055)' : 'rgba(255,250,234,.16)';
      c.fillRect(rand() * 220, rand() * 180, 1, 1);
    }
    return tile;
  }

  function makeSeaTile(){
    const tile = document.createElement('canvas');
    tile.width = 280; tile.height = 220;
    const c = tile.getContext('2d');
    const rand = seededRandom(90417);
    const blobs = [
      'rgba(126,170,164,.10)', 'rgba(164,196,188,.12)', 'rgba(86,143,148,.06)',
      'rgba(244,241,226,.14)', 'rgba(190,212,203,.10)'
    ];
    for (let i = 0; i < 30; i++) {
      const x = rand() * 280, y = rand() * 220, r = 28 + rand() * 110;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, blobs[i % blobs.length]);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, y, r, r * (0.45 + rand() * 0.5), rand() * Math.PI, 0, TAU);
      c.fill();
    }
    for (let i = 0; i < 55; i++) {
      const x = rand() * 280, y = rand() * 220;
      c.strokeStyle = i % 2 ? 'rgba(255,252,240,.10)' : 'rgba(107,150,151,.07)';
      c.lineWidth = 0.6 + rand() * 1.8;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 14, y - 4, x + 26 + rand() * 36, y - 2 - rand() * 6);
      c.stroke();
    }
    return tile;
  }

  function installGrain(){
    if (grainInstalled) return;
    grainInstalled = true;
    const tile = document.createElement('canvas');
    tile.width = 280; tile.height = 210;
    const c = tile.getContext('2d');
    const rand = seededRandom(8201);
    for (let i = 0; i < 6500; i++) {
      c.fillStyle = rand() > 0.47 ? 'rgba(118,91,52,.11)' : 'rgba(255,252,234,.22)';
      c.fillRect(rand() * 280, rand() * 210, 1 + rand() * 1.7, 1);
    }
    for (let i = 0; i < 230; i++) {
      const x = rand() * 280, y = rand() * 210;
      c.strokeStyle = i % 3 ? 'rgba(106,121,69,.07)' : 'rgba(245,226,172,.24)';
      c.lineWidth = 1 + rand() * 4;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 5, y - 2, x + 5 + rand() * 24, y - 2 - rand() * 6);
      c.stroke();
    }
    if (mapEl) {
      try { mapEl.style.setProperty('--canvas-grain', `url(${tile.toDataURL()})`); } catch {}
    }
  }

  // ---------- Canvas 基础层渲染 ----------
  function applyScreenTransform(c){
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function applyBaseTransform(c){
    const s = scale();
    const e = width / 2 - view.cx * s;
    const f = height / 2 - view.cy * s;
    c.setTransform(dpr * s, 0, 0, dpr * s, dpr * e, dpr * f);
  }

  function renderBase(){
    if (!view || width < 2 || height < 2) return;
    const baseStarted = performance.now();
    const key = [width, height, dpr, view.zoom.toFixed(6), view.cx.toFixed(4), view.cy.toFixed(4)].join('|');
    if (key === baseKey) return;
    baseKey = key;

    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (!baseCanvas) {
      baseCanvas = document.createElement('canvas');
      baseCtx = baseCanvas.getContext('2d', { alpha: false });
      washPattern = null; seaPattern = null;
    }
    if (baseCanvas.width !== pw || baseCanvas.height !== ph) {
      baseCanvas.width = pw;
      baseCanvas.height = ph;
    }
    const c = baseCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, pw, ph);

    // 纸上海色：暖白到浅青的渐变，再叠一层手绘贝壳/水渍。
    applyScreenTransform(c);
    const sea = c.createLinearGradient(0, 0, width, height);
    sea.addColorStop(0, '#eef2e9');
    sea.addColorStop(0.48, '#e7efe9');
    sea.addColorStop(0.78, '#e0eae5');
    sea.addColorStop(1, '#d9e5e1');
    c.fillStyle = sea;
    c.fillRect(0, 0, width, height);
    if (seaPattern) {
      c.save();
      c.globalAlpha = 0.85;
      c.fillStyle = seaPattern;
      c.fillRect(0, 0, width, height);
      c.restore();
    }

    const s = scale();

    if (landPath) {
      // 市外陆地：淡色背景。
      applyBaseTransform(c);
      c.fillStyle = '#eee7d3';
      c.fill(landPath, 'evenodd');
      // 陆地水彩罩染。
      c.save();
      applyBaseTransform(c);
      c.clip(landPath, 'evenodd');
      applyScreenTransform(c);
      if (washPattern) {
        c.globalAlpha = 0.34;
        c.fillStyle = washPattern;
        c.fillRect(0, 0, width, height);
      }
      c.restore();

      // 上海 16 区：只填在陆地范围内，海域边界和飞地不落色。
      c.save();
      applyBaseTransform(c);
      c.clip(landPath, 'evenodd');
      for (const d of districts) {
        c.fillStyle = d.color;
        c.fill(d.path, 'evenodd');
      }
      if (washPattern) {
        for (const d of districts) {
          c.save();
          c.clip(d.path, 'evenodd');
          applyScreenTransform(c);
          c.globalAlpha = 0.62;
          c.fillStyle = washPattern;
          c.save();
          c.translate((d.index * 53) % 145, (d.index * 31) % 110);
          c.fillRect(-140, -140, width + 280, height + 280);
          c.restore();
          c.restore();
        }
      }
      // 水系与手绘区界。
      c.lineCap = 'round';
      c.lineJoin = 'round';
      drawRivers(c, s);
      for (const d of districts) {
        c.strokeStyle = 'rgba(64,84,58,.48)';
        c.lineWidth = 1.02 / s;
        c.stroke(d.path);
      }
      if (cityOutlinePath) {
        c.strokeStyle = 'rgba(53,79,52,.92)';
        c.lineWidth = 1.8 / s;
        c.stroke(cityOutlinePath);
      }
      c.restore();
    } else {
      // 极端回退：没有本地岸线时只画区界和河流，不冒充陆地形状。
      applyBaseTransform(c);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      drawRivers(c, s);
      for (const d of districts) {
        c.strokeStyle = 'rgba(67,88,61,.68)';
        c.lineWidth = 1.15 / s;
        c.stroke(d.path);
      }
      if (cityOutlinePath) {
        c.strokeStyle = 'rgba(53,79,52,.95)';
        c.lineWidth = 1.8 / s;
        c.stroke(cityOutlinePath);
      }
    }

    // 岸线：先铺一笔浅色，再压一道细墨。
    if (landPath) {
      applyBaseTransform(c);
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(247,243,231,.82)';
      c.lineWidth = 2.5 / s;
      c.stroke(landPath);
      c.strokeStyle = 'rgba(121,145,138,.72)';
      c.lineWidth = 0.95 / s;
      c.stroke(landPath);
    }

    drawVignette(c);

    applyScreenTransform(c);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    lastBaseMs = performance.now() - baseStarted;
  }

  function drawRivers(c, s){
    if (!riverPaths.length) return;
    const riverWidth = clamp(2.7 + ((view.zoom - (home?.zoom ?? view.zoom)) * 0.55), 2.2, 7.5);
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const path of riverPaths) {
      c.globalAlpha = 0.20;
      c.strokeStyle = '#9cc8ce';
      c.lineWidth = (riverWidth * 2.15) / s;
      c.stroke(path);
      c.globalAlpha = 0.74;
      c.strokeStyle = '#7eb2bd';
      c.lineWidth = riverWidth / s;
      c.stroke(path);
    }
    c.restore();
  }

  function drawLabels(c){
    if (!districts.length) return;
    const s = scale();
    const homeZoom = home ? home.zoom : view.zoom;
    const allowCentral = view.zoom >= homeZoom + 0.55;
    const ordered = districts.slice().sort((a, b) => {
      const ac = CENTRAL_LABELS.has(a.name) ? 1 : 0;
      const bc = CENTRAL_LABELS.has(b.name) ? 1 : 0;
      return ac - bc || b.index - a.index;
    });
    const placed = [];
    const fontSize = 12;
    const pad = 5;
    for (const d of ordered) {
      if (CENTRAL_LABELS.has(d.name) && !allowCentral) continue;
      const x = (d.label[0] - view.cx) * s + width / 2;
      const y = (d.label[1] - view.cy) * s + height / 2;
      if (x < 8 || x > width - 8 || y < 8 || y > height - 8) continue;
      c.save();
      applyScreenTransform(c);
      c.font = `600 ${fontSize}px "KaiTi","STKaiti","Songti SC","SimSun",serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const textWidth = c.measureText(d.name).width;
      const box = [x - textWidth / 2 - pad, y - fontSize / 2 - pad, x + textWidth / 2 + pad, y + fontSize / 2 + pad];
      if (placed.some(r => !(box[2] < r[0] || box[0] > r[2] || box[3] < r[1] || box[1] > r[3]))) {
        c.restore();
        continue;
      }
      placed.push(box);
      c.lineJoin = 'round';
      c.lineWidth = 3.2;
      c.strokeStyle = 'rgba(250,246,232,.90)';
      c.strokeText(d.name, x, y);
      c.fillStyle = '#3d4e37';
      c.fillText(d.name, x, y);
      c.restore();
    }
  }

  function drawVignette(c){
    applyScreenTransform(c);
    const minDim = Math.min(width, height);
    const g = c.createRadialGradient(width * 0.46, height * 0.43, minDim * 0.12,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.74);
    g.addColorStop(0, 'rgba(255,249,234,0)');
    g.addColorStop(0.7, 'rgba(115,85,50,.02)');
    g.addColorStop(1, 'rgba(91,67,38,.095)');
    c.fillStyle = g;
    c.fillRect(0, 0, width, height);
  }

  // ---------- 叠层：区高亮、观测点 ----------
  function allMatches(animal){
    if (allHidden) return false;
    if (allFocus.group && animal.group !== allFocus.group) return false;
    if (allFocus.species && animal.id !== allFocus.species) return false;
    if (allFocus.hover && animal.id !== allFocus.hover) return false;
    return true;
  }

  function districtAtBase(bx, by){
    if (landHitRings.length && !pointInRings(landHitRings, bx, by)) return null;
    for (const d of districts) {
      if (bx < d.bbox.minX || bx > d.bbox.maxX || by < d.bbox.minY || by > d.bbox.maxY) continue;
      if (pointInRings(d.hitRings, bx, by)) return d;
    }
    return null;
  }

  function pointRadius(kind){
    const z = view ? view.zoom : 9;
    if (kind === 'all') return clamp(2 + (z - 8) * 0.32, 1.75, 4.5);
    return clamp(2.6 + (z - 8) * 0.32, 2.35, 5.1);
  }

  function activeEntryForMode(){
    if (!data || !activePoint) return null;
    const entry = data.byPointId.get(activePoint);
    if (!entry) return null;
    if (allMode) return allHidden ? null : entry;
    const animal = data.byId.get(speciesSelect.value);
    return animal && entry.animal.id === animal.id ? entry : null;
  }

  function drawActiveAccuracy(c, s){
    const entry = activeEntryForMode();
    if (!entry) return;
    const p = entry.point;
    if (!(p.accuracy > 0)) return;
    const metersPerPx = (40075016.686 * Math.cos(p.lat * Math.PI / 180)) /
      (256 * Math.pow(2, view.zoom));
    const r = p.accuracy / metersPerPx;
    if (!isFinite(r) || r <= 0.15) return;
    const [x, y] = baseToScreen(entry.u, entry.v, s);
    if (x < -r || x > width + r || y < -r || y > height + r) return;
    c.save();
    c.beginPath();
    c.arc(x, y, Math.max(r, 1.2), 0, TAU);
    c.fillStyle = 'rgba(228,129,66,.15)';
    c.fill();
    c.strokeStyle = 'rgba(198,83,37,.82)';
    c.lineWidth = 1.4;
    c.setLineDash([4, 3]);
    c.stroke();
    c.restore();
  }

  function drawAllPoints(c, s){
    if (!data || allHidden) return;
    const radius = pointRadius('all');
    const animals = data.animals;
    for (const animal of animals) {
      animal._active = allMatches(animal);
      for (const e of animal.entries) {
        const x = (e.u - view.cx) * s + width / 2;
        const y = (e.v - view.cy) * s + height / 2;
        e._x = x; e._y = y;
        e._vis = x > -8 && x < width + 8 && y > -8 && y < height + 8;
      }
    }
    c.save();
    for (let pass = 0; pass < 2; pass++) {
      const wantActive = pass === 1;
      c.globalAlpha = wantActive ? 0.9 : 0.1;
      for (const animal of animals) {
        if (animal._active !== wantActive) continue;
        let any = false;
        c.beginPath();
        for (const e of animal.entries) {
          if (!e._vis) continue;
          c.moveTo(e._x + radius, e._y);
          c.arc(e._x, e._y, radius, 0, TAU);
          any = true;
        }
        if (!any) continue;
        c.fillStyle = animal.color;
        c.fill();
      }
    }
    c.restore();

    // 选中的观测点永远压在最上层，带一圈纸白描边。
    const selected = activeEntryForMode();
    if (selected) {
      const x = (selected.u - view.cx) * s + width / 2;
      const y = (selected.v - view.cy) * s + height / 2;
      if (x > -12 && x < width + 12 && y > -12 && y < height + 12) {
        const r = radius + 0.9;
        c.save();
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.fillStyle = selected.animal.color;
        c.globalAlpha = 0.98;
        c.fill();
        c.globalAlpha = 1;
        c.lineWidth = 1.6;
        c.strokeStyle = '#fff7e7';
        c.stroke();
        c.restore();
      }
    }
  }

  function drawSinglePoints(c, s){
    if (!data) return;
    const animal = data.byId.get(speciesSelect.value);
    if (!animal) return;
    const radius = pointRadius('single');
    let visibleCount = 0;
    for (const e of animal.entries) {
      const x = (e.u - view.cx) * s + width / 2;
      const y = (e.v - view.cy) * s + height / 2;
      e._x = x; e._y = y;
      const show = showAllPoints || e.point.id === activePoint;
      e._vis = show && x > -12 && x < width + 12 && y > -12 && y < height + 12;
      if (e._vis) visibleCount++;
    }
    if (!visibleCount) return;

    // 暖橙色柔光晕（一次批量绘制，避免每点一个 DOM/渐变）。
    c.save();
    c.beginPath();
    for (const e of animal.entries) {
      if (!e._vis) continue;
      const hr = radius * 2.15;
      c.moveTo(e._x + hr, e._y);
      c.arc(e._x, e._y, hr, 0, TAU);
    }
    c.globalAlpha = 0.26;
    c.fillStyle = '#f4b387';
    c.fill();
    c.restore();

    c.save();
    c.beginPath();
    for (const e of animal.entries) {
      if (!e._vis || e.point.id === activePoint) continue;
      c.moveTo(e._x + radius, e._y);
      c.arc(e._x, e._y, radius, 0, TAU);
    }
    c.fillStyle = '#e48142';
    c.fill();
    c.restore();

    const selected = activeEntryForMode();
    if (selected) {
      const x = (selected.u - view.cx) * s + width / 2;
      const y = (selected.v - view.cy) * s + height / 2;
      if (x > -14 && x < width + 14 && y > -14 && y < height + 14) {
        c.save();
        c.beginPath();
        c.arc(x, y, radius + 1.1, 0, TAU);
        c.fillStyle = '#c65325';
        c.fill();
        c.lineWidth = 1.6;
        c.strokeStyle = '#fff7e7';
        c.stroke();
        c.restore();
      }
    }
  }

  function drawHoverRing(c, s){
    if (!hoveredPoint || !data) return;
    const entry = hoveredPoint;
    const x = (entry.u - view.cx) * s + width / 2;
    const y = (entry.v - view.cy) * s + height / 2;
    if (x < -12 || x > width + 12 || y < -12 || y > height + 12) return;
    const radius = allMode ? pointRadius('all') : pointRadius('single');
    c.save();
    c.beginPath();
    c.arc(x, y, radius + 2.4, 0, TAU);
    c.lineWidth = 1.4;
    c.strokeStyle = 'rgba(38,63,48,.62)';
    c.stroke();
    c.restore();
  }

  function drawDistrictHighlights(c){
    if (!view || (!selectedDistrict && !hoveredDistrict)) return;
    const s = scale();
    c.save();
    applyBaseTransform(c);
    if (landPath) c.clip(landPath, 'evenodd');
    const paint = (d, fill, stroke, lineWidth, alpha) => {
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = fill;
      c.fill(d.path, 'evenodd');
      c.strokeStyle = stroke;
      c.lineWidth = lineWidth / s;
      c.lineJoin = 'round';
      c.stroke(d.path);
      c.restore();
    };
    if (selectedDistrict) paint(selectedDistrict, 'rgba(91,128,84,.21)', 'rgba(50,79,48,.92)', 1.8, 1);
    if (hoveredDistrict && hoveredDistrict !== selectedDistrict) {
      paint(hoveredDistrict, 'rgba(99,137,90,.13)', 'rgba(55,82,51,.58)', 1.2, 1);
    }
    c.restore();
  }

  function maybeSendReady(){
    if (!embedded || readySent || !dataReady || !geometryReady) return;
    if (!renderedOnce || width < 2 || height < 2) return;
    readySent = true;
    mark('shanghai-map:ready');
    window.parent.postMessage({ type:'atlas-map-ready' }, parentOrigin);
  }

  // ---------- 主渲染 ----------
  function render(){
    if (!geometryReady || !view || width < 2 || height < 2) return;
    const renderStarted = performance.now();
    const s = scale();
    renderBase();
    if (!baseCanvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseCanvas, 0, 0);
    applyScreenTransform(ctx);
    drawDistrictHighlights(ctx);
    if (dataReady) {
      drawActiveAccuracy(ctx, s);
      if (allMode) drawAllPoints(ctx, s);
      else drawSinglePoints(ctx, s);
      drawHoverRing(ctx, s);
    }
    drawLabels(ctx);
    renderedOnce = true;
    lastRenderMs = performance.now() - renderStarted;
    renderCount++;
    if (firstRenderMs == null) { firstRenderMs = lastRenderMs; mark('shanghai-map:first-render'); }
    positionPopup();
    updateZoomButtons();
    maybeSendReady();
  }

  function requestRender(){
    if (frameScheduled) return;
    frameScheduled = true;
    requestAnimationFrame(() => {
      frameScheduled = false;
      render();
    });
  }

  function updateZoomButtons(){
    if (!view) return;
    if (zoomInBtn) zoomInBtn.disabled = view.zoom >= effectiveMaxZoom() - 1e-4;
    if (zoomOutBtn) zoomOutBtn.disabled = view.zoom <= effectiveMinZoom() + 1e-4;
  }

  function updateSize(){
    if (!geometryReady) return;
    const rect = container.getBoundingClientRect();
    const nextW = Math.max(0, rect.width);
    const nextH = Math.max(0, rect.height);
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (Math.abs(nextW - width) < 0.01 && Math.abs(nextH - height) < 0.01 && nextDpr === dpr) return;
    width = nextW;
    height = nextH;
    dpr = nextDpr;
    if (width < 2 || height < 2) {
      visibilityReady = false;
      return;
    }
    visibilityReady = true;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    baseKey = '';
    const nextHome = makeHomeView(width, height);
    const wasHome = atHome;
    home = nextHome;
    if (!view || wasHome) {
      view = { ...nextHome };
      atHome = true;
    } else {
      view.zoom = clampZoom(view.zoom);
      const [cx, cy] = clampCenter(view.cx, view.cy);
      view.cx = cx; view.cy = cy;
      atHome = false;
    }
    stopAnimation();
    requestRender();
  }

  // ---------- 视图控制 ----------
  function stopAnimation(){
    if (animation) {
      cancelAnimationFrame(animation.raf);
      animation = null;
    }
  }
  function prefersReducedMotion(){
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
  }
  function animateView(target, duration, isHome){
    if (!view) return;
    stopAnimation();
    if (!duration || prefersReducedMotion()) {
      view.zoom = clampZoom(target.zoom);
      const [cx, cy] = clampCenter(target.cx, target.cy);
      view.cx = cx; view.cy = cy;
      atHome = Boolean(isHome);
      requestRender();
      return;
    }
    clearHover();
    const from = { ...view };
    const start = performance.now();
    atHome = false;
    const step = now => {
      const t = Math.min(1, (now - start) / duration);
      const k = 1 - Math.pow(1 - t, 3);
      view.zoom = from.zoom + (target.zoom - from.zoom) * k;
      view.cx = from.cx + (target.cx - from.cx) * k;
      view.cy = from.cy + (target.cy - from.cy) * k;
      requestRender();
      if (t < 1) {
        animation = { raf: requestAnimationFrame(step) };
      } else {
        animation = null;
        view.zoom = target.zoom;
        const [cx, cy] = clampCenter(target.cx, target.cy);
        view.cx = cx; view.cy = cy;
        atHome = Boolean(isHome);
        requestRender();
      }
    };
    animation = { raf: requestAnimationFrame(step) };
    requestRender();
  }
  function fitHomeAnimated(duration = 300){
    if (!home) return;
    animateView({ zoom: home.zoom, cx: home.cx, cy: home.cy }, duration, true);
  }
  function zoomBy(delta){
    if (!view) return;
    stopAnimation();
    clearHover();
    animateView({ zoom: clampZoom(view.zoom + delta), cx: view.cx, cy: view.cy }, 170, false);
  }
  function zoomAtPoint(nextZoom, x, y){
    if (!view) return;
    const z = clampZoom(nextZoom);
    const s0 = scale();
    const bx = (x - width / 2) / s0 + view.cx;
    const by = (y - height / 2) / s0 + view.cy;
    const s1 = (256 * Math.pow(2, z)) / BASE;
    view.zoom = z;
    const [cx, cy] = clampCenter(bx - (x - width / 2) / s1, by - (y - height / 2) / s1);
    view.cx = cx; view.cy = cy;
    atHome = false;
  }
  function focusOnEntry(entry){
    if (!entry || !view) return;
    const accuracy = Math.max(30, Number(entry.point.accuracy) || 30);
    const targetZoom = clampZoom(Math.max(12, Math.min(17, 17 - Math.log2(accuracy / 30))));
    const zoom = clampZoom(Math.max(view.zoom, targetZoom));
    const [cx, cy] = clampCenter(entry.u, entry.v);
    animateView({ zoom, cx, cy }, 300, false);
  }

  // ---------- 交互：悬停、选择、命中 ----------
  function updateSelectionStatus(){
    const shown = hoveredDistrict || selectedDistrict;
    if (statusEl) statusEl.textContent = shown ? shown.name : '悬停或点击查看分区。';
    for (const button of districtButtons) {
      const d = button._district;
      button.setAttribute('aria-pressed', String(d === selectedDistrict));
      button.classList.toggle('is-hover', d === hoveredDistrict);
    }
  }
  function setSelectedDistrict(district){
    if (district === selectedDistrict) return;
    selectedDistrict = district;
    updateSelectionStatus();
    requestRender();
  }
  function setHoveredDistrict(district, fromMap = false){
    if (district === hoveredDistrict && fromMap === hoveredDistrictFromMap) return;
    hoveredDistrict = district;
    hoveredDistrictFromMap = Boolean(fromMap && district);
    updateSelectionStatus();
    refreshTooltip();
    requestRender();
  }
  function clearHover(){
    let changed = false;
    if (hoveredDistrict) {
      hoveredDistrict = null;
      hoveredDistrictFromMap = false;
      changed = true;
      updateSelectionStatus();
    }
    if (hoveredPoint) {
      hoveredPoint = null;
      changed = true;
    }
    refreshTooltip();
    if (container) container.style.cursor = '';
    if (changed) requestRender();
  }
  function clearPointHover(){
    if (hoveredPoint) {
      hoveredPoint = null;
      refreshTooltip();
      requestRender();
    }
  }
  function refreshTooltip(){
    if (!tooltipEl) return;
    if (hoveredPoint) {
      const text = [hoveredPoint.animal.name, hoveredPoint.point.date].filter(Boolean).join(' · ');
      tooltipEl.textContent = text;
      tooltipEl.hidden = false;
      positionTooltip();
      return;
    }
    if (hoveredDistrict && hoveredDistrictFromMap) {
      tooltipEl.textContent = hoveredDistrict.name;
      tooltipEl.hidden = false;
      positionTooltip();
      return;
    }
    tooltipEl.hidden = true;
    tooltipEl.textContent = '';
  }
  function positionTooltip(){
    if (!tooltipEl || tooltipEl.hidden) return;
    const tw = tooltipEl.offsetWidth || 150;
    const th = tooltipEl.offsetHeight || 24;
    const margin = 6;
    let left = pointerX + 14;
    let top = pointerY + 14;
    if (left + tw > width - margin) left = pointerX - tw - 12;
    if (top + th > height - margin) top = pointerY - th - 12;
    tooltipEl.style.left = Math.max(margin, left) + 'px';
    tooltipEl.style.top = Math.max(margin, top) + 'px';
  }

  function hidePopup(){
    popupEntry = null;
    if (!popupEl) return;
    popupEl.hidden = true;
    popupEl.replaceChildren();
  }
  function showPointPopup(entry){
    if (!popupEl || embedded || !entry) return;
    popupEntry = entry;
    const point = entry.point;
    const line = document.createElement('div');
    line.textContent = [point.place || '上海', point.date].filter(Boolean).join(' · ');
    const link = document.createElement('a');
    link.href = 'https://www.inaturalist.org/observations/' + encodeURIComponent(point.id);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '查看原始观察';
    popupEl.replaceChildren(line, document.createElement('br'), link);
    popupEl.hidden = false;
    positionPopup();
  }
  function positionPopup(){
    if (!popupEl) return;
    if (!popupEntry) {
      popupEl.hidden = true;
      return;
    }
    if (!view || width < 2) {
      popupEl.hidden = true;
      return;
    }
    const [x, y] = baseToScreen(popupEntry.u, popupEntry.v);
    if (x < -24 || x > width + 24 || y < -24 || y > height + 24) {
      popupEl.hidden = true;
      return;
    }
    popupEl.hidden = false;
    const pw = popupEl.offsetWidth || 200;
    const ph = popupEl.offsetHeight || 60;
    let left = x - pw / 2;
    let top = y - ph - 16;
    if (top < 6) top = y + 16;
    left = Math.max(8, Math.min(width - pw - 8, left));
    top = Math.max(6, Math.min(height - ph - 6, top));
    popupEl.style.left = left + 'px';
    popupEl.style.top = top + 'px';
  }

  function pickPointAt(x, y, tolerance = 9){
    if (!data || !dataReady || !view) return null;
    const limit = tolerance * tolerance;
    const s = scale();
    let best = null, bestD = limit;
    const test = e => {
      const dx = e._x - x, dy = e._y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD || (d === bestD && e.point.id === activePoint)) {
        bestD = d;
        best = e;
      }
    };
    if (allMode) {
      if (allHidden) return null;
      for (const animal of data.animals) for (const e of animal.entries) {
        const sx = (e.u - view.cx) * s + width / 2;
        const sy = (e.v - view.cy) * s + height / 2;
        if (sx < x - tolerance || sx > x + tolerance || sy < y - tolerance || sy > y + tolerance) continue;
        e._x = sx; e._y = sy;
        test(e);
      }
    } else {
      const animal = data.byId.get(speciesSelect.value);
      if (!animal) return null;
      for (const e of animal.entries) {
        if (!showAllPoints && e.point.id !== activePoint) continue;
        const sx = (e.u - view.cx) * s + width / 2;
        const sy = (e.v - view.cy) * s + height / 2;
        if (sx < x - tolerance || sx > x + tolerance || sy < y - tolerance || sy > y + tolerance) continue;
        e._x = sx; e._y = sy;
        test(e);
      }
    }
    return best;
  }

  function activatePoint(entry){
    if (!entry) return;
    const point = entry.point;
    if (allMode) {
      activePoint = point.id;
      updatePoints();
      if (embedded) {
        window.parent.postMessage({ type:'atlas-map-point', pointId:point.id, species:entry.animal.id }, parentOrigin);
      }
      return;
    }
    if (embedded) {
      window.parent.postMessage({ type:'atlas-map-point', pointId:point.id, species:entry.animal.id }, parentOrigin);
      return;
    }
    activePoint = point.id;
    updatePoints();
    showPointPopup(entry);
  }

  function toleranceFor(event){
    return event && event.pointerType === 'touch' ? 15 : 9;
  }

  function handleHoverAt(x, y, tolerance){
    if (!view || !geometryReady) return;
    const s = scale();
    const bx = (x - width / 2) / s + view.cx;
    const by = (y - height / 2) / s + view.cy;
    const entry = pickPointAt(x, y, tolerance);
    if (entry) {
      const changed = entry !== hoveredPoint;
      hoveredPoint = entry;
      pointerX = x; pointerY = y;
      if (hoveredDistrict) {
        hoveredDistrict = null;
        hoveredDistrictFromMap = false;
        updateSelectionStatus();
      }
      if (changed) {
        refreshTooltip();
        requestRender();
      } else {
        positionTooltip();
      }
      container.style.cursor = 'pointer';
      return;
    }
    if (hoveredPoint) {
      hoveredPoint = null;
      requestRender();
    }
    const district = districtAtBase(bx, by);
    pointerX = x; pointerY = y;
    if (district) {
      setHoveredDistrict(district, true);
      refreshTooltip();
      container.style.cursor = 'pointer';
    } else {
      setHoveredDistrict(null, false);
      refreshTooltip();
      container.style.cursor = '';
    }
  }

  function handleClickAt(x, y, tolerance){
    if (!view) return;
    const s = scale();
    const entry = pickPointAt(x, y, tolerance);
    if (entry) {
      activatePoint(entry);
      return;
    }
    if (popupEntry) hidePopup();
    const district = districtAtBase((x - width / 2) / s + view.cx, (y - height / 2) / s + view.cy);
    if (district) setSelectedDistrict(selectedDistrict === district ? null : district);
  }

  function onWheel(event){
    if (!view) return;
    event.preventDefault();
    stopAnimation();
    clearHover();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
    const delta = event.deltaY * unit;
    if (!delta) return;
    const dz = clamp(-delta * 0.0026, -0.65, 0.65);
    const [x, y] = localPoint(event);
    zoomAtPoint(view.zoom + dz, x, y);
    requestRender();
  }

  function onPointerDown(event){
    if (!view) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (drag) return;
    stopAnimation();
    const [x, y] = localPoint(event);
    drag = {
      id: event.pointerId, startX: event.clientX, startY: event.clientY,
      startCx: view.cx, startCy: view.cy, moved: false, type: event.pointerType
    };
    try { container.setPointerCapture(event.pointerId); } catch {}
    container.classList.add('is-dragging');
    container.focus({ preventScroll: true });
    clearHover();
    event.preventDefault();
  }
  function onPointerMove(event){
    if (!view) return;
    if (drag && drag.id === event.pointerId) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      drag.moved = true;
      stopAnimation();
      const s = scale();
      const [cx, cy] = clampCenter(drag.startCx - dx / s, drag.startCy - dy / s);
      view.cx = cx; view.cy = cy;
      atHome = false;
      requestRender();
      return;
    }
    const [x, y] = localPoint(event);
    handleHoverAt(x, y, toleranceFor(event));
  }
  function endDrag(event, allowClick){
    if (!drag || (event && drag.id !== event.pointerId)) return;
    const finished = drag;
    drag = null;
    container.classList.remove('is-dragging');
    try { container.releasePointerCapture(finished.id); } catch {}
    if (allowClick && !finished.moved) {
      const [x, y] = localPoint(event);
      handleClickAt(x, y, finished.type === 'touch' ? 15 : 9);
    }
    if (event) {
      const [x, y] = localPoint(event);
      if (!drag) handleHoverAt(x, y, finished.type === 'touch' ? 15 : 9);
    }
  }
  function onPointerUp(event){
    endDrag(event, true);
  }
  function onPointerCancel(event){
    endDrag(event, false);
  }
  function onPointerLeave(){
    if (drag) return;
    clearHover();
  }

  function onKeyDown(event){
    if (!view) return;
    let handled = true;
    const step = 72;
    switch (event.key) {
      case '+': case '=': zoomBy(1); break;
      case '-': case '_': zoomBy(-1); break;
      case '0': case 'Home': fitHomeAnimated(300); break;
      case 'ArrowLeft': nudge(-step, 0); break;
      case 'ArrowRight': nudge(step, 0); break;
      case 'ArrowUp': nudge(0, -step); break;
      case 'ArrowDown': nudge(0, step); break;
      default: handled = false;
    }
    if (handled) event.preventDefault();
  }
  function nudge(dx, dy){
    if (!view) return;
    stopAnimation();
    clearHover();
    const s = scale();
    const [cx, cy] = clampCenter(view.cx + dx / s, view.cy + dy / s);
    view.cx = cx; view.cy = cy;
    atHome = false;
    requestRender();
  }

  function onSpeciesChange(){
    if (!dataReady || !speciesSelect) return;
    if (allMode) {
      const value = speciesSelect.value;
      if (value === 'all') {
        allFocus.species = '';
        allFocus.group = '';
        allFocus.hover = '';
        allHidden = false;
      } else if (value === '') {
        allFocus.species = '';
        allFocus.group = '';
        allFocus.hover = '';
        allHidden = true;
      } else {
        allFocus.species = value;
        allFocus.group = '';
        allFocus.hover = '';
        allHidden = false;
      }
      activePoint = '';
      updatePoints();
      return;
    }
    activePoint = '';
    updatePoints();
  }

  function wireInteractions(){
    zoomInBtn?.addEventListener('click', () => zoomBy(1));
    zoomOutBtn?.addEventListener('click', () => zoomBy(-1));
    zoomResetBtn?.addEventListener('click', () => { if (home) fitHomeAnimated(300); });
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerCancel);
    container.addEventListener('pointerleave', onPointerLeave);
    container.addEventListener('lostpointercapture', event => {
      if (drag && drag.id === event.pointerId) endDrag(event, false);
    });
    container.addEventListener('keydown', onKeyDown);
    speciesSelect?.addEventListener('change', onSpeciesChange);
    window.addEventListener('resize', updateSize);
    if ('ResizeObserver' in window && !resizeObserver) {
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(container);
    }
  }

  // ---------- 观测数据 ----------
  async function loadObservationData(){
    if (messageEl && messageEl.hidden) setMessage('正在载入本地观测数据…');
    else setMessage('正在载入本地观测数据…');
    try {
      await ensureWindowData();
      if (!geometryReady) return;
      initObservationData();
    } catch (error) {
      dataReady = false;
      setMessage('本地观测数据载入失败。请确认 data 目录中的本地数据文件完整后刷新页面。');
      if (tallyEl) tallyEl.textContent = '本地观测数据载入失败';
      if (speciesSelect) speciesSelect.disabled = true;
      if (embedded) {
        // 不发送 atlas-map-ready：地图本体仍是可见的，父窗口会保留加载失败提示。
      }
      console.warn('Shanghai map local data failed:', error?.message || error);
    }
  }

  function hasCompleteColors(){
    const colors = window.WILDLIFE_OBSERVATION_COLORS;
    if (!colors || !Array.isArray(window.SPECIES)) return false;
    return window.SPECIES.every(animal => typeof colors[animal.id] === 'string' && colors[animal.id]);
  }

  const localScripts = new Map();
  function loadLocalScript(src){
    if (localScripts.has(src)) return localScripts.get(src);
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
      localScripts.delete(src);
      throw error;
    });
    localScripts.set(src, promise);
    return promise;
  }

  async function ensureWindowData(){
    const parent = window.parent !== window ? window.parent : null;
    const absorbParent = () => {
      if (!parent) return;
      try {
        if (!window.SPECIES && parent.SPECIES) window.SPECIES = parent.SPECIES;
        if (!window.WILDLIFE_OBSERVATIONS && parent.WILDLIFE_OBSERVATIONS) window.WILDLIFE_OBSERVATIONS = parent.WILDLIFE_OBSERVATIONS;
        if (!window.WILDLIFE_OBSERVATION_COLORS && parent.WILDLIFE_OBSERVATION_COLORS) {
          window.WILDLIFE_OBSERVATION_COLORS = parent.WILDLIFE_OBSERVATION_COLORS;
        }
      } catch {}
    };
    absorbParent();

    if (parent && (!Array.isArray(window.SPECIES) || !window.SPECIES.length || !window.WILDLIFE_OBSERVATIONS)) {
      try {
        const loader = parent.IslandData;
        if (loader?.ensureObservations && Array.isArray(parent.SPECIES) && parent.SPECIES.length) {
          await loader.ensureObservations();
        }
      } catch {}
      absorbParent();
    }

    if (!Array.isArray(window.SPECIES) || !window.SPECIES.length) {
      localScripts.delete('data/species.js');
      await loadLocalScript('data/species.js');
    }
    absorbParent();
    if (!Array.isArray(window.SPECIES) || !window.SPECIES.length) throw new Error('物种数据未载入');

    if (!window.WILDLIFE_OBSERVATIONS) {
      localScripts.delete('data/wildlife-observations.js');
      await loadLocalScript('data/wildlife-observations.js');
    }
    absorbParent();
    if (!window.WILDLIFE_OBSERVATIONS || typeof window.WILDLIFE_OBSERVATIONS !== 'object') {
      throw new Error('观测数据未载入');
    }

    if (!hasCompleteColors()) {
      localScripts.delete('data/wildlife-observation-colors.js');
      try { await loadLocalScript('data/wildlife-observation-colors.js'); } catch {}
    }
    if (!hasCompleteColors()) {
      const colors = {};
      window.SPECIES.forEach((animal, index) => { colors[animal.id] = fallbackColor(index); });
      window.WILDLIFE_OBSERVATION_COLORS = colors;
    }
  }

  function initObservationData(){
    const animals = Array.isArray(window.SPECIES) ? window.SPECIES : [];
    const observations = window.WILDLIFE_OBSERVATIONS || {};
    const rawColors = window.WILDLIFE_OBSERVATION_COLORS || {};
    const built = [];
    const byId = new Map();
    const byPointId = new Map();
    const allEntries = [];
    animals.forEach((animal, index) => {
      const source = observations[animal.id] || { total: 0, points: [] };
      const color = rawColors[animal.id] || fallbackColor(index);
      const entries = [];
      const rawPoints = Array.isArray(source.points) ? source.points : [];
      for (const point of rawPoints) {
        if (!point || !Number.isFinite(point.lon) || !Number.isFinite(point.lat)) continue;
        const [u, v] = toBase(point.lon, point.lat);
        const entry = {
          point, animal: null, speciesId: animal.id, color, u, v,
          _x: 0, _y: 0, _vis: false
        };
        entries.push(entry);
        allEntries.push(entry);
        byPointId.set(point.id, entry);
      }
      const model = {
        id: animal.id, name: animal.name, scientificName: animal.scientificName || '',
        group: animal.group, color, total: Number(source.total) || 0, entries
      };
      for (const entry of entries) entry.animal = model;
      built.push(model);
      byId.set(model.id, model);
    });
    data = { animals: built, byId, byPointId, allEntries };

    if (!speciesSelect) return;
    const options = [new Option('隐藏观测点', '')];
    for (const animal of built) options.push(new Option(animal.name, animal.id));
    if (allMode) options.unshift(new Option('全部物种（彩色）', 'all'));
    speciesSelect.replaceChildren(...options);
    speciesSelect.disabled = false;
    let initial = '';
    if (allMode) initial = 'all';
    else if (embedded) initial = '';
    else initial = built.some(animal => animal.id === 'SHW001') ? 'SHW001' : '';
    speciesSelect.value = initial;

    activePoint = '';
    allFocus.species = '';
    allFocus.group = '';
    allFocus.hover = '';
    allHidden = false;
    showAllPoints = true;

    dataReady = true;
    mark('shanghai-map:data');
    updatePoints();
    if (pendingParentState) {
      const queued = pendingParentState;
      pendingParentState = null;
      applyParentState(queued);
    }
    setMessage('');
    // 数据已就绪时立刻同步画第一帧并发送 atlas-map-ready，不必等下一帧 rAF；
    // 若容器此刻还不可见（size 为 0），ResizeObserver/下一帧会继续完成初始化。
    if (!renderedOnce) render();
    else requestRender();
  }

  function currentEntries(){
    if (!data) return [];
    if (allMode) return data.allEntries;
    const animal = data.byId.get(speciesSelect.value);
    return animal ? animal.entries : [];
  }

  function updatePoints(){
    hidePopup();
    clearPointHover();
    if (!dataReady) {
      if (tallyEl) tallyEl.textContent = '';
      requestRender();
      return;
    }
    if (allMode) {
      if (tallyEl) tallyEl.textContent = `● 全部物种 · ${formatCount(data.allEntries.length)} 条`;
    } else if (speciesSelect.value) {
      const animal = data.byId.get(speciesSelect.value);
      const total = animal ? animal.entries.length : 0;
      const shown = showAllPoints ? total : (activePoint ? 1 : 0);
      if (tallyEl) tallyEl.textContent = `● 上海观测点 · ${formatCount(shown)} 条`;
    } else if (tallyEl) {
      tallyEl.textContent = '';
    }
    requestRender();
  }

  function applyParentState(message){
    if (!message || typeof message !== 'object') return;
    if (allMode) {
      if (message.type !== 'atlas-map-all-state') return;
      allFocus.species = message.species || '';
      allFocus.group = message.group || '';
      allFocus.hover = message.hover || '';
      allHidden = false;
      activePoint = message.pointId || '';
      updatePoints();
      return;
    }
    if (message.type !== 'atlas-map-state') return;
    if (!data || !data.byId.has(message.species)) return;
    const needsOverview = Boolean(message.showAll) && (!showAllPoints || speciesSelect.value !== message.species);
    speciesSelect.value = message.species;
    activePoint = message.pointId || '';
    showAllPoints = Boolean(message.showAll);
    updatePoints();
    if (!showAllPoints) {
      const entry = data.byPointId.get(activePoint);
      if (entry && entry.animal.id === message.species) focusOnEntry(entry);
    } else if (needsOverview) {
      fitHomeAnimated(300);
    }
  }

  function onWindowMessage(event){
    if (!embedded) return;
    if (event.source !== window.parent) return;
    if (parentOrigin !== '*' && event.origin !== parentOrigin) return;
    const message = event.data;
    if (!message || typeof message !== 'object') return;
    if (message.type !== 'atlas-map-all-state' && message.type !== 'atlas-map-state') return;
    if (!dataReady) {
      pendingParentState = message;
      return;
    }
    applyParentState(message);
  }

  // ---------- 列表、键盘关闭、初始化 ----------
  function buildDistrictList(){
    if (!listEl) return;
    districtButtons = districts.map(d => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = d.name;
      button.setAttribute('aria-pressed', 'false');
      button._district = d;
      button.addEventListener('click', () => {
        setSelectedDistrict(selectedDistrict === d ? null : d);
      });
      button.addEventListener('pointerenter', () => setHoveredDistrict(d, false));
      button.addEventListener('pointerleave', () => {
        if (hoveredDistrict === d) setHoveredDistrict(null, false);
      });
      button.addEventListener('focus', () => setHoveredDistrict(d, false));
      button.addEventListener('blur', () => {
        if (hoveredDistrict === d) setHoveredDistrict(null, false);
      });
      return button;
    });
    listEl.replaceChildren(...districtButtons);
    updateSelectionStatus();
  }

  async function boot(){
    mark('shanghai-map:boot');
    installGrain();
    baseCanvas = document.createElement('canvas');
    baseCtx = baseCanvas.getContext('2d', { alpha: false });
    try {
      if (!window.SHANGHAI_DISTRICTS) {
        await loadLocalScript('data/shanghai-districts-osm.js');
      }
      if (!window.SHANGHAI_MAP_COAST) {
        try { await loadLocalScript('assets/map/east-china-coast.js'); } catch {}
      }
      buildGeometry();
    } catch (error) {
      setMessage('上海行政区边界载入失败。请确认 data/shanghai-districts-osm.js 存在后刷新页面。');
      console.warn('Shanghai map boundary init failed:', error?.message || error);
      return;
    }
    geometryReady = true;
    mark('shanghai-map:geometry');
    buildDistrictList();
    wireInteractions();
    if (speciesSelect) speciesSelect.disabled = true;
    if (tallyEl) tallyEl.textContent = '正在载入本地观测数据…';
    updateSize();
    if (!width || !height) {
      // 等父页面把 iframe 显示出来，ResizeObserver 会再次调用 updateSize。
    }
    setMessage('正在载入本地观测数据…');
    window.addEventListener('message', onWindowMessage);
    if (embedded) {
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          window.parent.postMessage({ type: 'atlas-map-close' }, parentOrigin);
        }
      });
    }
    requestRender();
    loadObservationData();
  }

  // ---------- QA / 调试接口（只读为主，不影响正常交互） ----------
  window.__shanghaiMap = {
    get ready(){ return readySent; },
    get embedded(){ return embedded; },
    get allMode(){ return allMode; },
    get dataReady(){ return dataReady; },
    get geometryReady(){ return geometryReady; },
    get view(){ return view ? { zoom:view.zoom, cx:view.cx, cy:view.cy } : null; },
    get home(){ return home ? { zoom:home.zoom, cx:home.cx, cy:home.cy } : null; },
    get size(){ return { width, height, dpr }; },
    get renderStats(){ return { firstRenderMs, lastRenderMs, lastBaseMs, renderCount }; },
    get allFocus(){ return { ...allFocus }; },
    get allHidden(){ return allHidden; },
    get selectedDistrict(){ return selectedDistrict ? selectedDistrict.name : ''; },
    get hoveredDistrict(){ return hoveredDistrict ? hoveredDistrict.name : ''; },
    get activePoint(){ return activePoint || ''; },
    get currentSpecies(){ return speciesSelect ? speciesSelect.value : ''; },
    get showAllPoints(){ return showAllPoints; },
    get pointCount(){ return data ? data.allEntries.length : 0; },
    get speciesCount(){ return data ? data.animals.length : 0; },
    projectLonLat(lon, lat){
      if (!view) return null;
      const [u, v] = toBase(Number(lon), Number(lat));
      const s = scale();
      return { x: (u - view.cx) * s + width / 2, y: (v - view.cy) * s + height / 2 };
    },
    screenForSpeciesPoint(speciesId, index = 0){
      const animal = data?.byId.get(speciesId);
      const entry = animal?.entries[index];
      if (!entry || !view) return null;
      const s = scale();
      return {
        x: (entry.u - view.cx) * s + width / 2,
        y: (entry.v - view.cy) * s + height / 2,
        id: entry.point.id, species: speciesId, accuracy: entry.point.accuracy
      };
    },
    screenForPoint(pointId){
      const entry = data?.byPointId.get(String(pointId));
      if (!entry || !view) return null;
      const s = scale();
      return {
        x: (entry.u - view.cx) * s + width / 2,
        y: (entry.v - view.cy) * s + height / 2,
        id: entry.point.id, species: entry.animal.id, accuracy: entry.point.accuracy
      };
    },
    screenForDistrict(name){
      const d = districts.find(item => item.name === name);
      if (!d || !view) return null;
      const s = scale();
      return { x: (d.label[0] - view.cx) * s + width / 2, y: (d.label[1] - view.cy) * s + height / 2 };
    },
    pointAt(x, y, tolerance = 9){
      const entry = pickPointAt(x, y, tolerance);
      return entry ? { id: entry.point.id, species: entry.animal.id } : null;
    },
    districtAt(x, y){
      if (!view) return '';
      const s = scale();
      const d = districtAtBase((x - width / 2) / s + view.cx, (y - height / 2) / s + view.cy);
      return d ? d.name : '';
    },
    visiblePoints(){
      if (!data || !view) return [];
      const s = scale();
      const entries = allMode ? data.allEntries : currentEntries();
      const out = [];
      for (const e of entries) {
        if (!allMode && !showAllPoints && e.point.id !== activePoint) continue;
        const x = (e.u - view.cx) * s + width / 2;
        const y = (e.v - view.cy) * s + height / 2;
        if (x < 0 || x > width || y < 0 || y > height) continue;
        out.push({ id: e.point.id, species: e.animal.id, x, y });
      }
      return out;
    },
    reset(){ if (home) animateView({ zoom: home.zoom, cx: home.cx, cy: home.cy }, 0, true); }
  };

  boot().catch(error => {
    setMessage('本地地图初始化失败。请刷新页面重试。');
    console.warn('Shanghai map init failed:', error?.message || error);
  });
})();

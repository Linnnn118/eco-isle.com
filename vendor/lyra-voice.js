/*!
 * vendor/lyra-voice.js — 《潮汐手记》Lyra 语音 / 提示文案模块
 *
 * 无 DOM 依赖；挂到 window.LyraVoice。建议在 lyra-replies.js 之后加载，
 * 这样 generalizer 会使用 LyraLibrary 中更完整的植物名收拢规则。
 *
 * 约定：所有对外文案都不出现具体树种/植物种，只出现
 * 乔木、灌木、花草、草地、浅水、泥岸、石堆、枯木、墙缝、屋檐等大类；
 * 数量（还差多少格/株）和动作、方向会原样保留；不暴露生境分数或阈值。
 */
(function (win) {
  'use strict';

  const VERSION = '1.0.0';
  const MAX_TEXT = 170;

  function lib() {
    return win && win.LyraLibrary ? win.LyraLibrary : null;
  }

  function safeText(value) {
    if (value == null) return '';
    if (Array.isArray(value)) return value.map(safeText).filter(Boolean).join('；');
    if (typeof value === 'object') {
      if (typeof value.text === 'string') return value.text;
      if (typeof value.advice === 'string') return value.advice;
      if (typeof value.message === 'string') return value.message;
      return '';
    }
    return String(value);
  }

  function readText(value, arg) {
    try {
      if (typeof value === 'function') value = value(arg);
      if (Array.isArray(value)) return value.map(item => readText(item, arg)).filter(Boolean).join('；').trim();
      if (value && typeof value === 'object') {
        for (const key of ['general', 'text', 'advice', 'message', 'tip', 'speech']) {
          if (typeof value[key] === 'string' && value[key].trim()) return value[key].trim();
        }
        return '';
      }
      return safeText(value).trim();
    } catch (_) {
      return '';
    }
  }

  function clip(text, max) {
    const limit = Math.max(20, Number(max) || MAX_TEXT);
    const source = safeText(text).replace(/\s+/g, ' ').trim();
    if (source.length <= limit) return source;
    for (let i = Math.min(source.length, limit); i > Math.floor(limit * 0.55); i--) {
      if ('。！？；'.includes(source[i - 1])) return source.slice(0, i);
    }
    for (let i = Math.min(source.length, limit - 1); i > Math.floor(limit * 0.6); i--) {
      if ('，、；'.includes(source[i - 1])) return source.slice(0, i).replace(/[，、；：:\s]+$/g, '') + '。';
    }
    return source.slice(0, limit - 1).replace(/[，、；：:\s]+$/g, '') + '…';
  }

  /* ---------- generalizer：优先使用回答库，独立加载时用 DEMO 植物表兜底 ---------- */

  function fallbackCategory(group) {
    const g = String(group || '');
    if (/乔木/.test(g)) return '乔木';
    if (/竹林/.test(g)) return '竹林';
    if (/灌丛|灌木/.test(g)) return '灌木';
    if (/水稻/.test(g)) return '水田';
    if (/花/.test(g)) return '花草';
    if (/农田|旱作/.test(g)) return '农田';
    if (/草甸/.test(g)) return '草地';
    if (/湿生/.test(g)) return '挺水植物';
    if (/盐沼/.test(g)) return '盐沼植物';
    if (/水生/.test(g)) return '水生植物';
    if (/地被/.test(g)) return '地被植物';
    if (/攀援|藤本/.test(g)) return '攀援植物';
    return '植物';
  }

  function fallbackGeneralize(raw) {
    let text = safeText(raw);
    if (!text) return '';
    const data = win && win.DEMO;
    const plants = data && Array.isArray(data.plants) ? data.plants.slice() : [];
    if (!plants.length) {
      const library = lib();
      if (library && typeof library.generalizeHint === 'function') return library.generalizeHint(text);
      return text;
    }
    // 先处理天气名与容易二次替换的长词
    text = text.replace(/梧桐秋雨/g, '秋雨').replace(/水稻田/g, '水田').replace(/稻田/g, '水田');
    plants.sort((a, b) => String(b.name || '').length - String(a.name || '').length);
    for (const plant of plants) {
      if (!plant || !plant.name) continue;
      const category = fallbackCategory(plant.group);
      if (text.includes(plant.name)) text = text.split(plant.name).join(category);
    }
    return text;
  }

  function generalizer(raw) {
    const library = lib();
    if (library && typeof library.generalizeHint === 'function') return library.generalizeHint(raw);
    return fallbackGeneralize(raw);
  }

  function sanitize(raw) {
    const library = lib();
    if (library && typeof library.cleanAdviceText === 'function') return library.cleanAdviceText(raw);
    let text = fallbackGeneralize(raw);
    text = text
      .replace(/\s+/g, ' ')
      .replace(/[，,]?\s*(?:生境评分|生境分)\s*[:：]?\s*\d+(?:\.\d+)?/g, '')
      .replace(/[，,]?\s*(?:来访需|来访需要|来访条件)[^。；;！？\n]*/g, '')
      .replace(/\s*[≥≤]\s*\d+(?:\.\d+)?/g, '')
      .replace(/\b[cfrs]\s*[=:：]\s*\d+(?:\.\d+)?/gi, '')
      .replace(/生境(?:评分|分数|分)/g, '生境条件')
      .replace(/评分|阈值|硬门槛/g, '条件')
      .replace(/(\d)\s*[~～]\s*(\d)/g, '$1–$2')
      .replace(/[~～]+/g, '');
    return text;
  }

  function finish(text, max) {
    let out = sanitize(text);
    out = out.replace(/\s+/g, ' ').trim();
    out = out.replace(/([。！？；])\s+/g, '$1');
    out = out.replace(/。{2,}/g, '。').replace(/！{2,}/g, '！').replace(/？{2,}/g, '？');
    out = out.replace(/^[\s，,、；;：:。]+/g, '').trim();
    if (!out) return '';
    if (!/[。！？…」』）)]$/.test(out)) out += '。';
    return clip(out, max || MAX_TEXT);
  }

  /* ---------- 天气显示名（避免使用含“梧桐”的天气显示名） ---------- */

  const WEATHER_DISPLAY = {
    '春晴': '初春和风', '春雨': '烟雨惊蛰', '夏晴': '盛夏浓荫', '夏雨': '盛夏阵雨',
    '秋晴': '霜秋晴空', '秋雨': '秋雨', '冬晴': '凛冬暖阳', '冬雪': '暮雪寒林',
    '初春和风': '初春和风', '烟雨惊蛰': '烟雨惊蛰', '盛夏浓荫': '盛夏浓荫',
    '盛夏阵雨': '盛夏阵雨', '霜秋晴空': '霜秋晴空', '梧桐秋雨': '秋雨',
    '凛冬暖阳': '凛冬暖阳', '暮雪寒林': '暮雪寒林',
  };

  function weatherLabel(label) {
    if (label == null) return '';
    const key = String(label).trim();
    return WEATHER_DISPLAY[key] || key.replace(/梧桐秋雨/g, '秋雨');
  }

  function seasonGroup(label) {
    const key = String(label || '');
    if (/冬雪|冬晴|暮雪|凛冬/.test(key)) return /暮雪|冬雪/.test(key) ? 'winterSnow' : 'winter';
    if (/春|惊蛰/.test(key)) return /雨/.test(key) ? 'springRain' : 'spring';
    if (/夏|浓荫|阵雨/.test(key)) return /雨/.test(key) ? 'summerRain' : 'summer';
    if (/秋|霜秋/.test(key)) return /雨/.test(key) ? 'autumnRain' : 'autumn';
    return '';
  }

  /* ---------- ctx 小工具 ---------- */

  function asObject(ctx) {
    return ctx && typeof ctx === 'object' ? ctx : {};
  }

  function collectionHas(value, id) {
    if (!id || value == null) return false;
    if (Array.isArray(value)) {
      return value.some(item => item === id || (item && typeof item === 'object' && (item.id === id || item.speciesId === id)));
    }
    if (typeof value.has === 'function') {
      try { return value.has(id); } catch (_) { return false; }
    }
    if (typeof value === 'object') return !!value[id];
    return false;
  }

  function collectionCount(value) {
    if (value == null) return null;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
    if (Array.isArray(value)) return value.length;
    if (typeof value === 'object' && Number.isFinite(value.size)) return value.size;
    return null;
  }

  function countOf(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    return null;
  }

  function hostedCount(ctx) {
    const c = ctx || {};
    const fromList = collectionCount(c.everHosted);
    if (fromList != null) return fromList;
    const direct = countOf(c.hosted);
    if (direct != null) return direct;
    for (const key of ['hostedCount', 'recorded']) {
      const n = countOf(c[key]);
      if (n != null) return n;
    }
    if (c.stats) {
      const n = countOf(c.stats.hosted != null ? c.stats.hosted : c.stats.recorded);
      if (n != null) return n;
    }
    return null;
  }

  function lostIds(ctx) {
    const c = ctx || {};
    for (const key of ['lostAnimals', 'absent']) {
      const value = c[key];
      if (Array.isArray(value)) return value.map(item => typeof item === 'string' ? item : item && (item.id || item.speciesId || item.name)).filter(Boolean);
      if (value && typeof value === 'object' && typeof value.size === 'number' && typeof value.has === 'function') {
        try { return Array.from(value).map(item => typeof item === 'string' ? item : item && (item.id || item.name)).filter(Boolean); } catch (_) { return []; }
      }
    }
    return [];
  }

  function speciesFromList(id) {
    if (!id) return null;
    const library = lib();
    if (library && typeof library.speciesById === 'function') {
      const sp = library.speciesById(id);
      if (sp) return sp;
    }
    const lists = [];
    if (win && Array.isArray(win.SPECIES)) lists.push(win.SPECIES);
    if (win && win.DEMO && Array.isArray(win.DEMO.species)) lists.push(win.DEMO.species);
    for (const list of lists) {
      const item = list.find(sp => sp && String(sp.id).toUpperCase() === String(id).toUpperCase());
      if (item) return item;
    }
    return null;
  }

  function speciesNameFrom(value) {
    if (!value) return '';
    if (typeof value === 'string') {
      const byId = speciesFromList(value);
      if (byId && byId.name) return byId.name;
      const library = lib();
      if (library && typeof library.findSpecies === 'function') {
        try {
          const hit = library.findSpecies(value, {});
          if (hit && hit.ids && hit.ids.length === 1) {
            const sp = speciesFromList(hit.ids[0]);
            if (sp) return sp.name;
          }
        } catch (_) { /* ignore */ }
      }
      return value;
    }
    if (typeof value === 'object') {
      if (value.name) return String(value.name);
      if (value.species && typeof value.species === 'object' && value.species.name) return String(value.species.name);
      const id = value.id || value.speciesId || value.species;
      if (id && typeof id === 'string') {
        const sp = speciesFromList(id);
        if (sp) return sp.name;
      }
    }
    return '';
  }

  function visitSpeciesName(ctx) {
    const c = ctx || {};
    if (c.visit) {
      if (typeof c.visit === 'string') {
        const name = speciesNameFrom(c.visit);
        if (name) return name;
      } else if (typeof c.visit === 'object') {
        const name = speciesNameFrom(c.visit);
        if (name) return name;
      }
    }
    if (typeof c.visitName === 'string') return c.visitName;
    return '';
  }

  function hasVisit(ctx) {
    const c = ctx || {};
    if (visitSpeciesName(c)) return true;
    if (c.visit === true || c.hasVisit === true) return true;
    return false;
  }

  function recommendationName(ctx) {
    const c = ctx || {};
    const library = lib();
    if (library && typeof library.recommendations === 'function') {
      try {
        const id = library.recommendations(c);
        if (id) {
          const sp = speciesFromList(id);
          if (sp) return sp.name;
        }
      } catch (_) { /* ignore */ }
    }
    if (c.currentTask && c.currentTask.species) {
      const name = speciesNameFrom(c.currentTask.species);
      if (name) return name;
    }
    if (typeof c.currentSpecies === 'string') {
      const name = speciesNameFrom(c.currentSpecies);
      if (name) return name;
    }
    return '';
  }

  function currentAdvice(ctx, keys) {
    const c = ctx || {};
    for (const key of keys) {
      const text = readText(c[key], c);
      if (text) return text;
    }
    return '';
  }

  /* ============================================================
   * 1. 项目 / 数字人文小岛介绍
   * ============================================================ */

  function projectIntro(ctx) {
    void ctx;
    return finish('《潮汐手记》把上海湿地的潮汐、城市里的野生动物和长期观测记录，缩成一座能亲手搭的小岛。你可以挖浅水、留草甸、添树荫和屋舍，看哪种动物愿意来住。Lyra 是岛上的记录者和讲解员；这里不是考试，而是理解一件事：给谁留什么地方。', MAX_TEXT);
  }

  /* ============================================================
   * 2. 第一次上岛欢迎（5 步）
   * ============================================================ */

  function welcomeSteps(ctx) {
    void ctx;
    return [
      '拖动转向，滚轮缩放。俯视时选材料铺设，再点同一材料放下。',
      '点材料筐，选水陆里的淡水，在草地挖一片浅塘，岸边留草。',
      '信封亮起后切换主视角，双击陆地引路，WASD 行走。点击发光动物收入手记。',
      '点一下码头旁的小屋会打开小屋面板，点「走进木屋」才进门；面板里能调讲解和提示，进去后点书架看动物档案墙、看墙上的上海观测地图，还能和 Lyra 当面聊天，聊天记录会保存。',
      '手册左侧书签可换装，点我的头像调整提示。P 暂停，Ctrl+S 保存。',
    ];
  }

  function welcome(ctx) {
    const steps = welcomeSteps(ctx);
    const marks = ['①', '②', '③', '④', '⑤'];
    return finish('欢迎上岛，我是 Lyra！' + steps.map((text, i) => (marks[i] || '') + text).join(''), MAX_TEXT);
  }

  /* ============================================================
   * 3. 新手引导（按当前状态变化）
   * ============================================================ */

  function newcomerGuide(ctx) {
    const c = asObject(ctx);
    const visitName = visitSpeciesName(c);
    if (visitName) {
      return finish(`${visitName}来访了！先打开信封看线索，在岛上找到发光的身影点中它。其他生境和任务都可以等它入住后再补。`, MAX_TEXT);
    }
    if (c.tutorialActive) {
      return finish('教程正开着，跟着面板一步步走；卡住了就点“跳过”。等它走完，我会根据岛上的变化告诉你下一步。', MAX_TEXT);
    }
    const advice = currentAdvice(c, ['nextAdviceGeneral', 'nextAdvice']);
    if (advice) {
      const cleaned = sanitize(advice);
      if (cleaned) return finish(`先照这一步做：${cleaned} 做完点开信封看看。`, MAX_TEXT);
    }
    const lost = lostIds(c);
    if (lost.length) {
      return finish('有动物暂别了：翻开手记看它还缺什么，先补最短的那块；手记还在，生境恢复了它会回来。', MAX_TEXT);
    }
    const hosted = hostedCount(c);
    if (hosted === 0) {
      return finish('先在空草地挖一小片淡水浅水，岸边留一圈草甸；材料筐里选“水陆”的淡水就行。等信封亮起，找到发光的小动物点中它；卡住了随时问我。', MAX_TEXT);
    }
    if (hosted != null && hosted < 6) {
      return finish('左侧上岛任务会陪你到第一种动物：按任务提示补生境，点“选用材料”能直接定位。做完点我头像，我按岛上的变化说下一步。', MAX_TEXT);
    }
    if (hosted != null) {
      return finish('翻手记挑一种还没记录的动物，照它喜欢的大类补生境；等信封亮起就去点它。有具体动物名，我可以直接给你它的线索。', MAX_TEXT);
    }
    return finish('先挖一小片浅水，岸边留草甸；等信封亮起，找到发光的动物点中它。点我的头像可以问下一步。', MAX_TEXT);
  }

  /* ============================================================
   * 4. 线索提示
   * ============================================================ */

  function hint(ctx, rawText) {
    const c = asObject(ctx);
    // 优先顺序：ctx.nextAdviceGeneral → ctx.nextAdvice → 传入的 rawText → ctx.currentTask.speech
    let source = '';
    for (const key of ['nextAdviceGeneral', 'nextAdvice']) {
      const value = readText(c[key], c);
      if (value) { source = value; break; }
    }
    if (!source) source = readText(rawText, c);
    if (!source && c.currentTask) {
      source = readText(c.currentTask.speech, c) || readText(c.currentTask.tip, c);
    }
    if (!source) {
      const lost = lostIds(c);
      if (hasVisit(c)) source = '有访客在岛上！先打开信封看线索，找到发光的它点中。';
      else if (lost.length) source = '有动物暂别了：翻开手记看它缺什么，先补最短的那类生境。';
      else if (hostedCount(c) === 0) source = '先挖一小片淡水浅水，岸边留一圈草甸，等第一位访客。';
      else source = '翻手记挑一种还没记录的动物，照它喜欢的大类补最短缺的那块。';
    }
    const cleaned = sanitize(source);
    let out = cleaned;
    // 把陈述句式的操作提示润色成“下一步：…”，问题句和已有“下一步”的直接保留
    if (out && !/^下一步/.test(out) && !/[？?]$/.test(out) && !/^(想见见|有访客|某位|这里|这)$/.test(out)) {
      out = '下一步：' + out;
    }
    return finish(out, MAX_TEXT);
  }

  /* ============================================================
   * 5. 卡住时
   * ============================================================ */

  function stuck(ctx) {
    const c = asObject(ctx);
    const visitName = visitSpeciesName(c);
    if (visitName) {
      return finish(`先把访客收下：${visitName}正在岛上，打开信封看线索，找到发光的它点中。其他按钮和材料都可以等它入住后再碰。`, MAX_TEXT);
    }
    if (c.tutorialActive) {
      return finish('教程开着时很多操作会被提示接管：跟着面板走，或点“跳过”回到自由搭建。要是某个按钮没反应，先按 Esc 关掉当前面板再试。', MAX_TEXT);
    }
    const advice = currentAdvice(c, ['nextAdviceGeneral', 'nextAdvice']);
    if (advice) {
      const cleaned = sanitize(advice);
      if (cleaned) return finish(`如果卡在搭生境，先照这一步做：${cleaned} 还是不动，就按 Esc 关掉暂停面板或对话框，确认材料状态再试。`, MAX_TEXT);
    }
    const lost = lostIds(c);
    if (lost.length) return finish('先别急着重开：有动物暂别了，手记还在。翻开手记看它缺什么，补好生境它会回来。按钮没反应时，按 Esc 关掉面板再点。', MAX_TEXT);
    return finish('卡住时先按 Esc 关掉对话框、放下当前材料，再看是不是开了暂停面板或进了木屋。如果是一直没有动物，翻开手记看它还缺什么；不像是玩法问题的话，刷新一次页面。', MAX_TEXT);
  }

  /* ============================================================
   * 6. 来访 / 7. 暂别
   * ============================================================ */

  function surfaceLabelFor(id) {
    const placements = win && Array.isArray(win.WILDLIFE_PLACEMENTS) ? win.WILDLIFE_PLACEMENTS : [];
    const item = placements.find(entry => entry && entry.id === id);
    const labels = {
      branch: '树冠下的枝条附近', trunk: '树干一带', wall: '墙面或屋檐附近', shrub: '灌丛里',
      mud: '泥岸和浅水边', reed: '挺水植物丛里', water: '水面附近', brook: '溪流边',
      grass: '草地或田边', burrow: '草甸的隐蔽处', leaf: '落叶层里', rock: '石堆或石岸',
      air: '低空', litter: '林下落叶层',
    };
    return item && labels[item.surface] ? labels[item.surface] : '';
  }

  function arrival(ctx, species) {
    const c = asObject(ctx);
    let name = speciesNameFrom(species);
    let id = '';
    if (species && typeof species === 'object') id = species.id || species.speciesId || '';
    if (!name && typeof species === 'string' && speciesFromList(species)) {
      id = species;
      name = speciesNameFrom(species);
    }
    if (!name) {
      name = visitSpeciesName(c);
      if (c.visit && typeof c.visit === 'object') id = id || c.visit.id || c.visit.speciesId || '';
    }
    if (!name) return finish('有访客来了！打开信封看线索，在岛上找到发光的身影，点中它就能入住。', MAX_TEXT);
    const visit = c.visit && typeof c.visit === 'object' ? c.visit : {};
    const returning = Boolean(visit.returning || (id && lostIds(c).includes(id)));
    const revisit = !returning && Boolean(visit.revisit || (id && collectionHas(c.everHosted, id)));
    const place = readText(visit.place, c) || readText(visit.location, c) || readText(c.place, c) || surfaceLabelFor(id) || '岛上它喜欢的那类生境附近';
    let state = '来访了';
    let tail = '点中它就能入住';
    if (returning) { state = '回来了'; tail = '点中它就能恢复在岛状态'; }
    else if (revisit) { state = '带着同伴又来了'; tail = '点中它，族群会更热闹'; }
    const text = `${name}${state}！它可能在${place}，留意发光的身影；${tail}。`;
    return finish(text, MAX_TEXT);
  }

  function absence(ctx, species) {
    const c = asObject(ctx);
    let name = speciesNameFrom(species);
    if (!name) {
      const lost = lostIds(c);
      const names = lost.slice(0, 3).map(id => speciesNameFrom(id)).filter(Boolean);
      if (names.length) name = names.join('、');
    }
    if (!name) return finish('有位岛上住客暂别了，手记里还留着它。把它喜欢的那类生境补回来，它会再回来。', MAX_TEXT);
    return finish(`${name}暂别了小岛，手记里还留着它。它喜欢的那块生境可能变了；按线索把住处补回来，它会再回来。`, MAX_TEXT);
  }

  /* ============================================================
   * 8. 行为观察
   * ============================================================ */

  function behaviorWatch(ctx, info) {
    const c = asObject(ctx);
    let data = info;
    if (typeof info === 'string') data = { type: info };
    if (!data || typeof data !== 'object') data = {};
    const type = readText(data.type, c) || readText(data.name, c) || '';
    let speciesName = speciesNameFrom(data.species) || speciesNameFrom(data.speciesId) || speciesNameFrom(data.id) || speciesNameFrom(data.animal);
    if (!speciesName && data.speciesName) speciesName = String(data.speciesName);
    if (!speciesName) {
      for (const key of ['species', 'name', 'animalName']) {
        if (data[key] && typeof data[key] === 'string') { speciesName = speciesNameFrom(data[key]); if (speciesName) break; }
      }
    }
    const where = readText(data.place, c) || readText(data.where, c) || readText(data.location, c) || surfaceLabelFor(data.id || data.speciesId) || '岛上';
    if (!type) {
      return finish(`${speciesName || '岛上的小动物'}好像有新动静，像是新行为。你去${where}看看，点中它就能记进手记。`, MAX_TEXT);
    }
    const subject = speciesName || '它';
    const variants = [
      `我看到${subject}在${where}，好像正在${type}。这像是个新行为，你来看看，点它一下就能记进手记。`,
      `${subject}刚才在${where}，正在${type}，看起来是新行为。要不要去看看？点中它就能记下来。`,
      `欸，${where}传来${subject}的新动静，好像正在${type}。快来看，点它就能收入手记。`,
    ];
    const seed = typeof type === 'string' ? type + '|' + where : 'behavior';
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    return finish(variants[h % variants.length], MAX_TEXT);
  }

  /* ============================================================
   * 9. 天色变化 / 10. 天气解锁
   * ============================================================ */

  function seasonChange(ctx, label) {
    void ctx;
    const display = weatherLabel(label);
    const group = seasonGroup(label);
    if (!display) return finish('天色变了。点右上角的天气按钮可以切换已解锁的天色。', MAX_TEXT);
    const lines = {
      spring: `天色换成了${display}。春天是很多动物开始活动、求偶和筑巢的时候，多去林缘和水边看看。`,
      springRain: `天色换成了${display}。雨天里，水边和草丛的动静会更明显，有些行为就爱在雨里做。`,
      summer: `天色换成了${display}。白天长，林子和水边的动物都活跃，留意新行为。`,
      summerRain: `天色换成了${display}。阵雨过后水面和草丛更热闹，雨中的行为也值得看。`,
      autumn: `天色换成了${display}。秋天适合看迁徙和觅食，多留意天空和林缘。`,
      autumnRain: `天色换成了${display}。秋雨天里，动物会找地方躲雨或趁机觅食，看看谁还在外面。`,
      winter: `天色换成了${display}。冬天岛上安静，记得给越冬的小动物留些遮蔽和枯木。`,
      winterSnow: `天色换成了${display}。雪地里动物会留下新的动作和脚印，耐着性子多看看。`,
    };
    return finish(lines[group] || `天色换成了${display}。点右上角的天气按钮可以切换已解锁的天色。`, MAX_TEXT);
  }

  function weatherUnlock(ctx, names) {
    void ctx;
    let list = names;
    if (list == null) list = [];
    if (!Array.isArray(list)) {
      if (typeof list === 'string') list = [list];
      else if (typeof list === 'object' && typeof list[Symbol.iterator] === 'function') list = Array.from(list);
      else list = [];
    }
    const labels = list.map(weatherLabel).filter(Boolean);
    if (!labels.length) return finish('右上角又亮起了新的天色。点天气按钮就能切过去，动物在不同的天气里会有不同表现。', MAX_TEXT);
    if (labels.length === 1) return finish(`新记录带来了一个新天色“${labels[0]}”，右上角已经亮起，点它就能切过去。`, MAX_TEXT);
    if (labels.length <= 3) return finish(`新记录点亮了 ${labels.length} 个新天色：“${labels.join('”“')}”。右上角可以切换，动物在这些天气里会有不同表现。`, MAX_TEXT);
    return finish(`新记录点亮了 ${labels.length} 个新天色，右上角又热闹起来了。点天气按钮切过去看看它们的不同表现。`, MAX_TEXT);
  }

  /* ============================================================
   * 11. 新手教程步骤（与 app.js 的 installTour 选择器对应）
   * ============================================================ */

  function tourSteps(ctx) {
    void ctx;
    return [
      {
        selector: '#basket-btn',
        title: '打开材料筐',
        tip: '点篮子展开或收起材料。先挖一小片浅水，给中华蟾蜍留个家。',
      },
      {
        selector: '[data-rack="land"]',
        title: '先选水陆',
        tip: '水陆里能挖浅水、铺泥岸；从海岸往海里拖土块，还能把岛扩大。',
      },
      {
        selector: '[data-item="fresh"]',
        title: '选淡水浅水',
        tip: '点这块蓝色材料，接下来就能在空草地上挖浅水；岸边记得留草甸。',
      },
      {
        selector: '[data-brush="5"]',
        title: '选 5 格笔刷',
        tip: '在岛中央的空草地上点一下，挖出 5×5 的浅水。大笔刷铺面，小笔刷修边。',
      },
      {
        selector: '#undo-btn',
        title: '改动可以撤销',
        tip: '撤销会退回上一笔；旁边的“收回”能局部移除景物，再点一次退出。',
      },
      {
        selector: '[data-rack="plant"]',
        title: '在岸边种植物',
        tip: '这里按乔木、灌木、花草等分类；耐阴灌木和落叶/地被能叠在树下，同一层一格只放一个。',
      },
      {
        selector: '[data-rack="structure"]',
        title: '添构件',
        tip: '老树、枯木、石堆等构件提供藏身处；新记录会变成生机值，可到材料库买永久许可。',
      },
      {
        selector: '#weather',
        title: '试试不同天色',
        tip: '点亮的天气可以切换；新动物入住后会解锁它们也出现的其他天色。',
      },
      {
        selector: '#day-btn',
        title: '等待访客',
        tip: '昼夜会自动交替。住处准备好后，每点一下时钟按 ×2、×5、×10、×1 循环，来访倒计时也会加快。',
      },
      {
        selector: '#visit-button',
        title: '读来访信',
        tip: '信封亮起时点开看线索，在大场景里找到发光的身影，倒计时结束前点中它就能入住。',
      },
      {
        selector: '#follow-btn',
        title: '环顾小岛',
        tip: '再次点击材料或按 Esc 放下，按住拖动环顾。',
      },
      {
        selector: '#map-frame',
        title: '走近看看',
        tip: '主视角双击陆地引路，按 WASD 接管移动。',
      },
      {
        selector: '#view-btn',
        title: '切换视角',
        tip: '左上角切换俯视建造和主视角收集。',
      },
      {
        selector: '#journal-btn',
        title: '翻看岛屿拾迹',
        tip: '这里看每种动物的生境要求和收录进度；没收到信时，挑一种还没见过的动物照着搭。',
      },
      {
        selector: '#eco-btn',
        title: '看生机值',
        tip: '叶子显示当前可用生机值，点开看明细；新记录、新行为、成功群居回访会加，买许可会扣。材料库能买永久许可；想进木屋就点场景里的小屋，再点面板里的「走进木屋」。',
      },
      {
        selector: '#lyra-avatar',
        title: '随时来问我',
        tip: '点我的头像，我会根据岛上现在的状态说下一步；左侧任务陪你到第一种动物，之后自由探索。P 暂停，Ctrl+S 随时存档。',
      },
    ];
  }

  function tourTuple(ctx) {
    return tourSteps(ctx).map(step => [step.selector, step.title, step.tip]);
  }

  /* ============================================================
   * 额外兼容：进入岛的问候、聊天开场“我在忙什么”
   * ============================================================ */

  function entryGreeting(ctx) {
    const c = asObject(ctx);
    const visitName = visitSpeciesName(c);
    if (visitName) return finish(`${visitName}正在等你：打开信封看线索，在岛上找到发光的它点中就行。`, MAX_TEXT);
    if (c.sample) return finish('这是一个示例岛，不是唯一答案。看看景色，再收掉几块重新搭也可以；你的岛永远可以有自己的样子。', MAX_TEXT);
    if (c.testing) return finish('已接着上次的测试岛。点“推荐目标”查看下一步；测试岛会独立保存。', MAX_TEXT);
    const hosted = hostedCount(c);
    if (hosted === 0) return finish('嗨，我是 Lyra！码头旁是我的小屋。先在空地上添一小片浅水，岸边留些草地，说不定会有小动物喜欢这里。点我的头像可以问我下一步。', MAX_TEXT);
    return finish('岛上的搭建还在。慢慢补，或者去小屋看看手记；有新变化我会告诉你。', MAX_TEXT);
  }

  function workLine(ctx, activity) {
    const c = asObject(ctx);
    const map = {
      desk: '我在把今天看到的动物画进手记。你也可以翻翻背后的书架。',
      bed: '我在读一本夜行动物图鉴。你猜，壁虎为什么喜欢守在灯旁？飞来的小虫正好是它的晚餐。',
      walk: '我正在沿小径找新脚印。一起走一段吗？',
      paint: '我在画海岸线。潮水每退一点，画上的滩涂就得再添一笔。',
      notes: '我在记刚才听见的鸟叫。你有什么新发现？',
      telescope: '我在用望远镜看远处的访客。',
    };
    const key = typeof activity === 'string' ? activity : (c.activity || '');
    if (map[key]) return finish(map[key], MAX_TEXT);
    if (c.room) return finish('我在小屋里记手记、翻图鉴。你想问下一步，还是想聊聊动物？', MAX_TEXT);
    return finish('我在听海风。你想问下一步，还是想聊聊动物？', MAX_TEXT);
  }

  /* ============================================================
   * 导出
   * ============================================================ */

  win.LyraVoice = {
    version: VERSION,
    projectIntro,
    welcome,
    welcomeSteps,
    newcomerGuide,
    hint,
    stuck,
    arrival,
    absence,
    behaviorWatch,
    seasonChange,
    weatherUnlock,
    tourSteps,
    tourTuple,
    entryGreeting,
    workLine,
    generalizer,
    sanitize,
    weatherLabel,
    maxTextLength: MAX_TEXT,
  };
})(typeof window !== 'undefined' ? window : globalThis);

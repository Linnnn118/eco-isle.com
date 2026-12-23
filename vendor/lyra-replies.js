/*!
 * vendor/lyra-replies.js — 《潮汐手记 · 我的岛》Lyra 回答库
 *
 * 纯脚本、无 DOM 依赖。加载后挂到 window.LyraLibrary。
 * 设计目标：
 *   1. 宽而可维护：意图按主题分组，每条至少两个问法正则；
 *   2. 优先使用真实状态（ctx），缺失时也给出有信息量的回退；
 *   3. 所有生境线索只说到“乔木/灌木/花草/浅水/泥岸/石堆/枯木/墙缝/屋檐”等大类，
 *      具体植物名由 generalizer 统一收拢；
 *   4. 不编造事实、不编造游戏数值、不暴露 C/F/R/S 数值或生境阈值。
 */
(function (win) {
  'use strict';

  const VERSION = '1.0.0';
  const MAX_ANSWER_LENGTH = 170;
  const DEFAULT_TOTAL = 47;
  const HAN = '\\u3400-\\u9fff';

  /* ============================================================
   * 基础文本工具
   * ============================================================ */

  const TRAD_TO_SIMP = {
    '遊': '游', '戲': '戏', '這': '这', '個': '个', '們': '们', '來': '来', '說': '说',
    '動': '动', '樹': '树', '葉': '叶', '濕': '湿', '記': '记', '錄': '录', '檔': '档',
    '暫': '暂', '儲': '储', '讀': '读', '選': '选', '購': '购', '買': '买', '許': '许',
    '氣': '气', '時間': '时间', '間': '间', '繼': '继', '續': '续', '謝': '谢', '幫': '帮',
    '麼': '么', '為': '为', '與': '与', '還': '还', '會': '会', '裡': '里', '裏': '里',
    '點': '点', '擊': '击', '準': '准', '備': '备', '資': '资', '圖': '图', '鑑': '鉴',
    '鑑': '鉴', '鑑': '鉴', '觀': '观', '鯉': '鲤', '鳥': '鸟', '獸': '兽', '兩': '两',
    '棲': '栖', '種': '种', '數': '数', '網': '网', '線': '线', '聲': '声', '風': '风',
    '雲': '云', '雨': '雨', '雪': '雪', '晝': '昼', '夜': '夜', '燈': '灯', '牆': '墙',
    '縫': '缝', '簷': '檐', '構': '构', '件': '件', '植': '植', '物': '物', '動': '动',
    '魚': '鱼', '蟲': '虫', '蝸': '蜗', '蝦': '虾', '鷹': '鹰', '鶴': '鹤', '鴉': '鸦',
    '鵲': '鹊', '鶯': '莺', '燕': '燕', '鴝': '鸲', '鵐': '鹀', '鷀': '鹚', '鷸': '鹬',
    '鴴': '鸻', '鸝': '鹂', '鳩': '鸠', '鴿': '鸽', '鴞': '鸮', '鶇': '鸫', '鷺': '鹭',
  };

  const TRAD_RE = new RegExp('[' + Object.keys(TRAD_TO_SIMP).join('') + ']', 'g');

  function toHalfWidth(value) {
    return String(value == null ? '' : value)
      .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/\u3000/g, ' ');
  }

  function normalizeQuestion(question) {
    let text = toHalfWidth(question).toLowerCase().replace(/[\u200b-\u200d\ufeff]/g, '');
    text = text.replace(TRAD_RE, ch => TRAD_TO_SIMP[ch] || ch);
    // 天气名“梧桐秋雨”含有树种名，但它是一种天色，不是植物问题；先合并为“秋雨”。
    // “水稻田/稻田”是游戏里的水田生境，不把它当成具体植物名问答。
    text = text.replace(/梧桐秋雨/g, '秋雨').replace(/水稻田/g, '水田').replace(/稻田/g, '水田');
    // 保留汉字、拉丁字母和数字，去掉标点与空白（中文常用紧凑写法匹配）
    return text.replace(new RegExp('[^' + HAN + 'a-z0-9]+', 'g'), '');
  }

  const SYNONYM_PAIRS = [];
  function withSynonyms(canonical, variants) {
    for (const variant of variants) {
      if (variant && variant !== canonical) SYNONYM_PAIRS.push([variant, canonical]);
    }
  }
  withSynonyms('怎么', ['咋', '如何', '怎样', '咋样', '肿么', '怎么才能', '如何才能', '怎么样才能']);
  withSynonyms('什么', ['啥', '神马', '甚么']);
  withSynonyms('为什么', ['为啥', '为毛', '为何', '何以']);
  withSynonyms('哪里', ['哪儿', '什么地方', '啥地方', '哪边']);
  withSynonyms('能不能', ['可不可以', '能不能够', '能否', '行不行', '能吗']);
  withSynonyms('有没有', ['有木有']);
  withSynonyms('做什么', ['做啥', '干啥', '干嘛', '干什么']);
  withSynonyms('怎么办', ['咋办', '如何是好']);
  withSynonyms('新手', ['小白', '萌新']);
  withSynonyms('生机值', ['点数', '积分', '活力值', '叶子分']);
  withSynonyms('手记', ['观察手册', '观察本', '记录本', '日志']);
  withSynonyms('许可', ['许可证', '准许']);
  withSynonyms('存档', ['存盘', '保存进度', '存当', '存挡', '存一下']);
  withSynonyms('暂停', ['停一下', '歇一会', '歇一会儿']);
  withSynonyms('上海', ['魔都']);
  withSynonyms('崇明', ['崇明岛']);
  SYNONYM_PAIRS.sort((a, b) => b[0].length - a[0].length);

  function expandQuery(compact) {
    let out = compact;
    for (const [variant, canonical] of SYNONYM_PAIRS) {
      if (out.includes(variant)) out = out.split(variant).join(canonical);
    }
    return out;
  }

  function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function pickByHash(list, seed) {
    if (!Array.isArray(list) || !list.length) return '';
    return list[hashString(String(seed || '')) % list.length];
  }

  function safeString(value) {
    return value == null ? '' : String(value);
  }

  function coerceText(value, arg) {
    try {
      if (typeof value === 'function') value = value(arg);
      if (Array.isArray(value)) {
        return value.map(item => coerceText(item, arg)).filter(Boolean).join('；');
      }
      if (value && typeof value === 'object') {
        if (typeof value.text === 'string') return value.text.trim();
        if (typeof value.message === 'string') return value.message.trim();
        if (typeof value.advice === 'string') return value.advice.trim();
        return '';
      }
      return safeString(value).trim();
    } catch (_) {
      return '';
    }
  }

  function stripPunctuationTrail(text) {
    return safeString(text).replace(/[\s，,、；;：:]+$/g, '');
  }

  function clipText(text, maxLen) {
    const limit = Math.max(20, Number(maxLen) || MAX_ANSWER_LENGTH);
    const source = safeString(text).replace(/\s+/g, ' ').trim();
    if (source.length <= limit) return source;
    // 优先在句号处截断，其次在逗号处截断；实在没有就保留省略号。
    for (let i = Math.min(source.length, limit); i > Math.floor(limit * 0.55); i--) {
      if ('。！？；'.includes(source[i - 1])) return source.slice(0, i);
    }
    for (let i = Math.min(source.length, limit - 1); i > Math.floor(limit * 0.6); i--) {
      if ('，、；'.includes(source[i - 1])) return stripPunctuationTrail(source.slice(0, i)) + '。';
    }
    return source.slice(0, limit - 1).replace(/[，、；：:\s]+$/g, '') + '…';
  }

  function stripLooseEnding(text) {
    return safeString(text).replace(/[，,、；;：:\s]+$/g, '').trim();
  }

  function finishText(text, maxLen) {
    let out = safeString(text).replace(/\s+/g, ' ').trim();
    out = out.replace(/(\d)\s*[~～]\s*(\d)/g, '$1–$2').replace(/[~～]+/g, '');
    out = out.replace(/([。！？；])\s+/g, '$1');
    out = out.replace(/。{2,}/g, '。').replace(/！{2,}/g, '！').replace(/？{2,}/g, '？');
    out = out.replace(/^[\s，,、；;：:。]+/g, '').trim();
    if (!out) return '';
    if (!/[。！？…」』）)]$/.test(out)) out += '。';
    return clipText(out, maxLen || MAX_ANSWER_LENGTH);
  }

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ============================================================
   * 植物名 → 宽泛类别 的 generalizer
   * 需求：线索不能写到具体树种/植物种，只给大类；数量、动作和方向要保留。
   * ============================================================ */

  const PLANT_NAMES = [
    '香樟', '朴树', '梧桐', '枫杨', '垂柳', '乌桕', '泡桐', '马尾松', '毛竹',
    '女贞', '海桐', '火棘', '枸杞', '接骨木', '野蔷薇',
    '水稻', '小麦', '大豆', '油菜', '白茅', '狗尾草', '蒲公英', '马兰',
    '芦苇', '香蒲', '菖蒲', '千屈菜', '海三棱藨草', '碱蓬', '睡莲', '苦草',
    '金鱼藻', '苔藓', '井栏边草', '薜荔', '络石',
  ];

  const PLANT_REPLACEMENTS = {
    '香樟': '乔木', '朴树': '乔木', '梧桐': '乔木', '枫杨': '乔木', '垂柳': '乔木',
    '乌桕': '乔木', '泡桐': '乔木', '马尾松': '乔木', '毛竹': '竹林',
    '女贞': '灌木', '海桐': '灌木', '火棘': '灌木', '枸杞': '灌木', '接骨木': '灌木',
    '野蔷薇': '灌木',
    '水稻': '水田', '小麦': '农田', '大豆': '农田', '油菜': '花草',
    '白茅': '草地', '狗尾草': '草地', '蒲公英': '花草', '马兰': '花草',
    '芦苇': '挺水植物', '香蒲': '挺水植物', '菖蒲': '挺水植物', '千屈菜': '挺水植物',
    '海三棱藨草': '盐沼植物', '碱蓬': '盐沼植物',
    '睡莲': '水生植物', '苦草': '水生植物', '金鱼藻': '水生植物',
    '苔藓': '地被植物', '井栏边草': '地被植物',
    '薜荔': '攀援植物', '络石': '攀援植物',
  };

  const PRE_RULES = [
    ['梧桐秋雨', '秋雨'],
    ['水稻田', '水田'],
    ['稻田', '水田'],
    ['芦苇丛', '挺水植物丛'],
    ['苇丛', '挺水植物丛'],
    ['苇地', '挺水湿地'],
  ].sort((a, b) => b[0].length - a[0].length);

  // 手册/物种资料里偶尔出现的常见树名与作物名；不替换会变成单字歧义（松毛虫、松潘等）的不加。
  const EXTRA_PLANT_RULES = [
    ['香樟树', '乔木'], ['樟树', '乔木'], ['银杏', '乔木'], ['水杉', '乔木'],
    ['广玉兰', '乔木'], ['白玉兰', '乔木'], ['桂花', '乔木'], ['石楠', '灌木'],
    ['构树', '乔木'], ['桑树', '乔木'], ['榆树', '乔木'], ['槐树', '乔木'],
    ['柳树', '乔木'], ['杨树', '乔木'], ['松树', '乔木'], ['柏树', '乔木'],
    ['刺槐', '乔木'], ['国槐', '乔木'], ['鹅掌楸', '乔木'], ['无患子', '乔木'],
    ['榉树', '乔木'], ['栾树', '乔木'], ['珊瑚树', '灌木'], ['夹竹桃', '灌木'],
    ['山茶', '灌木'], ['冬青', '灌木'], ['南天竹', '灌木'], ['栀子', '灌木'],
    ['木芙蓉', '灌木'], ['紫薇', '乔木'], ['合欢', '乔木'], ['枇杷', '乔木'],
    ['桃树', '乔木'], ['梨树', '乔木'], ['橘树', '乔木'], ['柿树', '乔木'],
    ['桦树', '乔木'], ['红松', '乔木'], ['苦梀', '植物'], ['蓝靛', '植物'],
    ['酸枣', '植物'], ['芸苔', '花草'], ['甘蓝', '花草'],
  ].sort((a, b) => b[0].length - a[0].length);

  const ORDERED_PLANT_RULES = PLANT_NAMES.slice()
    .sort((a, b) => b.length - a.length)
    .map(name => [name, PLANT_REPLACEMENTS[name]]);

  const SINGLE_TREE_CHARS = '槐榆柳杨桐樟桦槭栎椴榉椿楝';
  const SINGLE_TREE_RE = new RegExp(
    '[' + SINGLE_TREE_CHARS + '](?=、|，|,|；|;|等|。|$|次生林|林缘|林下|林内|林)',
    'g'
  );

  function splitJoin(text, from, to) {
    return text.split(from).join(to);
  }

  function generalizeHint(rawText) {
    let text = Array.isArray(rawText)
      ? rawText.filter(Boolean).map(item => safeString(item)).join('；')
      : safeString(rawText);
    if (!text) return '';

    for (const pair of PRE_RULES) text = splitJoin(text, pair[0], pair[1]);
    for (const [name, replacement] of ORDERED_PLANT_RULES) {
      if (text.includes(name)) text = splitJoin(text, name, replacement);
    }
    for (const [name, replacement] of EXTRA_PLANT_RULES) {
      if (text.includes(name)) text = splitJoin(text, name, replacement);
    }
    // 列举里的单字树名，如“多栖息在槐、榆、柳、刺槐、乌桕等乔木顶端” → “多栖息在乔木等乔木顶端”
    text = text.replace(SINGLE_TREE_RE, '乔木');
    // 把“乔木等乔木”“乔木、乔木”整理干净
    text = text.replace(/乔木等乔木/g, '乔木').replace(/灌木等灌木/g, '灌木');
    let changed = true;
    while (changed) {
      changed = false;
      for (const cat of ['乔木', '灌木', '花草', '草地', '水田', '农田', '挺水植物', '盐沼植物', '水生植物', '地被植物', '攀援植物', '竹林']) {
        const doubled = cat + '、' + cat;
        if (text.includes(doubled)) {
          text = splitJoin(text, doubled, cat);
          changed = true;
        }
      }
    }
    // 安全网：任何漏网的 36 个植物名都降级为“植物”
    for (const name of PLANT_NAMES) {
      if (text.includes(name)) text = splitJoin(text, name, '植物');
    }
    return text;
  }

  function cleanAdviceText(rawText) {
    let text = generalizeHint(rawText);
    text = text
      .replace(/\s+/g, ' ')
      // 去掉带数字的分数/阈值片段，不暴露 C/F/R/S 数值
      .replace(/[，,]?\s*(?:生境评分|生境分)\s*[:：]?\s*\d+(?:\.\d+)?/g, '')
      .replace(/[，,]?\s*(?:来访需|来访需要|来访条件)[^。；;！？\n]*/g, '')
      .replace(/\s*[≥≤]\s*\d+(?:\.\d+)?/g, '')
      .replace(/\b[cfrs]\s*[=:：]\s*\d+(?:\.\d+)?/gi, '')
      // 没有数字时，“生境分/评分/阈值”这些内部词换成普通说法
      .replace(/生境(?:评分|分数|分)/g, '生境条件')
      .replace(/评分|阈值|硬门槛/g, '条件')
      .replace(/[（(]\s*[）)]/g, '')
      .replace(/(\d)\s*[~～]\s*(\d)/g, '$1–$2')
      .replace(/[~～]+/g, '')
      .replace(/\s*→\s*/g, ' → ')
      .replace(/\s*，\s*/g, '，')
      .trim();
    // 清理删掉片段后留下的悬空标点
    text = text
      .replace(/([。！？])[，,、；;：:]+/g, '$1')
      .replace(/[，,、；;：:]+\s*([。！？])/g, '$1')
      .replace(/[，,、；;]{2,}/g, '，')
      .replace(/。{2,}/g, '。')
      .replace(/^[\s，,、；;。！？]+/g, '')
      .replace(/[，,、；;：:]+$/g, '')
      .replace(/[，,、；;：:\s]+$/g, '')
      .replace(/^[。！？]+$/, '')
      .trim();
    return text;
  }

  const WEATHER_DISPLAY_NAMES = {
    '春晴': '初春和风', '春雨': '烟雨惊蛰', '夏晴': '盛夏浓荫', '夏雨': '盛夏阵雨',
    '秋晴': '霜秋晴空', '秋雨': '秋雨', '冬晴': '凛冬暖阳', '冬雪': '暮雪寒林',
    '初春和风': '初春和风', '烟雨惊蛰': '烟雨惊蛰', '盛夏浓荫': '盛夏浓荫',
    '盛夏阵雨': '盛夏阵雨', '霜秋晴空': '霜秋晴空', '梧桐秋雨': '秋雨',
    '凛冬暖阳': '凛冬暖阳', '暮雪寒林': '暮雪寒林',
  };

  function weatherDisplayName(label) {
    if (label == null) return '';
    const key = String(label);
    if (WEATHER_DISPLAY_NAMES[key]) return WEATHER_DISPLAY_NAMES[key];
    return cleanAdviceText(key);
  }

  /* ============================================================
   * 物种数据（优先读取 window.SPECIES，回退到 window.DEMO.species）
   * ============================================================ */

  function getRawSpeciesList() {
    if (Array.isArray(win.SPECIES) && win.SPECIES.length) return win.SPECIES;
    if (win.DEMO && Array.isArray(win.DEMO.species) && win.DEMO.species.length) return win.DEMO.species;
    return [];
  }

  function getDemoSpeciesList() {
    return win.DEMO && Array.isArray(win.DEMO.species) ? win.DEMO.species : [];
  }

  function speciesById(id) {
    if (!id) return null;
    const upper = String(id).toUpperCase();
    const main = getRawSpeciesList().find(sp => sp && String(sp.id).toUpperCase() === upper);
    const demo = getDemoSpeciesList().find(sp => sp && String(sp.id).toUpperCase() === upper);
    if (!main && !demo) return null;
    return Object.assign({}, demo || {}, main || {});
  }

  function speciesName(id) {
    const sp = speciesById(id);
    return sp ? sp.name : '';
  }

  function speciesGroup(sp) {
    return sp && sp.group ? sp.group : '岛上动物';
  }

  function allSpeciesNames() {
    return getRawSpeciesList().map(sp => sp && sp.name).filter(Boolean);
  }

  function totalSpeciesCount(ctx) {
    const fromCtx = finiteNumber(ctx && ctx.total);
    if (fromCtx != null && fromCtx > 0) return fromCtx;
    const fromStats = ctx && ctx.stats && finiteNumber(ctx.stats.total);
    if (fromStats != null && fromStats > 0) return fromStats;
    return getRawSpeciesList().length || DEFAULT_TOTAL;
  }

  function socialIds() {
    return new Set(['SHW007', 'SHW008', 'SHW009', 'SHW014', 'SHW018', 'SHW019', 'SHW020', 'SHW021']);
  }

  const SURFACE_LABELS = {
    branch: '树冠下的枝条附近', trunk: '树干一带', wall: '墙面或屋檐附近', shrub: '灌丛里',
    mud: '泥岸和浅水边', reed: '挺水植物丛里', water: '水面附近', brook: '溪流边',
    grass: '草地或田边', burrow: '草甸的隐蔽处', leaf: '落叶层里', rock: '石堆或石岸',
    air: '低空', litter: '林下落叶层',
  };

  function placementSurface(id) {
    const placements = win.WILDLIFE_PLACEMENTS;
    if (!Array.isArray(placements)) return '';
    const item = placements.find(entry => entry && entry.id === id);
    return item && item.surface ? item.surface : '';
  }

  function profileFor(id) {
    const profiles = win.ISLAND_PROFILES;
    return profiles && profiles[id] ? profiles[id] : null;
  }

  function behaviorTypesFor(id) {
    const table = win.WILDLIFE_BEHAVIOR;
    if (!table || !id) return [];
    const set = new Set();
    for (const phase of Object.keys(table)) {
      const group = table[phase];
      if (!group) continue;
      const entry = group[id];
      if (entry && entry.type) set.add(String(entry.type));
    }
    return Array.from(set);
  }

  // 内置的物种吸引提示（与 app.js 的 attractionHints 同源，缺 ctx 时回退；使用时仍会经过 generalizer）
  const BUILTIN_HINTS = {
    SHW001: '在草甸边种一圈灌木，给灌丛底下铺些落叶。花草地也能为它提供觅食的地方。',
    SHW002: '在灌木间留出小路，路旁堆几块石头或一截枯木，给它留个藏身处。',
    SHW003: '把树种成一片安静的林子，林缘留出灌丛和草甸。屋宇和夜灯尽量放远一些。',
    SHW004: '在旱田边留一带低矮的灌木，让它能从田里很快跑回藏身处。',
    SHW005: '让树冠连成一片，给林子深处留些远离屋宇和灯光的安静角落。',
    SHW006: '先沿浅水种一片芦苇。等东方大苇莺被收录，大杜鹃才有机会来访。',
    SHW007: '把淡水浅滩接到湿软的泥岸，留一段开阔的岸线，方便它涉水觅食。',
    SHW008: '把潮汐水引到岛边的泥滩，保留一条与大海相通的水道。',
    SHW009: '在海岸铺出一大片潮间泥滩，给它留足沿水边走动的空间。',
    SHW010: '在林中保留枯木，再添几棵带树洞的老树。不要把所有旧树都清走。',
    SHW011: '多种几排高大的乔木，连起树冠，让林地远离喧闹的屋宇。',
    SHW012: '在溪谷旁留一片清静的树林，尽量别让夜灯照进林子深处。',
    SHW013: '沿田埂种些带刺的灌木，旁边留一棵老树或一截枯木，供它停栖。',
    SHW014: '在树林边缘种一带能结浆果的灌木，树冠和灌丛都要有一定规模。',
    SHW015: '在阔叶林或混交林旁留出草甸或农田，让它能从树梢飞到开阔地觅食。',
    SHW016: '让带树洞的老树留在林子里，周围再添些能招来昆虫的树木。',
    SHW017: '把芦苇沿淡水浅滩种成一片，让苇丛贴着水面，留出足够的巢位。',
    SHW018: '在淡水旁建屋，附近留一片草甸或农田。屋檐和开阔的水面都很重要。',
    SHW019: '让屋宇靠近淡水，屋前保留农田或草甸，给它留一条开阔的飞行路线。',
    SHW020: '在阔叶乔木或竹林旁种一片灌木。让灌丛和林地共用一条边，再添几株能结浆果的植物。',
    SHW021: '给它留一棵有树洞的老树，或一处能落脚的屋檐。林子旁边最好有草甸。',
    SHW022: '把落叶铺在阔叶林下，让林地一侧挨着草甸，留些松软的地面供它翻找食物。',
    SHW023: '让阔叶林或混交林直接连着草甸，再沿林缘留些落叶。',
    SHW024: '把溪流引到林地边缘，林下留一层湿润的落叶。',
    SHW025: '让结浆果的灌丛紧挨林缘，地上保留落叶，再给树林留一侧开阔的草坡。',
    SHW026: '在墙缝或岩缝附近点一盏夜灯，让它能躲在缝里，等小虫靠近。',
    SHW027: '给墙面留几条缝隙，或搭一处有岩缝的石壁。附近的夜灯能吸引小虫。',
    SHW028: '在草甸边种一带低灌木，两块地紧挨着，方便它从草间钻进灌丛。',
    SHW029: '把几堆石头放在草甸边缘，让石堆一侧紧贴草地。',
    SHW030: '在灌丛和草甸交界处放石堆或枯木，给它留些隐蔽的缝隙。',
    SHW031: '在阔叶林边开一条小溪，岸边铺些落叶，让水边的林下保持湿润。',
    SHW032: '沿溪流摆几堆石头，石堆旁留出一小片草甸。',
    SHW033: '让林下的落叶积成一层，林缘留一片与阔叶树相接的草甸。',
    SHW034: '给淡水浅滩接上一片草甸或水稻田，留出水陆相连的缓坡。',
    SHW035: '在淡水浅滩种些水生植物，沿水边保留泥岸，让它有地方潜藏。',
    SHW036: '让小溪从阔叶林旁流过，在溪岸摆些有缝隙的石堆。',
    SHW037: '在草甸上摆放石堆，再沿草坡种一带相连的灌丛。',
    SHW038: '让树木连成一整片林地，保留几截枯木，林缘接上草甸。',
    SHW039: '在农田旁留一片草甸，让田埂和草地连成一条通道。',
    SHW040: '在林子里保留带树洞的老树，林缘最好有一片相连的草甸。',
    SHW041: '把石堆摆在草甸边上，给石头之间留出能藏身的缝隙。',
    SHW042: '让泥岸贴着淡水浅滩铺开，多留一些水陆交界的地方。',
    SHW043: '在旱作农田旁挖一片淡水浅滩，让水边直接挨着田埂。',
    SHW044: '多种几丛枝叶茂密的灌木，附近让阔叶林和草甸相接。',
    SHW045: '在草甸上留些石堆或枯木，草坡的一边可以接到淡水浅滩。',
    SHW046: '挖一片淡水浅滩，岸边保留连片草甸，让它能从水里爬上草坡。',
    SHW047: '把水稻田和淡水浅滩连在一起，沿田边保留湿润的草丛。',
  };

  const FALLBACK_HINT = '先看手记里它“喜欢”的那几类生境，把水面、岸线、植被和隐蔽处连起来，再等信封亮起。';

  /* ============================================================
   * ctx 读取：允许字段缺失、类型不统一
   * ============================================================ */

  function finiteNumber(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
    return null;
  }

  function collectionHas(value, id) {
    if (value == null || !id) return false;
    const target = String(id);
    if (Array.isArray(value)) {
      return value.some(item => {
        if (item === target) return true;
        if (item && typeof item === 'object') {
          return String(item.id || item.speciesId || item.species || '') === target;
        }
        return false;
      });
    }
    if (typeof value.has === 'function') {
      try {
        if (value.has(target)) return true;
        if (value.has(id)) return true;
      } catch (_) { /* ignore */ }
    }
    if (typeof value === 'object') return Object.prototype.hasOwnProperty.call(value, target);
    return false;
  }

  function collectionCount(value) {
    if (value == null) return null;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
    if (Array.isArray(value)) return value.length;
    if (typeof value === 'object' && Number.isFinite(value.size)) return value.size;
    if (typeof value === 'object') {
      try { return Object.keys(value).length; } catch (_) { return null; }
    }
    return null;
  }

  function listFromCtx(ctx, keys) {
    if (!ctx) return null;
    for (const key of keys) {
      const value = ctx[key];
      if (Array.isArray(value)) {
        const ids = value.map(item => typeof item === 'string' ? item : item && (item.id || item.speciesId || item.name)).filter(Boolean);
        return ids;
      }
      if (value && typeof value === 'object' && typeof value.size === 'number' && typeof value.has === 'function') {
        try {
          return Array.from(value).map(item => typeof item === 'string' ? item : item && (item.id || item.speciesId || item.name)).filter(Boolean);
        } catch (_) { /* ignore */ }
      }
    }
    return null;
  }

  function hostedCount(ctx) {
    if (!ctx) return null;
    const fromList = collectionCount(ctx.everHosted);
    if (fromList != null) return fromList;
    const direct = finiteNumber(ctx.hosted);
    if (direct != null) return direct;
    for (const key of ['hostedCount', 'recorded', 'everHostedCount']) {
      const value = finiteNumber(ctx[key]);
      if (value != null) return value;
    }
    if (ctx.stats) {
      const statsValue = finiteNumber(ctx.stats.hosted != null ? ctx.stats.hosted : ctx.stats.recorded);
      if (statsValue != null) return statsValue;
    }
    return null;
  }

  function lostIds(ctx) {
    return listFromCtx(ctx, ['lostAnimals', 'absent']);
  }

  function lostCount(ctx) {
    const ids = lostIds(ctx);
    if (ids) return ids.length;
    if (!ctx) return null;
    for (const key of ['lostCount', 'absentCount']) {
      const value = finiteNumber(ctx[key]);
      if (value != null) return value;
    }
    return null;
  }

  function ctxVisitId(ctx) {
    if (!ctx) return '';
    const value = ctx.visit;
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      for (const key of ['id', 'speciesId', 'animalId', 'species']) {
        const item = value[key];
        if (typeof item === 'string' && speciesById(item)) return item;
      }
      if (value.species && typeof value.species === 'object' && value.species.id) return value.species.id;
    }
    for (const key of ['visitId', 'visitorId', 'currentVisitId']) {
      if (typeof ctx[key] === 'string' && speciesById(ctx[key])) return ctx[key];
    }
    return '';
  }

  function ctxVisitName(ctx) {
    if (!ctx || !ctx.visit || typeof ctx.visit !== 'object') return '';
    const value = ctx.visit;
    if (typeof value.name === 'string') return value.name;
    if (value.species && typeof value.species === 'object' && typeof value.species.name === 'string') return value.species.name;
    return '';
  }

  function hasVisit(ctx) {
    if (!ctx) return false;
    if (ctxVisitId(ctx)) return true;
    if (ctx.visit === true || ctx.hasVisit === true) return true;
    if (ctx.visit && typeof ctx.visit === 'object') return Object.keys(ctx.visit).length > 0;
    return false;
  }

  function waitingCount(ctx) {
    if (!ctx) return 0;
    for (const key of ['waitingCount', 'pendingCount']) {
      const value = finiteNumber(ctx[key]);
      if (value != null) return value;
    }
    if (Array.isArray(ctx.waiting)) return ctx.waiting.length;
    if (ctx.waiting && typeof ctx.waiting === 'object' && typeof ctx.waiting.size === 'number') return ctx.waiting.size;
    if (ctx.hasPending) return 1;
    return 0;
  }

  function readFirstText(ctx, keys) {
    if (!ctx) return '';
    for (const key of keys) {
      const text = coerceText(ctx[key], ctx);
      if (text) return text;
    }
    return '';
  }

  function ctxNextAdvice(ctx) {
    if (!ctx) return '';
    // nextAdviceGeneral 优先；其余字段只作回退。
    const direct = readFirstText(ctx, ['nextAdviceGeneral', 'nextAdvice', 'nextHint', 'hintText']);
    if (direct) return cleanAdviceText(direct);
    if (ctx.currentTask) {
      if (typeof ctx.currentTask === 'string') return cleanAdviceText(ctx.currentTask);
      const task = ctx.currentTask;
      const speech = readFirstText(task, ['speech', 'tip', 'advice', 'nextAdviceGeneral', 'nextAdvice']);
      if (speech) return cleanAdviceText(speech);
    }
    return '';
  }

  function ctxTaskTitle(ctx) {
    if (!ctx || !ctx.currentTask) return '';
    if (typeof ctx.currentTask === 'string') return ctx.currentTask;
    return coerceText(ctx.currentTask.title || '', ctx);
  }

  function speciesNameToId(name, ctx) {
    if (!name) return '';
    const text = normalizeQuestion(name);
    if (!text) return '';
    if (speciesById(text.toUpperCase())) return text.toUpperCase();
    const exactName = getRawSpeciesList().find(sp => normalizeQuestion(sp.name) === text);
    if (exactName) return exactName.id;
    const hit = findSpeciesInQuery(text, ctx);
    return hit && hit.ids && hit.ids.length === 1 ? hit.ids[0] : '';
  }

  function considerRecommendation(value, ctx, out) {
    if (value == null || !out) return;
    if (typeof value === 'string') {
      const id = speciesNameToId(value, ctx);
      if (id) out.add(id);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) considerRecommendation(item, ctx, out);
      return;
    }
    if (typeof value !== 'object') return;
    for (const key of ['id', 'speciesId', 'species', 'animalId', 'target', 'name', 'title', 'speech']) {
      if (value[key] != null) considerRecommendation(value[key], ctx, out);
    }
  }

  function recommendId(ctx) {
    if (!ctx) return '';
    const out = new Set();
    for (const key of [
      'currentSpecies', 'currentSpeciesId', 'recommendedSpecies', 'recommendedSpeciesId',
      'recommendSpecies', 'recommendId', 'recommendation', 'nextSpecies', 'nextSpeciesId',
      'nextTarget', 'targetSpecies', 'targetSpeciesId', 'targetId', 'target',
      'currentRecommendation', 'recommendedId', 'suggestionSpecies',
    ]) {
      if (ctx[key] != null) considerRecommendation(ctx[key], ctx, out);
    }
    if (ctx.currentTask) considerRecommendation(ctx.currentTask, ctx, out);
    if (ctx.nextAdvice || ctx.nextAdviceGeneral) {
      const adviceText = safeString(typeof ctx.nextAdviceGeneral === 'function' ? '' : ctx.nextAdviceGeneral) + ' ' + safeString(typeof ctx.nextAdvice === 'function' ? '' : ctx.nextAdvice);
      if (adviceText.trim()) {
        const hit = findSpeciesInQuery(normalizeQuestion(adviceText), ctx);
        if (hit && hit.ids && hit.ids.length === 1) out.add(hit.ids[0]);
      }
    }
    return out.size ? Array.from(out)[0] : '';
  }

  function taskTitleIncludesSpecies(ctx) {
    const title = ctxTaskTitle(ctx);
    if (!title) return '';
    const hit = findSpeciesInQuery(normalizeQuestion(title), ctx);
    return hit && hit.ids && hit.ids.length === 1 ? hit.ids[0] : '';
  }

  function missingCtxAdviceHint(id) {
    const sp = speciesById(id);
    if (!sp) return '';
    const biome = sp.biome ? `可以留意${sp.biome}一带。` : '';
    return '先照手记里“它喜欢”的几类生境来搭，把水面、岸边和隐蔽处连起来。' + biome;
  }

  function speciesAdvice(id, ctx) {
    let raw = '';
    if (ctx) {
      // 新接口：ctx.speciesAdvice(id) 或 ctx.speciesAdvice = 以 id 为键的表
      const provider = ctx.speciesAdvice;
      if (typeof provider === 'function') raw = coerceText(provider, id);
      else if (provider && typeof provider === 'object' && provider[id] != null) raw = coerceText(provider[id], id);
      if (!raw && ctx.attractionHints) {
        const hints = ctx.attractionHints;
        if (typeof hints === 'function') raw = coerceText(hints, id);
        else if (typeof hints === 'object' && hints[id] != null) raw = coerceText(hints[id], id);
      }
      if (!raw) {
        for (const key of ['speciesAdviceText', 'adviceBySpecies', 'habitatAdvice', 'hintsBySpecies']) {
          const map = ctx[key];
          if (map && typeof map === 'object' && map[id] != null) {
            raw = coerceText(map[id], id);
            if (raw) break;
          }
        }
      }
    }
    if (!raw) raw = BUILTIN_HINTS[id] || '';
    if (!raw) raw = missingCtxAdviceHint(id);
    let text = cleanAdviceText(raw);
    // 去掉会与状态句重复的开头（如 ctx.speciesAdvice 直接返回“已经入住。…”）
    const parts = text.split(/(?<=[。！？])/);
    const filtered = parts.filter(part => {
      const t = part.trim();
      if (!t) return false;
      return !/^(它)?(已经记录|已经收入|已收入|已经入住|已入住|已经住下|已经来过|已经满足|它暂时离岛了|已暂时离岛|它回来了|来访了)/.test(t);
    });
    text = filtered.join('').trim();
    if (ctx && ctx.testing !== true) {
      // “推荐目标”只在 ?dev=1 测试岛的工具栏里出现，正式岛别让我的回答把玩家指向那里
      text = text
        .split('点「推荐目标」继续，也可以自行选一种。').join('可以翻手记看下一种动物。')
        .replace(/「推荐目标」/g, '上岛任务或手记')
        .replace(/推荐目标/g, '上岛任务或手记');
    }
    if (!text) text = cleanAdviceText(BUILTIN_HINTS[id] || '') || cleanAdviceText(missingCtxAdviceHint(id));
    return text;
  }

  /* ============================================================
   * 物种匹配：全名 / ID / 常见别名 / 自动简称 / 小范围模糊
   * ============================================================ */

  const CURATED_ALIASES = {
    '黄鼠狼': ['SHW002'], '黄狼': ['SHW002'], '獾子': ['SHW003'], '亚洲狗獾': ['SHW003'],
    '野兔': ['SHW004'], '华南野兔': ['SHW004'],
    '布谷鸟': ['SHW005', 'SHW006'], '布谷': ['SHW005', 'SHW006'], '子规': ['SHW005', 'SHW006'],
    '布谷鸟叫': ['SHW005', 'SHW006'],
    '啄木鸟': ['SHW010'], '黄鹂': ['SHW011'], '寿带鸟': ['SHW012'], '练鹊': ['SHW012'],
    '绶带': ['SHW012'], '绶带鸟': ['SHW012'],
    '伯劳': ['SHW013'], '白脸山雀': ['SHW016'], '苇莺': ['SHW017'], '大苇莺': ['SHW017'],
    '燕子': ['SHW018', 'SHW019'], '白头翁': ['SHW020'], '八哥儿': ['SHW021'],
    '地鸫': ['SHW022'], '壁虎': ['SHW026', 'SHW027'], '石龙子': ['SHW029', 'SHW030'],
    '草蜥': ['SHW028'], '滑蜥': ['SHW031'], '蜓蜥': ['SHW032'], '两头蛇': ['SHW033'],
    '颈槽蛇': ['SHW034'], '华游蛇': ['SHW035', 'SHW036'],
    '锦蛇': ['SHW037', 'SHW038', 'SHW039', 'SHW040'], '滞卵蛇': ['SHW042'],
    '乌梢': ['SHW043'], '青蛇': ['SHW044'], '蝮蛇': ['SHW045'], '土公蛇': ['SHW045'],
    '蟾蜍': ['SHW046'], '癞蛤蟆': ['SHW046'], '癞疙宝': ['SHW046'], '雨蛙': ['SHW047'],
    '白鹭': [], // 不在名录，明确留空避免被误匹配
  };

  function aliasMapFromCtx(ctx) {
    if (!ctx) return null;
    for (const key of ['speciesAliases', 'speciesShortNames', 'aliases', 'shortNames']) {
      const value = ctx[key];
      if (value && typeof value === 'object') return value;
    }
    return null;
  }

  function addAlias(map, alias, ids) {
    const key = normalizeQuestion(alias);
    if (!key || key.length < 2) return;
    const cleanIds = (Array.isArray(ids) ? ids : [ids]).filter(id => speciesById(id));
    if (!cleanIds.length) return;
    if (!map.has(key)) map.set(key, new Set());
    const bucket = map.get(key);
    for (const id of cleanIds) bucket.add(id);
  }

  function buildAliasIndex(ctx) {
    const map = new Map();
    const fullNames = new Map();
    const list = getRawSpeciesList();
    const fullNameSet = new Set();
    for (const sp of list) {
      if (!sp || !sp.name || !sp.id) continue;
      const name = normalizeQuestion(sp.name);
      if (!name) continue;
      fullNameSet.add(name);
      if (!fullNames.has(name)) fullNames.set(name, sp.id);
      map.set(name, new Set([sp.id]));
      // ID 缩写：SHW046 / SHW46 都认（大小写已归一）
      addAlias(map, sp.id, [sp.id]);
      const num = String(sp.id).replace(/^[A-Za-z]+0*/, '');
      if (num) addAlias(map, 'shw' + num, [sp.id]);
      // 数据若额外提供 shortName / aliases，也一并收进来
      if (sp.shortName) addAlias(map, sp.shortName, [sp.id]);
      if (sp.alias) addAlias(map, sp.alias, [sp.id]);
      if (Array.isArray(sp.aliases)) for (const alias of sp.aliases) addAlias(map, alias, [sp.id]);
      // 自动简称：取末尾 2–4 个字的短名；与完整正名冲突的短名留给正名
      if (sp.name.length >= 3) {
        for (let len = 2; len <= Math.min(4, sp.name.length - 1); len++) {
          const suffix = normalizeQuestion(sp.name.slice(-len));
          if (!suffix || fullNameSet.has(suffix)) continue;
          addAlias(map, suffix, [sp.id]);
        }
      }
    }
    // 常见别名：若和某个完整正名撞车，由正名优先
    for (const [alias, ids] of Object.entries(CURATED_ALIASES)) {
      const key = normalizeQuestion(alias);
      if (!key || fullNameSet.has(key)) continue;
      addAlias(map, alias, ids);
    }
    const ctxAliases = aliasMapFromCtx(ctx);
    if (ctxAliases) {
      for (const [alias, value] of Object.entries(ctxAliases)) {
        const ids = Array.isArray(value) ? value : [value];
        addAlias(map, alias, ids);
      }
    }
    return { map, fullNames };
  }

  function buildAliasEntries(ctx) {
    const { map } = buildAliasIndex(ctx);
    return Array.from(map.entries()).map(([alias, ids]) => ({ alias, ids: Array.from(ids) }));
  }

  function findSpeciesInQuery(compact, ctx) {
    if (!compact) return null;
    const entries = buildAliasEntries(ctx);
    const normalizedQuery = normalizeQuestion(compact);
    const list = getRawSpeciesList();
    if (!list.length) return { ids: [], matchedBy: 'none' };

    const matches = [];
    for (const entry of entries) {
      const { alias, ids } = entry;
      let index = normalizedQuery.indexOf(alias);
      while (index !== -1) {
        matches.push({ alias, ids, index, length: alias.length });
        index = normalizedQuery.indexOf(alias, index + 1);
      }
    }
    if (matches.length) {
      // 最长的出现优先，避免“灰喜鹊”里的“喜鹊”或“东北刺猬”里的“刺猬”抢答
      matches.sort((a, b) => b.length - a.length || a.index - b.index);
      const selected = [];
      for (const match of matches) {
        const start = match.index;
        const end = start + match.length;
        const overlaps = selected.some(item => !(end <= item.index || start >= item.index + item.length));
        if (overlaps) continue;
        selected.push(match);
        if (selected.length >= 4) break;
      }
      selected.sort((a, b) => a.index - b.index || b.length - a.length);
      const first = selected[0];
      if (first) {
        const uniqueIds = Array.from(new Set(first.ids));
        const isAmbiguous = uniqueIds.length > 1;
        return {
          ids: uniqueIds,
          matchedBy: isAmbiguous ? 'ambiguous' : 'alias',
          alias: first.alias,
          primary: isAmbiguous ? null : uniqueIds[0],
          allMatches: selected,
        };
      }
    }

    // ID 直接识别：SHW046 / SHW46
    const idMatch = normalizedQuery.match(/shw0*(\d{1,3})/);
    if (idMatch) {
      const padded = 'SHW' + String(Number(idMatch[1])).padStart(3, '0');
      if (speciesById(padded)) return { ids: [padded], matchedBy: 'id', alias: idMatch[0], primary: padded };
    }

    // 小范围模糊：只对 4 字及以上的完整正名，且要求至少共享一个二元组，避免把“锯树”“砍树”当动物
    if (normalizedQuery.length >= 4) {
      const queryBigrams = new Set();
      for (let i = 0; i < normalizedQuery.length - 1; i++) queryBigrams.add(normalizedQuery.slice(i, i + 2));
      const fuzzy = [];
      for (const sp of list) {
        const name = normalizeQuestion(sp && sp.name);
        if (!name || name.length < 4) continue;
        let shares = false;
        for (let i = 0; i < name.length - 1; i++) if (queryBigrams.has(name.slice(i, i + 2))) { shares = true; break; }
        if (!shares) continue;
        let best = 0;
        for (const len of [name.length - 1, name.length, name.length + 1]) {
          if (len < 3) continue;
          for (let i = 0; i + len <= normalizedQuery.length; i++) {
            const window = normalizedQuery.slice(i, i + len);
            const limit = Math.floor(name.length * 0.25);
            const d = boundedLevenshtein(window, name, limit);
            if (d <= limit) best = Math.max(best, 1 - d / Math.max(name.length, window.length));
          }
        }
        if (best >= 0.75) fuzzy.push({ id: sp.id, score: best });
      }
      if (fuzzy.length) {
        fuzzy.sort((a, b) => b.score - a.score);
        const topScore = fuzzy[0].score;
        const tied = fuzzy.filter(item => Math.abs(item.score - topScore) < 0.001);
        if (tied.length > 1) {
          return { ids: tied.map(item => item.id), matchedBy: 'ambiguous', alias: '', primary: null, allMatches: [] };
        }
        return { ids: [fuzzy[0].id], matchedBy: 'fuzzy', alias: '', primary: fuzzy[0].id, allMatches: [] };
      }
    }
    return null;
  }

  function boundedLevenshtein(a, b, limit) {
    if (a === b) return 0;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > limit) return limit + 1;
    let prev = new Array(lb + 1);
    let cur = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      cur[0] = i;
      let rowMin = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > limit) return limit + 1;
      const swap = prev;
      prev = cur;
      cur = swap;
    }
    return prev[lb];
  }

  /* ============================================================
   * 记忆与追问
   * ============================================================ */

  const memory = {
    lastSpeciesId: '',
    lastSpeciesAspect: '',
    lastIntentId: '',
    lastAnswerText: '',
    ambiguousIds: [],
    lastQuery: '',
  };

  function resetMemory() {
    memory.lastSpeciesId = '';
    memory.lastSpeciesAspect = '';
    memory.lastIntentId = '';
    memory.lastAnswerText = '';
    memory.ambiguousIds = [];
    memory.lastQuery = '';
  }

  /* ============================================================
   * 物种回答
   * ============================================================ */

  function speciesState(id, ctx) {
    const visitId = ctxVisitId(ctx);
    const lost = collectionHas(ctx.lostAnimals, id) || collectionHas(ctx.absent, id);
    if (visitId && visitId === id) {
      return { state: lost ? 'returning' : 'visiting', lost, hosted: lost || collectionHas(ctx.everHosted, id) };
    }
    if (lost) return { state: 'away', lost: true, hosted: true };
    if (ctx && (Array.isArray(ctx.everHosted) || (typeof ctx.everHosted === 'object' && ctx.everHosted !== null) || typeof ctx.everHosted?.has === 'function')) {
      if (collectionHas(ctx.everHosted, id)) return { state: 'hosted', hosted: true };
      return { state: 'unrecorded', hosted: false };
    }
    const hc = hostedCount(ctx);
    if (hc === 0) return { state: 'unrecorded', hosted: false };
    return { state: 'unknown' };
  }

  function statusLineFor(name, status, ctx) {
    const visitId = ctxVisitId(ctx);
    switch (status.state) {
      case 'returning':
        return `${name}回来了！留意发光的身影，点中它就能恢复在岛状态。`;
      case 'visiting':
        return `${name}现在就在岛上！留意发光的身影，点中它就能入住。`;
      case 'away':
        return `${name}暂时离岛了，手记还在；把住处恢复成它喜欢的样子，它会再回来。`;
      case 'hosted':
        return `${name}已经住下啦。`;
      case 'unrecorded':
        return `${name}还没收入手记。`;
      default:
        if (visitId) return ''; // 岛上另有访客，不能把这个物种说成已在岛上
        return '';
    }
  }

  function aspectOfQuery(q) {
    if (/(为什么|为啥).*(不|没).*(来|出现|见)|怎么(还)?不(来|出现)|还没(来|出现)/.test(q)) return 'whyNot';
    if (/(为什么|为啥).*(走|离开|消失|暂别|不见)|怎么(走|离开)了|暂别|离岛/.test(q)) return 'whyLeave';
    if (/(回来|回访|再回来|再来|还会来)/.test(q)) return 'return';
    if (/(喂|养|当宠物|摸|抓|捕|打|伤害)/.test(q)) return 'care';
    if (/(有毒|危险|咬人|会咬|攻击|伤不伤人)/.test(q)) return 'safety';
    if (/(吃|食性|食物|食谱|吃什么)/.test(q)) return 'diet';
    if (/(长什么样|外形|特征|辨认|辨识|有多大|体型|体长)/.test(q)) return 'look';
    if (/(习性|栖息|生活环境|生活环境|分布)/.test(q)) return 'habitat';
    if (/(行为|动作|在干嘛|做什么|白天.*干|晚上.*干|守灯|灯旁)/.test(q)) return 'behavior';
    if (/(成群|族群|同伴|群居|结群|一大群)/.test(q)) return 'group';
    if (/(上海|观测|记录|多少条|哪里(能|可以)?(看|见)|分布在哪)/.test(q)) return 'shanghai';
    if (/(照片|档案|授权|来源|图鉴)/.test(q)) return 'archive';
    if (/(保护|级别|名录|重点)/.test(q)) return 'protection';
    if (/(然后|接下来|下一步|所以呢|还有呢)/.test(q)) return 'next';
    if (/(怎么(吸引|招来|邀请|请来|让.{0,8}来)|如何.{0,6}(吸引|招来|邀请)|需要什么|缺什么|喜欢什么|住在哪|住哪|生境|怎么搭|条件)/.test(q)) return 'attract';
    if (/(是谁|介绍|是什么|认识|了解|学名|类群|哪一类|什么动物|长知识)/.test(q)) return 'intro';
    return 'attract';
  }

  function profileSnippet(text, limit) {
    let snippet = cleanAdviceText(text);
    snippet = snippet.replace(/^\s*生态\s*[:：]?\s*/, '').replace(/^\s*生态\s+/, '');
    snippet = snippet.replace(/\s+/g, ' ').trim();
    return stripLooseEnding(clipText(snippet, limit || 80));
  }

  function shanghaiRecordLine(sp) {
    const status = sp.observationStatus || '';
    if (status) {
      return `项目里的上海公开记录显示：${status}。完整档案会列出可定位的点位、日期和原观察链接。`;
    }
    if (typeof sp.observations === 'number') {
      return `项目里的上海公开记录是 ${sp.observations} 条；完整档案会列出可定位的点位和原观察链接。`;
    }
    return '完整档案会列出该物种的上海观测点位和原观察链接；没有公开坐标的记录不会显示点位。';
  }

  function natureLineFor(sp, aspect, ctx) {
    const id = sp.id;
    const name = sp.name || id;
    const group = speciesGroup(sp);
    const profile = profileFor(id);
    const latin = sp.scientificName || sp.latin || '';
    switch (aspect) {
      case 'diet': {
        const diet = profile && profile.diet ? profileSnippet(profile.diet, 78) : '';
        if (diet) return `${name}是${group}，资料里记载它${diet}。岛屿生境里它不靠投喂，靠的是合适的水面、岸线和植被。`;
        return `${name}是${group}；资料里没有写清它的食性，手记里可以先看它喜欢的生境。岛上的动物也不需要投喂。`;
      }
      case 'look': {
        const features = profile && profile.bodyFeatures ? profileSnippet(profile.bodyFeatures, 90) : '';
        if (features) return `${name}是${group}，${features}。`;
        return `${name}是${group}${latin ? `，学名 ${latin}` : ''}；更细的外形资料可以在完整档案里看。`;
      }
      case 'habitat': {
        const habitat = profile && profile.habitat ? profileSnippet(profile.habitat, 82) : '';
        if (habitat) return `${name}在资料里多生活在这样的环境：${habitat}。`;
        if (sp.biome) return `${name}的资料里常把它归在${sp.biome}一带；岛上要照手记里的大类生境来留地方。`;
        return `${name}的生态资料还不多，岛上可以先按手记里它喜欢的生境来搭。`;
      }
      case 'behavior': {
        const types = behaviorTypesFor(id).slice(0, 6).map(t => generalizeHint(t));
        if (types.length) return `${name}在不同季节和昼夜会换动作，资料里列到的有${types.join('、')}等；新看到的行为会记进手记。`;
        return `${name}的行为会随季节、天气和昼夜变化，多在不同时段观察它。`;
      }
      case 'group': {
        if (socialIds().has(id)) return `${name}是会结群的物种：第一次来通常是一小群，住处保持合适时，它会再带同伴回访。`;
        return `${name}在岛上以单只或小家庭出现，手记里不会有“族群扩容”这一项；重点还是把住处留好。`;
      }
      case 'shanghai':
        return shanghaiRecordLine(sp);
      case 'archive':
        return `${name}的照片、学名、分类、资料和上海观测点位都在完整档案里；图注会写明摄影者、照片原页和授权。`;
      case 'protection':
        return `${name}属于《上海市重点保护野生动物名录》这一版收录的 47 种；更具体的国家名录等级和保护规定，我不在这里替你背书。`;
      case 'safety': {
        if (/蛇/.test(name)) {
          if (id === 'SHW045') return '短尾蝮是有毒蛇，现实中遇到一定要保持距离，不要徒手抓或追打；游戏里它只是观察对象。';
          return '岛上的蛇是观察对象，不需要靠近；现实中遇到蛇请保持距离，不徒手抓捕，必要时请专业人员处理。';
        }
        return `${name}是野生动物观察对象，不会主动来伤人；现实中遇到野生动物，保持距离、不投喂、不捕捉。`;
      }
      case 'care':
        return `${name}不是宠物，岛上也没有喂食或捕捉操作；来不来由生境决定。现实里同样别抓来养、别随意投喂。`;
      case 'intro': {
        let line = `${name}是${group}${latin ? `，学名 ${latin}` : ''}。`;
        const habitat = profile && profile.habitat ? profileSnippet(profile.habitat, 62) : '';
        if (habitat) line += `资料里说它多生活在这样的环境：${habitat}。`;
        return line;
      }
      default:
        return '';
    }
  }

  function speciesReply(id, aspect, ctx) {
    const sp = speciesById(id);
    if (!sp) return null;
    const name = sp.name || id;
    const status = speciesState(id, ctx);
    const advice = speciesAdvice(id, ctx);
    const statusLine = statusLineFor(name, status, ctx);
    const aspectName = aspect || 'attract';
    let text = '';

    if (aspectName === 'whyNot') {
      if (status.state === 'visiting' || status.state === 'returning') {
        text = statusLine;
      } else if (status.state === 'away') {
        text = `${name}不是没来过，是暂时离岛了；手记还留着它。把它喜欢的那几类生境补回来，它会再回来。`;
      } else if (status.state === 'hosted') {
        text = `${name}已经住下，不用再等它“来”；如果之后住处变了，它会暂别，补回来还会回访。`;
      } else {
        text = `${name}还没来，通常是住处还差一点。${advice || FALLBACK_HINT}`;
      }
    } else if (aspectName === 'whyLeave') {
      if (status.state === 'returning' || status.state === 'visiting') {
        text = status.state === 'returning' ? `${name}已经回来了，点中它就能恢复在岛状态。` : `${name}现在就在岛上，还没有离岛哦。`;
      } else if (status.state === 'away') {
        text = `${name}暂别了，手记不会丢；住处不再合适通常是原因。照它喜欢的大类把生境补回来，它会回访。`;
      } else if (status.state === 'hosted') {
        text = `${name}现在还在岛上，没有离岛；只有住处变得不合适时才会暂别，手记一直保留。`;
      } else {
        text = `${name}还没在岛上住下，谈不上离岛；先照手记把生境搭出来。${advice || FALLBACK_HINT}`;
      }
    } else if (aspectName === 'return') {
      if (status.state === 'visiting' || status.state === 'returning') text = statusLine;
      else if (status.state === 'away') text = `把住处恢复成${name}喜欢的样子，等信封里出现它回来的消息，点中它就行。${advice || ''}`;
      else if (status.state === 'hosted') text = `${name}已经住下；它回访时信封会通知你，会结群的物种还可能带同伴来。`;
      else text = `${name}还没来过；先把它喜欢的大类生境搭出来，等来访信。${advice || ''}`;
    } else if (aspectName === 'next') {
      if (status.state === 'visiting' || status.state === 'returning') text = statusLine;
      else if (status.state === 'away') text = `${name}暂时离岛了；先补它喜欢的大类生境，等信封带来它回来的消息。`;
      else if (status.state === 'hosted') text = `${name}已经住下；下一步可以翻手记看它的行为，或挑一种还没记录的动物。`;
      else if (status.state === 'unrecorded') text = `${name}还没收入手记；${advice || FALLBACK_HINT} 等信封亮起，再点中发光的它。`;
      else text = `${name}的下一步：${advice || FALLBACK_HINT}`;
    } else if (aspectName === 'attract') {
      if (status.state === 'visiting' || status.state === 'returning') {
        text = statusLine;
      } else if (status.state === 'away') {
        text = `${name}暂时离岛了，手记还在。把住处恢复成它喜欢的样子，它会再回来。${advice || ''}`;
      } else if (status.state === 'hosted') {
        text = `${statusLine}${advice || ''}`;
      } else if (status.state === 'unrecorded') {
        text = `${name}还没收入手记。${advice || FALLBACK_HINT} 住处合适后，等信封亮起，找到发光的它点中就能入住。`;
      } else {
        text = `想看${name}的话：${advice || FALLBACK_HINT} 住处合适后，等信封亮起，找到发光的它点中就能入住。`;
      }
    } else {
      // 知识/档案类：先给真实状态，再给资料，最后一句短建议
      const nature = natureLineFor(sp, aspectName, ctx);
      let prefix = statusLine;
      if (!prefix && status.state === 'hosted') prefix = `${name}已经住下啦。`;
      if (aspectName === 'shanghai' || aspectName === 'behavior' || aspectName === 'group' || aspectName === 'archive' || aspectName === 'protection' || aspectName === 'safety' || aspectName === 'care') {
        // 这些问题的重点是资料，不硬塞吸引建议
        text = (prefix && status.state !== 'unrecorded' ? prefix : '') + nature;
        if (status.state === 'unrecorded' && (aspectName === 'archive' || aspectName === 'shanghai' || aspectName === 'protection' || aspectName === 'safety' || aspectName === 'care')) {
          text = nature;
        } else if (status.state === 'unrecorded' && aspectName === 'group') {
          text = nature;
        } else if (status.state === 'unknown') {
          text = nature;
        }
      } else {
        let tail = '';
        if (status.state === 'unrecorded') tail = `它还差一点住处：${advice || FALLBACK_HINT}`;
        else if (status.state === 'hosted') tail = advice ? '想让它住得更舒服，可以继续照手记补生境。' : '';
        else if (status.state === 'unknown') tail = '';
        else if (status.state === 'visiting' || status.state === 'returning') tail = '';
        text = nature + (status.state === 'unrecorded' ? '' : prefix) + tail;
      }
      if (aspectName === 'intro') {
        // 仅在没记录/状态未知时加“想见它”的吸引建议；来访中的状态句已说清楚，
        // 再拼 ctx.speciesAdvice（visitHint）会重复“来访了”和“点中它”。
        const extra = (status.state === 'unrecorded' || status.state === 'unknown')
          ? `想见它的话：${advice || FALLBACK_HINT}`
          : '';
        if (extra && !text.includes(extra)) text += extra;
        if (ctxVisitId(ctx) === id && !text.includes('现在就在岛上')) text += ' 它现在就在岛上，点中它就能收录。';
      } else if (aspectName === 'diet' || aspectName === 'look' || aspectName === 'habitat' || aspectName === 'behavior') {
        if (ctxVisitId(ctx) === id && !text.includes('现在就在岛上')) text += ' 它现在就在岛上，点中它就能收录。';
      }
    }
    return finishText(text, MAX_ANSWER_LENGTH);
  }

  /* ============================================================
   * 意图注册
   * ============================================================ */

  const intents = [];
  const intentById = new Map();

  function addIntent(id, topic, patterns, answer, options) {
    if (!id) throw new Error('LyraLibrary: intent id is required');
    const list = (Array.isArray(patterns) ? patterns : [patterns]).map(pattern => {
      if (pattern instanceof RegExp) return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''));
      return new RegExp(String(pattern));
    });
    const def = {
      id,
      topic: topic || '通用',
      patterns: list,
      answer: answer,
      priority: 0,
      then: null,
      why: null,
      steps: null,
      simple: null,
      keywords: null,
    };
    if (options && typeof options === 'object') Object.assign(def, options);
    intents.push(def);
    if (intentById.has(id)) throw new Error('LyraLibrary: duplicate intent id ' + id);
    intentById.set(id, def);
  }

  /* ============================================================
   * 一、项目与背景
   * ============================================================ */

  addIntent('project.what', '项目', [
    /潮汐手记(是什么|是啥|讲什么|做什么|介绍)/,
    /这个(游戏|demo|网页|项目)(是|讲)(什么|啥)/,
    /whatisthis(?:game)?|whatis(?:this|the)game/,
    /介绍一下(这个)?(游戏|项目|demo)/,
  ], '《潮汐手记》是一座可以亲手搭的小岛：你按上海野生动物的生境线索，挖浅水、留草甸、种树荫、添屋舍，等它们来访并把观察写进手记。它不是答题游戏，重点是理解“给谁留什么地方”。');

  addIntent('project.why', '项目', [
    /为什么(要)?做(这个|这款)?(游戏|项目|demo)/,
    /做这个(游戏|项目).*(目的|意义|为什么|干嘛)/,
    /项目(的)?(目标|意义|旨趣)|游戏.*(目的|意义|目标)/,
    /研究目的|为什么做数字人文/,
  ], '我们想回答一个具体问题：城市里的野生动物需要什么样的地方？把名录、文献、照片和公开观测放进一座能试错的小岛，比背名字更能理解栖息地。');

  addIntent('project.inspiration', '项目', [
    /灵感(来源)?|怎么想到(的)?|创意(来自|来源)/,
    /为什么会有这个(想法|点子)/,
    /项目.*怎么(来|开始)的/,
  ], '灵感来自上海这座河口城市：潮汐湿地、河道水面、公园草地和屋顶墙缝都住着野生动物。我们又把名录、物种资料和公开观测叠进去，让“给谁留什么地方”变成能动手试的事。');

  addIntent('project.digitalHumanities', '项目', [
    /数字人文|digitalhumanit(y|ies)/,
    /数字.*人文|人文.*数字/,
    /数字人文.*(什么|关系|怎么理解)/,
  ], '数字人文是用数字方法整理、研究和呈现人文材料；这个项目把物种名录、文献记载、授权照片和公开观测变成了能查、能玩、能核对的界面。它不只是把资料搬上网，而是让你在搭生境时理解知识之间的关系。');

  addIntent('project.dhTerm', '项目', [
    /digitalhumanities(是什么|是啥|什么意思)/,
    /digitalhumanities.*(按钮|功能|玩法)/,
    /dh(是)?什么/,
  ], 'Digital Humanities 就是“数字人文”，不是岛上的按钮或动物。它指用数字方式整理、研究和展示人文资料；这个项目是它的一个小演示，重点是把资料做成能查、能玩、能核对的体验。');

  addIntent('project.research', '项目', [
    /研究背景|学术背景/,
    /依据(是|来自)(什么|哪里)|资料(从哪|来源)|数据(从哪|来源)/,
    /参考(了)?(哪些|什么)(资料|文献|数据)/,
    /资料可信吗|可靠吗/,
  ], '物种范围取自上海市重点保护野生动物名录；文字主要来自中国动物主题数据库等资料；上海观测来自 2026 年 12 月 8 日的 iNaturalist 导出。每条来源都能在完整档案和 README 里核对。');

  addIntent('project.dataFacts', '项目', [
    /多少(种|个)(动物|物种)/,
    /数据(量|有多少)|多少条(观察|观测|记录)/,
    /(上海|观察|观测).*(多少条|多少记录)/,
  ], (ctx) => {
    const list = getRawSpeciesList();
    const counts = {};
    for (const sp of list) {
      const key = sp && sp.group ? sp.group : '其他';
      counts[key] = (counts[key] || 0) + 1;
    }
    const total = list.length || DEFAULT_TOTAL;
    const stats = (win.DEMO && win.DEMO.stats) || {};
    const obs = Number(stats.observations);
    const zero = Number(stats.zero);
    let text = `这一版收录 ${total} 种动物：哺乳类 ${counts['哺乳类'] || 4} 种、鸟类 ${counts['鸟类'] || 21} 种、爬行类 ${counts['爬行类'] || 20} 种、两栖类 ${counts['两栖类'] || 2} 种。`;
    if (obs) text += `项目整理了 ${obs.toLocaleString ? obs.toLocaleString('zh-CN') : obs} 条上海公开观测`;
    if (obs && zero) text += `，其中 ${zero} 种在这次导出里没有记录`;
    if (obs) text += '。';
    text += '完整名单和每种的资料都在手记里。';
    return text;
  });

  addIntent('project.title', '项目', [
    /为什么叫(潮汐手记|这个名字)|名字(的)?(由来|意思|含义)/,
    /潮汐手记.*(意思|含义)/,
    /title.*meaning|gamename/,
  ], '“潮汐”对应上海滨海湿地会涨落的水，“手记”对应你一格一格留下的观察；合起来就是给城市野生动物做的一份现场笔记。这个解释来自玩法本身，作者原话要是另有深意，就当我没说准。');

  addIntent('project.lyra', '项目', [
    /lyra(是)?谁|你是谁(呀|啊)?$|你叫什么(名字)?/,
    /介绍一下你(自己)?|你的身份|你叫什么名字/,
    /你是谁.*(动物|人|ai)/,
  ], '我是 Lyra，岛上的记录者和讲解员；平时在木屋、小径和码头附近转，也会在聊天框里陪你认动物、读线索。你可以把我当成一起观察的同伴，不是关卡 Boss。');

  addIntent('project.lyraName', '项目', [
    /lyra.*(名字|命名|由来)/,
    /(名字|命名).*lyra/,
    /为什么叫lyra/,
  ], '名字叫 Lyra；项目里能确认的是她作为岛上记录者和讲解员的设定，为什么选这个名字我没有找到作者说明，就不替他们编故事啦。你只要记住：找她问线索、聊动物，准没错。');

  addIntent('project.author', '项目', [
    /谁(做|写|开发|制作)的|作者是谁|团队(是|有)谁|谁的(作品|项目)/,
    /主创|制作人|开发团队/,
  ], '我这边没有作者署名和团队名单的信息，所以不替你乱报名字；项目说明、作品页和 README 里如果有署名，那里才准。对岛上的资料、玩法和按钮，我都可以帮你。');

  addIntent('project.tech', '项目', [
    /用什么(技术|做的|写的|开发)|技术栈/,
    /是(不是)?(3d|threejs|three\.js)|什么(引擎|技术)/,
    /threejs|three\.js/,
  ], '核心是纯 HTML/CSS/JavaScript，用 Three.js 渲染 3D 小岛；物种、照片和观测数据都随页面放在本地文件里，没有后端和账号系统。');

  addIntent('project.timeToMake', '项目', [
    /做(了)?多久|开发(了)?多久|花了多少(时间|工夫)/,
    /什么时候开始做/,
  ], '这个我在项目资料里没找到准确时间，不能瞎猜；可以确定的是它还在 demo 阶段。你要是在课程或展览里看到它，欢迎把卡住的地方反馈给作者。');

  addIntent('project.version', '项目', [
    /版本|version|v[0-9]/,
    /这是(第)?几版/,
  ], (ctx) => {
    if (ctx && ctx.version) return `你现在看到的是 ${ctx.version}。不同版本可能改玩法，这个版本的常见问题我都尽量写进了回答库。`;
    return '标题里写的是“我的岛 3.0”；更细的版本号我没看到，以页面或项目文件为准。玩法会变，但“给谁留什么地方”的设计没变。';
  });

  addIntent('project.ubuntu', '项目', [
    /ubuntu|乌班图/,
    /linux系统|linux|操作系统.*(是|用)/,
  ], 'Ubuntu 我这边没有可靠资料，不敢编；这个 demo 是浏览器里的静态网页，不依赖某个操作系统。如果你问的是服务器或安装环境，请看项目 README 或问作者。');

  addIntent('project.exhibition', '项目', [
    /课堂|教学|课程|作业|展览|展示|展项/,
    /给(学生|小朋友)讲|上课.*用|怎么展示/,
  ], '它挺适合做教学或展览的互动演示：先看示例岛，再翻手记和完整档案，最后打开上海观测地图讲数据来源。引用时请标清名录、数据库、照片许可和观测日期，别把 demo 当成正式科普出版物。');

  addIntent('project.audience', '项目', [
    /适合(谁|什么人|儿童|小朋友)/,
    /小朋友.*(玩|能玩)|儿童.*(玩|能玩)|几岁.*玩/,
    /受众|给谁玩的/,
  ], '喜欢动物、湿地或城市自然的人都能玩，小朋友也能搭，只是 3D 操作和长文字需要一点耐心。它不是考试，没有答题关卡，慢慢试就行。');

  addIntent('project.isExam', '项目', [
    /是(不是)?考试|答题|测验|做题|有题库吗|会不会考我/,
    /有没有标准答案|答对.*奖励/,
  ], '不是考试，也没有标准答案。它想让你理解“给谁留什么地方”：同一种动物喜欢的地方可以有好几种搭法，手记负责给你线索，不负责给你打分排名。');

  addIntent('project.free', '项目', [
    /收费|付费|多少钱|免费吗|内购|充值|氪金/,
    /需要(花钱|购买|订阅)吗/,
  ], '这是展示用的 demo，没有内购和充值，也没有登录付费那一套；我这边没有查到商业收费信息。照片和文字各有自己的授权，正式使用前请看项目说明。');

  addIntent('project.ending', '项目', [
    /结局|通关|通关条件|怎么算赢|赢了|终点/,
    /结束(游戏|条件)|有没有结束/,
  ], '没有传统结局，也没有“赢了”的那一刻。47 种都记录、暂别的动物再回来、继续观察行为，都可以是你自己的下一步；手记会一直留着。');

  addIntent('project.longTerm', '项目', [
    /能玩多久|内容(多|丰富)|值不值得玩|耐玩吗/,
    /内容量|有多少内容/,
  ], '47 种动物、36 种植物、十几种构件和多种天气放在一起，够你反复试生境；想认真看行为、试不同搭法，会玩得更久。没有固定流程，按你好奇的方向来。');

  addIntent('project.language', '项目', [
    /支持.*(英文|英语|中文)|英文|英语|中文/,
    /能说(什么|别的)语言|语言切换/,
  ], '界面和回答以中文为主；英文里常见的问候和个别关键词我也能认一点，长英文问题最好用中文说。目前没有独立的语言切换按钮。');

  addIntent('project.feedback', '项目', [
    /怎么(提建议|反馈)|反馈(渠道|在哪)/,
    /bug.*(反馈|报告)|有问题.*(找谁|告诉谁)|提意见/,
  ], '聊天内容只在本机匹配，不会自动上传；想反馈请通过项目或课程渠道告诉作者，带上浏览器、操作步骤和现象描述最有帮助。我也可以先帮你判断是不是卡在了暂停、对话框或材料状态。');

  addIntent('project.privacy', '项目', [
    /隐私|收集(我|个人信息)|数据(安全|会上传)/,
    /会不会(上传|保存)我|要不要登录/,
  ], '不用登录，也不收集你的个人信息；岛屿进度和设置放在本机浏览器里。聊天只用于本机匹配回答，我没有联网能力，也不会把你的话发到外面。');

  addIntent('project.credits', '项目', [
    /致谢|鸣谢|版权|署名|引用|credit/,
    /来源(是|有)什么|用了谁(的)?(资料|照片)/,
  ], '资料来自上海市重点保护野生动物名录、中国动物主题数据库等文字来源，照片逐张有作者和 CC 许可，上海观测来自 iNaturalist；完整致谢和许可在 README 与完整档案里。');

  addIntent('project.copyright', '项目', [
    /能不能(商用|转载|复制|发布)|能(商用|转载)|可以(商用|转载|发布)/,
    /版权(归谁|是什么)|图片(能|可以)用吗|cc许可/,
  ], '代码授权和图片授权要分开看：照片逐张有 CC 许可和署名，含 NC 的限非商用、含 ND 的不能改；代码授权我不替作者下结论。发布或商用前请查 README 和每张图的许可。');

  addIntent('project.share', '项目', [
    /能(分享|发给朋友|发给同学)|怎么分享/,
    /让朋友(也)?玩|分享(网页|存档|岛)/,
  ], '可以把网页文件分享给朋友，但别把照片的署名和许可去掉；每个人玩的是自己浏览器里的本机存档，不会有云端进度同步。');

  addIntent('project.citation', '项目', [
    /怎么引用|学术引用|参考文献|citation/,
    /用在(论文|作业|报告)里|怎么标注来源/,
  ], '引用时请写清这是项目 demo，并列出 README 中的名录、数据库和 iNaturalist 数据来源与导出日期；照片按逐张署名和许可引用。具体文献格式学校有要求，就按你们课程规范来。');

  addIntent('project.tags', '项目', [
    /关键词|标签|主题词/,
    /这是(什么|哪类)(类型|主题|方向)/,
  ], '可以把它理解为“数字人文 + 城市生态 + 互动叙事”：一边用公开资料讲上海物种，一边用搭建和来访把生境知识变成体验。');

  addIntent('project.difference', '项目', [
    /和(别的|其他)(游戏|图鉴)有什么(区别|不同)/,
    /有什么特别|跟图鉴有什么不一样/,
  ], '它和普通图鉴最大的不同是：你不只是查物种，还要真的给它留出水面、岸边、隐蔽和空间；记录来自你亲手搭建的结果，而不是点开卡片就完成。');

  addIntent('project.whyProtect', '项目', [
    /为什么(要)?保护(野生动|这些动物)|保护的意义/,
    /野生动物.*(为什么)?重要|为什么要留生境/,
  ], '城市野生动物和湿地是同一张网：水边、草甸、灌丛、树洞、墙缝都有人住。留住这些地方，比单独“照顾某一种动物”更能让它们在城里长期共处。项目里的 47 种就是一组观察入口。');

  addIntent('project.dataReliability', '项目', [
    /数据.*(准|可靠|有错|错吗|可信)/,
    /资料.*(准吗|可靠吗|有错吗|可信吗)/,
  ], '资料来自公开名录、数据库和 iNaturalist，应该比较可靠，但任何数据都有更新时间和口径差异；发现异常可以去完整档案对原来源。我回答里的游戏规则来自当前代码，数据事实来自项目文件。');

  /* ============================================================
   * 二、新手与日常玩法
   * ============================================================ */

  addIntent('play.howToPlay', '玩法', [
    /怎么玩|玩法(是什么|介绍|教程)|如何(开始|上手)/,
    /howtoplay|howtostart/,
    /^玩法$|^教我$|教我(玩|怎么玩|上手|搭建)|怎么教我/,
  ], '先搭生境，再等访客：在岛上挖浅水、铺草甸、种树荫、添屋舍等，让某种动物喜欢的地方出现；住处合格后信封会亮，找到发光动物点一下，就收入手记。新手先跟着“新手教程”走最省心。');

  addIntent('play.firstStep', '玩法', [
    /第一步|新手.*(第一|开始|怎么做)|刚开始.*(做|干)什么/,
    /新手上路|从哪(里|儿)?开始|萌新.*(做什么|怎么玩)/,
  ], '第一步：点开材料筐，选“水陆”里的淡水，在空草地上挖一小片浅水，岸边留一圈草甸。然后等信封亮起，在岛上找到发光的小动物点一下；这就是第一位住客的开始。');

  addIntent('play.tutorial', '玩法', [
    /新手教程|教程在哪|怎么开教程|引导在哪/,
    /tour|教程.*(按钮|怎么|跳过)|有.*教程|教程.*(有吗|有没有|在哪)/,
  ], '界面上有“新手教程”按钮，点开后会带着你从材料筐、淡水、笔刷一路讲到植物、构件、天气和访客。每一步都对应旁边的按钮，跟着走一遍最快，跳过也不影响手记。');

  addIntent('play.controls', '玩法', [
    /按键|键位|快捷键|操作(方式|键)|控制键/,
    /怎么(操作|控制)|control/,
  ], '俯瞰全岛：Esc 空手、滚轮缩放、右键拖动环顾，点左上角切换视角，双击陆地自动引路；第一人称：WASD 走、F 锁定鼠标、Esc 释放。全局还有 P 暂停、Ctrl+S 存档。');

  addIntent('play.esc', '玩法', [
    /esc(是|干嘛|做什么|什么用)|按esc|esc键/,
    /escape键|怎么放下手里的/,
  ], 'Esc 是“放下/退出”：不在面板里时放下材料回到空手；第一人称锁鼠标时先释放鼠标；开着的教程或对话框会先被它关掉。');

  addIntent('play.move', '玩法', [
    /怎么(走|走动|移动|走路)|wasd/,
    /第一人称.*走|怎么到处看看/,
  ], '点“第一人称”进入步行，用 WASD 移动；鼠标停在屏幕边缘转视角，按 F 可以锁定鼠标自由环顾，Esc 释放。回俯瞰全岛还是点“第一人称/俯瞰全岛”按钮。');

  addIntent('play.camera', '玩法', [
    /旋转视角|转动镜头|环顾|怎么转.*(视角|镜头)/,
    /右键.*(转|视角)|镜头.*(转|动)/,
  ], '俯瞰全岛时右键拖动旋转，滚轮拉近拉远；空手状态下左键拖动也能转视角。第一人称靠鼠标环顾，屏幕边缘转头或 F 锁定更顺手。');

  addIntent('play.zoom', '玩法', [
    /怎么缩放|放大(画面|视图|地图)|镜头拉近/,
    /滚轮(干嘛|做什么|有什么用)/,
  ], '滚轮缩放；俯瞰全岛时空手双击陆地就能自动走过去。第一人称里滚轮也能拉近、拉远。');

  addIntent('play.view', '玩法', [
    /第一人称|俯瞰全岛|切换视角|怎么换视角/,
    /视角按钮|view(btn|button)?/,
  ], '点“第一人称/俯瞰全岛”按钮就能切换：俯瞰全岛适合铺生境和看全岛，第一人称适合走近看动物。进木屋会自动进入步行视角，出来后再切回去。');

  addIntent('play.place', '玩法', [
    /点了(地面)?没反应|放不下去|怎么放置/,
    /怎么放.*(材料|东西)|为什么点.*没反应|画不上去/,
  ], '先确认材料筐里已经选中材料，并且不在“空手/收回/扩岛”状态；再点岛上的陆地。点到海面、岛外、已有物体的格子会不生效，多格植物要留出整块空地。');

  addIntent('play.drag', '玩法', [
    /拖动|连片|怎么一次(画|铺|种|放)很多/,
    /按住.*拖|一笔.*画/,
  ], '选中可连续铺的材料后按住左键拖动就能连片，笔刷 1/3/5 格决定一次画多宽；“收回”也能点住拖动。树种、屋舍这类固定大小的材料按整件放，不跟笔刷走。');

  addIntent('play.brush', '玩法', [
    /笔刷|1格|3格|5格|大小怎么调|brush/,
    /那个数字.*(格|笔刷)|怎么铺大面/,
  ], '笔刷有 1、3、5 三档，主要用在“水陆”材料和“收回”上；植物按株/格放，乔木、屋舍等构件按自己的占地整件放，不受笔刷影响。铺大水面用 5 格，修边用 1 格。');

  addIntent('play.cancel', '玩法', [
    /取消(选择|材料)|放下材料|不想建了/,
    /怎么空手|放下手里的|怎么取消当前/,
  ], '点“空手”按钮或按 Esc，就放下当前材料；再点一次当前材料也能取消。撤销只影响已经放下的，空手后点岛面不会再改东西。');

  addIntent('play.undo', '玩法', [
    /撤销|后悔了|退回上一步|撤消|undo/,
    /怎么撤回|撤销.*(按钮|怎么用)/,
  ], '材料筐底部“撤销”会退回上一笔改动，一次拖动算一笔；按钮灰了就是没有可撤的历史了。它会还原材料、植物和扩岛改动，记得别在扩岛后把它当成“取消当前材料”。');

  addIntent('play.clear', '玩法', [
    /怎么收回|收回工具|怎么删除/,
    /怎么拆|移走(材料|植物|构件)|清除(材料|植物|东西)/,
  ], '点“收回”进入移除模式：点一下或拖动移除景物，多格植物和构件整件收回；树下的叠加层要先收灌木/地被，再收底层。再点一次“收回中”退出，被收走的地方会还原成原来的地类。');

  addIntent('play.fixMistake', '玩法', [
    /放错|种错|点错|搞错|弄错/,
    /建错|搭错了|怎么改正/,
  ], '放错了先点“撤销”退回上一笔；已经过了很久就点“收回”删掉指定材料。树下叠加层要先收上层再收底层；收掉后也会还原成原来的地类。别急着重开。');

  addIntent('play.cutTree', '玩法', [
    /砍树|锯树|砍伐|锯掉|砍掉/,
    /怎么把树(砍|锯)了|砍掉.*(树|植物)/,
  ], '岛上没有单独的“砍树”动作；种下的乔木用“收回”整株移除。放错位置先撤销，覆盖不了就先收回，不需要为了建生境到处砍树。');

  addIntent('play.restoreLand', '玩法', [
    /恢复草地|变回草地|怎么恢复原样/,
    /恢复地形|填回去|怎么把水填掉/,
  ], '用“收回”移除景物，它会还原成原来的草甸/底质；想整座岛回到初始状态只能重新开始，会先问你确认。没有单独的“一键复原”按钮。');

  addIntent('play.islandSize', '玩法', [
    /岛(有)?多大|岛屿大小|地图多大/,
    /最多.*(格|大)|活动范围/,
  ], '开局活动范围是 80×80 格，可以用土块沿海岸往海里扩，最大到 150×150；到上限后外侧会出现提示，不能再铺了。岛外面那片海，就是留给扩岛的余地。');

  addIntent('play.expand', '玩法', [
    /扩岛|扩大(岛|小岛|地图)|怎么让岛变大/,
    /填海|怎么扩展|土块.*扩/,
  ], '用“土块”材料，从现在的海岸往海里拖，拖到的地方会变成草地；虚线框是 150×150 上限。只有从现有海岸往外拖才行，直接点空海面不会长地。');

  addIntent('play.expandLimit', '玩法', [
    /扩不了|扩岛.*(失败|上限|不行)/,
    /到.*150|岛.*到顶|为什么不能扩/,
  ], '扩岛最大到 150×150；到上限再拖会提示。若还没到上限却被挡住，通常是因为从虚框外或没有贴着现有海岸拖；换一段海岸再试。');

  addIntent('play.expandCost', '玩法', [
    /扩岛.*(花|需要|代价)|扩岛.*生机/,
    /扩大岛.*(材料|价格)/,
  ], '扩岛用的是“土块”材料，不扣生机值；不过要有对应许可才能从材料筐选它。真正要花生机值的是材料库里的永久许可，不是每次铺地。');

  addIntent('play.save', '玩法', [
    /怎么保存|存档|保存进度|自动保存吗|会自动保存|save/,
    /怎么存|会丢进度吗|^保存$|按哪(里|儿).*保存|保存.*按哪|保存键/,
  ], '改动、收录和天气一般会自动存到本机浏览器，关页面也不会丢；想立刻保存就按 Ctrl+S，或点右上角暂停按钮里的“立即存档”。标题页的“继续探索”会读回本机最新进度。');

  addIntent('play.pause', '玩法', [
    /怎么暂停|暂停(键|游戏|功能)|pause/,
    /按什么.*暂停|停一下.*游戏/,
  ], '按 P 或点右上角的暂停按钮，会暂停时间、访客倒计时和动物活动，并顺手自动存档；按 Esc、“继续探索”或再按 P 恢复。');

  addIntent('play.pauseSave', '玩法', [
    /暂停.*(存档|保存)|存档.*(暂停|快捷键)/,
    /ctrl\+s|ctrl.*s|s键|ctrl.*存档/,
  ], 'Ctrl+S（或 Cmd+S）随时存档；暂停面板会自动存一次，里面还有“立即存档”。暂停时整座岛的时间会停住，继续后访客倒计时才接着走。');

  addIntent('play.resume', '玩法', [
    /继续游戏|继续探索|读档|载入存档/,
    /怎么接着玩|怎么读回|上次的岛/,
  ], '下次打开页面，在标题菜单点“继续探索”就能接着上次的本机存档；如果按钮是灰的或显示“尚无存档”，可能是换了浏览器、清了站点数据，或者还没进过岛。');

  addIntent('play.newGame', '玩法', [
    /重新开始|新游戏|重置(岛屿|游戏)/,
    /清空(岛|存档)|从头再来/,
  ], '木屋“岛务”里的“重新开始”会清空搭建和手记，并先弹确认；标题菜单“新游戏”也会覆盖本机存档。想留个纪念就先用系统截图，别急着点。');

  addIntent('play.titleReturn', '玩法', [
    /回到标题|回主菜单|返回标题/,
    /退出到菜单|怎么回开始|怎么回(到)?标题|回标题/,
  ], '暂停面板里有“存档并回到标题”，会先存一次再刷新页面。回到标题后，点“继续探索”能接着玩；别直接关标签页，虽然大多会自动存，但用按钮更稳。');

  addIntent('play.exit', '玩法', [
    /退出(游戏|网页)?|怎么关(游戏|网页|掉)/,
    /不玩了|关掉浏览器/,
  ], '直接关标签页或浏览器就行，进度会自动存到本机；下次从标题的“继续探索”回来。想确认一下，就先按 Ctrl+S 或打开暂停面板看“已自动存档”。');

  addIntent('play.clock', '玩法', [
    /时间.*(快|慢|加速)|时钟(按钮)?|倍率|快进/,
    /几倍|调时间|时钟.*(怎么|干嘛)/,
  ], '右上角时钟显示游戏内时间，点一下在 ×2、×5、×10、×1 之间循环，既加速昼夜，也加速访客等待和倒计时。它不会改变生境条件，只是让等待过程更快。');

  addIntent('play.waitVisitor', '玩法', [
    /访客.*(多久|什么时候|怎么还不来|等太久)/,
    /等了很久|信封.*(不亮|没亮|什么时候)/,
  ], (ctx) => {
    if (hasVisit(ctx)) return '信封已经亮起，先别等——打开信封看线索，找到发光的动物点中它。';
    if (waitingCount(ctx) > 0) return '住处已经有候选在排队了，点开信封看看，或用右上角时钟切到 ×5、×10 缩短等待。';
    return '住处合格后，来访会随机等一会儿；信封旁有倒计时。点时钟切到 ×5 或 ×10 能缩短等待；如果一直没有候选人，多半是生境还差或已有访客在岛上，先看手记缺什么。';
  });

  addIntent('play.fastForward', '玩法', [
    /跳过(等待|访客)|能不能快进|跳过.*(这段|时间)/,
    /直接.*(结束|到)来访|访客.*跳过/,
  ], '没有“跳过访客”的按钮，但可以点时钟把时间放到 ×10 来缩短等待。访客只会在游戏继续运行时到来：暂停、进木屋或切到后台标签页时，等待会停住或变慢。');

  addIntent('play.waitingPause', '玩法', [
    /开着面板.*(时间|访客)|打开面板.*时间/,
    /挂机|后台.*(计时|访客)|切后台/,
  ], '走到木屋里面、打开弹窗或切到别的标签页时，访客倒计时会停一下；回到岛上继续。材料筐开着不算暂停，时钟倍率也只会让时间跑得更快。');

  addIntent('play.offline', '玩法', [
    /要联网|需要网络|断网|离线.*(玩|能玩)/,
    /internet|wifi|没网.*(能玩|怎么办)/,
  ], '主游戏是本地静态网页，核心玩法不依赖联网；上海观测地图的底图是 OpenStreetMap/OpenFreeMap 在线服务，断网或网络慢时地图会打不开或很慢。建议用本地静态服务器打开。');

  addIntent('play.mobile', '玩法', [
    /手机|平板|移动端|安卓|苹果手机|ios|ipad|触屏/,
    /能玩吗.*手机|手机.*能玩/,
  ], '这个 3D demo 主要按桌面浏览器做，手机和平板可能能打开，但操作、性能和排版都没有单独优化；暂时没有手机版。想在手机上玩，用较新的浏览器并做好卡顿的准备。');

  addIntent('play.multiplayer', '玩法', [
    /联机|多人|和(朋友|别人)一起(玩|搭)/,
    /在线合作|联网游戏|有人一起吗/,
  ], '没有联机和多人功能，也没有账号；这是一座只读你本机存档的单人岛。“访客”是游戏里的动物，不是其他玩家。');

  addIntent('play.goal', '玩法', [
    /主要目标|目标是什么|要做什么/,
    /任务是什么|怎么算完成|通关目标/,
  ], '没有硬性通关目标。左侧“上岛任务”会陪你到前 6 种动物，之后可以继续补手记、看行为、试不同生境。47 种都记录之后，手记会满；暂别的动物补好生境还会回来。');

  addIntent('play.difficulty', '玩法', [
    /难(不难|吗)|难度(大|怎么)|太难了/,
    /容易吗|新手友好/,
  ], '开局先用常见物种练手，越往后的物种条件越多；难点主要是把水面、岸边、灌丛、树荫、屋舍和空间放在一起，而不是记数值。手记会给线索，我的回答也可以随时问。');

  addIntent('play.progress', '玩法', [
    /现在.*(记录|手记|进度)|进度(怎么样|多少)/,
    /记录了多少|我收集了|已经有多少/,
  ], (ctx) => {
    const hosted = hostedCount(ctx);
    const total = totalSpeciesCount(ctx);
    if (hosted == null) return '右上角手记按钮上的数字就是已记录种数；点开手记能看到已记录/未记录筛选和 47 张卡。';
    const extra = hasVisit(ctx) ? '岛上有访客正在等你，点中它还能再加一种。' : '';
    return `现在手记记录了 ${hosted}/${total} 种。${extra}`;
  });

  addIntent('play.firstAnimal', '玩法', [
    /第一种(动物|物种)|先吸引什么|第一个养什么/,
    /初期.*(动物|物种)|最先.*来/,
  ], '刚开始先试中华蟾蜍：在空草地上挖一小片淡水浅水，岸边留草甸，它就可能来当第一位住客。住处合格后等信封亮起，点中发光的它即可。');

  addIntent('play.allAnimals', '玩法', [
    /47种都(要|能)?记录|要收集全部|全部收集/,
    /集齐|图鉴全满|能收集完吗/,
  ], '可以，47 种都有对应的生境线索；但有些物种要等某位“房客”先来（比如大杜鹃会等东方大苇莺）。不用赶，先挑手边容易的，慢慢把生境补全。');

  addIntent('play.keybinding', '玩法', [
    /改键|自定义按键|按键设置|重新绑定/,
    /键位.*改|能改快捷键吗/,
  ], '目前没有改键设置：第一人称固定 WASD、F、Esc，暂停是 P，存档是 Ctrl+S。鼠标操作在俯瞰全岛和第一人称里也能完成。');

  addIntent('play.helpButton', '玩法', [
    /帮助(按钮|在哪)|有说明书吗|怎么找帮助/,
    /帮助文档|help/,
  ], '游戏里的帮助主要在三处：新手教程、左侧上岛任务和我的手记/聊天回答。项目资料和按钮说明在 README 里；你也可以直接问我某个按钮是做什么的。');

  addIntent('play.gameover', '玩法', [
    /游戏结束|失败|会输吗|玩坏|会不会崩/,
    /坏档|存档坏|会丢档吗/,
  ], '没有失败条件；动物暂别也不算 Game Over，手记会保留。真正麻烦的是清掉本机存储或换设备，存档就回不来了；平时用 Ctrl+S 存一下更安心。');

  addIntent('play.firstRunWelcome', '玩法', [
    /欢迎|第一次玩|刚上岛|上岛第一天/,
    /新手欢迎|第一天上岛/,
  ], '欢迎上岛！先挖一小片淡水，岸边留草甸；等信封亮起，找到发光的小动物点一下，就收进手记。有不懂的随时点我头像，或点“新手教程”跟我走一遍。');

  addIntent('play.loadingScreen', '玩法', [
    /左下角.*加载|正在读条|loading/,
    /读条.*(慢|卡住)|一直显示加载/,
  ], '加载层要等 3D 场景、物种资料和观测数据就绪；大文件首次读取会慢一些。地图底图慢是另一回事（在线服务）。如果一直不消失，先确认浏览器允许 WebGL、没有脚本报错，再刷新一次。');

  addIntent('play.saveOverwrite', '玩法', [
    /新游戏.*(旧存档|覆盖)|重新开始.*(后悔|恢复)/,
    /存档.*(恢复|找回)|误删.*存档/,
  ], '新游戏和“重新开始”都会覆盖当前本机存档，游戏里没有回收站；开始前它会弹确认。如果已经确认覆盖，原来的岛和手记就找不回来了，除非你在测试岛导出过备份。');

  addIntent('play.sampleMode', '玩法', [
    /示例岛|看看别人搭的|sample/,
    /样板岛|别人搭的/,
  ], '地址后加 ?sample=1 会直接载入一座示例岛，适合看别人怎么搭；但它和正常存档共用本机存储，可能会替换你现在的岛，用之前先想好。开发者模式还有独立的测试岛（?dev=1）。');

  addIntent('play.devMode', '玩法', [
    /测试岛|dev=1|开发者模式|开发模式/,
    /怎么打开测试|测试岛.*存档/,
  ], '在地址后加 ?dev=1 会打开独立测试岛，存档键和正式岛分开，还会显示建造提示和导出备份。测试岛里的进度不会出现在正式岛手记里，别混着玩。');

  addIntent('play.freshMode', '玩法', [
    /fresh=1|强制.*(新|重开)|跳过开场/,
    /怎么重新载入新岛|fresh/,
  ], '地址后加 ?fresh=1 会跳过开场并新建一座岛，它会用本机正常存档，所以等于覆盖当前进度；只想重新开始的话，用木屋里的“重新开始”更不容易误操作。');

  addIntent('play.openLocal', '玩法', [
    /怎么打开(游戏|网页|文件)|本地打开|file:\/\//,
    /双击index|静态服务器|怎么运行/,
  ], '把整个 demo 文件夹通过本地静态服务器打开最稳；直接双击 index.html 在部分浏览器里可能读不到地图或数据。页面没有登录和后端。');

  addIntent('play.browserSupport', '玩法', [
    /支持.*浏览器|什么浏览器|用chrome|edge|safari|firefox/,
    /浏览器.*(推荐|用哪个)/,
  ], '建议用较新的 Chrome 或 Edge，并允许 WebGL 和本机存储；Safari、Firefox 没有专门测试，可能能跑但不保证。遇到问题先换浏览器排除。');

  addIntent('play.noPlugin', '玩法', [
    /插件|扩展|安装(什么|包)|需要安装吗/,
    /下载什么|客户端|app/,
  ], '不需要安装插件或客户端，打开网页就能玩；数据都在项目文件夹里。真实设备上建议保留完整目录，不要只拖走一个 index.html。');

  addIntent('play.canSkip', '玩法', [
    /能跳过教程|跳过新手|不想看教程/,
    /教程能跳过吗|教程.*关闭/,
  ], '可以，教程面板上有“跳过”，随时能退出；材料筐里也有“新手教程”按钮，想重看再点开。跳过不会扣手记或生机值。');

  addIntent('play.nextStep', '玩法', [
    /下一步(做什么|干什么|干嘛|该干嘛)?|接下来(做什么|干嘛)/,
    /接下来(该|要)?(做什么|干什么|干嘛)|我该(做|干)什么|现在该(做|干)什么/,
    /然后呢|接下来呢/,
  ], (ctx) => nextStepText(ctx), {
    then: '做完这一步就点开手记或信封看看变化；有具体动物名，我还能给你更细的下一条线索。',
  });

  /* ============================================================
   * 三、界面与按钮
   * ============================================================ */

  addIntent('ui.buttonsOverview', '界面', [
    /界面.*(按钮|图标)|都有哪些按钮|按钮(是|干)(什么|嘛)/,
    /ui.*(介绍|说明)|屏幕上.*(东西|按钮)/,
  ], '左上角有访客信箱，第一人称下还有定位小地图；右上角是天气、时钟、暂停、生机值和材料筐；左下角是手记，右下角是我的头像。木屋和完整档案里还有书架、观察档案墙和上海观测地图。');

  addIntent('ui.ecoButton', '界面', [
    /叶子.*(按钮|图标)|生机值.*(按钮|在哪|看)/,
    /右上角.*(叶子|生机值)|eco/,
  ], '右上角的叶子是生机值，点一下还能看明细。新记录物种、新观察行为和成功群居回访会带来生机值，购买许可会扣掉；它不会自己随时间上涨。');

  addIntent('ui.basketButton', '界面', [
    /材料筐(按钮|在哪|怎么开|是干嘛)/,
    /篮子.*按钮|怎么打开材料筐/,
  ], '右上角的篮子按钮展开或收起材料筐。里面从上到下是水陆/植物/构件分类、材料列表、笔刷、收回/撤销/材料库；选中材料后再点岛面放置。');

  addIntent('ui.weatherButton', '界面', [
    /天气按钮|右上角.*天色|怎么换天气/,
    /切换(天气|季节)|天色.*(切换|按钮)/,
  ], '右上角的天气按钮只显示已经解锁的天色，点一下就能切换。新记录动物会点亮它们也出现的其他天色；每种天气里动物的行为会不同。');

  addIntent('ui.weatherLocked', '界面', [
    /为什么只有(一个|初春|和风)|天气(很少|没解锁|不够)/,
    /怎么.*更多天气|天色.*(少|解锁)/,
  ], '开局只有“初春和风”，其余天色要靠记录动物解锁：每种动物会带来它出现过的其他天气。先收几种常见动物，天气栏就会慢慢亮起来。');

  addIntent('ui.weatherList', '界面', [
    /有哪些(天气|季节)|天气(有几种|列表)/,
    /八种天色|所有天气/,
  ], '天气有八种：初春和风、烟雨惊蛰、盛夏浓荫、盛夏阵雨、霜秋晴空、秋雨、凛冬暖阳和暮雪寒林。没解锁的按钮不会显示，解锁后就能切。');

  addIntent('ui.dayNight', '界面', [
    /昼夜|晚上.*(动物|玩)|白天.*黑夜/,
    /天黑|夜晚|夜里.*(动物|能玩)/,
  ], '游戏里一天有昼夜循环，右上角时钟会显示时间；晚上光线变暗，夜行性动物和夜灯相关的行为更明显。点时钟能切换倍率，但不会改变季节。');

  addIntent('ui.visitInbox', '界面', [
    /访客信封|信封按钮|信箱|来信.*(在哪|怎么看)/,
    /右上角信封|左上角信封|visit.*button/,
  ], '左上角的信封是来访信箱：红点亮了就说明有新信，点开能看线索和倒计时，再点一次收起。收信后要回到岛上找发光的动物，别只顾着看信。');

  addIntent('ui.emptyHandBtn', '界面', [
    /空手按钮|那个空手|放下.*按钮/,
    /howto.*empty|空手.*(干嘛|做什么)/,
  ], '“空手”按钮和 Esc 一样：放下当前材料、退出收回/扩岛状态，回到只看不改的状态。空手时点动物能翻手记，点我或小屋能聊天/进屋。');

  addIntent('ui.viewBtn', '界面', [
    /第一人称按钮|俯瞰全岛按钮|视角按钮在哪/,
    /view按钮|切换视角.*按钮/,
  ], '右上方的“第一人称/俯瞰全岛”按钮切换视角。俯瞰全岛看全岛和搭生境，第一人称走动看动物；进木屋时会临时切到步行，出来后可以再切。');

  addIntent('ui.minimap', '界面', [
    /小地图|地图.*(小|瞬移|放大)/,
    /mini ?map|mini地图/,
  ], '第一人称的小地图标着你的位置，点一下返回俯瞰全岛。点左上角切换视角，空手双击陆地自动前往。它不显示动物荧光，找访客要靠岛上发光的身体和信封线索。');

  addIntent('ui.journalBtn', '界面', [
    /手记按钮|岛屿拾迹|怎么打开手记|手记在哪/,
    /左下角.*(手记|书)|journal按钮/,
  ], '左下角的“岛屿拾迹”就是手记，封面上的数字是已记录/47。点开能翻 47 张物种卡，按星级筛选，也有已记录/未记录按钮。');

  addIntent('ui.lyraAvatar', '界面', [
    /头像|点你|怎么(问|找)你/,
    /右下角.*你|lyra头像/,
  ], '点右下角我的头像就能问下一步；我头顶/对话框里的“下一句”可以继续翻。有了未读提示时，点开就会清掉红点。');

  addIntent('ui.tasks', '界面', [
    /上岛任务|左侧任务|任务进度|任务面板/,
    /前6种|任务栏/,
  ], '“上岛任务”会陪你到前 6 种动物，显示当前目标和进度，点按钮可以翻手记或跳到推荐材料。到 6 种后任务面板收起，之后靠手记、信封和我的头像继续探索。');

  addIntent('ui.cabin', '界面', [
    /怎么进(屋|木屋|小屋)|(木屋|小屋).*(怎么进|在哪|里面有什么)|^(木屋|小屋)$/,
    /码头.*(屋|房子)|怎么去小屋|cabin/,
  ], '码头旁的小屋是我的据点，点场景里的木屋就能进去。那里有讲解设置、岛务页、书架和墙上的上海观测地图。');

  addIntent('ui.cabinTabs', '界面', [
    /讲解.*岛务|岛务.*讲解|讲解模式/,
    /木屋.*(页签|标签|功能)|小屋.*(页签|标签)/,
  ], '木屋分“讲解”和“岛务”两个页签：讲解页调讲解模式、提示强度和收录提醒；岛务页看岛屿大小、在岛客人和手记进度，还有示例岛、重新开始等操作。');

  addIntent('ui.mode', '界面', [
    /讲解模式|详细.*简短.*安静/,
    /让lyra少说|安静模式|话太多/,
  ], '“讲解模式”分详细、简短、安静，决定我平时主动说多少；安静时非紧急提示会收进未读点，不会完全消失。来访和离开消息仍会留在信封里。');

  addIntent('ui.hintStrength', '界面', [
    /提示强度|方向.*多说|多说一点/,
    /提示(太|不够)细|提示怎么调/,
  ], '“提示强度”在“方向”和“多说一点”之间切换：方向只给关键动作，多说一点会补上它喜欢的大类生境。它不会改成给具体树种名或报分数。');

  addIntent('ui.announce', '界面', [
    /收录.*提醒|收录成功提醒|弹出.*收录/,
    /提醒卡|announce.*guest/,
  ], '“收录成功提醒”会在我收进新动物时弹左下角提醒卡，点“看看”能直接翻它的手记；关掉后仍会记录，只是不弹卡。');

  addIntent('ui.cabinLog', '界面', [
    /她的小注|小屋日志|cabin ?log/,
    /木屋.*记录|岛务.*记录/,
  ], '岛务页的“她的小注”会列出最近的手记变化、行为和暂别消息；最近 8 条左右按时间排在上面，合上木屋也不会丢。');

  addIntent('ui.room', '界面', [
    /走进木屋|室内|木屋里面|怎么进屋内/,
    /进屋怎么走|木屋里能(做|干)什么/,
  ], '点木屋面板的“走进木屋”进入室内，WASD 走动，点书架翻观察档案墙，点墙上的地图看上海观测地图，走到门口就能出来。');

  addIntent('ui.leaveRoom', '界面', [
    /怎么出(木屋|屋|房间)|木屋.*出去/,
    /困在屋|出门|怎么离开木屋/,
  ], '走到木屋门口就会自动出去；在屋里不用找按钮。出去后视角会回到进门前的位置，动物的活动时间也会恢复。');

  addIntent('ui.guidePanel', '界面', [
    /建造提示|推荐目标|测试岛.*提示/,
    /guide.*panel|顶部.*提示面板/,
  ], '“建造提示”和“推荐目标”是 ?dev=1 测试岛里的工具栏：可选目标物种、看手记进度和下一步提示。正式岛不显示它，靠手记、任务和我的头像；测试岛有独立存档。');

  addIntent('ui.pauseButton', '界面', [
    /暂停按钮|两根竖线|双竖线/,
    /右上角.*暂停|pause ?button/,
  ], '右上角的双竖线按钮（或按 P）打开暂停面板：继续、立即存档、存档并回到标题。面板里还显示手记、此刻在岛、天色和上次存档时间。');

  addIntent('ui.titleMenu', '界面', [
    /标题页|开始菜单|主菜单/,
    /继续探索|新游戏.*按钮|存档摘要/,
  ], '标题页有“继续探索”“新游戏”和本机存档摘要：继续探索读上次进度，新游戏会覆盖当前存档并先确认。开场地球/标题动画可以点一下进入；?fresh=1 或 ?sample=1 会跳过开场。');

  addIntent('ui.weatherCurrent', '界面', [
    /现在是(初春和风|烟雨惊蛰|盛夏浓荫|盛夏阵雨|霜秋晴空|秋雨|凛冬暖阳|暮雪寒林)/,
    /现在.*(天气|天色|季节)|当前.*(天气|天色)/,
    /^(初春和风|烟雨惊蛰|盛夏浓荫|盛夏阵雨|霜秋晴空|秋雨|凛冬暖阳|暮雪寒林)$/,
    /(秋雨|初春和风|烟雨惊蛰).*(是什么天气|是啥天气)/,
  ], (ctx, info) => {
    const compact = info && info.compact ? info.compact : '';
    let season = ctx && ctx.season ? weatherDisplayName(ctx.season) : '';
    if (!season) {
      const names = ['初春和风', '烟雨惊蛰', '盛夏浓荫', '盛夏阵雨', '霜秋晴空', '秋雨', '凛冬暖阳', '暮雪寒林'];
      for (const name of names) {
        if (compact.includes(name)) { season = name; break; }
      }
      if (!season) {
        for (const key of ['春晴', '春雨', '夏晴', '夏雨', '秋晴', '冬晴', '冬雪']) {
          if (compact.includes(key)) { season = weatherDisplayName(key); break; }
        }
      }
    }
    const light = ctx && ctx.night != null ? (ctx.night ? '现在是夜里' : '现在有日光') : '';
    if (season) return `现在是“${season}”${light ? '，' + light : ''}。点右上角天气按钮可以在已解锁的天色间切换；新记录动物还会点亮更多。`;
    return '现在具体是什么天色，看右上角天气按钮和时钟最准。点亮的天气可以切换，新记录动物会解锁它们出现过的其他天色。';
  });

  addIntent('ui.timeNow', '界面', [
    /现在几点|游戏时间|现在.*(白天|晚上|夜里)/,
    /今天.*(白天|晚上)|时间显示/,
  ], (ctx) => {
    const parts = [];
    if (ctx && ctx.clockLabel) parts.push(`游戏内时间是 ${ctx.clockLabel}`);
    if (ctx && ctx.night != null) parts.push(ctx.night ? '现在是夜晚' : '现在有日光');
    if (ctx && ctx.season) parts.push(`天色是 ${weatherDisplayName(ctx.season)}`);
    if (ctx && ctx.timeRate) parts.push(`时间倍率 ×${ctx.timeRate}`);
    if (parts.length) return parts.join('，') + '。看右上角时钟可以切换倍率。';
    return '看右上角时钟：它显示游戏内时间，点一下切换倍率。现实中的时间我这边看不到，也不会联网查。';
  });

  /* ============================================================
   * 四、材料、植物与构件
   * ============================================================ */

  addIntent('build.materialKinds', '材料', [
    /材料(有|分)(哪些|几类)|材料筐.*(东西|分类)/,
    /有哪些(材料|东西)|材料都(是|有)(什么|啥)/,
  ], '材料分三类：水陆（淡水、溪流、潮汐水、泥岸、潮间泥滩、岩岸、土块）、植物（36 种，按乔木/灌木/花草/挺水等分组）、构件（老树、枯木、落叶、石堆、屋宇、墙缝、夜灯）。');

  addIntent('build.plants', '植物', [
    /植物(有|分)(哪些|几类|几种)|36种植物/,
    /有哪些植物|植物列表|植物.*大全/,
  ], '植物共 36 种，按功能分乔木、灌木、花草、挺水植物、盐沼植物、水生植物、地被和攀援藤本；材料筐只显示已购许可的品种，卡片上写功能和常见来客。');

  addIntent('build.plantBadge', '植物', [
    /植物8|植物\s*8|数字8.*植物/,
    /为什么.*植物.*8|植物.*(数量|几种)/,
  ], (ctx) => {
    const permits = ctx && ctx.permits;
    let count = null;
    if (permits && typeof permits === 'object') {
      try {
        const source = Array.isArray(permits) ? permits : (typeof permits.has === 'function' ? Array.from(permits) : Object.keys(permits));
        const plantCodes = source.filter(code => /^E\d{2}$/.test(String(code)));
        count = plantCodes.length;
      } catch (_) { count = null; }
    }
    if (count != null) return `材料筐上的“植物 ${count}”是已获许可的植物种数，不是全部：开局大约 8 种，库里有 36 种。买新许可后数字会变大。`;
    return '材料筐上的“植物 N”是已获许可的植物种数，不是全部：开局是 8 种，库里有 36 种。买新许可后数字会变大。';
  });

  addIntent('build.plantHow', '植物', [
    /怎么种(植物|树|花|草)|树怎么(种|放)/,
    /花草.*怎么种|种植物.*(位置|条件)/,
  ], '打开材料筐选植物，再点草地、水面或墙面的合适位置。乔木、灌木、花草、挺水、水生和地被都要落在能站住的地方，且不能叠在同一层；多格植物要留够空地。');

  addIntent('build.layers', '植物', [
    /多层|叠种|树下.*种|耐阴/,
    /一层.*几|树冠.*灌木|树下.*叠/,
  ], '每格最多三层：底层是树/树冠，中间层是耐阴灌木，上层是落叶或地被；每层一格只能放一个。灌木也能单独成丛；收回时要先收上层，再收底层。');

  addIntent('build.plantRoles', '植物', [
    /植物.*(用途|作用|功能)|种树.*(干嘛|有什么用)/,
    /为什么要种(树|灌木|花|草)|植物只是装饰吗/,
  ], '植物是生境的结构：乔木给树荫和筑巢处，灌木给浆果和隐蔽，花草招虫传粉，挺水植物给水鸟巢材，水生植物护幼体，地被保湿润，藤本遮墙面。不同动物看的是这些功能，不考你植物名字。');

  addIntent('build.structures', '材料', [
    /构件(有|分)(哪些|几种)|构件.*(用途|作用)/,
    /老树.*枯木.*石堆|结构件|构件列表/,
  ], '构件有老树/树洞、枯木、落叶层、石堆、屋宇、墙缝和夜灯。它们提供藏身处、巢位、晒背点和夜间的食物来源；有的开局就有，其余在材料库买许可。');

  addIntent('build.oldTree', '材料', [
    /老树|树洞/,
    /老树.*(怎么用|干嘛|作用)/,
  ], '老树/树洞是树洞巢和攀爬的关键构件，放在林子里，不必每棵都带洞；缺它时某些洞巢动物和攀爬类不会来。');

  addIntent('build.deadwood', '材料', [
    /枯木|倒木/,
    /枯木.*(怎么用|干嘛|作用)/,
  ], '枯木/倒木不是废物，是昆虫、啄木鸟和蛇类的落脚处；放在林下或林缘，别横跨溪流，枯木和石堆还能给地面动物藏身。');

  addIntent('build.leaf', '材料', [
    /落叶层|落叶/,
    /落叶.*(怎么用|干嘛|作用)|落叶.*堆/,
  ], '落叶层能保湿、养蚯蚓和昆虫，林下鸟类与爬行类也喜欢；放在林下或灌丛下成片保留，不要扫光，还能叠在树下或灌木下。');

  addIntent('build.stone', '材料', [
    /石堆|石头/,
    /石堆.*(怎么用|干嘛|作用)|石堆怎么放/,
  ], '石堆给小型动物晒背、躲避和越冬，和草甸相邻更受欢迎；放在陆地上，别推进水里，多堆几处比孤零零一块好。');

  addIntent('build.house', '材料', [
    /屋宇|房子|屋舍/,
    /屋宇.*(怎么用|干嘛|作用)|屋檐/,
  ], '屋宇提供屋檐和墙缝，家燕、壁虎等喜欢靠近屋舍；有些怕扰的动物又希望屋舍离远点。看线索里的距离，别把屋舍放在它需要的安静生境正中间。');

  addIntent('build.wall', '材料', [
    /墙缝|墙面|岩缝/,
    /墙缝.*(怎么用|干嘛|作用)|墙怎么放/,
  ], '墙缝/岩缝给壁虎、爬行类和昆虫藏身；屋宇和岩岸都能提供墙面或石壁，配上夜灯更容易吸引守灯捕虫的壁虎。');

  addIntent('build.lamp', '材料', [
    /夜灯|灯.*(怎么用|作用)|夜间灯光/,
    /灯.*(壁虎|小虫)|灯光.*生境/,
  ], '夜灯晚上招来小虫，壁虎会守在灯旁等晚餐；灯别直射水面或林子深处，某些喜静动物会避开灯光。把它放在墙边或屋檐附近更合适。');

  addIntent('build.fresh', '生境', [
    /淡水浅水|浅水|淡水.*(挖|怎么)/,
    /挖塘|挖.*水|浅塘/,
  ], '淡水浅水是两栖类、水鸟和昆虫的主要水面：在空草地上挖一小片浅水，岸线曲折一点，留些草甸和泥岸；5 格笔刷适合挖大面，1 格修边。');

  addIntent('build.mud', '生境', [
    /泥岸|湿泥/,
    /泥岸.*(怎么|作用)|泥岸怎么铺/,
  ], '泥岸是淡水与陆地的湿泥过渡带，常贴着浅水铺，岸线要曲折、留一段能上岸的缓坡；两栖类、涉禽和许多水边动物都看这一条边。');

  addIntent('build.mudflat', '生境', [
    /潮间泥滩|泥滩/,
    /潮滩.*(怎么|作用)|泥滩怎么铺/,
  ], '潮间泥滩贴着潮汐水，是鸻鹬类觅食和停歇的地方；保留光滩，不必全种满盐沼植物，沿海岸铺一条可见的泥滩更有效。');

  addIntent('build.tidal', '生境', [
    /潮汐水|潮沟/,
    /潮汐.*(怎么挖|作用)|海水.*引/,
  ], '潮汐水要和外面的海连通，不能挖成内陆死水；它适合配潮间泥滩、盐沼植物和岩岸。沿着海岸挖更自然，保留与大海相通的水道。');

  addIntent('build.stream', '生境', [
    /溪流|小溪/,
    /溪流.*(怎么开|作用)|开.*小溪/,
  ], '溪流是一条连通的窄水带，从林地引到下游水面；两岸配石头、落叶和草甸，能给水边鸟类、两栖类和爬行类更多层次。');

  addIntent('build.aquatic', '植物', [
    /水生植物|浮叶|沉水/,
    /种.*水生|水草.*怎么/,
  ], '水生植物在植物架里，买许可后种在淡水面上；先有淡水，再留点开阔水面，别全铺满。它们给幼体藏身，也能招来取食的鸟。');

  addIntent('build.reed', '植物', [
    /挺水植物|芦苇|香蒲|菖蒲|千屈菜/,
    /水边.*(草|植物)|挺水.*怎么种/,
  ], '挺水植物贴着淡水或潮水边缘种，给水鸟巢材、庇护和取食；水陆交界留出浅水与泥岸，比只种一片草更有效。');

  addIntent('build.rock', '生境', [
    /岩岸|石壁|岩壁/,
    /岩岸.*(怎么用|作用)|岩石.*海边/,
  ], '岩岸是贴着潮水的石壁和石缝，给爬行类、涉禽提供晒背和藏身；放在水陆交界，再留点干湿过渡。石堆是陆上的另一类，两者不要混淆。');

  addIntent('build.bare', '生境', [
    /土块|裸土|裸地/,
    /土块.*(怎么用|干嘛|扩岛)/,
  ], '土块是填海扩岛和平整地面的基础，也能铺成裸土；从海岸往海里拖才能长出新陆地。需要裸土生境的动物也会看它，但别把整座岛都铺成裸地。');

  addIntent('build.forest', '生境', [
    /乔木|树荫|阔叶林|混交林|针叶/,
    /种树.*(作用|怎么)|树冠.*(怎么|作用)/,
  ], '乔木是生境的林冠层，提供树荫、筑巢和昆虫；阔叶林和混交林都算树林大类，多种几排连成片，林缘留出灌丛和草甸，比零散单株更受欢迎。');

  addIntent('build.bamboo', '生境', [
    /竹林|竹子|毛竹/,
    /竹林.*(怎么种|作用)/,
  ], '竹林是独立的生境大类，给鸟兽藏身、避风和停栖；它也算树林一类的遮挡，但不会自动替代阔叶林或混交林。');

  addIntent('build.grass', '生境', [
    /草甸|草地|草坪|种.*草/,
    /草地.*(怎么|作用)|草甸.*怎么/,
  ], '草甸是很多动物的觅食地和通道，和灌丛、树林、水边相接最有用；草甸可以用草地/草丛类植物铺出来，别只留成一条细线。');

  addIntent('build.flower', '生境', [
    /花草地|花草|蜜源|花丛/,
    /开花.*植物|招虫.*植物/,
  ], '花草地和花草类植物能招来昆虫，也是很多鸟类的觅食地；和草甸、灌丛相接会更有层次，别只孤零零摆一小丛。');

  addIntent('build.shrub', '生境', [
    /灌木|灌丛|浆果/,
    /灌木.*(怎么种|作用)|灌丛.*(怎么|作用)/,
  ], '灌木/灌丛给小型动物隐蔽、浆果和筑巢材料；可以单独成丛，也可以把耐阴的灌木叠在树下。林缘、草甸边和石堆旁的灌丛最常用。');

  addIntent('build.farm', '生境', [
    /农田|水田|旱田|田埂|稻田/,
    /种.*庄稼|农业.*生境/,
  ], '农田分水田和旱地，能给部分鸟兽提供谷物和觅食地；少用农药、留田埂草带对真实农田也更友好。游戏里在材料库买许可后，用相应植物铺出来。');

  addIntent('build.saltmarsh', '生境', [
    /盐沼|碱蓬/,
    /盐沼植物.*(怎么用|作用)/,
  ], '盐沼植物贴着潮间带种，是滨海湿地的特色层；和潮间泥滩、潮汐水相邻更合适，别把它搬到普通草地中间。');

  addIntent('build.groundcover', '生境', [
    /地被|苔藓|蕨类/,
    /地被植物.*(怎么用|作用)/,
  ], '地被植物铺在林下、石面或树下，能保湿、护土，也给昆虫和小动物藏身；它属于最低一层，种在树荫或灌丛附近最自然。');

  addIntent('build.vine', '生境', [
    /藤本|攀援|墙面植物/,
    /藤蔓.*(怎么用|作用)|攀援植物怎么种/,
  ], '攀援植物贴墙或屋檐生长，给墙面加一层遮蔽和湿度；它和墙缝、夜灯配合，能为爬行类和小型鸟提供更多藏身角落。');

  addIntent('build.edge', '生境', [
    /相邻|贴边|边缘|相接/,
    /两种.*(挨着|连着)|怎么让.*贴边/,
  ], '线索里说“相接/边缘”时，就是让两种地类挨着：比如浅水贴着泥岸，草甸挨着灌丛或树荫。可以用“收回”修掉中间隔着的材料，让边靠上。');

  addIntent('build.patch', '生境', [
    /连成片|连片|成片|成规模/,
    /为什么.*连片|一块.*大片/,
  ], '不少动物喜欢一整片连着的生境：水面、草甸、灌丛和树荫尽量连成面，别撒成零碎小点；边缘相接也很重要。看手记里是“连片”还是“相邻”的提示。');

  addIntent('build.balance', '生境', [
    /生境.*(均衡|平衡|搭配)|只种一种/,
    /堆.*一种材料|为什么.*不来.*生境/,
  ], '不要只堆一种材料。动物通常同时看水面、植被、隐蔽、空间和人工干扰几件事；手记会用“喜欢”和“还缺”告诉你短板，先补最短那块。');

  addIntent('build.tooMuch', '生境', [
    /太热闹|超出|太多.*(草|树|水)/,
    /为什么.*太多|生境.*太多/,
  ], '有的动物喜欢安静，范围太大会让它觉得太热闹；这时用“收回”减少那片生境，一般先从核心地类减，别一下子全收掉。');

  addIntent('build.humanDistance', '生境', [
    /屋舍.*(太近|距离|远)|夜灯.*(太近|距离)/,
    /人工.*干扰|房子.*动物/,
  ], '有些动物喜静，屋舍和夜灯离它的生境太近会不来；也有少量物种反而喜欢靠近屋舍和夜灯（比如家燕、壁虎）。看手记的“它喜欢”，或用收回把屋舍挪远一点。');

  addIntent('build.space', '生境', [
    /空间|太挤|离其他动物|落脚点/,
    /需要.*(空地|距离)|为什么.*没地方/,
  ], '有些动物挑落脚点时要离其他动物远一点，或者要一块不被占用的空地；如果生境都对却还是没候选，给它留出安静角落，再删一部分太挤的构件。');

  addIntent('build.license', '材料', [
    /许可(是|有)(什么|啥)|永久许可/,
    /许可.*(怎么|干嘛|作用)|买许可.*(什么|干嘛)/,
  ], '材料库里用生机值购买的是摆放/种植许可：付一次，之后这种材料不限量放。已购卡片会盖章；没买的不会出现在材料筐里，许可不是消耗品。');

  addIntent('build.licenseHow', '材料', [
    /怎么买许可|材料库在哪|怎么打开材料库|材料库.*(买|购买)/,
    /怎么解锁(材料|植物)|许可.*(买|购买|解锁)/,
    /怎么(买|购买|获得|得到|拿).*(材料|植物|构件|许可)|许可.*(怎么|如何)(获得|得到|买)/,
  ], '打开材料筐，点底部“材料库”；在卡片上点购买，用生机值换永久许可。不够时看还差多少，新记录、新行为、成功群居回访都能赚生机值。');

  addIntent('build.licenseFirst', '材料', [
    /先买什么|买什么好|优先.*(买|许可)/,
    /许可能买.*哪些|前期.*材料库/,
  ], '前期先补能让生境完整的材料，别只追稀有植物。优先买你当前目标物种缺的那类材料：水面、岸线、灌木、构件里哪个缺就先买哪个；材料库能按类别筛选。');

  addIntent('build.licenseWeather', '材料', [
    /许可.*(按动物|跟着动物)|买了.*要再买吗/,
    /许可.*(会过期|重复)|材料.*(重新买)/,
  ], '许可是每样材料各自的永久购买权，不会过期，也不用重复买；它不是按动物解锁的批次。天气和物种才是靠新记录解锁的，已购许可保存在本机存档里。');

  addIntent('build.licenseNoMaterial', '材料', [
    /材料筐.*(没有|找不到).*(材料|植物)/,
    /为什么.*材料.*(不显示|没有)|未购买.*材料/,
  ], '材料筐只显示你已经买过许可的材料；没买的在材料库卡片里，买了才会出现。如果某个材料不在筐里，先去材料库买它的永久许可，再回来找。');

  addIntent('build.noPlantName', '植物', [
    /为什么.*(不|没).*(说|用|给).*(具体|树种|树名|植物名)/,
    /具体.*(树种|植物名).*(是什么|告诉我)/,
    /为什么只.*(大类|乔木|灌木).*(不说|不告诉)/,
  ], '岛上的线索只说到乔木、灌木、花草、挺水植物这些大类，不点到具体植物名；材料库图鉴里会显示每种植物自己的名字和用途。这样你练的是“给谁留什么生境”，不是背一份配方。');

  addIntent('build.plantNameQuestion', '植物', [
    new RegExp(PLANT_NAMES.join('|')),
    /具体树名|什么树种|这种树是什么/,
  ], (ctx, info) => {
    const query = info && info.compact ? info.compact : '';
    const categories = [];
    for (const name of PLANT_NAMES) {
      if (query.includes(name)) {
        const category = PLANT_REPLACEMENTS[name];
        if (category && !categories.includes(category)) categories.push(category);
      }
    }
    const cat = categories.length ? `它们在材料库里按${categories.join('、')}来用` : '它在材料库里按植物大类来用';
    return `具体品种名不在生境线索里出现：${cat}。种的时候先打开材料筐→植物，找到对应类别，再点合适的草地、水面或墙面；搭生境时看大类就够了。`;
  });

  addIntent('build.unknownTree', '植物', [
    /这是什么树|那是什么树|树名字|怎么认树/,
    /认植物|植物识别|花草识别/,
  ], '我这边不细讲具体树种，只看它属于乔木、灌木、花草、挺水植物等哪一类。材料库的卡片会写名字和用途；生境线索用大类，你能更专注在“给谁留什么地方”。');

  /* ============================================================
   * 五、生机值
   * ============================================================ */

  addIntent('eco.what', '生机值', [
    /生机值(是|有)(什么|啥)|生机值.*(意思|作用)/,
    /叶子.*(是什么|代表什么)/,
  ], '生机值是岛上的“观察积分”：记录新物种、看到新行为、成功群居回访会获得；购买材料许可会消耗。右上角叶子显示当前可用值。');

  addIntent('eco.earn', '生机值', [
    /生机值.*(怎么|如何)(赚|得|拿|增加|获得)/,
    /怎么(赚|赚取|获得).*生机/,
    /点数.*(怎么|如何)(涨|加|增加)/,
  ], '拿生机值的办法：新记录物种、新观察行为、成功群居回访；重复看同一种或同一行为不会再给。点右上角叶子能看当前明细。', {
    why: '因为这是观察积分，重复看旧内容不算新发现；真正的新物种、新行为和成功的群居回访才会加分。',
  });

  addIntent('eco.whyNot', '生机值', [
    /为什么.*(生机值|点数|积分).*(不涨|不变|没加|没涨)/,
    /(生机值|点数|积分).*(不涨|不变|减少|没有增加)/,
    /生机值.*(怎么|为什么).*少了/,
  ], '点数不涨通常是这几种：这种动物/行为已经记录过、回访没有带来新同伴、或者你只是在重看旧内容；买许可会扣分所以数字还会变少。点叶子看明细最快。');

  addIntent('eco.spend', '生机值', [
    /生机值.*(用途|用来|能干嘛|花在哪)/,
    /买许可.*(生机值|点数)吗|生机值.*(值得|怎么花)/,
  ], '生机值主要花在材料库的永久许可上：付一次，这种材料以后不限量放；已购许可不会重复收费。它不直接决定动物来不来，动物只看生境。');

  addIntent('eco.formula', '生机值', [
    /生机值.*(怎么算|规则|明细)/,
    /点叶子.*(明细|算)|生机值.*怎么来的/,
  ], '具体规则是：新记录物种、新观察行为、成功群居回访都会给分，买许可会扣分；手上显示的是还没花掉的余额。点右上角叶子会列出你当前的明细。');

  addIntent('eco.zero', '生机值', [
    /生机值.*零|没有生机值|点数.*0/,
    /一开始.*(没有|0).*生机值|买不起.*许可/,
  ], '0 也能玩：先靠已有的材料和初始工具搭生境，记录第一位动物后就会开始有生机值。需要买许可时，材料库会告诉你差多少。');

  addIntent('eco.lost', '生机值', [
    /点数.*少|生机值.*扣|买了.*生机值.*少/,
    /为什么.*生机值.*减|花掉了.*生机值/,
  ], '买材料许可会扣生机值，所以余额会少；已经记录的物种不会被扣。点叶子能看到明细，材料库会显示已花掉的许可数。');

  addIntent('eco.max', '生机值', [
    /生机值.*(上限|够用|不够用)/,
    /点数.*存.*上限|分数.*会满吗/,
  ], '没有固定的上限，但点数要花在许可上；前期的初始材料足够起步，记录常见物种、观察行为就能滚起来。别急着买最贵的，先补当前目标缺的那类材料。');

  /* ============================================================
   * 六、动物与来访
   * ============================================================ */

  addIntent('animals.list', '动物', [
    /47种(动物|物种)|四十七种(动物|物种)/,
    /有哪些动物|动物(列表|名单|大全)|都有什么动物/,
    /这个游戏(里)?有(哪些|什么)动物/,
  ], '47 种分四类：哺乳类 4 种（东北刺猬、黄鼬、狗獾、华南兔），两栖类 2 种（中华蟾蜍、无斑雨蛙），鸟类 21 种、爬行类 20 种。完整的名字和线索都在手记的 47 张卡里。');

  addIntent('animals.mammals', '动物', [
    /哺乳(动物|类)(有|是)?(哪些|什么|几种)/,
    /有哪些哺乳(动物|类)|兽类.*(哪些|什么)/,
  ], '哺乳类只有 4 种：东北刺猬、黄鼬、狗獾、华南兔。它们多在林缘/田舍一带活动，喜欢灌丛、草地、落叶和农田这类地方。');

  addIntent('animals.birds', '动物', [
    /鸟类(有|是)?(哪些|什么|几种)/,
    /有哪些鸟|小鸟.*(哪些|什么)/,
  ], '鸟类 21 种，有黑尾塍鹬、红颈滨鹬、黑腹滨鹬这样的水鸟，也有大斑啄木鸟、黑枕黄鹂、灰喜鹊、大山雀、白头鹎、乌鸫这些林鸟。完整名单在手记和档案墙里。');

  addIntent('animals.reptiles', '动物', [
    /爬行(动物|类)(有|是)?(哪些|什么|几种)/,
    /有哪些爬行动物|蛇和壁虎.*(哪些|多少)/,
  ], '爬行类 20 种，壁虎、石龙子、滑蜥、草蜥和多种蛇都在里面；它们看起来不起眼，却和墙缝、石堆、水边与林地关系很大。');

  addIntent('animals.amphibians', '动物', [
    /两栖(动物|类)(有|是)?(哪些|什么|几种)/,
    /有哪些两栖(动物|类)|青蛙.*(哪些|几种)/,
  ], '两栖类只有 2 种：中华蟾蜍和无斑雨蛙。它们都需要浅水和湿岸，水边环境对它们特别重要。');

  addIntent('animals.birdShort', '动物', [
    /林鸟(简称|有哪些|有哪些鸟)/,
    /鸟.*(简称|别名|俗名)|白头翁.*布谷/,
  ], '鸟的简称我也认：白头翁是白头鹎，布谷鸟可能是大杜鹃或四声杜鹃，啄木鸟指大斑啄木鸟，苇莺指东方大苇莺。拿不准时我会把候选一起告诉你。');

  addIntent('animals.noPets', '动物', [
    /有(猫|狗|麻雀|白鹭|松鼠|熊猫|老虎|鲸|海豚)吗/,
    /为什么没有(猫|狗|麻雀|白鹭|松鼠|熊猫|老虎)/,
    /能.*(猫|狗).*(收录|出现)|家猫|家犬/,
  ], '岛上的 47 种来自上海市重点保护野生动物名录，家猫、家犬、麻雀、白鹭这种名单外动物不会出现在手记里；想看某一种，可以先看它是不是名录里的 47 种。');

  addIntent('animals.noFish', '动物', [
    /有鱼吗|有鱼(类)?吗|怎么没有鱼/,
    /有昆虫吗|有虫子吗|为什么不收录(鱼|昆虫)/,
  ], '47 种名录里没有单列鱼和昆虫，但它们是食物网的一环：夜灯会招来小虫，水边和泥岸也有不少无脊椎动物。不能单独“收录”它们。');

  addIntent('animals.groupInfo', '动物', [
    /动物(分|有)(哪几|几)类|类群(有|分)(哪些|几种)/,
    /按什么分类|动物分类/,
  ], '类群按哺乳类、鸟类、爬行类、两栖类分；没有单独列鱼和昆虫，但水里的小动物和夜灯招来的昆虫是很多物种的食物。');

  addIntent('animals.howAttract', '动物', [
    /怎么(让|吸引|邀请|招来).*(动物|访客|它们)来/,
    /怎么(才能)?(吸引|招来)(动物|访客)|如何(吸引|招来)(动物|访客)/,
    /怎么(吸引|招来|邀请).*(鸟|小鸟)|怎么让.*(鸟|小动物).*来/,
    /怎么触发.*(动物|来访|剧情)|触发.*(动物|来访)|动物怎么(才)?会来|怎么才能有动物/,
  ], '打开手记，挑一种还没记录的动物，看它的“它喜欢”和“还缺什么”；照着搭水面、草甸、灌丛、树荫、石堆或屋舍等。住处满足后会进入候选，等信封亮起就去点它。');

  addIntent('animals.visitHow', '动物', [
    /怎么收录|怎么收入手记|怎么把动物(收|记)进来/,
    /动物.*(怎么收|怎么记)|怎样记录动物|如何(记录|收录).*(动物|物种)|怎么记录.*动物/,
    /怎么让.*(动物|它).*入住|让动物入住/,
    /动物.*(怎么|如何).*(来访|来)|动物.*怎么才能来/,
  ], '住处合格→信封亮起→在岛上找到发光的动物→点中它，就收入手记；没点中它会在倒计时后离开，下次还有机会。');

  addIntent('animals.visitFind', '动物', [
    /来访.*(去哪|在哪|怎么找)|怎么找到.*(访客|来访|发光|动物|它)/,
    /找不到.*(动物|访客|发光的)|去哪里找.*访客/,
  ], '先看信封的线索，它会在某个方向的某类生境附近；开第一人称更清楚，也可以点小地图回到俯瞰全岛看看方位。倒计时快到了就先记下它常待的生境，下次来信先去那里找。');

  addIntent('animals.visitTime', '动物', [
    /来访.*(时间|倒计时|多久走)/,
    /访客.*(多久|消失|走掉)|倒计时/,
  ], '信封旁会出现倒计时，剩余不多时尽早去找；超时会离开。切到木屋或别处时计时会停，回到岛上继续。');

  addIntent('animals.visitMissed', '动物', [
    /访客.*(走了|跑了|没点到)|没点(中|到).*(访客|动物)?|没来得及.*(点|收)/,
    /错过.*(访客|来访|动物)|动物.*(离开|走了).*怎么办/,
  ], '没点中就让它先走了，不算失败。住处还在，它会再被抽中；等下一次信封亮起。想快一点就点时钟×10，或者先补别的生境。');

  addIntent('animals.visitQueue', '动物', [
    /一次(能)?来几个|两次能来.*吗/,
    /访客.*(排队|同时)|几个(动物|访客).*同时/,
  ], '同一时间只有一位访客在等你；信封里会排队，但一次只来一个。先把眼前这位收下，再等下一封。');

  addIntent('animals.revisit', '动物', [
    /回访|还会再来吗/,
    /动物.*(再来看|再来玩|回来.*住)/,
  ], '记录过的动物也会被再次抽中，回来时信封会写“回来了”或“带着同伴”；点中即可恢复/增员。想提高回访，先让它原来喜欢的地方保持合适。');

  addIntent('animals.social', '动物', [
    /成群|族群|一起.*(结群|群居)/,
    /哪些动物.*(成群|结群)|同伴/,
  ], '黑尾塍鹬、红颈滨鹬、黑腹滨鹬、灰喜鹊、家燕、金腰燕、白头鹎和八哥会成群。它们第一次来时是一小群；住处一直合适，等它们带同伴回访，点中后群体会更热闹。');

  addIntent('animals.groupHow', '动物', [
    /怎么.*(族群里|成群|添同伴|增加同伴)/,
    /族群.*(怎么|增加|变大)|怎么.*(增加|壮大).*族群/,
  ], '会结群的物种，在手记里会有族群数；生境保持稳定合适，等它再次来访并点中，就能添同伴。不是所有物种都结群，具体看手记里的“族群”。');

  addIntent('animals.behavior', '动物', [
    /动物(的)?行为|有哪些行为/,
    /动物.*(会做|做什么)(动作|行为)|行为观察/,
  ], '动物住下后会在不同天气、昼夜做不同动作，比如求偶、筑巢、觅食、晒太阳；看到没见过的行为我会提示你，手记里会记下来并给生机值。');

  addIntent('animals.behaviorHow', '动物', [
    /怎么观察行为|行为.*(怎么|如何)(看|记)/,
    /行为.*记录|新行为.*(发现|看到)/,
  ], '空手时点已在岛上的动物，能翻手记；如果它此刻做着新行为，游戏会自动记下。不同季节和昼夜有不同行为，天气变化时多出来走走。');

  addIntent('animals.behaviorValue', '动物', [
    /行为.*(有什么用|好处|生机)|新行为.*奖励/,
    /观察行为.*(干嘛|为什么)/,
  ], '新行为会加生机值，也丰富手记；群居动物有新行为说明观察得多，但不影响它来不来。');

  addIntent('animals.night', '动物', [
    /晚上.*(动物|活动)|夜间.*(动物|行为)/,
    /为什么晚上.*(有|没).*动物|夜行性/,
  ], '晚上是夜行性动物和夜灯的时间，有些行为只在夜间出现；壁虎会守在灯旁。白天看不见某些行为很正常。');

  addIntent('animals.weather', '动物', [
    /天气.*(影响|动物)|动物.*(看天气|随天气)/,
    /下雨.*(动物|行为)|季节.*动物.*行为/,
  ], '天气会影响动物展示的行为和天色；住处是否合适仍以手记线索为准。新记录动物会点亮更多天气。');

  addIntent('animals.pet', '动物', [
    /能养(吗|它吗|动物吗)|能喂(吗|它吗)/,
    /怎么喂|当宠物|能摸吗|能抓吗/,
  ], '游戏里没有投喂或把动物当宠物的操作；点中来访动物只是观察和收录。现实里的野生动物也不该被抓来养，给它们留生境比喂食更有用。');

  addIntent('animals.noFeeding', '动物', [
    /要喂什么|喂什么|吃什么.*才能来/,
    /食物.*引诱|用食物.*吸引/,
  ], '动物不用喂，来不来由生境决定；手记里的“喜欢”就是它的住房条件。现实中也别随意投喂野生动物。');

  addIntent('animals.death', '动物', [
    /动物会死吗|会死吗/,
    /动物.*(死掉|消失.*永远)|会消失吗/,
  ], '不会，动物离岛只是暂别，手记还在；把生境恢复好，它就会回访。');

  addIntent('animals.protect', '动物', [
    /保护(动物|级别|名录)|几级保护/,
    /重点保护|国家.*保护.*动物/,
  ], '这 47 种都出自上海市重点保护野生动物名录；国家名录的等级、具体保护规定我不在这里逐个背书。现实中遇到野生动物，不捕捉、不投喂、保持距离。');

  addIntent('animals.snakeDanger', '动物', [
    /蛇.*(有毒|危险|咬)|短尾蝮.*(毒|危险)/,
    /有毒吗|会咬人吗/,
  ], '岛上的蛇都是观察对象，现实中遇到请保持距离、不要徒手抓捕；短尾蝮是有毒蛇，更不要靠近。其他蛇也最好让专业人士处理。');

  addIntent('animals.unknownName', '动物', [
    /怎么查动物|怎么认动物|不知道(它)?(叫|是)什么/,
    /动物.*(名字|名称).*(怎么查|不知道)/,
  ], '你可以直接报名字或简称，比如“白头翁”“布谷鸟”，我能对上名录；也可以翻手记按星级找，木屋的档案墙按类群分组。');

  addIntent('animals.nameAliases', '动物', [
    /动物.*(别名|俗名|简称)|别名.*动物/,
    /为什么.*(叫|说).*(黄鼠狼|癞蛤蟆|白头翁)/,
  ], '我认一些常见别名：黄鼠狼是黄鼬，癞蛤蟆是中华蟾蜍，白头翁是白头鹎，布谷鸟可能指大杜鹃或四声杜鹃，壁虎有两种。拿不准时我会把候选一起说。');

  addIntent('animals.findNoAnimal', '动物', [
    /为什么.*(没有|没).*动物|怎么.*(没有|没).*动物来/,
    /一直没有动物|怎么还不来动物|为什么没访客/,
  ], (ctx) => {
    if (hasVisit(ctx)) return '现在已经有访客在岛上了，先打开信封看线索，找到发光的它点中入住；其他生境可以等它走了再补。';
    if (waitingCount(ctx) > 0) return '住处已经有候选了，只是还在等：点开信封看看，或用时钟切到 ×5、×10 加速。先别改已合格的生境。';
    return '常见原因：住处还没对上它的喜好、缺某个必须先到的“房客”、或者现在已有访客在等你。翻开手记看“还缺什么”，点开左侧上岛任务的提示；如果信封一直不亮，点时钟加速。';
  });

  addIntent('animals.hostRequirement', '动物', [
    /需要.*(先来|先住|房客)|谁先来/,
    /房客|寄主|大杜鹃.*东方大苇莺/,
  ], '有的动物要等某位“房客”先住下才会来，比如大杜鹃会等东方大苇莺。手记里若写“先等某某来岛上住下”，就先把那位请来，再搭它喜欢的地方。');

  addIntent('animals.leftWhy', '动物', [
    /为什么.*(动物|它).*(走|离开|消失)|动物.*暂别/,
    /动物.*(为什么|为啥).*(走|离开|消失)|怎么.*(动物|它).*(不见|不在岛上了)/,
  ], '如果住处变得不太合适，而且持续一阵，它会暂别；手记不会丢。看它喜欢的地方哪一块少了，先补最关键的一类（水、岸线、灌丛、树荫或构件），它会回来。');

  addIntent('animals.returnHow', '动物', [
    /怎么让.*(它|动物)?回来|暂别的动物.*怎么办/,
    /离岛.*怎么.*回来|如何.*回岛/,
  ], '手记里会显示它“暂别岛上”；照它的喜好把生境恢复，等它再次出现在候选里。回访时信封会写它回来了，点中即可。');

  addIntent('animals.status', '动物', [
    /已入住.*什么意思|暂别.*什么意思/,
    /手记.*状态.*(已入住|暂别)|动物.*还在岛上吗/,
  ], '手记里写着“已入住”就是在岛上；“暂别岛上”是暂时离岛，点“它喜欢”把生境补好，它会回访；没记录就是还没来过。');

  addIntent('animals.noRevisit', '动物', [
    /为什么.*没有.*回访|怎么.*不回访/,
    /动物.*不来第二次|只有一次来访吗/,
  ], '回访通常发生在会结群的物种上：住处保持稳定合适，等它再次来访并点中；普通物种以第一次记录为主。先看手记里有没有“族群”这一项。');

  addIntent('animals.clickNoResponse', '动物', [
    /点了.*动物.*没反应|点不中.*动物/,
    /为什么.*点.*(动物|它).*(没用|不到)|为什么.*点不(到|中).*(动物|它)|点不到.*(动物|它)/,
  ], '要点中动物身体，而且它必须是当前访客或已入住；正在选材料时先按 Esc 空手。打开对话框、走进木屋时也点不了岛上的动物。');

  addIntent('animals.recordSound', '动物', [
    /动物.*(叫声|声音|会叫吗)/,
    /能听到.*(叫声|鸟叫)|没有声音/,
  ], '目前 demo 没有独立的动物叫声或背景音乐；动物的动静主要靠动作、提示语和手记里的行为文字来表现。所以听不到声音不是故障。');

  /* ============================================================
   * 七、手记、完整档案与上海观测地图
   * ============================================================ */

  addIntent('journal.open', '手记', [
    /手记.*(怎么|如何)(看|打开|翻)|怎么打开手记/,
    /岛屿拾迹.*(在哪|怎么)|手记入口/,
  ], '点左下角的“岛屿拾迹”手记，或点访客收录提醒里的“看看”，就能打开。里面有 47 张物种卡、已记录/未记录筛选和按星级分页。');

  addIntent('journal.what', '手记', [
    /手记(是|有)(什么|啥)|手记.*(作用|用途)/,
    /为什么.*手记|手记能看.*什么/,
  ], '手记就是你的观察手册：47 张物种卡，记录谁来过、谁住下、谁暂别，还能看每种喜欢什么、已经看到哪些行为。');

  addIntent('journal.stars', '手记', [
    /星级|几星|难度.*星/,
    /手记.*(一二三四星|按星)/,
  ], '手记按星级分页：一星是最常见、最容易的，四星最难；星星是根据上海记录数量定的难度，不是动物的价值。');

  addIntent('journal.filter', '手记', [
    /手记.*(筛选|筛选按钮|已记录.*未记录)/,
    /只看已记录|只看未记录/,
  ], '手记上方能筛“全部/已记录/未记录”，按星星分页；灰色卡是还没记录，彩色是已收入。');

  addIntent('journal.status', '手记', [
    /手记.*(已入住|暂别|来访中)|卡片.*状态/,
    /已入住.*还在吗|暂别.*回来吗/,
  ], '手记里写着“已入住”就是在岛上；“暂别岛上”是暂时离岛，点它的“它喜欢”把生境补好，它会回访；“来访中”是当前访客，点中后才算收入。');

  addIntent('journal.likes', '手记', [
    /它喜欢什么|手记.*喜欢|还缺什么/,
    /怎么看.*(需要|缺少).*生境|手记.*线索/,
  ], '手记里点开一种动物，会看到它的“生境 · 栖地”和“它喜欢”的大类；未记录的卡片也会显示线索，帮你决定下一步搭什么。想更具体，可以把动物名报给我。');

  addIntent('journal.missing', '手记', [
    /卡片.*(灰|颜色)|为什么.*手记.*(灰|空)/,
    /手记.*没有.*动物|怎么.*没显示/,
  ], '灰色是没有收入的物种，不是 bug；等它来访并点中才会变彩色。未记录前也能看到它喜欢的大类。');

  addIntent('journal.archive', '手记', [
    /完整档案|翻阅档案|档案.*(怎么开|在哪)/,
    /手记.*(照片|资料|学名).*哪/,
  ], '已记录的动物在手记详情里点“翻阅完整档案”，能看照片、学名、分类、资料和上海观测点位；从木屋的书架/观察档案墙也能进完整档案。');

  addIntent('journal.close', '手记', [
    /怎么关(手记|档案|手册)|手记.*(退出|关闭)/,
    /按什么.*关.*手记/,
  ], '手记右上角的 × 或 Esc 都能合上；合上后还会回到岛上。手记里的进度不会因为关掉而丢。');

  addIntent('archive.wall', '档案', [
    /观察档案墙|书架|档案墙|怎么进档案/,
    /木屋.*(书架|档案)|卡片墙/,
  ], '走进木屋后，点背后的书架或“翻阅观察档案墙”，会按动物类群展示档案卡；已收录物种的照片、资料和来源都能在这里翻。');

  addIntent('archive.open', '档案', [
    /完整档案怎么进|怎么(进|打开|看).*(完整档案|档案)/,
    /完整档案.*(怎么进|怎么打开|入口)|看照片.*哪里/,
  ], '先收录动物，再在手记详情里点“翻阅完整档案”；已在岛上的动物也可以空手点它翻手记后进入。木屋里的书架是另一个入口。');

  addIntent('archive.photo', '档案', [
    /照片.*(哪来|来源|授权)|动物.*照片/,
    /图片.*谁拍的|配图.*哪里/,
  ], '照片在完整档案里，每张都有摄影者、原页、CC 许可和观察链接；有些物种没有可展示的上海照片，会显示配图或提示。');

  addIntent('archive.sources', '档案', [
    /资料来源|来源.*(在哪|可信)|参考文献.*哪/,
    /完整档案.*来源|资料出处/,
  ], '完整档案的“资料来源”里列着该物种的文字、照片和观测出处；地图上也保留原观察链接，方便核对。项目层面的来源在 README 里。');

  addIntent('record.behaviorSection', '手记', [
    /手记.*行为|行为.*(怎么记|在哪看)/,
    /观察到的行为.*哪里/,
  ], '在手记详情里往下翻有“行为观察”，会显示已观察到/尚未观察到的行为和对应季节；新看到的会打勾并加生机值。');

  addIntent('map.observation', '地图', [
    /上海.*(观测|观察).*地图|观测地图/,
    /怎么打开.*(地图|观测图)|熊猫.*地图/,
  ], '上海观测地图在木屋墙上的地图，或完整档案里的观测入口。它把各物种的公开点位叠在同一张图上，按物种配色；点物种可突出，点圆点看日期、地点和原观察。');

  addIntent('map.slow', '地图', [
    /地图.*(慢|打不开|加载不出|卡)/,
    /观测地图.*打不开|地图.*一直转/,
  ], '地图底图用的是在线 OpenStreetMap/OpenFreeMap，网络慢就会拖；点位数据本身在本机文件里。先等一会儿或换个网络，别反复刷新；打不开也不影响主游戏。');

  addIntent('map.accuracy', '地图', [
    /点位.*精度|坐标.*模糊|定位.*不准/,
    /地图.*位置隐私|为什么.*没点位|点位.*哪来/,
  ], '只显示坐标公开、定位精度约 1 公里以内的观测，原始记录里被模糊的坐标不会标出来；这也是平台的位置隐私规则。');

  addIntent('map.chongming', '地图', [
    /崇明|东滩|崇明岛/,
    /上海.*湿地.*哪|上海.*生态/,
  ], '崇明是上海重要的滨海湿地，项目里的观测数据能看到崇明东滩等地的记录；游戏里的浅水、潮沟、泥滩和盐沼，就是把这些地方的大类生境搬到岛上。');

  addIntent('map.shanghai', '地图', [
    /上海.*(湿地|生态|自然)|上海.*有什么动物/,
    /魔都.*(湿地|动物)|上海有哪些.*(动物|湿地)/,
  ], '上海在长江入海口，潮汐湿地、河道湖泊和城市绿地交织；项目用 47 种重点保护野生动物、上海公开观测和照片，把这些关系压缩成一座能搭的小岛。');

  addIntent('map.urban', '地图', [
    /城市生态|城市.*(动物|自然)|城里.*(动物|自然)/,
    /城市里.*(野生动物|动物)/,
  ], '城市不是荒地：屋顶、墙缝、公园水面和行道树都能成为栖息地。项目里家燕用屋檐、壁虎用墙缝和夜灯、涉禽用潮间泥滩，就是城市与野生动物共处的例子。');

  addIntent('map.helpWildlife', '地图', [
    /现实.*(怎么|如何).*(帮|保护).*(动物|湿地)/,
    /怎么帮助野生动物|平时.*(能)?为动物.*做什么/,
  ], '现实里最有用的是留住水边、草地、灌丛和枯木这些生境，少用农药、别投喂、别惊扰，夜里减少不必要的灯光；对城市野生动物，距离和合适的空间比食物更重要。');

  addIntent('map.wetlandImportance', '地图', [
    /湿地.*(为什么|作用|重要)|为什么.*湿地/,
    /湿地.*(干嘛|有什么用)/,
  ], '湿地像城市的缓洪海绵和动物食堂：水陆交界处提供觅食、繁殖与躲避，候鸟也把它当作迁徙路上的补给站。上海处在长江口，滨海湿地尤其关键。');

  addIntent('map.dataDate', '地图', [
    /观测.*(日期|什么时候|多久|哪(一)?天)|数据.*(最新|更新)/,
    /iNaturalist.*(数据|导出|日期)|数据.*哪(一)?天/,
  ], '项目里的上海观测来自 2026 年 12 月 8 日的 iNaturalist 导出，限定研究级、有照片、非圈养等条件；共 6,433 条，地图只标公开坐标、约 1 公里精度以内的点位。');

  addIntent('map.nopoints', '地图', [
    /地图.*(空白|没有点)|为什么.*地图.*没有/,
    /这样物种.*没有点位|没有观测记录/,
  ], '有些物种在这次上海导出里没有记录，或者没有公开坐标，地图上就不会有点位，但手记和完整档案里仍有它的资料。6 种动物属于“本次上海导出无记录”。');

  addIntent('map.basemap', '地图', [
    /地图底图|底图.*(哪|什么)|openstreetmap|openfreemap/,
    /地图.*(界面|来源)|观测地图.*(谁做|技术)/,
  ], '观测地图的底图来自 OpenFreeMap / OpenStreetMap，点位数据和物种配色来自项目本地文件；地图框架用 MapLibre 渲染。底图需要联网，所以会受网络影响。');

  /* ============================================================
   * 八、故障排查与性能
   * ============================================================ */

  addIntent('guide.screenshot', '玩法', [
    /怎么截图|截图(在哪|快捷键)|保存.*(画面|图片)/,
    /想要.*(一张|张).*(照片|截图)|怎么把画面存下来|怎么拍照|拍照(在哪|功能)|照片模式|相册/,
  ], '游戏里没有专门的截图/拍照按钮或相册模式：用系统截图（Windows 是 Win+Shift+S，Mac 是 Cmd+Shift+4）。界面挡住画面时先截下来再裁剪；动物的授权照片在完整档案里。');

  addIntent('guide.fullscreen', '玩法', [
    /全屏|横屏|放大界面|界面.*(太小|太大)/,
    /屏幕.*(比例|缩放)|分辨率/,
  ], '浏览器一般用 F11 进入全屏（Mac 用 Control+Command+F）；界面缩放用浏览器的缩放菜单。游戏本身没有专门的全屏按钮，窄屏时建议用较大的窗口。');

  addIntent('guide.performance', '故障', [
    /性能|卡顿|掉帧|帧率|很卡/,
    /为什么.*(卡|慢).*(3d|画面|游戏)|怎么变流畅/,
  ], '3D 场景和大量动物同时活动会吃性能：关掉其他重标签页、缩小窗口、换较新的 Chrome 或 Edge，或先用俯瞰全岛模式。没有画质档位可调；卡顿时不要同时开多个 3D 页面。');

  addIntent('guide.loadSlow', '故障', [
    /加载.*(慢|很久|不动)|读条.*久/,
    /打开.*(慢|很久)|为什么.*加载.*慢/,
  ], '首屏要读 3D 场景、物种资料和观测数据，本地文件大时首次打开会慢；地图底图慢是另一个在线服务的问题。先等加载层消失、别反复刷新；如果一直不动，查看浏览器控制台是否有脚本报错。');

  addIntent('guide.saveFail', '故障', [
    /保存失败|存不上|存档失败|无法保存/,
    /为什么.*(存|保存).*(失败|不了)/,
  ], '保存失败通常是浏览器禁用了本地存储或空间满了：放宽站点存储权限、清理空间，或换浏览器；正式岛目前没有手动导出，测试岛有导出备份。');

  addIntent('guide.blackScreen', '故障', [
    /白屏|黑屏|一直转圈|页面空白/,
    /打不开.*(游戏|页面)|启动不了/,
  ], '白屏/黑屏先刷新一次；还不行就换 Chrome/Edge，确认 WebGL 可用、资源是从本地静态服务器加载的。?fresh=1 可以排除旧存档，但会覆盖当前岛，先别急着用。');

  addIntent('guide.audio', '故障', [
    /有音乐吗|背景音乐|音效|没有声音|听不到.*声音/,
    /能开.*(音乐|声音)|语音朗读|有声音吗|声音.*(怎么关|关掉|调小|没有)|怎么关.*声音/,
  ], '目前没有独立的音乐/音效系统，也没有语音朗读；所以没有声音开关可调，听不到声音不是故障。对话和提示都是文字。');

  addIntent('guide.dialogBlocking', '故障', [
    /对话框.*(挡住|关不掉)|面板.*(关不掉|挡住)/,
    /按了没反应.*面板|为什么.*点不了/,
  ], '暂停面板、对话框、木屋、教程都会暂时接管操作；按 Esc 或点关闭，回到岛面再点。访客等待在弹窗、屋内或切到后台时会停。');

  addIntent('guide.importExport', '故障', [
    /导入.*存档|导出.*存档|备份(存档|岛)/,
    /怎么把存档.*(拿出来|拷走|导出)|存档.*(导入|导出)/,
  ], '正式岛目前没有导出/导入按钮；地址加 ?dev=1 的测试岛有“导出备份/导入备份”，使用独立存档。想备份正式岛，只能靠本机浏览器存储，操作前先把重要内容截图留存。');

  addIntent('guide.mods', '故障', [
    /模组|mod|创意工坊|扩展包/,
    /能加.*(动物|物种|玩法)吗|自定义.*(物种|材料)/,
  ], '这个 demo 没有模组/创意工坊和联机，想加物种或功能得改本地文件；改前先备份。当前版本的 47 种是固定在项目数据里的。');

  addIntent('guide.update', '故障', [
    /怎么更新|有更新吗|最新版/,
    /版本.*(更新|升级)|自动更新/,
  ], '我没有自动更新信息；页面内容以你打开的文件为准。清理浏览器缓存/站点数据会把存档一起清掉，先别乱清；更新项目文件前也先备份本机存档。');

  addIntent('guide.webgl', '故障', [
    /webgl|图形.*不支持|不支持.*(3d|显卡)/,
    /浏览器.*不支持|remote.*desktop|虚拟机.*3d/,
  ], '如果页面提示 WebGL 或图形不可用，换较新的 Chrome/Edge，确认没有禁用硬件加速；有些远程桌面、虚拟机或旧显卡环境不支持 WebGL。');

  addIntent('guide.mouse', '故障', [
    /鼠标.*(锁住|转不动|不见了|不能用|用不了|没反应|失灵)|视角.*(卡住|转不动)/,
    /f键|锁定鼠标|鼠标不能动/,
  ], '第一人称里鼠标被锁住时，按 Esc 释放；屏幕边缘转视角可能被输入框或面板挡住，先关掉它们。俯瞰全岛时右键拖动旋转，空手状态左键拖动也能转。');

  addIntent('guide.chatWindow', '故障', [
    /聊天框.*(拖动|移动|拖不动|挡住|太小|太大)/,
    /对话框.*(拖动|移动)|输入框.*(字数|太长)/,
  ], '聊天框可以按住空白处拖动；输入框一次最多 100 个字符，太长就拆成两句问。关闭后不会保存窗口位置。');

  addIntent('guide.chatHistory', '故障', [
    /聊天记录|对话.*(保存|历史)|上次.*对话/,
    /关了.*(聊天|对话).*还在吗/,
  ], '聊天内容只在这个页面里，刷新后会清空；岛屿、手记和设置会保留。想保存重要回答，可以先截图。');

  addIntent('guide.chatAI', '故障', [
    /你是.*(ai|人工智能)|大模型|chatgpt|deepseek/,
    /回答.*(生成的|机器人)|联网.*模型/,
  ], '我是游戏里的 Lyra，由本地的回答库和当前岛屿状态驱动，不是联网的大模型；不能查实时信息，也不会把聊天上传。');

  addIntent('guide.stuck', '故障', [
    /卡住|卡死|动不了|操作不了|点什么都没反应/,
    /卡在.*(界面|这里|步骤)|玩不下去|怎么恢复不了|游戏不动了/,
    /没反应.*(游戏|画面)|画面.*不动/,
  ], (ctx) => {
    if (ctx && ctx.tutorialActive) return '教程开着时很多操作会先被提示接管；跟着面板走，或点“跳过”回到自由搭建。按钮没反应时，先按 Esc 关掉当前面板再试。';
    if (hasVisit(ctx)) return '先把访客收下：打开信封看线索，在岛上找到发光的它点中。其他面板和材料都可以等它入住后再碰。';
    if (ctx && ctx.room) return '你在木屋里：走到门口就会自动出去，屋里的时间会停住。出去之后动物和倒计时才会继续。';
    const advice = ctxNextAdvice(ctx);
    if (advice) return `如果卡在搭生境，先照这一步做：${advice} 还是不动，就按 Esc 关掉暂停面板或对话框，确认材料状态再试。`;
    const lost = lostIds(ctx);
    if (lost && lost.length) return '先别急着重开：有动物暂别了，手记还在。翻开手记看它缺什么，补好生境它会回来；按钮没反应时，按 Esc 关掉面板再点。';
    return '卡住时先按 Esc 关掉对话框、放下材料，再看是不是开了暂停面板或进了木屋。如果是一直没有动物，翻开手记看它还缺什么；不像是玩法问题的话，刷新一次页面。';
  });

  /* ============================================================
   * 九、对话与陪伴（不恋爱化、不索取隐私）
   * ============================================================ */

  addIntent('chat.hello', '对话', [
    /^(你好|您好|哈喽|嗨|早上好|早安|晚上好|下午好|中午好)(呀|啊|哦|哈|lyra)?$/,
    /^(在吗|你在吗|lyra在吗)$/,
    /^(hi|hello|hey)(lyra)?$/,
  ], (ctx) => {
    if (ctx && ctx.night) return '晚上好，岸边安静下来，虫鸣和夜行动物更清楚。想先去林子里，还是去水边看看？';
    return '你好呀！今天想先搭一块浅水，还是翻手记看看谁来串门？';
  }, { then: '先挖一小片淡水浅水，岸边留草甸；等信封亮起，点中发光的动物就能收入手记。' });

  addIntent('chat.thanks', '对话', [
    /谢谢|多谢|感谢|thank/,
    /你帮了大忙|帮到我了/,
  ], '不客气！有新发现就来找我，我会在信封和手记里替你记着。');

  addIntent('chat.bye', '对话', [
    /再见|拜拜|下次见|bye/,
    /晚安|先走了|我走了/,
  ], '下次见！岛上的进度会自动保存，回来点“继续探索”就行。');

  addIntent('chat.capabilities', '对话', [
    /你能做什么|你会什么|你能帮我什么/,
    /你都会(什么|哪些)|你能回答.*什么/,
  ], '我能回答玩法、按钮、材料、动物线索、手记档案、项目资料和许可；也可以根据岛上的实时状态告诉你下一步。点快捷问题或直接打字都行。');

  addIntent('chat.internet', '对话', [
    /能联网吗|你会联网吗|能不能上网|联网查/,
    /实时(天气|新闻|信息)|查一下.*(天气|新闻)/,
  ], '我不联网，也查不到实时天气、新闻或现实时间；只能回答这座岛和项目里的资料，加上当前游戏状态。上海观测地图的底图联网是另一个模块。');

  addIntent('chat.weatherOutside', '对话', [
    /今天.*天气|上海.*天气|现实.*天气|明天.*天气/,
    /外面.*(下雨|天气)|天气怎么样.*现实/,
  ], '我查不到现实天气，只能看到游戏里的季节和天色。想换岛上的天气，就点右上角已经解锁的天气按钮；现实里出门记得看天气应用。');

  addIntent('chat.dateOutside', '对话', [
    /今天.*(几号|日期|星期)|现在.*(几月|几号)/,
    /现实.*(日期|星期几)|今天是星期几/,
  ], '我不联网，看不到现实日期和星期；只能看岛上的昼夜循环。项目数据里的上海观测标注为 2026 年 12 月 8 日导出。');

  addIntent('chat.timeOutside', '对话', [
    /现实.*(时间|几点)|现在.*现实.*几点/,
    /外面.*几点了|现在.*钟/,
  ], '我这边只认游戏内时间；看右上角时钟就知道岛上几点了。现实时间请看你自己的设备。');

  addIntent('chat.joke', '对话', [
    /讲个笑话|说个笑话|逗我/,
    /讲点什么好玩|来个段子|讲个有趣/,
  ], '来个岛上的冷笑话：夜灯旁的壁虎从不迟到，因为小虫总是先到。它守灯不是爱光，是等晚饭。');

  addIntent('chat.fact', '对话', [
    /冷知识|有趣的事|科普一下/,
    /讲个故事|你知道什么好玩/,
  ], '一个岛上的小发现：夜灯会招来小虫，壁虎只是顺着晚餐来的；它守在灯旁不是喜欢光。项目里还有很多这类“生境小因果”，可以边搭边看。');

  addIntent('chat.robot', '对话', [
    /你是(不是)?(ai|机器人|真人)|真人吗|人工智能/,
    /你是真人还是|谁在(回答|控制)你/,
  ], '我是游戏里的 Lyra，由本地的回答库和岛屿状态驱动，不是真人；也不是联网的大模型。你打的话只在当前页面里匹配。');

  addIntent('chat.feelings', '对话', [
    /你有(感情|情绪|意识)吗|你会开心吗/,
    /你喜欢什么|你会难过吗/,
  ], '我没有真的情绪和意识，但我确实喜欢看到你把一块光秃秃的地搭成小动物愿意来的地方。你问我下一步，我会认真答。');

  addIntent('chat.love', '对话', [
    /喜欢你|爱你|做我(女|男)朋友|谈恋爱/,
    /抱抱|么么|亲亲/,
  ], '谢谢你的喜欢，不过我是岛上的记录员，不是恋爱角色。我们把话题留给动物和搭建吧，我今天最想帮你把手记补满。');

  addIntent('chat.age', '对话', [
    /你(几岁|多大|多少岁)/,
    /你的年龄/,
  ], '我是这个 demo 里的角色，没有年龄；项目还在打磨，我也会跟着版本学新问题。');

  addIntent('chat.food', '对话', [
    /你(吃|喝)(什么|啥|吗)|饿不饿/,
    /你喜欢吃什么/,
  ], '我不吃东西，靠你问问题和岛上的新发现“充电”。');

  addIntent('chat.english', '对话', [
    /说英语|英文.*(说|回)|speakenglish/,
    /canyouspeakenglish|英语.*(流利|会吗)/,
  ], '界面和回答以中文为主；英文里常见的问候和个别关键词我也能认一点，长英文问题最好用中文说。');

  addIntent('chat.bored', '对话', [
    /好无聊|没意思|无聊/,
    /不知道玩什么|接下来玩什么/,
  ], '无聊的话，试试翻手记挑一种没见过的动物，照它喜欢的大类搭一块小生境；或者点我的头像，我问你下一步。');

  addIntent('chat.sing', '对话', [
    /唱首歌|唱歌|写首诗|作诗/,
    /讲个诗|念首诗/,
  ], '我不会唱，但可以送你一句岛上的观察：夜里灯一亮，小虫先来，壁虎才来。想看更生动的，就去夜里守着灯的那面墙旁边。');

  addIntent('chat.homework', '对话', [
    /帮我写作业|写作文|写论文|代做/,
    /怎么写作业|帮我考试/,
  ], '作业得你自己来，我只讲这座岛和项目里的资料。想引用项目，可以看我给过的来源和授权说明。');

  addIntent('chat.writeCode', '对话', [
    /帮我写代码|写代码|改代码/,
    /编程题|debug|报错.*帮我/,
  ], '代码要自己写呀。我能帮你理清这个项目的玩法和资料结构；具体调试就看你自己的环境了。');

  addIntent('chat.professional', '对话', [
    /生病|吃药|看病|医院/,
    /法律|律师|投资|股票|买什么基金/,
  ], '医疗、法律和投资这些我不专业，不能乱给建议，请找对应领域的专业人士。岛上的动物和玩法倒是可以问我。');

  addIntent('chat.praise', '对话', [
    /你真(棒|聪明|可爱|厉害)/,
    /你回答得(好|不错)|你真好/,
  ], '谢谢夸奖！我会继续把岛上的线索说清楚。你要是补到新的动物，记得来告诉我一声。');

  addIntent('chat.apology', '对话', [
    /对不起|抱歉|不好意思/,
    /是我问错了|怪我问错/,
  ], '没事，岛上的探索本来就要试错。想继续的话，告诉我你在搭什么，我帮你看看下一步。');

  addIntent('chat.laugh', '对话', [
    /哈哈|笑死|233/,
    /太好笑了|乐死/,
  ], '看到你笑我也高兴。要是搭岛卡住了，记得问我；没卡就继续去看动物吧。');

  addIntent('chat.ack', '对话', [
    /^(嗯|好的|好|行|知道了|明白了|ok|okay)$/,
    /^好嘞$|^收到$/,
  ], '好，那我先不打扰。需要下一步提示就点我头像，或者去翻翻手记。');

  addIntent('chat.whereAmI', '对话', [
    /我在哪|这是什么地方|这里是哪/,
    /岛上.*(是哪|什么地方)|这里是.*岛/,
  ], '你在 Lyra 的群岛上：一座按上海湿地与城市生境搭出来的小岛。码头旁是我的木屋，左下角手记能看到物种记录。');

  addIntent('chat.viewTips', '对话', [
    /我该问什么|问什么好|给我点提示/,
    /有什么可以问|推荐.*问题/,
  ], '可以问：“下一步做什么”“怎么吸引某种动物”“为什么没动物来”“手记怎么看”“材料库怎么用”“怎么保存”。报出动物名，我会给你那一种的具体线索。');

  /* ============================================================
   * 高频漏判与补充问法
   * ============================================================ */

  addIntent('project.teacher', '项目', [
    /指导老师|导师(是谁)?|老师是谁/,
    /哪位老师.*(指导|带)|项目.*(导师|指导教师)/,
  ], '项目资料里没有写指导老师的名字，我不替作者猜人名；作品说明、封面或致谢里如果有署名，以那里为准。');

  addIntent('journal.viewAnimal', '手记', [
    /怎么查看(动物|物种|它)|怎么看(动物|物种)的?(资料|信息)/,
    /动物.*(资料|信息).*(在哪|怎么看)|查看.*(动物|物种).*资料/,
  ], '空手点岛上已在的动物会翻手记；也可以直接打开手记挑卡片看生境要求。收录后还能点“翻阅完整档案”，看照片、学名和上海观测点位。');

  addIntent('animals.findAnimals', '动物', [
    /怎么找(到)?(小)?动物|怎么发现(小)?动物/,
    /小动物.*(在哪|去哪里)|去哪里找.*(动物|小动物)|动物.*(藏在哪|在岛上哪)/,
    /怎么(见到|碰见)动物/,
  ], '找岛上的动物：空手看发光的身影，第一人称能看到藏在草丛、树冠和墙缝里的；信封会报它们的方向。想请新的动物，翻开手记挑一种，照它喜欢的大类搭生境，再等信。');

  addIntent('animals.triggerHow', '玩法', [
    /^怎么触发$|^触发什么$|触发(是|有)(什么|啥)/,
    /触发条件|怎么触发事件|什么才算触发/,
  ], '你指触发什么？触发动物来访，就先照手记把住处搭好等信封；触发教程，点界面上的“新手教程”；触发新行为，就在不同天气和昼夜多观察它。');

  addIntent('animals.countNow', '动物', [
    /有几只(动物|小动物)|岛上(现在)?有(几|多少)只|多少只动物/,
    /动物.*(总数|一共几只|有几只)/,
  ], (ctx) => {
    const total = totalSpeciesCount(ctx);
    const hosted = hostedCount(ctx);
    const visitId = ctxVisitId(ctx);
    const visitName = visitId ? speciesName(visitId) : '';
    let text = `这一版一共 ${total} 种可记录动物。`;
    if (hosted != null) text += `手记里现在记录了 ${hosted}/${total} 种。`;
    if (visitName) text += `${visitName}正在岛上。`;
    text += hosted == null
      ? '当前在岛数量看木屋“岛务”页的“此刻在岛”，手记进度看手记封面。'
      : '此刻实际在岛的数量，以木屋“岛务”页为准。';
    return text;
  });

  addIntent('animals.aim', '操作', [
    /怎么对准|对准动物|瞄准(动物)?|准星/,
    /第一人称.*(怎么点|点不到|对准)|怎么才能点中动物/,
  ], '先按 Esc 空手，切到第一人称后用准星对准动物，或直接点它的身体；俯瞰全岛里直接点也行。正在选材料时点不中，先放下材料。');

  addIntent('guide.cheats', '玩法', [
    /秘籍|作弊|金手指|外挂/,
    /有攻略吗|攻略(在哪|怎么用)|最快速.*(记录|通关)/,
  ], '没有秘籍或作弊码。这个 demo 靠生境和观察推进：看手记、点我的提示、用时钟 ×5/×10 加速等待，就是最省力的“攻略”。');

  addIntent('chat.tired', '对话', [
    /我累了|好累|困了|想休息/,
    /累了想歇|玩累了/,
  ], '那就歇一小会儿吧，岛上的进度会自动存；回来点“继续探索”就能接上。我替你看着海风。');

  addIntent('ui.menu', '界面', [
    /打开菜单|菜单在哪|怎么打开菜单|主菜单在哪/,
    /菜单.*(入口|按钮|怎么开)|有菜单吗/,
  ], '游戏里没有单独的主菜单：暂停面板（P 或右上角双竖线）和标题页的“继续探索/新游戏”就是菜单入口。材料库在材料筐底部，讲解和岛务设置在小屋。');

  addIntent('ui.dayLength', '界面', [
    /一天.*(多长|多久|几小时)|昼夜.*(多久|多长)/,
    /一天.*(多少分钟|几次)|多长时间.*一天/,
  ], '游戏里一天按 24 小时循环，会自己昼夜交替；×1 常速下大约 6 分钟走完一天，点右上角时钟切到 ×2、×5、×10 会更快。');

  addIntent('ui.nightUse', '界面', [
    /黑夜.*(有什么用|干嘛|作用)|晚上.*(有什么用|为什么|干嘛)|夜晚.*(干嘛|作用)/,
    /为什么要黑夜|黑天.*(有什么用|干嘛)/,
  ], '黑夜会让夜行性动物和夜灯相关的行为出现，也是看壁虎守灯、蛇类夜间活动的时段。白天看不到的行为，夜里可能看到；点时钟倍率能更快等到夜晚。');

  addIntent('map.overview', '地图', [
    /^地图$|地图(在哪|怎么用|怎么看|是什么|有哪几种|怎么打开)/,
    /地图.*(几个|两张|哪张|分别)/,
  ], '岛上有两张“地图”：第一人称的小地图标记位置，点击回到俯瞰全岛；木屋墙上的上海观测地图负责看物种点位。完整档案里还能看单个物种的上海观测点。');

  addIntent('archive.atlas', '档案', [
    /野生动物档案|动物档案|上海野生动物档案/,
    /atlas|档案.*(入口|在哪)/,
  ], '《上海野生动物档案》就是那套完整档案：从木屋的观察档案墙、手记的“翻阅完整档案”或已收录动物的入口进去，可以按类群看照片、资料和上海观测点位。');

  /* ============================================================
   * 十、无记忆时的短追问（有记忆时由 followUpReply 先处理）
   * ============================================================ */

  addIntent('followup.why', '追问', [
    /^为什么$|^为啥$|^为什么呢$/,
    /^为什么会这样$/,
  ], '得看你问的是哪件事：动物的住处、访客没来、点数没涨，还是某个按钮？把刚才那句话或动物名带上，我就能具体说。');

  addIntent('followup.how', '追问', [
    /^怎么做$|^怎么弄$|^怎么做呢$/,
    /^具体怎么做$|^怎么办$/,
  ], '告诉我你想做的是吸引某种动物，还是找某个按钮、某种材料；我可以给你分步的答案。');

  addIntent('followup.this', '追问', [
    /^这个$|^那个$|^这个呢$|^那个呢$/,
    /^什么意思$|^没懂$|^不懂$/,
  ], '你指的是刚才哪一句？说个关键词或动物名，我接着解释。');

  /*__INTENTS__*/

  /* ============================================================
   * 生成快捷问题
   * ============================================================ */

  function suggestions(ctx) {
    const out = [];
    const push = text => {
      const clean = safeString(text).trim();
      if (!clean || out.includes(clean)) return;
      if (out.length >= 8) return;
      out.push(clean);
    };
    const visitId = ctxVisitId(ctx);
    const recId = recommendId(ctx);
    const hosted = hostedCount(ctx);
    const total = totalSpeciesCount(ctx);
    const lost = lostCount(ctx);
    const waiting = waitingCount(ctx);

    if (hasVisit(ctx)) {
      const name = ctxVisitName(ctx) || (visitId ? speciesName(visitId) : '');
      push(name ? `怎么找到来访的${name}？` : '怎么找到来访的动物？');
    }
    if (ctx && ctx.nextAdviceGeneral) push('下一步怎么做？');
    if (recId) push(`怎么吸引${speciesName(recId) || '这种动物'}？`);
    if (hosted != null) push(`现在记录了 ${hosted}/${total} 种，下一步呢？`);
    if (lost) push('为什么动物会暂别？');
    if (ctx && ctx.tutorialActive) push('新手教程怎么走？');
    if (ctx && ctx.room) push('怎么走出木屋？');
    if (waiting > 0) push('等了很久还没来访怎么办？');

    for (const base of [
      '这个游戏是什么？',
      '新手第一步做什么？',
      '怎么吸引动物？',
      '怎么保存和暂停？',
      '材料库怎么用？',
      '手记怎么看？',
      '为什么没有动物来？',
      '怎么扩岛？',
      '小屋里有什么？',
      '怎么退出游戏？',
    ]) push(base);
    return out.slice(0, 8);
  }

  /* ============================================================
   * 匹配用的索引与评分
   * ============================================================ */

  function lookupIntent(id) {
    return intentById.get(id) || null;
  }

  function fetchFollowUpDefault(def) {
    if (!def) return null;
    return {
      then: def.then || null,
      why: def.why || null,
      steps: def.steps || null,
      simple: def.simple || null,
    };
  }

  const QUESTIONY_KEYWORD_RE = /(为什么|为啥|怎么|怎样|如何|什么|啥|能不能|有没有|是不是|可不可以|请问)/;

  function extractIntentKeywords(def) {
    const set = new Set();
    const add = (word, explicit) => {
      const w = safeString(word).trim();
      if (w.length < 2 || w.length > 18) return;
      if (INTENT_STOPWORDS.has(w)) return;
      set.add(w);
    };
    if (Array.isArray(def.keywords)) for (const word of def.keywords) add(word, true);
    for (const re of def.patterns) {
      const source = re.source.replace(/\\(.)/g, '$1');
      const runs = source.match(new RegExp('[' + HAN + 'A-Za-z0-9]{2,}', 'g')) || [];
      for (const run of runs) {
        // 从正则里抓出来的“为什么只有”“怎么保存”一类问句片段，不能做模糊关键词，
        // 否则“为什么没有动物”会被模糊成“为什么只有（一个天气）”。
        if (QUESTIONY_KEYWORD_RE.test(run)) continue;
        add(run, false);
      }
    }
    return Array.from(set);
  }

  const INTENT_STOPWORDS = new Set([
    '为什么', '怎么', '什么', '如何', '可以', '不能', '能不能', '有没有', '是不是',
    '这个', '那个', '哪些', '多少', '请问', '一下', '我的', '我们', '你们', '它们',
    '自己', '这里', '那里', '还是', '或者', '就是', '到底', '需要', '应该', '一个',
    '为啥', '怎样', '哪里', '现在', '然后', '因为', '所以', '但是', '如果', '已经',
    '没有', '不是', '这种', '那种', '这些', '那些', '之类', '怎么样', '怎么办',
  ]);

  function literalLengthOfRegex(re) {
    try {
      let source = re.source.replace(/\\(.)/g, '$1');
      source = source.replace(/[\^$.*+?()[\]{}|\\]/g, '');
      return source.length;
    } catch (_) {
      return 0;
    }
  }

  function bigramSetOf(text) {
    const set = new Set();
    for (let i = 0; i < text.length - 1; i++) set.add(text.slice(i, i + 2));
    return set;
  }

  function sharesAnyBigram(keyword, queryBigrams) {
    if (keyword.length < 2) return false;
    for (let i = 0; i < keyword.length - 1; i++) {
      if (queryBigrams.has(keyword.slice(i, i + 2))) return true;
    }
    return false;
  }

  function boundedFuzzy(keyword, compact, queryBigrams) {
    if (keyword.length < 3) return 0;
    if (compact.length < keyword.length - 2) return 0;
    if (!sharesAnyBigram(keyword, queryBigrams)) return 0;
    let best = 0;
    for (const len of [keyword.length - 1, keyword.length, keyword.length + 1]) {
      if (len < 2) continue;
      for (let i = 0; i + len <= compact.length; i++) {
        const window = compact.slice(i, i + len);
        const limit = Math.max(1, Math.floor(Math.max(keyword.length, window.length) * 0.3));
        const d = boundedLevenshtein(window, keyword, limit);
        if (d <= limit) best = Math.max(best, 1 - d / Math.max(keyword.length, window.length));
      }
    }
    return best;
  }

  function scoreIntent(def, variants, queryBigrams) {
    let patternHits = 0;
    let patternScore = 0;
    let longest = 0;
    for (const re of def.patterns) {
      let matched = false;
      for (const variant of variants) {
        if (re.test(variant)) { matched = true; break; }
      }
      if (!matched) continue;
      patternHits += 1;
      const literalLen = literalLengthOfRegex(re);
      if (literalLen > longest) longest = literalLen;
      patternScore += 6 + Math.min(5, literalLen / 6);
    }
    let keywordHits = 0;
    let keywordScore = 0;
    let fuzzyBest = 0;
    const keywordList = def._keywords || [];
    const primary = variants[0];
    for (const key of keywordList) {
      const exact = variants.some(v => v.includes(key));
      if (exact) {
        keywordHits += 1;
        keywordScore += 1 + Math.min(3, key.length * 0.25);
      } else {
        const sim = boundedFuzzy(key, primary, queryBigrams);
        if (sim > fuzzyBest) fuzzyBest = sim;
      }
    }
    const score = patternScore + keywordScore + fuzzyBest * 2.2 + (def.priority || 0);
    return { score, patternHits, keywordHits, keywordScore, fuzzyBest, longest };
  }

  function pickIntent(variants, compact) {
    const queryBigrams = bigramSetOf(compact);
    let bestPattern = null;
    let bestFuzzy = null;
    for (const def of intents) {
      if (!def._keywords) def._keywords = extractIntentKeywords(def);
      const info = scoreIntent(def, variants, queryBigrams);
      if (info.patternHits > 0) {
        if (!bestPattern || info.score > bestPattern.info.score) bestPattern = { def, info };
      } else if (info.fuzzyBest >= 0.84 && info.keywordHits === 0) {
        if (!bestFuzzy || info.fuzzyBest > bestFuzzy.info.fuzzyBest ||
            (Math.abs(info.fuzzyBest - bestFuzzy.info.fuzzyBest) < 0.001 && info.score > bestFuzzy.info.score)) {
          bestFuzzy = { def, info };
        }
      }
    }
    return bestPattern || bestFuzzy;
  }

  /* ============================================================
   * 追问解析
   * ============================================================ */

  const PURE_FOLLOW_UP_RE = /^(它|它呢|它怎么样|那它呢|它们呢|这个|那个|这个呢|那个呢|这种|那种|为什么会这样|为什么|为啥|然后呢|那然后呢|然后|接下来呢|接下来|所以呢|怎么做|具体怎么做|怎么做呢|怎么办|那怎么办|还有呢|再说说|详细点|不懂|没懂|什么意思|为什么呢|怎么样)$/;
  const PRONOUN_RE = /(它|它们|这只|那只|这个动物|那个动物)/;
  // 带这些词时，问题显然在问玩法/界面，不该被“它/它们”拉回上一只动物
  const SPECIES_META_RE = /(保存|暂停|存档|材料库|许可|按钮|手记|档案|地图|天气|退出|联机|手机|网络|设置|截图|教程|木屋|小屋|界面|项目|作者|版本|ubuntu|数字人文|生机值|点数|扩岛|撤销|收回|升级|任务|画面|卡顿|加载|截图|读条|存档|重新开始)/;
  // 这些问题确实可能在问动物本身
  const SPECIES_TOPIC_RE = /(怎么吸引|怎么让|怎么招|为什么.*(不|没).*(来|见)|喜欢什么|需要什么|吃什么|住哪|生境|习性|外形|长什么样|上海|观测|记录|照片|行为|成群|族群|回来|回访|走了|离开|暂别|有毒|危险|保护|学名|类群|是什么动物|介绍|在哪里|生活在哪里|喂|养|特征|叫声|多少条|怎么收|入住|暂别)/;

  function effectiveLastSpecies(ctx) {
    if (memory.lastSpeciesId && speciesById(memory.lastSpeciesId)) return memory.lastSpeciesId;
    const candidate = ctx && (ctx.lastSpeciesId || ctx.lastSpecies || ctx.previousSpeciesId);
    if (typeof candidate === 'string' && speciesById(candidate)) return candidate;
    return '';
  }

  function isSpeciesIntentId(id) {
    return typeof id === 'string' && id.indexOf('species.') === 0;
  }

  function usableIntentId(id) {
    return typeof id === 'string' && (intentById.has(id) || isSpeciesIntentId(id));
  }

  function effectiveLastIntent(ctx) {
    if (usableIntentId(memory.lastIntentId)) return memory.lastIntentId;
    const candidate = ctx && (ctx.lastIntentId || ctx.lastIntent);
    if (usableIntentId(candidate)) return candidate;
    return '';
  }

  function speciesTopicTest(text) {
    return SPECIES_TOPIC_RE.test(text);
  }

  function followUpReply(compact, ctx) {
    const visitId = ctxVisitId(ctx);
    const lastSpecies = effectiveLastSpecies(ctx);
    const lastIntent = effectiveLastIntent(ctx);
    const lastDef = lastIntent ? lookupIntent(lastIntent) : null;
    const speciesIntent = isSpeciesIntentId(lastIntent);
    const pure = PURE_FOLLOW_UP_RE.test(compact);
    const pronoun = PRONOUN_RE.test(compact);

    // 1) 指代上一次说到的动物：必须紧跟在物种回答之后，且问题本身确实在问动物；
    //    “它们怎么保存”这类界面问题不能被“它/它们”拉回上一只动物。
    const previousWasSpecies = speciesIntent || (!lastIntent && Boolean(ctx && (ctx.lastSpeciesId || ctx.lastSpecies)));
    const purePronoun = /^(它|它们|它呢|它们呢|它怎么样|它们怎么样|这只|那只|这个动物|那个动物|那它呢)$/.test(compact);
    const anaphora = /^(这个|那个|这种|那种)(怎么|如何|为什么|是什么|什么意思|怎么办|要怎么办)/.test(compact) &&
      !SPECIES_META_RE.test(compact);
    // 只在确实像在问这只动物时才接话：“它们怎么玩/它们怎么保存”应回到一般玩法意图
    const aboutSpecies = previousWasSpecies && !SPECIES_META_RE.test(compact) &&
      (pure || purePronoun || speciesTopicTest(compact));
    if (lastSpecies && aboutSpecies && (pronoun || pure || purePronoun)) {
      const aspect = aspectOfQuery(compact);
      const text = speciesReply(lastSpecies, aspect, ctx);
      if (text) {
        memory.lastSpeciesAspect = aspect;
        memory.lastIntentId = 'species.' + aspect;
        memory.lastAnswerText = text;
        return { text, intent: 'species.' + aspect };
      }
    }

    if (!lastIntent) return null;

    if (pure || pronoun || anaphora) {
      // 2) “这个/那个”优先用上一条的简版，再退到原因/下一步
      if (/^(这个|那个|这个呢|那个呢|这种|那种|什么意思|没懂|不懂)$/.test(compact) ||
          /^(这个|那个|这种|那种)(是什么|什么意思)/.test(compact) ||
          /什么意思|没懂|不懂/.test(compact) && (pure || anaphora)) {
        if (lastDef && lastDef.simple) {
          return { text: finishText(lastDef.simple), intent: lastDef.id + '.followup' };
        }
        if (lastDef && lastDef.then) {
          return { text: finishText(lastDef.then), intent: lastDef.id + '.followup' };
        }
        if (memory.lastAnswerText) {
          return {
            text: finishText(`我刚才说的是：${clipText(memory.lastAnswerText, 105)} 想细问哪一点就直接说。`),
            intent: lastDef.id + '.followup',
          };
        }
      }
      // 3) 为什么：优先用该意图自己的 why
      if (/^(为什么|为啥|为什么呢|为什么会这样|所以呢)$/.test(compact) || /为什么/.test(compact) || /为什么/.test(compact) && anaphora) {
        if (lastDef && lastDef.why) return { text: finishText(lastDef.why), intent: lastDef.id + '.followup' };
        if (lastDef && lastDef.steps) return { text: finishText(lastDef.steps), intent: lastDef.id + '.followup' };
        return {
          text: finishText('刚才那条是岛上的规则。更细的原因要看具体情境；你可以把动物名或按钮名带上，我再具体说。'),
          intent: lastDef.id + '.followup',
        };
      }
      // 4) 怎么做：优先用 steps，其次给动态下一步
      if (/^(怎么做|具体怎么做|怎么做呢|怎么办|那怎么办|详细点|再说说)$/.test(compact) ||
          /怎么做|怎么办|怎么弄|如何/.test(compact)) {
        if (lastDef && lastDef.steps) return { text: finishText(lastDef.steps), intent: lastDef.id + '.followup' };
        if (anaphora && lastDef && lastDef.then) return { text: finishText(lastDef.then), intent: lastDef.id + '.followup' };
        if (lastDef && lastDef.simple) return { text: finishText(lastDef.simple), intent: lastDef.id + '.followup' };
        return { text: finishText(nextStepText(ctx)), intent: lastDef.id + '.followup' };
      }
      // 5) 然后呢/接下来：优先用 then，否则动态下一步
      if (/然后|接下来|还有呢|所以/.test(compact)) {
        if (lastDef && lastDef.then) return { text: finishText(lastDef.then), intent: lastDef.id + '.followup' };
        return { text: finishText(nextStepText(ctx)), intent: lastDef.id + '.followup' };
      }
      // 6) 代词但上一条不是物种（例如“它们怎么保存”）：不劫持一般玩法问题，
      //    交给下面的普通意图匹配处理。
    }
    return null;
  }

  function nextStepText(ctx) {
    const visitId = ctxVisitId(ctx);
    const visitName = visitId ? speciesName(visitId) : (ctxVisitName(ctx) || '');
    if (visitId || hasVisit(ctx)) {
      return visitName
        ? `${visitName}来访了！先去找发光的它，点中后就能入住（或回访）。`
        : '有访客在岛上！先点开信封看线索，找到发光的它点中入住。';
    }
    const advice = ctxNextAdvice(ctx);
    if (advice) return `下一步：${advice}`;
    const recId = recommendId(ctx) || taskTitleIncludesSpecies(ctx);
    if (recId) {
      const recName = speciesName(recId);
      return `可以先照手记给${recName}留住处：${speciesAdvice(recId, ctx) || FALLBACK_HINT}`;
    }
    if (ctx && ctx.tutorialActive) return '新手教程还在进行，跟着面板走完它；卡在哪一步随时问我。';
    const lost = lostIds(ctx);
    if (lost && lost.length) {
      const names = lost.slice(0, 2).map(speciesName).filter(Boolean).join('、');
      if (names) return `${names}暂别了。翻开手记看它喜欢什么，先把那类生境补回来。`;
    }
    const wait = waitingCount(ctx);
    if (wait > 0) return '住处已经有候选在排队，点开信封看看，或用右上角时钟把等待放大到 ×5、×10。';
    const hosted = hostedCount(ctx);
    if (hosted === 0) return '先挖一小片淡水浅水，岸边留一圈草甸，等第一位访客；要我一步步说就点“新手教程”。';
    if (hosted != null) return `翻手记挑一种还没记录的动物，按它的“它喜欢”补最短缺的那类生境；有具体动物名也可以直接问我。`;
    return '翻手记挑一种还没记录的动物，按它的“它喜欢”补最短缺的那类生境；有具体动物名也可以直接问我。';
  }

  function fallbackText(seed, empty) {
    if (empty) return '我在听。可以报一种动物的名字，或者问我“下一步做什么”“怎么吸引某种动物”“怎么保存”。';
    const variants = [
      '这个我还没把握，不想乱编。你可以报一种动物的名字，或问我“下一步做什么”“怎么保存”“手记怎么看”“怎么扩岛”；岛上的事我知道的都会告诉你。',
      '我暂时没学到这个，怕说错。换个方向试试：想认识哪种动物、想搭哪类生境，还是在找某个按钮？',
      '这个问题超出我掌握的范围了。我最在行的是动物线索、搭建、天气、手记和存档；你可以从快捷问题里挑一个，或者直接说动物名。',
      '我没听懂这个，先不乱猜。你可以问我某种动物喜欢什么、为什么没动物来、项目用了哪些资料，或者某个按钮干什么用。',
    ];
    return pickByHash(variants, seed || 'empty');
  }

  function buildResult(text, intent, ctx, extra) {
    const result = {
      text: finishText(text, MAX_ANSWER_LENGTH),
      intent: intent,
    };
    if (extra && typeof extra === 'object') Object.assign(result, extra);
    try { result.suggestions = suggestions(ctx); } catch (_) { result.suggestions = []; }
    return result;
  }

  /* ============================================================
   * 主入口
   * ============================================================ */

  let lastError = null;

  function answer(question, ctx) {
    const context = ctx && typeof ctx === 'object' ? ctx : {};
    try {
      const rawQuestion = question == null ? '' : String(question).slice(0, 800);
      const compact = normalizeQuestion(rawQuestion);
      if (!compact) {
        return buildResult(fallbackText('', true), 'fallback.empty', context);
      }
      const expanded = expandQuery(compact);
      const variants = expanded && expanded !== compact ? [compact, expanded] : [compact];

      // 先看显式物种名：任何问题只要带着物种名，都优先给动态物种回答
      const speciesHit = findSpeciesInQuery(compact, context);
      if (speciesHit && speciesHit.ids && speciesHit.ids.length) {
        if (speciesHit.ids.length > 1) {
          const names = speciesHit.ids.map(speciesName).filter(Boolean);
          memory.ambiguousIds = speciesHit.ids.slice();
          memory.lastSpeciesId = '';
          memory.lastIntentId = 'species.ambiguous';
          memory.lastQuery = compact;
          const joined = names.join('和');
          const text = `岛上有好几种会被叫作“${speciesHit.alias || '这个简称'}”：${joined}。你想了解哪一种？说名字，或说“第一个/第二个”都行。`;
          memory.lastAnswerText = finishText(text);
          return buildResult(text, 'species.ambiguous', context, { speciesIds: speciesHit.ids, alias: speciesHit.alias || '' });
        }
        const id = speciesHit.ids[0];
        const aspect = aspectOfQuery(compact);
        const text = speciesReply(id, aspect, context);
        if (text) {
          memory.lastSpeciesId = id;
          memory.lastSpeciesAspect = aspect;
          memory.lastIntentId = 'species.' + aspect;
          memory.lastAnswerText = text;
          memory.ambiguousIds = [];
          memory.lastQuery = compact;
          return buildResult(text, 'species.' + aspect, context, { speciesId: id });
        }
      }

      // 上一次是简称歧义（如“壁虎”两种）时，允许用“第一个/第二个”接着选
      if (memory.ambiguousIds.length >= 2) {
        let pick = '';
        if (/第一个|第1个|前者|头一个/.test(compact)) pick = memory.ambiguousIds[0];
        else if (/第二个|第2个|后者/.test(compact)) pick = memory.ambiguousIds[1];
        if (pick && speciesById(pick)) {
          const aspect = aspectOfQuery(compact);
          const text = speciesReply(pick, aspect, context);
          if (text) {
            memory.lastSpeciesId = pick;
            memory.lastSpeciesAspect = aspect;
            memory.lastIntentId = 'species.' + aspect;
            memory.lastAnswerText = text;
            memory.ambiguousIds = [];
            memory.lastQuery = compact;
            return buildResult(text, 'species.' + aspect, context, { speciesId: pick, resolvedFromAlias: true });
          }
        }
      }

      // 没有显式物种名时，解析“它/这个/然后呢/为什么/怎么做”
      const follow = followUpReply(compact, context);
      if (follow) {
        memory.lastQuery = compact;
        const baseIntent = follow.intent.endsWith('.followup')
          ? follow.intent.slice(0, -'.followup'.length)
          : follow.intent;
        memory.lastIntentId = baseIntent;
        memory.lastAnswerText = follow.text;
        if (baseIntent.indexOf('species.') !== 0) {
          memory.lastSpeciesId = '';
          memory.lastSpeciesAspect = '';
          memory.ambiguousIds = [];
        }
        return buildResult(follow.text, follow.intent, context);
      }

      // 一般的问答意图
      const picked = pickIntent(variants, compact);
      if (picked) {
        const def = picked.def;
        let text;
        if (typeof def.answer === 'function') {
          try {
            text = def.answer(context, { raw: rawQuestion, compact, expanded });
          } catch (err) {
            lastError = safeString(err && err.message);
            text = '';
          }
        } else {
          text = def.answer;
        }
        if (text) {
          memory.lastIntentId = def.id;
          memory.lastAnswerText = finishText(text);
          memory.lastQuery = compact;
          // 换到非物种主题后，代词“它/它们”不再默认指向上一次提到的动物
          if (!(def.id.indexOf('species.') === 0)) {
            memory.lastSpeciesId = '';
            memory.lastSpeciesAspect = '';
            memory.ambiguousIds = [];
          }
          return buildResult(text, def.id, context);
        }
      }

      memory.lastQuery = compact;
      memory.lastIntentId = 'fallback.unknown';
      memory.lastSpeciesId = '';
      memory.lastSpeciesAspect = '';
      memory.ambiguousIds = [];
      return buildResult(fallbackText(compact, false), 'fallback.unknown', context, {
        confidence: picked ? 'low' : 'none',
      });
    } catch (err) {
      lastError = safeString(err && err.stack || err && err.message || err);
      try {
        return buildResult(fallbackText(question || '', true), 'fallback.error', context);
      } catch (_) {
        return { text: '我这边刚刚打了个结，先回答不上来。你换个问法再问我一次。', intent: 'fallback.error', suggestions: [] };
      }
    }
  }

  /* ============================================================
   * 初始化 & 导出
   * ============================================================ */

  // 给常用意图补上“然后呢 / 为什么 / 怎么做 / 简单说”等追问素材
  const FOLLOW_UP_MATERIALS = {
    'play.save': {
      then: '存好以后就能放心关页面；下次打开标题页点“继续探索”会读回本机进度。',
      simple: '改动会自动存到本机；想立刻存就按 Ctrl+S。',
      why: '因为存档只在这台浏览器里；换设备或清站点数据后读不到，所以重要进度最好先确认已经保存。',
    },
    'play.pause': {
      then: '按 Esc、再按 P 或点“继续探索”都能恢复；暂停时岛上的时间不会走。',
      simple: '暂停会停住时间、访客和动物，并顺手存档；按 P 或 Esc 恢复。',
    },
    'play.undo': {
      then: '如果只想删掉指定景物，再用“收回”；撤销到底后按钮会变灰。',
    },
    'play.expand': {
      then: '扩完把材料切回水陆或植物继续搭，留意虚线框和 150×150 上限。',
    },
    'build.licenseHow': {
      then: '买完回到材料筐，切到对应分类就能看到新材料；选中后点岛面放置。',
    },
    'build.license': {
      then: '买完在材料筐对应分类里找它，选中后点岛面放置，之后不限量。',
    },
    'animals.howAttract': {
      then: '住处合格后点开信封看线索；点右上角时钟切到 ×5 或 ×10 会更快。',
    },
    'play.clock': {
      then: '点回 ×1 就恢复常速；倍率只影响时间流逝，不会让生境突然变好。',
    },
    'project.research': {
      simple: '来源是上海重点保护野生动物名录、物种数据库资料和 iNaturalist 上海公开观测。',
    },
  };
  for (const [id, extra] of Object.entries(FOLLOW_UP_MATERIALS)) {
    const def = intentById.get(id);
    if (def) Object.assign(def, extra);
  }

  for (const def of intents) {
    if (!def._keywords) def._keywords = extractIntentKeywords(def);
  }

  function getAliasSnapshot(ctx) {
    const map = buildAliasIndex(ctx).map;
    const out = {};
    for (const [alias, ids] of map.entries()) out[alias] = Array.from(ids);
    return out;
  }

  win.LyraLibrary = {
    version: VERSION,
    answer,
    suggestions,
    intents,
    topics: Array.from(new Set(intents.map(def => def.topic))),
    normalizeQuestion,
    expandQuery,
    generalizer: generalizeHint,
    generalizeHint,
    sanitizeAdvice: cleanAdviceText,
    cleanAdviceText,
    readNextAdvice: ctxNextAdvice,
    recommendations: recommendId,
    findSpecies: (question, ctx) => findSpeciesInQuery(normalizeQuestion(question), ctx),
    speciesAliases: getAliasSnapshot,
    aliasSnapshot: getAliasSnapshot,
    speciesById,
    speciesName,
    allSpeciesNames,
    allSpeciesCount: () => getRawSpeciesList().length || DEFAULT_TOTAL,
    plantNames: PLANT_NAMES.slice(),
    plantReplacements: Object.assign({}, PLANT_REPLACEMENTS),
    socialIds: Array.from(socialIds()),
    resetMemory,
    memory: () => Object.assign({}, memory, { ambiguousIds: memory.ambiguousIds.slice() }),
    lastError: () => lastError,
    meta: {
      version: VERSION,
      intentCount: intents.length,
      patternCount: intents.reduce((sum, def) => sum + def.patterns.length, 0),
      maxAnswerLength: MAX_ANSWER_LENGTH,
      topics: Array.from(new Set(intents.map(def => def.topic))),
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);

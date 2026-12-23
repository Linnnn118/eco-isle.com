/* Extra 3.0 plant traits: one plant species is still one functional group for
   the animal engine, but saltmarsh / groundcover / vine need their own visual
   and planting units. The engine scores them through their canonical aliases. */
(function () {
  'use strict';
  const data = window.DEMO;
  if (!data || !data.types || !data.plants) return;
  Object.assign(data.types, {
    groundcover: { name: '苔藓蕨类地被', group: 'plant', measure: 'area', color: '#719260', scoreAs: 'leaf' },
    saltmarsh: { name: '盐沼植物', group: 'plant', measure: 'area', color: '#9d9f66', scoreAs: 'reed' },
    vine: { name: '攀援藤本', group: 'plant', measure: 'count', color: '#4c7752', scoreAs: 'wall' },
  });
  const traits = {
    E01: ['broadleaf', 5, '冠幅约 15–20 m'], E02: ['broadleaf', 3, '冠幅约 10–15 m'],
    E03: ['broadleaf', 3, '冠幅约 8–12 m'], E04: ['broadleaf', 4, '冠幅约 12–16 m'],
    E05: ['broadleaf', 3, '冠幅约 8–12 m'], E06: ['broadleaf', 2, '冠幅约 6–10 m'],
    E07: ['broadleaf', 3, '冠幅约 8–12 m'], E08: ['mixed', 2, '冠幅约 6–10 m'],
    E09: ['bamboo', 2, '竹丛约 3–5 m'], E10: ['shrub', 2, '冠幅约 4–6 m'],
    E11: ['shrub', 1, '冠幅约 2–3 m'], E12: ['shrub', 1, '冠幅约 1–3 m'],
    E13: ['shrub', 1, '冠幅约 1–2 m'], E14: ['shrub', 1, '冠幅约 2–3 m'],
    E15: ['shrub', 1, '冠幅约 1–2 m'], E16: ['paddy', 1, '1 格种植单元（4 m × 4 m）'],
    E17: ['dryfarm', 1, '1 格种植单元（4 m × 4 m）'], E18: ['dryfarm', 1, '1 格种植单元（4 m × 4 m）'],
    E19: ['dryfarm', 1, '1 格种植单元（4 m × 4 m）'], E20: ['grass', 1, '1 格草丛（4 m × 4 m）'],
    E21: ['grass', 1, '1 格草丛（4 m × 4 m）'], E22: ['flower', 1, '1 格花丛（4 m × 4 m）'],
    E23: ['flower', 1, '1 格花丛（4 m × 4 m）'], E24: ['reed', 1, '1 格挺水丛（4 m × 4 m）'],
    E25: ['reed', 1, '1 格挺水丛（4 m × 4 m）'], E26: ['reed', 1, '1 格挺水丛（4 m × 4 m）'],
    E27: ['reed', 1, '1 格湿生丛（4 m × 4 m）'], E28: ['saltmarsh', 1, '1 格盐沼丛（4 m × 4 m）'],
    E29: ['saltmarsh', 1, '1 格盐沼丛（4 m × 4 m）'], E30: ['aquatic', 1, '1 格浮叶斑块（4 m × 4 m）'],
    E31: ['aquatic', 1, '1 格沉水斑块（4 m × 4 m）'], E32: ['aquatic', 1, '1 格沉水斑块（4 m × 4 m）'],
    E33: ['groundcover', 1, '1 格苔藓/蕨类地被（4 m × 4 m）'], E34: ['groundcover', 1, '1 格苔藓/蕨类地被（4 m × 4 m）'],
    E35: ['vine', 1, '1 格墙面攀援（4 m × 4 m）'], E36: ['vine', 1, '1 格墙面攀援（4 m × 4 m）'],
  };

  // Canopy / shrub / herb-ground layers follow the multi-strata model used by
  // forest and urban-forest planting guides. Only light-tolerant species may
  // be added beneath a dense canopy in this simplified island model.
  const stackLayer = {
    10:'shrub', 11:'shrub', 12:'shrub', 13:'shrub', 14:'shrub', 15:'shrub',
    20:'ground', 21:'ground', 22:'ground', 23:'ground', 33:'ground', 34:'ground'
  };
  const understoryEligible = new Set([10, 11, 14, 33, 34]);
  for (const p of data.plants) {
    const [type, footprint, footprintM] = traits[p.code] || ['grass', 1, '1 格（4 m × 4 m）'];
    const number = Number(p.code.slice(1));
    p.type = type;
    p.footprint = type === 'shrub' ? 1 : footprint;
    p.stackLayer = stackLayer[number] || null;
    p.stackUnderstory = understoryEligible.has(number);
    p.role = ({
      broadleaf:'林冠 · 遮荫与筑巢', mixed:'林冠 · 遮荫与筑巢', bamboo:'竹林 · 藏身与避风',
      shrub:'灌丛 · 浆果与隐蔽', paddy:'农田 · 谷物与觅食', dryfarm:'农田 · 谷物与觅食',
      grass:'草甸 · 地面觅食', flower:'花草 · 蜜源与招虫', reed:'湿地 · 巢材与庇护',
      saltmarsh:'盐沼 · 潮间带庇护', aquatic:'水下与浮叶 · 幼体藏身',
      groundcover:'地被 · 保湿与越冬', vine:'攀援 · 墙面遮蔽'
    })[type];
    p.footprintM = footprintM;
    p.icon = `assets/plant-icons/${p.code}.svg`;
  }
})();

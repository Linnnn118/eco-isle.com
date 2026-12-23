// 3.0 Lyra 小屋版：行为观测修订层（加载于 animals.js 之后）
// 行为条目与来源请在 3.0_自由建造_设计与评分表.xlsx 的 11–14 页核查。
(() => {
  const table = window.WILDLIFE_BEHAVIOR;
  if (!table) return;
  const extra = {
  "spring:day": {
    "SHW035": {
      "mode": "bask",
      "type": "晒背",
      "description": "趴在池塘边或水田田埂的向阳泥岸上，身体舒展成浅S形，头微微抬起，借阳光提高体温。",
      "location": "池塘/水田向阳泥岸",
      "area": 1
    },
    "SHW004": {
      "mode": "alert",
      "type": "日间静伏",
      "description": "白天多蜷伏在灌丛或高草的隐蔽处，长耳缓缓转动听声，身体贴地不动；晨昏和夜间才出来取食。",
      "location": "灌丛/草丛隐蔽处",
      "area": 2
    },
    "SHW019": {
      "mode": "nest",
      "type": "衔泥筑巢",
      "description": "从水边衔来湿泥飞回村落，停在屋檐下或墙角，把泥丸一层层垒在旧巢边缘或新巢基部。",
      "location": "村落建筑屋檐/墙角",
      "area": 2
    },
    "SHW028": {
      "mode": "bask",
      "type": "草茎晒背",
      "description": "爬到草茎和灌丛上晒太阳，上午9点到下午3点活动最频繁，遇到惊扰迅速钻入草丛。",
      "location": "高草丛/灌丛茎叶",
      "area": 2
    },
    "SHW006": {
      "location": "阔叶树冠",
      "area": 1,
      "mode": "court",
      "type": "林间鸣叫",
      "description": "停在高高的树冠里，向着林间一声声鸣叫，像在等另一位来客。"
    },
    "SHW011": {
      "location": "高处树冠",
      "area": 1,
      "mode": "court",
      "type": "鸣啭求偶",
      "description": "站在树冠中层，羽毛被阳光照得发亮，唱出婉转的一串音。"
    },
    "SHW020": {
      "location": "灌丛/枝头",
      "area": 1,
      "mode": "forage",
      "type": "集群鸣叫觅食",
      "description": "十数只结成小群，在灌丛和枝头间边鸣叫边找浆果与昆虫，不太怕人，只在相邻树木间短距离飞行。"
    },
    "SHW031": {
      "location": "林下落叶与溪边石块",
      "area": 1,
      "mode": "bask",
      "type": "叶面晒太阳",
      "description": "从落叶缝里探出上半身，把背晒得暖洋洋的。"
    },
    "SHW032": {
      "location": "溪边石堆",
      "area": 1,
      "mode": "bask",
      "type": "溪边晒太阳",
      "description": "趴在溪边石头上，让阳光把鳞片晒得亮亮的。"
    },
    "SHW039": {
      "location": "农田边的草丛",
      "area": 1,
      "mode": "hunt",
      "type": "田间巡猎",
      "description": "贴着田埂的草丛缓缓游动，不时吐吐信子。"
    },
    "SHW014": {
      "location": "林缘高树",
      "area": 1,
      "mode": "nest",
      "type": "筑巢",
      "description": "在树杈间叼来细枝搭巢，几只同伴在旁边的树上跳来跳去。"
    },
    "SHW015": {
      "location": "高大树冠",
      "area": 1,
      "mode": "nest",
      "type": "筑巢",
      "description": "在高树粗枝上整理巢材，黑白长尾一翘一翘。"
    },
    "SHW018": {
      "mode": "nest",
      "type": "衔泥筑巢",
      "description": "从水田、池塘或河岸衔取湿泥和草茎，飞到屋檐下停在墙面上，把泥丸堆砌成杯状巢。",
      "location": "村落建筑屋檐/墙面"
    },
    "SHW010": {
      "mode": "peck",
      "type": "繁殖期敲击",
      "description": "用嘴连续敲击空心树干或粗枝，发出“笃笃”声，宣示领域并吸引配偶。",
      "location": "粗壮树干/枯枝"
    },
    "SHW007": {
      "mode": "forage",
      "type": "春迁停歇",
      "description": "和同伴一起落在浅水滩涂或潮湿草地，排着队把长喙探入泥中寻找水生昆虫和蚌类。",
      "location": "浅水滩涂/潮湿草地"
    },
    "SHW008": {
      "mode": "forage",
      "type": "春迁集群觅食",
      "description": "数只到数十只结成小群，在潮间泥滩上小步快走、低头点食，常与其他滨鹬混群。",
      "location": "潮间泥滩"
    },
    "SHW009": {
      "mode": "forage",
      "type": "春迁集群觅食",
      "description": "成群在潮间泥滩和浅水边低头探食，黑腹先换下冬羽，准备继续北迁。",
      "location": "潮间泥滩/浅水边"
    },
    "SHW021": {
      "mode": "forage",
      "type": "地面觅食",
      "description": "在村边草地和农田间成小群走动，翻找昆虫、蚯蚓和落下的果实，不太怕人。",
      "location": "村边草地/农田"
    },
    "SHW043": {
      "mode": "hunt",
      "type": "日间巡猎",
      "description": "白天在农田水域附近快速游走，追捕蛙类、小鱼和蜥蜴。",
      "location": "农田水域附近"
    },
    "SHW029": {
      "mode": "bask",
      "type": "日间晒背",
      "description": "从石缝或草丛里出来，趴在向阳的土块、石头上晒背，等体温升高后再去捕食。",
      "location": "农田边石堆/草丛"
    },
    "SHW013": {
      "mode": "alert",
      "type": "占区栖枝",
      "description": "站在突出的枯枝、电线或树梢上，尾羽上下摆动，鸣叫宣示领地，并俯视四周寻找猎物。",
      "location": "农田边突出枯枝/电线"
    }
  },
  "spring:night": {
    "SHW031": {
      "location": "落叶与石缝",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "钻进落叶和石头下面，只露出一点尾巴尖。"
    },
    "SHW032": {
      "location": "石堆裂隙",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "钻进石头缝里，尾巴悄悄卷起来。"
    },
    "SHW039": {
      "location": "草根/土缝/石下",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "夜里藏在草根、土缝或石下休息，白天和傍晚才出来活动。"
    },
    "SHW004": {
      "mode": "forage",
      "type": "夜间觅食",
      "description": "夜色中从灌丛里出来，沿固定的兽道小步跳跃，停下来啃食草叶、麦苗和嫩枝。",
      "location": "灌丛/农田边"
    },
    "SHW037": {
      "mode": "hunt",
      "type": "巡猎",
      "description": "夜色中沿着林缘和草丛慢慢游走，吐信子探路，捕食鼠类和小蜥蜴。",
      "location": "林缘/田野草丛"
    },
    "SHW041": {
      "mode": "hunt",
      "type": "夜间捕食",
      "description": "傍晚和夜间沿墙根、石堆慢慢游走，捕食蛙类、蜥蜴和鼠类。",
      "location": "村落石堆/墙根"
    },
    "SHW045": {
      "mode": "ambush",
      "type": "伏击",
      "description": "春夜守在洞口、石缝或枯木旁，盘起身体，等蛙类或鼠类经过时突然出击。",
      "location": "洞口/石缝/枯木旁"
    },
    "SHW047": {
      "mode": "court",
      "type": "夜间鸣叫",
      "description": "雄蛙在夜晚聚集到稻田、田埂草丛和灌木叶上鸣叫，鸣囊鼓动，吸引雌蛙。",
      "location": "稻田/田埂草丛/灌木叶"
    }
  },
  "springRain:day": {
    "SHW036": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到溪边石块下或岸边落叶层里，身体盘成一团，等雨停后再回到溪水中。",
      "location": "溪边石下/落叶层",
      "area": 4
    },
    "SHW006": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子躲进叶丛，只偶尔探出头看雨停没停。"
    },
    "SHW011": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "安静地停在密叶里，让雨珠从头顶滚落。"
    },
    "SHW020": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "把羽毛蓬松地撑开，躲进灌丛里等雨小一点。"
    },
    "SHW031": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "躲进石缝里，只探出小脑袋看看雨停没有。"
    },
    "SHW032": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "躲进石缝躲雨，小脑袋左右张望。"
    },
    "SHW039": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "盘在草根边避雨，信子偶尔轻轻一吐。"
    },
    "SHW014": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "把羽毛蓬松地收起来，躲在树冠内侧等雨小一点。"
    },
    "SHW015": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "安静地停在浓密的枝丛里，偶尔抖掉身上的雨珠。"
    },
    "SHW018": {
      "mode": "hunt",
      "type": "雨中飞行捕食",
      "description": "下着雨仍贴着田野和村落上空飞行，张口捕食低飞的蚊蝇；雨停后也会到灌木边赶出藏着的飞虫。",
      "location": "村落/田野上空"
    }
  },
  "springRain:night": {
    "SHW047": {
      "mode": "court",
      "type": "雨夜鸣叫",
      "description": "雄蛙在雨夜聚集到稻田、田埂草丛或灌木叶上鸣叫，鸣囊鼓起，声音连成一片；雌蛙循声靠近。",
      "location": "稻田/田埂草丛/灌木叶面",
      "area": 1
    },
    "SHW042": {
      "mode": "hunt",
      "type": "雨夜活动",
      "description": "在雨夜的池塘边草丛和浅水交界处活动，寻找蛙类；水位上涨时向岸边高处移动。",
      "location": "池塘边草丛/浅水交界",
      "area": 1
    }
  },
  "summer:day": {
    "SHW035": {
      "mode": "swim",
      "type": "游泳",
      "description": "在晴暖的浅水区游动，头颈露出水面；受惊时迅速潜入水下。",
      "location": "池塘/沟渠浅水区",
      "area": 1
    },
    "SHW014": {
      "location": "林缘草地与树冠",
      "area": 1,
      "mode": "forage",
      "type": "林缘觅食",
      "description": "从枝头落到林缘草地，啄食草籽和昆虫，再飞回树上。"
    },
    "SHW006": {
      "location": "芦苇荡上方/高枝",
      "area": 1,
      "mode": "alert",
      "type": "寻找寄主巢",
      "description": "停在芦苇荡上方的高枝或电线上，俯身张望，寻找东方大苇莺的巢，伺机产卵寄生。"
    },
    "SHW011": {
      "location": "树冠枝叶间",
      "area": 1,
      "mode": "nest",
      "type": "育雏",
      "description": "在枝叶间来回忙碌，把找来的小虫带回巢里。"
    },
    "SHW020": {
      "location": "灌丛深处",
      "area": 1,
      "mode": "nest",
      "type": "育雏",
      "description": "在灌丛间来回叼食，翅膀带着一点匆忙。"
    },
    "SHW031": {
      "location": "林下落叶层",
      "area": 1,
      "mode": "forage",
      "type": "落叶间觅食",
      "description": "贴着湿润的落叶爬行，偶尔停下来嗅嗅小虫的味道。"
    },
    "SHW032": {
      "location": "阴湿草丛",
      "area": 1,
      "mode": "forage",
      "type": "草丛觅食",
      "description": "在潮湿的草丛里轻快地钻来钻去，寻找小虫。"
    },
    "SHW039": {
      "location": "田野草丛",
      "area": 1,
      "mode": "hunt",
      "type": "草丛潜行",
      "description": "在茂密的草丛里绕出弯弯的路线，像一根会移动的绳子。"
    },
    "SHW015": {
      "location": "草地与农田边",
      "area": 1,
      "mode": "forage",
      "type": "地面觅食",
      "description": "落到草地和菜地边，一跳一跳地翻找昆虫和草籽。"
    },
    "SHW019": {
      "mode": "nest",
      "type": "集群育雏",
      "description": "几只到十几只结成小群，在村落上空来回飞行，把昆虫带回屋檐下成排的泥巢里喂雏。",
      "location": "村落屋檐/墙面"
    },
    "SHW017": {
      "mode": "nest",
      "type": "苇丛育雏",
      "description": "在芦苇秆围成的深杯巢边来回，把昆虫带回巢中喂雏，巢距水面约1.2—1.5米。",
      "location": "芦苇丛中上部"
    },
    "SHW028": {
      "mode": "forage",
      "type": "草丛追虫",
      "description": "在草丛和灌丛之间轻快地跑动，时而停下晒太阳，追捕小型昆虫，午间活动最旺。",
      "location": "高草丛/灌丛"
    },
    "SHW021": {
      "mode": "forage",
      "type": "地面觅食",
      "description": "几只到十几只在草地、菜地和屋旁走动，翻找蚯蚓、昆虫和成熟野果，傍晚飞回树梢夜宿。",
      "location": "草地/菜地/屋旁"
    },
    "SHW004": {
      "mode": "alert",
      "type": "日间静伏",
      "description": "白天伏在灌丛的阴凉处，耳朵仍竖着听声，不轻易离开隐蔽点；取食集中在晨昏和夜间。",
      "location": "灌丛阴凉处"
    },
    "SHW043": {
      "mode": "hunt",
      "type": "日间巡猎",
      "description": "夏日白天在湿润的田埂和草丛间巡游，行动迅速，靠视觉和信子定位蛙类。",
      "location": "田埂/湿地草丛"
    },
    "SHW036": {
      "mode": "swim",
      "type": "水中巡游",
      "description": "白天在清溪或水田的浅水里蜿蜒游动，头颈露出水面，寻找蛙类和蝌蚪。",
      "location": "山区溪流/水田浅水"
    },
    "SHW029": {
      "mode": "forage",
      "type": "草丛觅食",
      "description": "在草丛、落叶和石缝间穿行，寻找鼠妇、昆虫和蚯蚓；行动时尾部轻摆。",
      "location": "草丛/落叶层/石缝"
    },
    "SHW010": {
      "mode": "peck",
      "type": "凿木取食",
      "description": "沿着树干向上攀，用强直的嘴凿开树皮，寻找藏在木质部里的昆虫幼虫。",
      "location": "粗壮树干"
    }
  },
  "summer:night": {
    "SHW021": {
      "mode": "roost",
      "type": "夜宿",
      "description": "傍晚结群飞到村边的大树或竹林，停在树冠、屋脊或竹丛里挤在一起过夜。",
      "location": "村边大树/竹林/屋脊",
      "area": 3
    },
    "SHW027": {
      "mode": "ambush",
      "type": "守灯捕食",
      "description": "身体扁平贴在路灯旁的墙壁上，四肢张开，尾巴轻轻摆动，等待飞虫靠近。",
      "location": "建筑外墙",
      "area": 3
    },
    "SHW031": {
      "location": "石缝",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "夜晚躲进石缝，安安静静地休息。"
    },
    "SHW032": {
      "location": "石堆下",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "在石下躲好，等天亮再出来。"
    },
    "SHW039": {
      "location": "草根/土缝/石下",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "夜里藏在草根、土缝或石下休息，白天和傍晚才出来活动。"
    },
    "SHW004": {
      "mode": "forage",
      "type": "夜间觅食",
      "description": "入夜后在灌丛与农田之间跳跃，吃草叶和嫩枝；清晨前沿原路回到白天的隐蔽处。",
      "location": "灌丛/农田边"
    },
    "SHW041": {
      "mode": "hunt",
      "type": "夜间捕食",
      "description": "夏夜在村落石堆、草丛和水边活动，循着气味寻找蛙类和小鼠，动作比白天更活跃。",
      "location": "石堆/草丛/水边"
    },
    "SHW045": {
      "mode": "ambush",
      "type": "伏击",
      "description": "夏夜在稻田边、沟渠旁盘成蚊香状，头微微抬起，保持静止等待猎物接近。",
      "location": "稻田/沟渠旁"
    }
  },
  "autumn:day": {
    "SHW004": {
      "mode": "alert",
      "type": "日间静伏",
      "description": "白天伏在灌丛阴影下，偶尔换个更隐蔽的位置，几乎不进食；草籽、嫩叶多在夜间取食。",
      "location": "灌丛阴影下",
      "area": 2
    },
    "SHW020": {
      "location": "浆果灌丛",
      "area": 1,
      "mode": "forage",
      "type": "结群觅食",
      "description": "几只一起在枝头和灌丛间找浆果，叽叽喳喳地商量。"
    },
    "SHW031": {
      "location": "溪边卵石",
      "area": 1,
      "mode": "bask",
      "type": "石上晒太阳",
      "description": "趴在溪边的小石头上，尾巴也懒懒地摊开。"
    },
    "SHW032": {
      "location": "荒石堆",
      "area": 1,
      "mode": "bask",
      "type": "石堆晒太阳",
      "description": "从石堆缝里探出头，整只趴成一条晒暖的小铜片。"
    },
    "SHW039": {
      "location": "田地与草坡",
      "area": 1,
      "mode": "hunt",
      "type": "收割后巡猎",
      "description": "在收割后的田野上慢慢游过，寻找田鼠留下的气味。"
    },
    "SHW014": {
      "location": "林缘、农田边",
      "area": 1,
      "mode": "forage",
      "type": "结群觅食",
      "description": "在树冠与草地间来回，几只在田边找浆果和草籽。"
    },
    "SHW015": {
      "location": "农田与林缘",
      "area": 1,
      "mode": "forage",
      "type": "田野觅食",
      "description": "在收割后的田边和树冠之间来回，寻找草籽和小虫。"
    },
    "SHW018": {
      "mode": "hunt",
      "type": "集群南迁",
      "description": "繁殖结束后，成鸟和幼鸟在田野、河岸上空集结盘旋，顺风飞向南方越冬地。",
      "location": "田野/河岸上空"
    },
    "SHW019": {
      "mode": "hunt",
      "type": "集群南迁",
      "description": "秋末结群在原野上空飞行、捕食，或停在电线上互相靠近；随后成大群南迁。",
      "location": "原野上空/电线"
    },
    "SHW007": {
      "mode": "forage",
      "type": "秋迁觅食",
      "description": "在浅水或湿泥滩上慢慢走动，把长喙探进泥里寻找底栖动物，为南迁补充能量。",
      "location": "浅水滩涂"
    },
    "SHW028": {
      "mode": "bask",
      "type": "秋季晒背",
      "description": "天气转凉后多在向阳草坡和草茎上晒背，活动时间缩短；气温降到约11℃时进入冬眠。",
      "location": "向阳草坡/草茎"
    },
    "SHW029": {
      "mode": "bask",
      "type": "秋季晒背",
      "description": "秋日天凉后更多在向阳石面和土埂上晒背，捕食时间缩短，准备进入越冬状态。",
      "location": "向阳石面/土埂"
    },
    "SHW013": {
      "mode": "forage",
      "type": "停栖巡猎",
      "description": "在田野边的枯枝和灌丛顶端停留，伺机扑向昆虫、小型鸟类或鼠类，有时把猎物挂在荆棘上。",
      "location": "农田边枯枝/灌丛顶端"
    },
    "SHW011": {
      "mode": "forage",
      "type": "迁徙前树冠觅食",
      "description": "在高大阔叶树的树冠层来回寻找毛虫，很少下到地面；9—10月开始向南迁徙。",
      "location": "阔叶树冠层"
    }
  },
  "autumn:night": {
    "SHW031": {
      "location": "林下落叶",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "在落叶下蜷成一小团，等清晨再来晒太阳。"
    },
    "SHW032": {
      "location": "石堆裂隙",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "石缝里的夜晚很安静，它一动不动。"
    },
    "SHW039": {
      "location": "草根/土缝/石下",
      "area": 1,
      "mode": "hide",
      "type": "夜间隐蔽",
      "description": "夜里藏在草根、土缝或石下休息，白天和傍晚才出来活动。"
    },
    "SHW004": {
      "mode": "forage",
      "type": "夜间觅食",
      "description": "秋夜里在灌丛边缘活动，取食草籽、嫩叶和灌丛枝叶，白天则回到同一片灌丛休息。",
      "location": "灌丛边缘/草地"
    },
    "SHW037": {
      "mode": "hunt",
      "type": "巡猎",
      "description": "秋夜在村落边和草丛中巡游，捕食鼠类、蜥蜴等，活动一段时间后回到隐蔽处。",
      "location": "村边/田野草丛"
    }
  },
  "autumnRain:day": {
    "SHW006": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子躲进叶丛，只偶尔探出头看雨停没停。"
    },
    "SHW011": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "安静地停在密叶里，让雨珠从头顶滚落。"
    },
    "SHW020": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "把羽毛蓬松地撑开，躲进灌丛里等雨小一点。"
    },
    "SHW031": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "躲进石缝里，只探出小脑袋看看雨停没有。"
    },
    "SHW032": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "躲进石缝躲雨，小脑袋左右张望。"
    },
    "SHW039": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "盘在草根边避雨，信子偶尔轻轻一吐。"
    },
    "SHW014": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "把羽毛蓬松地收起来，躲在树冠内侧等雨小一点。"
    },
    "SHW015": {
      "location": "枝叶或缝隙内侧",
      "area": 1,
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "安静地停在浓密的枝丛里，偶尔抖掉身上的雨珠。"
    }
  },
  "winterSnow:day": {
    "SHW004": {
      "mode": "alert",
      "type": "雪地隐匿",
      "description": "雪天多躲在灌丛或雪堆背风面，偶尔在雪面留下跳跃足迹；夜间才出来刨雪觅食。",
      "location": "灌丛/雪堆背风面",
      "area": 2
    },
    "SHW015": {
      "location": "积雪的农田与树梢",
      "area": 1,
      "mode": "forage",
      "type": "雪中觅食",
      "description": "踩在雪边和低枝上，寻找露出的草籽。"
    },
    "SHW020": {
      "location": "积雪的浆果枝",
      "area": 1,
      "mode": "forage",
      "type": "雪枝啄果",
      "description": "顶着雪粒跳到挂雪的枝头，啄一口红果再抖抖羽毛。"
    },
    "SHW014": {
      "location": "积雪的林缘与田边",
      "area": 1,
      "mode": "forage",
      "type": "雪地觅食",
      "description": "落在雪边的草地和枝头，啄食露出的草籽。"
    }
  },
  "winterSnow:night": {
    "SHW003": {
      "mode": "hibernate",
      "type": "冬季少动",
      "description": "雪夜多半留在洞穴里，活动明显减少，偶尔到洞口嗅探一下。",
      "location": "林地土穴口",
      "area": 4
    },
    "SHW004": {
      "mode": "forage",
      "type": "雪夜觅食",
      "description": "夜色里踏雪出来，用前爪刨开积雪找草根和灌丛嫩枝，惊觉时迅速跳回灌丛。",
      "location": "积雪的灌丛/农田边"
    },
    "SHW037": {
      "mode": "hibernate",
      "type": "越冬",
      "description": "雪夜仍在洞穴深处冬眠，不外出活动；待春季气温回升才结束越冬。",
      "location": "林下土穴/石缝"
    },
    "SHW046": {
      "mode": "hibernate",
      "type": "越冬",
      "description": "雪夜藏在洞穴或淤泥深处越冬，身体蜷缩，直到春天解冻后才重新出蛰。",
      "location": "土洞/石缝/水底淤泥"
    }
  },
  "winterSun:day": {
    "SHW020": {
      "location": "向阳的枝头",
      "area": 1,
      "mode": "forage",
      "type": "枝头觅食",
      "description": "缩成圆滚滚的一团，在冬日的枝头上啄食剩下的果实。"
    },
    "SHW014": {
      "location": "向阳树丛与田边",
      "area": 1,
      "mode": "forage",
      "type": "冬日觅食",
      "description": "在向阳的枝头和地面翻找草籽、残果。"
    },
    "SHW015": {
      "location": "向阳林地与田边",
      "area": 1,
      "mode": "forage",
      "type": "冬日觅食",
      "description": "在枝头与地面间穿梭，翻找剩下的果实和草籽。"
    },
    "SHW008": {
      "mode": "roost",
      "type": "冬季集群停歇",
      "description": "一部分个体在上海沿海越冬，退潮时在泥滩上觅食，高潮时挤在岸边高处休息。",
      "location": "沿海泥滩/高潮停歇处"
    },
    "SHW004": {
      "mode": "alert",
      "type": "日间静伏",
      "description": "冬日白天多蜷在背风的灌丛里晒太阳，保持警惕；夜里才出来取食。",
      "location": "背风灌丛"
    }
  },
  "winterSun:night": {
    "SHW028": {
      "mode": "hibernate",
      "type": "越冬",
      "description": "藏在草根、土缝或落叶下的隐蔽处越冬，气温回升到适宜范围后才重新出来活动。",
      "location": "草根/土缝/落叶下"
    },
    "SHW004": {
      "mode": "forage",
      "type": "夜间觅食",
      "description": "冬夜仍会出来啃食残存的草根、嫩枝和灌丛树皮，在雪地上留下一串串跳跃足迹。",
      "location": "灌丛/农田边"
    },
    "SHW037": {
      "mode": "hibernate",
      "type": "越冬",
      "description": "钻进石缝或土穴深处越冬，常与同种或赤链蛇共用越冬洞，身体盘紧不动。",
      "location": "石缝/土穴/其他动物洞穴"
    },
    "SHW001": {
      "mode": "hibernate",
      "type": "冬眠",
      "description": "在落叶堆或洞穴深处蜷成一个刺球冬眠，呼吸和心跳变慢，直到春季气温回升才苏醒。",
      "location": "落叶堆深处/洞穴"
    },
    "SHW046": {
      "mode": "hibernate",
      "type": "越冬",
      "description": "躲进土洞、石缝或水底淤泥中越冬，低温期间不活动，待气温回升后回到浅水边繁殖。",
      "location": "土洞/石缝/水底淤泥"
    }
  },
  "summerRain:day": {
    "SHW018": {
      "mode": "hunt",
      "type": "雨中飞行捕食",
      "description": "雨中仍在低空来回，捕食被雨打湿而低飞的昆虫，偶尔掠过草尖和屋瓦上方。",
      "location": "田野/村落上空"
    },
    "SHW007": {
      "mode": "forage",
      "type": "雨中觅食",
      "description": "在细雨中的浅水滩涂继续用长喙探泥，寻找被雨水带上来的水生昆虫和蚌类。",
      "location": "浅水滩涂",
      "area": 1
    },
    "SHW035": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW013": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW005": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW014": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW040": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW038": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW044": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW047": {
      "mode": "shelter",
      "type": "雨中隐蔽",
      "description": "雨天躲在草丛、石缝或叶背下，保持皮肤湿润。",
      "location": "田埂/草丛/浅水边",
      "area": 1
    },
    "SHW006": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW011": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW020": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW031": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW032": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW039": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW015": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW019": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW017": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    },
    "SHW028": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW021": {
      "mode": "roost",
      "type": "雨夜停歇",
      "description": "缩着脖子停在浓密的枝叶内侧，羽毛略蓬松，偶尔抖掉雨珠，等天亮或雨小再活动。",
      "location": "浓密枝叶/巢边",
      "area": 1
    },
    "SHW004": {
      "mode": "alert",
      "type": "雨中静伏",
      "description": "雨天白天更久地留在灌丛深处避雨，偶尔在雨停间隙到边缘活动。",
      "location": "灌丛深处",
      "area": 1
    },
    "SHW043": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW036": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW029": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW010": {
      "mode": "shelter",
      "type": "雨中停歇",
      "description": "缩起脖子停在浓密的枝叶里，羽毛略蓬松，等雨小一点再出来觅食。",
      "location": "浓密枝叶/树冠内侧",
      "area": 1
    }
  },
  "summerRain:night": {
    "SHW047": {
      "mode": "court",
      "type": "雨夜鸣叫",
      "description": "雨夜雄蛙在稻田和灌丛间高声鸣叫，雌蛙循声而来；雨停后仍会继续活动一段时间。",
      "location": "稻田/田埂草丛/灌木叶"
    },
    "SHW046": {
      "mode": "hunt",
      "type": "雨夜活动",
      "description": "雨夜在池塘边和草丛间活动，捕食被雨水惊出的昆虫；雄蟾蜍也会在雨后鸣叫。",
      "location": "池塘边/潮湿草丛",
      "area": 1
    },
    "SHW001": {
      "mode": "forage",
      "type": "雨中觅食",
      "description": "雨夜仍在草丛和落叶层里嗅探，寻找蚯蚓和昆虫；雨水打湿地面时更容易找到猎物。",
      "location": "农田边/草地",
      "area": 1
    },
    "SHW021": {
      "mode": "roost",
      "type": "雨夜停歇",
      "description": "缩着脖子停在浓密的枝叶内侧，羽毛略蓬松，偶尔抖掉雨珠，等天亮或雨小再活动。",
      "location": "浓密枝叶/巢边",
      "area": 1
    },
    "SHW027": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW037": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW031": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW032": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW039": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW004": {
      "mode": "forage",
      "type": "雨夜觅食",
      "description": "雨夜仍会出外取食，沿灌丛和农田边小步跳跃，雨后留下清晰脚印。",
      "location": "灌丛/农田边",
      "area": 1
    },
    "SHW041": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    },
    "SHW045": {
      "mode": "shelter",
      "type": "躲雨",
      "description": "躲到石缝、落叶层或草根下，身体蜷紧，等雨停后再出来。",
      "location": "石缝/落叶层/草根",
      "area": 1
    }
  }
};
  for (const [phase, group] of Object.entries(extra)) {
    if (!table[phase]) table[phase] = {};
    Object.assign(table[phase], group);
  }
})();

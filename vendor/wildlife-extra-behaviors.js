// Extra behavior notes: six species that the original season table did not
// list, plus expanded day activities for magpies / azure-winged magpies.
// Loaded after animals.js on purpose: animals.js snapshots the original
// scheduled species set at load time. New species added here therefore add
// behavior text without changing visibility, while the already-scheduled
// magpie species can gain extra presets here.
(() => {
  const table = window.WILDLIFE_BEHAVIOR;
  if (!table) return;
  const put = (phase, id, entry) => {
    if (!table[phase]) table[phase] = {};
    table[phase][id] = { location: '', area: 1, ...entry };
  };
  const rain = (id, description) => {
    put('springRain:day', id, { mode: 'shelter', type: '雨中停歇', description, location: '枝叶或缝隙内侧' });
    put('autumnRain:day', id, { mode: 'shelter', type: '雨中停歇', description, location: '枝叶或缝隙内侧' });
  };

  put('spring:day','SHW006',{mode:'court',type:'林间鸣叫',description:'停在高高的树冠里，向着林间一声声鸣叫，像在等另一位来客。',location:'阔叶树冠'});
  put('summer:day','SHW006',{mode:'court',type:'林间鸣叫',description:'藏在浓密的枝叶里，慢慢地唱着“布谷、布谷”。',location:'阔叶树冠'});
  rain('SHW006','缩起脖子躲进叶丛，只偶尔探出头看雨停没停。');

  put('spring:day','SHW011',{mode:'court',type:'鸣啭求偶',description:'站在树冠中层，羽毛被阳光照得发亮，唱出婉转的一串音。',location:'高处树冠'});
  put('summer:day','SHW011',{mode:'nest',type:'育雏',description:'在枝叶间来回忙碌，把找来的小虫带回巢里。',location:'树冠枝叶间'});
  rain('SHW011','安静地停在密叶里，让雨珠从头顶滚落。');

  put('spring:day','SHW020',{mode:'court',type:'枝头鸣叫',description:'站在枝头轻轻翘尾，和同伴一唱一和。',location:'灌丛与乔木枝头'});
  put('summer:day','SHW020',{mode:'nest',type:'育雏',description:'在灌丛间来回叼食，翅膀带着一点匆忙。',location:'灌丛深处'});
  put('autumn:day','SHW020',{mode:'forage',type:'结群觅食',description:'几只一起在枝头和灌丛间找浆果，叽叽喳喳地商量。',location:'浆果灌丛'});
  put('winterSun:day','SHW020',{mode:'forage',type:'枝头觅食',description:'缩成圆滚滚的一团，在冬日的枝头上啄食剩下的果实。',location:'向阳的枝头'});
  put('winterSnow:day','SHW020',{mode:'forage',type:'雪枝啄果',description:'顶着雪粒跳到挂雪的枝头，啄一口红果再抖抖羽毛。',location:'积雪的浆果枝'});
  rain('SHW020','把羽毛蓬松地撑开，躲进灌丛里等雨小一点。');

  put('spring:day','SHW031',{mode:'bask',type:'叶面晒太阳',description:'从落叶缝里探出上半身，把背晒得暖洋洋的。',location:'林下落叶与溪边石块'});
  put('summer:day','SHW031',{mode:'forage',type:'落叶间觅食',description:'贴着湿润的落叶爬行，偶尔停下来嗅嗅小虫的味道。',location:'林下落叶层'});
  put('autumn:day','SHW031',{mode:'bask',type:'石上晒太阳',description:'趴在溪边的小石头上，尾巴也懒懒地摊开。',location:'溪边卵石'});
  put('spring:night','SHW031',{mode:'hide',type:'夜间隐蔽',description:'钻进落叶和石头下面，只露出一点尾巴尖。',location:'落叶与石缝'});
  put('summer:night','SHW031',{mode:'hide',type:'夜间隐蔽',description:'夜晚躲进石缝，安安静静地休息。',location:'石缝'});
  put('autumn:night','SHW031',{mode:'hide',type:'夜间隐蔽',description:'在落叶下蜷成一小团，等清晨再来晒太阳。',location:'林下落叶'});
  rain('SHW031','躲进石缝里，只探出小脑袋看看雨停没有。');

  put('spring:day','SHW032',{mode:'bask',type:'溪边晒太阳',description:'趴在溪边石头上，让阳光把鳞片晒得亮亮的。',location:'溪边石堆'});
  put('summer:day','SHW032',{mode:'forage',type:'草丛觅食',description:'在潮湿的草丛里轻快地钻来钻去，寻找小虫。',location:'阴湿草丛'});
  put('autumn:day','SHW032',{mode:'bask',type:'石堆晒太阳',description:'从石堆缝里探出头，整只趴成一条晒暖的小铜片。',location:'荒石堆'});
  put('spring:night','SHW032',{mode:'hide',type:'夜间隐蔽',description:'钻进石头缝里，尾巴悄悄卷起来。',location:'石堆裂隙'});
  put('summer:night','SHW032',{mode:'hide',type:'夜间隐蔽',description:'在石下躲好，等天亮再出来。',location:'石堆下'});
  put('autumn:night','SHW032',{mode:'hide',type:'夜间隐蔽',description:'石缝里的夜晚很安静，它一动不动。',location:'石堆裂隙'});
  rain('SHW032','躲进石缝躲雨，小脑袋左右张望。');

  put('spring:day','SHW039',{mode:'hunt',type:'田间巡猎',description:'贴着田埂的草丛缓缓游动，不时吐吐信子。',location:'农田边的草丛'});
  put('summer:day','SHW039',{mode:'hunt',type:'草丛潜行',description:'在茂密的草丛里绕出弯弯的路线，像一根会移动的绳子。',location:'田野草丛'});
  put('autumn:day','SHW039',{mode:'hunt',type:'收割后巡猎',description:'在收割后的田野上慢慢游过，寻找田鼠留下的气味。',location:'田地与草坡'});
  put('spring:night','SHW039',{mode:'hunt',type:'夜行巡猎',description:'月色下沿着田埂游走，信子一吐一吐地探路。',location:'田埂与草丛'});
  put('summer:night','SHW039',{mode:'hunt',type:'夜行巡猎',description:'夜间从草根边滑过，动作轻得几乎听不见。',location:'湿润的草丛'});
  put('autumn:night','SHW039',{mode:'hunt',type:'夜行巡猎',description:'在秋夜的田边慢慢巡一圈，才回到草里休息。',location:'田地边'});
  rain('SHW039','盘在草根边避雨，信子偶尔轻轻一吐。');

  // Magpies and azure-winged magpies were previously tied to one branch for
  // every season. Give them nest and ground activities during the day.
  put('spring:day','SHW014',{mode:'nest',type:'筑巢',description:'在树杈间叼来细枝搭巢，几只同伴在旁边的树上跳来跳去。',location:'林缘高树'});
  put('summer:day','SHW014',{mode:'forage',type:'林缘觅食',description:'从枝头落到林缘草地，啄食草籽和昆虫，再飞回树上。',location:'林缘草地与树冠'});
  put('autumn:day','SHW014',{mode:'forage',type:'结群觅食',description:'在树冠与草地间来回，几只在田边找浆果和草籽。',location:'林缘、农田边'});
  put('winterSun:day','SHW014',{mode:'forage',type:'冬日觅食',description:'在向阳的枝头和地面翻找草籽、残果。',location:'向阳树丛与田边'});
  put('winterSnow:day','SHW014',{mode:'forage',type:'雪地觅食',description:'落在雪边的草地和枝头，啄食露出的草籽。',location:'积雪的林缘与田边'});
  rain('SHW014','把羽毛蓬松地收起来，躲在树冠内侧等雨小一点。');

  put('spring:day','SHW015',{mode:'nest',type:'筑巢',description:'在高树粗枝上整理巢材，黑白长尾一翘一翘。',location:'高大树冠'});
  put('summer:day','SHW015',{mode:'forage',type:'地面觅食',description:'落到草地和菜地边，一跳一跳地翻找昆虫和草籽。',location:'草地与农田边'});
  put('autumn:day','SHW015',{mode:'forage',type:'田野觅食',description:'在收割后的田边和树冠之间来回，寻找草籽和小虫。',location:'农田与林缘'});
  put('winterSun:day','SHW015',{mode:'forage',type:'冬日觅食',description:'在枝头与地面间穿梭，翻找剩下的果实和草籽。',location:'向阳林地与田边'});
  put('winterSnow:day','SHW015',{mode:'forage',type:'雪中觅食',description:'踩在雪边和低枝上，寻找露出的草籽。',location:'积雪的农田与树梢'});
  rain('SHW015','安静地停在浓密的枝丛里，偶尔抖掉身上的雨珠。');
})();

(() => {
  const SPECIES=window.DEMO.species.map(sp=>({...sp,scientificName:sp.latin}));
  const wall=document.querySelector('#caretaker-wall');
  if(!wall)return;
  const shelf=wall.querySelector('#wall-shelf');
  const caption=wall.querySelector('#wall-caption');
  const filters=wall.querySelector('#wall-groups');
  const groups=[...new Set(SPECIES.map(animal=>animal.group))];
  const defaultCaption='把鼠标移到书脊上，翻开一本档案';
  let cards=[],active=-1;

  function hslToRgb(hue,saturation,lightness){
    saturation/=100;lightness/=100;
    const k=value=>(value+hue/30)%12;
    const a=saturation*Math.min(lightness,1-lightness);
    const f=value=>lightness-a*Math.max(-1,Math.min(k(value)-3,Math.min(9-k(value),1)));
    return [f(0),f(8),f(4)];
  }
  function bookPalette(index){
    const hue=(index*137.507764+18)%360;
    const saturation=40+((index*5)%4)*3;
    const lightness=38+((index*3)%4)*2.5;
    const [red,green,blue]=hslToRgb(hue,saturation,lightness);
    const linear=value=>value<=.04045?value/12.92:Math.pow((value+.055)/1.055,2.4);
    const luminance=.2126*linear(red)+.7152*linear(green)+.0722*linear(blue);
    const dark=luminance>.35;
    return {
      cloth:`hsl(${hue.toFixed(1)}, ${saturation}%, ${lightness}%)`,
      spineInk:dark?'#302317':'#f8eed8',
      spineShadow:dark?'none':'0 1px 1px rgba(0,0,0,.32)'
    };
  }

  function defaultCaptionText(){
    caption.textContent=cards.length?defaultCaption:'尚未记录动物，找到并点中访客后即可查阅档案。';
  }
  function openCard(index){
    if(!cards.length)return;
    active=(index+cards.length)%cards.length;
    cards.forEach((card,cardIndex)=>card.classList.toggle('is-open',cardIndex===active));
    caption.textContent=cards[active].dataset.caption;
  }
  function closeCard(card){
    card.classList.remove('is-open');
    if(!cards.some(item=>item.classList.contains('is-open'))){
      active=-1;
      defaultCaptionText();
    }
  }
  function select(index,focus=false){
    if(!cards.length)return;
    const next=(index+cards.length)%cards.length;
    openCard(next);
    const card=cards[next];
    if(focus)card.focus({preventScroll:true});
    const row=card.closest('.wall-row');
    if(row){
      const left=card.offsetLeft-(row.clientWidth-card.offsetWidth)/2;
      row.scrollTo({left,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  }

  function makeCard(animal,index){
    const palette=bookPalette(index);
    const card=document.createElement('button');
    card.type='button';
    card.className='wall-card';
    card.style.setProperty('--cloth',palette.cloth);
    card.style.setProperty('--spine-ink',palette.spineInk);
    card.style.setProperty('--spine-shadow',palette.spineShadow);
    card.dataset.caption=animal.name+' · '+animal.scientificName;
    card.setAttribute('aria-label','打开'+animal.name+'的物种资料');

    const spine=document.createElement('span');
    spine.className='wall-spine';
    spine.textContent=animal.name;
    spine.setAttribute('aria-hidden','true');

    const cover=document.createElement('span');
    cover.className='wall-cover';
    cover.setAttribute('aria-hidden','true');
    const art=document.createElement('span');
    art.className='wall-cover-art';
    if(typeof drawJournalAnimal==='function')art.append(drawJournalAnimal(index,true));
    const name=document.createElement('span');
    name.className='wall-cover-name';
    name.textContent=animal.name;
    const latin=document.createElement('span');
    latin.className='wall-cover-latin';
    latin.textContent=animal.scientificName;
    cover.append(art,name,latin);
    card.append(spine,cover);

    const cardIndex=cards.length;
    cards.push(card);
    card.addEventListener('pointerenter',()=>openCard(cardIndex));
    card.addEventListener('pointerleave',()=>{
      if(document.activeElement!==card)closeCard(card);
    });
    card.addEventListener('focus',()=>openCard(cardIndex));
    card.addEventListener('blur',()=>{
      if(!card.matches(':hover'))closeCard(card);
    });
    card.addEventListener('click',()=>window.openIslandRecord(animal.id));
    return card;
  }

  function buildShelf(){
    cards=[];active=-1;defaultCaptionText();
    const sections=groups.map(groupName=>{
      const section=document.createElement('section');
      section.className='wall-section';
      section.dataset.group=groupName;
      const label=document.createElement('div');
      label.className='wall-section-label';
      label.textContent=groupName;
      const row=document.createElement('div');
      row.className='wall-row';
      row.setAttribute('aria-label',groupName+'的物种图书');
      const members=SPECIES.map((animal,index)=>({animal,index}))
        .filter(item=>item.animal.group===groupName && window.wildlifeDiscoveries.has(item.animal.id));
      for(const {animal,index} of members)row.append(makeCard(animal,index));
      section.append(label,row);
      return section;
    });
    shelf.replaceChildren(...sections);
  }
  function showGroup(group){
    if(!cards.length)buildShelf();
    filters.querySelectorAll('button').forEach(button=>
      button.setAttribute('aria-pressed',String(button.dataset.group===group)));
    const section=group?[...shelf.querySelectorAll('.wall-section')]
      .find(item=>item.dataset.group===group):null;
    shelf.querySelectorAll('.wall-section').forEach(item=>
      item.classList.toggle('is-target',item===section));
    const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
    shelf.scrollTo({top:section?Math.max(0,section.offsetTop-8):0,left:0,behavior});
  }

  for(const group of ['',...groups]){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=group||'全部';
    button.dataset.group=group;
    button.onclick=()=>showGroup(group);
    filters.append(button);
  }
  wall.querySelectorAll('[data-wall-step]').forEach(button=>
    button.onclick=()=>select(active+Number(button.dataset.wallStep),true));
  shelf.addEventListener('keydown',event=>{
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    event.preventDefault();
    select(active+(event.key==='ArrowLeft'?-1:1),true);
  });
  wall.querySelector('[data-leave-wall]').onclick=()=>wall.close();
  wall.addEventListener('close',()=>{
    document.querySelector('#shelf-prompt')?.focus({preventScroll:true});
  });

  function open(){
    if(wall.open)return;
    if(document.pointerLockElement)document.exitPointerLock();
    buildShelf();
    cards.forEach(card=>card.classList.remove('is-open'));
    active=-1;
    defaultCaptionText();
    wall.showModal();
    showGroup('');
  }
  window.openArchiveShelf=open;

  document.querySelector('#shelf-prompt')?.addEventListener('click',open);
})();

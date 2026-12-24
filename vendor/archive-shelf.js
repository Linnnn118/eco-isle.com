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

  const cloth=['#8faea1','#d4ac74','#89a5b7','#a7ad80','#ce907d','#79a39e','#d7bd92','#b39aab'];
  function bookPalette(index){
    return {cloth:cloth[(index*3+Math.floor(index/5))%cloth.length],spineInk:'#202c28',spineShadow:'none'};
  }

  function defaultCaptionText(){
    caption.textContent=cards.length?defaultCaption:'尚未记录动物，找到并点中访客后即可查阅档案。';
  }
  function openCard(index){
    if(!cards.length)return;
    active=(index+cards.length)%cards.length;
    const current=cards[active];
    const art=current.querySelector('.wall-cover-art');
    if(!art.firstChild&&typeof drawJournalAnimal==='function')art.append(drawJournalAnimal(Number(current.dataset.artIndex),true));
    current.classList.toggle('flip-left',shelf.getBoundingClientRect().right-current.getBoundingClientRect().left<145);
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
    card.scrollIntoView({block:'nearest',inline:'nearest'});

  }

  function makeCard(animal,index){
    const palette=bookPalette(index);
    const card=document.createElement('button');
    card.type='button';
    card.style.setProperty('--trim',((index*11)%17)+'px');
    card.dataset.volume=String(index+1).padStart(2,'0');
    card.className='wall-card';
    card.style.setProperty('--thickness',[94,74,88,98,78,90,69][index%7]+'%');
    card.style.setProperty('--lean',[0,-2.4,-1.6,0,.8,2.2,1.6][index%7]+'deg');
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
    card.dataset.artIndex=index;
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

  function showGroup(group){
    filters.querySelectorAll('button').forEach(button=>
      button.setAttribute('aria-pressed',String(button.dataset.group===group)));
    active=-1;
    cards=[];
    const row=document.createElement('div');
    row.className='wall-row';
    SPECIES.forEach((animal,index)=>{
      if(!group||animal.group===group)row.append(makeCard(animal,index));
    });
    shelf.replaceChildren(row);
    shelf.scrollTop=0;
    defaultCaptionText();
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
    showGroup('');
    wall.showModal();
  }
  window.openArchiveShelf=open;

  document.querySelector('#shelf-prompt')?.addEventListener('click',open);
})();

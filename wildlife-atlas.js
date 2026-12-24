(() => {
  const dialog=document.querySelector('#wildlife-atlas');
  const categories=dialog.querySelector('#atlas-categories');
  const speciesList=dialog.querySelector('#atlas-species');
  const image=dialog.querySelector('#atlas-image');
  const imageFallback=dialog.querySelector('#atlas-image-fallback');
  const credits=dialog.querySelector('#atlas-credits');
  const fields=dialog.querySelector('#atlas-fields');
  const close=dialog.querySelector('#atlas-return');
  const mapFrame=dialog.querySelector('#atlas-map');
  const mapOrigin=location.protocol==='file:'||location.origin==='null'?'*':location.origin;
  const pointPicker=dialog.querySelector('#atlas-point-picker');
  const pointsSelect=dialog.querySelector('#atlas-points');
  const pointDetail=dialog.querySelector('#atlas-point-detail');
  const mapStatus=dialog.querySelector('#atlas-map-status');
  const currentButton=dialog.querySelector('#atlas-map-photo');
  const allButton=dialog.querySelector('#atlas-map-all');
  const nextButton=dialog.querySelector('#atlas-next-photo');
  const mapNextButton=dialog.querySelector('#atlas-map-next-photo');
  const mapDialog=dialog.querySelector('#atlas-map-dialog');
  const mapOpen=dialog.querySelector('#atlas-map-open');
  const mapClose=dialog.querySelector('#atlas-map-close');
  const mapPhoto=dialog.querySelector('#atlas-map-photo-image');
  const mapPhotoCredit=dialog.querySelector('#atlas-map-photo-credit');
  const mapPreviewCount=dialog.querySelector('#atlas-map-preview-count');
  const byId=new Map(SPECIES.map(species=>[species.id,species]));
  // The release folder ships species covers, not the 5,968 per-observation
  // photos. Avoid firing requests for paths that are not deployed; pages that
  // do ship the photos can opt in with window.WILDLIFE_LOCAL_OBSERVATION_PHOTOS.
  const pointPhotos=point=>window.WILDLIFE_LOCAL_OBSERVATION_PHOTOS===true&&Array.isArray(point?.photos)?point.photos:[];
  const groups=Map.groupBy ? Map.groupBy(SPECIES,species=>species.group) : new Map(
    [...new Set(SPECIES.map(species=>species.group))].map(group=>[group,SPECIES.filter(species=>species.group===group)]));
  let active,previousFocus,observationSet,selectedPoint,showAll,lastPhoto;
  let fromWall=false;
  const discovered=new Set();
  const testIsland=!!window.isleCopy||new URLSearchParams(location.search).get('dev')==='1';
  try{
    for(const id of testIsland?[]:JSON.parse(localStorage.getItem('shanghai-wildlife-discoveries')||'[]')){
      if(byId.has(id))discovered.add(id);
    }
  }catch{}

  window.wildlifeDiscoveries={
    has:id=>discovered.has(id),
    list:()=>[...discovered],
    reset(){discovered.clear();window.updateJournalHabitats?.([]);},
    record(id){
      if(!byId.has(id)||discovered.has(id))return false;
      discovered.add(id);
      try{if(!testIsland)localStorage.setItem('shanghai-wildlife-discoveries',JSON.stringify([...discovered]));}catch{}
      window.dispatchEvent(new CustomEvent('wildlife-discovered',{detail:id}));
      return true;
    },
    sync(ids){
      discovered.clear();
      for(const id of ids||[])if(byId.has(id))discovered.add(id);
      try{if(!testIsland)localStorage.setItem('shanghai-wildlife-discoveries',JSON.stringify([...discovered]));}catch{}
      window.dispatchEvent(new CustomEvent('wildlife-sync',{detail:[...discovered]}));
    }
  };

  function element(tag,text){
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  }
  function link(text,url){
    const node=element('a',text);
    node.href=url;
    node.target='_blank';
    node.rel='noopener noreferrer';
    return node;
  }
  function listButton(text,selected,onClick){
    const button=element('button',text);
    button.type='button';
    button.setAttribute('aria-pressed',String(selected));
    button.addEventListener('click',onClick);
    return button;
  }
  function setImage(media, message){
    image.dataset.coverFallback='';
    imageFallback.textContent=message;
    imageFallback.hidden=Boolean(media?.path);
    image.hidden=!media?.path;
    image.alt=byId.get(active).name+'的照片';
    if(media?.path)image.src=media.path;
    else image.removeAttribute('src');
    credits.replaceChildren();
    if(!media?.path)return;
    credits.append(document.createTextNode(media.photographer+' · '),
      link('照片原页',media.source),' · ',link(media.license,media.licenseUrl));
    if(media.observationUrl)credits.append(' · ',link('原始观察',media.observationUrl));
    if(media.location)credits.append(document.createTextNode(' · '+media.location));
  }

  function choosePoint(point, randomPhoto=false){
    selectedPoint=point;
    pointDetail.replaceChildren();
    if(point){
      const photoOptions=pointPhotos(point).filter(photo=>photo.path!==lastPhoto);
      const photos=photoOptions.length?photoOptions:pointPhotos(point);
      const photo=photos[randomPhoto?Math.floor(Math.random()*photos.length):0];
      if(photo)lastPhoto=photo.path;
      const url='https://www.inaturalist.org/observations/'+point.id;
      const osmUrl=`https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lon}#map=18/${point.lat}/${point.lon}`;
      setImage(photo,'这条观察暂无可展示的授权照片');
      mapPhoto.hidden=!photo;
      if(photo)mapPhoto.src=photo.path;
      else mapPhoto.removeAttribute('src');
      mapPhoto.alt=image.alt;
      mapPhotoCredit.replaceChildren(...Array.from(credits.childNodes,node=>node.cloneNode(true)));
      pointDetail.append(element('strong',point.place||'上海观察记录'),
        element('p',[point.date,point.taxon,point.observer].filter(Boolean).join(' · ')),
        element('p',`公开位置 ${point.lat}°N，${point.lon}°E · 虚线圈表示原始记录标注的定位不确定度（约 ${point.accuracy} 米）`),
        link('iNaturalist 原记录',url),' · ',link('在 OpenStreetMap 核对点位',osmUrl));
    }else{
      mapPhoto.hidden=true;
      mapPhoto.removeAttribute('src');
      mapPhotoCredit.replaceChildren();
      const cover=WILDLIFE_MEDIA[active];
      setImage(cover,'照片暂缺');
      pointDetail.append(element('p','当前显示物种配图，未关联到本地图可标注的上海观测。'));
    }
    renderMap();
  }

  function renderMap(){
    const points=observationSet.points;
    if(mapFrame.hasAttribute('src'))mapFrame.contentWindow.postMessage({
      type:'atlas-map-state',species:active,showAll,pointId:selectedPoint?.id||''
    },mapOrigin);
    currentButton.setAttribute('aria-pressed',String(!showAll));
    allButton.setAttribute('aria-pressed',String(showAll));
    pointsSelect.value=selectedPoint?.id||'';
    pointPicker.hidden=!showAll||!points.length;
    const canChange=points.filter(point=>pointPhotos(point).length).length>=2;
    nextButton.hidden=!canChange;
    mapNextButton.hidden=!canChange;
    mapStatus.textContent=points.length
      ? `上海记录 ${observationSet.total} 条，${points.length} 条可在地图标点。`
      : (observationSet.total?'已有上海记录，公开坐标精度不足以标点。':'本次上海数据未返回可归入该物种的记录。');
  }

  currentButton.onclick=()=>{showAll=false;renderMap();};
  allButton.onclick=()=>{showAll=true;renderMap();};
  function nextPhoto(){
    const options=observationSet.points.filter(point=>pointPhotos(point).length&&point!==selectedPoint);
    if(options.length)choosePoint(options[Math.floor(Math.random()*options.length)],true);
  }
  nextButton.onclick=nextPhoto;
  mapNextButton.onclick=nextPhoto;
  const loadLabel=dialog.querySelector('#atlas-loading');
  const switchMap=dialog.querySelector('#atlas-map-switch');
  const stages={start:'正在加载地图组件',streets:'正在获取上海街道底图',tiles:'正在加载街道和观测点',local:'正在加载本地点位'};
  let local=false,stage='start',timer,started=0;
  function progress(){
    const seconds=Math.floor((performance.now()-started)/1000);
    if(stage==='ready'||stage==='error'){
      clearInterval(timer);
      loadLabel.textContent=stage==='ready'
        ? (local?'本地地图':'上海街道地图')+'已加载 · 用时 '+((performance.now()-started)/1000).toFixed(1)+' 秒'
        : '在线底图加载失败，可切换到本地地图查看相同点位。';
      return;
    }
    const hint=seconds>=8?(local?'加载较慢，请稍候。':'网络较慢，可先切换到本地地图。'):'';
    loadLabel.textContent=stages[stage]+' · 已等待 '+seconds+' 秒 '+hint;
  }
  function loadMap(useLocal){
    local=useLocal;
    switchMap.textContent=local?'返回在线街道地图':'切换到本地地图';
    stage=local?'local':'start';
    started=performance.now();
    clearInterval(timer);
    progress();
    timer=setInterval(progress,1000);
    mapFrame.src=(local?'上海分区油画地图.html':'atlas-shanghai.html')+'?atlas=1';
  }
  switchMap.onclick=()=>loadMap(!local);
  mapOpen.onclick=()=>{
    if(mapDialog.open)return;
    showAll=true;
    renderMap();
    mapDialog.showModal();
    if(!mapFrame.hasAttribute('src')||stage==='error')loadMap(false);
    else if(stage!=='ready'){clearInterval(timer);timer=setInterval(progress,1000);}
    mapClose.focus();
  };
  window.addEventListener('message',event=>{
    if(event.source!==mapFrame.contentWindow||(mapOrigin!=='*'&&event.origin!==mapOrigin))return;
    const message=event.data;
    if(!message||!observationSet)return;
    if(message.type==='atlas-map-loading'&&!local&&(Object.hasOwn(stages,message.stage)||message.stage==='error')){
      stage=message.stage;progress();
    }
    if(message.type==='atlas-map-ready'){stage='ready';progress();renderMap();}
    if(message.type==='atlas-map-close'&&mapDialog.open)mapDialog.close();
    if(message.type==='atlas-map-point'&&mapDialog.open){
      const point=observationSet.points.find(item=>item.id===message.pointId);
      if(point)choosePoint(point);
    }
  });
  mapClose.onclick=()=>mapDialog.close();
  mapDialog.addEventListener('close',()=>{clearInterval(timer);if(dialog.open)mapOpen.focus({preventScroll:true});});
  mapPhoto.addEventListener('error',()=>{mapPhoto.hidden=true;});
  pointsSelect.onchange=()=>{
    const point=observationSet.points.find(item=>item.id===pointsSelect.value);
    if(point)choosePoint(point);
  };
  function renderCategories(selectedGroup){
    categories.replaceChildren(...Array.from(groups,([group,members])=>{
      const found=members.filter(species=>discovered.has(species.id));
      const first=fromWall?members[0]:found[0];
      const count=`${found.length}/${members.length}`;
      const button=listButton(`${group} · ${count}`,group===selectedGroup,()=>show(first?.id,true));
      button.disabled=!first;
      button.setAttribute('aria-label',`${group}：已记录 ${found.length} 种，共 ${members.length} 种，还差 ${members.length-found.length} 种`);
      return button;
    }));
  }

  function show(id,focusList=false){
    const animal=byId.get(id);
    if(!animal)return;
    active=id;
    window.bindAnimalJump?.(dialog.querySelector('#atlas-jump'),id);
    const media=WILDLIFE_MEDIA[id]||{};
    renderCategories(animal.group);
    speciesList.replaceChildren(...groups.get(animal.group).filter(species=>fromWall||discovered.has(species.id)).sort((a,b)=>Number(discovered.has(b.id))-Number(discovered.has(a.id))).map(species=>{
      const button=listButton('',species.id===id,()=>show(species.id,true));
      const thumb=document.createElement('img');
      thumb.alt='';
      thumb.loading='lazy';
      thumb.decoding='async';
      const path=WILDLIFE_MEDIA[species.id]?.path;
      if(path)thumb.src=path;
      else thumb.hidden=true;
      button.append(thumb,element('span',species.name));
      return button;
    }));
    const selected=speciesList.querySelector('[aria-pressed="true"]');
    if(focusList)selected.focus({preventScroll:true});
    speciesList.scrollLeft=selected.offsetLeft-speciesList.offsetLeft;
    const taxonomy=animal.currentTaxonomy||'';
    const family=taxonomy.match(/^科\s+([A-Za-z-]+)/m)?.[1];
    const genus=taxonomy.match(/^属\s+([A-Za-z-]+)/m)?.[1]||animal.scientificName.split(' ')[0];
    dialog.querySelector('#atlas-family').textContent=[family&&'科 '+family,genus&&'属 '+genus].filter(Boolean).join(' · ');
    dialog.querySelector('#atlas-name').textContent=animal.name;
    const english=dialog.querySelector('#atlas-english');
    english.textContent=media.english||'';
    english.hidden=!media.english;
    dialog.querySelector('#atlas-latin').textContent=animal.scientificName;
    dialog.querySelector('#atlas-tags').replaceChildren(element('li',animal.group));
    fields.replaceChildren(...[
      ['所属门类',animal.officialClassOrderFamily],['动物类群',animal.group],
      ['生境标签',animal.habitat],['食性摘要',animal.diet],
      ['生命周期摘要',animal.lifeCycle],['身体特征',animal.bodyFeatures],
      ['生命周期页状态',animal.lifecycleStatus],['资料记载的分布',animal.distribution],
      ['观测记录页状态',animal.observationStatus],['备注',animal.listNote]
    ].filter(([,value])=>{
      const content=String(value??'').trim();
      return content&&!/^(?:资料待补(?:充)?|待补(?:充)?|暂无(?:资料|数据|记录|内容)?|无|[-—–]+)[。.]?$/.test(content);
    }).flatMap(([term,value])=>[element('dt',term),element('dd',value)]));
    const sources=dialog.querySelector('#atlas-sources');
    sources.replaceChildren(link('上海市重点保护野生动物名录',animal.sourceUrl));
    for(const id of animal.sourceIds){
      const source=SOURCES.find(entry=>entry.id===id);
      if(source?.url)sources.append(link(source.title,source.url));
    }
    observationSet=WILDLIFE_OBSERVATIONS[id]||{total:0,points:[]};
    mapPreviewCount.textContent=observationSet.points.length?`${observationSet.points.length} 条可定位观测 · 点击放大`:'暂无可标点记录 · 查看地图';
    pointsSelect.replaceChildren(new Option('选择一个点位',''),...observationSet.points.map(
      point=>new Option([point.date,point.place||'上海',point.id].filter(Boolean).join(' · '),point.id)));
    const photoPoints=observationSet.points.filter(point=>pointPhotos(point).length);
    const fresh=photoPoints.filter(point=>pointPhotos(point).some(photo=>photo.path!==lastPhoto));
    const choices=fresh.length?fresh:photoPoints;
    showAll=id==='SHW029'||!choices.length;
    choosePoint(id==='SHW029'?undefined:choices[Math.floor(Math.random()*choices.length)],true);
  }
  image.addEventListener('error',()=>{
    const cover=WILDLIFE_MEDIA[active];
    if(cover?.path&&image.dataset.coverFallback!=='1'&&image.getAttribute('src')!==cover.path){
      image.dataset.coverFallback='1';
      image.hidden=false;
      imageFallback.hidden=true;
      image.src=cover.path;
      return;
    }
    image.hidden=true;
    imageFallback.hidden=false;
  });
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',event=>{
    if(event.target!==dialog)return;
    if(mapDialog.open)mapDialog.close();
    previousFocus?.focus({preventScroll:true});
  });
  window.openWildlifeAtlas=async (id,source)=>{
    fromWall=source==='wall'||source==='journal';
    if(!byId.has(id)||(!fromWall&&!discovered.has(id)))return;
    if(typeof WILDLIFE_MEDIA==='undefined'||typeof WILDLIFE_OBSERVATIONS==='undefined'){
      const original=close.lastChild?.textContent;
      close.disabled=true;
      if(close.lastChild)close.lastChild.textContent=' 整理档案中…';
      try{
        if(!window.IslandData?.ensureAtlasData)throw new Error('档案数据加载器不可用');
        await window.IslandData.ensureAtlasData();
      }catch(error){
        close.disabled=false;
        if(original!=null)close.lastChild.textContent=original;
        console.warn('Atlas data failed:',error);
        const empty=dialog.querySelector('#atlas-empty');
        empty.textContent='档案照片和上海观测数据还没有加载成功。请再点一次档案；若仍失败，请刷新页面（不需要联网）。';
        empty.hidden=false;
        if(!dialog.open)dialog.showModal();
        return;
      }
      close.disabled=false;
      if(original!=null)close.lastChild.textContent=original;
    }
    const available=id;
    dialog.classList.toggle('atlas-no-discoveries',!available);
    dialog.querySelector('#atlas-empty').hidden=Boolean(available);
    close.lastChild.textContent=source==='wall'?' 返回档案墙':source==='journal'?' 返回手册':' 返回场景';
    if(!dialog.open){
      previousFocus=document.activeElement;
      if(document.pointerLockElement)document.exitPointerLock();
      dialog.showModal();
      close.focus();
      if(source==='wall'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        dialog.animate([
          {clipPath:'inset(22% 34% 22% 34%)',transform:'perspective(1100px) rotateY(-12deg)'},
          {clipPath:'inset(0)',transform:'none'}
        ],{duration:380,easing:'cubic-bezier(.21,.8,.23,1)'});
      }
    }
    if(available)show(available);
    else renderCategories();
  };
})();

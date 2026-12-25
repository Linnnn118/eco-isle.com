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
  const localPhotos=new Set(["inaturalist-photos/Erinaceus amurensis/27445064_CC-BY-NC.jpg", "inaturalist-photos/Erinaceus amurensis/382870681_CC-BY-NC.jpg", "inaturalist-photos/Erinaceus amurensis/534416713_CC-BY-NC.jpg", "inaturalist-photos/Erinaceus amurensis/601029159_CC-BY-ND.jpg", "inaturalist-photos/Erinaceus amurensis/668376455_CC-BY-NC.jpg", "inaturalist-photos/Erinaceus amurensis/721121717_CC-BY-NC.jpg", "inaturalist-photos/Mustela sibirica/11569273_CC-BY-NC.jpg", "inaturalist-photos/Mustela sibirica/45626228_CC-BY-NC.jpg", "inaturalist-photos/Mustela sibirica/413330221_CC-BY-NC.jpg", "inaturalist-photos/Mustela sibirica/529149820_CC-BY.jpg", "inaturalist-photos/Mustela sibirica/604351310_CC-BY-NC.jpg", "inaturalist-photos/Mustela sibirica/725766094_CC-BY-NC.jpg", "inaturalist-photos/Meles leucurus/27935081_CC-BY-NC.jpg", "inaturalist-photos/Lepus sinensis/20548577_CC-BY-NC.jpg", "inaturalist-photos/Lepus sinensis/609355500_CC-BY-NC.jpg", "inaturalist-photos/Lepus sinensis/670907249_CC-BY-NC.jpg", "inaturalist-photos/Lepus sinensis/717139696_CC-BY-NC.jpg", "inaturalist-photos/Cuculus micropterus micropterus/244181550_CC-BY-NC.jpg", "inaturalist-photos/Cuculus micropterus/244197488_CC-BY.jpg", "inaturalist-photos/Cuculus micropterus/349135351_CC-BY-NC.jpg", "inaturalist-photos/Cuculus micropterus/384701818_CC-BY.jpg", "inaturalist-photos/Cuculus micropterus/743686198_CC-BY-NC.jpg", "inaturalist-photos/Cuculus micropterus/759488309_CC-BY-NC-ND.jpg", "inaturalist-photos/Cuculus canorus/39776484_CC-BY-NC.jpg", "inaturalist-photos/Cuculus canorus/349135356_CC-BY-NC.jpg", "inaturalist-photos/Cuculus canorus/382792900_CC-BY-NC.jpg", "inaturalist-photos/Cuculus canorus/609136377_CC-BY-NC.jpg", "inaturalist-photos/Cuculus canorus/697647176_CC-BY-NC.jpg", "inaturalist-photos/Cuculus canorus/742730856_CC-BY-NC.jpg", "inaturalist-photos/Limosa limosa/23229062_CC-BY-NC.jpg", "inaturalist-photos/Limosa limosa/349137962_CC-BY-NC.jpg", "inaturalist-photos/Limosa limosa/714931856_CC-BY-NC.jpg", "inaturalist-photos/Limosa limosa/723625908_CC-BY-NC.jpg", "inaturalist-photos/Limosa limosa/726237873_CC-BY-NC-ND.jpg", "inaturalist-photos/Limosa limosa/751371175_CC-BY-NC.jpg", "inaturalist-photos/Calidris ruficollis/23473813_CC-BY-NC.jpg", "inaturalist-photos/Calidris ruficollis/48038451_CC-BY-NC.jpg", "inaturalist-photos/Calidris ruficollis/570877876_CC-BY.jpg", "inaturalist-photos/Calidris ruficollis/724639863_CC-BY-NC.jpg", "inaturalist-photos/Calidris ruficollis/726362405_CC-BY-NC.jpg", "inaturalist-photos/Calidris ruficollis/754101588_CC-BY-NC.jpg", "inaturalist-photos/Calidris alpina/132122855_CC-BY-NC.jpg", "inaturalist-photos/Calidris alpina/600532692_CC-BY-NC.jpg", "inaturalist-photos/Calidris alpina/625190392_CC-BY-NC.jpg", "inaturalist-photos/Calidris alpina/714938840_CC-BY-NC.jpg", "inaturalist-photos/Calidris alpina/751688224_CC-BY-NC.jpg", "inaturalist-photos/Calidris alpina/751712042_CC-BY-NC.jpg", "inaturalist-photos/Dendrocopos major/116595333_CC-BY-NC.jpg", "inaturalist-photos/Dendrocopos major/181166797_CC-BY-NC.jpg", "inaturalist-photos/Dendrocopos major/585089557_CC-BY-ND.jpg", "inaturalist-photos/Dendrocopos major/668075491_CC-BY-NC.jpg", "inaturalist-photos/Dendrocopos major/668075618_CC-BY-NC.jpg", "inaturalist-photos/Dendrocopos major/670203499_CC-BY-NC.jpg", "inaturalist-photos/Oriolus chinensis/160841788_CC-BY-NC.jpg", "inaturalist-photos/Oriolus chinensis/244352822_CC-BY-NC.jpg", "inaturalist-photos/Oriolus chinensis/441599740_CC-BY-NC.jpg", "inaturalist-photos/Oriolus chinensis/609114288_CC-BY-NC.jpg", "inaturalist-photos/Oriolus chinensis/675232431_CC-BY-NC.jpg", "inaturalist-photos/Oriolus chinensis/743117324_CC-BY-NC.jpg", "inaturalist-photos/Terpsiphone incei/24401322_CC-BY-NC.jpg", "inaturalist-photos/Terpsiphone incei/132841447_CC-BY-NC.jpg", "inaturalist-photos/Terpsiphone incei/412520910_CC-BY-NC.jpg", "inaturalist-photos/Terpsiphone incei/416602225_CC-BY-NC.jpg", "inaturalist-photos/Terpsiphone incei/589693752_CC-BY-ND.jpg", "inaturalist-photos/Terpsiphone incei/691695583_CC-BY-NC.jpg", "inaturalist-photos/Lanius schach/8323076_CC-BY-NC.jpg", "inaturalist-photos/Lanius schach/371522626_CC-BY.jpg", "inaturalist-photos/Lanius schach/468005826_CC-BY-NC.jpg", "inaturalist-photos/Lanius schach/599506999_CC-BY-NC.jpg", "inaturalist-photos/Lanius schach/627426823_CC-BY-NC.jpg", "inaturalist-photos/Lanius schach/724621031_CC-BY-NC.jpg", "inaturalist-photos/Cyanopica cyanus/11432546_CC-BY-NC.jpg", "inaturalist-photos/Cyanopica cyanus/391754993_CC-BY-NC.jpg", "inaturalist-photos/Cyanopica cyanus/508717190_CC-BY-NC.jpg", "inaturalist-photos/Cyanopica cyanus/603878869_CC-BY-NC.jpg", "inaturalist-photos/Cyanopica cyanus/636911188_CC-BY-NC.jpg", "inaturalist-photos/Cyanopica cyanus/711985679_CC-BY.jpg", "inaturalist-photos/Pica serica/13773422_CC-BY-NC.jpg", "inaturalist-photos/Pica serica/449047454_CC-BY-NC.jpg", "inaturalist-photos/Pica serica/485403922_CC-BY-NC.jpg", "inaturalist-photos/Pica serica/603852592_CC-BY-NC.jpg", "inaturalist-photos/Pica serica/624808505_CC-BY-NC.jpg", "inaturalist-photos/Pica serica/697890382_CC-BY-NC.jpg", "inaturalist-photos/Parus cinereus minor/514647029_CC-BY.jpg", "inaturalist-photos/Acrocephalus orientalis/112470304_CC-BY-NC.jpg", "inaturalist-photos/Acrocephalus orientalis/441884939_CC-BY-NC.jpg", "inaturalist-photos/Acrocephalus orientalis/656447825_CC-BY-NC.jpg", "inaturalist-photos/Acrocephalus orientalis/702772058_CC-BY-NC.jpg", "inaturalist-photos/Acrocephalus orientalis/721074279_CC-BY-NC.jpg", "inaturalist-photos/Acrocephalus orientalis/742736957_CC-BY-NC.jpg", "inaturalist-photos/Hirundo rustica/17172177_CC-BY-NC.jpg", "inaturalist-photos/Hirundo rustica/404980392_CC-BY-NC.jpg", "inaturalist-photos/Hirundo rustica/561300532_CC-BY-NC.jpg", "inaturalist-photos/Hirundo rustica/673620873_CC-BY-NC.jpg", "inaturalist-photos/Hirundo rustica/696441107_CC-BY-NC.jpg", "inaturalist-photos/Hirundo rustica/743204754_CC-BY-NC.jpg", "inaturalist-photos/Cecropis daurica/585163724_CC-BY-ND.jpg", "inaturalist-photos/Cecropis daurica/675842629_CC-BY-NC.jpg", "inaturalist-photos/Cecropis daurica/735626411_CC-BY-NC.jpg", "inaturalist-photos/Cecropis daurica/743611169_CC-BY-NC.jpg", "inaturalist-photos/Cecropis daurica/744265424_CC-BY-NC.jpg", "inaturalist-photos/Pycnonotus sinensis/1684028_CC-BY-NC.jpg", "inaturalist-photos/Pycnonotus sinensis/342186946_CC-BY-NC.jpg", "inaturalist-photos/Pycnonotus sinensis/461367688_CC-BY.jpg", "inaturalist-photos/Pycnonotus sinensis/526475945_CC-BY-NC.jpg", "inaturalist-photos/Pycnonotus sinensis/619442686_CC-BY-NC.jpg", "inaturalist-photos/Pycnonotus sinensis/682591138_CC-BY-NC.jpg", "inaturalist-photos/Acridotheres cristatellus/11568992_CC-BY-NC.jpg", "inaturalist-photos/Acridotheres cristatellus/367458166_CC-BY-NC.jpg", "inaturalist-photos/Acridotheres cristatellus/545646690_CC-BY-NC.jpg", "inaturalist-photos/Acridotheres cristatellus/612108593_CC-BY-NC.jpg", "inaturalist-photos/Acridotheres cristatellus/663704482_CC-BY-NC.jpg", "inaturalist-photos/Acridotheres cristatellus/697083920_CC-BY-NC.jpg", "inaturalist-photos/Zoothera aurea/12429416_CC-BY-NC.jpg", "inaturalist-photos/Zoothera aurea/184463618_CC-BY-NC.jpg", "inaturalist-photos/Zoothera aurea/456964323_CC-BY-NC.jpg", "inaturalist-photos/Zoothera aurea/607894475_CC-BY-NC.jpg", "inaturalist-photos/Zoothera aurea/678804682_CC-BY-NC.jpg", "inaturalist-photos/Zoothera aurea/750943743_CC-BY-NC.jpg", "inaturalist-photos/Turdus mandarinus/8218929_CC-BY-NC.jpg", "inaturalist-photos/Turdus mandarinus/379614675_CC-BY-NC.jpg", "inaturalist-photos/Turdus mandarinus/477788771_CC-BY-NC.jpg", "inaturalist-photos/Turdus mandarinus/574580988_CC-BY-NC.jpg", "inaturalist-photos/Turdus mandarinus/627965547_CC-BY-NC.jpg", "inaturalist-photos/Turdus mandarinus/678818241_CC-BY-NC.jpg", "inaturalist-photos/Turdus pallidus/11889914_CC-BY-NC.jpg", "inaturalist-photos/Turdus pallidus/344955190_CC-BY-NC.jpg", "inaturalist-photos/Turdus pallidus/463518419_CC-BY-NC.jpg", "inaturalist-photos/Turdus pallidus/608400587_CC-BY-NC.jpg", "inaturalist-photos/Turdus pallidus/624496993_CC-BY-NC.jpg", "inaturalist-photos/Turdus pallidus/729930350_CC-BY-NC.jpg", "inaturalist-photos/Turdus eunomus/11889971_CC-BY-NC.jpg", "inaturalist-photos/Turdus eunomus/367458375_CC-BY-NC.jpg", "inaturalist-photos/Turdus eunomus/455087514_CC-BY-NC.jpg", "inaturalist-photos/Turdus eunomus/599506302_CC-BY-NC.jpg", "inaturalist-photos/Turdus eunomus/608853328_CC-BY-NC.jpg", "inaturalist-photos/Turdus eunomus/732356956_CC-BY-NC.jpg", "inaturalist-photos/Gekko japonicus/39787798_CC-BY-NC.jpg", "inaturalist-photos/Gekko japonicus/134739007_CC-BY-NC.jpg", "inaturalist-photos/Gekko japonicus/435795561_CC-BY-NC.jpg", "inaturalist-photos/Gekko japonicus/531299026_CC-BY-NC.jpg", "inaturalist-photos/Gekko japonicus/564991629_CC-BY-NC.jpg", "inaturalist-photos/Gekko japonicus/597684771_CC-BY-NC.jpg", "inaturalist-photos/Plestiodon chinensis/558352886_CC-BY-NC.jpg", "inaturalist-photos/Scincella modesta/14582023_CC-BY-NC.jpg", "inaturalist-photos/Scincella modesta/356418999_CC-BY-NC.jpg", "inaturalist-photos/Scincella modesta/361531190_CC-BY-NC.jpg", "inaturalist-photos/Scincella modesta/635020394_CC-BY-NC.jpg", "inaturalist-photos/Scincella modesta/669194034_CC-BY-NC.jpg", "inaturalist-photos/Sphenomorphus indicus/712020758_CC-BY-NC.jpg", "inaturalist-photos/Elaphe taeniura/113347589_CC-BY-NC.jpg", "inaturalist-photos/Elaphe taeniura taeniura/239042572_CC-BY-NC.jpg", "inaturalist-photos/Elaphe taeniura taeniura/397692898_CC-BY-NC.jpg", "inaturalist-photos/Elaphe taeniura/654100311_CC-BY-ND.jpg", "inaturalist-photos/Elaphe taeniura/673923492_CC-BY-NC.jpg", "inaturalist-photos/Elaphe taeniura taeniura/729655310_CC-BY-NC.jpg", "inaturalist-photos/Lycodon rufozonatus/204831016_CC-BY-NC.jpg", "inaturalist-photos/Lycodon rufozonatus/289211203_CC-BY-NC.jpg", "inaturalist-photos/Lycodon rufozonatus/493621259_CC-BY-NC.jpg", "inaturalist-photos/Lycodon rufozonatus/516123891_CC-BY-NC.jpg", "inaturalist-photos/Lycodon rufozonatus/675785897_CC-BY-NC.jpg", "inaturalist-photos/Lycodon rufozonatus/709680949_CC-BY-NC.jpg", "inaturalist-photos/Oocatochus rufodorsatus/766131449_CC-BY-NC.jpg", "inaturalist-photos/Oocatochus rufodorsatus/767764476_CC-BY-NC.jpg", "inaturalist-photos/Ptyas dhumnades/288215580_CC-BY-NC.jpg", "inaturalist-photos/Ptyas dhumnades/369577718_CC-BY-NC.jpg", "inaturalist-photos/Ptyas dhumnades/488295978_CC-BY-NC.jpg", "inaturalist-photos/Ptyas dhumnades/561311897_CC-BY-NC.jpg", "inaturalist-photos/Ptyas dhumnades/721595272_CC-BY-NC.jpg", "inaturalist-photos/Ptyas dhumnades/730741924_CC-BY-NC.jpg", "inaturalist-photos/Ptyas major/538956843_CC-BY-NC.jpg", "inaturalist-photos/Gloydius brevicaudus/377557615_CC-BY-NC.jpg", "inaturalist-photos/Gloydius brevicaudus/397718896_CC-BY-NC.jpg", "inaturalist-photos/Gloydius brevicaudus/504633559_CC-BY-NC.jpg", "inaturalist-photos/Gloydius brevicaudus/568521271_CC-BY-NC.jpg", "inaturalist-photos/Gloydius brevicaudus/689679574_CC-BY-NC.jpg", "inaturalist-photos/Gloydius brevicaudus/730826587_CC-BY-NC.jpg", "inaturalist-photos/Bufo gargarizans/10477719_CC-BY-NC.jpg", "inaturalist-photos/Bufo gargarizans/296297434_CC-BY-NC.jpg", "inaturalist-photos/Bufo gargarizans/504639037_CC-BY-NC.jpg", "inaturalist-photos/Bufo gargarizans/560869133_CC-BY-NC.jpg", "inaturalist-photos/Bufo gargarizans/660554228_CC-BY-NC.jpg", "inaturalist-photos/Bufo gargarizans/700850887_CC-BY-NC.jpg"]);
  const pointPhotos=point=>(point?.photos||[]).filter(photo=>localPhotos.has(photo.path));
  speciesList.addEventListener('wheel',event=>{
    if(event.ctrlKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY)||speciesList.scrollWidth<=speciesList.clientWidth)return;
    event.preventDefault();
    event.stopPropagation();
    speciesList.scrollLeft+=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?speciesList.clientWidth:1);
  },{passive:false});
  nextButton.textContent=mapNextButton.textContent='换一个观测点位的照片';

  const groups=Map.groupBy ? Map.groupBy(SPECIES,species=>species.group) : new Map(
    [...new Set(SPECIES.map(species=>species.group))].map(group=>[group,SPECIES.filter(species=>species.group===group)]));
  let active,previousFocus,observationSet,selectedPoint,showAll,lastPhoto;
  let fromWall=false;
  const discovered=new Set();
  const testIsland=new URLSearchParams(location.search).get('dev')==='1';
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
      if(discovered.has(species.id)){
        thumb.style.boxShadow='0 4px 0 #b6dcb7';
        button.setAttribute('aria-label',species.name+'，已观测');
      }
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

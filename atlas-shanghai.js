(() => {
  const message = document.querySelector('#map-message');
  const status = document.querySelector('#selection');
  const list = document.querySelector('#districts');
  const species = document.querySelector('#map-species');
  const tally = document.querySelector('#point-key');
  const params=new URLSearchParams(location.search);
  const embedded=window.parent!==window&&params.get('atlas')==='1';
  const allMode=embedded&&params.get('all')==='1';
  const observationColors=window.WILDLIFE_OBSERVATION_COLORS||{};
  const parentOrigin=location.protocol==='file:'||location.origin==='null'?'*':location.origin;
  const frame = [[120.80,30.63],[122.12,31.91]];
  const names = ['黄浦区','徐汇区','长宁区','静安区','普陀区','虹口区','杨浦区','闵行区',
    '宝山区','嘉定区','浦东新区','金山区','松江区','青浦区','奉贤区','崇明区'];
  const keys = ['Huangpu','Xuhui','Changning','Jing.an','Putuo','Hongkou','Yangpu','Minhang',
    'Baoshan','Jiading','Pudong','Jinshan','Songjiang','Qingpu','Fengxian','Chongming'];
  const districts = {
    type:'FeatureCollection',
    features:keys.map((key,id)=>{
      const feature=SHANGHAI_DISTRICTS.features.find(item=>new RegExp(key,'i').test(item.properties.shapeName));
      return {...feature,id,properties:{name:names[id]}};
    })
  };
  const collection = features=>({type:'FeatureCollection',features});
  function accuracyArea(point){
    if(!point||!(point.accuracy>0))return collection([]);
    const radians=Math.PI/180;
    const radius=point.accuracy/6371008.8/radians;
    const eastRadius=radius/Math.cos(point.lat*radians);
    const ring=Array.from({length:64},(_,index)=>{
      const angle=index*2*Math.PI/64;
      return [point.lon+eastRadius*Math.cos(angle),point.lat+radius*Math.sin(angle)];
    });
    ring.push(ring[0]);
    return collection([{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ring]}}]);
  }
  const districtPolygons=districts.features.flatMap(({geometry})=>
    geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates);

  function cityOutline(){
    const segments=new Map();
    const coordinateKey=point=>point.map(value=>value.toFixed(6)).join(',');
    for(const polygon of districtPolygons)for(const ring of polygon){
      for(let i=1;i<ring.length;i++){
        const segment=[ring[i-1],ring[i]];
        const key=segment.map(coordinateKey).sort().join(';');
        const entry=segments.get(key);
        if(entry)entry.count++;
        else segments.set(key,{segment,count:1});
      }
    }
    const coordinates=Array.from(segments.values()).filter(entry=>entry.count===1)
      .map(entry=>entry.segment);
    return {type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates}};
  }

  function softenSurroundings(map){
    const canvas=document.querySelector('#outside-shanghai');
    const ctx=canvas.getContext('2d');
    let previous='';
    function render(){
      const width=canvas.clientWidth,height=canvas.clientHeight;
      const scale=Math.min(devicePixelRatio||1,2);
      const {lng,lat}=map.getCenter();
      const key=[width,height,scale,lng,lat,map.getZoom(),map.getBearing()].join(',');
      if(!width||!height||key===previous)return;
      previous=key;
      canvas.width=Math.round(width*scale);
      canvas.height=Math.round(height*scale);
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.fillStyle='rgba(255,250,234,.66)';
      ctx.fillRect(0,0,width,height);
      ctx.globalCompositeOperation='destination-out';
      for(const polygon of districtPolygons){
        ctx.beginPath();
        for(const ring of polygon){
          ring.forEach((coord,index)=>{
            const {x,y}=map.project(coord);
            if(index===0)ctx.moveTo(x,y);
            else ctx.lineTo(x,y);
          });
          ctx.closePath();
        }
        ctx.fill('evenodd');
      }
      ctx.globalCompositeOperation='source-over';
    }
    map.on('render',render);
    render();
  }

  function addCanvasGrain(){
    const tile=document.createElement('canvas');
    tile.width=320;
    tile.height=240;
    const ctx=tile.getContext('2d');
    let seed=8201;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<13000;i++){
      const warm=random()>.47;
      ctx.fillStyle=warm?'rgba(118,91,52,.10)':'rgba(255,252,234,.21)';
      ctx.fillRect(random()*320,random()*240,1+random()*1.7,1);
    }
    for(let i=0;i<370;i++){
      const x=random()*320,y=random()*240;
      ctx.strokeStyle=i%3?'rgba(106,121,69,.07)':'rgba(245,226,172,.25)';
      ctx.lineWidth=1+random()*4;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x+5,y-2,x+5+random()*24,y-2-random()*6);
      ctx.stroke();
    }
    document.querySelector('.map').style.setProperty('--canvas-grain',`url(${tile.toDataURL()})`);
  }

  function repaint(style){
    for(const layer of style.layers){
      const source=layer['source-layer'];
      const paint=layer.paint||={};
      if(layer.type==='background')paint['background-color']='#faf0d6';
      if(layer.type==='fill'){
        const palette={water:'#9bcfdb',park:'#b6cb92',landcover:'#cad9a3',landuse:'#e8ead0',building:'#e6d8bd'};
        if(palette[source])paint['fill-color']=palette[source];
      }
      if(layer.type==='line'&&(source==='transportation'||source==='waterway')){
        const primary=/motorway|trunk|primary|secondary/.test(layer.id);
        paint['line-color']=source==='waterway'?'#78bfd3':
          /case|casing/.test(layer.id)?(primary?'#d9ac60':'#d7caac'):(primary?'#f1c77b':'#fffaf0');
      }
      if(layer.type==='symbol'&&layer.layout?.['text-field']){
        paint['text-color']=source==='water_name'?'#336b7d':'#495847';
        paint['text-halo-color']='#fffaf0';
        if(['place','transportation_name','water_name'].includes(source)){
          layer.layout['text-field']=['coalesce',['get','name:zh'],['get','name'],['get','name:en'],''];
        }
      }
    }
    const streets=style.layers.filter(layer=>layer['source-layer']==='transportation');
    if(!streets.length)throw new Error('街道样式缺少交通图层');
    return style;
  }

  function report(stage){
    if(embedded)window.parent.postMessage({type:'atlas-map-loading',stage},parentOrigin);
  }
  async function start(){
    if(!window.maplibregl)throw new Error('地图组件加载失败');
    report('streets');
    const response=await fetch('https://tiles.openfreemap.org/styles/liberty');
    if(!response.ok)throw new Error('街道底图无法获取');
    const style=repaint(await response.json());
    report('tiles');
    const map=new maplibregl.Map({
      container:'district-map',style,bounds:frame,
      fitBoundsOptions:{padding:24},minZoom:7,maxZoom:18,maxPitch:0,dragRotate:false
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-left');
    document.querySelector('#zoom-in').onclick=()=>map.zoomIn();
    document.querySelector('#zoom-out').onclick=()=>map.zoomOut();
    document.querySelector('#zoom-reset').onclick=()=>map.fitBounds(frame,{padding:24});
    map.on('error',()=>{
      if(!map.loaded()){
        message.hidden=false;
        message.textContent='部分地图数据载入失败，请检查网络后刷新。';
      }
    });
    map.once('load',()=>{
      message.hidden=true;
      map.addSource('shanghai-districts',{type:'geojson',data:districts});
      const waterLayer=map.getStyle().layers.find(layer=>
        layer.type==='fill'&&layer['source-layer']==='water');
      map.addSource('shanghai-city-outline',{type:'geojson',data:cityOutline()});
      map.addLayer({id:'shanghai-city-outline',type:'line',source:'shanghai-city-outline',
        paint:{'line-color':'#45603d','line-width':['interpolate',['linear'],['zoom'],8,2,13,2.8],
          'line-opacity':0.90}},waterLayer?.id);
      map.addLayer({id:'district-tint',type:'fill',source:'shanghai-districts',paint:{
        'fill-color':'#78ab73',
        'fill-antialias':false,
        'fill-opacity':['case',['boolean',['feature-state','focused'],false],0.26,0]
      }},waterLayer?.id);
      map.addLayer({id:'district-fill',type:'fill',source:'shanghai-districts',paint:{'fill-opacity':0}});
      if(waterLayer){
        // Roads, water and visible district lines now share a single tile snapshot.
        // The local polygons are used only for district selection and tint.
        map.addLayer({
          id:'district-edge',type:'line',source:waterLayer.source,'source-layer':'boundary',
          filter:['all',['==',['get','admin_level'],6],['!=',['coalesce',['get','maritime'],0],1]],
          paint:{'line-color':'#71855d','line-width':1.15,'line-opacity':0.65,'line-dasharray':[2.4,1.3]}
        },waterLayer.id);
      }
      map.addSource('observation-accuracy',{type:'geojson',data:collection([])});
      map.addLayer({id:'observation-accuracy-fill',type:'fill',source:'observation-accuracy',
        paint:{'fill-color':'#e48142','fill-opacity':0.16}});
      map.addLayer({id:'observation-accuracy-edge',type:'line',source:'observation-accuracy',
        paint:{'line-color':'#c65325','line-opacity':0.8,'line-width':1.5,'line-dasharray':[2,2]}});
      map.addSource('observations',{type:'geojson',data:collection([])});
      map.addLayer({id:'observation-halo',type:'circle',source:'observations',paint:{
        'circle-radius':['interpolate',['linear'],['zoom'],8,6,14,10],
        'circle-color':'#f4b387','circle-opacity':allMode?0:0.62,
        'circle-blur':0.73
      }});
      map.addLayer({id:'observation-dot',type:'circle',source:'observations',paint:{
        'circle-radius':allMode
          ?['interpolate',['linear'],['zoom'],8,['case',['get','selected'],3.4,2],16,['case',['get','selected'],3.5,4.4]]
          :['interpolate',['linear'],['zoom'],8,['case',['get','selected'],4,2.65],16,['case',['get','selected'],3,5]],
        'circle-color':allMode?['get','color']:['case',['get','selected'],'#c65325','#e48142'],
        'circle-opacity':allMode?['case',['get','active'],0.9,0.1]:1,
        'circle-stroke-color':'#fff5e8',
        'circle-stroke-width':['case',['get','selected'],1.5,0]
      }});
      let selected=null, hovering=null;
      const popup=new maplibregl.Popup({closeButton:false,offset:10});
      function highlight(nextSelected,nextHover){
        for(const id of new Set([selected,hovering,nextSelected,nextHover])){
          if(id!=null)map.setFeatureState({source:'shanghai-districts',id},{focused:id===nextSelected||id===nextHover});
        }
        selected=nextSelected;
        hovering=nextHover;
        status.textContent=names[hovering??selected]||'悬停或点击查看分区。';
        Array.from(list.children).forEach((button,id)=>button.setAttribute('aria-pressed',String(id===selected)));
      }
      names.forEach((name,id)=>{
        const button=document.createElement('button');
        button.type='button';
        button.textContent=name;
        button.setAttribute('aria-pressed','false');
        button.onclick=()=>highlight(selected===id?null:id,hovering);
        list.append(button);
      });
      const isWater=point=>waterLayer&&map.queryRenderedFeatures(point,{layers:[waterLayer.id]}).length>0;
      map.on('mousemove','district-fill',event=>{
        const id=isWater(event.point)?null:event.features[0]?.id;
        if(id!==hovering)highlight(selected,id);
        map.getCanvas().style.cursor=id==null?'':'pointer';
      });
      map.on('mouseleave','district-fill',()=>{
        highlight(selected,null);
        map.getCanvas().style.cursor='';
      });
      map.on('click','district-fill',event=>{
        if(isWater(event.point)||map.queryRenderedFeatures(event.point,{layers:['observation-dot']}).length)return;
        const id=event.features[0]?.id;
        highlight(selected===id?null:id,hovering);
      });
      species.append(new Option('隐藏观测点',''),...SPECIES.map(animal=>new Option(animal.name,animal.id)));
      if(allMode)species.prepend(new Option('全部物种（彩色）','all'));
      species.value=allMode?'all':(embedded?'':'SHW001');
      const pointsById=new Map();
      let activePoint='',showAll=true;
      const allEntries=allMode?SPECIES.flatMap(animal=>(WILDLIFE_OBSERVATIONS[animal.id]?.points||[])
        .map(point=>({point,animal}))):[];
      const allFocus={species:'',group:'',hover:''};
      function allMatches(animal){
        if(allFocus.group&&animal.group!==allFocus.group)return false;
        if(allFocus.species&&animal.id!==allFocus.species)return false;
        if(allFocus.hover&&animal.id!==allFocus.hover)return false;
        return true;
      }
      function updatePoints(){
        popup.remove();
        pointsById.clear();
        if(allMode){
          for(const entry of allEntries)pointsById.set(entry.point.id,entry.point);
          map.getSource('observation-accuracy').setData(accuracyArea(pointsById.get(activePoint)));
          map.getSource('observations').setData(collection(allEntries.map(({point,animal})=>({
            type:'Feature',geometry:{type:'Point',coordinates:[point.lon,point.lat]},
            properties:{
              id:point.id,species:animal.id,
              color:observationColors[animal.id]||'#e48142',
              selected:point.id===activePoint,active:allMatches(animal)
            }
          }))));
          tally.textContent=`● 全部物种 · ${allEntries.length} 条`;
          return;
        }
        const available=WILDLIFE_OBSERVATIONS[species.value]?.points||[];
        const points=showAll?available:available.filter(point=>point.id===activePoint);
        for(const point of points)pointsById.set(point.id,point);
        map.getSource('observation-accuracy').setData(accuracyArea(pointsById.get(activePoint)));
        map.getSource('observations').setData(collection(points.map(point=>({
          type:'Feature',geometry:{type:'Point',coordinates:[point.lon,point.lat]},
          properties:{id:point.id,selected:point.id===activePoint}
        }))));
        tally.textContent=species.value?`● 上海观测点 · ${points.length} 条`:'';
      }
      map.on('click','observation-dot',event=>{
        const properties=event.features[0]?.properties||{};
        const point=pointsById.get(properties.id);
        if(!point)return;
        if(embedded){
          if(allMode){activePoint=point.id;updatePoints();}
          window.parent.postMessage({type:'atlas-map-point',pointId:point.id,species:properties.species||''},parentOrigin);
          return;
        }
        activePoint=point.id;
        updatePoints();
        const detail=document.createElement('div');
        detail.append(document.createTextNode([point.place||'上海',point.date].filter(Boolean).join(' · ')));
        const link=document.createElement('a');
        link.href='https://www.inaturalist.org/observations/'+point.id;
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.textContent='查看原始观察';
        detail.append(document.createElement('br'),link);
        popup.setLngLat([point.lon,point.lat]).setDOMContent(detail).addTo(map);
      });
      species.onchange=()=>{
        if(allMode){
          allFocus.species=species.value==='all'?'':species.value;
          allFocus.group='';
          allFocus.hover='';
          activePoint='';
          updatePoints();
          return;
        }
        updatePoints();
      };
      updatePoints();
      if(embedded){
        window.addEventListener('message',event=>{
          if(event.source!==window.parent||(parentOrigin!=='*'&&event.origin!==parentOrigin))return;
          const state=event.data;
          if(allMode){
            if(state?.type!=='atlas-map-all-state')return;
            allFocus.species=state.species||'';
            allFocus.group=state.group||'';
            allFocus.hover=state.hover||'';
            activePoint=state.pointId||'';
            updatePoints();
            return;
          }
          if(state?.type!=='atlas-map-state'||!Object.hasOwn(WILDLIFE_OBSERVATIONS,state.species))return;
          const needsOverview=state.showAll&&(!showAll||species.value!==state.species);
          species.value=state.species;
          activePoint=state.pointId;
          showAll=state.showAll;
          updatePoints();
          const point=pointsById.get(activePoint);
          if(!showAll&&point){
            const zoom=Math.max(12,Math.min(17,17-Math.log2(Math.max(30,point.accuracy)/30)));
            map.easeTo({center:[point.lon,point.lat],zoom:Math.max(map.getZoom(),zoom)});
          }
          else if(needsOverview)map.fitBounds(frame,{padding:24});
        });
        document.addEventListener('keydown',event=>{
          if(event.key==='Escape')window.parent.postMessage({type:'atlas-map-close'},parentOrigin);
        });
        window.parent.postMessage({type:'atlas-map-ready'},parentOrigin);
      }
      softenSurroundings(map);
    });
  }
  addCanvasGrain();
  start().catch(error=>{report('error');message.textContent=error.message+'。请联网后刷新页面。';});
})();

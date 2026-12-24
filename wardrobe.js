window.Wardrobe=(()=>{
  const T=THREE,$=id=>document.getElementById(id),dialog=$('closet');
  const catalog={
    coat:['衣服',['field','原野日常',0,'#ebb547'],['lake','湖蓝套装',0,'#5999ad'],['noel','圣诞费尔岛毛衣',8,'#ab3936'],['pleat','松林百褶裙',8,'#446b61'],['berry','山莓围巾',6,'#b85d58'],['fern','林间马甲',8,'#5a8865'],['sail','海盐水手服',10,'#3f5981']],
    hat:['帽子',['barehead','不戴帽子',0,'#e8d6b3'],['oat','麦穗原色',0,'#d8bf87'],['lichen','苔绿',0,'#819576'],['brick','枫叶红',4,'#ae5345'],['violet','紫藤',4,'#a191bc'],['sea','海岸蓝',4,'#497986']],
    face:['配饰',['none','不佩戴',0,'#eee6d3'],['round','玳瑁圆镜',5,'#725240'],['sun','琥珀墨镜',8,'#a67b42'],['daisy','小雏菊',3,'#fff4c3'],['twig','新芽',4,'#89ad54']],
    bag:['背包',['leather','栗色皮包',0,'#ad7550'],['pine','松林背包',5,'#436e59'],['plum','梅子背包',5,'#925667'],['scope','观鸟望远镜',12,'#405662']]
  };
  const souvenirHats=[['mistHat','雾蓝雨帽',4,'#82b6cd'],['snowHat','霜白冬帽',4,'#e6e8df'],['honeyHat','蜜糖金帽子',4,'#e6a449']];
  catalog.hat.push(...souvenirHats);
  const knits=[['cranberry','莓果红','#ab3936'],['fir','冷杉绿','#2b6356'],['night','暮蓝','#344b79']];
  const tabs=Object.keys(catalog),list=key=>catalog[key].slice(1);
  function read(value){
    const src=value||{},owned=[],look={};
    for(const k of tabs){
      for(const [id,,price] of list(k))if(!price||Array.isArray(src.owned)&&src.owned.includes(id))owned.push(id);
      look[k]=list(k).find(([id])=>id===src.look?.[k]&&owned.includes(id))?.[0]||list(k)[0][0];
    }
    look.knitTone=knits.find(x=>x[0]===src.look?.knitTone)?.[0]||"cranberry";
    if(src.role!==1&&look.coat==='pleat')look.coat='field';
    return {role:src.role===1?1:0,look,owned,spent:Math.max(0,Math.floor(Number(src.spent)||0))};
  }
  let api,models,active,tab='coat',draft,angle=0,loading,place,remember,aim,preview,drag;
  const stage=new T.Group(),actor=new T.Group(),camera=new T.PerspectiveCamera(34,1,.05,360);
  const fill=new T.HemisphereLight(0xfff9e9,0xffdfc4,.95);
  const shade=new T.Mesh(new T.CircleGeometry(.51,40),new T.MeshBasicMaterial({color:0x253b21,transparent:true,opacity:.26,depthWrite:false}));
  const shadowMap=document.createElement('canvas');shadowMap.width=shadowMap.height=128;
  const ink=shadowMap.getContext('2d'),gradient=ink.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#fff');gradient.addColorStop(.5,'#ffffffac');gradient.addColorStop(1,'#ffffff00');
  ink.fillStyle=gradient;ink.fillRect(0,0,128,128);
  shade.material.map=new T.CanvasTexture(shadowMap);shade.material.opacity=.52;
  const flowers=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshStandardMaterial({roughness:.9}),480);
  flowers.frustumCulled=false;stage.add(flowers);
  function meadow(heightAt){
    const o=new T.Object3D();let n=0;
    function part(x,y,z,a,b,c,tilt,color){
      o.position.set(x,y,z);o.scale.set(a,b,c);o.rotation.z=tilt;o.updateMatrix();
      flowers.setMatrixAt(n,o.matrix);flowers.setColorAt(n++,new T.Color(color));
    }
    for(let i=0;i<40;i++){
      const across=(i%2?1:-1)*(.68+(i*1.843%1)*1.42),depth=(i*2.618%1)*3.3-2.18;
      const x=Math.cos(aim)*across+Math.sin(aim)*depth,z=-Math.sin(aim)*across+Math.cos(aim)*depth;
      const y=heightAt(place.x+x,place.z+z)-place.y,h=.095+(i*1.373%1)*.19;
      if(y<-.24||y>.35)continue;
      part(x,y+h*.46,z,.005,h*.56,.005,0,0x759049);
      for(const side of [-1,1])part(x+.022*side,y+.05,z,.012,.055,.01,-side*.61,0x8ba253);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        part(x+.025*Math.cos(a),y+h+.025*Math.sin(a),z,.025,.013,.011,a,i%3?0xfff9db:0xffbf52);
      }
      part(x,y+h,z+.01,.017,.017,.015,0xe89929);
    }
    flowers.count=n;flowers.instanceMatrix.needsUpdate=true;if(flowers.instanceColor)flowers.instanceColor.needsUpdate=true;
  }
  shade.rotation.x=-Math.PI/2;shade.position.y=.014;
  stage.name='Island observer';stage.add(actor,shade);actor.scale.setScalar(.442);
  function assemble(root){
    const extras={};
    function extra(key){
      const g=new T.Group();extras[key]=g;
      return (geo,c,x,y,z,sx=1,sy=1,sz=1)=>{
        const o=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,roughness:.68}));
        o.position.set(x,y,z);o.scale.set(sx,sy,sz);g.add(o);return o;
      };
    }
    const oval=new T.SphereGeometry(1,28,18),tube=new T.CylinderGeometry(1,1,1,24);
    for(const key of ['round','sun']){
      const add=extra(key);
      for(const side of [-1,1]){
        const x=side*.269;
        add(new T.TorusGeometry(.175,.014,10,44),0x553527,x,2.51,.694).rotation.y=side*.22;
        add(oval,0x52362c,side*.512,2.55,.382,.019,.018,.352).rotation.y=-side*.37;
        if(key==='sun')add(oval,0x59483b,x,2.51,.692,.176,.176,.012).rotation.y=side*.22;
      }
      add(oval,0x68462d,0,2.54,.737,.109,.017,.015);
    }
    let add=extra('daisy');
    for(let i=0;i<7;i++){
      const a=2*Math.PI*i/7;
      add(oval,0xfffae8,.406+.077*Math.sin(a),3.17+.077*Math.cos(a),.636,.042,.07,.031).rotation.z=-a;
    }
    add(oval,0xf5a936,.406,3.17,.676,.06,.06,.033);
    add=extra('twig');
    add(tube,0x5c883c,0,3.63,0,.016,.23,.016);
    for(const s of [-1,1])add(oval,0x89b74e,s*.09,3.78,0,.065,.13,.053).rotation.z=-s*.88;
    add=extra('berry');
    for(let i=0;i<3;i++){
      const ring=add(new T.TorusGeometry(.329+.009*i,.064,14,64),[0x932938,0xac3940,0xc44f4a][i],0,1.89+i*.068,0,1,.86,.9);
      ring.rotation.set(Math.PI/2,.08-i*.06,.07);
    }
    for(const sign of [-1,1]){
      const length=sign<0?.32:.46;
      const path=new T.CatmullRomCurve3([[.11,1.96,.29],[.14,1.83,.394],[.14+sign*.066,1.74,.409],[.17+sign*.104,1.95-length,.44]].map(v=>new T.Vector3(...v)));
      const ribbon=new T.TubeGeometry(path,28,.083,16,false),pos=ribbon.attributes.position;
      for(let i=0;i<pos.count;i++){
        const z=path.getPointAt(Math.floor(i/17)/28).z;
        pos.setZ(i,z+(pos.getZ(i)-z)*.36);
      }
      ribbon.computeVertexNormals();add(ribbon,sign<0?0xad3342:0xc04549,0,0,0);
      const end=path.getPoint(1);
      for(let j=-3;j<=3;j++)add(tube,0xe4a174,end.x+j*.021,end.y-.023,end.z,.008,.066,.009);
      add(oval,0xffcf91,end.x,end.y+.031,end.z,.08,.011,.033);
    }
    extra('noel');extra('pleat');
    extra('fern'); // Integrated into the skinned coat.
    add=extra('sail');
    for(const s of [-1,1])add(oval,0xffefd6,s*.144,1.792,.312,.056,.239,.036).rotation.z=-s*.7;
    add(oval,0xb54739,0,1.627,.361,.069,.071,.045);
    add=extra('scope');
    for(const s of [-1,1]){
      const strap=new T.CatmullRomCurve3([[.11,1.57,.422],[.18,1.74,.402],[.22,1.94,.333],[.18,2.09,-.035]].map(([x,y,z])=>new T.Vector3(s*x,y,z)));
      add(new T.TubeGeometry(strap,16,.017,7,false),0x493529,0,0,0);
      const x=s*.115;
      for(const [y,r,h,c] of [[1.47,.096,.235,0x28484a],[1.605,.071,.083,0x172d32],[1.647,.082,.029,0x293535],[1.389,.103,.023,0xc29551],[1.347,.108,.056,0x203236],[1.318,.084,.012,0x48878b]]){
        const piece=add(tube,c,x,y,.422,r,h,r);
        if(y<1.32){piece.material.metalness=.44;piece.material.roughness=.15}
      }
      for(let i=0;i<4;i++)add(tube,0x163534,x,1.5+i*.014,.422,.099,.006,.099);
      add(oval,0xa5d6cf,x-.027,1.309,.449,.022,.004,.012);
    }
    add(oval,0x263d3c,0,1.48,.42,.115,.058,.062);
    add(tube,0xb8894b,0,1.54,.426,.033,.071,.033);
    return IslandRig.build(root,extras);
  }
  async function load(){
    if(!window.hi3dModels)await new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='assets/hi3d-models.js';
      script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
    const all=await Promise.all(window.hi3dModels.map(async encoded=>{
      const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));
      const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      return new Promise((ok,bad)=>new GLTFLoader().parse(data,'',g=>{try{ok(assemble(g.scene.children[0]))}catch(err){bad(err)}},bad));
    }));
    models=all;
    apply(dialog.open?draft:api.state.wardrobe);
    if(dialog.open)render();
  }
  function apply(outfit){
    if(!models)return;
    const {role,look}=outfit;
    active=models[role];actor.clear();actor.add(active.root);
    const pigment=k=>k==="coat"&&look.coat==="noel"?knits.find(x=>x[0]===look.knitTone)[2]:list(k).find(x=>x[0]===look[k])[3];
    active.dress(look,pigment);window.__rigQA=active;
    for(const [id,g] of Object.entries(active.extras)){
      if(id==='daisyHat'){g.visible=look.face==='daisy'&&look.hat!=='barehead';continue}
      if(id==='daisy'){g.visible=look.face==='daisy'&&look.hat==='barehead';continue}
      if(id==='twigHat'){g.visible=look.face==='twig'&&look.hat!=='barehead';continue}
      if(id==='twig'){g.visible=look.face==='twig'&&look.hat==='barehead';continue}
      g.visible=Object.values(look).includes(id)||(id==="pleat"&&role===1&&look.coat==="noel");
    }
  }
  function position(){
    const {x,z,rotation,cell,size,cellCenter,heightAt,openGround}=api.world.wardrobeSite();
    place=null;
    const target={x:x+Math.sin(rotation+.78)*7,z:z+Math.cos(rotation+.78)*7};
    let best=Infinity;
    for(let r=0;r<22&&r<best;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
      const u=Math.floor(target.x/cell+size/2)+i,v=Math.floor(target.z/cell+size/2)+j;
      if(!openGround(u,v))continue;
      const p=cellCenter(u,v),h=heightAt(p.x,p.z);
      const direction=Math.atan2(p.x-x,p.z-z)-.68;
      let blocked=0;
      for(let l=1;l<=5;l++){
        const a=Math.floor((p.x+Math.sin(direction)*l)/cell+size/2),b=Math.floor((p.z+Math.cos(direction)*l)/cell+size/2);
        if(!openGround(a,b))blocked++;
      }
      const score=Math.abs(h-.3)+Math.hypot(i,j)+blocked*7;
      if(score<best){best=score;place={...p,y:h}}
    }
    if(!place)place={...target,y:heightAt(target.x,target.z)};
    aim=Math.atan2(place.x-x,place.z-z)-.68;
    meadow(heightAt);
    stage.position.set(place.x,place.y+.012,place.z);
  }
  let heading=0,lastPoseTime=0;
  let jumpAt=-Infinity;
  function celebrate(){
    jumpAt=performance.now();
    window.islandSound('gift');
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const burst=document.createElement('span');burst.className='dress-spark';preview.append(burst);
      burst.onanimationend=()=>burst.remove();
    }
  }
  function frame(t,walking,indoors){
    if(!api||!models)return;
    if(remember!==api.state.wardrobe){remember=api.state.wardrobe;apply(dialog.open?draft:remember);position()}
    const show=dialog.open;
    if(show&&drag===null&&Math.abs(angle)>Math.PI*4)angle%=Math.PI*2;
    flowers.visible=false;
    const firstPerson=false;
    actor.visible=show||!firstPerson;
    stage.visible=true;
    if(!stage.visible){prev=null;return}
    const point=show?place:walking?api.world.player:parked||place;
    const h=api.world.getSceneRefs().heightAt(point.x,point.z);
    stage.position.set(point.x,(indoors?api.world.roomFloorY():h)+.012,point.z);
    // Start after terrain regeneration and never skip a complete gesture on a slow frame.
    const now=performance.now();
    if(!show&&walking&&workTime<1)workTime+=Math.min(70,now-since)/1850;
    since=now;
    const workU=show?1:workTime;
    const facing=show?aim+angle:point.yaw==null?aim:point.yaw+Math.PI;
    // Turn a little while working so the hands and tool read from the usual
    // over-the-shoulder camera, then settle back to the player's heading.
    const step=walking&&!show&&prev?Math.hypot(point.x-prev.x,point.z-prev.z):0;
    const dt=Math.min(.1,Math.max(0,t-lastPoseTime));lastPoseTime=t;
    if(!walking||show||!prev)heading=facing;
    else if(step>.00001||workU<1||api.world.guiding){
      const target=step>.00001?Math.atan2(point.x-prev.x,point.z-prev.z):facing;
      const delta=target-heading;
      heading+=T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-10*dt,10*dt);
    }
    actor.rotation.y=heading+(show||workU<0||workU>=1?0:-.28*Math.sin(Math.PI*workU));
    prev=walking&&!show?point:null;
    if(window.photoPose)actor.rotation.y+=window.photoPose.turn;
    if(window.photoPose?.pose==='dig')active.pose(0,0,.42,'clear',false);
    else {
      const u=show?(now-jumpAt)/790:2;
      const joy=u<1&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.sin(Math.PI*u):0;
      const flight=Math.min(1,Math.max(0,(u-.14)/.69));
      if(joy)stage.position.y+=.36*4*flight*(1-flight)-.055*Math.sin(Math.PI*Math.min(1,u/.14));
      active.pose(t,step,workU,job,show,joy);
    }
    if(!show)return;
    const w=preview.clientWidth,hg=preview.clientHeight;
    if(!w||!hg)return;
    preparePreview();

    if(camera.aspect!==w/hg||paperRenderer.domElement.clientWidth!==w||lastHeight!==hg){
      paperRenderer.setSize(w,hg,false);lastHeight=hg;
      camera.aspect=w/hg;camera.updateProjectionMatrix();
    }
    const d=Math.max(3.98,3.2*hg/w);
    camera.position.set(place.x+Math.sin(aim)*d,h+1.53,place.z+Math.cos(aim)*d);
    camera.lookAt(place.x,h+.87,place.z);
    paperRenderer.render(paperScene,camera);
  }
  function options(el,rows,selected,onpick){
    el.replaceChildren(...rows.map(([id,label,extra,color])=>{
      const b=document.createElement('button');b.dataset.key=id;b.type='button';b.setAttribute('aria-pressed',id===selected);
      if(color){const chip=document.createElement('i');chip.style.background=color;b.append(chip)}
      b.append(label);
      if(extra){const small=document.createElement('small');small.textContent=extra;b.append(small)}
      b.onclick=()=>onpick(id);return b;
    }));
  }
  const giftNames={mistHat:'雾蓝雨帽',snowHat:'霜白冬帽',honeyHat:'蜜糖金帽子',
    noel:'费尔岛毛衣（莓果红、冷杉绿、暮蓝）',pleat:'松林绿百褶裙',berry:'山莓红围巾',fern:'蕨绿马甲',sail:'海盐蓝水手服',
    brick:'枫叶红探险帽',violet:'紫藤色探险帽',sea:'海岸蓝探险帽',round:'玳瑁色圆框眼镜',sun:'琥珀色墨镜',
    daisy:'白色雏菊发饰',twig:'嫩绿新芽发饰',pine:'松林绿背包',plum:'梅紫色背包',scope:'深灰色观鸟望远镜'
  };
  const gifts=tabs.flatMap(list).filter(row=>row[2]);
  const rank=cost=>cost>=10?'A':cost>=8?'B':cost>=5?'C':'D';
  const stars=t=>'★'.repeat(t==='D'?3:t==='C'?4:5);
  const giftDonors=new Map(),donors=giftDonors;
  function reward(records,previewOnly=false){
    const counts={3:0,4:0,5:0}, milestones={3:[1,3,6,9,12],4:[2,5,9,14],5:[2,5,8,12,16,20]};
    const donors=previewOnly?new Map():giftDonors;
    donors.clear();
    const result=[];
    for(const sp of records){
      if(!milestones[sp.stars]?.includes(++counts[sp.stars]))continue;
      const gift=gifts.find(([key,,cost])=>!souvenirHats.some(row=>row[0]===key)&&stars(rank(cost)).length===sp.stars&&!donors.has(key));
      if(!gift)continue;
      const [key,name]=gift;
      donors.set(key,sp);
      result.push({id:sp.id,key,color:gift[3],kind:tabs.find(k=>list(k).includes(gift)),text:"★".repeat(sp.stars)+' '+sp.name+' 赠送「'+giftNames[key]+'」'});
    }
    for(const [key,name,,color] of souvenirHats){
      const sp=records.find(r=>r.id===api?.state?.weatherGifts?.[key]);
      if(!sp)continue;
      donors.set(key,sp);
      result.push({id:sp.id,key,color,kind:'hat',text:sp.name+' 赠送「'+name+'」'});
    }
    return result;
  }
  const tag=(id,cost)=>donors.has(id)?stars(rank(cost))+donors.get(id).name+'赠':api.state.wardrobe.owned.includes(id)?'已拥有':stars(rank(cost))+'动物礼物';
  function bill(){
    return tabs.flatMap(k=>list(k).filter(([id])=>draft.look[k]===id&&!api.state.wardrobe.owned.includes(id)));
  }
  function selectTab(key){
    // Keep the whole tried-on look while switching tabs. Unowned gifts can be
    // previewed; saving them is already blocked by bill().
    tab=key;
    const next=api.state.newGifts?.find(id=>list(tab).some(row=>row[0]===id));
    if(next){
      if(next==='pleat')draft.role=1;
      draft.look[tab]=next;
    }
    angle=tab==='bag'&&draft.look.bag!=='scope'?Math.PI-.28:.16;
    jumpAt=-Infinity;
    apply(draft);render();
  }
  function render(){
    const owned=api.state.wardrobe.owned;
    const waiting=api.state.newGifts||[];
    const parcel=waiting.includes(draft.look[tab])?draft.look[tab]:null;
    $('dress-wallet').textContent=waiting.length?waiting.length+' 件待领':donors.size+' / '+gifts.length;
    options($('dress-roles'),[[0,'男生'],[1,'女生']],draft.role,i=>{draft.role=i;if(!i&&draft.look.coat==="pleat")draft.look.coat="field";apply(draft);render()});
    options($('dress-tabs'),tabs.map(k=>[k,catalog[k][0]]),tab,selectTab);
    const rows=[];
    for(const [id,name,cost,color] of list(tab)){
      if(id==='pleat'&&draft.role!==1)continue;
      if(id==='noel'){
        for(const [tone,label,c] of knits)rows.push({id,name:'费尔岛 · '+label,cost,color:c,tone});
      }else rows.push({id,name,cost,color});
    }
    const priority=id=>owned.includes(id)?donors.has(id)?0:1:waiting.includes(id)?2:3;
    rows.sort((a,b)=>priority(a.id)-priority(b.id));
    const grid=$('dress-items');
    $('dress-colors').hidden=true;
    $('dress-colors').replaceChildren();
    grid.replaceChildren(...rows.map(({id,name,cost,color,tone})=>{
      const b=document.createElement('button'),chip=document.createElement('i'),text=document.createElement('span'),small=document.createElement('small'),seal=document.createElement('strong');
      b.type='button';b.dataset.key=id;b.dataset.status=['received','base','pending','locked'][priority(id)];
      b.setAttribute('aria-pressed',draft.look[tab]===id&&(!tone||draft.look.knitTone===tone));
      chip.style.background=color;
      text.textContent=name;
      small.textContent=cost?stars(rank(cost))+(donors.has(id)?' '+donors.get(id).name+'赠':' 动物礼物'):'基础装扮';
      text.append(small);
      seal.textContent=['已领','已有','待领','未得'][priority(id)];
      b.append(chip,text,seal);
      b.onclick=()=>{
        draft.look[tab]=id;
        if(tone)draft.look.knitTone=tone;
        angle=tab==='bag'&&id!=='scope'?Math.PI-.28:.16;
        jumpAt=-Infinity;apply(draft);render();
      };
      return b;
    }));
    for(const b of $('dress-tabs').children)b.classList.toggle('has-parcel',list(b.dataset.key).some(([id])=>waiting.includes(id)));
    const items=bill();
    $('dress-tip').textContent=!models?'正在准备角色…':parcel?donors.get(parcel).name+'送给你「'+giftNames[parcel]+'」':items.length?'试穿中 · 等待动物赠送':'已获得的礼物可以随时穿戴';
    const save=$('dress-save');
    save.disabled=!models||(!parcel&&!!items.length);
    save.textContent=parcel?'领取礼物 · '+giftNames[parcel]:items.length?'尚未获得':'保存装扮';
    save.classList.toggle('claiming',!!parcel);
  }
  const paperScene=new T.Scene();
  let paperRenderer,lastHeight;
  function preparePreview(){
    if(paperRenderer)return;
    paperRenderer=new T.WebGLRenderer({alpha:true,antialias:true});
    paperRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    preview.prepend(paperRenderer.domElement);
  }
  const keyLight=new T.DirectionalLight(0xfff4dc,2);
  keyLight.position.set(3,6,4);
  paperScene.add(keyLight,new T.HemisphereLight(0xfff8ed,0xffe1b8,1.85));
  function open(){
    if(dialog.open)return;
    jumpAt=-Infinity;
    if(api.world.indoors)return api.toast('走出木屋就可以换装了');
    draft=read(api.state.wardrobe);angle=.12;tab='coat';
    const first=api.state.newGifts?.[0];
    if(!place)position();
    if(first)selectTab(tabs.find(k=>list(k).some(row=>row[0]===first))||'coat');
    else {apply(draft);render()}
    dialog.showModal();
    paperScene.add(stage);
    loading?.catch(()=>{$('dress-tip').textContent='角色载入失败，请刷新页面'});
  }
  function init(config){
    api=config;preview=$('fitting');
    const scene=api.world.getSceneRefs().scene;
    scene.add(stage,fill);
    stage.visible=fill.visible=false;
    loading=load();loading.catch(console.error);
    loading.then(()=>{
      const warm=()=>{
        if(dialog.open||paperRenderer||document.hidden)return;
        preparePreview();
        // Warm the actual preview context, including mesh uploads, before the first fitting.
        const prime=()=>{
          if(dialog.open||stage.parent!==scene)return;
          const visible=stage.visible;
          try{
            paperScene.add(stage);stage.visible=true;
            camera.position.copy(stage.position);camera.position.z+=4.6;camera.position.y+=1.45;
            camera.lookAt(stage.position.x,stage.position.y+.9,stage.position.z);
            paperRenderer.render(paperScene,camera);
          }finally{scene.add(stage);stage.visible=visible}
        };
        if(paperRenderer.compileAsync)paperRenderer.compileAsync(actor,camera,paperScene).then(prime,()=>{});
        else prime();
      };
      setTimeout(warm,0);
    },()=>{});
    $('dress-btn').onclick=open;
    let closing=false;
    const leavePreview=async()=>{
      if(closing||!dialog.open)return;
      closing=true;
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const anim=dialog.animate([{opacity:1,transform:'none'},{opacity:.92,transform:'perspective(1400px) rotateY(-6deg) scale(.95)'},{opacity:0,transform:'translate(-18vw,19vh) scale(.48)'}],{duration:280,easing:'ease-in',fill:'forwards'});
        await anim.finished.catch(()=>{});anim.cancel();
      }
      api.world.resumeAfterMenu();dialog.close();closing=false;
    };
    dialog.addEventListener('cancel',e=>{e.preventDefault();leavePreview()});
    $('dress-close').onclick=leavePreview;
    dialog.onclose=()=>{
      if(dialog.open)return;
      scene.add(stage);fill.visible=false;apply(api.state.wardrobe);drag=null;
    };
    $('dress-save').onclick=()=>{
      if(closing||!models)return;
      const parcel=draft.look[tab],owned=api.state.wardrobe.owned;
      if(api.state.newGifts?.includes(parcel)&&!owned.includes(parcel)){
        owned.push(parcel);api.giftSummary();
        if(!api.save()){owned.pop();api.giftSummary();api.toast('未能保存，请重新领取');return}
        draft.owned=owned.slice();apply(draft);render();celebrate();
        $('dress-tip').textContent='已领取「'+giftNames[parcel]+'」，保存后穿上岛。';
        return;
      }
      if(bill().length)return render();
      const before=api.state.wardrobe;
      api.state.wardrobe=read({...draft,owned:before.owned,spent:before.spent});
      if(!api.save()){api.state.wardrobe=before;$('dress-tip').textContent='保存失败，请重试';return}
      api.update();window.islandSound('paper');leavePreview();api.toast('已换好装扮');
    };
    preview.onpointerdown=e=>{drag={x:e.clientX,angle};preview.setPointerCapture(e.pointerId)};
    preview.onpointermove=e=>{if(drag)angle=drag.angle+(e.clientX-drag.x)*.014};
    preview.onpointerup=e=>{if(drag&&Math.abs(e.clientX-drag.x)<4)angle=0;drag=null};
    preview.onlostpointercapture=()=>drag=null;
  }
  let parked,prev,since=-Infinity,workTime=1,job;
  function checkStand(){
    if(!api||api.world.walking)return;
    const p=parked||place;
    if(p&&!api.world.playerFree(p.x,p.z)){parked=null;position()}
  }
  function stand(){
    if(!place)position();
    return parked?{...parked}:{x:place.x,z:place.z,yaw:aim-Math.PI};
  }
  function work(kind){if(api.world.following){since=performance.now();workTime=0;job=kind}}
  const faces=[0,1].map(role=>{
    const pic=new Image();pic.src='data/observer'+role+'.png';return pic;
  });
  function portrait(canvas){
    const role=api.state.wardrobe.role,img=faces[role];
    if(!img.complete){img.onload=()=>portrait(canvas);return}
    if(!img.naturalWidth)return;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,role?94:128,0,role?480:446,role?480:446,0,0,canvas.width,canvas.height);
  }
  return {portrait,reward,init,read,open,frame,stand,checkStand,work,park(p){parked=p;prev=null;workTime=1;since=-Infinity}};
})();


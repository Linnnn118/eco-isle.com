(() => {
  const T=window.THREE;
  const {unit,material,painted,referenceColor,tangent,elevation,noise}=window.GlobeTerrain;
  const random=d3.randomLcg(.2355);
  const rand=(a,b)=>a+(b-a)*random();
  function mesh(parent,geometry,finish,x=0,y=0,z=0) {
    const item=new T.Mesh(geometry,finish);
    item.position.set(x,y,z);item.castShadow=true;item.receiveShadow=true;
    parent.add(item);
    return item;
  }
  function softenedBox(w,h,d,roundness=.035) {
    const radius=Math.min(roundness,w*.2,h*.19,d*.2);
    const geometry=new T.BoxGeometry(w,h,d,3,3,3);
    const inner=new T.Vector3(w/2-radius,h/2-radius,d/2-radius);
    const p=new T.Vector3(), q=new T.Vector3(), n=new T.Vector3();
    const xyz=geometry.attributes.position, normals=geometry.attributes.normal;
    for(let i=0;i<xyz.count;i++) {
      p.fromBufferAttribute(xyz,i);
      q.set(T.MathUtils.clamp(p.x,-inner.x,inner.x),T.MathUtils.clamp(p.y,-inner.y,inner.y),
        T.MathUtils.clamp(p.z,-inner.z,inner.z));
      n.copy(p).sub(q).normalize();
      p.copy(q).addScaledVector(n,radius);
      xyz.setXYZ(i,p.x,p.y,p.z);normals.setXYZ(i,n.x,n.y,n.z);
    }
    return geometry;
  }
  function pole(parent,a,b,r,finish) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const dir=end.clone().sub(start);
    const post=mesh(parent,new T.CylinderGeometry(r*.78,r,dir.length(),7),finish);
    post.position.copy(start).addScaledVector(dir,.5);
    post.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
    return post;
  }
  function building(parent,id,x,z) {
    const group=new T.Group();
    group.name=id;
    group.position.set(x,.075,z);
    parent.add(group);
    return group;
  }
  function batchBuilding(building,finish) {
    building.updateWorldMatrix(true,true);
    const origin=building.matrixWorld.clone().invert();
    const map=new T.Matrix4(),transform=new T.Matrix4(),instance=new T.Matrix4(),normalMatrix=new T.Matrix3();
    const p=new T.Vector3(),n=new T.Vector3(),key=new T.Vector3(-.62,.72,.43).normalize();
    const color=new T.Color(),instanceTint=new T.Color(),highlight=new T.Color();
    const positions=[],normals=[],colors=[];
    building.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const source=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry;
      const normal=source.attributes.normal,vertices=source.attributes.position;
      const layers=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const spans=layers.length>1?source.groups:[{start:0,count:vertices.count,materialIndex:0}];
      map.multiplyMatrices(origin,mesh.matrixWorld);
      const copies=mesh.isInstancedMesh?mesh.count:1;
      for(let copy=0;copy<copies;copy++){
        transform.copy(map);
        if(mesh.isInstancedMesh){
          mesh.getMatrixAt(copy,instance);transform.multiply(instance);
        }
        instanceTint.setRGB(1,1,1);
        if(mesh.instanceColor)mesh.getColorAt(copy,instanceTint);
        normalMatrix.getNormalMatrix(transform);
        for(const {start,count,materialIndex} of spans){
          const material=layers[materialIndex],pigment=material.userData.cityPigment;
          for(let i=start;i<start+count;i++){
            p.fromBufferAttribute(vertices,i).applyMatrix4(transform);
            n.fromBufferAttribute(normal,i).applyMatrix3(normalMatrix).normalize();
            color.copy(material.color).multiply(instanceTint);
            if(pigment){
              const direction=n.dot(key)*.5+.5;
              const grain=.5+.5*Math.sin(p.x*21+p.y*13+p.z*19);
              highlight.copy(pigment.dark).lerp(pigment.light,direction*.81+grain*.19);
              color.lerp(highlight,pigment.weight);
            }
            positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
            colors.push(color.r,color.g,color.b);
          }
        }
      }
      if(source!==mesh.geometry)source.dispose();
    });
    if(!positions.length)return;
    for(const part of building.children)part.visible=false;
    const body=new T.BufferGeometry();
    body.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    body.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    body.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const batch=new T.Mesh(body,finish);
    batch.name='Colored miniature / batched faces';
    batch.castShadow=true;batch.receiveShadow=true;
    building.add(batch);
  }
  function citySite(isOnLand) {
    const site=[121.50127,31.23550];
    // Keep a geographically accurate marker. The model footprint is exaggerated at globe scale.
    const footprint=[[-4,-1.15],[4,-1.15],[-4,1.35],[4,1.35],[0,0],[0,-1.3],[0,1.4]];
    let display=site;
    for(let west=0;west<=5;west+=.15) {
      const candidate=[site[0]-west,site[1]-.10*west];
      if(footprint.every(([x,z])=>isOnLand([candidate[0]+x*.655,candidate[1]-z*.565]))) {
        display=candidate;break;
      }
    }
    return display;
  }

  function city(root,display) {
    const group=new T.Group();
    group.name='02 · Shanghai / independent building groups';
    root.add(group);
    tangent(group,...display,elevation(...display)+.10);
    const ground=glazed(material('Lujiazui · raised green plaza',referenceColor('grass',.58,.72)),'grass',.56,.71,.70);
    function glazed(finish,source,tone,patch,weight=.61) {
      const dark=referenceColor(source,Math.max(.02,tone-.36),patch);
      const light=referenceColor(source,Math.min(.98,tone+.35),1-patch);
      finish.userData.cityPigment={dark,light,weight};
      const basePaint=finish.onBeforeCompile;
      finish.onBeforeCompile=shader=>{
        basePaint(shader);
        shader.uniforms.cityShade={value:dark};
        shader.uniforms.cityGlow={value:light};
        shader.uniforms.cityTintWeight={value:weight};
        shader.fragmentShader=`uniform vec3 cityShade,cityGlow;
        uniform float cityTintWeight;
        `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          vec3 cityAxis=normalize(paintNormal);
          float facadeLight=dot(cityAxis,normalize(vec3(-.65,.7,.42)))*.5+.5;
          vec2 facadeGrain=vec2(paintPosition.x+paintPosition.z*.68,paintPosition.y);
          float pigment=.5+.5*sin(facadeGrain.x*9.4+sin(facadeGrain.y*14.4)*1.7);
          float colorBand=smoothstep(.16,.85,facadeLight*.77+pigment*.23);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(cityShade,cityGlow,colorBand),cityTintWeight);
        `);
      };
      return finish;
    }
    const stone=glazed(material('Lujiazui · stone foundation',referenceColor('stone',.35,.32)),'stone',.46,.32);
    const cream=glazed(material('Lujiazui · sunlit limestone',referenceColor('stone',.90,.30)),'stone',.73,.28,.55);
    const teal=glazed(painted(material('Lujiazui · pale steel-blue glazing',referenceColor('glazing',.61,.70),.68),.43,3.6,.34),'glazing',.60,.70,.68);
    const pale=painted(material('Lujiazui · ivory brush reflections','#d0c7b4',.83),.38,4.2,.35);
    const dark=painted(material('Lujiazui · slate mullions','#627f91',.86),.42,3.7,.37);
    const rose=glazed(painted(material('Oriental Pearl · muted rose glaze',referenceColor('pearl',.30,.63)),.38,5.4,.39),'pearl',.52,.63,.70);
    const highlight=material('Glazing · broken sunlit strokes','#e7d4ae');
    const softReflection=material('Glazing · blue grey brush strokes',referenceColor('glazing',.57,.34));
    const glassStroke=[pale,softReflection,highlight];
    const bankShape=new T.Shape();
    bankShape.moveTo(-4.21,-.28);
    bankShape.bezierCurveTo(-4.13,-1.10,-2.88,-1.29,-1.31,-1.28);
    bankShape.bezierCurveTo(.41,-1.51,2.32,-1.30,3.24,-1.12);
    bankShape.bezierCurveTo(4.0,-1.01,4.24,-.6,4.28,-.16);
    bankShape.bezierCurveTo(4.27,.38,3.58,.61,3.18,.66);
    bankShape.bezierCurveTo(2.61,.93,2.61,1.26,1.65,1.35);
    bankShape.bezierCurveTo(-.30,1.46,-1.68,1.34,-2.84,1.14);
    bankShape.bezierCurveTo(-3.75,.92,-4.3,.56,-4.21,-.28);
    function podium(y,height,bevel,finish) {
      const geometry=new T.ExtrudeGeometry(bankShape,{
        depth:height,steps:height>.1?12:6,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,
        bevelSegments:3,curveSegments:14
      });
      geometry.rotateX(-Math.PI/2);
      const vertices=geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        const x=vertices.getX(i),z=vertices.getZ(i),y=vertices.getY(i);
        const level=T.MathUtils.clamp(y/height,0,1);
        const grain=(noise(x*12+level*3,z*13-level*2)-.5)*Math.sin(Math.PI*level);
        const scale=1+.027*grain;
        vertices.setXYZ(i,x*scale,y+grain*height*.19,z*scale);
      }
      geometry.computeVertexNormals();
      return mesh(group,geometry,finish,0,y,0);
    }
    podium(-.263,.223,.041,stone).name='Inset ochre foundation';
    podium(-.038,.071,.027,ground).name='Sculpted miniature shore';
    const pavement=bankShape.getPoints(6).map(p=>new T.Vector3(p.x*.965,.054,-p.y*.91));
    const stroll=new T.CatmullRomCurve3(pavement.slice(0,-1),true,'centripetal');
    const promenade=mesh(group,new T.TubeGeometry(stroll,100,.028,5,true),cream);
    promenade.name='Hand-shaped sunlit promenade';
    const landmarkMaterial={
      pearl:[cream,rose],jinmao:[cream,dark],financial:[teal,pale],tower:[teal,pale]
    };
    function bands(item,w,h,d,finish,n) {
      const stripes=new T.InstancedMesh(panelGeometry,stoneFrame,n+Math.ceil(n/3));
      stripes.name='Inset cornices and colored glazing glints';
      const brush=new T.Object3D();
      let count=0;
      for(let i=0;i<n;i++){
        const row=(i+.8)*h/n, width=w*rand(.23,.72);
        brush.position.set((w-width)*rand(-.43,.43),row,d*.51);
        brush.scale.set(width,rand(.014,.036),.019);
        brush.rotation.set(0,0,rand(-.019,.022));
        brush.updateMatrix();
        stripes.setMatrixAt(count,brush.matrix);
        stripes.setColorAt(count++,(i%5===0?finish:glassStroke[i%3]).color);
        if(i%3===0){
          brush.position.set(w*.51,row,d*rand(-.13,.13));
          brush.scale.set(.012,rand(.023,.05),d*rand(.22,.48));
          brush.rotation.set(0,0,0);
          brush.updateMatrix();
          stripes.setMatrixAt(count,brush.matrix);
          stripes.setColorAt(count++,glassStroke[(i+1)%3].color);
        }
      }
      item.add(stripes);
    }
    const stoneFrame=material('Stonework · ochre and blue-grey microdetail','#ffffff');
    const panelGeometry=new T.BoxGeometry(1,1,1);
    const panePalette=[
      referenceColor('glazing',.33,.78),referenceColor('glazing',.84,.67),
      referenceColor('stone',.55,.70),referenceColor('stone',.94,.35),
      referenceColor('stone',.24,.56),referenceColor('stone',.74,.04)
    ];
    function facadePanels(item,w,h,d,rows,columns,lightStone=false) {
      const panels=new T.InstancedMesh(panelGeometry,stoneFrame,rows*columns*4);
      panels.name='Window panes / four facades';
      const brush=new T.Object3D();
      let k=0;
      for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
        const y=(row+.59)*h/rows;
        const scale=rand(.52,.92);
        const shade=lightStone?(row+col)%3+2:(row*3+col)%panePalette.length;
        for(let side=0;side<4;side++){
          const onEnd=side%2===0,sign=side<2?1:-1;
          const u=(col+.5)/columns-.5;
          brush.position.set(onEnd?u*w:sign*w*.504,y,onEnd?sign*d*.504:u*d);
          brush.scale.set(w/columns*.58*scale,h/rows*.27*scale,d/columns*.57*scale);
          if(onEnd)brush.scale.z=.009;else brush.scale.x=.009;
          brush.rotation.set(0,0,rand(-.012,.014));
          brush.updateMatrix();
          panels.setMatrixAt(k,brush.matrix);
          panels.setColorAt(k++,panePalette[(shade+side*2)%panePalette.length]);
        }
      }
      item.add(panels);
    }

    const paving=[cream,stone,pale];
    const landing=mesh(group,softenedBox(.57,.035,1.32,.012),cream,3.37,.024,.23);
    landing.rotation.y=.24;
    for(let i=0;i<29;i++) {
      const a=i/29*Math.PI*2;
      const x=Math.cos(a)*3.3,z=Math.sin(a)*1.21;
      const flagstone=mesh(group,softenedBox(rand(.07,.17),.021,rand(.065,.12),.011),paving[i%3],x,.045,z);
      flagstone.rotation.y=a+.1*rand(-1,1);flagstone.castShadow=false;
    }
    const shrubMaterials=['#6d914e','#8b9e57','#a5ac66'].map((color,i)=>material('Plaza · planted crown '+(i+1),color));
    const shrubGeometry=new T.IcosahedronGeometry(.13,1);
    for(let i=0;i<19;i++){
      const angle=i/19*Math.PI*2;
      const littleTree=mesh(group,shrubGeometry,shrubMaterials[i%3],Math.cos(angle)*rand(2.78,3.75),
        rand(.10,.21),Math.sin(angle)*rand(.81,1.28));
      littleTree.scale.set(rand(.67,1.3),rand(.75,1.45),rand(.73,1.22));
    }
    const pearl=building(group,'Oriental Pearl Tower',-1.42,.17);
    mesh(pearl,new T.CylinderGeometry(.36,.52,.21,11),stone,0,.11);
    mesh(pearl,new T.CylinderGeometry(.085,.15,3.79,10),landmarkMaterial.pearl[0],0,2.01);
    for(let i=0;i<3;i++) {
      const a=i*Math.PI*2/3;
      pole(pearl,[Math.cos(a)*.59,.13,Math.sin(a)*.59],[Math.cos(a)*.09,1.43,Math.sin(a)*.09],.075,cream);
    }
    const roseLight=glazed(painted(material('Oriental Pearl · rose highlights',referenceColor('pearl',.76,.12)),.42,5.8,.38),'pearl',.72,.12,.66);
    for(const [y,r] of [[1.52,.36],[3.01,.25],[3.73,.08]]) {
      const pod=mesh(pearl,new T.SphereGeometry(r,24,16),y>2?roseLight:rose,0,y);
      pod.scale.y=.92;
      for(const offset of [-.17,.035,.23]) {
        const ringRadius=r*Math.sqrt(1-offset**2)*1.003;
        const belt=mesh(pearl,new T.TorusGeometry(ringRadius,.006+r*.018,5,30),offset>0?roseLight:cream,0,y+offset*r,0);
        belt.rotation.x=Math.PI/2;
      }
    }
    for(let i=0;i<5;i++){
      const collar=mesh(pearl,new T.CylinderGeometry(.11,.113,.033,12),i%2?stone:pale,0,1.96+i*.154,0);
      collar.castShadow=false;
    }
    pole(pearl,[0,3.72,0],[0,4.93,0],.027,cream);

    const jin=building(group,'Jin Mao Tower',-.49,-.27);
    for(let i=0;i<9;i++){
      const w=.76*(1-i*.076), y=.24+i*.445;
      mesh(jin,softenedBox(w,.46,w*.83,.045),landmarkMaterial.jinmao[i%2],0,y,0);
      mesh(jin,softenedBox(w*1.033,.033,w*.856,.01),pale,0,y+.22,0);
      const detail=new T.Group();
      jin.add(detail);
      detail.position.y=y-.23;
      facadePanels(detail,w,.41,w*.83,2,Math.max(2,4-Math.floor(i/3)),true);
    }
    pole(jin,[0,4.0,0],[0,4.51,0],.043,cream);

    const swfc=building(group,'Shanghai World Financial Center',1.28,-.12);
    const outline=new T.Shape();
    outline.moveTo(-.48,0);outline.lineTo(.48,0);outline.lineTo(.40,4.83);
    outline.lineTo(-.40,4.83);outline.closePath();
    const aperture=new T.Path();
    aperture.moveTo(-.255,4.66);aperture.lineTo(.255,4.66);aperture.lineTo(.16,4.17);aperture.lineTo(-.16,4.17);aperture.closePath();
    outline.holes.push(aperture);
    const fin=new T.ExtrudeGeometry(outline,{depth:.56,steps:8,bevelEnabled:true,bevelThickness:.025,bevelSize:.024,bevelSegments:1});
    fin.translate(0,0,-.28);
    mesh(swfc,fin,landmarkMaterial.financial);
    const wall=glazed(material('Financial Center · solid blue-gray mass',referenceColor('glazing',.52,.78)),'glazing',.53,.73,.68);
    const solid=mesh(swfc,softenedBox(.80,4.13,.536,.035),wall,0,2.055);
    solid.name='Solid lower volume below the crown aperture';
    bands(swfc,.80,4.04,.62,pale,19);
    facadePanels(swfc,.78,4.02,.61,24,4);

    const tower=building(group,'Shanghai Tower',.33,.20);
    const points=[],index=[], levels=32, edges=10;
    for(let j=0;j<=levels;j++){
      const t=j/levels,r=.51*(1-t*.47),twist=t*2.25;
      for(let i=0;i<edges;i++){
        const a=i/edges*Math.PI*2+twist;
        points.push(Math.cos(a)*r,t*5.75,Math.sin(a)*r*.83);
        if(j<levels){
          const k=j*edges+i,next=j*edges+(i+1)%edges;
          index.push(k,k+edges,next,next,k+edges,next+edges);
        }
      }
    }
    const shell=new T.BufferGeometry();
    const uv=[];
    for(let y=0;y<=levels;y++)for(let x=0;x<edges;x++)uv.push(x/edges,y/levels);
    shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    shell.setAttribute('position',new T.Float32BufferAttribute(points,3));shell.setIndex(index);shell.computeVertexNormals();
    const centralCore=mesh(tower,new T.CylinderGeometry(.23,.445,5.70,20),
      glazed(material('Shanghai Tower · continuous glazed body',referenceColor('glazing',.68,.27)),'glazing',.69,.26,.70),0,2.85);
    centralCore.name='Solid tower volume behind the outer glazing';
    mesh(tower,shell,landmarkMaterial.tower);
    for(let j=0;j<points.length/3;j+=edges*4){
      const k=j*3;
      const rib=mesh(tower,new T.TorusGeometry(Math.abs(points[k+1]/5.75*.24-.51),.009,5,16),pale,0,points[k+1],0);
      rib.rotation.x=Math.PI/2;rib.scale.y=.84;
    }
    mesh(tower,new T.CylinderGeometry(.25,.29,.16,10),pale,0,5.74);
    const glazing=new T.InstancedMesh(panelGeometry,stoneFrame,55);
    glazing.name='Shanghai Tower / brushed vertical glazing facets';
    const streak=new T.Object3D();
    for(let i=0;i<glazing.count;i++){
      const t=(i%11+1)/12, sector=Math.floor(i/11);
      const a=sector*.38-1.02+t*2.25;
      const radius=.51*(1-t*.47);
      streak.position.set(Math.cos(a)*radius*.981,t*5.75,Math.sin(a)*radius*.83*.981);
      streak.rotation.set(0,-a+Math.PI/2,.06);
      streak.scale.set(rand(.022,.064),rand(.058,.17),.011);
      streak.updateMatrix();
      glazing.setMatrixAt(i,streak.matrix);
      glazing.setColorAt(i,panePalette[(i*5+sector)%panePalette.length]);
    }
    tower.add(glazing);
    const roofFinishes=[
      material('District · muted terracotta tiles','#b06d5d'),
      material('District · copper patina','#668f82'),
      material('District · light sandstone','#d8be8b'),
      material('District · blue-grey slate','#697d8d')
    ];
    // A planted fringe fills the gaps between the promenade and the smaller roofs.
    const planting=new T.IcosahedronGeometry(1,1);
    const gardens=new T.Group();
    gardens.name='River garden planting';
    group.add(gardens);
    const parks=Array.from({length:6},(_,i)=>painted(material('River garden '+i,
      referenceColor('grass',.28+.105*i,.18+.14*i)),.36,7,.38));
    for(let i=0;i<62;i++){
      const x=-3.96+i*.129;
      const rim=Math.sqrt(Math.max(0,1-(x/4.24)**2));
      const z=(i%3===0?-1:1)*rim*(.70+noise(i*.83,2)*.46);
      const scale=.055+noise(i*.61,6)*.14;
      const plant=mesh(gardens,planting.clone(),parks[i%6],x,.06+scale*.42,z);
      plant.scale.set(scale*1.25,scale*(.57+noise(i,.24)),scale*.94);
    }
    const promenadeStone=material('Riverfront · warm sandstone paving','#d9c79c');
    const quayCoping=material('Riverfront · ivory stone coping','#eee0bc');
    for(let i=0;i<34;i++){
      const x=-3.62+i*.215,z=.91*Math.sqrt(1-(x/4.22)**2);
      const slab=mesh(gardens,softenedBox(.183,.021,.135,.008),i%5===0?quayCoping:promenadeStone,x,.063,z);
      slab.rotation.y=Math.atan2(x*.048,1);
      if(i%4===0){
        mesh(gardens,softenedBox(.026,.143,.027,.005),quayCoping,x,.13,z+.085);
        mesh(gardens,softenedBox(.23,.019,.023,.005),quayCoping,x+.10,.204,z+.085);
      }
    }
    for(const [x,z,w] of [[-2.65,-.64,.54],[-1.4,.52,.49],[2.35,-.53,.62],[3.14,.4,.42]]){
      mesh(gardens,softenedBox(w,.029,.34,.011),promenadeStone,x,.06,z);
      mesh(gardens,softenedBox(w*.52,.042,.13,.012),parks[3],x,.094,z);
    }
    const trimDetails=[
      material('Rose clay · window ledges','#c49279'),
      material('Honey limestone · window ledges','#ead4a9'),
      material('Verdigris · window ledges','#91b2a4')
    ];
    const districtTones={glass:[.28,.76],stone:[.36,.72],ochre:[.42,.78],cream:[.66,.92],rose:[.47,.74],jade:[.40,.81]};
    const infill=[
      {x:-70,y:-12,width:7,height:6,depth:5,material:'rose',roof:'gable',annex:[1,2,2]},
      {x:-53,y:12,width:6,height:5,depth:5,material:'ochre',roof:'gable',annex:[-1,2,3]},
      {x:34,y:12,width:7,height:8,depth:5,material:'cream',roof:'mansard',annex:[2,2,3]},
      {x:72,y:7,width:7,height:6,depth:5,material:'stone',roof:'cupola',annex:[-1,3,2]},
      {x:-78,y:5,width:6,height:7,depth:4,material:'jade',roof:'gable',annex:[1,2,2]},
      {x:-40,y:-14,width:7,height:8,depth:4,material:'rose',roof:'mansard',annex:[-1,2,2]},
      {x:16,y:-15,width:6,height:7,depth:4,material:'jade',roof:'flat',annex:[1,2,2]},
      {x:55,y:13,width:6,height:9,depth:4,material:'ochre',roof:'gable',annex:[-1,2,3]}
    ].map((house,i)=>({...house,id:'garden-edge-'+(i+1)}));
    for(const d of [...window.shanghaiDistrict,...infill]) {
      const house=building(group,d.id,d.x*.044,d.y*.055);
      const w=d.width*.043,h=d.height*.071,z=d.depth*.066;
      const [lo,hi]=districtTones[d.material];
      const patch=noise(d.x*.035+1.7,d.y*.046-3.1);
      const tone=T.MathUtils.lerp(lo,hi,noise(d.width*.67+d.height*.105,d.x*.29));
      const source=d.material==='glass'?'glazing':'stone';
      const facadeColor=referenceColor(source,tone,patch);
      if(d.material==='rose')facadeColor.lerp(new T.Color('#d18879'),.53);
      if(d.material==='jade')facadeColor.lerp(new T.Color('#79a69b'),.69);
      if(d.material==='ochre')facadeColor.lerp(new T.Color('#d9ac6c'),.48);
      const trimColor=referenceColor(source,Math.min(.96,tone+.27),1-patch);
      const facade=glazed(painted(material(d.id+' · sampled façade',facadeColor),.44,4.2,.36),
        d.material==='rose'?'pearl':source,tone,patch,d.material==='rose'||d.material==='jade'||d.material==='ochre'?.29:.64);
      const trim=glazed(painted(material(d.id+' · sampled cornice',trimColor),.32,5.1,.33),
        'stone',Math.min(.90,tone+.25),1-patch,.50);
      mesh(house,softenedBox(w,h,z),facade,0,h*.5,0);
      mesh(house,softenedBox(w*1.025,.048,z*1.035,.014),trim,0,h,0);
      const roofColor=roofFinishes[(Math.round(d.x+d.y+d.width)+256)%roofFinishes.length];
      if(d.roof==='gable'||d.roof==='mansard'){
        const roof=new T.Shape();
        roof.moveTo(-w*.52,0);roof.lineTo(w*.52,0);
        roof.lineTo(w*.32,.12);roof.lineTo(0,.24);roof.lineTo(-w*.32,.12);
        roof.closePath();
        const profile=new T.ExtrudeGeometry(roof,{depth:z*.97,bevelEnabled:false});
        profile.translate(0,0,-z*.485);
        mesh(house,profile,roofColor,0,h+.005,0).name='Silhouette / pitched roof';
      } else if(d.roof==='cupola'){
        mesh(house,new T.CylinderGeometry(w*.195,w*.23,.13,9),roofColor,0,h+.086);
        mesh(house,new T.SphereGeometry(w*.20,12,7,0,Math.PI*2,0,Math.PI/2),trim,0,h+.15);
      } else {
        mesh(house,softenedBox(w*.67,.12,z*.62,.017),roofColor,0,h+.078);
      }
      const [offset,annexWidth,annexHeight]=d.annex;
      mesh(house,softenedBox(annexWidth*.042,annexHeight*.064,z*.62,.023),trim,offset*.04,annexHeight*.032,z*.23);
      bands(house,w,h,z,trim,Math.max(3,Math.round(h*5)));
      facadePanels(house,w*.96,h*.93,z,Math.max(3,Math.round(h*7)),Math.max(2,Math.round(w*8)),d.material!=='glass');
      const trimDetail=trimDetails[(Math.round(Math.abs(d.x)+d.width))%trimDetails.length];
      for(const side of [-1,1])for(let j=0;j<3;j++){
        const y=h*(.27+j*.23);
        mesh(house,softenedBox(w*.74,.019,.021,.004),trimDetail,0,y,side*z*.512);
      }
      const lobby=mesh(house,softenedBox(w*.39,Math.min(.20,h*.24),.023,.01),dark,0,.095,z*.516);
      lobby.castShadow=false;
      const rooftop=mesh(house,softenedBox(w*.23,.051,z*.26,.012),trim,-w*.17,h+.05,-z*.12);
      rooftop.castShadow=false;
      if(d.roof==='flat'||d.roof==='cupola'){
        mesh(house,softenedBox(w*.51,.019,.037,.004),roofColor,0,h+.13,-z*.20);
        mesh(house,softenedBox(.043,.099,.045,.008),trim,w*.22,h+.097,z*.16);
      }
    }
    const batchMaterial=painted(new T.MeshStandardMaterial({
      name:'Lujiazui · hand-colored model geometry',vertexColors:true,roughness:.91,metalness:0
    }),.94,7.1);
    const basePaint=batchMaterial.onBeforeCompile;
    batchMaterial.onBeforeCompile=shader=>{
      basePaint(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 brush=paintPosition*vec3(44.,16.,39.);
        float glaze=sin(brush.x+sin(brush.y*1.7)*1.4+brush.z)*sin(brush.y*.84-brush.z*.42);
        float bristle=sin(brush.x*4.8+brush.z*4.2+sin(brush.y*.81)*2.2)*sin(brush.y*2.9-brush.z*.67);
        float broken=smoothstep(-.46,.68,glaze+bristle*.24);
        diffuseColor.rgb*=mix(vec3(.83,.90,1.02),vec3(1.23,1.13,.91),broken);
      `);
    };
    for(const building of group.children.filter(child=>child.isGroup))batchBuilding(building,batchMaterial);
    planting.dispose();
    return {group};
  }

  function vegetation(root,isOnLand) {
    const group=new T.Group();
    group.name='03 · Vegetation / instanced trunks and crowns';
    root.add(group);
    const sites=[];
    for(let i=0;i<86;i++){
      const lon=rand(47,147),lat=rand(-11,72);
      if(isOnLand([lon,lat]))sites.push([lon,lat,rand(.65,1.65)]);
    }
    for(const [lon,lat] of [[117,36],[113,29],[116,25],[99,40],[102,33],[140,38],[101,13]]) {
      for(let i=0;i<4;i++){
        const p=[lon+rand(-1.3,1.3),lat+rand(-.82,.82)];
        if(isOnLand(p))sites.push([...p,rand(.60,.98)]);
      }
    }
    const baseline=sites.length;
    // Small groves leave clear space around the Shanghai model.
    for(const [lon,lat] of [[115,32],[117,28],[118,35],[113,30],[119,26]]){
      for(let i=0;i<9;i++){
        const a=i*2.4,r=.24*Math.sqrt(i);
        const p=[lon+r*Math.cos(a),lat+r*.65*Math.sin(a)];
        if(isOnLand(p))sites.push([...p,.14+.15*(1-r)]);
      }
    }
    const scatter=d3.randomLcg(.47132);
    const around=(a,b)=>a+(b-a)*scatter();
    const habitats=[
      [87,46,17,7],[112,26,9,7],[122,24,2.7,3.6],[138,37,5.2,6.5],
      [107,16,9,10],[112,-3,12,5],[121,13,7,7],[147,-18,9,8],[75,21,11,10]
    ];
    for(let i=0;sites.length<baseline*4&&i<1900;i++){
      const [x,y,w,h]=habitats[i%habitats.length];
      const point=[x+around(-w,w),y+around(-h,h)];
      if(!isOnLand(point)||Math.hypot(point[0]-119.9,(point[1]-31.2)*1.1)<3.5)continue;
      sites.push([...point,around(.24,.69)]);
    }
    const bark=material('Vegetation · cinnamon bark','#94704c');
    const foliage=material('Vegetation · matte foliage','#ffffff');
    const trunk=new T.InstancedMesh(new T.CylinderGeometry(.13,.22,1.6,6),bark,sites.length);
    const crown=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),foliage,sites.length*4);
    const needles=new T.InstancedMesh(new T.ConeGeometry(1,1.45,9),foliage,sites.length*2);
    trunk.name='Tree trunks / editable instances';
    crown.name='Round canopy clusters / editable instances';
    needles.name='Tapered crown layers / editable instances';
    const leafColors=['#487445','#6d954e','#527b46','#89a655','#a4b760'].map(c=>new T.Color(c));
    const frame=new T.Object3D(),part=new T.Object3D(),matrix=new T.Matrix4(),roots=[];
    sites.forEach(([lon,lat,previousSize],i)=>{
      const size=previousSize*2.34,angle=around(0,Math.PI*2);
      const flat=i%4===0?1.23:i%4===1?.81:1;
      tangent(frame,lon,lat,elevation(lon,lat)-.05);frame.updateMatrix();
      roots.push(frame.position.clone());
      const put=(item,j,x,y,z,sx,sy,sz,twist)=>{
        part.position.set(x,y,z).multiplyScalar(size);
        part.scale.set(sx,sy,sz).multiplyScalar(size);
        part.rotation.set(0,twist,around(-.12,.12));
        part.updateMatrix();
        item.setMatrixAt(j,matrix.multiplyMatrices(frame.matrix,part.matrix));
      };
      put(trunk,i,0,.71,0,1,1,1,angle);
      for(let j=0;j<4;j++){
        const a=angle+j*Math.PI/2,r=around(.25,.66);
        put(crown,i*4+j,Math.cos(a)*r,1.59+around(0,.45),Math.sin(a)*r,
          flat*around(.46,.73),around(.48,.87),flat*around(.49,.80),a);
        crown.setColorAt(i*4+j,leafColors[(i+j)%leafColors.length]);
      }
      for(let j=0;j<2;j++){
        const conifer=i%4===1;
        const width=conifer?(.72-j*.18):(.47-j*.10);
        put(needles,i*2+j,around(-.12,.12),1.57+j*(conifer?.54:.43),around(-.12,.12),
          width,conifer?.91:.55,width,angle+j*.29);
        needles.setColorAt(i*2+j,leafColors[(i+j+2)%leafColors.length]);
      }
    });
    trunk.castShadow=true;crown.castShadow=true;needles.castShadow=true;
    trunk.receiveShadow=true;crown.receiveShadow=true;needles.receiveShadow=true;
    group.add(trunk,crown,needles);
    for(const layer of [trunk,crown,needles])layer.computeBoundingSphere();
    const instances=[{mesh:trunk,perTree:1},{mesh:crown,perTree:4},{mesh:needles,perTree:2}].map(entry=>({
      ...entry,base:entry.mesh.instanceMatrix.array.slice()
    }));
    function setDensity(zoom) {
      const ratio=.42+.58*T.MathUtils.smoothstep(zoom,.20,.86);
      const visible=Math.min(sites.length,Math.max(baseline,Math.floor(sites.length*ratio)));
      for(const {mesh,perTree} of instances)mesh.count=visible*perTree;
    }
    let lastScale=1;
    function setOpeningScale(scale) {
      const next=Math.round(scale*100)/100;
      if(next===lastScale)return;
      lastScale=next;
      for(const {mesh,perTree,base} of instances) {
        const target=mesh.instanceMatrix.array;
        for(let i=0;i<base.length/16;i++) {
          const offset=i*16, root=roots[Math.floor(i/perTree)];
          for(let j=0;j<12;j++) target[offset+j]=base[offset+j]*next;
          target[offset+12]=root.x+(base[offset+12]-root.x)*next;
          target[offset+13]=root.y+(base[offset+13]-root.y)*next;
          target[offset+14]=root.z+(base[offset+14]-root.z)*next;
        }
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
    return {group,setOpeningScale,setDensity,totalSites:sites.length,baseline};
  }

  function clouds(root) {
    const group=new T.Group();group.name='04 · Clouds / floating ellipsoid groups';root.add(group);
    const cloudTint=(name,color)=>{
      const finish=painted(material(name,color),.47,.54,.40);
      const painting=finish.onBeforeCompile;
      finish.transparent=true;
      finish.depthWrite=false;
      finish.opacity=.61;
      finish.emissive.set('#fff3df');
      finish.emissiveIntensity=.21;
      finish.onBeforeCompile=shader=>{
        painting(shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float volumeEdge=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          diffuseColor.a *= smoothstep(0.,.53,volumeEdge);
          #include <opaque_fragment>
        `);
      };
      return finish;
    };
    const cream=cloudTint('Cloud · warm white volume','#fffaf1');
    const shadow=cloudTint('Cloud · cool slate underside','#9ab8d4');
    const geometry=new T.IcosahedronGeometry(1,4);
    const face=geometry.attributes.position;
    for(let i=0;i<face.count;i++){
      const x=face.getX(i),y=face.getY(i),z=face.getZ(i);
      const r=1+.047*Math.sin(6*x+2*z)*Math.cos(7*y-z)+.023*Math.sin(11*z+4*y)*Math.cos(12*x);
      face.setXYZ(i,x*r,y*r,z*r);
    }
    const vaporPlane=new T.PlaneGeometry(1,1);
    function cluster(name,size,count) {
      const bank=new T.Group();bank.name=name;
      const finishes=[cream,shadow].map(finish=>{
        const copy=finish.clone();copy.onBeforeCompile=finish.onBeforeCompile;return copy;
      });
      const density={value:.8};
      const mist=new T.ShaderMaterial({
        name:'Cloud · analytic feathered vapor',transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{density},vertexShader:`varying vec2 p;
          void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 p; uniform float density;
          void main(){float distanceFromCore=length((p-.5)*2.);
            float a=pow(max(0.,1.-distanceFromCore),1.75)*density*.65;
            gl_FragColor=vec4(.93,.965,1.,a);
            #include <colorspace_fragment>
          }`
      });
      const allocations=[count-Math.ceil(count/4),Math.ceil(count/4),Math.ceil(count/2)];
      const parts=[
        new T.InstancedMesh(geometry,finishes[0],allocations[0]),
        new T.InstancedMesh(geometry,finishes[1],allocations[1]),
        new T.InstancedMesh(vaporPlane,mist,allocations[2])
      ];
      const object=new T.Object3D(),used=[0,0,0];
      bank.userData.setDensity=amount=>{
        density.value=Math.min(1,amount*.86);
        for(const finish of finishes)finish.opacity=Math.min(1,amount*.76);
      };
      for(let i=0;i<count;i++){
        const x=(i/(count-1)-.5)*size*1.42,r=size*rand(.17,.29);
        const shade=i%4===0?1:0;
        const dome=1-Math.abs(x)/(size*.71);
        const y=size*(shade===1?rand(-.13,-.07):rand(.02,.19)+dome*rand(.03,.28));
        const z=rand(-.17,.19)*size;
        object.position.set(x,y,z);
        object.scale.set(r*rand(.91,1.32),r*rand(shade===1?.54:.92,shade===1?.77:1.34),r);
        object.rotation.set(0,rand(0,Math.PI*2),0);
        object.updateMatrix();
        parts[shade].setMatrixAt(used[shade]++,object.matrix);
        if(i%2===0){
          object.position.set(x,y-r*.13,z+r*.32);
          object.scale.set(r*3.8,r*2.55,1);
          object.rotation.set(0,0,0);
          object.updateMatrix();
          parts[2].setMatrixAt(used[2]++,object.matrix);
        }
      }
      bank.add(...parts);
      group.add(bank);
      return bank;
    }
    return {group,cluster,templates:[cream,shadow]};
  }
  window.GlobeProps={city,citySite,vegetation,clouds};
})();

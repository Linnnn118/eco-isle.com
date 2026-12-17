(() => {
  const T=window.THREE;
  const layout={width:6.4,depth:5,height:3.15,doorWidth:1.12};
  const windows=[['left',-.21],['back',-.29]];
  window.caretakerLayout=layout;
  window.buildCaretakerHouse=(x,y,z)=>{
    const group=new T.Group();
    group.name='Caretaker cabin';
    group.position.set(x,y,z);
    const clock={value:0};
    const woodDark='#6b3f27', woodMid='#8a5533', woodLight='#b9834f', plaster='#f2e2c6';
    const finishes=new Map();
    // ---------------- shared procedural materials ----------------
    function wood(color,grainAxis='v',ringScale=1,roughness=.72){
      const key='wood:'+color+grainAxis+ringScale+roughness;
      if(finishes.has(key))return finishes.get(key);
      const material=new T.MeshStandardMaterial({color,roughness});
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec2 woodUv; varying vec3 woodPoint;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\n woodUv=uv; woodPoint=position;');
        shader.fragmentShader=`varying vec2 woodUv; varying vec3 woodPoint;
          float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
          float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
            return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 grainUv=${grainAxis==='u'?'vec2(woodUv.y,woodUv.x)':'woodUv'};
          float warp=vnoise(grainUv*vec2(5.,13.))*2.6+vnoise(grainUv*vec2(2.,19.))*1.7;
          float rings=sin((grainUv.x*${(11*ringScale).toFixed(2)}+warp)*3.14159);
          float fiber=vnoise(vec2(grainUv.x*96.+warp*5.,grainUv.y*7.));
          float pore=smoothstep(.72,.99,fiber);
          float streak=smoothstep(.80,.97,sin(grainUv.y*2.4+grainUv.x*17.+warp*1.4)*.5+.5);
          diffuseColor.rgb*=.90+.10*rings*.5+.13*fiber;
          diffuseColor.rgb*=.97-.055*pore+.05*streak;
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,.9,1.02),smoothstep(.55,1.,rings)*.25);
        `);
      };
      material.customProgramCacheKey=()=>'cabin-wood'+key;
      material.needsUpdate=true;
      finishes.set(key,material);
      return material;
    }
    function cloth(color,weave=1){
      const key='cloth:'+color+weave;
      if(finishes.has(key))return finishes.get(key);
      const material=new T.MeshStandardMaterial({color,roughness:.9,side:T.DoubleSide});
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec2 clothUv;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n clothUv=uv;');
        shader.fragmentShader='varying vec2 clothUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',
          `#include <color_fragment>
          float warp=sin(clothUv.x*${(260*weave).toFixed(1)});
          float weft=sin(clothUv.y*${(240*weave).toFixed(1)});
          float slub=sin(clothUv.x*37.+sin(clothUv.y*23.)*2.4);
          diffuseColor.rgb*=.965+.028*warp*weft+.022*slub;
        `);
      };
      material.customProgramCacheKey=()=>'cabin-cloth'+key;
      finishes.set(key,material);
      return material;
    }
    function metal(color,roughness=.34,metalness=.85){
      const key='metal:'+color+roughness+metalness;
      if(finishes.has(key))return finishes.get(key);
      const material=new T.MeshStandardMaterial({color,roughness,metalness});
      finishes.set(key,material);
      return material;
    }
    function plain(color,roughness=.8,extra={}){
      const key='plain:'+color+roughness+JSON.stringify(extra);
      if(finishes.has(key))return finishes.get(key);
      const material=new T.MeshStandardMaterial({color,roughness,...extra});
      finishes.set(key,material);
      return material;
    }
    const brass=metal('#c49a4e',.28,.9), iron=metal('#4c4842',.55,.6);
    const glassMat=plain('#cfe4d8',.14,{transparent:true,opacity:.20,depthWrite:false});
    const paperMat=plain('#fff6e2',.94);
    function texture(width,height,draw,repeat){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const ink=canvas.getContext('2d');
      draw(ink,width,height);
      const map=new T.CanvasTexture(canvas);
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=4;
      if(repeat){map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(repeat[0],repeat[1]);}
      return map;
    }
    // ---------------- geometry helpers ----------------
    const unitBox=new T.BoxGeometry(1,1,1);
    const unitSphere=new T.SphereGeometry(1,14,10);
    function add(mesh){group.add(mesh);return mesh;}
    function into(parent,mesh){parent.add(mesh);return mesh;}
    function box(w,h,d,material,px=0,py=0,pz=0){
      const mesh=new T.Mesh(unitBox,material);
      mesh.scale.set(w,h,d);mesh.position.set(px,py,pz);return add(mesh);
    }
    function roundedBox(w,h,d,r,material,px=0,py=0,pz=0){
      const radius=Math.min(r,Math.min(w,d)*.45);
      const shape=new T.Shape();
      const left=-w/2+radius,right=w/2-radius,front=-d/2+radius,back=d/2-radius;
      shape.moveTo(left,-d/2);
      shape.lineTo(right,-d/2);shape.quadraticCurveTo(w/2,-d/2,w/2,front);
      shape.lineTo(w/2,back);shape.quadraticCurveTo(w/2,d/2,right,d/2);
      shape.lineTo(left,d/2);shape.quadraticCurveTo(-w/2,d/2,-w/2,back);
      shape.lineTo(-w/2,front);shape.quadraticCurveTo(-w/2,-d/2,left,-d/2);
      const geometry=new T.ExtrudeGeometry(shape,{depth:h-r*.8,bevelEnabled:true,bevelSize:radius*.75,
        bevelThickness:r*.5,bevelSegments:2,curveSegments:3});
      geometry.rotateX(-Math.PI/2);
      geometry.translate(0,-(h-r*.8)/2,0);
      const mesh=new T.Mesh(geometry,material);
      mesh.position.set(px,py,pz);return add(mesh);
    }
    function lathe(profile,segments,material,px=0,py=0,pz=0){
      const points=profile.map(([radius,height])=>new T.Vector2(radius,height));
      const mesh=new T.Mesh(new T.LatheGeometry(points,segments),material);
      mesh.position.set(px,py,pz);return add(mesh);
    }
    function tube(points,radius,material,segments=20,radial=6){
      const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
      const mesh=new T.Mesh(new T.TubeGeometry(curve,segments,radius,radial,false),material);
      return add(mesh);
    }
    function cylinder(rTop,rBottom,height,material,px=0,py=0,pz=0,segments=18){
      const mesh=new T.Mesh(new T.CylinderGeometry(rTop,rBottom,height,segments),material);
      mesh.position.set(px,py,pz);return add(mesh);
    }
    function sphere(sx,sy,sz,material,px,py,pz){
      const mesh=new T.Mesh(unitSphere,material);
      mesh.scale.set(sx,sy,sz);mesh.position.set(px,py,pz);return add(mesh);
    }
    function latheAt(profile,segments,material,px,py,pz){
      const mesh=lathe(profile,segments,material,px,py,pz);
      return mesh;
    }

    // ---------------- shell: floor, walls, ceiling, windows ----------------
    const {width:wallWidth,depth,height}=layout;
    const floorMap=texture(512,512,(ink,w,h)=>{
      ink.fillStyle='#cfa06c';ink.fillRect(0,0,w,h);
      const planks=6,plankHeight=h/planks;
      for(let plank=0;plank<planks;plank++){
        const offset=(plank%3)*w/3.1;
        const tone=.88+((plank*37)%11)/40;
        ink.fillStyle=`rgba(${Math.round(150*tone)},${Math.round(104*tone)},${Math.round(64*tone)},1)`;
        ink.fillRect(0,plank*plankHeight,w,plankHeight-1.5);
        for(let line=0;line<26;line++){
          const y=plank*plankHeight+Math.random()*plankHeight;
          ink.strokeStyle=`rgba(${60+Math.random()*40},${34+Math.random()*30},${18+Math.random()*20},${.05+Math.random()*.13})`;
          ink.lineWidth=.6+Math.random()*1.5;
          ink.beginPath();ink.moveTo(0,y);
          for(let step=0;step<w;step+=26)ink.lineTo(step,(offset+step*.08)%w*0+ y+Math.sin((step+offset)*.021)*2.4);
          ink.stroke();
        }
        if(plank%2===0){
          ink.fillStyle='rgba(70,42,24,.35)';
          ink.beginPath();ink.ellipse((plank*173)%w,plank*plankHeight+plankHeight*.45,7,3.4,0,0,6.28);ink.fill();
        }
        ink.fillStyle='rgba(58,34,18,.30)';
        ink.fillRect(0,plank*plankHeight,w,1.4);
      }
    },[2,2]);
    const floorMesh=new T.Mesh(new T.PlaneGeometry(wallWidth,depth),new T.MeshStandardMaterial({map:floorMap,roughness:.78}));
    floorMesh.rotation.x=-Math.PI/2;
    floorMesh.position.y=.001;
    add(floorMesh);
    // skirting boards and a chair rail
    for(const [px,pz,w,d] of [[0,-depth/2+.02,wallWidth,.05],[0,depth/2-.02,wallWidth,.05],
      [-wallWidth/2+.02,0,.05,depth],[wallWidth/2-.02,0,.05,depth]]){
      roundedBox(w,.14,d,.012,wood(woodMid,'v'),px,.07,pz);
    }
    const wallFinish=plain(plaster,.94);
    const windowY=height*.64,windowW=1.39,windowH=1.60;
    const windowPanes=[],windowSlots=[];
    for(const [axis,along] of windows){
      const back=axis==='back', length=back?wallWidth:depth, center=along*length;
      const wall=(u,y,w,h,material,t=.09,offset=0)=>back
        ?box(w,h,t,material,u,y,-depth/2+offset)
        :box(t,h,w,material,-wallWidth/2+offset,y,u);
      const edge=center-windowW/2,end=center+windowW/2;
      wall((-length/2+edge)/2,height/2,edge+length/2,height,wallFinish);
      wall((length/2+end)/2,height/2,length/2-end,height,wallFinish);
      const low=windowY-windowH/2,high=windowY+windowH/2;
      wall(center,low/2,windowW,low,wallFinish);
      wall(center,(high+height)/2,windowW,height-high,wallFinish);
      const glass=wall(center,windowY,windowW,windowH,glassMat,.02,-.055);
      windowPanes.push(glass);
      windowSlots.push({axis,center,low,high,length});
      // sash bars, sill and outside frame
      for(const k of [-.5,-1/6,1/6,.5])wall(center+k*windowW,windowY,.055,windowH+.06,wood(woodDark,'v'),.115,.032);
      for(const k of [-.5,-1/6,1/6,.5])wall(center,windowY+k*windowH,windowW,.05,wood(woodDark,'u'),.115,.036);
      wall(center,low-.05,windowW+.24,.085,wood(woodLight,'u'),.26,.07);
      wall(center,high+.03,windowW+.2,.06,wood(woodMid,'u'),.2,.04);
      // little curtain rod above each window
      const rodLength=axis==='back'?windowW+.5:windowW+.5;
      const rod=cylinder(.016,.016,rodLength,brass,0,0,0,12);
      if(back){rod.rotation.z=Math.PI/2;rod.position.set(center,high+.30,-depth/2+.20);}
      else {rod.rotation.x=Math.PI/2;rod.position.set(-wallWidth/2+.20,high+.30,center);}
      for(const side of [-1,1]){
        const finial=latheAt([[0,0],[.028,-.012],[.034,-.045],[.012,-.072],[0,-.078]],12,brass,0,0,0);
        finial.position.copy(rod.position);
        if(back)finial.position.x+=side*rodLength/2;
        else finial.position.z+=side*rodLength/2;
        finial.rotation.z=back?(side>0?-Math.PI/2:Math.PI/2):0;
        finial.rotation.x=back?0:(side>0?Math.PI/2:-Math.PI/2);
      }
    }
    // interior ceiling: beams and boards
    box(.09,height,depth,wallFinish,wallWidth/2,height/2,0);
    box(wallWidth,.10,depth,wood(woodDark,'u'),0,height,0);
    for(let i=0;i<9;i++)box(.13,.16,depth,wood(woodMid,'v'),-2.9+i*.72,height-.16,0);
    box(wallWidth-.1,.10,.14,wood(woodMid,'u'),0,height-.24,-2.2);
    // ---------------- door ----------------
    const {doorWidth}=layout;
    const front=depth/2;
    const jamb=(wallWidth-doorWidth)/2;
    for(const side of [-1,1]){
      box(jamb,height,.13,wallFinish,side*(doorWidth+jamb)/2,height/2,front);
      box(.09,2.16,.24,wood(woodDark,'v'),side*doorWidth/2,1.08,front);
    }
    box(doorWidth,1, .13,wallFinish,0,2.65,front);
    box(doorWidth+.15,.09,.25,wood(woodDark,'u'),0,2.15,front);
    box(1.38,.12,.55,wood(woodMid,'u'),0,-.03,front+.22);
    const door=new T.Group();
    door.position.set(-doorWidth/2,0,front);
    group.add(door);
    const leaf=roundedBox(doorWidth-.075,2.1,.085,.012,wood(woodMid,'v'),0,1.055,0);
    door.add(leaf);
    leaf.position.x=doorWidth/2;
    for(let i=0;i<6;i++)into(door,box(.022,1.96,.014,wood(woodDark,'v'),.14+i*.16,1.05,.05));
    // framed panel on the door face
    for(const py of [1.45,.62])into(door,box(doorWidth-.34,.62,.012,wood(woodDark,'u'),doorWidth/2,py,.052));
    for(const hinge of [.35,1.75])into(door,box(.03,.11,.03,iron,0,hinge,.055));
    const knob=cylinder(.035,.042,.06,brass,doorWidth-.19,1.03,.075,12);
    knob.rotation.x=Math.PI/2;door.add(knob);
    into(door,box(.012,.035,.008,iron,doorWidth-.19,.96,.052));
    // ---------------- roof, gables and porch ----------------
    const roofTiles=texture(256,256,(ink,w,h)=>{
      ink.fillStyle='#8f4a33';ink.fillRect(0,0,w,h);
      const rows=8,columns=8;
      for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
        const offset=(row%2)*.5, x=(column+offset)/columns*w, y=row/rows*h;
        ink.fillStyle=`rgba(${150+Math.random()*40},${70+Math.random()*26},${46+Math.random()*22},1)`;
        ink.beginPath();
        ink.moveTo(x,y+h/rows*.16);
        ink.quadraticCurveTo(x+w/columns*.5,y-h/rows*.10,x+w/columns,y+h/rows*.16);
        ink.lineTo(x+w/columns,y+h/rows*.92);
        ink.quadraticCurveTo(x+w/columns*.5,y+h/rows*1.12,x,y+h/rows*.92);
        ink.closePath();ink.fill();
        ink.strokeStyle='rgba(70,34,22,.42)';ink.lineWidth=1.4;ink.stroke();
      }
    },[2,2]);
    const roofFinish=new T.MeshStandardMaterial({map:roofTiles,roughness:.88});
    const ridgeHeight=1.16, eaveOverhang=.34;
    const halfRun=depth/2+eaveOverhang;
    const roofTilt=Math.atan2(ridgeHeight,halfRun);
    const slopeLength=Math.hypot(ridgeHeight,halfRun);
    for(const side of [-1,1]){
      const slab=new T.Mesh(new T.BoxGeometry(wallWidth+.86,.16,slopeLength+.06),roofFinish);
      slab.position.set(0,height+ridgeHeight*.5+.03,side*halfRun*.5);
      slab.rotation.x=side*roofTilt;
      slab.castShadow=true;slab.receiveShadow=true;
      group.add(slab);
      // fascia board and a row of exposed rafters under the eave
      const fascia=box(wallWidth+.9,.11,.10,wood(woodDark,'u'),0,height-.055,side*(depth/2+eaveOverhang-.05));
      fascia.position.y=height-.03;
      for(let rafter=-2;rafter<=2;rafter++){
        const beam=box(.10,.10,.42,wood(woodMid,'v'),rafter*.9,height-.03,side*(depth/2+.16));
        beam.rotation.x=side*.10;
      }
    }
    box(wallWidth+.9,.13,.22,wood(woodDark,'u'),0,height+ridgeHeight+.03,0);
    // gable ends
    const gableShape=new T.Shape();
    gableShape.moveTo(-depth/2,0);gableShape.lineTo(depth/2,0);gableShape.lineTo(0,ridgeHeight);
    gableShape.closePath();
    for(const side of [-1,1]){
      const gable=new T.Mesh(new T.ExtrudeGeometry(gableShape,{depth:.10,bevelEnabled:false}),wallFinish);
      gable.rotation.y=side>0?Math.PI/2:-Math.PI/2;
      gable.position.set(side*(wallWidth/2-.05),height,0);
      gable.castShadow=gable.receiveShadow=true;
      group.add(gable);
      for(const slant of [-1,1]){
        const barge=box(.09,.12,slopeLength,wood(woodDark,'u'),
          side*(wallWidth/2+.02),height+ridgeHeight*.5+.02,slant*halfRun*.5);
        barge.rotation.x=slant*roofTilt;
      }
    }
    // chimney
    box(.52,1.30,.50,plain('#9b8a72',.92),1.9,height+1.02,-1.15);
    box(.62,.10,.60,plain('#5d554a',.9),1.9,height+1.70,-1.15);
    for(let brick=0;brick<5;brick++){
      box(.54,.03,.52,plain('#7d6a55',.92),1.9,height+.46+brick*.28,-1.15);
    }
    // corner boards and a stone footing
    for(const side of [-1,1])for(const edge of [-1,1]){
      box(.13,height,.13,wood(woodDark,'v'),side*(wallWidth/2-.02),height/2,edge*(depth/2-.02));
    }
    box(wallWidth+.12,.16,depth+.12,plain('#8a8674',.95),0,.08,0);
    // porch lantern beside the door
    const porchGroup=new T.Group();
    porchGroup.position.set(-1.02,2.18,front+.14);
    group.add(porchGroup);
    into(porchGroup,box(.16,.20,.14,iron,0,0,0));
    into(porchGroup,box(.13,.15,.10,plain('#ffd9a0',.3,{emissive:'#ffb96a',emissiveIntensity:1}),0,0,.02));
    into(porchGroup,box(.20,.03,.18,iron,0,.12,0));
    into(porchGroup,box(.03,.12,.03,iron,0,.18,0));
    const porchLight=new T.PointLight('#ffbf80',0,4.4,2);
    porchLight.position.set(-1.02,2.10,front+.55);
    group.add(porchLight);
    // window boxes with flowers on the outside sill
    for(const slot of windowSlots){
      const {axis,center,low}=slot;
      if(axis==='back'){
        box(1.5,.16,.26,wood(woodLight,'u'),center,low-.16,-depth/2-.20);
        for(let i=0;i<9;i++){
          const px=center-.62+i*.15;
          sphere(.05,.05,.05,plain(['#b6554a','#d98f52','#c9b06a'][i%3],.86),px,low-.04,-depth/2-.24);
          sphere(.018,.018,.018,plain('#5d7a45',.9),px,low-.09,-depth/2-.20);
        }
      }
    }
    // ---------------- bed dressings ----------------
    const bedding=new T.Group();
    for(const part of BLENDER_ISLAND_MESHES.cabin){
      if(part.color==='#e9d5b2'||part.color==='#e5ccaa')continue;
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(part.vertices,3));
      geometry.setAttribute('normal',new T.Float32BufferAttribute(part.normals,3));
      geometry.setIndex(part.indices);
      bedding.add(new T.Mesh(geometry,new T.MeshStandardMaterial({color:part.color,roughness:.92,side:T.DoubleSide})));
    }
    group.add(bedding);
    // bed frame: turned posts, rails, a slatted headboard
    const bedX=-1.87,bedZ=-.97,bedW=2.14,bedL=2.55;
    box(bedW,.28,.24,wood(woodMid,'u'),bedX,.34,bedZ+bedL/2-.12);
    box(bedW,.28,.20,wood(woodMid,'u'),bedX,.34,bedZ-bedL/2+.10);
    for(const side of [-1,1]){
      box(.16,.32,bedL,wood(woodMid,'v'),bedX+side*bedW/2,.33,bedZ);
      for(const end of [-1,1]){
        const post=latheAt([[0,0],[.052,.02],[.062,.12],[.048,.30],[.058,.42],[.040,.52],
          [.048,.46],[.030,.52],[0,.54]],14,wood(woodDark,'v'),
          bedX+side*bedW/2,.30,bedZ+end*bedL/2*.92);
        post.scale.set(1,1.25,1);
        sphere(.042,.034,.042,wood(woodDark,'v'),post.position.x,post.position.y+.66,post.position.z);
      }
    }
    // headboard slats
    for(let i=0;i<9;i++){
      const px=bedX-bedW/2+.18+i*.225;
      box(.10,.72,.05,wood(woodLight,'v'),px,.78,bedZ-bedL/2+.10);
    }
    box(bedW,.09,.08,wood(woodDark,'u'),bedX,.80,bedZ-bedL/2+.10);
    // folded wool blanket at the foot of the bed
    const blanketMat=cloth('#dcc9a5',2.4);
    for(let i=0;i<2;i++){
      const roll=new T.Mesh(new T.CylinderGeometry(.048,.048,bedW*.86,18,1),blanketMat);
      roll.rotation.z=Math.PI/2;
      roll.position.set(bedX,.885+i*.052,bedZ+bedL/2-.40-i*.026);
      roll.castShadow=roll.receiveShadow=true;
      group.add(roll);
    }
    for(let i=0;i<15;i++)box(.008,.05,.008,cloth('#9ba276',2.4),bedX-bedW*.42+i*.12,.835,bedZ+bedL/2-.30);
    const bolster=new T.Mesh(new T.CylinderGeometry(.058,.058,bedW*.80,16,1),cloth('#d3bd97',2.2));
    bolster.rotation.z=Math.PI/2;bolster.position.set(bedX,.915,bedZ-bedL/2+.60);group.add(bolster);
    // ---------------- nightstand with lamp and trinkets ----------------
    const standX=-2.92,standZ=-1.14;
    box(.50,.05,.44,wood(woodMid,'u'),standX,.66,standZ);
    box(.44,.22,.38,wood(woodMid,'u'),standX,.53,standZ);
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const leg=latheAt([[0,0],[.020,.01],[.026,.06],[.018,.16],[.026,.24],[.014,.30],[0,.32]],10,
        wood(woodDark,'v'),standX+sx*.20,.34,standZ+sz*.17);
    }
    box(.40,.012,.34,wood(woodLight,'u'),standX,.44,standZ);
    // books and a porcelain cup on the lower shelf
    for(let i=0;i<4;i++)box(.26,.028,.19,plain(['#8a5a43','#6d7a58','#b9a273','#7d6046'][i],.85),
      standX-.05,.46+i*.03,standZ-.02).rotation.y=.12;
    cylinder(.045,.038,.07,plain('#efe7d2',.6),standX+.16,.50,standZ+.08,14);
    latheAt([[0,.01],[.052,.02],[.055,.10],[.02,.13],[0,.135]],14,plain('#efe7d2',.6),standX+.16,.50,standZ+.08);
    // ---------------- bookshelf ----------------
    const shelfX=-.24,shelfZ=-2.22;
    box(1.06,.05,.50,wood(woodMid,'u'),shelfX,2.34,shelfZ);
    for(const side of [-1,1]){
      box(.075,2.30,.50,wood(woodDark,'v'),shelfX+side*.49,1.17,shelfZ);
      box(.055,2.30,.055,wood(woodDark,'v'),shelfX+side*.49,1.17,shelfZ+.22);
    }
    box(1.06,2.30,.06,wood(woodDark,'u'),shelfX,1.17,shelfZ-.23);
    const bookColors=['#9b6848','#596b58','#bba47c','#6e5141','#7d8a6a','#a4553f','#8e8f6a','#5b6b7c'];
    for(let row=0;row<5;row++){
      const y=.30+row*.42;
      box(1.0,.045,.48,wood(woodLight,'u'),shelfX,y,shelfZ);
      let cursor=-.46;
      while(cursor<.42){
        const width=.038+((row*7+cursor*90)%5)*.012;
        const tall=.19+((row*13+Math.round(cursor*50))%7)*.022;
        const color=bookColors[Math.abs(row*3+Math.round(cursor*40))%bookColors.length];
        box(width,tall,.28,plain(color,.88),shelfX+cursor,y+tall/2+.024,shelfZ+.04);
        box(width*.7,.02,.29,plain('#f2e5c8',.9),shelfX+cursor,y+tall+.032,shelfZ+.04);
        cursor+=width+.006;
      }
    }
    const bookshelfPick=new T.Mesh(new T.BoxGeometry(1.06,2.3,.5),new T.MeshBasicMaterial({visible:false}));
    bookshelfPick.name='Caretaker bookshelf';
    bookshelfPick.position.set(shelfX,1.17,shelfZ);
    add(bookshelfPick);
    // ---------------- desk ----------------
    const deskX=1.67,deskZ=-1.98,deskW=2.62,deskD=.80,deskTop=.99;
    roundedBox(deskW,.075,deskD,.014,wood('#8a5533','u',1.5),deskX,deskTop,deskZ);
    box(deskW+.06,.035,deskD+.04,wood(woodDark,'u'),deskX,deskTop-.048,deskZ);
    for(const side of [-1,1])for(const end of [-1,1]){
      const leg=latheAt([[0,0],[.038,.012],[.048,.06],[.034,.52],[.050,.70],[.030,.84],[0,.86]],12,
        wood(woodDark,'v'),deskX+side*(deskW/2-.12),.13,deskZ+end*(deskD/2-.10));
    }
    // drawers with brass pulls
    for(const [dx,width] of [[deskX-.62,.92],[deskX+.62,.92]]){
      roundedBox(width,.20,deskD-.16,.008,wood(woodMid,'u'),dx,deskTop-.19,deskZ+.02);
      box(width-.10,.012,.02,wood(woodDark,'u'),dx,deskTop-.29,deskZ+deskD/2-.06);
      for(const side of [-1,1])cylinder(.021,.021,.022,brass,dx+side*.19,deskTop-.20,deskZ+deskD/2-.04,10);
    }
    box(deskW-.3,.04,.5,wood(woodMid,'u'),deskX,.30,deskZ);
    for(let i=0;i<7;i++)box(.24,.05,.3,plain(['#7d6046','#a4553f','#596b58','#bba47c'][i%4],.88),
      deskX-.9+i*.3,.34,deskZ+.02).rotation.y=(i%3)*.1;

    // ---------------- the carved chair ----------------
    const chair=new T.Group();
    chair.position.set(1.72,.0,-1.07);
    chair.rotation.y=Math.PI+.04;
    group.add(chair);
    const chairWood=wood('#7c4a2c','v',1.8,.68);
    const seat=roundedBox(.50,.055,.46,.02,chairWood,0,.455,0);
    chair.add(seat);
    // saddle dish: a shallow inset on the seat
    const saddle=new T.Mesh(new T.CylinderGeometry(.19,.17,.02,20),wood('#8a5533','u',1.8,.66));
    saddle.position.set(0,.478,-.01);saddle.scale.z=.86;chair.add(saddle);
    // apron rails
    for(const side of [-1,1])into(chair,box(.48,.05,.04,chairWood,0,.415,side*.21));
    for(const side of [-1,1])into(chair,box(.04,.05,.40,chairWood,side*.23,.415,0));
    // turned front legs and raked back posts
    const legProfile=[[0,0],[.030,.008],[.038,.05],[.024,.16],[.034,.24],[.020,.34],[.026,.40],[.018,.44],[0,.45]];
    for(const side of [-1,1]){
      const leg=latheAt(legProfile,12,chairWood,side*.205,.01,.19);chair.add(leg);
      const post=latheAt([[0,0],[.030,.01],[.040,.06],[.028,.30],[.036,.55],[.022,.86],[.030,.94],[.018,1.00],[0,1.02]],12,
        chairWood,side*.205,.01,-.20);
      post.rotation.x=-.06;chair.add(post);
      // turned stretcher between front and back legs
      const stretcher=cylinder(.014,.014,.40,chairWood,side*.205,.20,0,10);
      stretcher.rotation.x=Math.PI/2;chair.add(stretcher);
    }
    const crossRail=cylinder(.014,.014,.41,chairWood,0,.17,.19,10);
    crossRail.rotation.z=Math.PI/2;chair.add(crossRail);
    // crest rail with a carved centre
    const crest=new T.Mesh(new T.CylinderGeometry(.028,.032,.42,12),chairWood);
    crest.rotation.z=Math.PI/2;crest.position.set(0,.94,-.205);crest.rotation.x=-.06;chair.add(crest);
    const crestBack=roundedBox(.40,.055,.035,.014,chairWood,0,.94,-.20);
    crestBack.rotation.x=-.06;chair.add(crestBack);
    sphere(.042,.030,.020,chairWood,0,.945,-.245);
    // five turned spindles
    for(let i=0;i<5;i++){
      const px=-.16+i*.08;
      const spindle=latheAt([[0,0],[.013,.01],[.019,.10],[.011,.32],[.017,.44],[.010,.55],[0,.56]],10,
        chairWood,px,.50,-.202);
      spindle.rotation.x=-.06;chair.add(spindle);
    }
    // lower back rail
    const backRail=roundedBox(.44,.036,.028,.01,chairWood,0,.53,-.185);
    backRail.rotation.x=-.06;chair.add(backRail);
    // seat pad in olive linen
    const pad=roundedBox(.42,.05,.36,.022,cloth('#7b7f56',1.6),0,.495,.0);
    pad.rotation.x=.02;chair.add(pad);
    for(const side of [-1,1])into(chair,box(.42,.012,.012,plain('#8f9466',.9),0,.522,side*.17));

    // ---------------- desk vignette ----------------
    const dy=deskTop+.046;
    const deskItems=new T.Group();
    group.add(deskItems);
    // open field journal
    const journalPages=new T.Group();
    journalPages.position.set(deskX-.38,dy+.04,deskZ+.10);
    journalPages.rotation.y=-.22;
    deskItems.add(journalPages);
    const journalMap=texture(256,160,(ink,w,h)=>{
      ink.fillStyle='#f7ecd2';ink.fillRect(0,0,w,h);
      ink.strokeStyle='#b9a887';ink.lineWidth=1;
      for(let line=0;line<9;line++){
        ink.beginPath();ink.moveTo(14,20+line*15);
        for(let px=14;px<w-14;px+=22)ink.lineTo(px,20+line*15+Math.sin(px*.2+line)*.7);
        ink.stroke();
      }
      ink.strokeStyle='#5d6f52';ink.lineWidth=1.6;
      ink.beginPath();ink.moveTo(150,26);ink.quadraticCurveTo(154,60,188,64);
      ink.quadraticCurveTo(210,80,196,116);ink.stroke();
      ink.fillStyle='#8c6b45';ink.font='italic 11px serif';ink.fillText('wind from the east',150,140);
    });
    const journalPageMat=new T.MeshStandardMaterial({map:journalMap,roughness:.94});
    for(const side of [-1,1]){
      const page=new T.Mesh(new T.PlaneGeometry(.30,.20),journalPageMat);
      page.rotation.x=-Math.PI/2;page.rotation.z=side*.06;
      page.position.set(side*.152,0,0);
      journalPages.add(page);
    }
    const journalCover=box(.30,.008,.21,plain('#5f4a33',.8),0,-.006,0);
    journalPages.add(journalCover);
    // pencil, inkwell and quill
    const pencil=cylinder(.006,.006,.15,plain('#e0b34a',.6),deskX-.30,dy+.035,deskZ-.06,8);
    pencil.rotation.z=Math.PI/2;pencil.rotation.y=.4;
    cylinder(.028,.032,.035,metal('#3c3f45',.3,.7),deskX-.12,dy+.03,deskZ+.06,14);
    cylinder(.020,.020,.012,metal('#3c3f45',.3,.7),deskX-.12,dy+.05,deskZ+.06,12);
    const quill=tube([[deskX-.12,dy+.05,deskZ+.06],[deskX-.06,dy+.22,deskZ+.10],
      [deskX+.02,dy+.30,deskZ+.06],[deskX+.08,dy+.34,deskZ-.02]],.004,plain('#efe4c8',.8),12,4);
    for(let i=0;i<5;i++)box(.008,.09,.030,plain('#f4ecd6',.9),deskX-.02+i*.019,dy+.33,deskZ+.01).rotation.z=.5+i*.1;
    // teacup and saucer
    cylinder(.070,.070,.010,plain('#efe9db',.5),deskX+.56,dy+.012,deskZ+.16,18);
    latheAt([[0,.004],[.038,.010],[.040,.072],[.046,.076],[.042,.080],[0,.082]],16,plain('#f4efe4',.5),
      deskX+.56,dy+.014,deskZ+.16);
    const tea=new T.Mesh(new T.CircleGeometry(.038,16),plain('#7b4f2e',.4));
    tea.rotation.x=-Math.PI/2;tea.position.set(deskX+.56,dy+.072,deskZ+.16);deskItems.add(tea);
    // magnifier
    const lensRing=new T.Mesh(new T.TorusGeometry(.055,.008,8,20),brass);
    lensRing.rotation.x=Math.PI/2-.55;lensRing.position.set(deskX+.16,dy+.05,deskZ+.19);deskItems.add(lensRing);
    const lensGlass=new T.Mesh(new T.CircleGeometry(.052,20),plain('#dff0e9',.08,{transparent:true,opacity:.4}));
    lensGlass.rotation.copy(lensRing.rotation);lensGlass.position.copy(lensRing.position);deskItems.add(lensGlass);
    const lensHandle=cylinder(.011,.014,.13,wood('#8a5533','v',2),deskX+.30,dy+.035,deskZ+.24,10);
    lensHandle.rotation.z=Math.PI/2.3;
    // specimen box with pinned specimens
    roundedBox(.22,.05,.15,.012,wood('#9a6b45','u'),deskX+.92,dy+.028,deskZ+.06);
    box(.19,.012,.12,plain('#3d3a33',.9),deskX+.92,dy+.055,deskZ+.06);
    for(let i=0;i<3;i++){
      const bug=new T.Group();
      bug.position.set(deskX+.86+i*.055,dy+.062,deskZ+.06+(i%2?.02:-.01));
      bug.rotation.y=i*.9;
      into(bug,sphere(.016,.005,.028,plain(['#4a3b2a','#6b4f2c','#3c4a3d'][i],.6),0,0,0));
      into(bug,sphere(.006,.006,.006,plain('#2c241c',.6),0,.008,.028));
      deskItems.add(bug);
    }
    // stack of books and a brass clock on the right
    for(let i=0;i<3;i++)box(.26,.035,.19,plain(['#6d5a3f','#8c4f3d','#586a5b'][i],.85),
      deskX+1.02,dy+.02+i*.036,deskZ+.12).rotation.y=-.16+i*.08;
    latheAt([[0,0],[.030,.004],[.034,.012],[.030,.020],[0,.022]],14,brass,deskX+1.06,dy+.13,deskZ+.12);
    cylinder(.032,.032,.012,plain('#f2e6c8',.8),deskX+1.06,dy+.20,deskZ+.12,16).rotation.x=Math.PI/2;
    // desk lamp: brass base, jointed arm and a green glass shade
    const lampX=deskX+1.02,lampZ=deskZ-.26;
    latheAt([[0,0],[.085,.006],[.088,.020],[.062,.034],[.030,.040],[.024,.052],[0,.054]],18,brass,lampX,dy+.02,lampZ);
    const lampArm=tube([[lampX,dy+.06,lampZ],[lampX+.02,dy+.34,lampZ+.02],
      [lampX-.02,dy+.58,lampZ+.10],[lampX-.16,dy+.62,lampZ+.16]],.010,brass,14,6);
    for(const [jy,jz] of [[.30,.02],[.55,.10]]){
      sphere(.020,.020,.020,brass,lampX+.01,dy+jy,lampZ+jz);
    }
    const shade=latheAt([[.0,.16],[.030,.155],[.088,.075],[.105,.020],[.098,.008],[0,.004]],18,
      plain('#5f7d5c',.32,{transparent:true,opacity:.86,side:T.DoubleSide}),lampX-.16,dy+.60,lampZ+.16);
    shade.rotation.x=.35;
    const bulb=sphere(.032,.032,.032,new T.MeshStandardMaterial({color:'#ffe6b0',emissive:'#ffc978',
      emissiveIntensity:1.1,roughness:.4}),lampX-.16,dy+.57,lampZ+.16);
    const lampLight=new T.PointLight('#ffd49a',0,3.6,2);
    lampLight.position.set(lampX-.16,dy+.48,lampZ+.16);
    group.add(lampLight);
    // potted fern on the desk corner
    const potX=deskX+.10,potZ=deskZ-.30;
    latheAt([[0,.004],[.052,.008],[.060,.070],[.070,.082],[.064,.086],[0,.086]],16,
      plain('#a9603f',.85),potX,dy+.01,potZ);
    cylinder(.066,.058,.012,plain('#5a3a28',.95),potX,dy+.088,potZ,16);
    for(let i=0;i<11;i++){
      const angle=i*2.39996;
      const leaf=tube([[potX,dy+.09,potZ],[potX+Math.cos(angle)*.045,dy+.16,potZ+Math.sin(angle)*.045],
        [potX+Math.cos(angle)*.085,dy+.20+Math.sin(i)*.02,potZ+Math.sin(angle)*.085]],.006,
        plain(['#5b7a45','#6c8b4e','#4b6a3c'][i%3],.85),8,4);
      sphere(.028,.006,.012,plain('#6c8b4e',.8),potX+Math.cos(angle)*.09,dy+.20,potZ+Math.sin(angle)*.09)
        .rotation.set(0,-angle,.4);
    }
    // ---------------- wall map, shelves, clock, pictures ----------------
    const mapCanvas=texture(512,320,(ink,w,h)=>{
      ink.fillStyle='#d9c8a1';ink.fillRect(0,0,w,h);
      for(let grain=0;grain<160;grain++){
        ink.strokeStyle=`rgba(120,96,62,${.03+Math.random()*.05})`;
        ink.lineWidth=.5;
        const y=Math.random()*h;
        ink.beginPath();ink.moveTo(0,y);ink.lineTo(w,y+Math.sin(y)*2);ink.stroke();
      }
      ink.fillStyle='#8fb0b5';
      ink.fillRect(0,0,w,h);
      ink.fillStyle='#d9c8a1';
      ink.beginPath();
      ink.moveTo(26,220);ink.bezierCurveTo(18,140,86,72,204,58);
      ink.bezierCurveTo(320,44,432,86,470,168);
      ink.bezierCurveTo(492,222,430,278,300,286);
      ink.bezierCurveTo(160,294,58,282,26,220);ink.closePath();ink.fill();
      ink.save();ink.clip();
      ink.fillStyle='#c9d3a6';
      ink.beginPath();ink.ellipse(300,120,120,70,-.2,0,6.28);ink.fill();
      ink.strokeStyle='#a9986f';ink.lineWidth=1;
      for(let ring=0;ring<7;ring++){
        ink.beginPath();
        ink.ellipse(300,120,34+ring*17,20+ring*11,.2,0,6.28);
        ink.stroke();
      }
      ink.strokeStyle='#6f939b';ink.lineWidth=7;
      ink.beginPath();ink.moveTo(120,300);ink.bezierCurveTo(190,244,286,214,338,140);
      ink.bezierCurveTo(372,88,404,72,438,66);ink.stroke();
      ink.strokeStyle='#9a7b4e';ink.lineWidth=2.6;
      ink.beginPath();ink.moveTo(58,254);ink.bezierCurveTo(150,236,214,214,268,170);
      ink.bezierCurveTo(318,128,360,110,428,104);ink.stroke();
      for(let tree=0;tree<42;tree++){
        const tx=90+Math.random()*350,ty=86+Math.random()*180;
        ink.fillStyle='#587a4c';
        ink.beginPath();ink.arc(tx,ty,2.6,0,6.28);ink.fill();
      }
      ink.fillStyle='#a4553f';
      for(const [px,py] of [[214,214],[300,166],[368,120],[172,178]]){
        ink.beginPath();ink.arc(px,py,4,0,6.28);ink.fill();
      }
      ink.restore();
      ink.strokeStyle='#6b573b';ink.lineWidth=2;ink.strokeRect(10,10,w-20,h-20);
      ink.fillStyle='#5c4831';ink.font='italic 18px Georgia,serif';
      ink.fillText('上海生态岛 · 巡护图',26,30);
      ink.font='11px Georgia,serif';
      ink.fillText('scale 1 : 2000',26,300);
      // compass rose
      ink.save();ink.translate(462,262);ink.strokeStyle='#5c4831';ink.lineWidth=1.2;
      ink.beginPath();ink.arc(0,0,22,0,6.28);ink.stroke();
      for(let point=0;point<4;point++){
        const a=point*Math.PI/2;
        ink.beginPath();ink.moveTo(0,0);
        ink.lineTo(Math.sin(a)*19,-Math.cos(a)*19);
        ink.lineTo(Math.sin(a+.4)*7,-Math.cos(a+.4)*7);
        ink.closePath();ink.fillStyle=point===0?'#8a4a37':'#6b573b';ink.fill();
      }
      ink.restore();
      ink.fillStyle='#5c4831';ink.font='9px Georgia,serif';
      ink.fillText('N',457,232);
    });
    box(1.86,1.23,.05,wood(woodDark,'u'),1.68,1.91,-2.44);
    box(1.72,1.09,.02,plain('#e8dcc0',.9),1.68,1.91,-2.40);
    const mapSheet=new T.Mesh(new T.PlaneGeometry(1.65,1.04),new T.MeshStandardMaterial({map:mapCanvas,roughness:.9}));
    mapSheet.name='Caretaker wall map';
    mapSheet.position.set(1.68,1.91,-2.385);add(mapSheet);
    for(const px of [.82,1.68,2.54])cylinder(.010,.010,.012,brass,px,2.45,-2.38,8);
    // pin board with notes
    const pinBoard=box(1.0,.72,.03,plain('#caa87a',.9),-2.0,1.98,-2.45);
    const notes=[['#f4e7c6','#8c6b45'],['#e7d6b4','#6b7a58'],['#f7efd9','#a4553f']];
    for(let i=0;i<5;i++){
      const note=box(.18,.15,.006,plain(notes[i%3][0],.95),-2.33+(i%3)*.32,2.12-Math.floor(i/3)*.24,-2.42);
      note.rotation.z=(i%2?.06:-.05);
      for(let line=0;line<3;line++)box(.12,.008,.004,plain(notes[i%3][1],.9),
        -2.33+(i%3)*.32,2.16-Math.floor(i/3)*.24-line*.032,-2.415);
    }
    // shelf above the desk
    box(1.9,.055,.30,wood(woodMid,'u'),1.95,2.34,-2.34);
    for(const px of [1.06,1.95,2.84]){
      box(.03,.22,.22,wood(woodDark,'v'),px,2.22,-2.36);
    }
    // jars with specimens
    for(let i=0;i<4;i++){
      const jarX=1.24+i*.24,jarH=.16+i*.02;
      const jarBody=cylinder(.062,.062,jarH,plain('#d7e4d8',.1,{transparent:true,opacity:.34,side:T.DoubleSide}),
        jarX,2.37+jarH/2,-2.33,16);
      cylinder(.056,.056,.012,plain('#6f5b3e',.9),jarX,2.37+jarH,-2.33,16);
      cylinder(.068,.068,.016,wood(woodLight,'v'),jarX,2.37+jarH+.01,-2.33,16);
      for(let j=0;j<3;j++)sphere(.018,.012,.018,plain(['#8a7a4e','#6b7a58','#9b7a54'][j%3],.9),
        jarX+(j-1)*.02,2.40+j*.02,-2.33);
    }
    // small globe
    const globeArm=new T.Mesh(new T.TorusGeometry(.10,.007,6,20),brass);
    globeArm.rotation.y=Math.PI/2;globeArm.position.set(2.95,2.52,-2.30);add(globeArm);
    sphere(.085,.085,.085,new T.MeshStandardMaterial({map:texture(128,64,(ink,w,h)=>{
      ink.fillStyle='#8fa6ad';ink.fillRect(0,0,w,h);
      ink.fillStyle='#b9c48f';
      ink.beginPath();ink.ellipse(34,30,22,17,0,0,6.28);ink.fill();
      ink.beginPath();ink.ellipse(84,38,26,13,0,0,6.28);ink.fill();
      ink.beginPath();ink.ellipse(110,24,12,10,0,0,6.28);ink.fill();
    },),roughness:.6}),2.95,2.52,-2.30);
    // hanging shelf plant
    const hangX=2.75,hangZ=-1.05;
    cylinder(.006,.006,.55,iron,hangX,height-.08,hangZ,6);
    latheAt([[0,.004],[.055,.008],[.070,.06],[.078,.075],[0,.078]],14,plain('#b06a45',.85),hangX,2.50,hangZ);
    for(let i=0;i<9;i++){
      const angle=i*1.9;
      sphere(.022,.012,.012,plain('#6f8b4e',.85),hangX+Math.cos(angle)*.05,2.47-Math.random()*.14,
        hangZ+Math.sin(angle)*.05).rotation.set(Math.random(),angle,Math.random());
    }
    // wall clock with a painted face
    const clockFace=texture(128,128,(ink,w,h)=>{
      ink.fillStyle='#f6edd6';ink.beginPath();ink.arc(64,64,62,0,6.28);ink.fill();
      ink.strokeStyle='#5a4a35';ink.lineWidth=3;ink.beginPath();ink.arc(64,64,58,0,6.28);ink.stroke();
      for(let i=0;i<12;i++){
        const a=i/12*Math.PI*2;
        ink.beginPath();ink.moveTo(64+Math.sin(a)*46,64-Math.cos(a)*46);
        ink.lineTo(64+Math.sin(a)*53,64-Math.cos(a)*53);ink.stroke();
      }
      ink.lineWidth=4;ink.beginPath();ink.moveTo(64,64);ink.lineTo(64+Math.sin(2.2)*30,64-Math.cos(2.2)*30);ink.stroke();
      ink.lineWidth=3;ink.beginPath();ink.moveTo(64,64);ink.lineTo(64+Math.sin(4.6)*44,64-Math.cos(4.6)*44);ink.stroke();
      ink.fillStyle='#5a4a35';ink.beginPath();ink.arc(64,64,4,0,6.28);ink.fill();
    });
    const clockBody=cylinder(.20,.20,.06,wood(woodDark,'v'),3.05,2.25,-1.6,24);
    clockBody.rotation.z=Math.PI/2;
    const clockDial=new T.Mesh(new T.CircleGeometry(.185,24),new T.MeshStandardMaterial({map:clockFace,roughness:.9}));
    clockDial.rotation.y=-Math.PI/2;clockDial.position.set(2.99,2.25,-1.6);add(clockDial);
    // two framed drawings
    function framedPicture(wall,px,py,pz,w,h,draw){
      const right=wall==='right';
      if(right)box(.04,h,w,wood(woodDark,'v'),px,py,pz);
      else box(w,h,.04,wood(woodDark,'u'),px,py,pz);
      const art=new T.Mesh(new T.PlaneGeometry(w-.06,h-.06),new T.MeshStandardMaterial({
        map:texture(160,200,draw),roughness:.92}));
      if(right){art.position.set(px-.023,py,pz);art.rotation.y=-Math.PI/2;}
      else{art.position.set(px,py,pz+.023);}
      add(art);
    }
    framedPicture('back',-2.55,1.72,-2.43,.42,.52,(ink,w,h)=>{
      ink.fillStyle='#dfe6d6';ink.fillRect(0,0,w,h);
      ink.fillStyle='#8fa58a';ink.beginPath();ink.moveTo(0,h*.7);
      ink.quadraticCurveTo(w*.4,h*.5,w,h*.72);ink.lineTo(w,h);ink.lineTo(0,h);ink.fill();
      ink.strokeStyle='#4b5a44';ink.lineWidth=2;
      ink.beginPath();ink.moveTo(w*.62,h*.34);ink.lineTo(w*.66,h*.62);ink.stroke();
      ink.fillStyle='#6b5a3f';ink.beginPath();ink.ellipse(w*.62,h*.30,10,7,0,0,6.28);ink.fill();
      ink.fillStyle='#3c4a3d';ink.beginPath();ink.moveTo(w*.52,h*.30);ink.lineTo(w*.40,h*.24);
      ink.lineTo(w*.45,h*.28);ink.lineTo(w*.36,h*.27);ink.closePath();ink.fill();
    });
    framedPicture('right',3.15,1.58,.45,.46,.60,(ink,w,h)=>{
      ink.fillStyle='#f0e6cf';ink.fillRect(0,0,w,h);
      ink.strokeStyle='#8e7a5c';ink.lineWidth=1;
      for(let i=0;i<7;i++){ink.beginPath();ink.moveTo(18,26+i*24);ink.quadraticCurveTo(80,40+i*22,142,22+i*25);ink.stroke();}
      ink.fillStyle='#a4553f';ink.beginPath();ink.arc(58,84,16,0,6.28);ink.fill();
      ink.fillStyle='#6b7a58';ink.beginPath();ink.arc(104,132,13,0,6.28);ink.fill();
    });
    // ---------------- sideboard, coat rack, mat, umbrella stand ----------------
    const sideX=2.98,sideZ=.9;
    box(.62,.06,1.24,wood(woodMid,'u'),sideX,.86,sideZ);
    box(.56,.68,1.14,wood(woodMid,'u'),sideX,.50,sideZ);
    for(const sz of [-1,1])box(.60,.52,.04,wood(woodLight,'u'),sideX,.50,sideZ+sz*.34);
    for(const sz of [-1,1])cylinder(.020,.020,.026,brass,sideX-.30,.52,sideZ+sz*.20,10).rotation.z=Math.PI/2;
    for(const sz of [-1,1])for(const sx of [-1,1]){
      cylinder(.026,.020,.16,wood(woodDark,'v'),sideX+sx*.24,.08,sideZ+sz*.52,10);
    }
    // mirror above the sideboard
    box(.62,.86,.03,wood(woodDark,'v'),3.14,1.62,sideZ);
    const mirror=new T.Mesh(new T.PlaneGeometry(.52,.76),plain('#b9cfc8',.12,{metalness:.65}));
    mirror.rotation.y=-Math.PI/2;mirror.position.set(3.12,1.62,sideZ);add(mirror);
    // vase with dried stems on the sideboard
    latheAt([[0,.004],[.055,.01],[.070,.10],[.040,.20],[.030,.28],[0,.29]],16,plain('#a9b2a0',.7),sideX,.89,sideZ-.28);
    for(let i=0;i<6;i++){
      const angle=i*1.4;
      tube([[sideX,.98,sideZ-.28],[sideX+Math.cos(angle)*.06,1.24,sideZ-.28+Math.sin(angle)*.06],
        [sideX+Math.cos(angle)*.10,1.44+Math.sin(i)*.06,sideZ-.28+Math.sin(angle)*.10]],.004,
        plain('#c7b071',.9),8,4);
      sphere(.02,.035,.02,plain('#b8925c',.9),sideX+Math.cos(angle)*.10,1.45,sideZ-.28+Math.sin(angle)*.10);
    }
    // coat rack by the door with a hat, scarf and net
    const rackX=1.62,rackZ=2.40;
    box(.12,1.9,.05,wood(woodMid,'v'),rackX,1.02,rackZ);
    box(.62,.05,.05,wood(woodMid,'u'),rackX,1.90,rackZ);
    for(const side of [-1,1])sphere(.028,.02,.028,wood(woodDark,'v'),rackX+side*.26,1.86,rackZ+.01);
    const coat=roundedBox(.30,.72,.14,.05,cloth('#5f6f5c',2.2),rackX-.12,1.35,rackZ-.10);
    coat.rotation.y=.1;
    const scarfHang=roundedBox(.13,.52,.05,.02,cloth('#9c5344',2),rackX+.20,1.42,rackZ-.08);
    const net=latheAt([[0,.0],[.05,.02],[.10,.10],[.06,.20],[0,.22]],10,plain('#8d7a52',.9),rackX+.30,1.60,rackZ-.10);
    net.rotation.x=.3;
    // mat, boots and umbrella stand beside the door
    box(1.1,.014,.56,cloth('#9a8463',2.6),0,.006,1.98);
    const matRim=box(1.1,.02,.02,plain('#7d6a4e',.9),0,.01,1.70);
    const boots=new T.Group();
    boots.position.set(.95,.0,2.12);boots.rotation.y=-.2;group.add(boots);
    for(const side of [-1,1]){
      into(boots,cylinder(.070,.078,.30,plain('#5b4432',.7),side*.10,.16,0,12));
      into(boots,sphere(.085,.06,.075,plain('#5b4432',.7),side*.10,.10,.09));
      into(boots,box(.16,.03,.28,plain('#2f2a26',.8),side*.10,.016,.06));
      into(boots,box(.16,.05,.11,plain('#6d533c',.7),side*.10,.24,0));
    }
    const stand=new T.Group();
    stand.position.set(1.28,.0,2.22);group.add(stand);
    into(stand,cylinder(.16,.18,.42,metal('#6d6a5c',.5,.5),0,.21,0,16));
    for(let i=0;i<3;i++){
      const umbrella=into(stand,cylinder(.022,.028,.86,cloth(['#4d5b52','#7a4a3c','#8a8358'][i],2),-.03+i*.03,.60,0,10));
      umbrella.rotation.z=(i-1)*.13;
      const tip=into(stand,latheAt([[0,0],[.035,-.04],[.06,-.16],[.02,-.22],[0,-.24]],10,brass,umbrella.position.x,.22,0));
      tip.rotation.set(0,0,umbrella.rotation.z);
    }
    // ---------------- rugs ----------------
    const rugMap=texture(256,256,(ink,w,h)=>{
      ink.fillStyle='#a9714f';ink.fillRect(0,0,w,h);
      ink.fillStyle='#d9c09a';ink.fillRect(10,10,w-20,h-20);
      ink.fillStyle='#a9714f';ink.fillRect(20,20,w-40,h-40);
      ink.strokeStyle='#6e7f63';ink.lineWidth=3;
      ink.strokeRect(28,28,w-56,h-56);
      ink.beginPath();
      for(let i=0;i<4;i++){
        const r=24+i*14;
        ink.moveTo(w/2,h/2-r);ink.lineTo(w/2+r,h/2);ink.lineTo(w/2,h/2+r);ink.lineTo(w/2-r,h/2);
        ink.closePath();
      }
      ink.stroke();
      ink.fillStyle='#d9c09a';
      for(let i=0;i<7;i++)for(let j=0;j<7;j++){
        if(i%2&&j%2)ink.fillRect(40+i*26,40+j*26,6,6);
      }
    });
    const rug=new T.Mesh(new T.PlaneGeometry(2.5,1.75),new T.MeshStandardMaterial({map:rugMap,roughness:.96}));
    rug.rotation.x=-Math.PI/2;rug.position.set(.55,.012,.62);add(rug);
    for(const side of [-1,1]){
      for(let i=0;i<16;i++){
        const x=.55-1.25+i*.16;
        box(.012,.006,.07,plain('#e0cba4',.95),x,.012,side*.89);
      }
    }
    // ---------------- curtains ----------------
    const curtainUniform={value:0};
    function curtainPanel(widthv,heightv,folds,color,phase){
      const rows=12,cols=22;
      const positions=[],indices=[],uvs=[];
      for(let row=0;row<=rows;row++){
        const v=row/rows;
        for(let col=0;col<=cols;col++){
          const u=col/cols;
          const gather=.35+.65*v;
          const fold=Math.sin(u*Math.PI*folds+phase)*.035*gather+Math.sin(u*Math.PI*folds*2.3)*.014*gather;
          positions.push((u-.5)*widthv, -v*heightv, fold);
          uvs.push(u,v);
        }
      }
      for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
        const a=row*(cols+1)+col,b=a+cols+1;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const material=new T.MeshStandardMaterial({color,roughness:.9,side:T.DoubleSide});
      material.onBeforeCompile=shader=>{
        shader.uniforms.curtainTime=curtainUniform;
        shader.vertexShader='uniform float curtainTime;varying vec2 curtainUv;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          curtainUv=uv;
          transformed.z+=sin(transformed.y*1.7+curtainTime*.9+${phase.toFixed(2)})*.016*(fract(uv.y)*1.2);`);
        shader.fragmentShader='varying vec2 curtainUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',
          `#include <color_fragment>
          float weave=sin(curtainUv.x*420.)*sin(curtainUv.y*390.);
          float slub=sin(curtainUv.x*60.+sin(curtainUv.y*31.)*2.);
          float foldShade=.94+.10*sin(curtainUv.x*24.+curtainUv.y*2.);
          diffuseColor.rgb*=(.96+.03*weave+.028*slub)*foldShade;
        `);
      };
      material.customProgramCacheKey=()=>'curtain'+color+widthv;
      return new T.Mesh(geometry,material);
    }
    const curtainGroup=new T.Group();
    group.add(curtainGroup);
    const curtainPanels=[];
    for(const slot of windowSlots){
      const {axis,center,low,high}=slot;
      const top=high+.26,drop=top-low+.42;
      for(const side of [-1,1]){
        const panel=curtainPanel(windowW*.62,drop,7,'#e6d3ae',side*.7+(axis==='back'?1.2:2.1));
        if(axis==='back'){
          panel.position.set(center+side*(windowW*.62),top,-depth/2+.14);
          panel.rotation.y=side*.28;
        }else{
          panel.position.set(-wallWidth/2+.14,top,center+side*(windowW*.62));
          panel.rotation.y=Math.PI/2-side*.28;
        }
        curtainGroup.add(panel);
        curtainPanels.push(panel);
        // tie-back band
        const tie=new T.Mesh(new T.TorusGeometry(.052,.010,6,14,Math.PI*1.3),cloth('#a4715a',1.6));
        tie.position.copy(panel.position);
        if(axis==='back'){tie.position.y=top-drop*.62;tie.rotation.y=panel.rotation.y;tie.rotation.x=Math.PI/2;}
        else {tie.position.y=top-drop*.62;tie.rotation.y=panel.rotation.y+Math.PI/2;tie.rotation.x=Math.PI/2;}
        curtainGroup.add(tie);
      }
    }
    // ---------------- sunlight shafts, dust and floor pools ----------------
    const sunDir=new T.Vector3(-.53,.43,-.73).normalize();
    const lightTravel=sunDir.clone().negate();
    const beamGroup=new T.Group();
    group.add(beamGroup);
    function beamMesh(slot){
      const {axis,center,low,high}=slot;
      const halfW=windowW/2;
      const corners=[];
      if(axis==='back'){
        const zz=-depth/2+.07;
        for(const [ox,oy] of [[-halfW,high],[halfW,high],[halfW,low],[-halfW,low]])
          corners.push(new T.Vector3(center+ox,oy,zz));
      }else{
        const xx=-wallWidth/2+.07;
        for(const [oz,oy] of [[halfW,high],[-halfW,high],[-halfW,low],[halfW,low]])
          corners.push(new T.Vector3(xx,oy,center+oz));
      }
      const feet=corners.map(corner=>{
        const distance=lightTravel.y>0?corner.y/lightTravel.y:0;
        const hit=corner.clone().addScaledVector(lightTravel,distance);
        hit.x=T.MathUtils.clamp(hit.x,-wallWidth/2+.14,wallWidth/2-.14);
        hit.z=T.MathUtils.clamp(hit.z,-depth/2+.14,depth/2-.14);
        hit.y=.02;
        return hit;
      });
      const positions=[],uvs=[],indices=[];
      const push=(point,u,v)=>{positions.push(point.x,point.y,point.z);uvs.push(u,v);return positions.length/3-1;};
      const top=corners.map((corner,index)=>push(corner,index/3,0));
      const base=feet.map((foot,index)=>push(foot,index/3,1));
      // four side sheets
      for(let side=0;side<4;side++){
        const next=(side+1)%4;
        const a=top[side],b=top[next],c=base[next],d=base[side];
        indices.push(a,b,c,a,c,d);
      }
      // the pool of light where the shaft lands
      indices.push(base[0],base[1],base[2],base[0],base[2],base[3]);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
        uniforms:{strength:{value:0},time:clock},
        vertexShader:`varying vec2 beamUv;varying vec3 beamPoint;
          void main(){beamUv=uv;beamPoint=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 beamUv;varying vec3 beamPoint;uniform float strength,time;
          void main(){
            float along=clamp(beamUv.y,0.,1.);
            float across=beamUv.x*3.;
            float edge=smoothstep(0.,.06,across)*smoothstep(1.,.94,across);
            float fall=pow(1.-along,1.35);
            float grain=.82+.18*sin(beamPoint.x*7.3+beamPoint.z*5.1+time*.5)
              *sin(beamPoint.y*3.1+beamPoint.x*2.2);
            float alpha=strength*edge*fall*grain*.52;
            gl_FragColor=vec4(1.,.93,.74,alpha);
          }`
      });
      const mesh=new T.Mesh(geometry,material);
      mesh.renderOrder=3;
      beamGroup.add(mesh);
      return mesh;
    }
    const beams=windowSlots.map(beamMesh);
    // floor pools of light
    const poolMap=texture(128,128,(ink,w,h)=>{
      const gradient=ink.createRadialGradient(64,64,2,64,64,62);
      gradient.addColorStop(0,'#fff2c8cc');gradient.addColorStop(.6,'#ffe6a866');gradient.addColorStop(1,'#ffe6a800');
      ink.fillStyle=gradient;ink.fillRect(0,0,w,h);
    });
    const pools=windowSlots.map(slot=>{
      const pool=new T.Mesh(new T.PlaneGeometry(1.7,1.4),new T.MeshBasicMaterial({
        map:poolMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}));
      pool.rotation.x=-Math.PI/2;
      const centre=slot.axis==='back'?new T.Vector3(slot.center+1.5,.02,-.2):new T.Vector3(-.4,.02,slot.center+1.4);
      pool.position.copy(centre);
      pool.rotation.z=slot.axis==='back'?-.7:.3;
      add(pool);
      return pool;
    });
    // drifting dust inside the beams
    const dustCount=150;
    const dustPositions=new Float32Array(dustCount*3);
    for(let i=0;i<dustCount;i++){
      dustPositions[i*3]=-2.8+Math.random()*5.6;
      dustPositions[i*3+1]=.2+Math.random()*2.6;
      dustPositions[i*3+2]=-2.3+Math.random()*4.4;
    }
    const dustGeometry=new T.BufferGeometry();
    dustGeometry.setAttribute('position',new T.BufferAttribute(dustPositions,3));
    const dustMaterial=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{time:clock,strength:{value:0}},
      vertexShader:`uniform float time,strength;varying float glow;
        void main(){
          vec3 p=position;
          p.x+=sin(time*.35+p.y*3.1)*.06;
          p.y+=sin(time*.22+p.x*2.4)*.05;
          p.z+=cos(time*.29+p.y*2.2)*.06;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          float d=length(eye.xyz);
          glow=strength*(1.-smoothstep(.6,3.2,d))*smoothstep(.2,1.2,p.y);
          gl_PointSize=clamp(22./max(d,.6),1.2,4.2);
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`varying float glow;void main(){
        float halo=1.-smoothstep(0.,.85,length(gl_PointCoord-.5)*2.);
        gl_FragColor=vec4(1.,.94,.76,halo*glow*.75);
      }`
    });
    const dust=new T.Points(dustGeometry,dustMaterial);
    dust.frustumCulled=false;
    group.add(dust);
    // ---------------- lighting ----------------
    const interiorLight=new T.PointLight('#ffd49c',7,7.4,2);
    interiorLight.position.set(.75,2.42,-.9);
    group.add(interiorLight);
    const roomFill=new T.PointLight('#ffe0b4',0,7.2,2);
    roomFill.position.set(-1.5,2.32,1.1);
    group.add(roomFill);
    const windowLight=new T.PointLight('#fff0cf',0,5.2,2);
    windowLight.position.set(-1.7,1.7,-1.9);
    group.add(windowLight);
    const nightstandLight=new T.PointLight('#ffc887',0,3.4,2);
    nightstandLight.position.set(standX+.05,.86,standZ);
    group.add(nightstandLight);
    const shadeGlow=new T.MeshBasicMaterial({color:'#ffd9a0',transparent:true,opacity:.0,blending:T.AdditiveBlending,depthWrite:false});
    const lampGlowDisc=new T.Mesh(new T.CircleGeometry(.11,18),shadeGlow);
    lampGlowDisc.position.set(lampX-.16,deskTop+.575,lampZ+.16);
    lampGlowDisc.rotation.x=-Math.PI/2;
    group.add(lampGlowDisc);
    // ---------------- collision volumes ----------------
    const obstacles=[
      [-1.87,-.97,2.20,2.62],
      [standX,standZ,.54,.48],
      [shelfX,shelfZ,1.06,.52],
      [deskX,deskZ,deskW+.1,deskD+.16],
      [1.72,-1.07,.56,.52],
      [sideX,sideZ,.68,1.30],
      [rackX,rackZ,.66,.26],
      [.95,2.12,.44,.42],
      [1.28,2.22,.40,.40],
      [-2.98,1.92,.44,.44]
    ];
    // a potted fern in the corner by the left window
    const fernX=-2.98,fernZ=1.92;
    cylinder(.16,.13,.30,plain('#a9603f',.85),fernX,.15,fernZ,16);
    cylinder(.14,.16,.02,plain('#5a3a28',.9),fernX,.30,fernZ,16);
    for(let i=0;i<18;i++){
      const angle=i*2.39996,lift=.24+Math.random()*.30;
      tube([[fernX,.31,fernZ],[fernX+Math.cos(angle)*.10,.31+lift*.5,fernZ+Math.sin(angle)*.10],
        [fernX+Math.cos(angle)*.22,.31+lift,fernZ+Math.sin(angle)*.22]],.007,
        plain(['#4e6f3f','#5f8047','#42613a'][i%3],.86),10,4);
      sphere(.06,.01,.02,plain('#5f8047',.85),fernX+Math.cos(angle)*.24,.31+lift,fernZ+Math.sin(angle)*.24)
        .rotation.set(.3,-angle,.5);
    }
    // ---------------- animation ----------------
    let climate={weather:'clear',season:'summer',light:'day'};
    let applied='';
    function applyClimate(){
      const sunny=climate.weather==='clear';
      const night=climate.light==='night';
      const key=climate.weather+'|'+climate.season+'|'+climate.light;
      if(key===applied)return;
      applied=key;
      const strength=sunny?1:0;
      for(const beam of beams){
        beam.material.uniforms.strength.value=strength*(night?0:.85);
        beam.visible=strength>0&&!night;
      }
      for(const pool of pools){
        pool.material.opacity=strength*(night?0:.68);
        pool.visible=strength>0&&!night;
      }
      dustMaterial.uniforms.strength.value=strength*(night?.25:.9);
      dust.visible=strength>0;
      interiorLight.intensity=night?6.4:7.8;
      roomFill.intensity=night?3.6:4.4;
      interiorLight.color.set(night?'#ffb271':'#ffd49c');
      windowLight.intensity=sunny&&!night?3.2:0;
      lampLight.intensity=night?6.4:0;
      bulb.material.emissiveIntensity=night?1.4:.25;
      shadeGlow.opacity=night?.55:0;
      nightstandLight.intensity=night?3.8:1.1;
      porchLight.intensity=night?3.6:0;
      for(const panel of curtainPanels)panel.visible=true;
    }
    function update(time,state){
      if(state)climate={...climate,...state};
      applyClimate();
      clock.value=time;
      curtainUniform.value=time;
      const breeze=Math.sin(time*.7)*.5+.5;
      curtainGroup.rotation.y=0;
      shadeGlow.opacity=climate.light==='night'?.5:.0;
    }
    applyClimate();
    return {group,door,obstacles,windowPanes,interiorLight,open:false,beams,pools,dust,wallMap:mapSheet,
      bookshelf:bookshelfPick,lampLight,update,setClimate:state=>{climate={...climate,...state};applyClimate();}};
  };
})();

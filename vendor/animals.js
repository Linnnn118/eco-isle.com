(() => {
  const summerBirds=new Set([5,6,11,12,17,18,19]);
  const passageBirds=new Set([7,8,9]);
  const winterBirds=new Set([22,24,25]);
  const nightWildlife=new Set([1,2,3,4,26,27,46,47]);
  const nestingBirds=new Set([10,11,12,13,14,15,16,17,18,19,20,21,23]);
  // Representative adult dimensions in scene metres, measured along the model's head–tail axis.
  // A coiled snake only occupies part of its extended length.
  const adultLength=window.isleLengths=[
    .24,.42,.68,.38,.31,.34,.40,.15,.19,.24,.26,.28,.25,.35,.45,.15,
    .19,.18,.18,.19,.24,.29,.25,.23,.24,.122,.124,.235,.275,.20,.09,.19,
    .36,.80,.68,.72,.71,1.3,.83,1.63,1.08,.74,1.46,.84,.56,.095,.040
  ];
  const scheduledSpecies=new Set(Object.values(WILDLIFE_BEHAVIOR).flatMap(group=>Object.keys(group)));
  const stationary=new Set(['alert','bask','coil','ambush','shelter','hide','tuck','roost','hibernate','hang','bathe','peck','graze','breed']);
  window.wildlifeBehavior=(id,{preset='summer',light='day'}={})=>WILDLIFE_BEHAVIOR[preset+':'+light]?.[id]??
    (id==='SHW021'&&light==='day'?{mode:'peck',type:'地面觅食',location:'村落草地'}:
      id==='SHW028'&&light==='day'&&['summer','autumn'].includes(preset)?
        {mode:'bask',type:'晒太阳',location:'湿地小路旁低矮草叶'}:undefined);
  window.wildlifeActivity=(id,state={},item={})=>{
    const {season='summer',light='day',weather='clear'}=state;
    const scheduled=wildlifeBehavior(id,state);
    if(scheduledSpecies.has(id))return scheduled?.mode||'away';
    const number=Number(id.slice(3));
    if((nightWildlife.has(number)&&light!=='night')||(number>=5&&number<=25&&light==='night'))return 'away';
    if((summerBirds.has(number)&&!['spring','summer'].includes(season))||
      (passageBirds.has(number)&&!['spring','autumn'].includes(season))||
      (winterBirds.has(number)&&!['autumn','winter'].includes(season)))return 'away';
    if((number>=26||number===1||number===3)&&(season==='winter'||weather==='snow'))return 'away';
    if((weather==='rain'||weather==='snow')&&item.surface==='air')return 'away';
    if(weather==='rain')return number===46||number===47?'rain-active':'shelter';
    if(nestingBirds.has(number)&&season==='spring')return 'court';
    if(nestingBirds.has(number)&&season==='summer')return 'nest';
    return 'active';
  };
  const T = THREE;
  const sphere = new T.SphereGeometry(1, 16, 10);
  const sprig=new T.BufferGeometry();
  sprig.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-.72,-.29,.015,-.35,-.36,.045,.02,-.20,.09,.37,0,.065,.69,
    .19,.08,.38,.31,.044,.02,.24,.015,-.35,0,.16,.03
  ],3));
  sprig.setIndex([0,1,8,1,2,8,2,3,8,3,4,8,4,5,8,5,6,8,6,7,8,7,0,8]);
  sprig.computeVertexNormals();
  const saplingWood=new T.CylinderGeometry(.81,1,1,9,3);
  const canopyTints=['#21492d','#367443','#4c8c45','#609b43','#7eab50','#9fbd63','#bdc877'];
  const canopyColors=canopyTints.map(value=>new T.Color(value));
  const taper = new T.CylinderGeometry(.16, 1, 1, 9);
  const rod = new T.CylinderGeometry(1, 1, 1, 8);
  const upright = new T.Vector3(0, 1, 0);
  const animalNight={value:0};
  const furTuft=new T.CylinderGeometry(0,.9,1,3,1,true);
  const animalMaterial = new T.MeshStandardMaterial({color: 0xffffff, roughness: .79, vertexColors:true, emissive: 0x494949, emissiveIntensity: .035});
  animalMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 animalPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n animalPoint=position;');
    shader.fragmentShader='varying vec3 animalPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float pigmentLuma=dot(diffuseColor.rgb,vec3(.25,.65,.10));
      vec3 colored=mix(vec3(pigmentLuma),diffuseColor.rgb,1.22);
      float fibers=sin(animalPoint.x*180.+animalPoint.z*74.+sin(animalPoint.y*48.))*sin(animalPoint.y*103.-animalPoint.z*131.);
      diffuseColor.rgb=max(vec3(.002),colored*(1.08+.082*fibers));
    `).replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
    `);
  };
  const materials = Object.fromEntries(Object.entries({
    bark: 0x766443, stone: 0x9c9e8a, dirt: 0x77694f, leaf: 0x769443, litter: 0xaa894d
  }).map(([key,color]) => [key,new T.MeshStandardMaterial({color,roughness:1})]));
  const variation = id => Math.sin(Number(id.slice(3))*1.81);
  const rose = new T.Color(0xe6a49a);

  // Back, underside, head, wing or diagnostic marking, bill. Rows follow the archive IDs.
  const coats = [
    '796b56 e2d6bf c8baa0 443c31', 'a56c31 e2bb80 ba823f 825021', '776f64 ada697 e3dbce 29282a', '776148 c6ac88 856e54 554437',
    '635951 e5dfd3 858080 514841', '78818a f1eee6 848c91 57595e', '90745b e8ddca ad7354 615949 c38d69',
    '9d9488 f3efe4 a59b8a 817669', '976d49 313236 937c65 705d50', '25282a d9cbb6 ebe4d3 f1ede0',
    'e9cc32 f6da37 f4cf2a 292d2c ce8875', 'a15a35 e5dfd5 273036 a45c37 7196a1', 'ac714c e8ddce 92969b 343236',
    'aca89f e7e1d2 252932 739bb8', '262c33 f1eee3 202932 354f62', '778154 e8d9a9 252b32 606e76',
    '82714e dfcda7 917f60 675a42', '293e52 eadbc7 874d39 263848', '32465b e9d4af 3c4651 293748',
    '7c8257 e0ddcb 373737 6c7450', '2c3437 373b3c 232d31 262a2e d3b77d', '967548 e5d5ae 8c704d 594c38',
    '322f2d 393633 302d2b 312f30 e9a330', '8f6a3b e9d4a1 998056 d1b277', '806e5b ece3d0 8b7a63 a6613c',
    '91897b d5cdb9 9f9788 675f55', 'a09382 d8caba 998c7c 726654', '818354 c5bd8b 808250 665d3e',
    '7f6247 c3ac80 816245 cdbc91', '4e4137 cbbda0 5a493a e3cf96', '977b57 ccbca2 978163 493e33', 'ab815a dac7a6 a5805a 413931',
    '615747 bcb39b 584c41 494236', '6b794d ccc8a6 747e50 b16339', '776b53 cb8954 73654e 403e36', '675f52 c9c1a5 615c50 363631',
    'a89274 d3c2a0 998566 514439', 'aca05f d9c67b 968a48 373a31', '897b66 d5c7a7 857666 c7bca3', '979768 cfc6a7 949063 413e34',
    '393330 cabb96 332e2e b55340', '94735b d9b095 90705b 624c43', '565744 b5ae94 5b5947 35362f', '71aa61 c4d7a4 78ae66 71aa61',
    'a49178 d1c3a8 92806c 655347', '887352 c4ad85 897557 66583e', '70aa54 dce3ad 78b75a 70aa54'
  ].map(row=>row.split(' ').map(hex=>{
    const color=new T.Color('#'+hex);
    const hsl=color.getHSL({});
    return color.setHSL(hsl.h, Math.min(.88,hsl.s*1.13), hsl.l);
  }));

  window.sculpt=sculpt;function sculpt(item) {
    const {shape,pose,id} = item;
    const number=Number(id.slice(3)), palette=coats[number-1];
    const bird=buildWetlandBird(item,palette,animalMaterial);
    if(bird)return bird;
    let legStart=-1;
    let headMarker=null,headMarkerQuat=null;
    const hairCount=272;
    const parts = [];
    const dummy = new T.Object3D();
    function add(geometry, x,y,z,sx,sy,sz,tilt=0,tint=.88) {
      dummy.position.set(x,y,z);
      dummy.scale.set(sx,sy,sz);
      dummy.rotation.set(0,0,tilt);
      dummy.updateMatrix();
      parts.push([geometry,dummy.matrix.clone(),tint]);
    }
    const egg = (...args) => add(sphere,...args);
    function limb(a,b,width,geometry=rod,thickness=width,tint=.88) {
      const start = new T.Vector3(...a), end = new T.Vector3(...b);
      dummy.position.copy(start).lerp(end,.5);
      dummy.quaternion.setFromUnitVectors(upright,end.clone().sub(start).normalize());
      dummy.scale.set(width,start.distanceTo(end),thickness);
      dummy.updateMatrix();
      parts.push([geometry,dummy.matrix.clone(),tint]);
    }
    const tail = (a,b,width) => limb(a,b,width,taper);
    const v = variation(id);
    if (['hedgehog','weasel','badger','hare'].includes(shape)) {
      const curl=shape==='hedgehog', hare=shape==='hare', long=shape==='weasel';
      egg(-.12,.30,0,long?.52:.43,hare?.31:.24,.25,hare?.25:0);
      egg(hare?.19:.31,hare?.42:.27,0,hare?.228:.226,hare?.176:.175,hare?.151:.149);
      egg(.46,hare?.37:.21,0,.115,.092,.098);
      for(const side of [-1,1]){
        if(!hare)egg(.22,.405,side*.104,.065,.056,.25,.25);
        egg(-.27,.13,side*.17,hare?.225:.13,.106,.11);
        egg(.23,.12,side*.16,.10,.11,.085);
      }
      if(!hare&&!curl)for(let i=0;i<155;i++){
        const theta=i*2.39996,ny=(i+.5)/155*1.35-.35;
        const r=Math.sqrt(1-ny*ny),nx=Math.cos(theta)*r,nz=Math.sin(theta)*r;
        const pt=[-.12+nx*(long?.52:.43),.30+.24*ny,.25*nz];
        limb(pt,[pt[0]-.027+.01*nx,pt[1]+.019*ny,pt[2]+.022*nz],.009,furTuft,.006,.72+.033*(i%8));
      }
      if(curl){
        for(let i=0;i<86;i++){
          const a=i*2.39996, y=.17+(i/86)*.35;
          tail([-.13+Math.cos(a)*.28,y,Math.sin(a)*.16],[-.17+Math.cos(a)*.37,y+.13,Math.sin(a)*.249],.033);
        }
      } else tail([-.43,.31,0],[long?-.99:-.62,long?.17:.34,.07],long?.105:.13);
      const faceY=hare?.45:.32;
      for(const side of [-1,1]){
        egg(hare?.27:.39,faceY,side*.132,.056,.052,.025,0,.22);
        egg(hare?.288:.412,faceY+.017,side*.156,.015,.015,.008,0,1);
        if(!hare)egg(.31,.405,side*.155,.034,.029,.015,.25,.66);
        egg(hare?.296:.420,faceY+.014,side*.149,.013,.013,.008,0,1);
        egg(hare?.264:.366,faceY-.038,side*(hare?.146:.154),.031,.018,.010,0,rose);
        if(!hare)for(let whisker=0;whisker<3;whisker++)
          limb([.50,.235,side*.088],[.635,.252+whisker*.016,side*(.168+whisker*.022)],
            .0014,taper,.0014,.94);
      }
      egg(.551,hare?.376:.226,0,.035,.024,.043,0,.22);
      if(hare){
        for(const baked of BLENDER_ISLAND_MESHES.hare){
          const detail=new T.BufferGeometry();
          detail.setAttribute('position',new T.Float32BufferAttribute(baked.vertices,3));
          detail.setAttribute('normal',new T.Float32BufferAttribute(baked.normals,3));
          detail.setIndex(baked.indices);
          add(detail,0,0,0,1,1,1,0,new T.Color(baked.color));
        }
        for(let i=0;i<hairCount;i++){
          const a=i*2.39996,b=(i+.5)/hairCount;
          const ny=b*1.65-.69,r=Math.sqrt(1-ny*ny);
          const nx=Math.cos(a)*r,nz=Math.sin(a)*r;
          const base=[-.12+nx*.43,.30+ny*.31,nz*.25];
          limb(base,[base[0]+nx*.020-.011,base[1]+ny*.027+.008,base[2]+nz*.022],
            .006,furTuft,.007,.73+(i%9)*.035);
        }
        for(let i=0;i<12;i++){
          const a=i*2.39996;
          egg(-.57+Math.cos(a)*.075,.34+Math.sin(a)*.061,Math.cos(a*.74)*.062,.045,.048,.043,0,.84);
        }
      }
      for(const side of [-1,1])for(let i=0;i<4;i++){
        const lift=(i-1.5)*.017;
        limb([.486,hare?.361+lift:.203+lift,side*.069],
          [.53+i*.026,hare?.351+lift:.193+lift,side*(.135+i*.013)],.0029,taper,.0029,.66);
      }
    } else if (['frog','toad'].includes(shape)) {
      egg(-.05,.20,0,.31,.185,.25);
      egg(.23,.25,0,.23,.16,.235);
      for(const side of [-1,1]){
        egg(.25,.38,side*.145,.099,.088,.088);
        egg(.28,.399,side*.209,.047,.038,.024,0,.67);
        egg(.286,.401,side*.225,.034,.018,.016,0,.22);
        egg(.298,.414,side*.234,.014,.013,.006,0,1);
        egg(.266,.406,side*.160,.014,.014,.009,0,1);
        egg(.286,.344,side*.176,.030,.017,.012,0,rose);
        egg(-.15,.14,side*.247,.22,.108,.105,-.22);
        limb([-.19,.14,side*.27],[.018,.04,side*.32],.064);
        limb([.24,.21,side*.18],[.34,.045,side*.28],.045);
        for(let i=-1;i<=1;i++) limb([.34,.045,side*.28],[.47,.025,side*.28+i*.057],.018);
      }
      for(const side of [-1,1]){
        limb([.27,.225,side*.224],[.429,.217,side*.111],.007,rod,.005,.23);
        egg(.418,.307,side*.078,.016,.009,.011,0,.22);
        for(let i=-1;i<=1;i++)egg(.47,.025,side*.28+i*.057,.023,.012,.021,0,.79);
      }
      if(shape==='toad')for(let i=0;i<24;i++){
        const a=i*2.39996,t=i/24;
        const r=.13+.072*(1-t);
        egg(-.05+Math.sin(a)*r,.30+.072*t,Math.cos(a)*r,.036,.022,.025,0,.75);
      }
    } else if (['gecko','lizard','skink'].includes(shape)) {
      const gecko=shape==='gecko', skink=shape==='skink';
      const bodyW=gecko?.188:skink?.126:.145;
      const bodyH=gecko?.090:skink?.101:.101;
      const headX=.415;
      const hw=gecko?1.16:skink?.94:1;
      const hl=gecko?1.02:skink?.98:1;
      const throatColor=palette[1].clone().lerp(palette[0],.45);
      // Torso, shoulder/hip, neck and a layered wedge-shaped head.
      egg(-.01,.115,0,.40,bodyH,bodyW);
      egg(.255,.124,0,.12,bodyH*.78,bodyW*.76);
      egg(.32,.13,0,.075,.072,bodyW*.63);
      egg(headX,.137,0,.135*hl,.074*hw,(gecko?.115:skink?.082:.10)*hw);
      egg(headX+.085,.128,0,.083,.050,(gecko?.080:skink?.060:.069)*hw);
      egg(headX+.055,.100,0,.088,.032,(gecko?.082:skink?.063:.071)*hw,0,throatColor);
      // Fine dorsal scales instead of the old rows of large raised bumps.
      const rows=2,perRow=gecko?9:8;
      for(let row=0;row<rows;row++)for(let i=0;i<perRow;i++){
        const x=-.22+i*(.42/(perRow-1)), side=(row-(rows-1)/2)*bodyW*.32;
        egg(x,.198-.008*Math.abs(row-(rows-1)/2),side,.031,.008,.023,.14,.82+(i%4)*.032);
      }
      for(const side of [-1,1]){
        const eyeX=headX+.012, eyeY=gecko?.168:.166;
        const eyeZ=side*(gecko?.100:skink?.075:.086);
        egg(headX+.004,eyeY+.017,side*(gecko?.090:skink?.070:.080),.048,.017,.028,0,palette[0]);
        egg(eyeX,eyeY,eyeZ,.030*(gecko?1.2:1),.027,.019*(gecko?1.2:1),0,.22);
        egg(eyeX-.006,eyeY+.007,eyeZ+side*.002,.007,.007,.005,0,1);
        egg(headX+.16,.132,side*(gecko?.045:skink?.034:.038),.012,.007,.008,0,.22);
        egg(headX+.073,.108,side*(gecko?.060:skink?.050:.055),.062,.005,.008,0,.22);
        if(!gecko)egg(headX+.006,.157,side*(skink?.074:.082),.052,.007,.010,0,palette[3]);
      }
      const trail=new T.CatmullRomCurve3([
        new T.Vector3(-.27,.108,0),new T.Vector3(-.49,.093,.064),
        new T.Vector3(-.71,.069,.16),new T.Vector3(-.94,.052,.20),
        new T.Vector3(-1.12,.034,.12)
      ]);
      const tailRadius=gecko?.078:.087;
      const skin=new T.TubeGeometry(trail,24,tailRadius,10);
      const verts=skin.attributes.position;
      for(let i=0;i<verts.count;i++){
        const t=Math.floor(i/11)/24, mid=trail.getPointAt(t);
        const pt=new T.Vector3().fromBufferAttribute(verts,i).lerp(mid,Math.min(1,Math.pow(t,.85)));
        verts.setXYZ(i,pt.x,pt.y,pt.z);
      }
      skin.computeVertexNormals();
      parts.push([skin,new T.Matrix4()]);
      headMarker=new T.Vector3(headX+.08,.135,0);
      legStart=parts.length;
      for(const side of [-1,1])for(const x of [-.23,.24]){
        const reach=gecko?.31:skink?.25:.27;
        const end=[x+.10,.028,side*reach];
        limb([x,.122,side*.082],[x-.095,.055,side*(reach*.66)],.042);
        egg(x-.088,.056,side*(reach*.64),.040,.037,.043);
        egg(end[0],end[1],end[2],.050,.023,.048);
        limb([x-.095,.055,side*(reach*.66)],end,.031);
        for(let i=-2;i<=2;i++){
          const toe=[end[0]+.075,end[1],end[2]+i*.033];
          const knuckle=[(end[0]+toe[0])*.5,.043,(end[2]+toe[2])*.5];
          limb(end,knuckle,.014);
          limb(knuckle,toe,.009);
          if(shape==='gecko')egg(...toe,.022,.014,.021);
        }
      }
    } else {
      const coiled=['coil','wrap','hidden'].includes(pose);
      const width=number===34?.050:shape==='thick'||shape==='viper'?.103:shape==='slender'?.045:.070;
      const points=Array.from({length:31},(_,i)=>{
        const t=i/30, a=t*9.6, r=.18+t*.42;
        if(pose==='wrap')return wetlandClimbPoint(t);
        if(coiled)return new T.Vector3(Math.cos(a)*r,width+t*t*.13,Math.sin(a)*r*.76);
        return new T.Vector3(t*1.64-.83,width+t**8*.1,Math.sin(t*8+v)*(.21-t*.07));
      });
      const curve=new T.CatmullRomCurve3(points);
      const segments=number===34?144:64,sides=number===34?16:12;
      const tube=new T.TubeGeometry(curve,segments,width,sides);
      if(number===34)tube.userData.arcLength=curve.getLength()+width*1.65;
      const attr=tube.attributes.position;
      for(let i=0;i<attr.count;i++){
        const ring=Math.floor(i/(sides+1))/segments, center=curve.getPointAt(ring);
        const neck=1-.55*T.MathUtils.smoothstep(ring,.80,.97);
        const radius=(.20+.80*T.MathUtils.smoothstep(ring,0,.65))*neck;
        const point=new T.Vector3().fromBufferAttribute(attr,i).sub(center).multiplyScalar(radius).add(center);
        attr.setXYZ(i,point.x,point.y,point.z);
      }
      tube.computeVertexNormals();
      parts.push([tube,new T.Matrix4()]);

      // Head: layered wedge, small lateral eyes and a brow ridge. The old
      // single-ball head with oversized eyes, blush and permanently forked
      // tongue read as a cartoon and was also the most alarming part.
      const end=points[30];
      const tangent=curve.getTangentAt(1).normalize();
      const sideAxis=new T.Vector3().crossVectors(tangent,new T.Vector3(0,1,0));
      if(sideAxis.lengthSq()<.01)sideAxis.set(0,0,1);
      sideAxis.normalize();
      const upAxis=new T.Vector3().crossVectors(sideAxis,tangent).normalize();
      const headQuat=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(tangent,upAxis,sideAxis));
      const headOrigin=new T.Vector3(end.x,end.y,end.z);
      headMarker=headOrigin.clone().addScaledVector(tangent,width*1.35).add(new T.Vector3(0,width*.06,0));
      headMarkerQuat=headQuat.clone();
      const headLong=shape==='viper'?1.10:shape==='thick'?1.07:shape==='slender'?.95:1;
      const headWide=shape==='viper'?1.28:shape==='thick'?1.15:shape==='slender'?.82:1;
      const headAdd=(lx,ly,lz,sx,sy,sz,tint)=>{
        dummy.position.copy(new T.Vector3(lx*width*headLong,ly*width*headWide,lz*width*headWide).applyQuaternion(headQuat)).add(headOrigin);
        dummy.quaternion.copy(headQuat);
        dummy.scale.set(sx*width*headLong,sy*width*headWide,sz*width*headWide);
        dummy.updateMatrix();
        parts.push([sphere,dummy.matrix.clone(),tint]);
      };
      const headDark=palette[3];
      const mouthInk=new T.Color(0x241f1c);
      const throatColor=palette[1].clone().lerp(palette[0],.68);
      headAdd(.74,.10,0,1.22,.44,.76,palette[0]);
      headAdd(1.97,.02,0,.76,.26,.42,palette[0]);
      headAdd(1.00,-.17,0,1.08,.18,.56,throatColor);
      for(const side of [-1,1]){
        headAdd(.72,-.02,side*.56,.82,.34,.34,palette[0]);
        headAdd(1.12,.33,side*.67,.50,.09,.27,palette[2]);
        headAdd(1.16,.22,side*.76,.17,.18,.148,.22);
        headAdd(1.11,.27,side*.87,.034,.038,.026,1);
        headAdd(2.02,.14,side*.27,.07,.04,.047,.22);
        headAdd(1.26,-.075,side*.54,.72,.027,.065,mouthInk);
        if(number===45)headAdd(1.84,.12,side*.38,.065,.045,.05,.22);
        if(number===34||number===40)headAdd(1.28,.13,side*.67,.80,.07,.15,headDark);
      }
    }

    const positions=[],normals=[],colors=[],gesture=[];
    const serpent=number>=33&&number<=45;
    const partStarts=[];
    const special=new T.Color(number===30?0x498ec0:number===10?0xb63739:0xf1edde);
    const ink=new T.Color(0x262425);
    const point=new T.Vector3(), normal=new T.Vector3(), normalMatrix=new T.Matrix3();
    for(const [part,[geometry,matrix,tint=.88]] of parts.entries()){
      partStarts.push(positions.length/3);
      const {position,normal:vertexNormal}=geometry.attributes;
      normalMatrix.getNormalMatrix(matrix);
      for(let i=0;i<(geometry.index?.count||position.count);i++){
        const index=geometry.index?geometry.index.getX(i):i;
        point.fromBufferAttribute(position,index).applyMatrix4(matrix);
        normal.fromBufferAttribute(vertexNormal,index).applyNormalMatrix(normalMatrix);
        positions.push(point.x,point.y,point.z);
        normals.push(normal.x,normal.y,normal.z);
        const relief=.95+.065*Math.sin(point.x*43+point.z*27+v*3)*Math.cos(point.y*36-point.z*17);
        const {x,y,z}=point;
        let pigment=normal.y<-.36?palette[1]:palette[0];
        if(serpent){
          const along=geometry.type==='TubeGeometry'?Math.floor(index/(geometry.parameters.radialSegments+1))/geometry.parameters.tubularSegments:1;
          if([35,36,38,41,45,37].includes(number)&&Math.cos(along*78+normal.z*1.5)>.44)pigment=palette[3];
          if(number===34&&normal.y>-.38){
            const band=Math.cos(137*along+normal.z*1.35+.44*Math.sin(53*along));
            if(along<.995){
              if(along>.64&&Math.abs(normal.z)>.23)pigment=palette[3];
              if(band>.1&&normal.y<.94||along>.93&&Math.abs(normal.z)>.38)pigment=ink;
            }else if(x<.827&&x>.79&&Math.abs(normal.z)>.5)pigment=ink;
          }
          if([39,40,43].includes(number)&&Math.abs(normal.y-.58)<.18)pigment=palette[3];
        }else{
          if(number===1&&geometry===taper)pigment=normal.y>.25?ink:palette[1];
          if(number===3&&part===1)pigment=Math.abs(normal.z)>.55?ink:palette[2];
          if(number===30&&x<-.52)pigment=special;
          if(number>=28&&number<=32&&Math.abs(normal.y-.65)<.13)pigment=palette[3];
          if((number===26||number===27)&&normal.y>.12&&Math.cos(x*34+(number===26?.7:0))>.38)pigment=palette[3];
        }
        if(tint===.22||tint===.23)pigment=ink;
        if(tint===.67)pigment=palette[3];
        if(tint===1)pigment=coats[7][1];
        if(tint.isColor)pigment=tint;
        const k=tint.isColor?relief:tint===.22||tint===.23?.75:tint*relief;
        colors.push(pigment.r*k,pigment.g*k,pigment.b*k);
        const frontFoot=x>.02;
        const stride=frontFoot===(z>0)?1:-1;
        const contact=T.MathUtils.smoothstep(.21-y,0,.21);
        gesture.push(stride*contact*.19,Math.max(0,y)*.035,0);
      }
      if(geometry.type==='TubeGeometry'||tint.isColor)geometry.dispose();
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.morphTargetsRelative=true;
    mesh.morphAttributes.position=[new T.Float32BufferAttribute(gesture,3)];
    const animal=new T.Mesh(mesh,animalMaterial);
    if(headMarker){animal.userData.headMarker=headMarker;animal.userData.headQuat=headMarkerQuat;}
    if(number===34)animal.userData.arcLength=parts[0][0].userData.arcLength;
    if(legStart>=0){
      const legParts=shape==='gecko'?19:14;
      animal.userData.crawlLegRanges=Array.from({length:4},(_,i)=>[
        partStarts[legStart+i*legParts],partStarts[legStart+(i+1)*legParts]??positions.length/3
      ]);
    }
    return animal;
  }

  window.isleLights=discoveryLights;function discoveryLights(scene,models,clock){
    const centers=[],slots=[];
    const count=21;
    for(const model of models){
      for(let i=0;i<count;i++){
        centers.push(0,0,0);
        slots.push(i);
      }
    }
    const geometry=new T.BufferGeometry();
    const positions=new T.Float32BufferAttribute(centers,3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',positions);
    geometry.setAttribute('slot',new T.Float32BufferAttribute(slots,1));
    const anchors=models.map(model=>model.userData.discoveryAnchor);
    const groupLeaders=models.map((model,i)=>!['SHW007','SHW008','SHW009'].includes(model.name)||models.findIndex(m=>m.name===model.name)===i);
    function followAnimals(night=false){
      animalNight.value=Number(night);
      for(const [index,anchor] of anchors.entries()){
        const active=groupLeaders[index]&&models[index].userData.islandActive!==false&&models[index].visible;
        const height=active?anchor.y+.20:-1000;
        for(let i=0;i<count;i++)positions.setXYZ(index*count+i,anchor.x,height,anchor.z);
      }
      positions.needsUpdate=true;
    }
    followAnimals();
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.NormalBlending,
      uniforms:{clock,animalNight},vertexShader:`
        attribute float slot;
        uniform float clock;
        uniform float animalNight;
        varying float glow;
        void main(){
          float t=fract(clock*.25+slot/21.);
          float a=slot*2.39996+clock*.23;
          vec3 offset=vec3(.48*cos(a),.05+t*mix(1.45,1.01,animalNight),.42*sin(a));
          vec4 eye=modelViewMatrix*vec4(position+offset,1.);
          float d=length(eye.xyz);
          float nearGlow=1.-smoothstep(2.,21.,d);
          glow=(.65+.86*nearGlow)*(1.-smoothstep(145.,260.,d))*sin(t*3.14159)*mix(1.,.72,animalNight);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(44./max(d,1.),4.,8.);
        }`,
      fragmentShader:`
        uniform float animalNight;
        varying float glow;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float edge=1.-smoothstep(.54,1.,r);
          float core=1.-smoothstep(.33,.64,r);
          vec3 outer=mix(vec3(.54,.92,.70),vec3(.90,.69,.38),animalNight);
          float alpha=edge*clamp(glow*2.2,0.,1.);
          gl_FragColor=vec4(mix(outer,vec3(1.,.98,.86),core),alpha);
        }`
    });
    const lights=new T.Points(geometry,material);
    lights.name='Wildlife · rising discovery lights';
    lights.frustumCulled=false;
    scene.add(lights);
    return followAnimals;
  }

  window.animateResident=animateResident;
  function animateResident(model,item,{ground,waterDistance,partners,trees,roof=false}){
    const surface=item.surface;
    const home=model.position.clone(), start=home.clone(), target=home.clone();
    const air=surface==='air', bird=!!model.userData.poseBird;
    const perch=roof||['branch','reed','leaf','trunk','rock','brook'].includes(surface);
    const hop=['hare','toad','thrush'].includes(item.shape)||bird&&surface==='branch';
    const edge=surface==='mud';
    const tidalBird=['SHW007','SHW008','SHW009'].includes(item.id);
    const radius=perch?(surface==='branch'?.16:.065):edge?.95:2.25;
    const perches=bird&&item.id!=='SHW011'&&['branch','trunk'].includes(surface)
      ?trees.filter(([x,z])=>{const distance=Math.hypot(x-home.x,z-home.z);return distance>5&&distance<27;})
        .sort((a,b)=>Math.hypot(a[0]-home.x,a[1]-home.z)-Math.hypot(b[0]-home.x,b[1]-home.z)).slice(0,4)
      :[];
    const baseYaw=model.rotation.y, baseTilt=model.rotation.z;
    const phase=Math.random()*Math.PI*2;
    let progress=1,pause=Math.random()*2,tempo=1,age=0,walk=0,previous=0,orbit=phase;
    let activity='inspect';
    const actions=bird?['inspect','tilt','preen','call','inspect']:['inspect','rest','inspect','sniff'];
    const flockIndex=model.userData.shoreIndex??(partners?partners.indexOf(model):-1);
    const circuitRadius=2.3+Math.random()*1.5, circuitSpeed=.39+Math.random()*.17;
    const oldPosition=new T.Vector3();
    let trip=0,flying=false,shoreMode,restZ;
    return (time,mode,state={})=>{
      if(time<=0)return;
      const dt=Math.min(.08,Math.max(0,time-previous))*(item.shape==='hare'?.56:1);
      previous=time;
      age+=dt*(mode==='shelter'?.55:1);
      oldPosition.copy(model.position);
      if(surface==='branch'&&bird){
        const cycle=(age+phase)%9, t=T.MathUtils.smoothstep(cycle,2.8,3.13)-T.MathUtils.smoothstep(cycle,6.6,6.93);
        const hopHeight=Math.sin(Math.PI*t);
        model.position.set(home.x+Math.cos(baseYaw)*t*.19,home.y+hopHeight*.13,home.z-Math.sin(baseYaw)*t*.19);
        model.rotation.y=baseYaw+.24*Math.sin(age*.94+phase);
        const act=['roost','tuck','shelter'].includes(mode)?mode:cycle<2?'inspect':cycle<4?'call':cycle<6?'preen':'tilt';
        model.userData.poseBird({time:age+phase,moving:false,distance:0,action:act,flying:hopHeight>.65});
        return;
      }
      if(item.id==='SHW017'){
        const rain=mode==='shelter',beat=time%3.8,step=Math.floor(time/3.8)%3;
        const points=[[0,0],[.48,.17],[-.42,.09]];
        const [a,b]=points[step],[c,d]=points[(step+1)%3];
        const u=rain?0:T.MathUtils.smoothstep(beat,3.32,3.8),lift=Math.sin(u*Math.PI);
        model.position.set(home.x+(rain?.12:a+(c-a)*u),home.y+(rain?-.52:b+(d-b)*u+.21*lift),home.z);
        model.rotation.y=rain?.2:(c<a?Math.PI:0);
        model.userData.poseBird({time,moving:false,flying:lift>.12,action:rain?'shelter':beat<1.7?'call':'tilt'});
        return;
      }
      if(item.id==='SHW047'){
        const {insect,throat}=model.userData;
        const hunt=mode==='hunt',hide=mode==='hide',beat=time%5.7;
        const strike=Math.sin(Math.PI*T.MathUtils.clamp((beat-3.36)/.36,0,1));
        model.position.copy(home);model.rotation.set(0,baseYaw,0);
        if(hunt){
          model.position.set(home.x+.043*strike,home.y+.022*strike,home.z);
          model.rotation.set(0,.09*Math.sin(time*3),.21*strike);
        }else if(hide){
          model.position.set(home.x+.13,home.y-.02,home.z+.08);
          model.rotation.set(Math.PI,0,0);
        }
        insect.visible=hunt&&beat<3.55;
        insect.position.set(home.x+.09+.033*Math.sin(beat*4),home.y+.04+.026*Math.cos(beat*3),home.z+.06*Math.sin(beat*5)*(1-beat/3.55));
        throat.visible=mode==='court';
        throat.scale.setScalar(.085+.093*Math.max(0,Math.sin(time*8)));
        model.morphTargetInfluences[0]=.12*Math.sin(time*4);
        return;
      }
      if(item.id==='SHW046'){
        const breeding=mode==='breed';
        model.userData.mate.visible=breeding;
        model.position.copy(home);
        if(breeding)model.position.set(home.x+.05*Math.sin(time),home.y,home.z+.08*Math.cos(time));
        else{
          const u=T.MathUtils.smoothstep((age+phase)%7,2.5,2.93)-T.MathUtils.smoothstep((age+phase)%7,5.9,6.33);
          const hop=Math.sin(Math.PI*u);
          model.position.x+=.21*u*Math.cos(baseYaw);model.position.z-=.21*u*Math.sin(baseYaw);
          model.position.y+=.115*hop+.003*Math.sin(age*3.2);
          model.rotation.z=.15*Math.sin(u*2*Math.PI);
          model.morphTargetInfluences[0]=.12*Math.sin(age*4.2)+.27*hop;
        }
        model.rotation.y=baseYaw+.32*Math.sin(time*.93);
        return;
      }
      if(['SHW007','SHW008','SHW009'].includes(item.id)){
        const godwit=item.id==='SHW007', stint=item.id==='SHW008';
        const winter=state.preset==='winterSun';
        const i=Math.max(0,Math.min(11,flockIndex)), t=time*(.83+.041*i)+(i*6.31+phase*.4);
        const beat=t%26,walking=beat>20&&beat<23;
        const feeding=mode==='forage'||winter&&!godwit&&beat<16;
        const resting=winter||mode==='roost';
        // Stagger individuals across the slope, allowing room for each bird to turn.
        const layout=godwit
          ?[[0,0],[-1.52,.41],[-.86,-.37],[-.53,.83],[.71,.42],[1.37,-.28],[1.71,.76],[.24,-.84],[-1.08,.92]]
          :stint
            ?[[0,0],[-.85,-.25],[.92,.3],[-1.55,.15],[1.7,-.28],[-.2,.72],[.45,-.72],[1.1,.8]]
            :[[0,0],[-.72,-.16],[.57,.44],[1.12,-.37],[-1.31,.5],[.3,.8],[-.6,.9]];
        const [dx,dz]=layout[i]||[0,0];
        let u=home.x,v=home.z;
        if(resting){u+=dx;v+=dz}
        const stride=T.MathUtils.smoothstep(beat,20,23)-T.MathUtils.smoothstep(beat,24,26);
        u+=stride*.12;
        model.position.set(u,ground(u,v),v);
        model.rotation.y=(resting?.78*Math.sin(i*2.72)+(i===2?2.45:0):baseYaw)+.17*Math.sin(t*.53);
        let action=feeding?'inspect':mode;
        if(winter&&!feeding)action=beat<11?'roost':beat<15?'preen':beat<20?'rest':beat<23?'inspect':'tuck';
        else if(mode==='tuck'&&beat>21)action='preen';
        model.userData.poseBird({time:t,moving:walking||beat>=24,distance:stride*.4,action});
        return;
      }
      if(stationary.has(mode)){
        model.position.copy(mode==='roost'&&model.userData.roostPerch||home);
        model.rotation.set(0,baseYaw,baseTilt);
        if(bird){
          const action=mode==='graze'?'inspect':mode;
          model.userData.poseBird({time:age+phase,moving:false,distance:0,action});
        }else{
          const breathe=Math.sin(age*(mode==='breed'?5:2)+phase);
          model.morphTargetInfluences[0]=mode==='hibernate'?0:breathe*.13;
          model.rotation.z=baseTilt+(mode==='graze'?.09+.04*Math.sin(age*9):mode==='alert'?.055*Math.sin(age*1.7):0);
        }
        return;
      }
      if(air){
        const perch=model.userData.nestPerch;
        if(mode==='nest'&&perch){
          const beat=age*.64+phase;
          model.position.set(perch.x+Math.sin(beat)*.45,perch.y+.12+Math.cos(beat*2)*.09,perch.z+.23+Math.cos(beat)*.31);
          model.rotation.y=Math.atan2(Math.sin(beat),Math.cos(beat));
          model.userData.poseBird({time:age+phase,moving:true,distance:0,action:'inspect'});
          return;
        }
        orbit+=dt*circuitSpeed;
        model.position.set(
          home.x+Math.cos(orbit)*circuitRadius+Math.sin(orbit*.32+phase)*.42,
          home.y+Math.sin(orbit*1.6+phase)*.37,
          home.z+Math.sin(orbit)*circuitRadius*.58
        );
        const dx=model.position.x-oldPosition.x,dz=model.position.z-oldPosition.z;
        if(dt)model.rotation.y=Math.atan2(-dz,dx);
        model.rotation.x=.22*Math.sin(orbit+.7);
        model.rotation.z=.17*Math.cos(orbit*1.6+phase);
        model.userData.poseBird({time:age+phase,moving:true,distance:0,action:mode==='hunt'?'call':undefined});
        return;
      }
      if(progress>=1){
        pause-=dt*(mode==='shelter'?.25:mode==='rain-active'?2:1);
        if(pause<=0){
          start.copy(model.position);
          const angle=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*radius*(mode==='shelter'?.27:1);
          flying=perches.length>0&&mode!=='shelter';
          const site=flying&&trip++%3!==2?perches[trip%perches.length]:null;
          if(site){
            const [x,z,height,width]=site;
            target.set(x+width*.3,ground(x,z)+height*.81,z);
          }else if(item.id==='SHW011')target.copy(home);
          else target.set(home.x+Math.cos(angle)*r,home.y,home.z+(perch?0:Math.sin(angle)*r));
          if(!perch&&!tidalBird){
            const depth=waterDistance(target.x,target.z);
            if(edge?(depth<.86||depth>1.38):depth<1.05)target.copy(home);
          }
          tempo=flying?Math.min(.7,2.9/Math.max(1,start.distanceTo(target))):(perch?1.08:.62)*(.82+Math.random()*.68);
          progress=0;
          pause=(flying?4.2:.8)+Math.random()*2.4;
          activity=actions[Math.floor(Math.random()*actions.length)];
        }
      }
      progress=Math.min(1,progress+dt*tempo);
      const t=progress*progress*(3-2*progress);
      model.position.lerpVectors(start,target,t);
      const moving=progress<1&&start.distanceToSquared(target)>.0009;
      walk+=Math.hypot(model.position.x-oldPosition.x,model.position.z-oldPosition.z);
      if(!perch)model.position.y=home.y+ground(model.position.x,model.position.z)-ground(home.x,home.z);
      if(!bird&&!moving&&!perch)model.position.y+=.011*Math.pow(Math.max(0,Math.sin(age*2.25+phase)),8);
      if(hop&&moving)model.position.y+=Math.sin(Math.PI*progress)**2*(perch?.08:.18);
      if(flying&&moving)model.position.y+=Math.sin(Math.PI*progress)*1.7;
      let attention=null;
      let heading=baseYaw;
      if(moving&&(!perch||flying))heading=Math.atan2(start.z-target.z,target.x-start.x);
      else if(partners){
        const round=Math.floor(time/6.3), beat=time%6.3;
        const caller=round%partners.length,responder=(caller+1)%partners.length;
        const mate=partners[flockIndex===caller?responder:caller];
        heading=Math.atan2(model.position.z-mate.position.z,mate.position.x-model.position.x);
        attention=Math.atan2(Math.sin(heading-model.rotation.y),Math.cos(heading-model.rotation.y));
        if(beat<.9)activity=flockIndex===caller?'call':'inspect';
        else if(beat<1.9)activity=flockIndex===responder?'call':'inspect';
      }
      const turn=Math.atan2(Math.sin(heading-model.rotation.y),Math.cos(heading-model.rotation.y));
      model.rotation.y+=turn*Math.min(1,dt*7);
      if(bird){
        const action=mode==='court'?'call':mode==='nest'||mode==='forage'?'inspect':activity;
        model.userData.poseBird({time:age+phase,moving,distance:walk,action,attention:attention??undefined,flying:flying&&moving});
      }else{
        const breath=Math.sin(age*3+phase);
        model.morphTargetInfluences[0]=moving?Math.sin(walk*30):breath*.22;
        if(!moving&&activity==='sniff')model.rotation.y+=Math.sin(age*5)*dt*.9;
        model.rotation.z=baseTilt+(moving?.13*Math.sin(walk*24):mode==='forage'||activity==='sniff'?.082*Math.sin(age*13):.034*breath);
      }
    };
  }

  window.placeWetlandWildlife = ({scene,ground,pathScale,creek,waterDistance,clock,villageWalls,ponds,paintCanopy,receiveCanopy,grassLizardSite, houseFootprints,trees=[]}) => {
    receiveCanopy(animalMaterial,true);
    const models=[],propBatches=new Map();
    function prop(geo,mat,x,y,z,sx,sy,sz,tilt=0){
      const key=geo.id+':'+mat;
      if(!propBatches.has(key))propBatches.set(key,{geo,mat,objects:[]});
      const object=new T.Object3D();
      propBatches.get(key).objects.push(object);
      object.position.set(x,y,z);
      object.scale.set(sx,sy,sz);
      object.rotation.z=tilt;
      return object;
    }
    for(const item of WILDLIFE_PLACEMENTS){
      let z=item.z, x=item.scene===1?item.x:pathScale(z)+item.x;
      const water=['water','mud','brook'].includes(item.surface)&&item.scene===1;
      const id=Number(item.id.slice(3));
      const shoreSites={
        SHW017:[0,.37,1.06],
        SHW034:[1,-.52,1.12], SHW035:[1,-1.22,.88],
        SHW042:[2,5.2,1.19], SHW046:[1,2.05,1.22], SHW047:[0,.18,1.09]
      };
      const shore=shoreSites[item.id];
      const tidal=id>=7&&id<=9;
      if(tidal){
        x=[-5,2,10][id-7];
        const depth=[-.742,-.66,-.708][id-7];
        z=18;
        while(z<65&&ground(x,z)>depth)z+=.04;
      }else if(id===36){
        x=creek(z)-1.12;
      }else if(shore){
        const [pool,angle,radius]=shore;
        const [px,pz,width,depth]=ponds[pool];
        x=px+width*Math.sin(angle)*radius;
        z=pz+depth*Math.cos(angle)*radius;
        if(id===47||id===42||id===34){
          for(let n=0;n<24&&ground(x,z)<-.055;n++){
            x+=Math.sin(angle)*.09;z+=Math.cos(angle)*.09;
          }
        }
      } else if(item.id==='SHW028'){
        ({x,z}=grassLizardSite);
      } else if(item.id==='SHW032'){
        x=creek(z)-2.95;
      } else {
        const side=Math.sign(item.x)||1;
        const minZ=[0,-9.7,-59.5,-112.5,-187][item.scene];
        const maxZ=[0,15,-10.5,-60.5,-113.5][item.scene];
        let best=-Infinity;
        for(let i=0;i<9;i++){
          const u=T.MathUtils.clamp(z+Math.sin(i*2.4+id)*6,minZ,maxZ);
          const v=pathScale(u)+side*(4+((id*17+i*7)%19));
          if(waterDistance(v,u)<1.24||(u<-112&&Math.abs(v-creek(u))<2.05))continue;
          if(houseFootprints.some(h=>Math.abs(h.x-v)<h.w/2+1.5&&Math.abs(h.z-u)<h.d/2+1.5))continue;
          const separation=models.reduce((r,animal)=>
            Math.min(r,Math.hypot(v-animal.position.x,u-animal.position.z)),24);
          if(separation>best){best=separation;x=v;z=u;}
        }
      }
      let y=water&&!tidal?Math.max(-.104,ground(x,z)):ground(x,z);
      if(item.pose==='swim')y=-.118;
      const model=sculpt(item);
      const bounds=new T.Box3().setFromObject(model,true);
      const projectedLength=adultLength[id-1]*(item.pose==='coil'?.42:1);
      const meshLength=item.pose==='wrap'?
        new T.CatmullRomCurve3(Array.from({length:31},(_,i)=>wetlandClimbPoint(i/30))).getLength():
        bounds.max.x-bounds.min.x;
      if(projectedLength&&meshLength>0)model.scale.setScalar(id===34?.96/model.userData.arcLength:(id===47?1.65:1.23)*projectedLength/meshLength);
      model.rotation.y=.13+variation(item.id)*.49;
      const s=item.surface;
      if(item.pose==='wrap'){
        y+=.38;
        const scale=model.scale.x;
        const base=new T.Vector3(x,y+.10*scale,z);
        const end=new T.Vector3(x+.73*scale,y+.97*scale,z);
        const branch=(a,b,width)=>{
          const direction=b.clone().sub(a),middle=a.clone().lerp(b,.5);
          const mesh=prop(saplingWood,'bark',middle.x,middle.y,middle.z,width,direction.length(),width);
          mesh.quaternion.setFromUnitVectors(upright,direction.normalize());
        };
        branch(new T.Vector3(x-.22,ground(x-.22,z),z),base,.047);
        branch(base,end,.035*scale);
        for(const [index,side] of [-1,1,-1,1].entries()){
          const from=base.clone().lerp(end,.40+index*.14);
          const tip=from.clone().add(new T.Vector3(.15,.22,side*.25));
          branch(from,tip,.013);
          for(let j=0;j<5;j++){
            const leaf=prop(sprig,'leaf',tip.x+j*.03,tip.y+j*.017,tip.z-side*(j%3)*.08,.072,.12,.15,j*.18);
            leaf.rotation.y=j*1.4;
            leaf.userData.tint=canopyColors[(index+j)%canopyColors.length];
          }
        }
        model.rotation.y=0;
      }else if(s==='branch'||s==='trunk'){
        const h=s==='trunk'?1.18:1.44;
        const tx=s==='branch'?x-.54:x-.15;
        const tz=s==='branch'?z-.22:item.pose==='wrap'?z:z-.135;
        const stem=(t)=>new T.Vector3(tx+Math.sin(t*3.1)*t*.15,y+3.45*t,tz-.20*t*t);
        function woody(a,b,r){
          const v=b.clone().sub(a), mid=a.clone().lerp(b,.5);
          const part=prop(saplingWood,'bark',mid.x,mid.y,mid.z,r,v.length()*1.12,r);
          part.quaternion.setFromUnitVectors(upright,v.normalize());
        }
        for(let i=0;i<14;i++)woody(stem(i/14),stem((i+1)/14),.028+.191*(1-i/14)**1.09);
        for(let i=0;i<6;i++){
          const a=i*2.39996;
          const base=stem(.11),mid=new T.Vector3(tx+Math.cos(a)*.34,y+.097,tz+Math.sin(a)*.34);
          const tip=new T.Vector3(tx+Math.cos(a)*.63,y-.014,tz+Math.sin(a)*.63);
          woody(base,mid,.078);woody(mid,tip,.040);
        }
        if(item.id==='SHW011'){
          const footX=x+.12*model.scale.x;
          woody(stem(.30),new T.Vector3(footX,y+h-.055,z+.06),.042);
          woody(new T.Vector3(footX,y+h-.035,z-.32),new T.Vector3(footX,y+h-.035,z+.33),.040);
          model.rotation.y=0;
        }else if(s==='branch'){
          woody(stem(.37),new T.Vector3(x+.29,y+h-.035,z),.063);
          woody(stem(.22),new T.Vector3(x-.13,y+h-.071,z-.033),.035);
        }
        for(let branch=0;branch<9;branch++){
          const a=branch*2.39996, r=.47+.39*Math.abs(Math.sin(branch*7.3));
          const fork=stem(.52+branch*.036);
          const tip=new T.Vector3(tx+Math.cos(a)*r,y+2.71+branch*.108,tz+Math.sin(a)*r);
          woody(fork,tip,.056-branch*.0035);
          for(let i=0;i<78;i++){
            const angle=i*2.39996+branch, span=Math.sqrt((i+.5)/78)*(.41+.08*Math.sin(branch));
            const lift=Math.sin(i*1.37)*.34;
            const leaf=prop(sprig,'leaf',tip.x+Math.cos(angle)*span,tip.y+lift,
              tip.z+Math.sin(angle)*span,.064+.029*Math.sin(i*5),.17,.113+.05*Math.cos(i*3),
              Math.sin(angle)*.83);
            leaf.rotation.set(Math.cos(i*5)*.71,angle,Math.sin(angle)*.62);
            leaf.userData.tint=canopyColors[(i+branch*3+(lift>.05?2:0))%canopyColors.length];
          }
        }
        paintCanopy(tx,tz,2.9,1.42);
        if(s==='trunk'&&item.pose!=='wrap')z+=.035;
        y+=h;
      }
      if(item.id==='SHW021'){
        const roof=villageWalls.SHW021;
        const cabin=houseFootprints.find(h=>h.cabin);
        model.userData.roostPerch=new T.Vector3(roof.x+cabin.w*.22,ground(roof.x,roof.z)+cabin.h,roof.z+cabin.d*.51);
        x=roof.x-cabin.w*.82;
        z=roof.z+cabin.d*.95;
        y=ground(x,z)+.02;
      }
      if(s==='wall'){
        ({x,y,z}=villageWalls[item.id]);
        model.rotation.set(Math.PI/2,variation(item.id)*.4+.69,0,'XYZ');
      }
      if(s==='rock'||s==='brook'){
        if(id===36)y=Math.max(y,ground(creek(z),z)+.35);
        prop(sphere,'stone',x,y+.04,z,.55,.22,.35);
        y+=.235;
      }
      if(s==='burrow'&&id!==46){
        prop(sphere,'dirt',x-.39,y-.03,z-.24,.67,.27,.38);
        prop(sphere,'stone',x-.54,y+.05,z-.02,.24,.11,.055);
      }
      if(s==='litter'||s==='shrub'){
        for(let i=0;i<7;i++){
          const a=i*2.4,r=.2+i*.067;
          const leaf=prop(sphere,s==='shrub'?'leaf':'litter',x+Math.cos(a)*r,y+.022,z+Math.sin(a)*r,.106,s==='shrub'?.074:.02,.064);
          leaf.rotation.y=a;
        }
        y+=.029;
      }
      if(item.id==='SHW028'){
        prop(taper,'leaf',x-.035,y+.25,z,.013,.50,.013,.05);
        prop(sphere,'leaf',x,y+.245,z,.22,.023,.090);
        y+=.265;
      }else if(id===17){
        for(const [dx,dy] of [[0,0],[.48,.17],[-.42,.09],[.12,-.52]]){
          const base=ground(x+dx-.14,z),top=y+1.27+dy;
          prop(taper,'leaf',x+dx-.14,(base+top)/2,z,.014,top-base,.014);
          prop(saplingWood,'bark',x+dx,top-.009,z,.011,.36,.011,Math.PI/2);
          prop(sphere,'leaf',x+dx-.23,top+.045,z,.13,.017,.038,-.36);
        }
        y+=1.27;
      }else if(s==='leaf'||s==='reed'){
        prop(taper,'leaf',x-.26,y+.36,z-.07,.029,.73,.028,.29);
        prop(sphere,'leaf',x-.04,y+.52,z-.06,.34,.052,.16,.10);
        if(id===47){
          const insect=new T.Mesh(new T.SphereGeometry(.006,8,6),new T.MeshLambertMaterial({color:0xc6a763}));
          scene.add(insect);insect.visible=false;model.userData.insect=insect;
          const throat=new T.Mesh(new T.SphereGeometry(1,12,9),new T.MeshLambertMaterial({color:0xd9df99}));
          throat.position.set(.32,.155,0);model.add(throat);model.userData.throat=throat;
          for(let j=0;j<17;j++){
            const u=j===0?27.2:j===1?27.83:27.45+1.17*Math.cos(j*2.4);
            const v=j===0?11.13:j===1?11.32:11.15+.67*Math.sin(j*2.4);
            const h=j<2?.78:.61+.24*Math.sin(j*3.7),base=ground(u,v);
            prop(taper,'leaf',u-.12,(base+h)/2,v,.011,h-base,.011);
            prop(sphere,'leaf',u,h,v,.226,.022,.094,j<2?0:.18);
          }
          for(let j=0;j<24;j++){
            const a=j*2.4,r=.38+.034*j,u=x+r*Math.cos(a),v=z+r*Math.sin(a);
            const base=ground(u,v),top=y+.45+.19*Math.sin(j*1.79);
            prop(taper,'leaf',u,(top+base)/2,v,.011,top-base,.012);
            const leaf=prop(sphere,'leaf',u,top,v,.21+.06*Math.sin(j),.026,.092,.15);
            leaf.rotation.y=a;
            leaf.userData.tint=canopyColors[j%7];
          }
        }
        y+=.565;
      }
      if(['lizard','skink','gecko'].includes(item.shape)&&s!=='wall'){
        for(let i=0;i<13;i++){
          const a=i*2.39996,r=.40+Math.sqrt(i/13)*.77;
          const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r,py=ground(px,pz);
          const stone=prop(sphere,'stone',px,py+.019,pz,.065+(i%4)*.029,.036,.089);
          stone.rotation.y=a;
          for(let j=0;j<5;j++){
            const leaf=prop(sprig,'leaf',px+Math.cos(j*2.4)*.091,py+.065+j*.031,
              pz+Math.sin(j*2.4)*.12,.061,.14,.16,Math.sin(j)*.63);
            leaf.rotation.y=a+j;
            leaf.userData.tint=canopyColors[(i+j)%canopyColors.length];
          }
        }
        if(item.id!=='SHW028'){
          const logSide=z-.40;
          prop(saplingWood,'bark',x-.24,ground(x-.24,logSide)+.09,logSide,.088,.86,.085,1.44);
        }
        if(s==='reed'&&item.id!=='SHW028'){
          for(let i=0;i<9;i++){
            const dx=(i-4)*.091,zz=z-.18+Math.sin(i*4.)*.22;
            prop(taper,'leaf',x+dx,ground(x+dx,zz)+.23,zz,.018,.43+(i%3)*.094,.021,dx*.91);
          }
        }
      }
      // Scatter material at the scale of the animal's shelter and feeding surface.
      if(!tidal&&['burrow','shrub','litter','mud','reed','leaf','rock','brook','grass'].includes(s)&&item.id!=='SHW021'){
        const wet=['mud','reed','leaf','brook'].includes(s);
        for(let n=0;n<(item.id==='SHW028'?12:38);n++){
          const a=Math.random()*Math.PI*2,r=.35+Math.sqrt(Math.random())*1.55;
          const px=x+r*Math.cos(a),pz=z+r*Math.sin(a),py=ground(px,pz);
          if((id===46||id===34)&&r<.72)continue;
          if(id===46&&Math.hypot(px-36.78,pz+.82)<.55)continue;
          if(wet&&s==='mud'&&waterDistance(px,pz)<1)continue;
          if(s==='burrow'||s==='rock'||s==='brook'){
            const size=.08+Math.random()*.17;
            prop(sphere,s==='burrow'?'dirt':'stone',px,py+.012,pz,size,.42*size,size*.72,a);
          }
          const litter=s==='litter'||s==='burrow';
          const blade=prop(sprig,litter?'litter':'leaf',px,py+(litter?.025:.11),pz,
            litter?.09:.055,.11,litter?.13:.25);
          blade.rotation.set(litter?.1:.85+Math.random()*.54,a,Math.random()*.4);
          blade.userData.tint=litter?new T.Color().setHSL(.08+Math.random()*.045,.33,.25+Math.random()*.19):canopyColors[n%7];
          if(s==='reed'&&item.id!=='SHW028'&&n%3===0)prop(taper,'leaf',px,py+.36,pz,.015,.73,.015,.12*Math.sin(a));
        }
      }
      if(item.pose==='up')model.rotation.z=item.id==='SHW028'?.13:.53;
      if(s==='air')y+=1.65;
      if(id===42){
        const u=x-1.58,v=z-1.84,h=ground(u,v);
        prop(sphere,'dirt',u,h+.003,v,.205,.014,.187);
        for(let j=0;j<11;j++){
          const a=.48+j*.24;
          prop(sphere,'dirt',u+.216*Math.cos(a),h+.024,v-.2*Math.sin(a),.09,.082,.073);
        }
      }
      if(id===46){
        y+=.006;
        const mate=sculpt(item);
        mate.scale.setScalar(.72);mate.position.set(-.07,.35,0);
        model.add(mate);model.userData.mate=mate;mate.visible=false;
        prop(sphere,'stone',x+.59,y-.035,z-.26,.28,.14,.21);
      }
      model.position.set(x,y,z);
      if(['SHW011','SHW015','SHW016','SHW017','SHW019','SHW020'].includes(item.id)){
        const nest=new T.Group();
        const twigs=new T.MeshStandardMaterial({color:'#786044'});
        for(let k=0;k<3;k++){
          const rim=new T.Mesh(new T.TorusGeometry(.085+k*.023,.015,5,16),twigs);
          rim.rotation.x=Math.PI/2+.12*k;
          rim.position.y=k*.025;
          nest.add(rim);
        }
        nest.position.set(x+.28,y-.06,z);
        if(item.id==='SHW019'){
          const house=houseFootprints.reduce((best,entry)=>!best||Math.hypot(entry.x-x,entry.z-z)<Math.hypot(best.x-x,best.z-z)?entry:best,null);
          if(house){
            nest.position.set(house.x+house.w*.24,ground(house.x,house.z)+house.h-.24,house.z+house.d/2+.16);
            model.userData.nestPerch=nest.position;
          }
        }
        if(item.id==='SHW015')nest.scale.setScalar(1.8);
        nest.visible=false;
        scene.add(nest);
        model.userData.seasonalNest=nest;
      }
      const flock=item.id==='SHW014'||tidal?[model]:null;
      if(tidal&&flock){
        const offsets=id===7?[[-2.1,.08],[-1.38,-.34],[-.68,.25],[.76,-.22],[1.46,.14],[2.23,-.3],[.22,-.76]]:[[-.74,-.32],[.53,.24],[1.28,-.46],[-1.55,.35]];
        for(const [dx,dz] of offsets){
          const companion=sculpt(item);
          companion.scale.copy(model.scale);
          let shoreZ=z;
          if(id===7){
            shoreZ=30;
            while(shoreZ<60&&ground(x+dx,shoreZ)>-.74)shoreZ+=.04;
          }
          companion.position.set(x+dx,ground(x+dx,shoreZ+dz),shoreZ+dz);
          companion.rotation.y=dx;
          flock.push(companion);
        }
      }else if(flock){
        const branchBase=new T.Vector3(x-.21,y-.16,z-.16);
        for(const [dx,dy,dz] of [[.74,.24,-.26],[-.47,.45,-.41],[.28,.75,-.52]]){
          const companion=sculpt(item);
          companion.scale.copy(model.scale).multiplyScalar(.86+Math.random()*.20);
          companion.position.set(x+dx,y+dy,z+dz);
          companion.rotation.y=Math.atan2(dz,-dx);
          const tip=companion.position.clone().add(new T.Vector3(Math.sign(dx)*.16,-.023,0));
          const direction=tip.clone().sub(branchBase),mid=branchBase.clone().lerp(tip,.5);
          prop(saplingWood,'bark',mid.x,mid.y,mid.z,.042,direction.length(),.042)
            .quaternion.setFromUnitVectors(upright,direction.normalize());
          flock.push(companion);
        }
      }
      for(const resident of flock||[model]){
        if(tidal)resident.userData.shoreIndex=flock.indexOf(resident);
        resident.name=item.id;
        resident.userData.wildlife=item;
        const crawl=makeWetlandCrawler(resident,item,{ground,waterDistance,creek});
        const restPosition=resident.position.clone(),restRotation=resident.quaternion.clone();
        resident.userData.sway=crawl?(time,mode)=>{
          if(id===42||id===35||id===34){crawl(time,mode);return;}
          if(stationary.has(mode)&&mode!=='alert'){
            resident.position.copy(restPosition);
            resident.quaternion.copy(restRotation);
            if(mode==='hide'||mode==='hibernate')resident.position.y-=.035;
          }else crawl(time,mode);
        }:animateResident(resident,item,{ground,waterDistance,partners:tidal?null:flock,trees,roof:item.id==='SHW021'});
        if(resident.geometry)resident.geometry.computeBoundingBox();
        const bounds=resident.geometry?.boundingBox;
        const localCenter=bounds
          ?new T.Vector3(.06,bounds.min.y+(bounds.max.y-bounds.min.y)*.62,0)
          :new T.Vector3(0,resident.userData.discoveryHeight*.62,0);
        if(item.pose==='wrap')localCenter.copy(wetlandClimbPoint(.54));
        resident.userData.pickAnchor=new T.Vector3();
        resident.userData.discoveryAnchor=new T.Vector3();
        resident.userData.updateWildlifeAnchors=()=>{
          resident.updateMatrixWorld(true);
          resident.userData.pickAnchor.copy(localCenter).applyMatrix4(resident.matrixWorld);
          const rise=(resident.userData.discoveryHeight??Math.max(.27,bounds.max.y))*.42*resident.scale.y;
          resident.userData.discoveryAnchor.copy(resident.userData.pickAnchor);
          resident.userData.discoveryAnchor.y+=rise;
        };
        resident.userData.updateWildlifeAnchors();
        scene.add(resident);
        models.push(resident);
      }
    }
    for(const {geo,mat,objects} of propBatches.values()){
      const finish=geo===sprig?new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.96}):materials[mat];
      const batch=new T.InstancedMesh(geo,finish,objects.length);
      if(geo===sprig)batch.name='Perch trees · individually tinted leaves';
      for(let i=0;i<objects.length;i++){
        objects[i].updateMatrix();
        batch.setMatrixAt(i,objects[i].matrix);
        if(objects[i].userData.tint)batch.setColorAt(i,objects[i].userData.tint);
      }
      batch.computeBoundingSphere();
      scene.add(batch);
    }
    return {models,refreshLights:discoveryLights(scene,models,clock)};
  };
})();


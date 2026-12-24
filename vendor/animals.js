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
  
  const stationary=new Set(['alert','bask','coil','ambush','shelter','hide','tuck','roost','hibernate','hang','bathe','peck','graze','breed']);
  window.wildlifeBehavior=(id,{preset='summer',light='day'}={})=>WILDLIFE_BEHAVIOR[preset+':'+light]?.[id];
  window.wildlifeActivity=(id,state={},item={})=>{
    const {season='summer',light='day',weather='clear'}=state;
    const scheduled=wildlifeBehavior(id,state);
    // The behaviour table is a catalogue of especially interesting, observed
    // behaviours, not a complete activity rota. If a species has no catalogue
    // entry for this moment, it still inhabits the island according to its
    // season/light/weather rules below. Returning "away" here used to hide most
    // resident species whenever the curated table happened to omit them.
    if(scheduled?.mode)return scheduled.mode;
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
  const sphere = new T.SphereGeometry(1, 28, 20);
  // Secondary geometry used for scales, warts, toes and other small details.
  const smallSphere = new T.SphereGeometry(1, 16, 10);
  // Cheap rounded ends for limb cylinders; open cylinder caps looked peg-like
  // on the larger frogs, toads and mammals at close range.
  const capSphere = new T.SphereGeometry(1, 10, 7);
  const vaneCard = new T.SphereGeometry(1, 6, 4);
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
  // Model-space grain, attenuated at distance to avoid shimmering on the island.
  // Fur, feather barbs, scales and amphibian skin each carry their own relief.
  const coatNoise=`
    float isleHash(vec3 p){
      p=fract(p*.1031);
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float isleNoise(vec3 p){
      vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(
        mix(mix(isleHash(i),isleHash(i+vec3(1.,0.,0.)),f.x),
            mix(isleHash(i+vec3(0.,1.,0.)),isleHash(i+vec3(1.,1.,0.)),f.x),f.y),
        mix(mix(isleHash(i+vec3(0.,0.,1.)),isleHash(i+vec3(1.,0.,1.)),f.x),
            mix(isleHash(i+vec3(0.,1.,1.)),isleHash(i+vec3(1.,1.,1.)),f.x),f.y),f.z);
    }
  `;
  function surfaceMaterial(kind,roughness,physical=false){
    const settings={color:0xffffff,roughness,vertexColors:true,emissive:0x494949,emissiveIntensity:.03};
    if(physical)Object.assign(settings,{clearcoat:.38,clearcoatRoughness:.36});
    const m=physical?new T.MeshPhysicalMaterial(settings):new T.MeshStandardMaterial(settings);
    m.customProgramCacheKey=()=>'island-coat-'+kind;
    m.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 coatPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n coatPoint=position;');
      shader.fragmentShader='varying vec3 coatPoint;\nfloat coatBump=0.;\nfloat coatDetail=1.;\nfloat coatMacro=0.;\n'+coatNoise+
        shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p = coatPoint;
        float pixelWidth = max(length(dFdx(p)),length(dFdy(p)));
        float detail = 1.0-smoothstep(.002,.015,pixelWidth);
        coatDetail = detail;
        float shade = 0.0;
        coatBump = 0.0;
        coatMacro = 0.0;
        #if ${kind} == 0
          // Guard hairs bend in short waves; the fine fibres run across the
          // body, while slower clumps keep the coat from reading as one blob.
          float fineDetail=1.0-smoothstep(.0009,.0055,pixelWidth);
          vec3 q=p+vec3(0.,.008*sin(p.x*34.+p.z*7.),.008*sin(p.x*29.+p.y*5.));
          float fine=isleNoise(vec3(q.x*12.,q.y*210.,q.z*210.));
          float fine2=isleNoise(vec3(q.x*17.+3.7,q.y*390.,q.z*390.));
          float flow=isleNoise(vec3(q.x*7.,q.y*72.,q.z*72.));
          float mid=isleNoise(vec3(q.x*19.,q.y*76.,q.z*76.));
          float clump=isleNoise(vec3(q.x*11.,q.y*31.,q.z*31.));
          coatMacro=.11*(clump-.5)+.055*(flow-.5);
          shade=.17*(flow-.5)+.17*(mid-.5)+.13*(clump-.5)
            +fineDetail*(.22*(fine-.5)+.16*(fine2-.5));
          coatBump=detail*(.11*(flow-.5)+.10*(mid-.5)+.07*(clump-.5)
            +fineDetail*(.15*(fine-.5)+.09*(fine2-.5)));
        #elif ${kind} == 1
          // Overlapping vane cells, diagonal barbs and a fine downy grain.
          float fineDetail=1.0-smoothstep(.0009,.0055,pixelWidth);
          vec3 q=p+vec3(.016*sin(p.y*17.+p.z*13.),.006*sin(p.x*21.),.004*sin(p.x*13.+p.y*19.));
          float vane=isleNoise(vec3(q.x*29.,q.y*92.,q.z*92.));
          float barb=isleNoise(vec3(q.x*65.,q.y*265.,q.z*265.));
          float down=isleNoise(vec3(q.x*155.,q.y*285.,q.z*285.));
          float field=isleNoise(vec3(q.x*15.,q.y*38.,q.z*38.));
          float flow=isleNoise(vec3(q.x*9.,q.y*66.,q.z*66.));
          coatMacro=.11*(field-.5)+.05*(flow-.5);
          shade=.17*(flow-.5)+.20*(field-.5)+.17*(vane-.5)
            +fineDetail*(.15*(barb-.5)+.07*(down-.5));
          coatBump=detail*(.10*(flow-.5)+.12*(field-.5)+.11*(vane-.5)+fineDetail*.10*(barb-.5));
        #elif ${kind} == 2
          vec2 tile=vec2(p.x*82.+p.z*27.,p.y*99.-p.z*53.);
          tile.x+=.5*mod(floor(tile.y),2.);
          vec2 cell=fract(tile)-.5;
          float rim=1.-smoothstep(.0,.17,abs(length(cell)-.36));
          float grain=isleNoise(vec3(p.x*210.,p.y*240.,p.z*240.));
          float mottle=isleNoise(vec3(p.x*12.,p.y*16.,p.z*12.)+4.2);
          coatMacro=.15*(mottle-.5);
          shade=.10*(.48-smoothstep(.29,.54,length(cell)))+.07*rim+.06*(grain-.5);
          coatBump=detail*(.07*(.5-length(cell))+.04*rim+.03*(grain-.5));
        #else
          float pore=isleNoise(p*vec3(46.,64.,46.));
          float grain=isleNoise(p*vec3(132.,155.,132.));
          float mottle=isleNoise(p*vec3(14.,18.,14.)+2.);
          coatMacro=.21*(mottle-.5);
          shade=.13*(pore-.5)+.095*(grain-.5)+.075*(mottle-.5);
          coatBump=detail*(.085*(pore-.5)+.055*(grain-.5));
        #endif
        diffuseColor.rgb*=1.0+detail*shade+coatMacro;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+coatBump*1.25,.28,1.);
      `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal=normalize(normal+vec3(dFdx(coatBump),dFdy(coatBump),0.)*${kind===0?1.8:kind===1?1.45:kind===2?1.25:1.75});
      `).replace('#include <opaque_fragment>',`
        float fuzz=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
        #if ${kind} == 1
          float lum=dot(diffuseColor.rgb,vec3(.299,.587,.114));
          float darkFeather=1.-smoothstep(.14,.46,lum);
          outgoingLight+=vec3(.05,.09,.075)*fuzz*darkFeather*.85;
        #endif
        #if ${kind} == 0
          outgoingLight+=diffuseColor.rgb*fuzz*.4;
        #elif ${kind} == 1
          outgoingLight+=diffuseColor.rgb*fuzz*.22;
        #elif ${kind} == 2
          outgoingLight+=diffuseColor.rgb*fuzz*.12;
        #else
          outgoingLight+=diffuseColor.rgb*fuzz*.18;
        #endif
        #include <opaque_fragment>
      `);
    };
    return m;
  }
  const pelage=surfaceMaterial(0,.96),plumage=surfaceMaterial(1,.9);
  const scales=surfaceMaterial(2,.58),amphibian=surfaceMaterial(3,.45,true);
  const animalMaterial=plumage;
  const materials = Object.fromEntries(Object.entries({
    bark: 0x766443, stone: 0x9c9e8a, dirt: 0x77694f, leaf: 0x769443, litter: 0xaa894d
  }).map(([key,color]) => [key,new T.MeshStandardMaterial({color,roughness:1})]));
  const variation = id => Math.sin(Number(id.slice(3))*1.81);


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
    let legStart=-1,legPartRanges=null;
    let headMarker=null,headMarkerQuat=null,tongueTip=null,tongueQuat=null;
    const coat=number<=4?pelage:number<=25?plumage:number<=45?scales:amphibian;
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
      if(['frog','toad'].includes(shape)&&(geometry===rod||geometry===taper)&&Math.max(width,thickness)>.013){
        const endRatio=geometry===taper?.16:1;
        add(capSphere,start.x,start.y,start.z,width,width,thickness,0,tint);
        add(capSphere,end.x,end.y,end.z,width*endRatio,width*endRatio,thickness*endRatio,0,tint);
      }
    }
    const tail = (a,b,width) => limb(a,b,width,taper);
    const v = variation(id);
    if(['weasel','hare','hedgehog','badger'].includes(shape)){
      const hare=shape==='hare',hedge=shape==='hedgehog',badger=shape==='badger',weasel=shape==='weasel';
      // Longitudinal sections: x, centre height, vertical and lateral radii.
      const sections=weasel?
        [[-1.0,.30,.004,.004],[-.87,.26,.042,.037],[-.71,.233,.064,.056],[-.55,.231,.082,.074],[-.40,.238,.096,.088],[-.29,.235,.127,.11],[0,.23,.108,.093],[.18,.27,.115,.10],[.30,.35,.095,.084],[.385,.39,.105,.096],[.48,.375,.071,.069],[.56,.357,.026,.03]]:
        hare?[[-.51,.31,.008,.008],[-.43,.31,.17,.126],[-.26,.32,.224,.166],[-.06,.315,.187,.141],[.09,.333,.16,.119],[.16,.46,.113,.099],[.25,.521,.15,.129],[.351,.49,.119,.108],[.445,.445,.04,.046]]:
        hedge?[[-.475,.235,.008,.008],[-.39,.25,.16,.15],[-.205,.27,.215,.197],[.005,.26,.204,.18],[.16,.241,.158,.145],[.25,.21,.113,.111],[.34,.175,.077,.072],[.457,.144,.022,.026]]:
        [[-.56,.29,.008,.008],[-.47,.31,.15,.13],[-.29,.316,.193,.174],[-.04,.302,.175,.154],[.15,.30,.17,.15],[.28,.30,.146,.14],[.39,.295,.132,.128],[.50,.266,.112,.112],[.585,.235,.073,.078],[.64,.222,.040,.046]];
      const curve=new T.CatmullRomCurve3(sections.map(q=>new T.Vector3(...q)),false,'catmullrom');
      const lateral=new T.CatmullRomCurve3(sections.map(q=>new T.Vector3(q[0],q[1],q[3])),false,'catmullrom');
      const skin=new T.BufferGeometry(),xyz=[],idx=[];
      const cream=new T.Color(0xf0dcb4),dark=new T.Color(0x312923),pink=new T.Color(0xc58175);
      for(let i=0;i<=80;i++){
        const {x,y,z:h}=curve.getPoint(i/80),w=lateral.getPoint(i/80).z;
        for(let j=0;j<40;j++){
          const a=j*Math.PI/20,c=Math.cos(a),b=Math.sin(a),k=i*40+j,l=i*40+(j+1)%40;
          xyz.push(x,y+h*c,w*b);
          if(i)idx.push(k-40,l-40,k,k,l-40,l);
          if(hedge&&x<.204&&c>-.38&&i%2===0){
            const len=.026+.029*Math.abs(Math.sin(i*17+j*31));
            limb([x,y+h*c,w*b],[x-len*.67,y+(h+len)*c,(w+len)*b],.007,taper,.006,(i+j)%3?dark:cream);
          }
        }
      }
      skin.setAttribute('position',new T.Float32BufferAttribute(xyz,3));skin.setIndex(idx);skin.computeVertexNormals();
      add(skin,0,0,0,1,1,1);
      const [nx,ny]=sections.at(-1);
      egg(nx,ny,0,.026,.021,.032,0,hare?pink:dark);
      for(const side of [-1,1])egg(nx+.017,ny+.008,side*.010,.0062,.0044,.0036,0,dark);
      if(!hedge){
        // Bent ribbons grow along the coat, with the same smooth normals as
        // the surface below. Two layers of slightly different tone break up
        // the outline; the weasel's tail carries longer guard hairs.
        const count=hare?9000:5600;
        for(const pass of [0,1]){
          const hair=new T.BufferGeometry(),verts=[],norms=[],faces=[];
          for(let i=0;i<count;i++){
            if((i&1)!==pass)continue;
            const t=.04+.87*((i*.754877666)%1),a=i*2.399963;
            const q=curve.getPoint(t),w=lateral.getPoint(t).z,c=Math.cos(a),b=Math.sin(a);
            const tail=weasel&&q.x<-.38;
            if(q.x>(hare?.245:weasel?.35:.38)||q.z<.055&&!tail)continue;
            const len=(hare?.029:tail?.03:.019)*(.7+.58*(.5+.5*Math.sin(i*37)));
            const width=hare?.0027:tail?.0032:.0024,k=verts.length/3;
            const slope=curve.getTangent(t),nx=-slope.z/Math.max(.15,slope.x);
            for(const u of [0,.55,1]){
              const lift=len*(.68*u-.26*u*u)-.0015;
              for(const side of [-1,1]){
                const offset=side*width*(1-.89*u)+.001*Math.sin(a*5)*u;
                verts.push(q.x-len*u,q.y+(q.z+lift)*c-offset*b,(w+lift)*b+offset*c);
                norms.push(nx,c,b);
              }
            }
            for(const j of [k,k+2])faces.push(j,j+3,j+1,j,j+2,j+3);
          }
          if(!verts.length)continue;
          hair.setAttribute('position',new T.Float32BufferAttribute(verts,3));
          hair.setAttribute('normal',new T.Float32BufferAttribute(norms,3));hair.setIndex(faces);
          add(hair,0,0,0,1,1,1,0,pass?1.08:.92);
        }
      }
      if(hare)egg(-.47,.279,0,.094,.081,.078,-.45,cream);
      if(badger)egg(-.576,.26,0,.115,.056,.049,.48);
      for(const side of [-1,1]){
        const [ex,ey,ez]=hare?[.306,.544,.119]:hedge?[.304,.208,.087]:badger?[.462,.292,.105]:[.435,.398,.081];
        const eyeR=hare?.035:weasel?.019:.023;
        egg(ex,ey,side*ez,eyeR,eyeR*1.05,hare?.022:weasel?.013:.014,0,dark);
        if(hare){
          egg(ex+.009,ey+.013,side*.14,.009,.009,.004,0,cream);
          egg(.377,.439,side*.061,.056,.044,.041,0,cream);
          egg(-.265,.217,side*.113,.145,.177,.111,-.52,.91);
          egg(.155,.21,side*.103,.068,.132,.062,.12,.90);

        }
        egg(ex+.007,ey+.009,side*(ez+(hare?.012:.009)),.0055,.0055,.0036,0,1);
        const ax=ex-(hare?.125:.129),ay=hare?.735:hedge?.326:badger?.408:weasel?.431:.47;
        const earW=hare?.055:hedge?.037:badger?.042:weasel?.029:.048;
        const earH=hare?.199:hedge?.034:badger?.035:weasel?.028:.048;
        const earD=hare?.027:hedge?.02:badger?.021:weasel?.018:.027;
        egg(ax,ay,side*.079,earW,earH,earD,hare?.31:.28,badger?palette[1]:.88);
        egg(ax+.008,ay,side*(.079+earD*.62),earW*.62,earH*.84,earD*.62,hare?.31:.28,badger?palette[3]:pink);
        for(let j=0;j<4;j++)limb([nx-.052,ny,side*.047],[nx+.067,ny-.037+j*.024,side*(.126+j*.014)],.0017,taper,.0017,cream);
        for(const rear of [true,false]){
          const x=(rear?-.302:.139)+side*.026,z=side*(weasel?.069:.102),r=rear&&hare?.104:.048;
          if(hedge){
            // A tucked hock and low metatarsus lead into five spreading digits.
            const fur=new T.Color(0x8c7259),skin=new T.Color(0x966e57),pad=new T.Color(0xb48470),nail=new T.Color(0x62493a);
            const heel=x+(rear?-.018:.01),ball=heel+(rear?.064:.048),out=z+side*.007;
            egg(x,.141,z,.039,.066,.034,rear?-.31:.19,fur);
            limb([x,.13,z],[heel,.049,out],.024,rod,.021,fur);
            egg(heel,.049,out,.026,.032,.024,0,skin);
            egg((heel+ball)/2,.034,out,(ball-heel)*.5+.019,.020,.028,-.19,skin);
            egg(ball,.029,out,.028,.019,.037,0,skin);
            egg(ball-.005,.016,out,.024,.010,.027,0,pad);
            for(let j=-2;j<=2;j++){
              const tip=ball+.051-.006*j*j,base=out+side*j*.013,end=out+side*j*.021;
              limb([ball,.031,base],[tip,.019,end],.0082,rod,.0075,skin);
              add(smallSphere,tip-.006,.021,end,.013,.009,.008,-.23,skin);
              add(smallSphere,tip-.005,.012,end,.009,.005,.007,0,pad);
              const arc=[tip+.013,.019,end+side*j*.0015];
              limb([tip,.023,end],arc,.0045,rod,.0038,nail);
              limb(arc,[tip+.021,.008,end+side*j*.002],.0045,taper,.0038,nail);
            }
            continue;
          }
          // The old swollen ovals are replaced by a slim leg, a raised hock,
          // a narrow metatarsus and five separate toes with small claws.
          const legFur=hare?.91:badger?.8:.82,legLower=hare?.88:badger?.73:.7;
          const legR=rear&&hare?.06:badger?.047:weasel?.031:.035,legH=rear&&hare?.1:badger?.066:weasel?.062:.06;
          const hipY=rear?(hare?.2:.182):(hare?.2:.188);
          const hockX=x+(rear?(hare?-.012:-.003):(hare?.012:.008));
          const hockY=.078,legThin=badger?.033:weasel?.024:legR*.58;
          egg(x,hipY,z,legR,legH,legR*.9,rear?-.34:.12,legFur);
          limb([x,hipY-.018,z],[hockX,hockY+.006,z],legThin,taper,legThin*.9,legFur);
          egg(hockX,hockY+.004,z,.02,.021,.018,0,legLower);
          const footX=hockX+(rear&&hare?.052:.018);
          const shank=weasel?.0105:.0135;
          limb([hockX,hockY,z],[footX,.034,z],shank,rod,shank,legLower);
          const pawL=rear&&hare?.096:badger?.064:weasel?.044:.046,pawW=badger?.043:weasel?.027:hare?.031:.031;
          const toeR=badger?.0092:weasel?.0058:.0072;
          egg(footX,.02,z,pawL,.019,pawW,0,legLower);
          add(smallSphere,footX-pawL*.2,.011,z,pawL*.42,.007,pawW*.72,0,.78);
          for(let toe=-2;toe<=2;toe++){
            const spread=toe/2,toeZ=z+spread*pawW*1.03,baseX=footX+pawL*.55;
            const toeLen=(rear&&hare?.045:badger?.039:weasel?.023:.029)*(1-.16*Math.abs(spread));
            limb([baseX,.023,toeZ*.25+z*.75],[baseX+toeLen,.012,toeZ],toeR,taper,toeR,legLower);
            add(smallSphere,baseX+toeLen*.46,.008,toeZ,.0095,.005,.0075,0,.67);
            limb([baseX+toeLen-.004,.014,toeZ],[baseX+toeLen+(badger?.018:.011),badger?.007:.008,toeZ],.0042,taper,badger?.0038:.003,toe===0||Math.abs(toe)===2? .22:legLower);
          }
        }
      }
    } else if (['frog','toad'].includes(shape)) {
      const toad=shape==='toad';
      egg(-.05,.20,0,.31,.185,.25);
      egg(.23,.25,0,.23,.16,.235);
      // Pale belly and throat.
      egg(-.04,.115,0,.26,.060,.205,0,.9);
      egg(.19,.205,0,.15,.070,.16,0,.9);
      for(const side of [-1,1]){
        egg(.25,.38,side*.145,.099,.088,.088);
        egg(.28,.399,side*.209,.047,.038,.024,0,.67);
        egg(.286,.401,side*.225,.034,.018,.016,0,.22);
        egg(.298,.414,side*.234,.014,.013,.006,0,1);
        egg(.266,.406,side*.160,.014,.014,.009,0,1);

        add(smallSphere,.263,.388,side*.185,.036,.012,.020,0,.82);
        add(smallSphere,.188,.327,side*.193,.030,.027,.011,0,toad?.74:.80);
        add(smallSphere,.188,.327,side*.205,.014,.012,.005,0,.34);
        add(smallSphere,.346,.300,side*.063,.011,.007,.008,0,.22);
        if(toad)egg(.078,.349,side*.146,.098,.047,.059,0,.80);
        else limb([-.16,.305,side*.15],[.14,.335,side*.13],.020,rod,.020,.72);
        if(!toad)limb([-.02,.265,side*.222],[.29,.255,side*.18],.014,rod,.014,.78);
        limb([.295,.281,side*.115],[.438,.268,side*.050],.008,rod,.006,.22);
        egg(-.15,.14,side*.247,.22,.108,.105,-.22);
        limb([-.19,.14,side*.27],[.018,.04,side*.32],.064);
        if(toad){
          // One bent arm per side, with four splayed fingers.
          const elbow=[.136,.119,side*.268],wrist=[.294,.035,side*.284];
          limb([.202,.205,side*.187],elbow,.051);
          egg(...elbow,.059,.055,.052,0,.87);
          limb(elbow,wrist,.044);
          egg(...wrist,.062,.026,.046,0,.85);
          for(let j=0;j<4;j++){
            const end=[.377+.036*Math.sin(j*1.05),.015,side*(.217+j*.045)];
            limb(wrist,end,.012,rod,.009,.79);
            egg(...end,.015,.009,.012,0,.78);
          }
          egg(.411,.307,side*.075,.012,.007,.009,0,.2);
          limb([.263,.211,side*.226],[.406,.211,side*.134],.006,rod,.005,.31);
          limb([.406,.211,side*.134],[.452,.207,0],.005,rod,.005,.31);
          continue;
        }
        limb([.24,.21,side*.18],[.34,.045,side*.28],.045);
        for(let i=-1;i<=1;i++){
          limb([.34,.045,side*.28],[.47,.025,side*.28+i*.057],.018);
          egg(.478,.019,side*(.28+i*.057),.025,.011,.021,0,toad?.66:.85);
          if(!toad)add(smallSphere,.499,.012,side*(.283+i*.057),.012,.006,.014,0,.88);
        }
        // Forelimb, wrist and finger pads.
        limb([.27,.225,side*.224],[.429,.217,side*.111],.007,rod,.005,.23);
        egg(.418,.307,side*.078,.016,.009,.011,0,.22);
        egg(.446,.212,side*.076,.022,.012,.018,0,toad?.86:.92);
        limb([.429,.217,side*.111],[.472,.025,side*.155],.030);
        for(let i=-1;i<=1;i++){
          limb([.464,.045,side*.152],[.492,.020,side*(.152+i*.031)],.011);
          add(smallSphere,.497,.015,side*(.154+i*.031),.013,.007,.011,0,toad?.68:.88);
        }
      }
      if(toad){
        for(let i=0;i<94;i++){
          const a=i*2.39996,r=Math.sqrt((i+.5)/94)*.96;
          const x=.31*r*Math.cos(a),z=.25*r*Math.sin(a);
          if(x>.135)continue;
          const w=.009+.017*((i*7)%13)/12;
          add(smallSphere,x-.05,.199+.185*Math.sqrt(1-r*r),z,w,w*.68,w*.86,0,.56+.36*((i*5)%11)/10);
        }
      }else{
        for(let i=0;i<20;i++){
          const a=i*2.39996;
          add(smallSphere,-.08+Math.sin(a)*.22,.305+.02*Math.cos(a),Math.cos(a)*.14,.011,.005,.013,0,.54);
        }
      }
    } else if (['gecko','lizard','skink'].includes(shape)) {
      const gecko=shape==='gecko', skink=shape==='skink';
      const bodyW=gecko?.146:skink?.126:.145;
      const bodyH=gecko?.090:skink?.101:.101;
      const headX=gecko?.443:.415;
      const hw=gecko?1.16:skink?.94:1;
      const hl=gecko?1.02:skink?.98:1;
      const throatColor=palette[1].clone().lerp(palette[0],.45);
      // Torso, shoulder/hip, neck and a layered wedge-shaped head.
      egg(-.01,.115,0,.40,bodyH,bodyW);
      egg(.255,.124,0,.12,bodyH*.78,bodyW*.76);
      egg(.32,.13,0,gecko?.115:.075,.072,bodyW*.63);
      egg(headX,.137,0,.135*hl,.074*hw,(gecko?.115:skink?.082:.10)*hw);
      egg(headX+.085,.128,0,.083,.050,(gecko?.080:skink?.060:.069)*hw);
      egg(headX+.055,.100,0,.088,.032,(gecko?.082:skink?.063:.071)*hw,0,throatColor);
      // Layered scale rows: a low dorsal keel plus lateral and flank scale
      // rows. Small low-poly domes keep this affordable while removing the old
      // "smooth rubber" look.
      const dorsalRows=gecko?6:5,perRow=gecko?12:11;
      for(let row=0;row<dorsalRows;row++)for(let i=0;i<perRow;i++){
        const x=-.23+i*(.46/(perRow-1));
        const rowT=(row+1)/(dorsalRows+1), side=(rowT-.5)*2*bodyW*.9;
        const height=.115+bodyH*Math.sqrt(Math.max(.05,1-((x+.01)/.4)**2-(side/bodyW)**2));
        if(gecko)add(smallSphere,x,height-.004,side,.013,.006,.011,0,.93+(i%3)*.025);
        else add(smallSphere,x,height-.003,side,.028,.005,.020,.12,.80+(i%4)*.03);
      }
      for(const side of [-1,1])for(let i=0;i<8;i++){
        const x=-.20+i*.056;
        add(smallSphere,x,.095,side*(bodyW*.86),.021,.012,.014,.1,palette[2]);
      }
      for(let i=0;i<9;i++)add(smallSphere,-.19+i*.050,.027,0,.034,.006,.058,0,throatColor);
      // Head scale plates, brow ridges, ear opening and mouth line.
      for(const side of [-1,1]){
        const eyeX=headX+.012, eyeY=gecko?.168:.166;
        const eyeZ=side*(gecko?.119:skink?.075:.086);
        egg(headX+.004,eyeY+.017,side*(gecko?.090:skink?.070:.080),.048,.017,.028,0,palette[0]);
        add(smallSphere,headX-.012,eyeY+.030,side*(gecko?.108:skink?.070:.082),.034,.010,.026,0,palette[0]);
        if(gecko){
          egg(eyeX,eyeY,eyeZ,.034,.031,.024,0,new T.Color(0xc69952));
          egg(eyeX,eyeY,eyeZ+side*.021,.008,.022,.005,0,.22);
          egg(eyeX+.006,eyeY+.011,eyeZ+side*.025,.005,.005,.004,0,1);
          add(smallSphere,eyeX-.004,eyeY-.024,eyeZ+side*.006,.030,.007,.011,0,palette[1]);
        }else{
          egg(eyeX,eyeY,eyeZ,.030,.027,.019,0,.22);
          egg(eyeX-.006,eyeY+.007,eyeZ+side*.002,.007,.007,.005,0,1);
          add(smallSphere,eyeX-.004,eyeY-.021,eyeZ+side*.004,.026,.006,.012,0,throatColor);
        }
        egg(headX+.16,.132,side*(gecko?.045:skink?.034:.038),.012,.007,.008,0,.22);
        add(smallSphere,headX+.075,.108,side*(gecko?.060:skink?.050:.055),.060,.005,.008,0,.22);
        if(!gecko)egg(headX+.006,.157,side*(skink?.074:.082),.052,.007,.010,0,palette[3]);
        // Tympanum / ear opening behind the jaw.
        add(smallSphere,headX-.035,.131,side*(gecko?.104:skink?.074:.090),.018,.016,.007,0,skink?.7:.9);
        add(smallSphere,headX+.118,.132,side*(gecko?.074:skink?.064:.068),.007,.006,.005,0,.2);
        // Crown plates.
        add(smallSphere,headX+.040,.191,side*.030,.040,.008,.026,0,.92);
      }
      add(smallSphere,headX+.064,.196,0,.040,.007,.038,0,.95);
      const trail=new T.CatmullRomCurve3([
        new T.Vector3(-.27,.108,0),new T.Vector3(-.49,.093,.064),
        new T.Vector3(-.71,.069,.16),new T.Vector3(-.94,.052,.20),
        new T.Vector3(-1.12,.034,.12)
      ]);
      const tailRadius=gecko?.078:.087;
      const skin=new T.TubeGeometry(trail,32,tailRadius,12);
      const verts=skin.attributes.position;
      for(let i=0;i<verts.count;i++){
        const t=Math.floor(i/13)/32, mid=trail.getPointAt(t);
        const pt=new T.Vector3().fromBufferAttribute(verts,i).lerp(mid,Math.min(1,Math.pow(t,.85)));
        verts.setXYZ(i,pt.x,pt.y,pt.z);
      }
      skin.computeVertexNormals();
      parts.push([skin,new T.Matrix4()]);
      // Caudal scale rings along the upper tail.
      for(let i=0;i<11;i++){
        const t=.05+i*.09, p=trail.getPointAt(t);
        add(smallSphere,p.x,p.y+tailRadius*(.62-t*.2),p.z,.030,.008,.014,.15,.86+(i%3)*.03);
      }
      headMarker=new T.Vector3(headX+.08,.135,0);
      legStart=parts.length;
      legPartRanges=[];
      for(const side of [-1,1])for(const x of [-.23,.24]){
        const legPartStart=parts.length;
        const reach=gecko?.31:skink?.25:.27;
        const end=[x+(gecko&&x<0?-.045:.10),.028,side*reach];
        const knee=x+(gecko&&x<0?.06:-.095);
        limb([x,.122,side*.082],[knee,.072,side*(reach*.66)],gecko?.039:.031);
        egg(knee,.072,side*(reach*.64),gecko?.038:.03,gecko?.035:.028,gecko?.041:.031);
        egg(end[0],end[1],end[2],gecko?.044:.032,gecko?.021:.016,gecko?.041:.029);
        limb([knee,.072,side*(reach*.66)],end,gecko?.029:.023);
        for(let i=-2;i<=2;i++){
          const angle=i*.53+.32,longToe=.09-Math.abs(i)*.008;
          const toe=gecko?[end[0]+Math.cos(angle)*(x<0?-.086:.086),.014,end[2]+side*.086*Math.sin(angle)]:[end[0]+longToe,end[1]-.001,end[2]+i*.032];
          const knuckle=[(end[0]+toe[0])*.5,.043,(end[2]+toe[2])*.5];
          limb(end,knuckle,gecko?.013:.011);
          limb(knuckle,toe,gecko?.009:.0075);
          if(shape==='gecko'){
            // Toe pad with fine lamellae and a tiny claw on the middle toes.
            add(smallSphere,toe[0],toe[1]-.001,toe[2],.019,.008,.014,0,.93);
            add(smallSphere,toe[0]+Math.cos(angle)*.022,toe[1]+.001,toe[2]+side*.020*Math.sin(angle),.010,.005,.008,0,.93);
            if(i!==-2&&i!==2)add(smallSphere,toe[0]+Math.cos(angle)*.030,.010,toe[2]+side*.028*Math.sin(angle),.006,.003,.006,0,.22);
          } else {
            // Claw tip for skinks and grass lizards.
            add(smallSphere,toe[0]+.014,toe[1]-.004,toe[2],.010,.005,.006,0,.2);
          }
        }
        legPartRanges.push([legPartStart,parts.length]);
      }
    } else {
      const coiled=['coil','wrap','hidden'].includes(pose);
      const width=number===34?.050:shape==='thick'||shape==='viper'?.103:shape==='slender'?.045:.070;
      const points=Array.from({length:31},(_,i)=>{
        const t=i/30, a=t*9.6, r=.18+t*.42;
        if(pose==='wrap')return wetlandClimbPoint(t);
        if(coiled)return new T.Vector3(Math.cos(a)*r,number===45?width*(.20+.80*T.MathUtils.smoothstep(t,0,.65))+.095*t**14:width+t*t*.13,Math.sin(a)*r*.76);
        return new T.Vector3(t*1.64-.83,width+t**8*.1,Math.sin(t*8+v)*(.21-t*.07));
      });
      const curve=new T.CatmullRomCurve3(points);
      const segments=number===34?144:80,sides=16;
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
      const headLongTongue=shape==='viper'?1.10:shape==='thick'?1.07:shape==='slender'?.95:1;
      // Mouth position for the flicked tongue prop (head-local, added by world.js).
      tongueTip=headOrigin.clone().addScaledVector(tangent,width*headLongTongue*2.28)
        .addScaledVector(upAxis,-width*.12);
      tongueQuat=headQuat.clone();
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
      // Snout shield and labial scale rows break up the wedge silhouette.
      headAdd(2.17,.09,0,.23,.11,.33,palette[2]);
      headAdd(1.55,.24,0,.48,.06,.46,palette[2]);
      for(const side of [-1,1]){
        headAdd(.72,-.02,side*.56,.82,.34,.34,palette[0]);
        headAdd(1.12,.33,side*.67,.50,.09,.27,palette[2]);
        // Amber iris, vertical slit pupil and corneal catchlight.
        headAdd(1.15,.22,side*.77,.16,.17,.13,new T.Color(0xc59a55));
        headAdd(1.17,.22,side*.865,.060,.135,.045,.22);
        headAdd(1.12,.27,side*.878,.030,.034,.022,1);
        headAdd(2.02,.14,side*.27,.07,.04,.047,.22);
        headAdd(1.26,-.075,side*.54,.72,.027,.065,mouthInk);
        headAdd(1.50,-.10,side*.50,.42,.050,.10,throatColor);
        if(number===45)headAdd(1.84,.12,side*.38,.065,.045,.05,.22);
        if(number===34||number===40)headAdd(1.28,.13,side*.67,.80,.07,.15,headDark);
      }
    }

    const positions=[],normals=[],colors=[],gesture=[];
    const serpent=number>=33&&number<=45;
    const partStarts=[];
    const special=new T.Color(number===30?0x498ec0:number===10?0xb63739:0xf1edde);
    const ink=new T.Color(0x262425),skinkGold=new T.Color(0xf3cc84);
    const point=new T.Vector3(), normal=new T.Vector3(), normalMatrix=new T.Matrix3();
    for(const [part,[geometry,matrix,tint=.88]] of parts.entries()){
      partStarts.push(positions.length/3);
      const {position,normal:vertexNormal}=geometry.attributes;
      normalMatrix.getNormalMatrix(matrix);
      for(let i=0;i<(geometry.index?.count||position.count);i++){
        const index=geometry.index?geometry.index.getX(i):i;
        point.fromBufferAttribute(position,index).applyMatrix4(matrix);
        normal.fromBufferAttribute(vertexNormal,index).applyNormalMatrix(normalMatrix);
        positions.push(point.x,shape==='gecko'?Math.max(.001,point.y):point.y,point.z);
        normals.push(normal.x,normal.y,normal.z);
        const relief=.98+.035*Math.sin(point.x*43+point.z*27+v*3)*Math.cos(point.y*36-point.z*17);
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
          if(shape==='badger'&&geometry.type==='BufferGeometry'&&x>.23)
            pigment=Math.abs(y-(.45-.35*x))<.045&&Math.abs(z)>.032?ink:palette[1];
          if(number===31&&x>-.55&&x<.32&&Math.abs(z)>.06)
            pigment=normal.y>.44&&normal.y<.72?skinkGold:normal.y>.02&&normal.y<=.44?ink:palette[0];
          if(number===30&&x<-.52)pigment=special;
          if(number>=28&&number<=32&&Math.abs(normal.y-.65)<.13)pigment=palette[3];
          if((number===26||number===27)&&normal.y>.12&&Math.cos(x*34+1.2*Math.sin(z*29+x*6)+(number===26?.7:0))>.38)pigment=palette[3];
        }
        if(tint===.22||tint===.23)pigment=ink;
        if(tint===.67)pigment=palette[3];
        if(tint===1)pigment=coats[7][1];
        if(tint.isColor)pigment=tint;
        const k=tint.isColor?relief:tint===.22||tint===.23?.75:tint*relief;
        colors.push(pigment.r*k,pigment.g*k,pigment.b*k);
        const frontFoot=x>.02;
        const stride=shape==='hare'?0:frontFoot===(z>0)?1:-1;
        const contact=T.MathUtils.smoothstep(.21-y,0,.21);
        const ear=shape==='hare'?T.MathUtils.smoothstep(y,.62,.89)*(z<0?1:-.47):0;
        const muzzle=number<=4?T.MathUtils.smoothstep(x,.15,.54):0;
        gesture.push(stride*contact*.19-ear*.081,Math.max(0,y)*.035-muzzle*.036,ear*.085+(shape==='weasel'?.105*T.MathUtils.smoothstep(-x,.52,1.18):0));
      }
      if(geometry.type==='TubeGeometry'||tint.isColor)geometry.dispose();
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.morphTargetsRelative=true;
    mesh.morphAttributes.position=[new T.Float32BufferAttribute(gesture,3)];
    if(shape==='hare'){
      const bound=[],crouch=[];
      for(let i=0;i<positions.length;i+=3){
        const x=positions[i],y=positions[i+1],foot=1-T.MathUtils.smoothstep(y,.045,.23);
        const ear=T.MathUtils.smoothstep(y,.57,.9);
        bound.push((x<0?-.143:.095)*foot-.115*ear,.056*foot+.036*x-.03*ear,0);
        crouch.push((x<0?.063:-.024)*foot+.025*ear,-.082*T.MathUtils.smoothstep(y,.035,.33),0);
      }
      mesh.morphAttributes.position.push(new T.Float32BufferAttribute(bound,3),new T.Float32BufferAttribute(crouch,3));
    }
    // Neck-weighted relative morph, kept separate from stride and breathing.
    let glance=-1;
    if(number<=4||number>=46){
      const dx=number===2?.26:number===3?.21:.135;
      const dy=[0,.2,.33,.30,.44][number]||.16;
      const delta=new Float32Array(positions.length);
      for(let i=0;i<delta.length;i+=3){
        const x=positions[i]-dx,y=positions[i+1]-dy,z=positions[i+2];
        const w=T.MathUtils.smoothstep(x,-.06,.12)*T.MathUtils.smoothstep(y,-.15,-.04);
        delta[i]=w*(-.077*x-.38*z);
        delta[i+1]=w*(.12*x-.1*z);
        delta[i+2]=w*(.38*x-.077*z+.1*y);
      }
      glance=mesh.morphAttributes.position.push(new T.Float32BufferAttribute(delta,3))-1;
    }
    // Weasel tail: a lateral swish and a vertical curl, both weighted along the
    // tail so the base stays anchored to the rump while the tip bends freely.
    let tailSway=-1,tailCurl=-1;
    if(shape==='weasel'){
      const sway=new Float32Array(positions.length),curl=new Float32Array(positions.length);
      for(let i=0;i<positions.length;i+=3){
        const x=positions[i];
        const sw=T.MathUtils.smoothstep(-x,.34,.98), cu=T.MathUtils.smoothstep(-x,.36,.98);
        const sw2=sw*sw, cu2=cu*cu;
        sway[i]=.075*sw2;
        sway[i+1]=.028*sw2;
        sway[i+2]=.34*sw*Math.sqrt(sw);
        curl[i]=.055*cu2;
        curl[i+1]=.32*cu*Math.sqrt(cu);
      }
      tailSway=mesh.morphAttributes.position.push(new T.Float32BufferAttribute(sway,3))-1;
      tailCurl=mesh.morphAttributes.position.push(new T.Float32BufferAttribute(curl,3))-1;
    }
    // Draw the muzzle and feet under the spines, keeping the back rounded.
    let curlUp=-1;
    if(shape==='hedgehog'){
      const delta=new Float32Array(positions.length);
      for(let i=0;i<positions.length;i+=3){
        const x=positions[i],y=positions[i+1],z=positions[i+2];
        const head=T.MathUtils.smoothstep(x,.12,.36);
        const foot=1-T.MathUtils.smoothstep(y,.045,.16);
        delta[i]=-.19*x-.112*head-.15*foot*x;
        delta[i+1]=.082*foot-.093*head+.055*T.MathUtils.smoothstep(y,.16,.44);
        delta[i+2]=z*(.09-.21*foot);
      }
      curlUp=mesh.morphAttributes.position.push(new T.Float32BufferAttribute(delta,3))-1;
    }
    const animal=new T.Mesh(mesh,coat);
    if(curlUp>=0)animal.userData.curlUp=curlUp;
    if(glance>=0)animal.userData.glance=glance;
    if(tailSway>=0)animal.userData.tailSway=tailSway;
    if(tailCurl>=0)animal.userData.tailCurl=tailCurl;
    if(headMarker){animal.userData.headMarker=headMarker;animal.userData.headQuat=headMarkerQuat;}
    if(tongueTip){animal.userData.tongueTip=tongueTip;animal.userData.tongueQuat=tongueQuat;}
    if(number===34)animal.userData.arcLength=parts[0][0].userData.arcLength;
    if(legPartRanges&&legPartRanges.length){
      // Ranges recorded while building survive later additions to each leg.
      animal.userData.crawlLegRanges=legPartRanges.map(([a,b])=>[
        partStarts[a],partStarts[b]??positions.length/3
      ]);
    }else if(legStart>=0){
      const legParts=shape==='gecko'?19:14;
      animal.userData.crawlLegRanges=Array.from({length:4},(_,i)=>[
        partStarts[legStart+i*legParts],partStarts[legStart+(i+1)*legParts]??positions.length/3
      ]);
    }
    return animal;
  }

  window.isleLights=discoveryLights;function discoveryLights(scene,models,clock){
    const centers=[],slots=[];
    const count=15;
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
    
    function followAnimals(night=false){
      animalNight.value=Number(night);
      for(const [index,anchor] of anchors.entries()){
        const owner=models[index].userData.glowOwner||models[index].userData;
        const active=(owner.visitGlow||(owner.behaviorGlow&&!models[index].userData.glowOwner))&&models[index].userData.islandActive!==false&&models[index].visible;
        const height=active?anchor.y+.04:-1000;
        for(let i=0;i<count;i++)positions.setXYZ(index*count+i,anchor.x,height,anchor.z);
      }
      positions.needsUpdate=true;
    }
    followAnimals();
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.NormalBlending,
      depthTest:true,uniforms:{clock,animalNight},vertexShader:`
        attribute float slot;
        uniform float clock;
        uniform float animalNight;
        varying float glow;
        void main(){
          float seed=slot;
          float t=fract(clock*.24+seed/15.);
          float a=seed*2.39996+clock*.17;
          float radius=mix(.055,.115,fract(seed*.6180339));
          vec3 offset=vec3(cos(a)*radius,t*.96,sin(a)*radius);
          vec4 eye=modelViewMatrix*vec4(position+offset,1.);
          float d=length(eye.xyz);
          float fadeIn=smoothstep(0.,.18,t);
          float fadeOut=1.-smoothstep(.60,1.,t);
          glow=fadeIn*fadeOut;
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(145./max(d,1.2),8.,21.)*(.88+.24*fract(seed*.37));
        }`,
      fragmentShader:`
        uniform float animalNight;
        varying float glow;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float edge=1.-smoothstep(.30,1.,r);
          float core=1.-smoothstep(.12,.36,r);
          vec3 outer=mix(vec3(1.,1.,1.),vec3(1.,.76,.24),animalNight);
          vec3 center=mix(vec3(1.,1.,1.),vec3(1.,.92,.62),animalNight);
          float alpha=edge*clamp(glow*2.2,0.,1.);
          gl_FragColor=vec4(mix(outer,center,core),alpha);
        }`
    });
    const lights=new T.Points(geometry,material);
    lights.name='Wildlife · rising discovery lights';
    lights.frustumCulled=false;lights.renderOrder=1000;
    scene.add(lights);
    return followAnimals;
  }

  const hash01=value=>{
    const x=Math.sin(value*12.9898+78.233)*43758.5453;
    return x-Math.floor(x);
  };
  function pickDifferent(list,previous){
    if(list.length<2)return list[0]||previous;
    const options=list.filter(value=>value!==previous);
    return options[Math.floor(Math.random()*options.length)]||list[0];
  }
  function branchBirdSequence(mode,cycle,index){
    const pool=mode==='court'?['call','look','tilt','preen','inspect']
      :mode==='forage'?['peck','look','inspect','tilt','preen']
      :mode==='nest'?['preen','look','inspect','tilt','stretch']
      :['inspect','tilt','look','preen','call','stretch','shake'];
    const order=pool.slice();
    const seed=cycle*7.37+index*2.11+String(mode||'').length*1.73;
    for(let i=order.length-1;i>0;i--){
      const j=Math.floor(hash01(seed+i*2.31)*(i+1));
      [order[i],order[j]]=[order[j],order[i]];
    }
    return order.slice(0,3+(hash01(seed+11.7)>.5?1:0));
  }

  // Dedicated weasel tail motion. Running and stalking carry a low travelling
  // wag; an alert animal holds a slow curl; a hidden one tucks the tail close.
  function animateWeaselTail(model,age,phase,mode,moving){
    const sway=model.userData.tailSway,curl=model.userData.tailCurl;
    if(sway===undefined||curl===undefined)return;
    const influence=model.morphTargetInfluences;
    if(['hide','shelter','hibernate'].includes(mode)){
      influence[sway]=.018*Math.sin(age*1.6+phase);
      influence[curl]=-.14+.02*Math.sin(age*2.1+phase);
      return;
    }
    const still=!moving&&['alert','bask','coil','ambush','tuck','roost','hang','bathe','peck','graze','breed'].includes(mode);
    if(still){
      const calm=mode==='alert'||mode==='bask';
      influence[sway]=(calm?.05:.03)*Math.sin(age*1.25+phase);
      influence[curl]=(calm?.34:.22)+(calm?.18:.12)*Math.sin(age*(calm?.62:.9)+phase);
      return;
    }
    if(moving||['hunt','forage','stalk','active','rain-active'].includes(mode)){
      const pace=mode==='stalk'?.5:mode==='hunt'?1:mode==='forage'?.78:.86;
      const freq=(5.2+2.3*pace)*(moving?1:.55);
      const amp=(moving?.25:.10)*(mode==='stalk'?.72:mode==='hunt'?1.08:.92);
      influence[sway]=amp*(Math.sin(age*freq+phase)+.16*Math.sin(age*freq*1.83+phase*2.1));
      influence[curl]=.09+.055*Math.sin(age*freq*.5+phase)+.025*Math.sin(age*freq*1.27);
      return;
    }
    influence[sway]=.07*Math.sin(age*1.7+phase);
    influence[curl]=.15+.10*Math.sin(age+phase);
  }

  window.animateResident=animateResident;
  function animateResident(model,item,{ground,waterDistance,partners,trees,roof=false,clearPath}){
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
    const actions=bird?['inspect','tilt','preen','call','look','stretch','shake']:['inspect','rest','sniff','look','scratch'];
    const flockIndex=model.userData.shoreIndex??(partners?partners.indexOf(model):-1);
    const circuitRadius=2.3+Math.random()*1.5, circuitSpeed=.39+Math.random()*.17;
    // Each individual gets its own length of stay and - for reed warblers,
    // toads and frogs - its own body-cycle period, so a group does not fall
    // into a metronomic loop.
    const branchSpan=7.2+hash01(flockIndex*5.3+Number(item.id.slice(3))*1.77)*3.8;
    const warblerSpan=3.2+hash01(flockIndex*2.11+17.3)*1.7;
    const frogSpan=4.8+hash01(flockIndex*3.1+47.7)*2.0;
    const toadSpan=6.2+hash01(flockIndex*2.3+46.2)*2.2;
    let branchCycle=-1,branchSeq=[];
    const oldPosition=new T.Vector3();
    const hare=item.shape==="hare";
    let launchYaw=baseYaw,bounds=1;
    let trip=0,flying=false,shoreMode,restZ;
    return (time,mode,state={})=>{
      if(time<=0)return;
      const dt=Math.min(.08,Math.max(0,time-previous));
      if(model.userData.curlUp!==undefined)model.morphTargetInfluences[model.userData.curlUp]=mode==='hibernate'?.94+.04*Math.sin(time*1.3):0;
      if(hare){model.morphTargetInfluences[1]=0;model.morphTargetInfluences[2]=0;}
      previous=time;
      age+=dt*(mode==='shelter'?.55:1);
      oldPosition.copy(model.position);
      if(surface==='branch'&&bird){
        const quiet=['shelter','roost','tuck','hide','hang'].includes(mode);
        if(quiet){
          branchCycle=-1;branchSeq=[];
          model.position.copy(home);
          model.rotation.y=baseYaw;
          model.userData.poseBird({time:age+phase,moving:false,distance:0,action:mode,flying:false});
          return;
        }
        const cycles=Math.floor((age+phase)/branchSpan);
        const cycle=(age+phase)-cycles*branchSpan;
        if(cycles!==branchCycle||!branchSeq.length){
          branchCycle=cycles;
          branchSeq=branchBirdSequence(mode,cycles,flockIndex);
        }
        const hop=hash01(cycles*6.71+flockIndex*1.93+2.6)>.24;
        const hopOut=2.15+hash01(cycles*3.13+flockIndex*.77+5.1)*1.05;
        const hopBack=Math.max(hopOut+1.2,branchSpan-(1.0+hash01(cycles*2.27+flockIndex*1.41+8.2)*1.45));
        const t=hop?T.MathUtils.smoothstep(cycle,hopOut,hopOut+.31)-T.MathUtils.smoothstep(cycle,hopBack,hopBack+.34):0;
        const hopHeight=Math.sin(Math.PI*t);
        const travel=.095+hash01(cycles*4.17+flockIndex*2.63+3.4)*.052;
        model.position.set(home.x+Math.cos(baseYaw)*t*travel,home.y+hopHeight*.12,home.z-Math.sin(baseYaw)*t*travel);
        model.rotation.y=baseYaw;
        const act=branchSeq[Math.min(branchSeq.length-1,Math.floor(cycle/branchSpan*branchSeq.length))];
        const partner=partners&&partners.length?partners[(flockIndex+1)%partners.length]:null;
        const attention=partner&&cycle>branchSpan*.78?
          Math.sin(Math.atan2(model.position.z-partner.position.z,partner.position.x-model.position.x)-model.rotation.y)*.65:undefined;
        model.userData.poseBird({time:age+phase,moving:false,distance:0,action:act,attention,flying:false});
        return;
      }
      if(item.id==='SHW017'){
        const rain=mode==='shelter',walkTime=time+phase*.35;
        const beat=walkTime%warblerSpan,step=Math.floor(walkTime/warblerSpan)%3;
        const points=[[0,0],[.48,.17],[-.42,.09]];
        const [a,b]=points[step],[c,d]=points[(step+1)%3];
        const u=rain?0:T.MathUtils.smoothstep(beat,warblerSpan-.48,warblerSpan),lift=Math.sin(u*Math.PI);
        model.position.set(home.x+(rain?.12:a+(c-a)*u),home.y+(rain?-.52:b+(d-b)*u+.21*lift),home.z);
        if(!rain&&u>0&&u<1){
          const wanted=c<a?Math.PI:0;
          model.rotation.y+=Math.atan2(Math.sin(wanted-model.rotation.y),Math.cos(wanted-model.rotation.y))*Math.min(1,dt*13);
        }
        model.userData.poseBird({time,moving:false,flying:lift>.12,action:rain?'shelter':beat<warblerSpan*.45?'call':'tilt'});
        return;
      }
      if(item.id==='SHW047'){
        const {insect,throat}=model.userData;
        const hunt=mode==='hunt',hide=mode==='hide',beat=(time+phase*.5)%frogSpan;
        const strike=Math.sin(Math.PI*T.MathUtils.clamp((beat-frogSpan*.589)/.36,0,1));
        model.position.copy(home);model.rotation.set(0,baseYaw,0);
        if(hunt){
          model.position.set(home.x+.043*strike,home.y+.022*strike,home.z);
          model.rotation.set(0,.09*Math.sin(time*3),.21*strike);
        }else if(hide){
          model.position.set(home.x+.13,home.y-.02,home.z+.08);
          model.rotation.set(Math.PI,0,0);
        }
        const insectLife=beat/frogSpan;
        insect.visible=hunt&&beat<frogSpan*.623;
        insect.position.set(home.x+.09+.033*Math.sin(beat*4),home.y+.04+.026*Math.cos(beat*3),home.z+.06*Math.sin(beat*5)*(1-insectLife/.623));
        throat.visible=mode==='court';
        throat.scale.setScalar(.085+.093*Math.max(0,Math.sin(time*8)));
        model.morphTargetInfluences[0]=.12*Math.sin(time*4);
        const glance=model.userData.glance;
        if(glance!==undefined)model.morphTargetInfluences[glance]=.14*Math.sin(time*.83+phase);
        return;
      }
      if(item.id==='SHW046'){
        const breeding=mode==='breed';
        model.userData.mate.visible=breeding;
        model.position.copy(home);
        if(['shelter','hide','hibernate'].includes(mode)){
          model.morphTargetInfluences[0]=.045*Math.sin(age*2);model.rotation.z=baseTilt;
        }else if(breeding)model.position.set(home.x+.05*Math.sin(time),home.y,home.z+.08*Math.cos(time));
        else{
          const cycle=(age+phase)%toadSpan;
          const u=T.MathUtils.smoothstep(cycle,toadSpan*.357,toadSpan*.419)-T.MathUtils.smoothstep(cycle,toadSpan*.843,toadSpan*.904);
          const hop=Math.sin(Math.PI*u);
          model.position.x+=.21*u*Math.cos(baseYaw);model.position.z-=.21*u*Math.sin(baseYaw);
          model.position.y+=.115*hop+.003*Math.sin(age*3.2);
          model.rotation.z=.15*Math.sin(u*2*Math.PI);
          model.morphTargetInfluences[0]=.12*Math.sin(age*4.2)+.27*hop;
        }
        const glance=model.userData.glance;
        if(glance!==undefined)model.morphTargetInfluences[glance]=.12*Math.sin(age*.7+phase);
        model.rotation.y=baseYaw;
        return;
      }
      if(['SHW007','SHW008','SHW009'].includes(item.id)){
        const godwit=item.id==='SHW007', stint=item.id==='SHW008';
        const winter=state.preset==='winterSun';
        const i=Math.max(0,Math.min(11,flockIndex)), t=time*(.83+.041*i)+(i*6.31+phase*.4);
        const beat=t%26,walking=beat>20&&beat<23;
        const feeding=mode==='forage'||winter&&!godwit&&beat<16;
        const resting=winter||mode==='roost'||mode==='shelter';
        // Stagger individuals across the slope, allowing room for each bird to turn.
        const layout=godwit
          ?[[0,0],[-1.52,.41],[-.86,-.37],[-.53,.83],[.71,.42],[1.37,-.28],[1.71,.76],[.24,-.84],[-1.08,.92]]
          :stint
            ?[[0,0],[-.85,-.25],[.92,.3],[-1.55,.15],[1.7,-.28],[-.2,.72],[.45,-.72],[1.1,.8]]
            :[[0,0],[-.72,-.16],[.57,.44],[1.12,-.37],[-1.31,.5],[.3,.8],[-.6,.9]];
        const [dx,dz]=layout[i]||[Math.cos(i*2.4)*2.1,Math.sin(i*2.4)*1.7];
        let u=home.x,v=home.z;
        u+=dx;v+=dz;
        const stride=T.MathUtils.smoothstep(beat,20,23)-T.MathUtils.smoothstep(beat,24,26);
        u+=stride*.12;
        model.position.set(u,ground(u,v)+(model.userData.baseLift||0),v);
        model.rotation.y=(resting?.78*Math.sin(i*2.72)+(i===2?2.45:0):baseYaw);
        let action=feeding?'inspect':mode;
        if(mode==='shelter')action='shelter';
        else if(winter&&!feeding)action=beat<11?'roost':beat<15?'preen':beat<20?'rest':beat<23?'inspect':'tuck';
        else if(mode==='tuck'&&beat>21)action='preen';
        model.userData.poseBird({time:t,moving:walking||beat>=24,distance:stride*.4,action});
        return;
      }
      if(stationary.has(mode)){
        const hiding=['shelter','hide','hibernate'].includes(mode)||(mode==='alert'&&!!model.userData.hideAlert);
        // Tucked-away animals sit at the shelter site the world picked, so the
        // cover geometry and the body always agree.
        const station=(hiding&&model.userData.hideHome)||(mode==='roost'&&model.userData.roostPerch)||home;
        model.position.copy(station);
        model.rotation.set(0,model.rotation.y,baseTilt);
        if(bird){
          const action=mode==='graze'?'inspect':(mode==='hide'||mode==='hibernate')?'shelter':mode;
          model.userData.poseBird({time:age+phase,moving:false,distance:0,action});
        }else{
          const breathe=Math.sin(age*(mode==='breed'?5:2)+phase);
          // Hibernation is slow, not frozen: a shallow breath and an occasional
          // head/ear twitch make the hidden animal feel alive.
          if(mode==='hibernate')model.morphTargetInfluences[0]=.022*Math.sin(age*1.25+phase)+.008*Math.sin(age*3.1+phase);
          else if(hiding)model.morphTargetInfluences[0]=.055*Math.sin(age*1.7+phase);
          else model.morphTargetInfluences[0]=item.shape==='hare'?.16*breathe+.72*Math.max(0,Math.sin(age*3.8+phase))**14:breathe*.13;
          const glance=model.userData.glance;
          if(glance!==undefined)model.morphTargetInfluences[glance]=hiding?.16*Math.sin(age*.85+phase):mode==='alert'?.3*Math.sin(age*1.1+phase):mode==='bask'?.12*Math.sin(age*.6+phase):0;
          model.rotation.z=baseTilt+(hiding?.02*Math.sin(age*1.45+phase):mode==='graze'?.09+.04*Math.sin(age*9):mode==='alert'?.055*Math.sin(age*1.7):0);
          if(model.userData.tailSway!==undefined)animateWeaselTail(model,age,phase,mode,false);
          else if(model.userData.glance===undefined&&!bird&&hiding)model.rotation.x=.012*Math.sin(age*1.1+phase);
        }
        return;
      }
      if(air){
        const perch=model.userData.nestPerch;
        if(mode==='nest'&&perch){
          const beat=age*.64+phase;
          const normal=model.userData.nestNormal;
          if(normal){
            // Hover on the outside of the house wall; never cross into the room.
            const tx=-normal.z, tz=normal.x;
            const side=Math.sin(beat)*.34, out=.10+.10*(.5+.5*Math.cos(beat*2));
            model.position.set(perch.x+tx*side+normal.x*out,
              perch.y+.12+Math.cos(beat*2)*.07,perch.z+tz*side+normal.z*out);
            model.rotation.y=Math.atan2(-(perch.z-model.position.z),perch.x-model.position.x);
          }else{
            model.position.set(perch.x+Math.sin(beat)*.45,perch.y+.12+Math.cos(beat*2)*.09,perch.z+.23+Math.cos(beat)*.31);
            model.rotation.y=Math.atan2(Math.sin(beat),Math.cos(beat));
          }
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
          if(clearPath){
            for(let attempt=0;attempt<9;attempt++){
              const free=clearPath(start,target)&&!partners?.some(p=>p!==model&&p.position.distanceTo(target)<.62);
              if(free)break;
              if(attempt===8){target.copy(start);break;}
              const a=angle+attempt*2.4,step=r*(1-attempt*.1);
              target.set(start.x+Math.cos(a)*step,start.y,start.z+Math.sin(a)*step);
            }
          }
          tempo=flying?Math.min(.7,2.9/Math.max(1,start.distanceTo(target))):(perch?1.08:.62)*(.82+Math.random()*.68);
          if(mode==='stalk')tempo*=.52;
          if(mode==='hunt')tempo*=1.21;
          launchYaw=model.rotation.y;
          if(hare){
            bounds=Math.max(1,Math.ceil(start.distanceTo(target)/.71));
            tempo=1/(bounds*.43);
          }
          progress=0;
          pause=hare?.32+Math.random()*1.1:(flying?4.2:.8)+Math.random()*2.4;
          activity=pickDifferent(actions,activity);
        }
      }
      progress=Math.min(1,progress+dt*tempo);
      const stride=progress*bounds,phaseHop=stride%1;
      const flight=T.MathUtils.clamp((phaseHop-.18)/.65,0,1);
      const t=hare?(Math.floor(stride)+flight)/bounds:progress*progress*(3-2*progress);
      model.position.lerpVectors(start,target,t);
      const curved=!perch&&!flying&&!air&&start.distanceToSquared(target)>.0009;
      if(curved)model.rotation.y=window.islandStepCurve(model.position,start,target,t,launchYaw);
      const moving=progress<1&&start.distanceToSquared(target)>.0009;
      walk+=Math.hypot(model.position.x-oldPosition.x,model.position.z-oldPosition.z);
      if(!perch)model.position.y=home.y+ground(model.position.x,model.position.z)-ground(home.x,home.z);
      if(!bird&&!hare&&!moving&&!perch)model.position.y+=.011*Math.pow(Math.max(0,Math.sin(age*2.25+phase)),8);
      if(hare&&moving){
        const arc=4*flight*(1-flight);
        model.position.y+=arc*Math.min(.19,start.distanceTo(target)/bounds*.29);
        model.morphTargetInfluences[1]=arc;
        model.morphTargetInfluences[2]=phaseHop<.18?Math.sin(Math.PI*phaseHop/.18):
          phaseHop>.83?.82*Math.sin(Math.PI*(phaseHop-.83)/.17):0;
      }else if(hop&&moving)model.position.y+=Math.sin(Math.PI*progress)**2*(perch?.08:.18);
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
      if(!curved&&moving)model.rotation.y+=turn*Math.min(1,dt*7);
      if(bird){
        const varied=['look','preen','stretch','shake'].includes(activity);
        let action=mode==='court'?(varied?activity:'call'):mode==='forage'&&!moving&&!varied?'peck':mode==='nest'?(varied?activity:'inspect'):activity;
        if(surface==='trunk'&&['peck','climb','forage'].includes(mode))action='peck';
        else if(surface==='branch'&&mode==='climb')action='peck';
        model.userData.poseBird({time:age+phase,moving,distance:walk,action,attention:attention??undefined,flying:flying&&moving});
      }else{
        const breath=Math.sin(age*3+phase);
        model.morphTargetInfluences[0]=moving?Math.sin(walk*30):mode==='forage'?.55+.42*Math.sin(age*8):breath*.22;
        const glance=model.userData.glance;
        if(hare){
          model.morphTargetInfluences[0]=.07*breath;
          model.rotation.z=baseTilt+(moving?.095*Math.sin(2*Math.PI*flight):.01*breath);
          if(glance!==undefined)model.morphTargetInfluences[glance]=moving?0:.32*Math.sin(age*1.15+phase);
          return;
        }
        if(glance!==undefined){
          let look=0;
          if(!moving){
            if(mode==='alert')look=.35*Math.sin(age*1.1+phase);
            else if(activity==='look')look=.68*Math.sin(age*.9+phase*1.3);
            else if(activity==='inspect')look=.28*Math.sin(age*1.6+phase);
            else if(activity==='sniff'||mode==='forage')look=.22*Math.sin(age*2.2+phase*.8);
          }
          model.morphTargetInfluences[glance]=look;
        }
        animateWeaselTail(model,age,phase,mode,moving);
        model.rotation.z=baseTilt+(moving?.13*Math.sin(walk*24):
          activity==='scratch'?.035*Math.sin(age*23)+.018*Math.sin(age*7):
          activity==='shake'?.03*Math.sin(age*19):
          activity==='look'?.015*Math.sin(age*2.4):
          mode==='forage'||activity==='sniff'?.082*Math.sin(age*13):.034*breath);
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


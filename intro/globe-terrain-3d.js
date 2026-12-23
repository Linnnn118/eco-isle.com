(() => {
  const T=window.THREE;
  const R=100;
  const unit=(lon,lat)=>{
    const a=lon*Math.PI/180,b=lat*Math.PI/180;
    return new T.Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
  };
  const referenceBands=Object.fromEntries(Object.entries(window.GlobeReferencePalette).map(([name,bands])=>[
    name,bands.map(band=>band.length>1?d3.interpolateRgbBasis(band):()=>band[0])
  ]));
  const paletteCache=new Map();
  function referenceColor(name,tone,patch) {
    const bands=referenceBands[name];
    const zone=Math.round(T.MathUtils.clamp(patch,0,1)*44);
    const value=Math.round(T.MathUtils.clamp(tone,0,1)*44);
    if(!paletteCache.has(name))paletteCache.set(name,new Map());
    const cache=paletteCache.get(name),key=value*45+zone;
    if(!cache.has(key)){
      const position=value/22,low=Math.min(1,Math.floor(position));
      cache.set(key,new T.Color(bands[low](zone/44))
        .lerp(new T.Color(bands[low+1](zone/44)),position-low));
    }
    return cache.get(key).clone();
  }
  const material=(name,color,roughness=.94)=>painted(new T.MeshStandardMaterial({
    name,color,roughness:Math.max(.9,roughness),metalness:0
  }),.22,3.1,.36);
  function painted(finish,amount,frequency) {
    finish.roughness=Math.max(.9,finish.roughness);
    finish.metalness=0;
    finish.onBeforeCompile=shader=>{
      shader.uniforms.paintAmount={value:amount};
      shader.uniforms.paintFrequency={value:frequency};
      shader.vertexShader=`varying vec3 paintPosition,paintNormal;
        `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          paintPosition=position;
          paintNormal=normal;
        `);
      shader.fragmentShader=`varying vec3 paintPosition,paintNormal;
        uniform float paintAmount,paintFrequency;
        `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          vec3 p=paintPosition*paintFrequency;
          vec3 warp=vec3(sin(dot(p,vec3(.91,1.31,-.49))),sin(dot(p,vec3(-.39,.80,1.14))),
            sin(dot(p,vec3(1.48,-.32,.77))));
          vec3 q=p+warp*.56;
          float marks=sin(dot(q,vec3(1.51,-.67,.82)))*sin(dot(q,vec3(.61,1.73,-.87)));
          float small=sin(dot(q,vec3(4.81,6.39,.74)))*sin(dot(q,vec3(-5.24,1.77,4.19)));
          float pigmentMask=smoothstep(.05,.84,.5+.5*warp.y*warp.z);
          diffuseColor.rgb*=1.+(marks*.115+small*.05)*pigmentMask*paintAmount;
        `);
    };
    return finish;
  }
  function hash(x,y) {
    const n=Math.sin(x*127.1+y*311.7)*43758.5453;
    return n-Math.floor(n);
  }
  function noise(x,y) {
    const a=Math.floor(x),b=Math.floor(y), tx=x-a,ty=y-b;
    const u=tx*tx*(3-2*tx),v=ty*ty*(3-2*ty);
    return T.MathUtils.lerp(T.MathUtils.lerp(hash(a,b),hash(a+1,b),u),
      T.MathUtils.lerp(hash(a,b+1),hash(a+1,b+1),u),v);
  }
  function relief(lon,lat) {
    const bump=(x,y,w,h)=>Math.exp(-((lon-x)**2/w**2+(lat-y)**2/h**2));
    const drift=(noise(lon*.21+7,lat*.31)-.5)*3.2;
    const tibet=bump(87,33+drift,17,6.6)*(.70+.44*noise(lon*.62,lat*.74));
    const folded=bump(104,31,16,10)*(.19+.31*noise(lon*.57,lat*.96));
    const foothills=bump(120,27,7.7,7.5)*(.24+.16*noise(lon*.79,lat*.57));
    const japaneseRidges=bump(131,32.7,1.4,1.5)*.16+bump(133.3,33.76,2.4,.72)*.17+
      bump(137.3,36.02,3.1,1.25)*.26+bump(140.5,39,1.22,2.6)*.22;
    const islands=(bump(139,37,6,9)+bump(124,12,7,10)+bump(114,-5,13,6))*.15+japaneseRidges;
    const detail=.11*noise(lon*1.69+drift,lat*1.73)+.08*noise(lon*.79,lat*.93);
    return tibet*1.32+folded*1.4+foothills*1.18+islands*1.25+detail;
  }
  function terracedRelief(lon,lat) {
    const height=relief(lon,lat), level=height*10;
    const lower=Math.floor(level), ramp=T.MathUtils.smoothstep(level-lower,.21,.79);
    return T.MathUtils.lerp(height,(lower+ramp)*.1,.38);
  }
  const elevation=(lon,lat)=>1.59+terracedRelief(lon,lat)*3.20;
  const distance=(a,b)=>Math.hypot((a.x-b.x)*Math.cos((a.y+b.y)*Math.PI/360),a.y-b.y);
  function ringPoints(coords) {
    const points=[];
    for(const [x,y] of coords.slice(0,-1)) {
      const point=new T.Vector2(x,y), previous=points[points.length-1];
      if(!previous || distance(previous,point)>(x>107&&x<144&&y>16&&y<47?.115:.32)) points.push(point);
    }
    return points;
  }
  function buffer(points,colors) {
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const uv=[];
    for(let i=0;i<points.length;i+=3) {
      const x=points[i],y=points[i+1],z=points[i+2];
      const radius=Math.hypot(x,y,z)||1;
      uv.push(.5+Math.atan2(x,z)/(2*Math.PI),.5+Math.asin(y/radius)/Math.PI);
    }
    shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(colors) shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    shape.computeVertexNormals();
    return shape;
  }
  function eastAsianShallows() {
    const width=440,height=280,work=document.createElement('canvas');
    work.width=width;work.height=height;
    const ink=work.getContext('2d',{willReadFrequently:true});
    const scale=10;
    const geo=d3.geoEquirectangular().scale(scale*180/Math.PI)
      .translate([-103*scale,47*scale]).clipExtent([[0,0],[width,height]]);
    ink.beginPath();
    d3.geoPath(geo,ink)({type:'GeometryCollection',geometries:window.globeCoastlines});
    ink.fill();
    const mask=ink.getImageData(0,0,width,height).data;
    const distance=new Float32Array(width*height);
    for(let i=0;i<distance.length;i++)distance[i]=mask[i*4+3]>112?0:1000;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=y*width+x;
      if(x) distance[i]=Math.min(distance[i],distance[i-1]+1);
      if(y) distance[i]=Math.min(distance[i],distance[i-width]+1);
      if(x&&y) distance[i]=Math.min(distance[i],distance[i-width-1]+1.415);
      if(x<width-1&&y) distance[i]=Math.min(distance[i],distance[i-width+1]+1.415);
    }
    for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){
      const i=y*width+x;
      if(x<width-1)distance[i]=Math.min(distance[i],distance[i+1]+1);
      if(y<height-1)distance[i]=Math.min(distance[i],distance[i+width]+1);
      if(x<width-1&&y<height-1)distance[i]=Math.min(distance[i],distance[i+width+1]+1.415);
      if(x&&y<height-1)distance[i]=Math.min(distance[i],distance[i+width-1]+1.415);
    }
    return (lon,lat)=>{
      const x=Math.floor((lon-103)*scale),y=Math.floor((47-lat)*scale);
      if(x<0||x>=width||y<0||y>=height)return 0;
      return 1-T.MathUtils.smoothstep(distance[y*width+x],.55,23.33);
    };
  }
  function terrain(root) {
    const basis=new T.Group();
    basis.name='01 · Terrain / stepped radial extrusion';
    root.add(basis);
    const seaMesh=new T.IcosahedronGeometry(R,23);
    const seaColors=[],nearSeaColors=[];
    const pos=seaMesh.attributes.position,coastDistance=eastAsianShallows(),seaPoint=new T.Vector3();
    const seaInk=['#589890','#9acec8','#c5e6ec'].map(hex=>new T.Color(hex));
    const freshLand=['#8ab663','#d4e6a1','#f6e9cb'].map(hex=>new T.Color(hex));
    const brokenPigment=['#ecdda7','#e2d9ae','#aecc74','#84ae58','#659447','#48783d'].map(hex=>new T.Color(hex));
    const deepForest=new T.Color('#396b38');
    for(let i=0;i<pos.count;i++){
      const p=seaPoint.fromBufferAttribute(pos,i).normalize();
      const lon=Math.atan2(p.x,p.z)*180/Math.PI,lat=Math.asin(p.y)*180/Math.PI;
      const coastalRegion=Math.exp(-((lon-129)**2/1600+(lat-30)**2/690));
      const mottling=.24+noise(lon*.21,lat*.23)*.38+
        noise(lon*.87,lat*.91)*.20+noise(lon*1.96,lat*2.31)*.13;
      const westLight=Math.exp(-((lon-72)**2/1020+(lat-12)**2/1350));
      const northLight=T.MathUtils.smoothstep(lat,-43,-1);
      const patch=noise(lon*.14+6.3,lat*.19-8.2);
      const tint=referenceColor('deepWater',mottling,patch)
        .lerp(referenceColor('eastWater',mottling,patch),northLight)
        .lerp(referenceColor('westWater',mottling,patch),westLight*.91);
      const seaLight=T.MathUtils.smoothstep(mottling+westLight*.16,.32,.86);
      tint.lerp(seaInk[0],.35).lerp(seaInk[1],seaLight*.54).lerp(seaInk[2],westLight*.54);
      const shallowBelt=coastDistance(lon,lat)*.88;
      tint.lerp(seaInk[2],shallowBelt*.47);
      const nearWater=referenceColor('offshore',mottling,patch)
        .lerp(referenceColor('shallows',mottling,patch),shallowBelt);
      const nearTint=tint.clone().lerp(nearWater,coastalRegion*.98);
      seaColors.push(tint.r,tint.g,tint.b);
      nearSeaColors.push(nearTint.r,nearTint.g,nearTint.b);
    }
    for(const colors of [seaColors,nearSeaColors])for(let i=0;i<colors.length;i+=9){
      const shift=.93+.17*hash(i*.17,13.5);
      for(let c=0;c<3;c++){
        const tone=(colors[i+c]+colors[i+c+3]+colors[i+c+6])/3*shift;
        for(let k=0;k<3;k++)colors[i+c+3*k]=T.MathUtils.lerp(colors[i+c+3*k],tone,.77);
      }
    }
    seaMesh.setAttribute('color',new T.Float32BufferAttribute(seaColors,3));
    seaMesh.setAttribute('coastalColor',new T.Float32BufferAttribute(nearSeaColors,3));
    const oceanSurface=painted(new T.MeshStandardMaterial({name:'Ocean · layered turquoise pigment',vertexColors:true,
      roughness:.94}),.30,.42,.36);
    const coastalMix={value:0};
    const oceanPaint=oceanSurface.onBeforeCompile;
    oceanSurface.onBeforeCompile=shader=>{
      oceanPaint(shader);
      shader.uniforms.coastalMix=coastalMix;
      shader.vertexShader=`attribute vec3 coastalColor; varying vec3 coastColor;
        `+shader.vertexShader.replace('#include <color_vertex>',
          '#include <color_vertex>\n coastColor=coastalColor;');
      shader.fragmentShader=`uniform float coastalMix; varying vec3 coastColor;
        `+shader.fragmentShader.replace('#include <color_fragment>',
          '#include <color_fragment>\n diffuseColor.rgb=max(vec3(0.),diffuseColor.rgb+(coastColor-vColor.rgb)*coastalMix);');
    };
    basis.userData.setCoastalLight=mix=>{coastalMix.value=mix;};
    const ocean=new T.Mesh(seaMesh,oceanSurface);
    ocean.name='Ocean';ocean.receiveShadow=false;basis.add(ocean);
    const cap=painted(new T.MeshStandardMaterial({name:'Land cap · blended ochre and green',vertexColors:true,
      roughness:.96,side:T.DoubleSide}),.64,.38,.43);
    const washPaint=cap.onBeforeCompile;
    cap.onBeforeCompile=shader=>{
      washPaint(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 stain=paintPosition*3.1;
        stain+=sin(stain.yzx*1.7)*.48;
        float wash=sin(dot(stain,vec3(.91,1.44,-.37)))*sin(dot(stain,vec3(-.53,.72,1.39)));
        float fleck=sin(dot(stain,vec3(2.7,-1.9,3.4)))*sin(dot(stain,vec3(3.7,2.2,-.83)));
        float brush=wash+fleck*.31;
        vec3 tint=mix(vec3(.81,.94,.76),vec3(1.23,1.12,.93),smoothstep(-.40,.37,brush));
        diffuseColor.rgb*=tint;
      `);
    };
    const terraces=[
      material('Basal terrace · warm umber','#7a5f21'),
      material('Lower terrace · baked ochre','#997336'),
      material('Upper terrace · pale sand','#be995c'),
      material('Upper lip · cream relief','#c3c17f')
    ];
    const coastlineBuffers=()=>({top:[],pigment:[],steps:terraces.map(()=>[]),stepPigment:terraces.map(()=>[])});
    const mainland=coastlineBuffers(),outlying=coastlineBuffers();
    function triangle(a,b,c,output,depth=0) {
      const v=[a,b,c];
      const edges=v.map((p,i)=>distance(p,v[(i+1)%3]));
      const max=Math.max(...edges);
      const centerLon=(a.x+b.x+c.x)/3,centerLat=(a.y+b.y+c.y)/3;
      const splits=edges.map((size,i)=>{
        const p=v[i],q=v[(i+1)%3],mx=(p.x+q.x)*.5,my=(p.y+q.y)*.5;
        const delta=((mx-121)/12)**2+((my-31)/9)**2;
        const limit=delta<1 ? .32 : delta<2 ? .58 : mx>69&&mx<142&&my>12&&my<57 ? .95 : 3.8;
        return size>limit?size:0;
      });
      const longest=Math.max(...splits);
      if(longest&&depth<22) {
        const i=splits.indexOf(longest),p=v[i],q=v[(i+1)%3],r=v[(i+2)%3];
        const mid=p.clone().lerp(q,.5);
        triangle(p,mid,r,output,depth+1);triangle(mid,q,r,output,depth+1);
        return;
      }
      const facet=hash(centerLon*19.8,centerLat*23.7);
      const corners=[a,b,c].map(({x:lon,y:lat})=>{
        const high=terracedRelief(lon,lat);
        const local=Math.exp(-((lon-119)**2/285+(lat-31)**2/205));
        const wash=.10+high*.58+noise(lon*.32,lat*.34)*.25+
          noise(lon*.98,lat*1.21)*.19+noise(lon*2.64,lat*2.47)*.17;
        const crest=T.MathUtils.smoothstep(high*10-Math.floor(high*10),.27,.67)*.032;
        const tibetanLight=Math.exp(-((lon-87)**2/260+(lat-32)**2/32))*.13;
        const value=Math.max(.04,Math.min(.97,wash+tibetanLight+crest));
        const upland=T.MathUtils.smoothstep(high,.19,.81);
        const province=noise(lon*.098+2.76,lat*.16+15.8);
        const color=referenceColor('hills',value,.12+province*.51+upland*.34)
          .lerp(referenceColor('grass',value,province),local*.96);
        const highPlateau=Math.exp(-((lon-87)**2/240+(lat-33)**2/50));
        const brush=noise(lon*.52+2,lat*.62-2);
        color.lerp(freshLand[0],.30)
          .lerp(freshLand[1],T.MathUtils.smoothstep(brush,.30,.78)*.47)
          .lerp(freshLand[2],Math.max(highPlateau*.79, upland*.39));
        const eastGreen=Math.exp(-((lon-116)**2/112+(lat-24)**2/90));
        const southernGreen=Math.exp(-((lon-105)**2/110+(lat-9)**2/105));
        const forest=Math.max(eastGreen,southernGreen)*T.MathUtils.smoothstep(brush,.23,.74);
        color.lerp(deepForest,forest*.62);
        return {vector:unit(lon,lat).multiplyScalar(R+elevation(lon,lat)),color};
      });
      const [va,vb,vc]=corners.map(corner=>corner.vector);
      if(vb.clone().sub(va).cross(vc.clone().sub(va)).dot(va)<0) [corners[0],corners[1]]=[corners[1],corners[0]];
      const tint=corners[0].color.clone().lerp(corners[1].color,.5).lerp(corners[2].color,1/3);
      tint.lerp(freshLand[facet>.82?2:1],facet*.29).multiplyScalar(.945+facet*.11);
      // A small radial apex gives each patch solid geometry without separating shared edges.
      const weights=[.20+facet*.26,.21+hash(centerLat*13.7,centerLon*17.3)*.22];
      const peak=corners[0].vector.clone().multiplyScalar(weights[0])
        .addScaledVector(corners[1].vector,weights[1])
        .addScaledVector(corners[2].vector,1-weights[0]-weights[1]);
      const width=vb.clone().sub(va).cross(vc.clone().sub(va)).length()/Math.max(.01,va.distanceTo(vb),vb.distanceTo(vc),vc.distanceTo(va));
      peak.addScaledVector(peak.clone().normalize(),Math.min(width*.33,.26)*(.12+facet*.86));
      const patchScale=noise(centerLon*1.28,centerLat*1.37)*.48+.52*facet;
      for(let i=0;i<3;i++){
        const slender=T.MathUtils.smoothstep(width/Math.max(.001,max*1.75),.05,.38);
        const vertexTint=corners[i].color.clone().lerp(corners[(i+1)%3].color,.5);
        const seed=hash(centerLon*31.4+i*3.17,centerLat*23.1-i*7.13);
        const patchIndex=Math.min(5,Math.floor((patchScale*.30+seed*.70)*6.2));
        const strength=slender*(.38+seed*.19);
        const pigment=vertexTint.lerp(tint,slender).lerp(brokenPigment[patchIndex],strength)
          .multiplyScalar(1+(i-1)*.024*slender);
        for(const v of [corners[i].vector,corners[(i+1)%3].vector,peak]){
          output.top.push(v.x,v.y,v.z);
          output.pigment.push(pigment.r,pigment.g,pigment.b);
        }
      }
    }

    for(const polygon of window.globeCoastlines) {
      const contours=polygon.coordinates.map(ringPoints).filter(ring=>ring.length>2);
      if(!contours.length)continue;
      const [outer,...holes]=contours;
      if(Math.max(...outer.map(p=>p.y)) < -83) continue;
      const isIsland=outer.every(p=>p.x>=126.3&&p.x<=147&&p.y>=23&&p.y<=46.55);
      const output=isIsland?outlying:mainland;
      const extent=Math.min(
        Math.max(...outer.map(p=>p.x))-Math.min(...outer.map(p=>p.x)),
        Math.max(...outer.map(p=>p.y))-Math.min(...outer.map(p=>p.y))
      );
      // Keep narrow straits and small satellite islands open under the terraced lips.
      const shelfScale=isIsland?T.MathUtils.clamp(extent*.36,.10,.65):1;
      const vertices=outer.concat(...holes);
      for(const [a,b,c] of T.ShapeUtils.triangulateShape(outer,holes)) triangle(vertices[a],vertices[b],vertices[c],output);
      for(const ring of contours) for(let i=0;i<ring.length;i++) {
        const a=ring[i],b=ring[(i+1)%ring.length];
        const closeToCamera=a.x>102&&a.x<145&&a.y>16&&a.y<45;
        const prev=ring[(i+ring.length-1)%ring.length],nextPoint=ring[(i+2)%ring.length];
        const offsetNormal=(from,to)=>{
          const d=to.clone().sub(from).normalize();
          return new T.Vector2(-d.y,d.x);
        };
        const edge=offsetNormal(a,b);
        const normalA=offsetNormal(prev,a).add(edge).normalize();
        const normalB=offsetNormal(b,nextPoint).add(edge).normalize();
        const n=Math.max(1,Math.ceil(distance(a,b)/(closeToCamera?.66:1.3)));
        for(let j=0;j<n;j++) {
          const a0=a.clone().lerp(b,j/n),b0=a.clone().lerp(b,(j+1)/n);
          const offsets=[normalA.clone().lerp(normalB,j/n),normalA.clone().lerp(normalB,(j+1)/n)];
          const fractions=[.045,.31,.62,.90,1], widths=[.32,.235,.131,.047,0].map(w=>w*shelfScale);
          const heights=[elevation(a0.x,a0.y),elevation(b0.x,b0.y)];
          const layer=(p,index,height,width)=>{
            const intensity=Math.sin(Math.PI*height);
            const crag=(noise(p.x*3.71+height*8.2,p.y*4.26-height*5.3)-.5)*.21*intensity;
            const seam=(noise(p.x*7.1+height*12,p.y*6.3)-.5)*.085*intensity;
            const q=p.clone().addScaledVector(offsets[index],width+crag*shelfScale);
            return unit(q.x,q.y).multiplyScalar(R+heights[index]*height+seam);
          };
          const join=(band,p,q,r,s,upper)=>{
            const shade=band<2?'cliffShade':'cliffLip';
            const sample=point=>referenceColor(shade,.22+band*.16+upper*.38,
              noise(point.x*.50+band*.37,point.y*.67));
            const toneA=sample(a0),toneB=sample(b0);
            const vertices=output.steps[band],colors=output.stepPigment[band];
            for(const [v,tone] of [[p,toneA],[q,toneB],[r,toneB],[p,toneA],[r,toneB],[s,toneA]]) {
              vertices.push(v.x,v.y,v.z);colors.push(tone.r,tone.g,tone.b);
            }
          };
          for(let k=0;k<terraces.length;k++) {
            const low=fractions[k],high=fractions[k+1];
            const width=widths[k],next=widths[k+1];
            const stepHeight=high-(high-low)*.16;
            const subdivisions=1;
            let pa=layer(a0,0,low,width),pb=layer(b0,1,low,width);
            for(let step=1;step<=subdivisions;step++){
              const fraction=step/subdivisions;
              const height=T.MathUtils.lerp(low,stepHeight,fraction);
              const bulge=Math.sin(fraction*Math.PI)*.035;
              const u=layer(a0,0,height,width+bulge),v=layer(b0,1,height,width+bulge);
              join(k,pa,pb,v,u,0);
              pa=u;pb=v;
            }
            const aLip=layer(a0,0,high,next), bLip=layer(b0,1,high,next);
            join(k,pa,pb,bLip,aLip,.24);
          }
        }
      }
    }
    const islands=new T.Group();
    islands.name='East Asian offshore islands / geographic contours';
    basis.add(islands);
    basis.userData.originalIslands=islands;
    const buildCoast=(host,output)=>{
    const topGeometry=buffer(output.top,output.pigment);
    const positions=topGeometry.attributes.position,normals=topGeometry.attributes.normal;
    const radial=new T.Vector3(),normal=new T.Vector3(),face=new T.Vector3();
    for(let i=0;i<positions.count;i+=3){
      radial.fromBufferAttribute(positions,i).add(normal.fromBufferAttribute(positions,i+1))
        .add(normal.fromBufferAttribute(positions,i+2)).normalize();
      face.fromBufferAttribute(normals,i);
      if(face.dot(radial)<0)face.negate();
      face.lerp(radial,.79).normalize();
      for(let k=0;k<3;k++)normals.setXYZ(i+k,face.x,face.y,face.z);
    }
    const top=new T.Mesh(topGeometry,cap);
    top.name='Land relief / top';top.castShadow=false;top.receiveShadow=false;host.add(top);
    output.steps.forEach((points,i)=>{
      terraces[i].side=T.DoubleSide;
      terraces[i].vertexColors=true;
      terraces[i].color.set('#ffffff');
      const step=new T.Mesh(buffer(points,output.stepPigment[i]),terraces[i]);
      step.name='Land relief / terrace '+(i+1);
      step.castShadow=false;step.receiveShadow=false;host.add(step);
    });
    };
    buildCoast(basis,mainland);
    buildCoast(islands,outlying);
    const waypoints=[[106.6,29.56],[108.4,30.78],[110.38,30.98],[111.31,30.68],[112.21,30.34],
      [113.12,29.47],[114.30,30.57],[115.21,30.45],[116.0,29.73],[116.98,30.52],[117.88,30.94],
      [118.78,32.08],[119.45,32.23],[120.30,31.98],[121.28,31.54],[121.63,31.32]];
    const curve=new T.CatmullRomCurve3(waypoints.map(([lon,lat])=>new T.Vector3(lon,lat,0)));
    const river=[];
    let previous=null;
    for(let i=0;i<=184;i++) {
      const t=i/184,p=curve.getPoint(t),direction=curve.getTangent(t);
      const half=.018+.031*t*t;
      const sides=[-1,1].map(side=>{
        const lon=p.x-direction.y*half*side,lat=p.y+direction.x*half*side;
        return unit(lon,lat).multiplyScalar(R+elevation(lon,lat)+.07);
      });
      if(previous)for(const v of [previous[0],previous[1],sides[0],previous[1],sides[1],sides[0]])
        river.push(v.x,v.y,v.z);
      previous=sides;
    }
    const riverPaint=material('Yangtze · fine turquoise stroke','#65aeb6');
    riverPaint.side=T.DoubleSide;
    const channel=new T.Mesh(buffer(river),riverPaint);
    channel.name='Yangtze River / surface ribbon';channel.receiveShadow=true;basis.add(channel);
    return basis;
  }
  function tangent(object,lon,lat,altitude) {
    const normal=unit(lon,lat), east=new T.Vector3(Math.cos(lon*Math.PI/180),0,-Math.sin(lon*Math.PI/180));
    const south=east.clone().cross(normal);
    object.position.copy(normal).multiplyScalar(R+altitude);
    object.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(east,normal,south));
    return object;
  }
  window.GlobeTerrain={R,unit,material,painted,referenceColor,terrain,tangent,elevation,noise};
})();

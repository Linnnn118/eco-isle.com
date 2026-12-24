window.IslandRig=(()=>{
  const T=THREE;
  // The scanned head reads too wide and vertically flat. Reshape the portrait
  // mesh in bind space, and reuse the same scale for the procedural hair/hats.
  // The boy's scan is a little wider than the girl's, so he gets a slightly
  // stronger squeeze instead of the same one.
  const HEAD_SCALE_X=.88,HEAD_SCALE_X_BOY=.82,HEAD_SCALE_Y=1.12,HEAD_PIVOT_Y=24,HEAD_CENTER_X=.6;
  // Paint in bind space so patterns travel with the skinned surface.
  // Relax the scanned surface once, before skinning. Use smaller steps on
  // the silhouette and let the old recessed mouth close into the cheek plane.
  function finishSurface(geo,portrait,girl){
    const headX=girl?HEAD_SCALE_X:HEAD_SCALE_X_BOY;
    const pos=geo.attributes.position,src=pos.array,idx=geo.index.array;
    const links=Array.from({length:pos.count},()=>[]);
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      links[a].push(b,c);links[b].push(c,a);links[c].push(a,b);
    }
    const smooth=T.MathUtils.smoothstep,mask=new Float32Array(pos.count);
    const mouth=girl?24.97:22.31;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)-.87,y=pos.getY(i)-mouth,z=pos.getZ(i);
      if(portrait&&z>5)mask[i]=1-smooth(Math.hypot(x/4.15,y/2.63),.68,1.16);
    }
    function relax(array,amount,local=false){
      const copy=array.slice();
      for(let i=0;i<links.length;i++){
        const f=local?amount*mask[i]:amount,nn=links[i];
        if(!f||!nn.length)continue;
        for(let k=0;k<3;k++){
          let avg=0;
          for(const j of nn)avg+=copy[3*j+k];
          const key=3*i+k;array[key]+=f*(avg/nn.length-copy[key]);
        }
      }
    }
    for(let i=0;i<3;i++){relax(src,.44);relax(src,-.29)}
    if(portrait){
      for(let i=0;i<24;i++)relax(src,.53,true);
      for(let i=0;i<pos.count;i++){
        if(!mask[i])continue;
        const x=pos.getX(i)-.87,y=pos.getY(i)-mouth;
        const surface=(girl?9.16:8.63)+.24*y-.044*x*x-.038*y*y;
        src[i*3+2]+=mask[i]*(surface-pos.getZ(i));
      }
      for(let i=0;i<4;i++)relax(src,.42,true);
      for(let i=0;i<pos.count;i++){
        const x=src[3*i],y=src[3*i+1];
        src[3*i]=HEAD_CENTER_X+(x-HEAD_CENTER_X)*headX;
        src[3*i+1]=HEAD_PIVOT_Y+(y-HEAD_PIVOT_Y)*HEAD_SCALE_Y;
      }
    }
    pos.needsUpdate=true;geo.computeVertexNormals();
    const normals=geo.attributes.normal.array;
    relax(normals,.34);if(portrait)relax(normals,.6,true);
    geo.normalizeNormals();
  }
  const paint=headX=>`
    vec3 p=bindP;
    if(part==5){
      p.x=${HEAD_CENTER_X.toFixed(4)}+(bindP.x-${HEAD_CENTER_X.toFixed(4)})/${headX.toFixed(4)};
      p.y=${HEAD_PIVOT_Y.toFixed(4)}+(bindP.y-${HEAD_PIVOT_Y.toFixed(4)})/${HEAD_SCALE_Y.toFixed(4)};
    }
    float x=p.x-.6,y=p.y,z=p.z,a=abs(x);
    vec3 skin=vec3(1.,.605,.359),cream=vec3(1.,.88,.63),ink=vec3(.041,.016,.012);
    vec3 hair=girl?vec3(.185,.061,.026):vec3(.054,.026,.019);
    vec3 col=cloth;
    float aa=clamp(fwidth(y)*.76,.075,.64);
    if((part==2||part==3)&&y<(girl?-6.42:-9.78))discard;
    if((part==6||part==7)&&y< -10.)discard;
    if(part<2){
      if(skirt && (y> -38.2||(knit&&y< -40.2)))discard;

      if(girl&&vest)col=vec3(.18,.255,.158);
      float side=part==0?-1.:1.;
      float lateral=x-side*4.81;
      float hem=girl?-37.34+.07*z:-23.7-.044*z+.09*lateral*side;
      float cuff=girl?hem:-36.61-.058*z;
      float boot=(girl?-41.82:-42.16)+.085*z-.047*lateral*side;
      float sole=-49.83+.045*max(0.,z-5.);
      if(!girl)col=mix(skin,vec3(.038,.066,.102),smoothstep(hem-aa,hem+aa,y));
      if(skirt)col=skin;
      float rib=cos(atan(lateral,z+1.6)*21.)*(1.-smoothstep(.12,.53,aa));
      vec3 sock=cream*(.93+.055*rib-.08*exp(-abs(y-cuff+.79)*5.));
      col=mix(sock,col,smoothstep(cuff-aa,cuff+aa,y));
      vec3 leatherBoot=mix(vec3(.084,.042,.027),vec3(.294,.124,.063),smoothstep(sole-aa,sole+aa,y));
      leatherBoot*=1.-.21*exp(-abs(boot-.61-y)*4.);
      col=mix(leatherBoot,col,smoothstep(boot-aa,boot+aa,y));
      col*=1.-.12*exp(-abs(hem-y)*3.-(skirt?12.:0.));
    }else if(part!=5){
      if(girl&&(part!=4||y>7.3))col=cream;
      float pack=smoothstep(7.92,8.26,-z)*(girl?1.:1.-smoothstep(11.,12.7,y));
      if(part==4&&!girl)pack=1.;
      if(girl&&part==4)col=mix(col,leather*.72,(1.-smoothstep(0.,.36,abs(-z-8.08)))*.9);
      col=mix(col,leather,pack);
      if(girl&&part==4&&z>2.){
        float bib=max(1.-smoothstep(8.9-aa,8.9+aa,y),1.-smoothstep(.72,.99,abs(a-5.1-.12*(y-9.))));
        col=mix(col,cloth,bib);
        if(!knit&&!vest){
          // Rounded patch pocket, stitched edge and leaf embroidery.
          vec2 pocketQ=abs(vec2(x,y-4.95))-vec2(2.66,1.64);
          float pocketDist=length(max(pocketQ,vec2(0.)))+min(max(pocketQ.x,pocketQ.y),0.)-.56;
          float pocketAA=clamp(aa,.08,.32);
          col*=1.-.22*exp(-abs(pocketDist-.12)*3.);
          col=mix(col,cloth*1.14,1.-smoothstep(-pocketAA,pocketAA,pocketDist));
          float stitches=(1.-smoothstep(.04,.12+pocketAA,abs(pocketDist+.32)))*smoothstep(-.3,.1,sin((x+y)*9.));
          col=mix(col,cream,stitches*.55);
          vec2 badge=vec2(x-1.55,y-5.48);
          col=mix(col,cream,1.-smoothstep(.86,.86+pocketAA,length(badge)));
          vec2 sprout=vec2(abs(badge.x)-.27,badge.y);
          if(length(vec2((sprout.x-.54*sprout.y)*2.4,sprout.y))<.48)col=vec3(.22,.31,.11);
          float stud=length(vec2(a-5.,y-8.58));
          col=mix(col,vec3(.82,.49,.14)*(1.+.22*(y-8.58)),1.-smoothstep(.43,.43+pocketAA,stud));
        }
      }
      if(!girl&&abs(x)<.29&&z>6.&&y<13.)col=leather;
      if((part==2||part==3)&&y<(girl?-5.9:-10.1))col=skin;
      if(vest){
        if(part==2||part==3)col=cream;
        if(part==4&&girl||part==6||part==7){
          if(y>13. || y>7.+abs(x)*1.12)col=cream;
          else if(z>4. && y> -4.){
            col=cloth;
            if(abs(x)<.19 || abs(y-3.)<.13&&a>2.&&a<5.3)col*=.56;
            if(length(vec2(x-.5,mod(y+1.,3.2)-1.6))<.39)col=vec3(.84,.52,.14);
          }
        }
      }
      if(!girl&&y>11.&&z>0.)col=mix(col,skin,smoothstep(11.9,12.7,y-a*1.58)*(1.-smoothstep(4.6,5.6,z)));
    }else{
      float sweep=atan(x,-z+.001)+.044*sin(y*.42+x*.08)+.012*sin(y*.86);
      float strand=sweep*126.+1.3*sin(sweep*23.+y*.16);
      float glint=(1.-smoothstep(.65,3.,fwidth(strand)))*sin(strand);
      hair*=1.+.145*cos(sweep*28.)+.22*glint;
      hair+=vec3(.037,.019,.009)*exp(-.23*(y-26.+sin(sweep*4.))*(y-26.+sin(sweep*4.)))*(.7+.3*glint);
      col=hair;
      float fringe=.19*sin(x*4.7)+.13*sin(x*7.8);
      float brow=(girl?34.15:31.4)+.08*x-.041*x*x;
      brow+=fringe; brow-=girl?1.4*exp(-pow(abs(a-7.)*.48,2.)):.63*cos(x*1.22)+.16*sin(2.5*x);
      if(z>1.&&y>18.)col=mix(hair,skin,(1.-smoothstep(brow-aa,brow+aa,y))*(1.-smoothstep(8.52,9.18,a)));
      if(a<5.6&&y<21.&&z> -3.)col=skin;
      if(z>4.&&y<brow){
        float cx=girl?.18:.34;
        vec2 q=vec2(abs(x-cx)-(girl?4.65:4.53),y-(girl?30.05:27.66)-.056*x);
        if(abs(q.x)<1.4&&q.y>2.27&&y<brow-.04){
          float arch=q.y-2.53-.54*smile+.16*q.x*q.x;
          col=mix(col,hair,.85*(1.-smoothstep(.05,.19,abs(arch))));
        }
        float blink=max(.055,1.-wink-.12*smile);
        float eye=length(q/vec2(1.68,2.21*blink));
        if(eye<1.08){
          col=ink;
          if(eye<.93&&blink>.23){
            col=mix(vec3(.35,.125,.04),ink,smoothstep(-1.9,.6,q.y));
            if(length((q-vec2(.22*sign(x)*smile,.18*smile))/vec2(1.03,1.52))<1.)col=vec3(.021,.009,.011);
            if(length(q-vec2(-.53*sign(x),.68))<.48||length(q-vec2(.64*sign(x),-.86))<.2)col=vec3(1.,.961,.88);
          }
        }
        vec2 lip=vec2(x-.27,y-(girl?24.97:22.31)-.039*x);
        float w=1.29+.76*smile;
        float line=lip.y-.15*lip.x*lip.x-.16;
        float edge=length(vec2(lip.x/w,(line+.29*smile)/(.14+smile*.81)));
        float blur=min(.65,.53*fwidth(edge));
        vec3 mouth=mix(vec3(.85,.209,.145),vec3(.175,.042,.029),smoothstep(-.81,-.50,line));
        col=mix(col,mouth,1.-smoothstep(1.-blur,1.+blur,edge));
        col=mix(col,vec3(.98,.32,.21),.43*(1.-smoothstep(.1,2.35,length(q-vec2(1.1,-2.69)))));
      }
      // The woven hats are independent shell meshes. Hair never samples their dye.
      float crown=y-(girl?(.145*x+.39*z):(.094*x+.144*z));
      if(crown>(girl?32.05:32.93) || (girl?length(vec2(x,z+1.))>15.6&&crown>29.8:z>9.9&&y-.094*x>34.45))discard;
      if(girl&&y>14.&&y<15.7&&a>9.)col=vec3(.88,.61,.23);
    }
    if(knit && part!=5 && part!=7 && y>10.2 && z< -2. && !(girl&&(part==2||part==3)))discard;
    if(knit && (part==4||part==6) && y> -9.3 && y<23. && (z> -8.||y>10.5||part==6)) discard;
    if(part>=2&&part!=5&&z> -7.5&&y<15.){
      if(knit){
        col=cloth;
      }
      if(skirt&&!knit)col=cream;
    }
    if(knit&&(part==2||part==3)){
      float u=atan(z+.45,x-sign(x)*(8.95-.24*y));
      vec2 cell=floor(vec2(u*7.64,(y+9.)*1.57));
      vec2 d=abs(mod(cell+vec2(5.,0.),vec2(10.,16.))-vec2(5.,8.));
      col=cloth;
      if(d.y>=6.)col=vec3(.032,.118,.088);
      if(d.x+d.y==4.||(max(d.x,d.y)<3.&&(min(d.x,d.y)<1.||d.x==d.y))||d.y==5.||d.y==7.&&mod(d.x,2.)==0.)col=vec3(.97,.794,.519);
      col*=.94+.06*cos(u*48.)+.032*sin(y*13.);
    }
    // Subtle warm reflected light and fine pigment variation, fixed to the mesh.
    float grain=fract(sin(dot(floor(p*6.),vec3(12.99,78.23,32.31)))*43758.54)-.5;
    // Woven cloth and soft leather get a fine thread grid at close range. It
    // fades out with screen-space derivatives so the island stays calm.
    float clothFade=1.-smoothstep(.35,1.15,fwidth(p.x)+fwidth(p.y)+fwidth(p.z));
    float weave=sin((p.x+p.z)*13.+p.y*3.1)*sin(p.y*11.-p.z*3.7);
    float fibre=sin(p.x*23.+p.z*17.)*sin(p.y*21.-p.z*9.);
    if(part!=5)col*=1.+clothFade*(.062*weave+.032*fibre);
    diffuseColor.rgb=col*(1.+.029*grain)+vec3(.005,.003,.002);
  `;
  // Local +Y runs from wrist to fingertips, +Z is the palm normal.
  function makeHand(side){
    const palm=new T.Group(),bones=[],skin=new T.MeshStandardMaterial({color:new T.Color(1,.605,.359),roughness:.8});
    const nails=new T.MeshStandardMaterial({color:new T.Color(1,.82,.72),roughness:.46});
    palm.name=side>0?"GripPalm":"WavePalm";
    const oval=new T.SphereGeometry(1,16,12);
    function pad(parent,x,y,z,a,b,c){
      const m=new T.Mesh(oval,skin);m.scale.set(a,b,c);m.position.set(x,y,z);parent.add(m);return m;
    }
    pad(palm,0,.054,0,.084,.092,.042);
    pad(palm,0,-.008,0,.064,.074,.053);
    pad(palm,-side*.047,.055,.018,.04,.056,.032);
    const rows=[];
    for(let j=0;j<5;j++){
      const thumb=j===4,span=[.95,1,.94,.77,.85][j],size=thumb?.023:.019-(j===3?.002:0);
      let parent=palm;
      const chain=[];
      for(let i=0;i<3;i++){
        const joint=new T.Bone(),len=[.069,.056,.043][i]*span;
        joint.name=['Index','Middle','Ring','Little','Thumb'][j]+(i+1)+(side>0?'L':'R');
        if(!i)joint.position.set(thumb?-side*.056:side*(j-1.5)*.039,thumb?.029:.105-.004*Math.abs(j-1.4),thumb?.018:0);
        else joint.position.y=chain[i-1].len;
        parent.add(joint);parent=joint;bones.push(joint);chain.push({joint,len});
        const r=size*(1-i*.067);
        pad(joint,0,len*.5,0,r,len*.5+r*.82,r);
        pad(joint,0,0,0,r*.96,r,r*.97);
        if(i===2){
          // A small pale nail on the dorsal face keeps the fingertips from
          // reading as featureless clay.
          const nail=new T.Mesh(oval,nails);
          nail.position.set(0,len*.78,-r*.72);
          nail.scale.set(r*.72,len*.36,Math.max(.0038,r*.28));
          joint.add(nail);
        }
      }
      // Solve each link against the cylinder in its transverse plane.
      // Shorter digits reach the tangent at different angles.
      if(!thumb){
        let y=chain[0].joint.position.y-.086,z=-.063,angle=0;
        for(const link of chain){
          const next=Math.atan2(y,-z)+Math.acos(Math.min(1,(.029+size)/Math.hypot(y,z)));
          link.curl=next-angle;
          y+=link.len*Math.cos(next);z+=link.len*Math.sin(next);angle=next;
        }
      }
      rows.push(chain);
    }
    const mix=T.MathUtils.lerp;
    function flex(open,grip){
      rows.forEach((chain,j)=>chain.forEach(({joint},i)=>{
        const thumb=j===4;
        let curl=mix([.17,.29,.14][i]+.024*j,.035,open);
        let fan=i===0?side*(1.5-j)*(.038+.155*open):0;
        if(thumb){
          fan=side*mix([.67,.14,.05][i]+open*.22,[.46,-.68,-.57][i],grip);
          curl=mix([.34,.15,.13][i],[1.56,-.65,-.53][i],grip);
        }else{
          curl=mix(curl,chain[i].curl,grip);
          fan*=1-grip;
        }
        joint.rotation.set(curl,0,fan,'ZXY');
      }));
    }
    return {palm,flex,bones};
  }
  function makeTool(hand,girl){
    // The shaft passes across the palm, beneath all four middle phalanges.
    const tool=new T.Group();hand.palm.add(tool);tool.position.set(0,.086,.063);
    function mesh(parent,g,c,x){
      const o=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.68}));
      o.position.x=x;o.castShadow=true;parent.add(o);return o;
    }
    function rod(parent,a,b,r,c){
      const o=mesh(parent,new T.CylinderGeometry(r,r,b-a,18),c,(a+b)/2);o.rotation.z=-Math.PI/2;return o;
    }
    const shovel=new T.Group(),mallet=new T.Group();tool.add(shovel,mallet);
    const handleA=rod(tool,-.185,.31,.029,0xaa6534);
    const handleB=rod(tool,-.197,-.162,.036,0x573824);
    const reach=girl?1.94:1.69;
    rod(shovel,.305,reach-.15,.027,0xb87342);rod(shovel,reach-.25,reach-.11,.038,0x536363);
    // Shallow pressed-metal scoop with raised edges and a rounded point.
    const bowl=new T.SphereGeometry(1,32,20),p=bowl.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      p.setXYZ(i,x*.213,y*.142*(1-.21*x),z*.009+.053*y*y+.031*x*x);
    }
    bowl.computeVertexNormals();
    const blade=mesh(shovel,bowl,0x879d9b,reach);
    blade.material.metalness=.28;blade.material.roughness=.42;
    rod(mallet,.3,.64,.03,0xa76332);
    mesh(mallet,new T.BoxGeometry(.155,.16,.331),0x505e63,.64);
    // Hand props for the other work categories. The sapling and tuft point
    // along the grip axis, so they stand upright when the palm turns upward.
    const sapling=new T.Group(),tuft=new T.Group(),leaves=new T.Group();tool.add(sapling,tuft,leaves);
    const stem=mesh(sapling,new T.CylinderGeometry(.017,.026,.76,10),0x7a5638,.08);stem.rotation.z=-Math.PI/2;
    const soil=mesh(sapling,new T.SphereGeometry(.06,12,8),0x6a4631,-.3);soil.scale.set(1.15,.85,.95);
    [[.34,.01,0,.13,.11,.1],[.44,-.06,.05,.1,.08,.08],[.40,.08,-.05,.09,.075,.075],[.5,0,.01,.075,.06,.055]].forEach(([x,y,z,sx,sy,sz],i)=>{
      const leaf=mesh(sapling,new T.SphereGeometry(1,12,8),i%2?0x638f4b:0x7ba452,x);
      leaf.position.set(x,y,z);leaf.scale.set(sx,sy,sz);leaf.rotation.z=.2*(i-1);leaf.rotation.y=.5*i;
    });
    for(const s of [-1,1]){
      const twig=mesh(sapling,new T.CylinderGeometry(.009,.012,.26,8),0x7a5638,.28);
      twig.position.set(.28,.13*s,0);twig.rotation.z=-Math.PI/2;twig.rotation.y=s*.65;
    }
    for(let i=0;i<7;i++){
      const leaf=mesh(tuft,new T.SphereGeometry(1,10,6),i%2?0x638f4b:0x7ba452,.06+(i%3)*.035);
      leaf.scale.set(.075,.14,.028);leaf.position.set(.06+(i%3)*.035,(i-3)*.018,(i%2?1:-1)*.02);
      leaf.rotation.z=-.25+.12*(i%3);leaf.rotation.x=(i-3)*.22;
    }
    const tuftRoot=mesh(tuft,new T.SphereGeometry(.05,10,8),0x6a4631,-.02);tuftRoot.scale.set(.8,.5,.8);
    [0xb98843,0xc7a25a,0x8da65a,0xd2b06a,0x9b7d43].forEach((c,i)=>{
      const leaf=mesh(leaves,new T.SphereGeometry(1,10,6),c,.03+.015*i);
      leaf.scale.set(.055,.075,.014);leaf.position.set(.03+.015*i,(i-2)*.012,(i%2?1:-1)*.018);
      leaf.rotation.x=.35*i;leaf.rotation.z=.2*(i%3-1);
    });
    tuft.scale.setScalar(1.75);leaves.scale.setScalar(2.15);
    tool.name="Grip";blade.name="Blade";
    return (on,kind)=>{
      tool.visible=on;
      handleA.visible=handleB.visible=on&&(kind==='dig'||kind==='build');
      shovel.visible=on&&kind==='dig';
      mallet.visible=on&&kind==='build';
      sapling.visible=on&&kind==='plantTree';
      tuft.visible=on&&kind==='plantSmall';
      leaves.visible=on&&kind==='leaf';
    };
  }

  function build(model,extras){
    const girl=model.name==='Fern',root=new T.Group(),scale=3.91/102.4;
    const headX=girl?HEAD_SCALE_X:HEAD_SCALE_X_BOY;
    const headPivotY=1.955+HEAD_PIVOT_Y*scale;
    root.add(model);model.scale.setScalar(scale);model.position.set(-.6*scale,1.955,0);
    const uniforms={wind:{value:0},knit:{value:false},skirt:{value:false},vest:{value:false},girl:{value:girl},smile:{value:0},wink:{value:0},hat:{value:new T.Color()},cloth:{value:new T.Color()},leather:{value:new T.Color()}};
    const bones={},parts=['LegR','LegL','SleeveR','SleeveL','Body','Portrait','Jacket','Back'];
    root.updateMatrixWorld(true);
    model.traverse(o=>{
      if(o.isBone){
        const basis=o.parent.getWorldQuaternion(new T.Quaternion());
        bones[o.name]={o,rest:o.quaternion.clone(),basis,inv:basis.clone().invert()};
      }
      if(!o.isSkinnedMesh)return;
      o.castShadow=true;o.frustumCulled=false;
      const part=parts.indexOf(o.name.split('_').pop());
      finishSurface(o.geometry,part===5,girl);
      const mat=o.material=new T.MeshStandardMaterial({roughness:.84});
      mat.onBeforeCompile=s=>{
        Object.assign(s.uniforms,uniforms,{part:{value:part}});
        s.vertexShader='uniform float wind;varying vec3 bindP;uniform float wink,smile;uniform bool skirt,knit,vest,girl;uniform int part;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbindP=position; if(girl){float upperBody=smoothstep(-4.,4.,position.y)*(1.-smoothstep(15.,21.,position.y)); if(part==4||part==6){transformed.x=.6+(position.x-.6)*(1.-.068*upperBody);transformed.z*=1.-.075*upperBody;}if(part==2||part==3){float axisX=sign(position.x-.6)*11.+.6;transformed.x=mix(transformed.x,axisX,.11);transformed.z*=.9;}if(part==7)transformed.z-=(knit?2.35:1.15);} if(part==5){float lock=(1.-smoothstep(3.,9.,position.z))*smoothstep(6.,12.,abs(position.x-.6))*(1.-smoothstep(26.,35.,position.y));transformed.x+=wind*lock*.29;}').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        if(part==5 && position.z>5.){
          vec2 e=vec2(abs(position.x-(girl?.78:.94))-(girl?4.65:4.53),position.y-(girl?30.05:27.66));
          objectNormal=mix(objectNormal,normalize(vec3((position.x-.6)*.09,0.,1.)),wink*(1.-smoothstep(2.4,3.3,length(e))));
        }`);
        s.fragmentShader='varying vec3 bindP;uniform bool skirt,knit,vest,girl;uniform int part;uniform float wink,smile;uniform vec3 cloth,hat,leather;\n'+s.fragmentShader.replace('#include <color_fragment>',paint(headX));
      };
    });
    function attach(id,joint,height,depth,size){
      const g=extras[id];g.scale.setScalar(size);
      const box=new T.Box3().setFromObject(g),c=box.getCenter(new T.Vector3());
      for(const child of g.children)child.position.addScaledVector(c,-1/size);
      g.position.set(0,height,depth);
      if(id==='daisy'){g.position.x+=girl?.28:.24;g.rotation.y=.53;g.rotation.x=-.38}
      if(id==='daisyHat'){g.rotation.y=.62;g.rotation.x=-.34}
      if(id==='round'||id==='sun'){g.position.x+=girl?.005:.013;g.rotation.z=.056;g.scale.x*=headX/HEAD_SCALE_X}
      if(id==='scope')g.rotation.x=-.07;
      if(id==='sail')g.rotation.x=-.28;
      root.add(g);bones[joint].o.attach(g);
      if(id==='daisy'||id==='daisyHat'||id==='twigHat'){
        // The scan/hair/hat surface is irregular, so seat the flower and sprout
        // by their centres in character space and keep them clear of the crown.
        const target=id==='daisy'
          ?(girl?[.36,3.64,.32]:[.36,3.62,.30])
          :id==='daisyHat'
            ?(girl?[.22,3.84,.45]:[.22,3.74,.45])
            :(girl?[0,4.04,0]:[0,4.05,0]);
        root.updateMatrixWorld(true);
        const p=root.localToWorld(new T.Vector3(...target));
        g.parent.worldToLocal(p);g.position.copy(p);
      }
    }
    if(extras.daisy)extras.daisyHat=extras.daisy.clone(true);
    if(extras.twig)extras.twigHat=extras.twig.clone(true);
    for(const id of ['round','sun'])attach(id,'Head',girl?3.115:3.027,girl?.217:.215,.68);
    attach('daisy','Head',girl?3.58:3.62,girl?.28:.26,.92);
    attach('daisyHat','Head',girl?3.90:3.85,.12,1.0);
    attach('twig','Head',3.84,-.04,.82);
    attach('twigHat','Head',4.05,0,.82);
    attach('berry','Chest',girl?2.49:2.39,.071,.82);attach('fern','Chest',2.04,.068,.84);
    attach('sail','Chest',2.26,girl?.38:.34,.83);attach('scope','Chest',girl?2.19:2.125,girl?.287:.352,girl?.78:.88);
    const optics=extras.scope,opticsRest=optics.quaternion.clone();
    const opticsHome=optics.position.clone();
    const outward=new T.Vector3(0,0,1).applyQuaternion(opticsRest).multiplyScalar(optics.scale.z);
    // Swept rings with separate hems, ribbing and fabric folds.
    function sew(parent,rows,color,shape,segments=96){
      const pos=[],uv=[],idx=[];
      for(let j=0;j<rows.length;j++){
        const [y,rx,rz,z=0]=rows[j];
        for(let i=0;i<=segments;i++){
          const u=i/segments,a=u*2*Math.PI,x=Math.sin(a)*rx,f=Math.cos(a)*rz;
          pos.push(...(shape?shape(x,y,z+f,a,j):[x,y,z+f]));uv.push(u,j/(rows.length-1));
          const k=pos.length/3-1;
          if(j&&i)idx.push(k-segments-2,k-segments-1,k,k-segments-2,k,k-1);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(idx);g.computeVertexNormals();
      const mat=color.isMaterial?color:new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.88});
      const obj=new T.Mesh(g,mat);parent.add(obj);return obj;
    }
    const hats=new T.Group();root.add(hats);
    const fabric=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.87});
    function weave(mat){
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 textile;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntextile=position;');
        shader.fragmentShader='varying vec3 textile;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          float panel=atan(textile.x,textile.z+.0001)*3.;
          float seam=1.-smoothstep(.012,.055,abs(sin(panel)));
          diffuseColor.rgb*=1.-.19*seam*smoothstep(.15,.38,length(textile.xz));
          vec2 threads=vec2(textile.x+textile.z*.65,textile.y+textile.z*.38)*460.;
          vec2 fade=1.-smoothstep(vec2(1.4),vec2(4.),fwidth(threads));
          diffuseColor.rgb*= .975+.082*dot(sin(threads),fade)+.026*sin(threads.x*.24+threads.y*.31);`);
      };
    }
    weave(fabric);
    extras.berry?.traverse(o=>{if(o.isMesh && o.material.isMeshStandardMaterial){o.material=o.material.clone();weave(o.material);o.material.roughness=.96;}});
    const hatTilt=(x,y,z)=>[x,y+(girl?.061:.094)*x+(girl?.215:.144)*z,z];
    if(girl){
      sew(hats,[[3.16,.738,.704],[3.146,.76,.727],[3.166,.762,.729],[3.295,.628,.584],[3.355,.583,.534],[3.405,.56,.52],[3.49,.532,.487],[3.59,.502,.462],[3.715,.421,.392],[3.798,.304,.283],[3.833,.168,.149],[3.843,.001,.001]],fabric,hatTilt);
    }else{
      sew(hats,[[3.203,.579,.55,-.04],[3.227,.6,.575,-.04],[3.285,.599,.574,-.04],[3.426,.58,.55,-.04],[3.55,.541,.513,-.04],[3.676,.471,.441,-.04],[3.787,.358,.339,-.04],[3.868,.214,.206,-.04],[3.91,.001,.001,-.04]],fabric,hatTilt);
      const peak=new T.Mesh(new T.SphereGeometry(1,64,20),fabric);peak.scale.set(.528,.019,.377);peak.position.set(.043,3.321,.465);peak.rotation.x=.075;peak.rotation.z=.097;hats.add(peak);
    }
    // Rolled brim and a narrow interior binding follow the head tilt.
    const lining=new T.MeshStandardMaterial({color:0x80512d,side:T.DoubleSide,roughness:1});
    sew(hats,girl?[[3.147,.754,.719],[3.163,.695,.663],[3.269,.626,.581],[3.265,.535,.50]]:
      [[3.202,.577,.548,-.04],[3.206,.529,.501,-.04],[3.26,.516,.492,-.04]],lining,hatTilt);
    const piping=new T.MeshStandardMaterial({color:0xffe0aa,roughness:.76,side:T.DoubleSide});
    sew(hats,girl?[[3.145,.761,.728],[3.155,.766,.733],[3.167,.763,.73]]:
      [[3.205,.581,.552,-.04],[3.221,.601,.576,-.04],[3.229,.602,.577,-.04]],piping,hatTilt);
    const band=sew(hats,girl?[[3.36,.587,.539],[3.419,.565,.524]]:[[3.233,.604,.578,-.04],[3.267,.602,.577,-.04]],0x986638,hatTilt);
    weave(band.material);
    // Two rows of topstitching along the woven ribbon.
    band.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 seamUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nseamUV=uv;');
      shader.fragmentShader='varying vec2 seamUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float edgeThread=1.-smoothstep(.035,.102,abs(abs(seamUV.y-.5)-.35));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.68,.34),.66*edgeThread*smoothstep(-.38,.04,sin(seamUV.x*502.655)));`);
    };
    const pin=new T.Mesh(new T.SphereGeometry(.041,20,12),new T.MeshStandardMaterial({color:0xd2a14b}));
    pin.position.set(-.185,girl?3.545:3.505,girl?.497:.462);hats.add(pin);
    for(const side of [-1,1]){
      const leaf=new T.Mesh(new T.SphereGeometry(1,16,10),new T.MeshStandardMaterial({color:0x95a361}));
      leaf.scale.set(.029,.075,.012);leaf.position.copy(pin.position);leaf.position.x+=side*.039;leaf.position.y+=.054;leaf.rotation.z=-side*.72;hats.add(leaf);
    }
    hats.scale.set(headX,.85*HEAD_SCALE_Y,1);
    hats.position.y=.48*HEAD_SCALE_Y+headPivotY*(1-HEAD_SCALE_Y);
    bones.Head.o.attach(hats);
    // The scanned portrait includes the original cap. Fill its cut plane with separate hair.
    const hairTop=new T.Group();root.add(hairTop);
    const hairMat=new T.MeshStandardMaterial({roughness:.84,side:T.DoubleSide});
    hairMat.color.setRGB(...(girl?[.185,.061,.026]:[.054,.026,.019]));
    hairMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 strandPos;varying vec2 strandUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstrandPos=position;strandUv=uv;');
      shader.fragmentShader='varying vec3 strandPos;varying vec2 strandUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        float flow=sin(strandUv.y*15.+sin(strandUv.y*7.)*2.);
        float coarse=sin(strandUv.x*6.28318*54.+flow*1.6);
        float fine=sin(strandUv.x*6.28318*141.+strandUv.y*29.+flow);
        float separation=smoothstep(-.18,.86,coarse)*.052+smoothstep(.18,.94,fine)*.028;
        float g=fract(sin(dot(floor(strandPos*157.),vec3(12.99,78.23,32.31)))*43758.54)-.5;
        diffuseColor.rgb=diffuseColor.rgb*(.94+separation*3.6+.018*g)+vec3(.006,.0035,.002);`);
    };
    // A tapered lock reads as a bundle of strands instead of a round clump.
    const lockGeometry=new T.SphereGeometry(1,18,14);
    {
      const sharp=lockGeometry.attributes.position;
      for(let i=0;i<sharp.count;i++){
        const y=sharp.getY(i),taper=y<0?.12+.88*Math.pow(1+y,.62):1;
        sharp.setX(i,sharp.getX(i)*taper);
        sharp.setZ(i,sharp.getZ(i)*taper);
      }
      lockGeometry.computeVertexNormals();
    }
    const cy=girl?3.18:3.22,rx=girl?.578:.553,rz=girl?.559:.528;
    // Continue the tilted hairline as one curved surface, with swept ridges narrowing at the part.
    const rows=Array.from({length:49},(_,j)=>{
      const t=j/48,lat=t*Math.PI/2;
      return [cy+Math.sin(lat)*(girl?.432:.507),rx*Math.cos(lat),rz*Math.cos(lat),-.037];
    });
    rows.unshift([cy-.074,rx*.91,rz*.92,-.037]);
    const crownMesh=sew(hairTop,rows,hairMat,(x,y,z,a,j)=>{
      const t=Math.max(0,(j-1)/48),s=Math.sin(t*Math.PI/2),rim=1-s;
      const wave=a+(girl?.65:-.49)*s+.085*Math.sin(a*4+t*5);
      const relief=(.012*Math.cos(wave*13)+.005*Math.cos(wave*25)+.013*Math.sin(wave*6))*(1-t);
      const tilt=(girl?.145:.094)*x+(girl?.39:.144)*(z+.037);
      return [x*(1+relief)-.052*s,y+rim*tilt+relief+.018*Math.sin(7*a)*rim,z*(1+relief)];
    },144);
    crownMesh.castShadow=crownMesh.receiveShadow=true;
    for(let j=-10;j<=10;j++){
      const a=j*.155,x=Math.sin(a)*rx,z=Math.cos(a)*rz;
      const lock=new T.Mesh(lockGeometry,hairMat);
      const fall=.112+.042*Math.cos(2.1*j);
      lock.scale.set(girl?.052:.061,fall,girl?.036:.043);
      lock.position.set(x*.955,cy+.035+(girl?.145:.094)*x+(girl?.39:.144)*z,z*.955-.035);
      lock.rotation.order='YXZ';lock.rotation.y=a;
      lock.rotation.x=-.30;lock.rotation.z=(j<(girl?1:-2)?-.84:.82)+.17*Math.sin(j*1.7);
      lock.castShadow=lock.receiveShadow=true;hairTop.add(lock);
    }
    hairTop.scale.set(headX,HEAD_SCALE_Y,1);
    hairTop.position.y=headPivotY*(1-HEAD_SCALE_Y);
    hairTop.visible=false;bones.Head.o.attach(hairTop);
    // Fit the pin to the actual crown in the bind pose. Probe the petal
    // rims as well as the centre so the uphill edge clears tilted hats.
    function fitDaisy(flower,surface,x,y){
      root.updateMatrixWorld(true);
      const ray=new T.Raycaster(),front=new T.Vector3(0,0,1);
      const sample=(u,v)=>{
        ray.set(new T.Vector3(u,v,1.4),new T.Vector3(0,0,-1));
        return ray.intersectObject(surface,true)[0]?.point.z;
      };
      const z=sample(x,y);
      if(!Number.isFinite(z))return;
      const slope=(dx,dy)=>((sample(x-dx,y-dy)??z)-(sample(x+dx,y+dy)??z))/.04;
      const normal=new T.Vector3(slope(.02,0),slope(0,.02),1).normalize();
      root.attach(flower);
      flower.quaternion.setFromUnitVectors(front,normal);
      flower.position.set(x,y,z);
      flower.scale.setScalar(.88);
      flower.updateMatrixWorld(true);
      let lift=0;
      for(const petal of flower.children){
        const vertices=petal.geometry.attributes.position;
        const p=new T.Vector3();
        for(let i=0;i<vertices.count;i+=Math.max(1,Math.floor(vertices.count/32))){
          p.fromBufferAttribute(vertices,i).applyMatrix4(petal.matrixWorld);
          const surfaceZ=sample(p.x,p.y);
          if(Number.isFinite(surfaceZ))lift=Math.max(lift,surfaceZ-p.z);
        }
      }
      flower.position.z+=lift+.009;
      bones.Head.o.attach(flower);
    }
    fitDaisy(extras.daisy,hairTop,girl?.253:.23,girl?3.55:3.56);
    fitDaisy(extras.daisyHat,hats,girl?.32:.237,girl?3.765:3.79);

    const kilt=extras.pleat;root.add(kilt);
    const folds=(x,y,z,a)=>{const r=1+(.046*Math.cos(18*a)+.012*Math.sin(36*a))*(1.94-y);return [x*r,y,z*r]};
    sew(kilt,[[.783,.68,.667],[.82,.684,.67],[1.15,.593,.57],[1.55,.49,.465],[1.829,.41,.418],[1.91,.398,.396]],0x355e56,folds,180);
    sew(kilt,[[.84,.685,.671],[.862,.682,.668]],0xedcc92,folds,180);
    sew(kilt,[[1.79,.427,.433],[1.91,.41,.414]],0x24443e);
    const shoes=[];
    if(girl)for(const side of [-1,1]){
      const shoe=new T.Group();root.add(shoe);shoe.position.x=.184*side;
      const leather=new T.MeshStandardMaterial({color:0x492922,roughness:.36});
      sew(shoe,[[.024,.002,.002,.067],[.029,.144,.268,.067],[.063,.152,.278,.067],[.085,.15,.27,.067]],0x2e2020);
      sew(shoe,[[.067,.149,.272,.067],[.128,.153,.268,.067],[.164,.147,.245,.058],[.196,.127,.196,.026],[.221,.111,.126,-.038],[.26,.106,.115,-.046]],leather);
      sew(shoe,[[.154,.105,.106,-.04],[.277,.104,.103,-.042],[.469,.104,.105,-.045]],0xffecd3);
      const strap=new T.Mesh(new T.TorusGeometry(.108,.014,10,40),leather);
      strap.rotation.x=Math.PI/2+.26;strap.position.set(0,.204,-.032);shoe.add(strap);
      const pin=new T.Mesh(new T.SphereGeometry(.024,16,12),new T.MeshStandardMaterial({color:0xecc68d,metalness:.45}));
      pin.position.set(side*.111,.206,-.009);shoe.add(pin);
      bones[side<0?'FootR':'FootL'].o.attach(shoe);shoes.push(shoe);
    }
    const calves=[];
    if(girl)for(const side of [-1,1]){
      const calf=new T.Group();root.add(calf);
      calf.position.set(side*.184,0,-.046);
      sew(calf,[[.454,.083,.082],[.54,.093,.09],[.68,.106,.105],[.83,.112,.113],[1.05,.11,.113],[1.14,.103,.1]],0xffcca1);
      sew(calf,[[.47,.109,.11],[.52,.118,.118],[.549,.116,.116],[.556,.091,.09]],0xffefd5);
      bones[side<0?'ShinR':'ShinL'].o.attach(calf);calves.push(calf);
    }
    const panels=kilt.children.map(mesh=>{
      weave(mesh.material);
      return {geo:mesh.geometry,rest:mesh.geometry.attributes.position.array.slice()};
    });
    bones.Hips.o.attach(kilt);

    const jumper=extras.noel;root.add(jumper);
    const yarn=new T.MeshStandardMaterial({color:0xffffff,side:T.DoubleSide,roughness:1});
    yarn.onBeforeCompile=s=>{
      s.uniforms.yarnColor=uniforms.cloth;
      s.vertexShader='varying vec2 knitUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nknitUV=uv;');
      s.fragmentShader='uniform vec3 yarnColor;varying vec2 knitUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        vec2 stitch=floor(knitUV*vec2(160.,64.));
        vec2 d=abs(mod(stitch+vec2(8.,0.),vec2(16.,22.))-vec2(8.,11.));
        float r=d.x+d.y;
        bool star=(max(d.x,d.y)<6.&&(min(d.x,d.y)<1.||d.x==d.y||r==5.));
        bool border=d.y>8.&&mod(stitch.x+stitch.y,2.)<1.;
        vec3 base=d.y>7.?vec3(.029,.121,.092):yarnColor;
        if(star||border||d.y==7.||r==9.)base=vec3(.97,.794,.519);
        diffuseColor.rgb=base*(.93+.07*cos(knitUV.x*1005.3));`);
    };
    sew(jumper,[...(girl?[[1.816,.337,.322],[1.887,.332,.313]]:[[1.552,.418,.394],[1.61,.46,.46],[1.76,.434,.398]]),[1.94,girl?.329:.428,girl?.302:.393],[2.13,girl?.351:.421,girl?.324:.394],[2.32,girl?.378:.421,girl?.333:.36],[girl?2.51:2.435,girl?.362:.39,.309],[girl?2.67:2.55,.246,.228]],yarn);
    for(const [h,r] of [[girl?1.893:1.58,girl?.341:.426],[girl?2.631:2.52,.265]])sew(jumper,[[h-.067,r,r],[h+.05,r,r]],0x7c2527,(x,y,z,a)=>[x*(1+.012*Math.cos(84*a)),y,z*(1+.012*Math.cos(84*a))],180);
    const neck=new T.Mesh(new T.CylinderGeometry(.144,.16,.36,36),new T.MeshStandardMaterial({color:0xf1bc91}));
    neck.position.set(0,girl?2.677:2.59,0);jumper.add(neck);
    bones.Chest.o.attach(jumper);
    // A real harness gives the backpack a clean edge against the clothes.
    // Shoulder straps, a grab loop and small brass adjusters are modelled in
    // root space and then attached to the pack bone so they follow its sway.
    const bagMaterial=new T.MeshStandardMaterial({color:0xad7550,roughness:.7});
    const bagEdgeMaterial=new T.MeshStandardMaterial({color:0x7a4a2d,roughness:.78});
    const buckleMaterial=new T.MeshStandardMaterial({color:0xc59b58,roughness:.4,metalness:.4});
    weave(bagMaterial);weave(bagEdgeMaterial);
    const harness=new T.Group();harness.name='Backpack harness';
    const H=(x,y,z)=>new T.Vector3((x-.6)*scale,y*scale+1.955,z*scale);
    const profile=girl?[
      [4.0,12.8,-10.2],[4.2,17.4,-5.8],[4.3,19.2,-3.0],[4.2,20.2,-.2],[4.0,19.3,2.7],
      [3.7,17.1,5.0],[3.3,14.2,5.7],[3.1,11.5,7.3],[3.3,8.9,8.4],[5.1,6.6,5.0],
      [4.8,5.5,-2.6],[4.3,5.2,-8.4],
    ]:[
      [4.0,12.8,-10.4],[4.2,16.9,-6.0],[4.3,18.2,-3.2],[4.1,17.7,-.4],[3.9,16.7,3.0],
      [3.6,14.0,5.8],[3.3,11.0,6.5],[3.2,8.4,7.6],[5.3,6.3,4.5],[4.8,5.3,-2.8],
      [4.4,5.2,-8.7],
    ];
    for(const side of [-1,1]){
      const points=profile.map(([x,y,z])=>H(.8+side*x,y,z));
      const curve=new T.CatmullRomCurve3(points);
      const strap=new T.Mesh(new T.TubeGeometry(curve,36,.023,8,false),bagMaterial);
      strap.castShadow=true;harness.add(strap);
      const at=curve.getPointAt(.56),dir=curve.getTangentAt(.56);
      const adjuster=new T.Mesh(new T.BoxGeometry(.056,.034,.014),bagEdgeMaterial);
      adjuster.position.copy(at).addScaledVector(dir,-.012);adjuster.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir);
      const buckle=new T.Mesh(new T.BoxGeometry(.043,.026,.017),buckleMaterial);
      buckle.position.copy(adjuster.position);buckle.quaternion.copy(adjuster.quaternion);
      const stud=new T.Mesh(new T.SphereGeometry(.008,10,6),buckleMaterial);
      stud.position.copy(at);stud.position.z+=.016;harness.add(stud);
      adjuster.castShadow=buckle.castShadow=true;harness.add(adjuster,buckle);
    }
    const handle=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
      H(-.6,12.7,-10.7),H(.8,15.0,-11.5),H(2.2,12.7,-10.7)
    ]),22,.013,7,false),bagEdgeMaterial);
    handle.castShadow=true;harness.add(handle);
    const harnessDepth=harness.children.map(mesh=>{
      const home=mesh.position.clone(),pos=mesh.geometry.attributes.position;
      const offset=z=>T.MathUtils.smoothstep(z,0,.24)*(girl?.089:.069)-T.MathUtils.smoothstep(-z,0,.28)*(girl?.052:.036);
      if(!mesh.geometry.isBufferGeometry||mesh.geometry.type!=='TubeGeometry')
        return knit=>mesh.position.z=home.z+(knit?offset(home.z):0);
      const rest=pos.array.slice();
      return knit=>{
        for(let i=0;i<pos.count;i++){
          const z=rest[i*3+2];pos.setZ(i,z+(knit?offset(z):0));
        }
        pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();
      };
    });
    root.add(harness);bones.Pack.o.attach(harness);
    // Bridge the sleeve cut at the wrist with a rounded cuff.
    const cuffs=[];
    for(const side of [-1,1]){
      const bone=bones['Hand'+(side<0?'R':'L')].o;
      const cuff=new T.Mesh(new T.SphereGeometry(1,24,14),new T.MeshStandardMaterial({roughness:.92}));
      bone.getWorldPosition(cuff.position);cuff.position.y+=.036;
      cuff.scale.set(.112,.068,.117);
      root.add(cuff);bones['Fore'+(side<0?'R':'L')].o.attach(cuff);cuffs.push(cuff);
    }
    // Soft sleeve caps cover the original print seam at full shoulder lift.
    const caps=[];
    for(const sign of [-1,1]){
      const cap=new T.Mesh(new T.SphereGeometry(1,26,18),new T.MeshStandardMaterial({roughness:.84}));
      cap.scale.set(.117,.125,.115);cap.position.set(sign*.313,2.402,-.036);
      root.add(cap);bones[sign>0?'ArmL':'ArmR'].o.attach(cap);
      cap.userData.rest=cap.scale.clone();caps.push(cap);
    }
    const hands={R:makeHand(-1),L:makeHand(1)},tool=makeTool(hands.L,girl);
    const rot=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),q=new T.Quaternion();
    for(const k of ['R','L']){
      const hand=hands[k].palm;
      bones['Hand'+k].o.getWorldPosition(hand.position);
      root.add(hand);bones['Hand'+k].o.attach(hand);
      hand.userData.rest=hand.quaternion.clone();
    }
    // Orient the palm in character space even while the elbow turns.
    function palmPose(k,base,target,amount){
      const h=hands[k].palm;
      h.parent.getWorldQuaternion(q).invert().multiply(model.getWorldQuaternion(rot));
      h.quaternion.copy(q).multiply(base).slerp(q.multiply(target),amount);
    }
    const orientation=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
    function turn(key,x=0,y=0,z=0){
      const b=bones[key];rot.setFromEuler(e.set(x,y,z));
      b.o.quaternion.copy(b.inv).multiply(rot).multiply(b.basis).multiply(b.rest);
    }
    // Track heel and toe contact in rest space. The stage may itself be scaled.
    const sole=[];
    for(const s of [-1,1]){
      for(const z of [-5,2,10.5]){
        const joint=bones[(z>6?'Toe':'Foot')+(s<0?'R':'L')].o;
        const p=new T.Vector3(.65+s*4.7,-51.15,z);
        sole.push([joint,joint.worldToLocal(model.localToWorld(p))]);
      }
    }
    const inverse=new T.Matrix4();
    const HIT_TYPES=new Set(['house','wall','lamp','stone','deadwood']);
    const DIG_TYPES=new Set(['bare','fresh','stream','tidal','mud','mudflat','rock']);
    const TREE_TYPES=new Set(['broadleaf','mixed','bamboo','shrub','oldtree']);
    const TINY_TYPES=new Set(['grass','flower','reed','paddy','dryfarm','aquatic','groundcover','saltmarsh','vine']);
    function toolKind(job){
      // Taking a material back is the same digging motion as laying it down.
      if(job==='clear')return 'dig';
      if(HIT_TYPES.has(job))return 'build';
      if(DIG_TYPES.has(job))return 'dig';
      if(job==='leaf')return 'leaf';
      if(TREE_TYPES.has(job))return 'plantTree';
      if(TINY_TYPES.has(job))return 'plantSmall';
      return 'build';
    }
    // The planting grip turns the tool axis upright, so a sapling or tuft is
    // carried by its stem instead of lying across the palm.
    const plantAxis=new T.Vector3(.14,1,.1).normalize();
    const plantAcross=new T.Vector3(.2,-.1,-.95).addScaledVector(plantAxis,-plantAxis.dot(new T.Vector3(.2,-.1,-.95))).normalize();
    const plantAim=new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(plantAxis,plantAcross,new T.Vector3().crossVectors(plantAxis,plantAcross)));
    let phase=0,motion=0,previous=0;
    function pose(t,distance,u,job,preview,joy=0){
      const dt=Math.min(.12,Math.max(.001,t-previous));previous=t;
      motion+=(Math.min(1,distance/dt/2.5)-motion)*(1-Math.exp(-dt*14));
      phase+=Math.min(distance,.35)*3.55;
      const kind=toolKind(job);
      const planting=kind==='plantTree'||kind==='plantSmall'||kind==='leaf';
      const stride=Math.sin(phase)*motion,work=u>=0&&u<1?Math.sin(Math.PI*u)**2:0;
      const smooth=T.MathUtils.smoothstep;
      let grip=u>=0&&u<1?smooth(u,0,.115)*(1-smooth(u,.89,1)):0;
      const swing=u>=0&&u<1?smooth(u,.19,.48):0;
      let scoop=swing*smooth(u,.46,.69)*(1-smooth(u,.74,.95));
      let stroke=swing*(1-smooth(u,.55,.85));
      if(planting){scoop=0;stroke=0;}
      if(planting)grip=u>=0&&u<1?smooth(u,.04,.15)*(1-smooth(u,.82,.95)):0;
      const plantWork=planting?work:0,crouch=window.photoPose?.pose==='bend'?.8:plantWork;
      const lift=grip*(.84+.33*Math.sin(3.14*smooth(u,0,.35))- .52*stroke+.31*scoop)*(planting?1.14:1);
      const pat=planting?Math.max(0,Math.sin(Math.PI*3*T.MathUtils.clamp((u-.16)/.6,0,1)))**2*(1-smooth(u,.8,.95)):0;
      const breath=Math.sin(t*2.4),wave=window.photoPose?.pose==='wave'?1:preview?smooth(Math.cos(t*.84),.15,.79):0;
      uniforms.smile.value=joy*.84+(1-joy)*wave*.84+(.085+.072*breath+.19*Math.max(0,Math.sin(t*1.55))**6)*(1-grip);
      const breeze=Math.sin(t*1.74)+.35*Math.sin(t*2.37+1.3);
      uniforms.wind.value=breeze;
      if(optics.visible){
        optics.position.copy(opticsHome).addScaledVector(outward,(uniforms.knit.value?(girl?.147:.089):0)+.088*work+.021*Math.abs(stride));
        optics.quaternion.copy(opticsRest);optics.rotateZ(.034*stride);
      }
      uniforms.wink.value=1-smooth(Math.abs((t+.21)%3.65-.19),.014,.108);
      if(kilt.visible){
        for(const {geo,rest} of panels){
          const pos=geo.attributes.position;
          for(let i=0;i<pos.count;i++){
            const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2],drop=Math.max(0,1.79-y);
            const sway=motion*Math.sin(phase-.78*drop);
            const flare=drop*(.22*motion+.29*(stroke+crouch));
            const taper=uniforms.knit.value?.89:1;
            pos.setXYZ(i,x*taper+drop*drop*(.066*sway+.043*breeze+.019*Math.sin(t*2.1+z*4.2)),
              y+drop*(.044*x*sway+.054*Math.abs(sway)+.082*(stroke+crouch)),
              z*(taper+flare)+drop*(.118*x*sway+.118*(stroke+crouch)));
          }
          pos.needsUpdate=true;geo.computeVertexNormals();
        }
      }
      root.position.y=0;
      turn('Hips',.032*motion-.10*plantWork,-stride*.083,0);
      turn('Spine',.36*stroke+.44*plantWork+.014*breath,.24*work-.34*scoop+.096*stride);
      turn('Chest',.18*stroke+.22*plantWork,.17*work-.22*scoop+.073*stride,.026*Math.sin(t*1.8)-.095*stroke);
      turn('Neck',-.02*motion+.05*work,.046*Math.sin(t*1.3));
      turn('Head',.047*breath+.12*work+.18*plantWork,.12*Math.sin(t*1.22)+.22*work,.071*Math.sin(t*1.6));
      turn('Pack',.017*Math.abs(stride)+.007*breath,0,.011*stride);
      for(const s of [-1,1]){
        const k=s>0?'L':'R',walk=s*stride,bend=Math.max(0,-s*Math.cos(phase))*motion;
        turn('Thigh'+k,-.47*walk-.34*bend-.405*stroke-.34*crouch);
        turn('Shin'+k,.66*bend+.75*stroke+.62*crouch);
        turn('Foot'+k,.15*walk-.36*bend-.345*stroke-.25*crouch);
        turn('Toe'+k,-.18*bend);
        turn('Shoulder'+k,0,0,s*(.008+.045*work));
        const greeting=joy>0?joy:s<0?wave:0;
        const cap=caps[s>0?1:0];
        cap.scale.copy(cap.userData.rest).multiplyScalar((girl?.69:.78)+.22*Math.max(greeting,grip,.55*motion));
        turn('Arm'+k,.36*walk-(s>0?lift+(kilt.visible?.23*stroke:.10*stroke):.49*work+.17*scoop+.24*pat)-.94*greeting,0,s*((girl?-.023:.018)+joy*.75+(kilt.visible?(girl?-.056:.065)+.22*grip:0)+.009*breath+(s>0?(planting?.11:.26)*grip-.09*stroke:.46*greeting+.22*stroke)));
        turn('Fore'+k,-.13-.146*Math.abs(walk)-(s>0?.34*grip*(1-stroke)+.27*scoop:1.48*greeting+.32*pat),0,-.08*greeting);
        turn('Hand'+k,.07*walk,0,0);
        const idle=orientation(-Math.PI-.29*walk,s*1.43,-s*.055);
        if(s<0)palmPose(k,idle,orientation(.08,.13,-.14+.32*Math.sin(t*10)),greeting);
        else if(planting)palmPose(k,idle,plantAim,grip);
        else{
          // Local X follows the shaft, local Y follows the curled fingers.
          const axis=v.set(.19-(kilt.visible?.08:.38)*scoop,-.58-.39*stroke+.28*scoop,.76-.22*stroke+.25*scoop).normalize();
          const across=new T.Vector3(.23,-.93,-.57).addScaledVector(axis,-axis.dot(new T.Vector3(.23,-.93,-.57))).normalize();
          const matrix=new T.Matrix4().makeBasis(axis,across,new T.Vector3().crossVectors(axis,across));
          const aim=new T.Quaternion().setFromRotationMatrix(matrix);
          aim.multiply(new T.Quaternion().setFromAxisAngle(v.set(1,0,0),.28*stroke-.83*scoop));
          palmPose(k,idle,aim,grip);
        }
        hands[k].flex(greeting,s>0?grip:0);
        if(girl){turn('Braid'+k,-.12*stride-.13*work,0,s*.042*breath+.057*breeze);turn('Tip'+k,.12*stride,0,.062*Math.sin(t*2.4+s)+.098*breeze)}
      }
      if(motion>.001||stroke>0||crouch>0){
        inverse.copy(root.matrixWorld).invert();
        let floor=Infinity;
        for(const [joint,point] of sole){
          joint.updateWorldMatrix(true,false);
          floor=Math.min(floor,v.copy(point).applyMatrix4(joint.matrixWorld).applyMatrix4(inverse).y);
        }
        root.position.y=-floor;
      }
      tool(planting?(u>=0&&u<1&&grip>.02):grip>.995,kind);
    }
    function dress(look,pigment){
      hats.visible=look.hat!=='barehead';hairTop.visible=!hats.visible;
      uniforms.knit.value=look.coat==='noel';
      harnessDepth.forEach(fit=>fit(uniforms.knit.value));
      uniforms.skirt.value=girl&&(look.coat==='pleat'||uniforms.knit.value);
      for(const calf of calves)calf.visible=uniforms.skirt.value;
      for(const shoe of shoes)shoe.visible=uniforms.knit.value;
      const tones=uniforms.knit.value?[0x686672,0xbab2a8,0x484650]:[0x355e56,0xedcc92,0x24443e];
      kilt.children.forEach((m,i)=>m.material.color.set(tones[i]));
      uniforms.vest.value=look.coat==="fern";
      uniforms.hat.value.set(look.hat==='oat'?(girl?'#e9c276':'#859365'):pigment('hat'));
      fabric.color.copy(uniforms.hat.value);band.material.color.copy(fabric.color).multiplyScalar(.61);
      uniforms.cloth.value.set(look.coat==='field'?(girl?'#78916a':'#e4ab47'):pigment('coat'));
      for(const rib of jumper.children.slice(1,3))rib.material.color.copy(uniforms.cloth.value).multiplyScalar(.7);
      for(const cap of [...caps,...cuffs])cap.material.color.copy((girl&&!uniforms.knit.value)||look.coat==="fern"?new T.Color(1,.88,.63):uniforms.cloth.value);
      uniforms.leather.value.set(pigment('bag'));
      bagMaterial.color.copy(uniforms.leather.value);
      bagEdgeMaterial.color.copy(uniforms.leather.value).multiplyScalar(.78);
    }
    return {root,extras,pose,dress,hats,hairTop,model,bones,uniforms};
  }
  return {build};
})();

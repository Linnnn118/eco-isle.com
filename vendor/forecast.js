// 1.0 island environment presets and camera-relative weather particles
window.islandForecast=(scene)=>{
const T=THREE,night={value:0},random=Math.random;
  const scenes={
    spring:{label:'初春和风',season:'spring',weather:'clear',ground:'#a5bd64',leaves:'#a6cc6f',grass:'#a5c763',strength:.66,light:'#fff0cc',sky:'#d0e5d8',fog:'#cfdfda',cover:.08,direct:.86,ambient:1.08,density:.90,water:.92,fall:0,canopy:.57,wet:.18,ice:0,lamps:3},
    springRain:{label:'烟雨惊蛰',season:'spring',weather:'rain',ground:'#536d47',leaves:'#81a465',grass:'#6b9258',strength:.72,light:'#d4dfd8',sky:'#aabec0',fog:'#9aafb2',cover:.92,direct:.45,ambient:.96,density:1.65,water:.66,fall:1,canopy:.61,wet:.90,ice:0,lamps:2},
    summer:{label:'盛夏浓荫',season:'summer',weather:'clear',ground:'#72a443',leaves:'#327749',grass:'#69a947',strength:.34,light:'#fff4d6',sky:'#bfddd1',fog:'#c5d9e1',cover:.04,direct:1.15,ambient:.82,density:.94,water:1.15,fall:0,canopy:1,wet:0,ice:0,lamps:99},
    autumn:{label:'霜秋晴空',season:'autumn',weather:'clear',ground:'#c7a367',leaves:'#da863b',grass:'#b5a45b',strength:.85,light:'#ffdc9f',sky:'#bfdbde',fog:'#e1e2cd',cover:.10,direct:.98,ambient:1.03,density:.60,water:.99,fall:0,canopy:.78,wet:0,ice:0,lamps:7},
    autumnRain:{label:'梧桐秋雨',season:'autumn',weather:'rain',ground:'#74624c',leaves:'#8e7455',grass:'#807963',strength:.84,light:'#c5d2d4',sky:'#8b9ea3',fog:'#80969e',cover:1,direct:.37,ambient:.83,density:2.12,water:.47,fall:1,canopy:.35,wet:1,ice:0,lamps:3},
    winterSnow:{label:'暮雪寒林',season:'winter',weather:'snow',ground:'#ecf2f6',leaves:'#9aa99d',grass:'#aeb2a1',strength:.95,light:'#e8efff',sky:'#d4e0e8',fog:'#d9e4ec',cover:.88,direct:.56,ambient:1.18,density:1.45,water:.52,fall:2,canopy:.20,wet:0,ice:.92,lamps:8},
    winterSun:{label:'凛冬暖阳',season:'winter',weather:'clear',ground:'#9e825a',leaves:'#5b704d',grass:'#ad975e',strength:.86,light:'#ffe0aa',sky:'#c7dce3',fog:'#d9e4e5',cover:0,direct:.96,ambient:.88,density:.70,water:.87,fall:0,canopy:.19,wet:0,ice:0,lamps:6}
  };
    const skyVertex=`
    varying vec3 vDirection;
    void main(){vDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `;
  const skyFragment=`
    varying vec3 vDirection;
    uniform vec3 sunDirection;
    uniform float skyMist,cloudClock;
    float seed(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(seed(i),seed(i+vec2(1,0)),f.x),mix(seed(i+vec2(0,1)),seed(i+1.),f.x),f.y);
    }
    float cloud(vec2 p){return .54*noise(p)+.28*noise(p*2.17)+.18*noise(p*4.71);}
    float dome(vec2 p,vec2 center,vec2 radius){
      return 1.-length((p-center)/radius);
    }
    void main(){
      vec3 d=normalize(vDirection);
      float height=max(0.,d.y);
      vec3 color=mix(vec3(.70,.88,.95),vec3(.10,.48,.71),pow(height,.52));
      float azimuth=atan(d.x,d.z);
      float coverage=0.;
      vec3 cloudColor=vec3(0.);
      float pigment=cloud(d.xz*37.+height*vec2(24.,-13.));
      for(int i=0;i<8;i++){
        float n=float(i),f=seed(vec2(n,13.)),g=seed(vec2(n,8.));
        float center=n*.7854+(f-.5)*.48+cloudClock*(.003+g*.002);
        float angle=azimuth-center;
        float around=atan(sin(angle),cos(angle));
        vec2 uv=vec2(around,(height-.13-g*.23)*1.48);
        uv.x/=mix(.72,1.60,f);
        uv.y*=mix(.67,1.9,g);
        uv.y+=sin(uv.x*6.+n+cloudClock*.08)*.025;
        float shape=dome(uv,vec2(0.,-.025),vec2(.39,.12));
        shape=max(shape,dome(uv,vec2(-.217,.042),vec2(.156,.153)));
        shape=max(shape,dome(uv,vec2(-.094,.15),vec2(.142,.233+f*.11)));
        shape=max(shape,dome(uv,vec2(.028,.248),vec2(.139,.255+g*.10)));
        shape=max(shape,dome(uv,vec2(.169,.123),vec2(.159,.206)));
        shape=max(shape,dome(uv,vec2(.263,.038),vec2(.133,.134)));
        float alpha=smoothstep(-.05,.09,shape+(pigment-.49)*.19)*smoothstep(.016,.079,height);
        vec3 shade=mix(vec3(.51,.68,.77),vec3(1.,.985,.92),
          smoothstep(-.066,.19,uv.y+(pigment-.52)*.15-uv.x*.28));
        cloudColor=mix(cloudColor,shade,alpha);
        coverage=coverage+(1.-coverage)*alpha;
      }
      float vapor=coverage;
      color=color*(1.-vapor)+cloudColor;
      float sunDot=max(0.,dot(d,sunDirection));
      color+=vec3(.47,.38,.20)*pow(sunDot,20.)*(1.-vapor*.78);
      color+=vec3(1.,.88,.66)*pow(sunDot,240.)*.55*(1.-vapor);
      color+=vec3(.32,.20,.07)*pow(sunDot,7.)*.20*(1.-vapor);
      color=mix(color,vec3(1.,.98,.80),smoothstep(.993,.9982,sunDot)*(1.-vapor));
      gl_FragColor=vec4(mix(color,vec3(.76,.85,.87),skyMist),1.);
    }
  `;
  const cloudCover={value:0};
  const sky=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:skyVertex,fragmentShader:skyFragment,
    uniforms:{sunDirection:{value:new T.Vector3(-18,30,12).normalize()},skyMist:{value:.08},cloudClock:{value:0}}});
  sky.uniforms.islandNight=night;
  sky.uniforms.islandCloud=cloudCover;
  sky.fragmentShader='uniform float islandNight,islandCloud;\n'+sky.fragmentShader.replace(
    'gl_FragColor=vec4(mix(color,vec3(.76,.85,.87),skyMist),1.);',`
    float overcast=cloud(d.xz*5.7+vec2(height*2.,1.8));
    color=mix(color,mix(vec3(.41,.53,.62),vec3(.70,.76,.78),overcast),
      islandCloud*(.86+.14*overcast));
    vec3 skyDay=mix(color,mix(vec3(.76,.85,.87),vec3(.65,.72,.75),islandCloud),skyMist);
    vec3 skyNight=mix(vec3(.13,.21,.30),vec3(.017,.041,.09),pow(height,.52));
    skyNight+=vec3(.13,.17,.21)*(vapor*.24+islandCloud*(.16+overcast*.21));
    vec3 moonDirection=normalize(vec3(.18,.43,-1.));
    float lunar=dot(d,moonDirection);
    float lunarDisc=smoothstep(.99936,.99967,lunar);
    float moonShade=smoothstep(.99942,.99973,dot(d,normalize(vec3(.203,.445,-1.))));
    vec2 starCoord=vec2(azimuth,height)*vec2(189.,135.);
    vec2 starCell=floor(starCoord);
    vec2 starOffset=vec2(seed(starCell),seed(starCell+12.7))*.67+.165;
    float stars=(1.-smoothstep(.02,.13,distance(fract(starCoord),starOffset)))*
      smoothstep(.991,.999,seed(starCell+54.5))*smoothstep(.05,.30,height);
    float nightClear=(1.-islandCloud*.97)*(1.-vapor*.84);
    skyNight+=nightClear*(vec3(.84,.91,.96)*lunarDisc*(1.-moonShade*.88)+
      vec3(.25,.39,.55)*pow(max(0.,lunar),42.)*.38+stars*vec3(.72,.82,1.));
    skyNight=mix(skyNight,vec3(.17,.24,.31),skyMist*.66);
    gl_FragColor=vec4(mix(skyDay,skyNight,islandNight),1.);
  `);
  sky.needsUpdate=true;
  const dome=new T.Mesh(new T.SphereGeometry(600,48,28),sky);
  dome.renderOrder=-100;scene.add(dome);
  const drops=new Float32Array(1400*3);
  for(let i=0;i<drops.length;i++)drops[i]=random();
  const dropGeometry=new T.BufferGeometry();
  dropGeometry.setAttribute('position',new T.BufferAttribute(drops,3));
  const nearCenter=new T.Vector3();
  const overviewCenter=new T.Vector3(0,0,-84.5);
  const dropMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},center:{value:nearCenter},islandNight:night,form:{value:0},overview:{value:0}},
    vertexShader:`
      uniform float clock,form,overview;
      uniform vec3 center;
      varying float fade;
      void main(){
        float snow=step(1.5,form);
        float insects=step(3.5,form);
        float width=mix(35.,226.,overview);
        float height=mix(17.,47.,overview);
        float t=position.y-clock*mix(.83,.14,snow)*mix(1.,.57,overview);
        vec3 p=center+vec3((position.x-.5)*width,fract(t)*height,(position.z-.5)*width);
        p.y+=mix(-5.,.4,overview);
        p.x+=sin(clock*.9+position.z*12.+position.y*7.)*snow*mix(.52,3.,overview);
        p.y=mix(p.y,mix(center.y-1.7,.6,overview)+position.y*2.3+sin(clock+position.x*19.)*.32,insects);
        vec4 eye=viewMatrix*vec4(p,1.);
        fade=mix(.62,1.,smoothstep(.05,.48,fract(t)));
        fade*=mix(smoothstep(.38,1.6,-eye.z),1.,overview);
        fade*=mix(1.,pow(.5+.5*sin(clock*1.8+position.z*27.),3.)*.64,insects);
        gl_PointSize=mix(clamp(mix(100.,55.,snow)/max(.36,-eye.z),2.,22.),mix(6.,4.,snow),overview);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float form,islandNight;
      varying float fade;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float rain=(1.-smoothstep(.022,.13,abs(p.x+p.y*.28)))*(1.-smoothstep(.23,.50,abs(p.y)));
        float snow=1.-smoothstep(.17,.44,length(p));
        float flake=step(1.5,form);
        vec3 day=mix(vec3(.70,.88,.99),vec3(.97,.99,1.),flake);
        if(form>2.5&&form<3.5){
          snow=(1.-smoothstep(.72,.99,abs(p.x-p.y)*3.+abs(p.y)*1.7));
          day=mix(vec3(.83,.37,.08),vec3(.94,.68,.22),p.y+.5);
        }
        if(form>3.5)day=vec3(1.,.92,.36);
        gl_FragColor=vec4(day,mix(rain*.62,snow*.82,flake)*fade*mix(1.,.70,islandNight));
      }`
  });
  const precipitation=new T.Points(dropGeometry,dropMaterial);
  precipitation.frustumCulled=false;
  precipitation.renderOrder=14;
  precipitation.visible=false;

scene.add(precipitation);
scenes.summerRain={...scenes.springRain,season:'summer',label:'盛夏阵雨',density:1.9};
const keys={'春晴':'spring','春雨':'springRain','夏晴':'summer','夏雨':'summerRain','秋晴':'autumn','秋雨':'autumnRain','冬雪':'winterSnow','冬晴':'winterSun'};
return {precipitation,read(label,dark){
 const preset=keys[label]||'spring';
 return {...scenes[preset],sunTint:scenes[preset].light,preset,light:dark?'night':'day'};
},update(f,t,eye,walking,inside){
 night.value=f.darkness;
 dome.position.copy(eye);sky.uniforms.cloudClock.value=t;cloudCover.value=f.cover;
 sky.uniforms.skyMist.value=f.cover*.34;

 const form=f.fall||(f.preset==='autumn'?3:f.preset==='summer'&&night.value>.5?4:0);
 precipitation.visible=!!form&&!inside;
 dropMaterial.uniforms.clock.value=t;
 dropMaterial.uniforms.form.value=form;
 dropMaterial.uniforms.overview.value=Number(!walking);
 nearCenter.copy(eye);if(!walking)nearCenter.set(0,0,0);
 dropGeometry.setDrawRange(0,form===4?115:form===3?240:f.preset==='autumnRain'?1040:1400);
}};
};

(() => {
  const T=window.THREE;
  const {unit,terrain,R,elevation}=window.GlobeTerrain;
  const props=window.GlobeProps;
  function openGlobe() {
    if (window.__islandSkipIntro) return false;
    let renderer;
    try {
      renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
    } catch {
      return false;
    }
    const cover=document.querySelector('#opening'),stage=document.querySelector('#opening-stage');
    const prompt=document.querySelector('#opening-prompt');
    const cloudVeil=document.createElement('div');
    cloudVeil.className='opening-cloud-veil';
    cover.append(cloudVeil);
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1));
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.03;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    const scene=new T.Scene();
    const oil=window.createGlobeOilPass(renderer);
    scene.background=new T.Color('#f5efe5');
    const camera=new T.PerspectiveCamera(38,1,.3,1800);
    stage.append(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden','true');
    const earth=new T.Group();
    earth.name='Micro globe';
    scene.add(earth);
    const terrainLayer=terrain(earth);

    // Geographic containment at a finer resolution around the camera target.
    const asia=window.globeCoastlines.filter(shape=>shape.coordinates.some(ring=>ring.some(([x,y])=>x>43&&x<153&&y>-22&&y<75)));
    const relevant=asia.map(shape=>({
      shape,bounds:d3.geoBounds(shape)
    }));
    function isOnLand([lon,lat]) {
      return relevant.some(({shape,bounds:[[x0,y0],[x1,y1]]})=>
        (x0<=x1?lon>=x0&&lon<=x1:lon>=x0||lon<=x1)&&lat>=y0&&lat<=y1&&d3.geoContains(shape,[lon,lat]));
    }
    const districtSite=props.citySite(isOnLand);
    const cityAnchor=unit(...districtSite).multiplyScalar(R+elevation(...districtSite)+.10);
    let city=null,idleBuild=0;
    const prepareCity=()=>{
      if(!paused&&!city){
        city=props.city(earth,districtSite);
        city.group.visible=false;
      }
    };
    const trees=props.vegetation(earth,isOnLand);
    const atmosphere=props.clouds(scene);

    const worldUp=new T.Vector3(0,1,0);
    const wideDirection=unit(104,28);
    const right=worldUp.clone().cross(wideDirection).normalize();
    const up=wideDirection.clone().cross(right).normalize();
    const key=new T.DirectionalLight('#fff1ca',4.50);
    key.name='Upper-left side/back key';
    key.position.copy(right).multiplyScalar(-190).addScaledVector(up,205).addScaledVector(wideDirection,-37);
    key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    key.shadow.camera.left=-124;key.shadow.camera.right=124;
    key.shadow.camera.top=124;key.shadow.camera.bottom=-124;
    key.shadow.camera.near=.5;key.shadow.camera.far=460;
    key.shadow.normalBias=.28;key.shadow.bias=-.00021;
    key.shadow.radius=3.2;
    const fill=new T.HemisphereLight('#e9f1fc','#758e84',1.08);
    fill.name='Soft ambient bounce';
    const bounce=new T.DirectionalLight('#d6e8ff',.61);
    bounce.name='Broad studio bounce';
    bounce.position.copy(wideDirection).multiplyScalar(240).addScaledVector(right,-90).addScaledVector(up,95);
    const reflectedSun=new T.DirectionalLight('#fff0c6',0);
    reflectedSun.name='Shanghai · warm reflected sunlight';
    reflectedSun.position.copy(cityAnchor).multiplyScalar(2.3).addScaledVector(right,-90).addScaledVector(up,42);
    reflectedSun.target.position.copy(cityAnchor);
    scene.add(key,key.target,fill,bounce,reflectedSun,reflectedSun.target);

    const shadowOpacity={value:1};
    const shadow=new T.Mesh(new T.PlaneGeometry(250,68),new T.ShaderMaterial({
      name:'Studio ground · analytic soft shadow',transparent:true,depthWrite:false,
      uniforms:{shadowOpacity},
      vertexShader:`varying vec2 p;
        void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float shadowOpacity;
        void main(){float a=pow(max(0.,1.-length(p-.5)*2.),2.8);
          gl_FragColor=vec4(.30,.23,.16,a*.34*shadowOpacity);
          #include <colorspace_fragment>
        }`
    }));
    shadow.position.copy(up).multiplyScalar(-126).addScaledVector(right,20).addScaledVector(wideDirection,-36);
    shadow.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,wideDirection));
    scene.add(shadow);

    const cloudSeeds=[[-116,46,32,34],[-109,-22,65,37],[-24,112,40,33],
      [107,56,24,29],[113,-21,45,29],[124,-68,23,42],[71,-106,17,30]];
    const banks=cloudSeeds.map(([x,y,z,size],i)=>{
      const bank=atmosphere.cluster('Orbit cloud '+(i+1),size,12);
      const base=right.clone().multiplyScalar(x).addScaledVector(up,y).addScaledVector(wideDirection,z);
      bank.position.copy(base);
      bank.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,wideDirection));
      return {bank,base};
    });
    const passage=Array.from({length:18},(_,i)=>atmosphere.cluster('Flight cloud '+(i+1),10+i%5*2.75,9));
    passage.forEach(bank=>{bank.visible=false;});
    const screenName=document.createElement('div');
    screenName.className='globe-city-label';
    screenName.textContent='Shanghai';
    stage.append(screenName);
    const labelPoint=new T.Vector3(),focusPoint=new T.Vector3();
    const wideEye=wideDirection.clone().multiplyScalar(504);
    const nearDirection=unit(116,23);
    const groundNormal=cityAnchor.clone().normalize();
    const approach=nearDirection.clone().addScaledVector(groundNormal,-nearDirection.dot(groundNormal)).normalize();
    const nearEye=cityAnchor.clone().addScaledVector(groundNormal,38).addScaledVector(approach,40);
    const nearForward=cityAnchor.clone().sub(nearEye).normalize();
    const nearRight=nearForward.clone().cross(groundNormal).normalize();
    const nearFocus=cityAnchor.clone().addScaledVector(nearRight,7.6).addScaledVector(groundNormal,1.55);
    const diveEye=nearEye.clone().lerp(cityAnchor,.10);
    let frame,start=null,previousPaint=-Infinity,paused=false,closeShadow=false;
    let needsIdleFrame=true,renderQuality=1,slowFrames=0;
    const flightStart=performance.now();
    const progress=(current,min,max)=>T.MathUtils.smoothstep(current,min,max);
    function resize() {
      const w=stage.clientWidth||innerWidth,h=stage.clientHeight||innerHeight;
      camera.aspect=w/h;
      camera.fov=camera.aspect<1.25?49:38;
      camera.updateProjectionMatrix();
      renderer.setSize(w,h,false);
      oil.resize(w,h,renderQuality);
      needsIdleFrame=true;
    }
    addEventListener('resize',resize);
    resize();
    function draw(seconds,elapsed) {
      cloudVeil.style.opacity=String(progress(elapsed,9.95,11.62)*.78);
      const zoom=progress(elapsed,0,5.8), dive=progress(elapsed,6.05,11.75);
      earth.position.copy(up).multiplyScalar((reduce?0:Math.sin(seconds*1.13)*2.1)*(1-zoom));
      camera.position.copy(wideEye).lerp(nearEye,zoom).lerp(diveEye,dive*.88);
      camera.up.copy(worldUp).lerp(groundNormal,progress(zoom,.23,.98)).normalize();
      camera.lookAt(new T.Vector3().copy(nearFocus).multiplyScalar(zoom));
      camera.updateMatrixWorld();
      terrainLayer.userData.setCoastalLight(progress(zoom,.28,.96));
      renderer.toneMappingExposure=1.03+progress(zoom,.45,1)*.11;
      reflectedSun.intensity=progress(zoom,.52,1)*.77;
      if(zoom>.17&&!city)prepareCity();
      if(city)city.group.visible=zoom>.17;
      trees.setDensity(zoom);
      trees.setOpeningScale(1+.20*(1-progress(zoom,.02,.59))-.36*progress(zoom,.61,1));
      shadow.visible=zoom<.77;
      shadowOpacity.value=1-progress(zoom,.22,.77);
      banks.forEach(({bank,base},i)=>{
        const opacity=1-progress(zoom,.58,.99);
        bank.visible=opacity>.001;
        bank.userData.setDensity(opacity*1.24);
        bank.position.copy(base).addScaledVector(right,Math.sin(seconds*.51+i)*3.2);
        bank.scale.setScalar(1.12+zoom*.29);
      });
      passage.forEach((bank,i)=>{
        const enters=5.05+i*.205;
        const density=progress(elapsed,enters,enters+2.12);
        bank.visible=density>.001;
        if(!bank.visible)return;
        bank.userData.setDensity(density*(.35+.65*progress(elapsed,6.8,10.96))*(1-.86*progress(elapsed,enters+4.1,enters+5.2)));
        const a=i*2.399;
        const drift=progress(elapsed,enters,enters+5.2);
        const forward=new T.Vector3().copy(nearFocus).sub(camera.position).normalize();
        const across=new T.Vector3().crossVectors(forward,camera.up).normalize();
        const vertical=new T.Vector3().crossVectors(across,forward).normalize();
        bank.position.copy(camera.position).addScaledVector(forward,64-54*drift)
          .addScaledVector(across,Math.cos(a)*(i<10?21+i%4*3:7+i%3*3)*(1-.48*drift)+1.8*Math.sin(a+drift*2.))
          .addScaledVector(vertical,Math.sin(a)*(i<10?13:6)*(1-.38*drift)-2.2);
        bank.quaternion.copy(camera.quaternion);
        bank.scale.setScalar(.64+drift*.34);
      });
      labelPoint.copy(cityAnchor).addScaledVector(nearRight,3.7).addScaledVector(groundNormal,4.75).project(camera);
      screenName.style.transform=`translate(${(labelPoint.x*.5+.5)*stage.clientWidth}px,${(-labelPoint.y*.5+.5)*stage.clientHeight}px)`;
      screenName.style.opacity=String(progress(zoom,.54,.90)*(1-progress(dive,.09,.47)));
      if(zoom>.79 && !closeShadow) {
        closeShadow=true;
        const target=cityAnchor.clone();
        key.position.add(target);
        key.target.position.copy(target);
        key.shadow.camera.left=-38;key.shadow.camera.right=38;
        key.shadow.camera.top=38;key.shadow.camera.bottom=-38;
        key.shadow.camera.updateProjectionMatrix();
        key.shadow.normalBias=.075;
        renderer.shadowMap.needsUpdate=true;
      }
      focusPoint.copy(wideDirection).multiplyScalar(R*.69)
        .lerp(cityAnchor.clone().addScaledVector(groundNormal,2.4),zoom);
      const distance=-focusPoint.applyMatrix4(camera.matrixWorldInverse).z;
      oil.render(scene,camera,distance,zoom,seconds);
    }
    async function reveal() {
      if(paused)return;
      paused=true;
      cancelAnimationFrame(frame);
      if(idleBuild)window.cancelIdleCallback?.(idleBuild);
      removeEventListener('resize',resize);
      cloudVeil.style.opacity=reduce?'0':'.78';
      await window.enterIsland(cover,reduce||!!cover.dataset.dressing);
      const resources=new Set();
      scene.traverse(object=>{
        if(object.geometry)resources.add(object.geometry);
        if(Array.isArray(object.material))object.material.forEach(m=>resources.add(m));
        else if(object.material)resources.add(object.material);
        if(object.isInstancedMesh)object.dispose();
      });
      resources.forEach(resource=>resource.dispose());
      atmosphere.templates.forEach(material=>material.dispose());
      key.shadow.map?.dispose();
      oil.dispose();
      renderer.dispose();
    }
    function tick(now) {
      if(paused)return;
      if(start===null){
        if(needsIdleFrame){
          draw(0,0);
          needsIdleFrame=false;
        }
        if(!reduce)renderer.domElement.style.transform=`translateY(${Math.sin((now-flightStart)/1120)*3}px)`;
      }else{
        const elapsed=(now-start)/1000*1.35;
        if(elapsed>11.3){reveal();return;}
        if(now-previousPaint>30){
          const gap=now-previousPaint;
          previousPaint=now;
          if(elapsed>.4 && gap<170){
            slowFrames=gap>48?Math.min(20,slowFrames+1):Math.max(0,slowFrames-1);
            if(slowFrames>=8 && renderQuality>.76){
              renderQuality=Math.max(.76,renderQuality*.90);
              oil.resize(stage.clientWidth,stage.clientHeight,renderQuality);
              slowFrames=0;
            }
          }
          draw((now-flightStart)/1000,elapsed);
        }
      }
      frame=requestAnimationFrame(tick);
    }
    function enter() {
      if(start!==null||paused)return;
      start=performance.now();
      renderer.domElement.style.transform='';
      if(reduce||cover.dataset.dressing){reveal();return;}
      prompt.style.opacity='0';
      cover.style.cursor='default';
    }
    cover.addEventListener('click',enter);
    cover.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();enter();}
    });
    draw(0,0);
    document.querySelector('#opening-poster')?.remove();
    idleBuild=window.requestIdleCallback?.(prepareCity,{timeout:2200})||0;
    needsIdleFrame=false;
    frame=requestAnimationFrame(tick);
    cover.dataset.ready='true';
    if(cover.dataset.enterRequested)enter();
    return true;
  }
  window.startGlobeThree=openGlobe;
})();

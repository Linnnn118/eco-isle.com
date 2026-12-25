/* 3D island world for 潮汐手记 3.0.
   The old game's sea, grove and animal sculptures are reused; the 3.0 grid,
   grading and arrivals are driven by the engine in app.js. */
(function () {
  'use strict';

  const T = window.THREE;
  const CELL = 1.2;
  const SEA_LEVEL = -0.30;
  const BLOCK = 5;
  const SEGMENTS = 384;
  const FOV = 42;

  const SURF_DEFS = {
    bare: [0.035, '#d7bf88'],
    fresh: [-0.12, '#4e9fca'],
    tidal: [-0.42, '#3d8fa5'],
    stream: [-0.13, '#63b4cd'],
    mud: [0.00, '#b49b72'],
    mudflat: [-0.18, '#a8926d'],
    aquatic: [-0.14, '#4e9fca'],
    rock: [0.15, '#96958a'],
    grass: [0.10, '#a8cc76'],
    flower: [0.10, '#c9cf80'],
    shrub: [0.11, '#8fac60'],
    broadleaf: [0.13, '#748f59'],
    mixed: [0.13, '#718654'],
    bamboo: [0.11, '#8ca962'],
    reed: [0.04, '#a5a168'],
    paddy: [-0.06, '#87b98e'],
    dryfarm: [0.06, '#c8b37a'],
    stone: [0.15, '#96948a'],
    deadwood: [0.07, '#7d5e43'],
    leaf: [0.06, '#a98754'],
    oldtree: [0.14, '#607e50'],
    house: [0.14, '#b1946d'],
    wall: [0.13, '#8d8b80'],
    lamp: [0.13, '#c2b16b'],
    groundcover: [0.09, '#76975b'],
    saltmarsh: [0.06, '#9b9d66'],
    vine: [0.11, '#5f8257'],
  };
  const WATER_NAMES = new Set(['fresh', 'tidal', 'stream', 'aquatic']);
  const GROUND_PLANT_TYPES = new Set(['bamboo','paddy','dryfarm','grass','flower','reed','saltmarsh','aquatic','groundcover','vine']);
  // A thin animated surface sits over the sunken terrain colours. The water
  // line is deliberately above the terrain's small dune ripple so mud, stones
  // and plant bases stay partly submerged instead of poking through the pond.
  const WATER_STYLES = {
    fresh: { y: 0.010, color: [0.24, 0.56, 0.71] },
    stream: { y: 0.000, color: [0.30, 0.67, 0.79] },
    paddy: { y: 0.070, color: [0.35, 0.54, 0.37] },
    aquatic: { y: 0.010, color: [0.24, 0.56, 0.71] },
  };

  const smoothstep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  let container, renderer, scene, camera, canvas;
  let typeKeys, typeIndex;
  let surface = [];
  let currentGrid = null;
  let currentPlantKinds = null;
  let currentSize = 0;
  let worldWidth = 0;
  let forecast, lantern, darkness=0, morningFrost=0;
  let currentCondition = '春晴';
  let currentSeason = '春晴';
  let currentNight = false;
  let lampLights = [], lampGlassMaterial = null, lampHaloMaterial = null, lampPoolMaterial = null;
  let lampAuraMaterial = null, windowHaloMaterial = null, windowAuraMaterial = null;
  let lyraSpotsCache = null;
  let canopyTreeSites = [], canopyShrubSites = [];
  let cellTreeSite = new Int32Array(0);
  let currentStackShrub = null, currentStackGround = null;
  let speciesRoot = null;
  let behaviorLightsGroup = null, behaviorFollow = null, behaviorLightsModel = null;
  let behaviorLightsId = null, behaviorLightsUntil = 0;
  let lyraActor = null, lyraGreetAt = -99, lyraNearby = false;

  let terrainGeo, terrainMesh, terrainMaterial, terrainColor;
  let sea, seaUniform;

  let treeRoot, customRoot, animalRoot, cabinRoot, waterRoot, animalDecorRoot, shelterRoot;
  const coverSites = [];
  let coverRevision = 0;
  const shelterFx = new Map();
  // Medium rocks are placed inside their cells, so a footprint test on the grid
  // alone lets the player clip their visible stone. Keep their real circles.
  const rockObstacles = [];
  const groveCenters=[],plantBodies=new Map();
  function indexPlant(site,r){
    const i=Math.floor(site.x/CELL+currentSize/2),j=Math.floor(site.z/CELL+currentSize/2);
    for(let x=i-1;x<=i+1;x++)for(let y=j-1;y<=j+1;y++){
      const k=y*currentSize+x;
      if(!plantBodies.has(k))plantBodies.set(k,[]);
      plantBodies.get(k).push([site.x,site.z,r*r]);
    }
  }
  const perches=new Map();
  const magpieNests=new Map();
  let swallowNestMounts = new Set();
  let waterMesh = null, waterMaterial = null;
  let waterUniform = null;
  let sun, hemi, marker, markerMaterial, cabinGroup, cabinModel;
  let raycaster, pickPlane, hoverRay;
  let orbit, savedOrbit, topView = false;
  let brush = { cell: null, size: 3, visible: false };
  let animals = new Map();
  let maxGuide = null;
  let clockLast = 0, elapsed = 0;
  let resizeObserver = null;
  let walking = false, roomReturn=null;
  // QA / photo-mode freeze. The render loop keeps drawing; simulation time stops.
  let portraitModel=null, paused = false;
  let focusSaved = null, activeFocus = null;
  let exitCue;
  function showExitCue(){
    if(!exitCue){
      exitCue=new T.Group();
      exitCue.scale.setScalar(1/5.5);
      const shape=new T.Shape();
      const outline=[[-.78,.009],[-.034,.009],[-.148,.111],[-.135,.125],[0,0],[-.135,-.125],[-.148,-.111],[-.034,-.009],[-.78,-.009]];
      shape.moveTo(...outline[0]);
      for(const point of outline.slice(1))shape.lineTo(...point);
      shape.closePath();
      const arrow=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.018,bevelSize:.002,bevelThickness:.002,bevelSegments:3}),[new T.MeshBasicMaterial({color:0xffffff}),new T.MeshBasicMaterial({color:0xc9d5dc})]);
      exitCue.add(arrow);
      const c=document.createElement("canvas");c.width=512;c.height=768;
      const ctx=c.getContext("2d");
      ctx.translate(256,512);ctx.scale(480,-480);ctx.translate(.39,0);
      ctx.beginPath();for(const point of outline)ctx.lineTo(...point);ctx.closePath();
      ctx.fillStyle=ctx.shadowColor="white";
      for(const blur of [16,6]){ctx.shadowBlur=blur;ctx.fill();}
      ctx.resetTransform();ctx.font='300 212px "Island Handwriting","LXGW WenKai",KaiTi,cursive';ctx.textAlign="center";
      ctx.shadowBlur=7;ctx.fillText("出口",256,416);
      const label=new T.Mesh(new T.PlaneGeometry(512/480,768/480),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));
      label.position.set(-.39,128/480,-.009);exitCue.add(label);
      exitCue.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(
        new T.Vector3(...ROOM_VIEW.position),new T.Vector3(...ROOM_VIEW.target),new T.Vector3(0,1,0)));
    }
    cabinModel.group.add(exitCue);exitCue.position.set(0,1.22,2.08);
  }
  function enterRoom(onFoot=false){
    if(cabinModel && !roomReturn)showExitCue();
    if(!cabinModel || roomReturn) return;
    cancelGuide();
    cabinModel.open=onFoot;
    treeRoot.visible=customRoot.visible=animalDecorRoot.visible=false;
    if(shelterRoot)shelterRoot.visible=false;

    roomReturn={walking,x:walk.x,z:walk.z,yaw:walk.yaw,pitch:walk.pitch};
    walking=true;
    const p=cabinModel.group.localToWorld(new T.Vector3(0,0,.65));
    if(!onFoot){
      Object.assign(walk,{x:p.x,z:p.z,yaw:cabinGroup.rotation.y,pitch:-.12});
    }else{
      walk.x=p.x;walk.z=p.z;
    }
    walk.keys.clear();
    lyraActor?.summonInside?.(currentNight);
    window.dispatchEvent(new CustomEvent('cabin-crossing',{detail:true}));
    marker.visible=false;
    camera.fov=onFoot?62:71;
    camera.updateProjectionMatrix();
    updateWalkCamera();
  }
  function exitRoom(onFoot=false){
    if(!roomReturn)return;
    treeRoot.visible=customRoot.visible=animalDecorRoot.visible=true;
    if(shelterRoot)shelterRoot.visible=true;
    exitCue?.parent?.remove(exitCue);
    const old=roomReturn;
    roomReturn=null;
    lyraActor?.releaseFromPlayer?.(currentNight);
    if(!onFoot){
      Object.assign(walk,{x:old.x,z:old.z,yaw:old.yaw,pitch:old.pitch});
      walk.keys.clear();
    }
    window.dispatchEvent(new CustomEvent('cabin-crossing',{detail:false}));
    if(!onFoot&&!old.walking)toggleWalking(false);
    else follow(true);

  }
  function hitsShelf(x,y){
    return screenRay(x,y).intersectObject(cabinModel.bookshelf).length>0;
  }
  function hitsWallMap(x,y){
    return screenRay(x,y).intersectObject(cabinModel.wallMap).length>0;
  }
  const walk = { x: 0, z: 0, yaw: 0, pitch: -.04, eye: 1.16, keys: new Set() };

  function hexToColor(hex) {
    const c = new T.Color(hex);
    return [c.r, c.g, c.b];
  }

  function buildSurfaces() {
    surface = typeKeys.map(name => {
      const def = SURF_DEFS[name] || [0.02, '#c8b07b'];
      const [r, g, b] = hexToColor(def[1]);
      return { height: def[0], r, g, b, water: WATER_NAMES.has(name) };
    });
  }

  function createSea() {
    const geo = new T.PlaneGeometry(2400, 2400, 300, 300).rotateX(-Math.PI / 2);
    seaUniform = { sunX:{value:-18}, span:{value:180}, bed:{value:null}, coast:{value:null}, t: { value: 0 }, dark: { value: 0 } };
    const mat = new T.ShaderMaterial({
      uniforms: seaUniform,transparent:true,depthWrite:false,
      vertexShader: `
        varying vec3 p;
        uniform float t;
        void main() {
          p = position;
          p.y += .014 * sin(p.x * .57 + p.z * .39 + t * .72);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        varying vec3 p;
        uniform float t, dark; uniform sampler2D coast,bed; uniform float span,sunX;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise2(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
        }
        vec3 oceanColor(vec2 p, float time) {
          float swell = noise2(p * .085 + vec2(time * .028, 0.));
          vec2 q = p + vec2(swell * 1.7, noise2(p * .15) * 2.);
          float chop=noise2(q*.71+vec2(.13,-.17)*time);
          vec2 wind=mat2(.96,.28,-.28,.96)*q;
          wind.y+=chop*.47;
          float ripple=noise2(wind*vec2(.84,5.6)+vec2(.19,-.92)*time);
          float fine=noise2((wind+chop*.09)*vec2(2.2,13.3)+vec2(-.41,1.27)*time);
          float slope=ripple*.57+fine*.3+chop*.13;
          float sparkle=smoothstep(.69,.88,slope)*(1.-smoothstep(.18,1.2,length(fwidth(wind))));
          vec3 blue=mix(vec3(.045,.32,.54),vec3(.16,.64,.76),swell*.64+chop*.36);
          return blue+(slope-.5)*vec3(.19,.26,.29)+sparkle*vec3(.68,.73,.69)*(1.-.32*smoothstep(7.,38.,cameraPosition.y));
        }
        void main() {
          vec3 c = oceanColor(p.xz, t);
          vec2 uv = p.xz / span + .5;
          float outside=max(abs(uv.x-.5),abs(uv.y-.5));
          vec2 texel=vec2(1./${SEGMENTS+1}.);
          float floorHeight=texture2D(bed,mix(texel*.5,1.-texel*.5,uv)).r*.6-.2;
          float waterDepth=mix(p.y-floorHeight,.3,smoothstep(.499,.51,outside));
          float d = texture2D(coast,uv).r * 10. + 0.5 * noise2(p.xz*1.7+t*.23);
          d+=max(0.,outside-.5)*span;
          float shoal = 1.-smoothstep(.1,9.5,d+1.2*(noise2(p.xz*.28)-.5));
          float reef=noise2(p.xz*.37+noise2(p.xz*.9)*.68);
          float depth=shoal*(.62+.38*reef);
          float lace=abs(noise2(p.xz*1.35+t*.14)-noise2(p.zx*1.62-t*.12));
          c+=depth*(mix(vec3(.02,.21,.16),vec3(.43,.37,.18),reef)
             +.055*(1.-smoothstep(.0,.054,lace)));
          c=mix(c,vec3(.77,.86,.72),.48*(1.-smoothstep(.1,1.8,d)));
          float lowSun=sin(dark*3.14159)*smoothstep(.21,.4,dark);
          vec2 sight=normalize(p.xz-cameraPosition.xz+vec2(.001));
          float path=pow(max(0.,dot(sight,normalize(vec2(sunX,12.)))),18.);
          c+=lowSun*vec3(.86,.36,.12)*path*smoothstep(.42,.78,c.g);
          float horizon=smoothstep(50.,270.,distance(cameraPosition.xz,p.xz));
          c=mix(c,vec3(.46,.78,.87),horizon*.84);
          float swash=.039+.026*sin(t*1.17+noise2(p.xz*.58)*4.)+.016*(reef-.5);
          float crest=abs(waterDepth-swash)*17.;
          float foam = 1.-smoothstep(.08,.54,crest);
          foam*=1.-smoothstep(.075,.112,waterDepth);
          c = mix(c,vec3(.97,1.,.94),min(1.,foam)*smoothstep(.26,.82,noise2(p.xz*1.42+t*.19))*.72);
          // Fully cover the submerged terrain before its rectangular boundary.
          float opacity=smoothstep(-.008,.098,waterDepth+.012*(reef-.5));
          opacity=mix(opacity,1.,smoothstep(1.2,3.8,d));
          gl_FragColor=vec4(mix(c,c*vec3(.22,.32,.48),dark),max(opacity,foam*.42*smoothstep(0.,.05,waterDepth)));
        }`,
    });
    sea = new T.Mesh(geo, mat);
    sea.renderOrder=-1;
    sea.position.y = SEA_LEVEL;
    sea.frustumCulled = false;
    scene.add(sea);
  }

  function createWorldGroups() {
    treeRoot = new T.Group();
    customRoot = new T.Group();
    animalRoot = new T.Group();
    cabinRoot = new T.Group();
    waterRoot = new T.Group();
    animalDecorRoot = new T.Group();
    shelterRoot = new T.Group();
    scene.add(treeRoot, customRoot, animalRoot, cabinRoot, waterRoot, animalDecorRoot, shelterRoot);
    window.world = treeRoot;
  }

  function setupLighting() {
    hemi = new T.HemisphereLight(0xfff8da, 0x87b4ae, 1.75);
    sun = new T.DirectionalLight(0xfff1d2, 2.2);
    sun.position.set(-18, 30, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.009;
    sun.shadow.bias = -0.00006;
    lantern=new T.PointLight(0xffe7b2,0,5.5,1.7);
    scene.add(hemi,sun,lantern);
    applyLighting();
  }

  function ensureLampMaterials() {
    if (lampGlassMaterial) return;
    lampGlassMaterial = new T.MeshStandardMaterial({
      color: 0xffd18a, emissive: 0xff963c, emissiveIntensity: .25, roughness: .45,
    });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,236,186,.98)');
    gradient.addColorStop(.24, 'rgba(255,188,98,.68)');
    gradient.addColorStop(.58, 'rgba(255,163,73,.22)');
    gradient.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    lampHaloMaterial = new T.SpriteMaterial({
      map: texture, color: 0xffc67f, transparent: true, opacity: .18,
      depthWrite: false, blending: T.AdditiveBlending, fog: false,
    });
    lampPoolMaterial = new T.MeshBasicMaterial({
      map: texture, color: 0xffb868, transparent: true, opacity: .09,
      depthWrite: false, blending: T.AdditiveBlending, fog: false,
    });
    // A second, much softer halo sits behind the lantern and makes the night
    // light read as an aura rather than a hard sprite.
    const auraCanvas = document.createElement('canvas');
    auraCanvas.width = auraCanvas.height = 128;
    const auraCtx = auraCanvas.getContext('2d');
    const auraGradient = auraCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
    auraGradient.addColorStop(0, 'rgba(255,243,211,.70)');
    auraGradient.addColorStop(.28, 'rgba(255,211,137,.32)');
    auraGradient.addColorStop(.62, 'rgba(255,177,96,.10)');
    auraGradient.addColorStop(1, 'rgba(255,150,60,0)');
    auraCtx.fillStyle = auraGradient;
    auraCtx.fillRect(0, 0, 128, 128);
    const auraTexture = new T.CanvasTexture(auraCanvas);
    auraTexture.colorSpace = T.SRGBColorSpace;
    lampAuraMaterial = new T.SpriteMaterial({
      map: auraTexture, color: 0xffc17a, transparent: true, opacity: 0,
      depthWrite: false, blending: T.AdditiveBlending, fog: false,
    });
    windowHaloMaterial = new T.SpriteMaterial({
      map: texture, color: 0xffd18e, transparent: true, opacity: 0,
      depthWrite: false, blending: T.AdditiveBlending, fog: false,
    });
    windowAuraMaterial = new T.SpriteMaterial({
      map: auraTexture, color: 0xffc98f, transparent: true, opacity: 0,
      depthWrite: false, blending: T.AdditiveBlending, fog: false,
    });
  }
  function applyLampLighting() {
    const night = currentNight;
    if (lampGlassMaterial) lampGlassMaterial.emissiveIntensity = night ? 2.1 : .16;
    if (lampHaloMaterial) lampHaloMaterial.opacity = night ? .88 : .08;
    if (lampAuraMaterial) lampAuraMaterial.opacity = night ? .30 : 0;
    if (windowHaloMaterial) windowHaloMaterial.opacity = night ? .58 : 0;
    if (windowAuraMaterial) windowAuraMaterial.opacity = night ? .16 : 0;
    if (lampPoolMaterial) lampPoolMaterial.opacity = night ? .36 : .035;
    for (const { light, base } of lampLights) light.intensity = night ? base : 0;
  }
  function applyLighting() {
    if (!sun) return;
    if (currentNight) {
      hemi.intensity = 0.58;
      hemi.color.set(0x7d9bb8);
      hemi.groundColor.set(0x263a48);
      sun.intensity = 0.42;
      sun.color.set(0x94bcff);
      scene.background = new T.Color(0x1d303e);
      scene.fog = new T.FogExp2(0x223747, 0.0042);
      seaUniform.dark.value = 1;
    } else {
      hemi.intensity = 1.75;
      hemi.color.set(0xfff8da);
      hemi.groundColor.set(0x87b4ae);
      sun.intensity = 2.2;
      sun.color.set(0xfff1d2);
      scene.background = new T.Color(currentSeason === '冬晴' ? 0x91c7d5 : 0x8fd0d5);
      scene.fog = new T.FogExp2(currentSeason === '冬晴' ? 0xc8dfe0 : 0xa9d5cf, 0.0025);
      seaUniform.dark.value = 0;
    }
    if(matCache.hutWindow){
      matCache.hutWindow.color.setHex(currentSeason.endsWith('雨')?0x94a9af:0xf1cf8b);
      matCache.hutWindow.emissiveIntensity=currentNight?1.15:currentSeason==='冬雪'?.78:.06;
    }
    if(forecast)setDusk(currentNight?1:0);
    if (matCache.hutDoorLamp) matCache.hutDoorLamp.emissiveIntensity = currentNight ? 1.35 : .06;
    applyLampLighting();
    if (cabinModel?.setClimate) {
      cabinModel.setClimate({
        light: currentNight ? 'night' : 'day',
        season: seasonKey(currentSeason),
        weather:currentSeason.endsWith('雨')?'rain':currentSeason.endsWith('雪')?'snow':'clear',
      });
    }
  }

  function seasonKey(label) {
    if (label.startsWith('夏')) return 'summer';
    if (label.startsWith('秋')) return 'autumn';
    if (label.startsWith('冬')) return 'winter';
    return 'spring';
  }

  function updateShadowBounds() {
    if (!sun || !currentSize) return;
    const extent = worldWidth * .72;
    Object.assign(sun.shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent,
      near: -extent, far: extent + 65,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
  }

  function initTerrainMesh() {
    if (terrainMesh) {
      scene.remove(terrainMesh);
      terrainGeo?.dispose();
      terrainMesh = null;
    }
    worldWidth = currentSize * CELL;
    const geo = new T.PlaneGeometry(worldWidth, worldWidth, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    terrainGeo = geo;
    terrainMaterial?.dispose();
    terrainMaterial = new T.MeshLambertMaterial({ vertexColors: true });
    seaUniform.span.value=worldWidth;
    seaUniform.bed.value?.dispose();
    const bed=new T.DataTexture(new Uint8Array(count),SEGMENTS+1,SEGMENTS+1,T.RedFormat);
    bed.minFilter=bed.magFilter=T.LinearFilter;
    seaUniform.bed.value=bed;
    geo.setAttribute('shade',new T.BufferAttribute(new Float32Array(count),1));
    terrainMaterial.onBeforeCompile=shader=>{
      shader.uniforms.nightShade=seaUniform.dark;
      shader.uniforms.tide=seaUniform.t;
      shader.vertexShader='attribute float shade; varying float cover; varying vec3 land;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nland=position; cover=shade;');
      shader.fragmentShader='varying float cover; uniform float nightShade; varying vec3 land; uniform float tide;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 xy=land.xz;
        float relief=sin(xy.x*9.+sin(xy.y*6.))*cos(xy.y*11.+sin(xy.x*4.));
        float grain=fract(sin(dot(floor(xy*94.),vec2(13.17,71.4)))*4375.31)-.5;
        float nearView=1.-smoothstep(.006,.045,length(fwidth(xy)));
        float h=land.y-(${SEA_LEVEL});
        float wet=1.-smoothstep(.01,.135,h+.017*relief+.022*sin(tide*1.17+xy.x*.8+xy.y));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.78,.83),wet);
        diffuseColor.rgb*=1.+.048*relief+nearView*.19*grain;
        // Expose the gravel bed through the shallow water.
        float pool=smoothstep(-.31,-.19,land.y)*(1.-smoothstep(-.055,.085,land.y));
        vec2 cell=xy*17.+vec2(sin(xy.y*3.7),cos(xy.x*4.1))*.43;
        float dist=2.;
        if(pool>.001 && nearView>.01){
          for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
            vec2 offset=vec2(float(i),float(j)),key=floor(cell)+offset;
            vec2 center=.12+.76*fract(sin(vec2(dot(key,vec2(73.3,91.7)),dot(key,vec2(149.7,23.3))))*43758.54);
            dist=min(dist,length(offset+center-fract(cell)));
          }
        }
        float gravel=(1.-smoothstep(.06,.57,dist))*nearView;
        float caustic=sin(dot(cell,vec2(.53,.34))+tide*.86+gravel)+cos(dot(cell,vec2(.29,-.72))-tide*.6+sin(cell.x*.27));
        vec3 sand=mix(vec3(.22,.23,.145),vec3(.49,.43,.27),.41+.05*relief+.37*gravel+.12*grain);
        sand*=1.+nearView*(.34*grain+.19*smoothstep(1.45,1.98,caustic));
        diffuseColor.rgb=mix(diffuseColor.rgb,sand,pool*.97);
        if(cover>.001){
          vec2 drift=vec2(sin(tide*.83+xy.y*.83),cos(tide*.67+xy.x*.62));
          vec2 q=xy*11.+2.2*sin(xy.yx*2.3+drift*.12)+.85*sin(xy*4.9+xy.yx*3.2)+drift*.94;
          float leaf=sin(q.x+sin(q.y*1.42))*cos(q.y*.81)+.54*sin(q.x*1.76+q.y);
          float fine=sin(dot(q,vec2(1.67,.83))+.65*sin(q.y))*cos(q.y*2.13-q.x*.42);
          float gaps=smoothstep(-.21,.62,leaf*.65+fine*.37+.68*sin(q.x*.31+sin(q.y*.48))+.42*cos(q.y*.27-q.x*.17))*(1.-smoothstep(.58,2.6,length(fwidth(q))));
          diffuseColor.rgb*=1.+cover*(1.-nightShade)*(vec3(1.15,1.01,.72)*gaps-.58);
        }
      `);
    };
    terrainMesh = new T.Mesh(geo, terrainMaterial);
    terrainMesh.receiveShadow = true;
    terrainMesh.frustumCulled = false;
    terrainMesh.renderOrder = 1;
    scene.add(terrainMesh);
    terrainColor = geo.attributes.color;
    updateShadowBounds();
  }

  function sampleSurface(x, z, out) {
    const n = currentSize;
    if (!currentGrid || !n) {
      out.h = -0.4; out.r = .12; out.g = .34; out.b = .43; return;
    }
    let u = x / CELL + n * .5 - .5;
    let v = z / CELL + n * .5 - .5;
    u = Math.min(n - 1, Math.max(0, u));
    v = Math.min(n - 1, Math.max(0, v));
    const i0 = Math.floor(u), j0 = Math.floor(v);
    const i1 = Math.min(n - 1, i0 + 1), j1 = Math.min(n - 1, j0 + 1);
    let tx = u - i0, ty = v - j0;
    const t00 = surface[currentGrid[j0 * n + i0]];
    const t10 = surface[currentGrid[j0 * n + i1]];
    const t01 = surface[currentGrid[j1 * n + i0]];
    const t11 = surface[currentGrid[j1 * n + i1]];
    // Warp only mixed banks. The envelope vanishes at sample boundaries.
    if(t00.water!==t10.water||t01.water!==t11.water)
      tx+=tx*(1-tx)*.84*(drift(x*1.81,z*1.81)-.5)*((1-ty)*Number(t00.water!==t10.water)+ty*Number(t01.water!==t11.water));
    if(t00.water!==t01.water||t10.water!==t11.water)
      ty+=ty*(1-ty)*.84*(drift(z*1.63+9,x*1.63)-.5)*((1-tx)*Number(t00.water!==t01.water)+tx*Number(t10.water!==t11.water));
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    let h = t00.height * w00 + t10.height * w10 + t01.height * w01 + t11.height * w11;
    const r = t00.r * w00 + t10.r * w10 + t01.r * w01 + t11.r * w11;
    const g = t00.g * w00 + t10.g * w10 + t01.g * w01 + t11.g * w11;
    const b = t00.b * w00 + t10.b * w10 + t01.b * w01 + t11.b * w11;
    const ripple = Math.sin(x * 1.4 + z * .7) * Math.cos(z * 1.1 - x * .35);
    if (h > SEA_LEVEL) {
      const inland=T.MathUtils.smoothstep(h-SEA_LEVEL,.29,.66);
      const ridge=drift(x*.094,z*.094);
      h += inland*(.43*ridge*ridge+.13*drift(z*.21,x*.21)+ripple*.042)
        +Math.sin(x*.33+1.1)*Math.cos(z*.28)*.028;
    }
    const grain = 1 + .045 * Math.sin(x * 2.1 + z * 1.3) * Math.cos(z * 1.7 - x * .6)
      + .022 * Math.sin(x * .8 + z * .45);
    out.h = h;
    const cloud = .5 + .25*Math.sin(x*.19+Math.cos(z*.24))+.25*Math.cos(z*.32+x*.12);
    out.r = r * grain * (.83+.26*cloud);
    out.g = g * grain * (.91+.14*cloud);
    out.b = b * grain;
  }

  const sampleOut = { h: 0, r: 0, g: 0, b: 0 };

  function heightAt(x, z) {
    sampleSurface(x, z, sampleOut);
    return sampleOut.h;
  }

  // Stationary multiscale value noise keeps snow in place when the grid changes.
  function groundHash(x,z){
    let h=Math.imul(x,374761393)^Math.imul(z,668265263);
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function drift(x,z){
    const a=Math.floor(x), b=Math.floor(z);
    let u=x-a,v=z-b;
    u*=u*(3-2*u);v*=v*(3-2*v);
    return (1-v)*((1-u)*groundHash(a,b)+u*groundHash(a+1,b))
      +v*((1-u)*groundHash(a,b+1)+u*groundHash(a+1,b+1));
  }
  function updateTerrain(bounds,live=false) {
    if (!terrainGeo || !currentGrid) return;
    const pos = terrainGeo.attributes.position;
    const col = terrainColor;
    const weather=forecast.read(currentSeason,currentNight);
    const frost=new T.Color(0xe8eff0), puddle=new T.Color(0xb2c4c6);
    const wetSand=new T.Color(0xc8bf93);
    const pigment=new T.Color(weather.ground),brushColor=new T.Color();
    const scale=SEGMENTS/currentSize;
    const loX=bounds?Math.max(0,Math.floor((bounds.x0-1)*scale)):0;
    const hiX=bounds?Math.min(SEGMENTS,Math.ceil((bounds.x1+2)*scale)):SEGMENTS;
    const loY=bounds?Math.max(0,Math.floor((bounds.y0-1)*scale)):0;
    const hiY=bounds?Math.min(SEGMENTS,Math.ceil((bounds.y1+2)*scale)):SEGMENTS;
    for(let row=loY;row<=hiY;row++)for(let colIndex=loX;colIndex<=hiX;colIndex++){
      const i=row*(SEGMENTS+1)+colIndex;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      sampleSurface(x, z, sampleOut);
      pos.setY(i, sampleOut.h);
      seaUniform.bed.value.image.data[i]=Math.round(255*T.MathUtils.clamp((sampleOut.h-SEA_LEVEL+.2)/.6,0,1));
      brushColor.setRGB(sampleOut.r,sampleOut.g,sampleOut.b);
      const edgeNoise=(drift(x*1.7,z*1.7)-.5)*.19+(drift(z*.67,x*.67)-.5)*.25;
      const growth=T.MathUtils.smoothstep(sampleOut.g/Math.max(.01,sampleOut.r)+edgeNoise,.75,1.19);
      if(sampleOut.h>.01&&growth>0){
        const texture=.93+.05*Math.sin(x*.59+Math.cos(z*.72))+.03*Math.cos(z*.78);
        const patch=(drift(x*.113,z*.113)*.48+drift(z*.35,-x*.35)*.32+drift(x*1.28,z*1.28)*.2-.5)*5;
        const mix=weather.ice?(Math.min(.98,Math.max(.06,.92+patch*.81))):weather.preset==='spring'?.62+patch*.16:.79;
        brushColor.lerp(pigment,mix*growth).multiplyScalar(texture);
        if(weather.ice)brushColor.lerp(pigment,mix*growth).multiplyScalar(1+growth*(patch-1)*.04);
        if(weather.fall===1 && patch>1.69)brushColor.lerp(puddle,.53*growth);
        if(!weather.fall && weather.season!=='summer'){
          const winter=weather.season==='winter';
          brushColor.lerp(frost,Math.max(winter&&patch< -1.5?.38:0,morningFrost*(winter?.64:.32)*(.72+.14*patch)));
        }
      }
      const bank=sampleOut.h-SEA_LEVEL;
      if(bank>-.16){
        const dry=T.MathUtils.smoothstep(bank,.02,.46);
        brushColor.lerp(wetSand,(1-dry)*.82);
        brushColor.multiplyScalar(.84+.16*dry+.06*drift(x*.34,z*.34));
      }
      col.setXYZ(i,brushColor.r,brushColor.g,brushColor.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    seaUniform.bed.value.needsUpdate=true;
    if(!live)terrainGeo.computeVertexNormals();
  }

  function rebuildLand(bounds) {
    if (!currentGrid || !currentSize) return;
    if(!bounds||bounds.coast){
    // Chamfer distance to the edited shore, in cells.
    const n=currentSize, bytes=new Uint8Array(n*n*4).fill(255);
    for(let i=0;i<n*n;i++) if(currentGrid[i]!==typeIndex.tidal) bytes[i*4]=0;
    for(const dir of [1,-1]){
      for(let j=0;j<n*n;j++){
        const k=(dir===1?j:n*n-1-j)*4;
        for(const step of [1,n,n+1,n-1]){
          const v=bytes[k-dir*4*step]+(step===1||step===n?25:36);
          if(v<bytes[k]) bytes[k]=v;
        }
      }
    }
    seaUniform.coast.value?.dispose();
    const tex=new T.DataTexture(bytes,n,n);
    tex.magFilter=tex.minFilter=T.LinearFilter;
    tex.needsUpdate=true;
    seaUniform.coast.value=tex;
    }
    updateTerrain(bounds);
    rebuildGrove();
    rebuildCustom();
    if(!bounds||bounds.water)rebuildWater();
  }

  let currentTouched;
  function setIsland(grid, size, seasonLabel = '春晴',touched=null,plantKinds=null,stackShrub=null,stackGround=null,bounds=null) {
    currentTouched=touched;
    currentPlantKinds=plantKinds;
    currentStackShrub=stackShrub;
    currentStackGround=stackGround;
    lyraSpotsCache=null;
    const sizeChanged = !currentSize || currentSize !== size;
    const seasonChanged = !!seasonLabel && seasonLabel !== currentSeason;
    currentGrid = grid;
    currentSize = size;
    if (seasonLabel) { currentSeason = seasonLabel; currentCondition = seasonLabel; }
    if (sizeChanged) {
      initTerrainMesh();
      fitCamera(false);
    }
    rebuildLand(sizeChanged||seasonChanged?null:bounds);
    positionCabinIfKnown();
    lyraActor?.refreshRoute();
    updateShadowBounds();
    if (!maxGuide) buildMaxGuide();
    if (seasonChanged) applyLighting();
  }

  function plantKindCode(i, type) {
    const explicit = currentPlantKinds ? Number(currentPlantKinds[i]) || 0 : 0;
    if (explicit >= 1 && explicit <= 36) return explicit;
    return window.PlantArt?.defaultSpeciesForType?.(type, i % currentSize, Math.floor(i / currentSize)) || 0;
  }

  function initGroveGlobals() {
    window.T = window.THREE;
    window.island = 0;
    window.span = () => BLOCK * CELL;
    window.pathDistance = () => 99;
    window.conditions = () => currentCondition;
    window.world = treeRoot;
    window.height = (x, z) => heightAt(x, z);
    window.pos = (k) => new T.Vector3(0, 0, 0);
  }

  function rebuildGrove() {
    const n = currentSize;
    if (!n || n % BLOCK !== 0) return;
    const visualN=n, visual=new Uint8Array(n*n), used=new Uint8Array(n*n);
    const offsets=new Float32Array(n*n), idx=typeIndex;
    const blockAt=new Uint8Array(n*n);
    const codeAt = i => currentPlantKinds ? (Number(currentPlantKinds[i]) || 0) : 0;
    for(let i=0;i<n*n;i++){
      const k=currentGrid[i];
      if(k===idx.shrub) visual[i]=3;
      if(k===idx.oldtree) visual[i]=2;
      if(used[i] || (k!==idx.broadleaf && k!==idx.mixed)) continue;
      const groupCode=codeAt(i);
      outer: for(let b=5;b>=2;b--){
        if(i%n+b>n) continue;
        for(let y=0;y<b;y++) for(let x=0;x<b;x++){
          const j=i+y*n+x;
          if(currentGrid[j]!==k || used[j] || codeAt(j)!==groupCode) continue outer;
        }
        for(let y=0;y<b;y++) used.fill(1,i+y*n,i+y*n+b);
        offsets[i]=(b-1)/2;
        blockAt[i]=b;
        visual[i]=2;
        break;
      }
    }
    // The old grove generator still uses these globals.
    window.grid = visual;
    window.world = treeRoot;
    window.conditions = () => currentCondition;
    window.height = (x, z) => heightAt(x, z);
    window.span = () => BLOCK * CELL;
    window.pos = (k) => {
      const row = Math.floor(k / visualN);
      const col = k % visualN;
      return new T.Vector3(
        -worldWidth / 2 + (col + .5 + offsets[k]) * CELL,
        0,
        -worldWidth / 2 + (row + .5 + offsets[k]) * CELL
      );
    };
    window.island = 0;
    window.pathDistance = () => 99;
    canopyTreeSites = [];
    canopyShrubSites = [];
    for (let i = 0; i < visual.length; i++) {
      if (visual[i] !== 2 && visual[i] !== 3) continue;
      const type = typeKeys[currentGrid[i]];
      const p = window.pos(i);
      let code = plantKindCode(i, type);
      if (visual[i] === 2) {
        if (type !== 'oldtree' && (type === 'broadleaf' || type === 'mixed') && (code < 1 || code > 8)) {
          code = window.PlantArt?.defaultSpeciesForType?.(type, i % n, Math.floor(i / n)) || 1;
        }
        canopyTreeSites.push({ x: p.x, y: heightAt(p.x, p.z), z: p.z, type, code, old: type === 'oldtree', seed: ((Math.imul(i + 1, 2654435761) ^ 0x9e3779b9) >>> 0), cell:i, block:blockAt[i]||1 });
      } else {
        if (code < 10 || code > 15) code = window.PlantArt?.defaultSpeciesForType?.('shrub', i % n, Math.floor(i / n)) || 10;
        canopyShrubSites.push({ x: p.x, y: heightAt(p.x, p.z), z: p.z, type, code, seed: ((Math.imul(i + 1, 2246822519) ^ 0x85ebca6b) >>> 0) });
      }
    }
    cellTreeSite = new Int32Array(n*n).fill(-1);
    for (let si=0;si<canopyTreeSites.length;si++){
      const site=canopyTreeSites[si], b=site.block||1, col=site.cell%n, row=Math.floor(site.cell/n);
      for(let dy=0;dy<b;dy++)for(let dx=0;dx<b;dx++){
        const y=row+dy,x=col+dx;
        if(x>=n||y>=n)continue;
        const j=y*n+x;
        if(currentGrid[j]===currentGrid[site.cell])cellTreeSite[j]=si;
      }
    }
    groveCenters.length=0;plantBodies.clear();
    for(const site of canopyShrubSites)indexPlant(site,.23);
    const shade=terrainGeo.attributes.shade,step=worldWidth/SEGMENTS;
    shade.array.fill(0);
    for(const site of canopyTreeSites){
      groveCenters.push([site.x,site.z]);indexPlant(site,site.old?.47:.37);
      const cx=site.x/step+SEGMENTS/2,cz=site.z/step+SEGMENTS/2,r=2.45/step;
      for(let j=Math.max(0,Math.ceil(cz-r));j<=Math.min(SEGMENTS,cz+r);j++)
        for(let i=Math.max(0,Math.ceil(cx-r));i<=Math.min(SEGMENTS,cx+r);i++){
          const k=j*(SEGMENTS+1)+i;
          shade.array[k]=Math.min(1,shade.array[k]+.73*Math.max(0,1-((i-cx)**2+(j-cz)**2)/(r*r)));
        }
    }
    shade.needsUpdate=true;
    if (typeof window.grove !== 'function') return;
    treeRoot.clear();
    window.skipGroveCanopies = true;
    try {
      window.grove();
      const climate=forecast.read(currentSeason,currentNight);
      const tint=new T.Color(climate.leaves),c=new T.Color();
      treeRoot.children.forEach(mesh=>{
        if(!mesh.instanceColor)return;
        for(let i=0;i<mesh.count;i++){
          mesh.getColorAt(i,c);
          if(c.g>c.r*.95){
            c.lerp(tint,climate.strength*.52);
            if(climate.ice&&i%3!==0)c.lerp(new T.Color(0xeaf1f8),.83);
            mesh.setColorAt(i,c);
          }
        }
      });
    } catch (err) {
      console.error('grove rebuild failed', err);
    }
  }

  function clearGroup(group) {
    while (group.children.length) {
      const child = group.children.pop();
      child.traverse?.(node => {
        if(node.isInstancedMesh)node.dispose();
        if (node.isMesh) {
          // Geometries and materials are shared in the custom builder; let GC handle references.
        }
      });
      group.remove(child);
    }
  }

  // ---------- surface water ----------
  let waterTiles=new Set(),liveWater=null;
  const wetCells=new Set();
  function flushWaterStroke(){
    if(!wetCells.size)return;
    const n=currentSize;
    if(!waterMesh)rebuildWater();
    if(!waterMesh){wetCells.clear();return;}
    if(!liveWater){
      const tile=new T.PlaneGeometry(CELL,CELL,4,4).rotateX(-Math.PI/2);
      liveWater=new T.InstancedMesh(tile,waterMaterial,n*n);
      liveWater.frustumCulled=false;liveWater.renderOrder=2;liveWater.count=0;
      waterRoot.add(liveWater);
    }
    const field=waterUniform.field.value,bytes=field.image.data;
    const b={x0:n,x1:0,y0:n,y1:0};
    for(const i of wetCells){
      const x=i%n,y=Math.floor(i/n);
      b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);
      bytes[4*i]=255;bytes[4*i+1]=currentGrid[i]===typeIndex.stream?255:0;
      bytes[4*i+2]=128;bytes[4*i+3]=currentGrid[i]===typeIndex.paddy?255:0;
      for(let r=Math.max(0,y-1);r<=Math.min(n-1,y+1);r++)
        for(let c=Math.max(0,x-1);c<=Math.min(n-1,x+1);c++){
          const key=r*n+c;
          if(waterTiles.has(key))continue;
          waterTiles.add(key);
          const p=cellCenter(c,r);
          liveWater.setMatrixAt(liveWater.count++,strokeMatrix.makeTranslation(p.x,0,p.z));
        }
    }
    liveWater.instanceMatrix.needsUpdate=true;field.needsUpdate=true;
    updateTerrain(b,true);wetCells.clear();
  }
  function rebuildWater() {
    if(liveWater){waterRoot.remove(liveWater);liveWater.geometry.dispose();liveWater.dispose();liveWater=null;}

    if (!waterRoot || !currentGrid) return;
    if (waterMesh) {
      waterMesh.geometry.dispose();
      waterMesh = null;
    }
    clearGroup(waterRoot);
    const n = currentSize, grid = currentGrid;
    // R = inland coverage, G = current, B = east-west current, A = paddy.
    // Linear sampling across cell centres gives both banks and bends one field.
    const data=new Uint8Array(n*n*4),positions=[],indices=[];
    const stream=(x,z)=>x>=0&&z>=0&&x<n&&z<n&&grid[z*n+x]===typeIndex.stream;
    const tiles=waterTiles=new Set();
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const kind=typeKeys[grid[z*n+x]],i=4*(z*n+x);
      if(!WATER_STYLES[kind])continue;
      data[i]=255;
      if(kind==='stream'){
        let east=0,south=0;
        for(const d of [-2,-1,1,2]){
          if(stream(x+d,z))east+=3-Math.abs(d);
          if(stream(x,z+d))south+=3-Math.abs(d);
        }
        data[i+1]=255;data[i+2]=Math.round(255*(east+.25)/(east+south+.5));
      }
      if(kind==='paddy')data[i+3]=255;
      for(let b=Math.max(0,z-1);b<=Math.min(n-1,z+1);b++)
        for(let a=Math.max(0,x-1);a<=Math.min(n-1,x+1);a++)tiles.add(b*n+a);
    }
    waterUniform?.field.value?.dispose();
    if(!tiles.size)return;
    const field=new T.DataTexture(data,n,n);
    field.minFilter=field.magFilter=T.LinearFilter;field.needsUpdate=true;
    if(!waterUniform)waterUniform={sunPower:{value:1},t:{value:0},dark:{value:0},field:{value:null},bed:seaUniform.bed,span:seaUniform.span};
    waterUniform.field.value=field;
    const steps=4,stride=n*steps+1,vertices=new Map();
    function vertex(x,z){
      const key=z*stride+x;
      if(vertices.has(key))return vertices.get(key);
      const id=positions.length/3;
      positions.push((x/steps-n*.5)*CELL,0,(z/steps-n*.5)*CELL);
      vertices.set(key,id);return id;
    }
    for(const cell of tiles){
      const x0=(cell%n)*steps,z0=Math.floor(cell/n)*steps;
      for(let z=z0;z<z0+steps;z++)for(let x=x0;x<x0+steps;x++){
        const a=vertex(x,z),b=vertex(x+1,z),c=vertex(x+1,z+1),d=vertex(x,z+1);
        indices.push(a,d,c,a,c,b);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    if (!waterMaterial) {
      waterMaterial = new T.ShaderMaterial({
        uniforms: waterUniform,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        side: T.DoubleSide,
        vertexShader: `
          uniform sampler2D field;
          uniform float span,t;
          varying vec3 vWorld;
          ${window.PlantArt.waterWave}
          void main(){
            vWorld=position;
            #ifdef USE_INSTANCING
              vWorld=(instanceMatrix*vec4(position,1.)).xyz;
            #endif
            vec4 f=texture2D(field,vWorld.xz/span+.5);
            vWorld.y=.01+.06*f.a-.01*f.g+waterWave(vWorld.xz,t);
            gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
          }`,
        fragmentShader: `
          varying vec3 vWorld;
          uniform sampler2D field,bed;
          uniform float span,t,dark,sunPower;
          ${window.PlantArt.waterWave}
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise2(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                       mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
          }
          void main() {
            vec2 p = vWorld.xz;
            vec2 uv=p/span+.5;
            vec2 warp=vec2(noise2(p*1.65),noise2(p.yx*1.87+8.))-.5;
            vec4 f=texture2D(field,uv+warp*.24/span);
            if(f.r<.12)discard;
            float texel=1./${SEGMENTS+1}.;
            float bottom=texture2D(bed,mix(vec2(.5*texel),vec2(1.-.5*texel),uv)).r*.6-.5;
            float h=vWorld.y-bottom;
            float bank=smoothstep(.13,.68,f.r)*smoothstep(-.008,.085,h+.009*warp.x);
            float depth=smoothstep(.0,.22,h);
            float moving=f.g/max(f.r,.001);
            float east=f.b/max(f.g,.001);
            vec2 q=p+.16*warp+.08*vec2(noise2(p*3.7+t*.32),noise2(p.yx*2.9-t*.27));
            vec2 xFlow=q-vec2(.48*t,0.),zFlow=q.yx-vec2(.48*t,0.);
            float currents=mix(noise2(zFlow*vec2(3.1,8.6)),noise2(xFlow*vec2(3.1,8.6)),east);
            float swell=noise2(q*3.8+vec2(.16,-.13)*t);
            float ripple=mix(swell,currents,moving)*2.-1.;
            vec3 c=mix(vec3(.35,.68,.54),vec3(.12,.56,.63),depth);
            c=mix(c,vec3(.38,.55,.31),f.a);
            c+=vec3(.035,.092,.078)*ripple;
            vec2 shimmer=vec2(noise2(q*4.3+t*.19),noise2(q.yx*6.7-t*.31))-.5;
            vec2 driftUV=q-vec2(.085,.047)*t;
            vec2 scale=vec2(13.,25.);
            float flecks=mix(noise2(mix(driftUV.yx,zFlow,moving)*scale+shimmer.yx),
                              noise2(mix(driftUV,xFlow,moving)*scale+shimmer),east);
            float crest=smoothstep(.55,.91,mix(swell,currents,moving)+.23*shimmer.x);
            float light=flecks*.86+.41*crest+.085*sin(t*mix(2.5,5.7,moving)+shimmer.y*17.+swell*12.);
            float sunGlint=smoothstep(.88-.06*sunPower-.04*moving,1.04,light)
                          *(1.-dark)*(.44+1.8*sunPower*sunPower)*mix(.44,1.,moving)*(1.-f.a);
            c+=vec3(.10,.15,.14)*crest*mix(.45,1.,moving)+vec3(1.,.98,.81)*sunGlint*1.65;
            float grazing=pow(1.-clamp(normalize(cameraPosition-vWorld).y,0.,1.),3.);
            float alpha=.21+.21*depth-.12*moving+.16*grazing+.47*sunGlint+.045*ripple;
            gl_FragColor=vec4(c*mix(1.,.47,dark),bank*clamp(alpha,0.,.92));
          }`,
      });
    }
    waterMesh = new T.Mesh(geometry, waterMaterial);
    waterMesh.frustumCulled = false;
    waterMesh.renderOrder = 2;
    waterRoot.add(waterMesh);
  }

  // ---------- custom 3D pieces ----------
  let geoCache = {};
  let matCache = {};
  function geo(name, make) {
    if (!geoCache[name]) geoCache[name] = make();
    return geoCache[name];
  }
  // Shared albedo maps, generated once per material.
  const naturalMaps=new Map();
  function naturalMap(kind){
    if(naturalMaps.has(kind))return naturalMaps.get(kind);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const c=canvas.getContext('2d'),rock=kind==='rock',cut=kind==='cut';
    let seed=731;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    c.fillStyle=rock?'#a69e8c':cut?'#cca16b':'#795035';
    c.fillRect(0,0,512,512);
    for(let i=0;i<(cut?28:rock?82:420);i++){
      c.beginPath();
      const x=rand()*512,y=rand()*512,span=20+rand()*240;
      c.lineWidth=cut?1+rand()*3:1+rand()**4*12;
      c.strokeStyle=rock?(i%3?'#433e3629':'#fff3dd35'):i%3?'#28180976':'#ffe3ab88';
      if(cut){
        for(let j=0;j<=160;j++){
          const a=j*Math.PI/80,r=6+i*10+3*Math.sin(a*5+i*.21)+rand();
          c.lineTo(234+r*Math.cos(a),269+.93*r*Math.sin(a));
        }
      }else for(let j=0;j<30;j++){
        const v=span*j/30;
        if(rock)c.lineTo(x+v,y+v*.27+6*Math.sin((x+v)*.05)+rand()*4);
        else c.lineTo(x+4*Math.sin((y+v)*.04)+rand()*2,y+v);
      }
      c.stroke();
    }
    if(cut)for(const a of [.42,2.2,4]){
      c.beginPath();
      for(let r=118;r<290;r+=6)c.lineTo(256+r*Math.cos(a)+rand()*6,256+r*Math.sin(a));
      c.strokeStyle='#553420';c.lineWidth=4;c.stroke();
    }
    for(let i=0;i<(rock?5700:37000);i++){
      c.fillStyle=rand()<.54?'#281d133b':'#fff8dc50';
      c.fillRect(rand()*512,rand()*512,rand()*3,rock?rand()*3:rand()*6);
    }
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    naturalMaps.set(kind,map);
    return map;
  }
  function fieldRock(k){
    return geo('fieldRock'+k,()=>{
      const g=new T.IcosahedronGeometry(1,3),a=g.attributes.position;
      for(let i=0;i<a.count;i++){
        const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
        const r=1+.13*Math.sin(4*x+k)*Math.cos(5*z+y)+.07*Math.sin(7*y+3*z+k);
        const facet=v=>Math.sign(v)*Math.pow(Math.abs(v),.73);
        a.setXYZ(i,facet(x)*r+.19*y,Math.min(.84+.11*x,facet(y)*r),facet(z)*r+.14*x);
      }
      g.computeVertexNormals();
      return g;
    });
  }
  function stoneSurface(){
    const map=naturalMap('rock');
    const stone=mat('granite',0xd1cfc9,{map,bumpMap:map,bumpScale:.004});
    stone.onBeforeCompile=shader=>{
      shader.vertexShader='varying float rockLight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nrockLight=.59+.41*smoothstep(-.76,.42,position.y);');
      shader.fragmentShader='varying float rockLight;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb*=rockLight;');
    };
    return stone;
  }

  function mat(name, color, opts = {}) {
    if (!matCache[name]) matCache[name] = new T.MeshLambertMaterial({ color, ...opts });
    return matCache[name];
  }

﻿  // Batch each house variant's timber, plaster, tiles and glazing by material.
  // Four different village typologies keep the island from reading as one repeated hut.
  function villageHouse(seed){
    const group=new T.Group(),batches=new Map(),part=new T.Object3D();
    const materialFor=key=>{
      if(key==='window')return mat('hutWindow',0xf1cf8b,{emissive:0xff9b45,emissiveIntensity:.06});
      if(key==='doorLamp')return mat('hutDoorLamp',0xffd896,{emissive:0xff9b45,emissiveIntensity:.06});
      return mat('hut'+key,key);
    };
    const box=(key,x,y,z,w,h,d,tilt=0,ry=0)=>{
      part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.set(tilt,ry,0);part.updateMatrix();
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(part.matrix.clone());
    };
    const styles=[
      {scale:1.22,w:2.55,d:2.0,floorH:1.44,floors:1,rise:.92,roof:0x44545f,tile:0x687986,wall:0xf3e6c9,timber:0x5e4635,stone:0x858072,shutter:0x526a72,doorX:0,front:[-.8,.8],back:[-.7,.7],framed:true,chimney:true,porch:false,balcony:false,flower:true},
      {scale:1.24,w:2.48,d:2.12,floorH:1.5,floors:1,rise:1.06,roof:0x7b3f2d,tile:0xa65a3b,wall:0xba7e60,timber:0xf0e2c6,stone:0x72695d,shutter:0x4f5c45,doorX:0,front:[-.78,.78],back:[-.66,.66],framed:false,chimney:true,porch:false,balcony:false,flower:true},
      {scale:1.18,w:2.72,d:1.96,floorH:1.34,floors:1,rise:.78,roof:0x46563f,tile:0x6e7b53,wall:0xe3cfa4,timber:0x6a4a2f,stone:0x776b58,shutter:0x5b4a35,doorX:-.66,front:[.52],back:[-.35,.6],framed:false,chimney:false,porch:true,balcony:false,flower:true},
      {scale:1.06,w:2.38,d:2.08,floorH:1.42,floors:2,rise:.9,roof:0x40505f,tile:0x607182,wall:0xf2e8d1,timber:0x594132,stone:0x787468,shutter:0x44596c,doorX:-.58,front:[.58],back:[-.55,.55],framed:true,chimney:true,porch:false,balcony:true,flower:true},
    ];
    const st=styles[((seed%4)+4)%4];
    const climate=forecast.read(currentSeason,currentNight), key=climate.preset;
    const rainy=climate.fall===1;
    st.wall=rainy?0xb7bfc0:key==='summer'?0xfffdf3:climate.ice?0xded5c7:key==='spring'?0xe2e0d9:0xffefd5;
    st.roof=rainy?0x232c32:climate.ice?0xd6e1eb:0x39434d;
    st.tile=rainy?0x38464c:climate.ice?0xaabcca:0x586370;
    const halfW=st.w/2,halfD=st.d/2,base=.18,bodyH=st.floors*st.floorH,eave=base+bodyH;
    const windowGlowSpots=[];
    box(st.stone,0,.09,0,st.w+.2,.18,st.d+.2);
    box(st.wall,0,base+bodyH/2,0,st.w,bodyH,st.d);
    box(st.stone,0,base+.03,0,st.w+.08,.06,st.d+.08);
    box(st.timber,0,base+bodyH-.045,0,st.w+.05,.09,st.d+.05);
    if(st.floors===2)box(st.timber,0,base+st.floorH,0,st.w+.07,.11,st.d+.07);
    if(st.framed){
      for(const x of [-halfW+.09,0,halfW-.09]){
        box(st.timber,x,base+bodyH/2,halfD+.025,.075,bodyH,.045);
        box(st.timber,x,base+bodyH/2,-halfD-.025,.075,bodyH,.045);
      }
      for(const x of [-halfW+.03,halfW-.03])box(st.timber,x,base+bodyH/2,0,.055,bodyH,st.d+.04);
      box(st.timber,0,base+.18,halfD+.03,st.w+.02,.08,.05);
      box(st.timber,0,base+bodyH-.08,halfD+.03,st.w+.02,.08,.05);
    }else{
      for(let i=0;i<4;i++)box(st.timber,0,base+.42+i*.34,halfD+.022,st.w+.015,.018,.022);
      for(const sx of [-1,1])for(const sz of [-1,1])
        box(st.timber,sx*(halfW-.065),base+bodyH/2,sz*(halfD+.027),.07,bodyH,.05);
    }
    // front door, step and small canopy
    const doorH=st.floors===2?1.15:1.22,doorW=.56;
    box(st.timber,st.doorX,base+doorH/2,halfD+.03,doorW+.12,doorH+.08,.06);
    box(0x6d452d,st.doorX,base+doorH/2,halfD+.07,doorW,doorH,.055);
    for(const dx of [-.14,.14])box(st.timber,st.doorX+dx,base+doorH*.52,halfD+.10,.024,doorH*.9,.024);
    box('window',st.doorX,base+doorH*.73,halfD+.098,.20,.23,.022);
    box(st.timber,st.doorX,base+doorH*.73,halfD+.112,.022,.23,.018);
    box(st.timber,st.doorX,base+doorH*.78,halfD+.113,.20,.022,.018);
    box(0xe3b75e,st.doorX+.19,base+doorH*.48,halfD+.105,.032,.032,.032);
    box(st.stone,st.doorX,base+.015,halfD+.25,doorW+.42,.06,.36);
    box(st.timber,st.doorX,base+doorH+.22,halfD+.22,.95,.055,.40);
    box(st.tile,st.doorX,base+doorH+.27,halfD+.22,.98,.035,.44);
    box('doorLamp',st.doorX+doorW*.72,base+doorH+.05,halfD+.16,.10,.14,.10);
    windowGlowSpots.push([st.doorX+doorW*.72,base+doorH+.05,halfD+.22,1.0]);
    // helper for framed windows on the front/back wall
    const addWindow=(x,y,zSign,w,h,flower)=>{
      box(st.timber,x,y,zSign*(halfD+.025),w+.14,h+.14,.055);
      for(const side of [-1,1])box(st.shutter,x+side*(w*.5+.105),y,zSign*(halfD+.072),.125,h*.97,.038);
      box('window',x,y,zSign*(halfD+.07),w,h,.035);
      box(st.timber,x,y,zSign*(halfD+.095),.026,h,.02);
      box(st.timber,x-w*.19,y,zSign*(halfD+.095),.018,h,.02);
      box(st.timber,x+w*.19,y,zSign*(halfD+.095),.018,h,.02);
      box(st.timber,x,y,zSign*(halfD+.095),w,.026,.02);
      box(st.timber,x,y-h/2-.07,zSign*(halfD+.13),w+.22,.07,.15);
      if(flower&&st.flower&&zSign>0){
        box(0x6b4b31,x,y-h/2-.20,halfD+.18,w+.18,.15,.20);
        box(0x5a3e29,x,y-h/2-.12,halfD+.19,w+.20,.035,.22);
        for(let i=0;i<5;i++)box(i%2?0x6f904d:0xd98f8f,x-w*.36+i*w*.18,y-h/2-.075+((i%2)*.03),halfD+.21,.12,.12,.15);
      }
      windowGlowSpots.push([x,y,zSign*(halfD+.17),w*2.2]);
    };
    const windowRows=[];
    for(let floor=0;floor<st.floors;floor++){
      const baseY=base+floor*st.floorH;
      const windows=floor===0?st.front:(st.floors===2?[-.55,.55]:st.front);
      for(const x of windows)windowRows.push([x,baseY+.82,1,.48,.56,true]);
      for(const x of st.back)windowRows.push([x,baseY+.82,-1,.46,.54,false]);
      for(const side of [-1,1]){
        box(st.timber,side*(halfW+.025),baseY+.82,0,.055,.68,.58);
        box('window',side*(halfW+.06),baseY+.82,0,.035,.56,.48);
        box(st.timber,side*(halfW+.08),baseY+.82,0,.02,.03,.46);
        box(st.timber,side*(halfW+.08),baseY+.82,0,.02,.54,.03);
        box(st.timber,side*(halfW+.085),baseY+.82,-.17,.02,.54,.018);
        box(st.timber,side*(halfW+.085),baseY+.82,.17,.02,.54,.018);
        windowGlowSpots.push([side*(halfW+.16),baseY+.82,0,.95]);
      }
    }
    for(const row of windowRows)addWindow(...row);
    // gable ends and two tiled roof slopes
    const overhang=.22,run=halfD+overhang,pitch=Math.atan2(st.rise,run),slopeLen=Math.hypot(run,st.rise);
    const roofW=st.w+.5, roofHalfW=roofW/2, ridgeW=st.w+.6, ridgeHalfW=ridgeW/2;
    for(const sign of [-1,1]){
      // Fill the entire section under the sloping roof, including the eave return.
      const section=geo('gable-'+st.w+'-'+st.d+'-'+st.rise,()=>{
        const outline=new T.Shape(),edge=st.rise*overhang/run;
        outline.moveTo(-halfD,-.025);outline.lineTo(halfD,-.025);
        outline.lineTo(halfD,edge);outline.lineTo(0,st.rise);outline.lineTo(-halfD,edge);
        outline.closePath();
        return new T.ExtrudeGeometry(outline,{depth:halfW+.035,bevelEnabled:false});
      });
      const gable=new T.Mesh(section,materialFor(st.wall));
      gable.position.set(0,eave,0);gable.rotation.y=sign*Math.PI/2;
      gable.castShadow=gable.receiveShadow=true;group.add(gable);
      const x=sign*(halfW+.045),y=eave+st.rise*.38;
      box(st.timber,x,y,0,.048,.36,.46);
      box('window',x+sign*.028,y,0,.018,.286,.374);
      box(st.timber,x+sign*.042,y,0,.02,.29,.025);
      box(st.timber,x+sign*.042,y,0,.02,.026,.38);
      box(st.timber,x,y-.195,0,.14,.046,.54);
      for(const side of [-1,1]){
        box(st.timber,x,eave+st.rise*(1-halfD/run*.5)-.087,side*halfD*.5,
          .055,.075,halfD/Math.cos(pitch),side*pitch);
      }
      box(st.roof,0,eave+st.rise/2+.03,sign*run/2,roofW,.13,slopeLen+.08,sign*pitch);
      for(let tx=-roofHalfW+.11;tx<=roofHalfW-.11;tx+=.14)box(st.tile,tx,eave+st.rise/2+.11,sign*run/2,.045,.04,slopeLen,sign*pitch);
      // bargeboards make the roof edge read as a finished timber line.
      for(const side of [-1,1])box(st.timber,side*(roofHalfW-.015),eave+st.rise/2-.015,sign*run/2,.065,.13,slopeLen+.14,sign*pitch);
      box(st.timber,0,eave+.055,sign*run*.95,st.w+.58,.095,.095);
    }
    box(st.roof,0,eave+st.rise+.065,0,ridgeW,.11,.18);
    for(let tx=-ridgeHalfW+.09;tx<=ridgeHalfW-.09;tx+=.2)box(st.tile,tx,eave+st.rise+.135,0,.06,.035,.2);
    for(const side of [-1,1])box(st.tile,side*(ridgeHalfW-.02),eave+st.rise+.16,0,.085,.22,.10);
    if(st.chimney){
      box(st.stone,halfW*.42,eave+st.rise*.66+ .32,-halfD*.2,.27,.98,.27);
      box(st.stone,halfW*.42,eave+st.rise*.66+.85,-halfD*.2,.34,.09,.34);
      box(st.timber,halfW*.42,eave+st.rise*.66+.32,-halfD*.2,.30,.12,.30);
    }
    if(st.porch){
      const y=base+st.floorH*.82;
      box(st.roof,0,y+.16,halfD+.38,st.w*.86,.075,.70,.20);
      box(st.timber,0,y-.38,halfD+.55,st.w*.82,.065,.065);
      for(const x of [-st.w*.35,st.w*.35])box(st.timber,x,y-.14,halfD+.55,.085,.86,.085);
      box(0x6d4e32,-st.w*.33,base+.34,halfD+.22,.62,.09,.28);
      box(st.timber,0,base+.12,halfD+.33,st.w*.94,.10,.58);
      box(st.timber,0,base+.055,halfD+.61,st.w*.94,.065,.10);
      for(const sx of [-1,1]){
        const px=sx*st.w*.44;
        box(st.timber,px,base+.40,halfD+.61,.075,.56,.075);
        box(st.timber,px,base+.67,halfD+.38,.06,.055,.48);
        for(const zz of [halfD+.20,halfD+.34,halfD+.48])box(st.timber,px,base+.54,zz,.035,.25,.035);
        box(st.timber,px,base+.40,halfD+.14,.06,.56,.06);
      }
    }
    if(st.balcony){
      const y=base+st.floorH+.06;
      box(st.timber,0,y,halfD+.29,st.w*.86,.10,.56);
      box(st.timber,0,y+.58,halfD+.54,st.w*.86,.05,.05);
      for(let i=-3;i<=3;i++)box(st.timber,i*st.w*.12,y+.29,halfD+.54,.04,.58,.04);
      box(st.timber,0,base+st.floorH+.57,halfD+.025,.56,.92,.05);
      box('window',0,base+st.floorH+.57,halfD+.07,.42,.78,.035);
      box(0x6b4b31,0,y+.16,halfD+.58,st.w*.58,.13,.17);
      for(let i=0;i<5;i++)box(i%2?0x6f904d:0xe3b278,-st.w*.24+i*st.w*.12,y+.235,halfD+.60,.10,.11,.13);
    }
    if(rainy||key==='spring'){
      for(let i=0;i<12;i++){
        const x=(i/11-.5)*st.w, h=.06+.13*Math.abs(Math.cos(i*4+seed));
        box(key==='springRain'?0x548237:0x41533a,x,.15+h/2,halfD+.055,.21,h,.04);
        if(i%3===0)box(rainy?0x9eaeb0:0xcacac5,x,eave-h,halfD+.012,.07,h*2,.03);
      }
    }
    if(key==='summer')for(const x of st.front)for(let i=0;i<6;i++)
      box(0xc99e59,x,base+1.1-i*.051,halfD+.14,.53,.038,.032);
    for(let i=0;i<19;i++){
      const x=(i/18-.5)*st.w,h=.09+.18*Math.abs(Math.sin(seed+i*7));
      if(climate.ice||rainy)box(climate.ice?0xc9e4ef:0x92b3bc,x,eave-h/2,run+.03,climate.ice?.034:.011,h,.018);
      if(i<6&&(key==='autumn'||key==='winterSun'))
        box(key==='autumn'?(i%2?0xe4a329:0xb4371b):(i%2?0x85472f:0x978c76),x,eave-.16,run-.04,.077,.27,.066);
    }
    for(const [key,matrices] of batches){
      const material=materialFor(key);
      const mesh=new T.InstancedMesh(geo('buildingUnit',()=>new T.BoxGeometry()),material,matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    if (windowHaloMaterial) {
      for (const [gx,gy,gz,gs] of windowGlowSpots) {
        const halo = new T.Sprite(windowHaloMaterial);
        halo.position.set(gx, gy, gz);
        halo.scale.set(gs * 1.2, gs * 1.12, 1);
        halo.renderOrder = 4;
        group.add(halo);
        if (windowAuraMaterial) {
          const aura = new T.Sprite(windowAuraMaterial);
          aura.position.set(gx, gy, gz);
          aura.scale.set(gs * 2.45, gs * 2.25, 1);
          aura.renderOrder = 3;
          group.add(aura);
        }
      }
    }
    group.userData.sideWall=halfW;group.userData.halfDepth=halfD;
    group.scale.setScalar(st.scale);
    return group;
  }

  const geckoWalls=[], cottages=[];
  function hitsCottage(x,z,r){
    for(const h of cottages){
      const dx=x-h.x,dz=z-h.z;
      if(Math.abs(dx*h.c-dz*h.s)<h.w+r && Math.abs(dx*h.s+dz*h.c)<h.d+r)return true;
    }
    return false;
  }
  function rebuildCustom() {
    geckoWalls.length=0;cottages.length=0;rockObstacles.length=0;
    if (!customRoot || !currentGrid) return;
    // Supports have a separate lifetime, ending at the next resident layout.
    for(const fixture of perches.values())customRoot.remove(fixture);
    clearGroup(customRoot);
    for(const fixture of perches.values())customRoot.add(fixture);
    speciesRoot = null;
    ensureLampMaterials();
    lampLights=[];
    const n = currentSize;
    const idx = typeIndex;
    const blocks = n / BLOCK;
    const stalkGeo = geo('stalk', () => new T.CylinderGeometry(.05, .07, 1, 6));
    const thinGeo = geo('thin', () => new T.CylinderGeometry(.024, .034, 1, 5));
    const reedStem = geo('reedStem', () => new T.CylinderGeometry(.012, .02, 1, 5));
    const plumeGeo = geo('plume', () => new T.SphereGeometry(1, 6, 5));
    const padGeo = geo('pad', () => new T.CircleGeometry(.42, 9));

    const leafGeo = geo('leaf', () => new T.SphereGeometry(1, 5, 4));
    const bambooMat = mat('bamboo', 0x5f8b4d);
    const bambooLight = mat('bambooLight', 0x8da65e);
    const reedMat = mat('reed', 0x7f8e50);
    const reedHead = mat('reedHead', 0xa88e56);
    const padMat = mat('pad', 0x5d8f50);
    const rockMat = stoneSurface();
    const stoneMat = stoneSurface();

    const flowerMats = [0xf2cf5a, 0xe99b9d, 0xd7e5a5].map((c, i) => mat('flower' + i, c));

    const wallMat = mat('wall', 0x8b897e);
    const lampGlow = new T.MeshBasicMaterial({ color: 0xffdc7d });
    const lampPost = mat('lampPost', 0x655642);
    const groundcoverMat = mat('groundcover', 0x667f4e);
    const groundcoverLight = mat('groundcoverLight', 0x8aa763);
    const vineMat = mat('vine', 0x4c7149);

    // A dense sample/legacy house block is one settlement, not one house per
    // cell. Keep one full house per three-cell pitch so roofs stop overlapping.
    const houseAnchors = new Set();
    {
      const seen = new Uint8Array(n*n);
      for (let i=0;i<n*n;i++) {
        if (currentGrid[i]!==idx.house || seen[i]) continue;
        const stack=[i], component=[];
        seen[i]=1;
        while (stack.length) {
          const j=stack.pop(); component.push(j);
          const jx=j%n, jy=Math.floor(j/n);
          for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const nx=jx+dx, ny=jy+dy;
            if (nx<0||ny<0||nx>=n||ny>=n) continue;
            const k=ny*n+nx;
            if (currentGrid[k]===idx.house && !seen[k]) { seen[k]=1; stack.push(k); }
          }
        }
        if (component.length===1) { houseAnchors.add(component[0]); continue; }
        let minX=n, maxX=0, minY=n, maxY=0;
        for (const j of component) {
          const jx=j%n, jy=Math.floor(j/n);
          minX=Math.min(minX,jx); maxX=Math.max(maxX,jx);
          minY=Math.min(minY,jy); maxY=Math.max(maxY,jy);
        }
        for (let gy=minY; gy<=maxY; gy+=3) for (let gx=minX; gx<=maxX; gx+=3) {
          let best=-1, bestD=Infinity;
          for (const j of component) {
            const jx=j%n, jy=Math.floor(j/n), d=(jx-gx)*(jx-gx)+(jy-gy)*(jy-gy);
            if (d<bestD) { bestD=d; best=j; }
          }
          if (best>=0) houseAnchors.add(best);
        }
      }
    }

    const add = (mesh, x, y, z, ry = 0) => {
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.receiveShadow = true;
      customRoot.add(mesh);
      return mesh;
    };

    const petals=[],petalPose=new T.Object3D();
    function plantPart(x,y,z,sx,sy,sz,a,tilt,color){
      petalPose.position.set(x,y,z);petalPose.rotation.set(0,a,tilt);petalPose.scale.set(sx,sy,sz);petalPose.updateMatrix();
      petals.push([petalPose.matrix.clone(),color]);
    }
    for (let by = 0; by < blocks; by++) {
      for (let bx = 0; bx < blocks; bx++) {
        const sites = {};
        let bamboo = 0, reed = 0, saltmarsh = 0, flower = 0, aquatic = 0, rock = 0, leaf = 0, groundcover = 0, vine = 0;
        for (let y = by * BLOCK; y < (by + 1) * BLOCK; y++) {
          for (let x = bx * BLOCK; x < (bx + 1) * BLOCK; x++) {
            const k = currentGrid[y * n + x];
            const kind = k===idx.saltmarsh ? 'reed' : typeKeys[k];
            (sites[kind] ||= []).push([x,y]);
            if (k === idx.bamboo) bamboo++;
            else if (k === idx.reed) reed++;
            else if (k === idx.saltmarsh) saltmarsh++;
            else if (k === idx.flower) flower++;
            else if (k === idx.aquatic) aquatic++;
            else if (k === idx.rock) rock++;
            else if (k === idx.leaf) leaf++;
            else if (k === idx.groundcover) groundcover++;
            else if (k === idx.vine) vine++;
          }
        }
        const axis = (kind,i,a) => (sites[kind][i%sites[kind].length][a]+.5-n/2)*CELL;
        if (false && bamboo >= 1) {
          const count = Math.min(11, 4 + bamboo);
          for (let i = 0; i < count; i++) {
            const px = axis('bamboo',i,0) + (((i * 37) % 17) / 17 - .5) * .96;
            const pz = axis('bamboo',i,1) + (((i * 23) % 19) / 19 - .5) * .96;
            const h = 2.5 + ((i * 7) % 9) * .22;
            const m = new T.Mesh(stalkGeo, i % 3 ? bambooMat : bambooLight);
            m.scale.set(.6, h, .6);
            m.castShadow = true;
            add(m, px, heightAt(px, pz) + h / 2, pz, i * .7);
            if (i % 2 === 0) {
              const leaf = new T.Mesh(leafGeo, bambooMat);
              leaf.scale.set(.36, .07, .18);
              add(leaf, px + .15, heightAt(px, pz) + h - .4, pz, i);
            }
          }
        }
        if (false && reed + saltmarsh >= 1) {
          const count = Math.min(22, 8 + reed + saltmarsh);
          for (let i = 0; i < count; i++) {
            const px = axis('reed',i,0) + (((i * 29) % 21) / 21 - .5) * .96;
            const pz = axis('reed',i,1) + (((i * 31) % 17) / 17 - .5) * .96;
            const h = 1.15 + ((i * 5) % 7) * .16;
            const y = Math.max(SEA_LEVEL + .02, heightAt(px, pz));
            const stem = new T.Mesh(reedStem, reedMat);
            stem.scale.set(1.2, h, 1.2);
            stem.castShadow = true;
            add(stem, px, y + h / 2, pz);
            const head = new T.Mesh(plumeGeo, reedHead);
            head.scale.set(.065, .16, .06);
            add(head, px, y + h + .05, pz);
            for(let j=0;j<3;j++){
              const a=i*1.71+j*2.31;
              plantPart(px+.14*Math.cos(a),y+h*(.36+.16*j),pz-.14*Math.sin(a),.235,.022,.042,a,.82,0x85a150);
            }
          }
        }
        if (false && flower >= 1) {
          const count = Math.min(14, 5 + flower);
          for (let i = 0; i < count; i++) {
            const px = axis('flower',i,0) + (((i * 31) % 19) / 19 - .5) * .96;
            const pz = axis('flower',i,1) + (((i * 17) % 23) / 23 - .5) * .96;
            const y = heightAt(px, pz);
            const stem = new T.Mesh(thinGeo, bambooMat);
            stem.scale.set(.5, .24, .5);
            add(stem, px, y + .12, pz);
            const bloom = new T.Mesh(leafGeo, flowerMats[i % flowerMats.length]);
            const tint=flowerMats[i%3].color;
            bloom.material=flowerMats[0];bloom.scale.set(.042,.028,.042);
            add(bloom,px,y+.252,pz);
            for(let j=0;j<7;j++){
              const a=i+j*Math.PI*2/7;
              plantPart(px+.055*Math.cos(a),y+.245,pz-.055*Math.sin(a),.055,.019,.033,a,.22,tint);
            }
            for(const sign of [-1,1])plantPart(px+sign*.05,y+.13,pz,.083,.018,.032,0,sign*.57,0x669348);
          }
        }
        if (false && aquatic >= 1) {
          const count = Math.min(9, 3 + aquatic);
          for (let i = 0; i < count; i++) {
            const px = axis('aquatic',i,0) + (((i * 13) % 15) / 15 - .5) * .96;
            const pz = axis('aquatic',i,1) + (((i * 19) % 17) / 17 - .5) * .96;
            const y = Math.max(heightAt(px, pz) + .06, WATER_STYLES.aquatic.y + .085);
            const pad = new T.Mesh(padGeo, padMat);
            pad.rotation.x = -Math.PI / 2;
            pad.scale.setScalar(.55 + (i % 4) * .08);
            add(pad,px,y,pz,0);
            if(i===0){
              const bloom=new T.Group();
              for(let j=0;j<8;j++){
                const petal=new T.Mesh(leafGeo,mat('waterBlossom',0xffdbdc));
                const a=j*Math.PI/4;
                petal.position.set(.064*Math.cos(a),.04,.064*Math.sin(a));
                petal.scale.set(.085,.027,.038);petal.rotation.set(0,-a,.45);
                bloom.add(petal);
              }
              const heart=new T.Mesh(plumeGeo,flowerMats[0]);heart.scale.set(.047,.046,.047);
              heart.position.y=.065;bloom.add(heart);
              add(bloom,px,y,pz);
            }
          }
        }
        if (rock >= 1) {
          for (let i = 0; i < 3; i++) {
            const px = axis('rock',i,0) + (((i * 17) % 10) / 10 - .5) * .96;
            const pz = axis('rock',i,1) + (((i * 27) % 12) / 12 - .5) * .96;
            const r = new T.Mesh(fieldRock(i+2), rockMat);
            r.scale.set(.5 + i * .16, .32 + i * .1, .48 + i * .12);
            r.rotation.y = i * 1.3;
            r.castShadow = true;
            add(r, px, heightAt(px, pz) + .19 + i * .05, pz,i*1.3);
            rockObstacles.push({mesh:r,x:px,z:pz,r:Math.max(.16,Math.max(r.scale.x,r.scale.z)*.61)});
          }
        }
        if (false && groundcover >= 1) {
          const count = Math.min(13, 6 + groundcover);
          for (let i = 0; i < count; i++) {
            const px = axis('groundcover',i,0) + (((i * 19) % 23) / 23 - .5) * .96;
            const pz = axis('groundcover',i,1) + (((i * 41) % 21) / 21 - .5) * .96;
            const frond = new T.Mesh(leafGeo, i % 2 ? groundcoverMat : groundcoverLight);
            frond.scale.set(.20 + (i % 3) * .04, .035, .12 + (i % 2) * .04);
            frond.rotation.y = i * .7;
            add(frond, px, heightAt(px, pz) + .04, pz);
          }
        }
        if (false && vine >= 1) {
          const count = Math.min(8, 4 + vine);
          for (let i = 0; i < count; i++) {
            const px = axis('vine',i,0) + (((i * 13) % 19) / 19 - .5) * .96;
            const pz = axis('vine',i,1) + (((i * 27) % 17) / 17 - .5) * .96;
            const stem = new T.Mesh(thinGeo, vineMat);
            stem.scale.set(.38, .55 + (i % 3) * .12, .38);
            add(stem, px, heightAt(px, pz) + .27, pz);
            const leaf = new T.Mesh(leafGeo, vineMat);
            leaf.scale.set(.25, .07, .14);
            add(leaf, px, heightAt(px, pz) + .42 + (i % 3) * .08, pz, i * .8);
          }
        }
      }
    }

    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const k = currentGrid[y * n + x];
        const wx = -n * CELL / 2 + (x + .5) * CELL;
        const wz = -n * CELL / 2 + (y + .5) * CELL;
        const y0 = heightAt(wx, wz);
        if (k === idx.stone) {
          for (let i = 0; i < 2; i++) {
            const px = wx + (i ? .22 : -.16);
            const pz = wz + (i ? -.14 : .18);
            const rock = new T.Mesh(fieldRock((x*7+y+i)%4), stoneMat);
            rock.scale.set(.26 + i * .1, .18 + i * .07, .25 + i * .08);
            rock.rotation.y = x + y + i;
            rock.castShadow = true;
            add(rock, px, heightAt(px, pz) + .12, pz);
            rockObstacles.push({mesh:rock,x:px,z:pz,r:Math.max(.16,Math.max(rock.scale.x,rock.scale.z)*.58)});
          }
        } else if (k === idx.deadwood) {
          const turn=-.5+((x*7+y*3)%10)/10;
          const root=add(new T.Group(),wx,y0+.18,wz,turn);
          const map=naturalMap('bark'),bark=mat('barkRidges',0xffffff,{map,bumpMap:map,bumpScale:.018});
          const log=new T.Mesh(geo('fallenLog',()=>{
            const g=new T.CylinderGeometry(.16,.19,1.36,48,10,true),a=g.attributes.position;
            for(let i=0;i<a.count;i++){
              const u=Math.atan2(a.getX(i),a.getZ(i)),v=a.getY(i);
              const r=1+.048*Math.sin(u*17+v)+.027*Math.sin(u*9-v*3);
              a.setXYZ(i,a.getX(i)*r,v,a.getZ(i)*r);
            }
            g.computeVertexNormals();return g;
          }),bark);
          log.rotation.x=Math.PI/2;log.castShadow=log.receiveShadow=true;root.add(log);
          const end=naturalMap('cut');
          for(const side of [-1,1]){
            const cut=new T.Mesh(geo('endGrain',()=>new T.CircleGeometry(1,48)),mat('cutRings',0xffffff,{map:end,bumpMap:end,bumpScale:.005}));
            cut.scale.setScalar(side>0?.169:.199);
            cut.position.z=side*.68;cut.rotation.y=side>0?0:Math.PI;root.add(cut);
          }
          const knot=new T.Mesh(geo('knot',()=>new T.CylinderGeometry(.042,.088,.22,11)),bark);
          knot.position.set(.103,.157,-.19);knot.rotation.z=-.61;root.add(knot);
        } else if (k === idx.leaf) {
          // Render together with stacked leaf litter in the understory pass.
        } else if (k === idx.house) {
          if(houseAnchors.has(y*n+x)){
            const hut=add(villageHouse(x+y),wx,y0,wz,((x+y)%3-1)*.09);
            cottages.push({x:wx,z:wz,c:Math.cos(hut.rotation.y),s:Math.sin(hut.rotation.y),w:hut.userData.sideWall*hut.scale.x+.26,d:hut.userData.halfDepth*hut.scale.z+.84});
            for(const side of [-1,1]){
              const point=hut.localToWorld(new T.Vector3(side*(hut.userData.sideWall+.003),1.04,.61));
              geckoWalls.push({point,yaw:hut.rotation.y+side*Math.PI/2,house:true});
            }
          }
        } else if (k === idx.wall) {
          const segment = new T.Mesh(geo('gardenWall',()=>new T.BoxGeometry(1.15,.53,.24)),wallMat);
          const cap=new T.Mesh(geo('wallCap',()=>new T.BoxGeometry(1.19,.072,.34)),mat('wallSlate',0x535e62));
          cap.position.y=.292;segment.add(cap);
          segment.position.y = .265;
          segment.castShadow = true;
          add(segment, wx, y0+.265, wz, ((x + y) % 2) ? .12 : 0);
          geckoWalls.push({point:segment.localToWorld(new T.Vector3(0,0,.123)),yaw:segment.rotation.y});
        } else if (k === idx.lamp) {
          const group = new T.Group();
          const metal=mat('lampMetal',0x453c32);
          const wood=mat('lampWood',0x6d4e35);
          const stone=mat('lampStone',0x8b8577);
          const foot=new T.Mesh(geo('lampStoneBase',()=>new T.CylinderGeometry(.16,.22,.14,12)),stone);
          foot.position.y=.07;foot.castShadow=foot.receiveShadow=true;group.add(foot);
          const collar=new T.Mesh(geo('lampCollar',()=>new T.CylinderGeometry(.105,.145,.075,12)),metal);
          collar.position.y=.175;collar.castShadow=true;group.add(collar);
          const post=new T.Mesh(geo('lampTallPost',()=>new T.CylinderGeometry(.035,.055,1.48,10)),wood);
          post.position.y=.175+.74;post.castShadow=true;group.add(post);
          for(const y of [.43,1.11,1.62]){
            const ring=new T.Mesh(geo('lampIronRing',()=>new T.CylinderGeometry(.064,.064,.038,12)),metal);
            ring.position.y=y;group.add(ring);
          }
          const arm=new T.Mesh(geo('lampArm',()=>new T.CylinderGeometry(.027,.033,.50,8)),metal);
          arm.rotation.z=Math.PI/2;arm.position.set(.23,1.66,0);arm.castShadow=true;group.add(arm);
          const brace=new T.Mesh(geo('lampBrace',()=>new T.CylinderGeometry(.015,.02,.33,7)),metal);
          brace.position.set(.115,1.52,0);brace.rotation.z=-.82;group.add(brace);
          const hook=new T.Mesh(geo('lampHook',()=>new T.CylinderGeometry(.016,.016,.14,7)),metal);
          hook.position.set(.44,1.56,0);group.add(hook);
          const lantern=new T.Group();
          lantern.position.set(.44,1.30,0);group.add(lantern);
          const glass=new T.Mesh(geo('lampGlass',()=>new T.CylinderGeometry(.11,.15,.30,6)),lampGlassMaterial);
          glass.castShadow=true;lantern.add(glass);
          const topCap=new T.Mesh(geo('lampCap',()=>new T.ConeGeometry(.19,.14,6)),metal);
          topCap.position.y=.21;topCap.castShadow=true;lantern.add(topCap);
          const bottomCap=new T.Mesh(geo('lampBottom',()=>new T.CylinderGeometry(.16,.155,.045,6)),metal);
          bottomCap.position.y=-.17;lantern.add(bottomCap);
          for(let i=0;i<6;i++){
            const a=i*Math.PI/3;
            const rib=new T.Mesh(geo('lampRib',()=>new T.CylinderGeometry(.011,.011,.31,5)),metal);
            rib.position.set(Math.cos(a)*.132,0,Math.sin(a)*.132);lantern.add(rib);
          }
          const halo=new T.Sprite(lampHaloMaterial);
          halo.position.set(0,0,0);halo.scale.set(1.15,1.15,1);halo.renderOrder=4;lantern.add(halo);
          const aura=new T.Sprite(lampAuraMaterial);
          aura.position.set(0,.03,0);aura.scale.set(2.85,2.85,1);aura.renderOrder=3;lantern.add(aura);
          const flame=new T.Mesh(geo('lampFlame',()=>new T.SphereGeometry(.045,8,6)),new T.MeshBasicMaterial({color:0xfff2b8,fog:false}));
          flame.scale.set(.75,1.45,.75);flame.position.y=-.02;lantern.add(flame);
          const pool=new T.Mesh(geo('lampPool',()=>new T.PlaneGeometry(2.8,2.8)),lampPoolMaterial);
          pool.rotation.x=-Math.PI/2;pool.position.y=.028;pool.renderOrder=1;group.add(pool);
          if(lampLights.length<8){
            const light=new T.PointLight(0xffbd79,0,5.6,1.9);
            light.position.set(.44,1.30,0);group.add(light);
            lampLights.push({light,base:1.75});
          }
          add(group, wx, y0, wz);
        }
      }
    }

    applyLampLighting();

    if(petals.length){
      const flowers=new T.InstancedMesh(leafGeo,mat('petalBatch',0xffffff),petals.length);
      petals.forEach(([matrix,color],i)=>{
        flowers.setMatrixAt(i,matrix);flowers.setColorAt(i,color.isColor?color:new T.Color(color));
      });
      flowers.receiveShadow=true;customRoot.add(flowers);
    }
    // A fine layer of grass blades gives the meadow a dense, hand-painted texture.
    const bladeGeo = geo('blade', () => new T.ConeGeometry(.5, 1, 3));
    const bladeMat = mat('blade', 0xffffff);
    const maxBlades = Math.min(28000,n*n*6);
    window.PlantArt?.bendLeaves?.(bladeMat);
    const blades = new T.InstancedMesh(bladeGeo, bladeMat, maxBlades);
    blades.castShadow = false;
    blades.receiveShadow = true;
    blades.frustumCulled = false;
    const dummy = new T.Object3D();
    const bladeColor = new T.Color();
    let bladeCount = 0;
    for (let y = 0; y < n && bladeCount < maxBlades; y++) {
      for (let x = 0; x < n && bladeCount < maxBlades; x++) {
        const k = currentGrid[y * n + x];
        const name = typeKeys[k];
        let amount = 0;
        if(name==='bare'){
          const near=[-1,1,-n,n].some(offset=>typeKeys[currentGrid[y*n+x+offset]]==='grass');
          amount=near?6:3;
        }else if(name==='grass'&&!currentTouched?.[y*n+x])amount=5;
        else if(name==='grass'||name==='flower')amount=4;
        else if (name === 'saltmarsh') amount = 2;
        else if (name === 'groundcover') amount = 1;
        else if (name === 'vine') amount = 1;
        else if (name === 'shrub' || name === 'broadleaf' || name === 'mixed' || name === 'bamboo' || name === 'oldtree') amount = 1;
        else if (name === 'dryfarm' || name === 'paddy') amount = 1;
        amount=Math.min(amount,Math.floor((y*n+x+1)*maxBlades/(n*n))-Math.floor((y*n+x)*maxBlades/(n*n)));
        for (let i = 0; i < amount && bladeCount < maxBlades; i++) {
          const wx0 = -n * CELL / 2 + (x + .5) * CELL;
          const wz0 = -n * CELL / 2 + (y + .5) * CELL;
          const a = Math.sin((x * 17 + y * 29 + i * 13) * 1.73) * 43758.5453;
          const b = Math.sin((x * 31 + y * 11 + i * 7) * 2.11) * 9631.531;
          const px = wx0 + ((a - Math.floor(a)) - .5) * CELL * .86;
          const pz = wz0 + ((b - Math.floor(b)) - .5) * CELL * .86;
          if(name==='bare'&&(heightAt(px,pz)<.038||drift(px*2,pz*2)<.37))continue;
          const h=name==='bare'?.075+.093*drift(px,pz):(name==='grass'&&!currentTouched?.[y*n+x] ? .107 : .18) + ((x * 5 + y * 3 + i) % 7) * .015;
          dummy.position.set(px, heightAt(px, pz) + h * .5, pz);
          dummy.scale.set(.035, h, .035);
          dummy.rotation.set(0,(x+i)*.7,.34*Math.sin(y*2+x+i));
          dummy.updateMatrix();
          blades.setMatrixAt(bladeCount, dummy.matrix);
          bladeColor.setHSL(.19 + .05 * Math.sin(x + y * .3 + i), .36 + .08 * Math.sin(y * .7 + i), .34 + .06 * Math.sin(x * .9 + i * 2));
          blades.setColorAt(bladeCount, bladeColor);
          bladeCount++;
        }
      }
    }
    blades.count = bladeCount;
    blades.instanceMatrix.needsUpdate = true;
    if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
    customRoot.add(blades);

    // Small stones sit on the bank where moving water meets land. They break
    // up the grid edge and give streams a readable stony margin.
    const pebbleGeo = fieldRock(5);
    const pebbleMat = stoneSurface();
    const spray=[];
    const maxPebbles = 700;
    const pebbles = new T.InstancedMesh(pebbleGeo, pebbleMat, maxPebbles);
    pebbles.castShadow = true;
    pebbles.receiveShadow = true;
    pebbles.frustumCulled = false;
    const pebbleDummy = new T.Object3D();
    const pebbleColor = new T.Color();
    let pebbleCount = 0;
    const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < n && pebbleCount < maxPebbles; y++) {
      for (let x = 0; x < n && pebbleCount < maxPebbles; x++) {
        const name = typeKeys[currentGrid[y * n + x]];
        if (name !== 'fresh' && name !== 'stream') continue;
        const wx = -n * CELL / 2 + (x + .5) * CELL;
        const wz = -n * CELL / 2 + (y + .5) * CELL;
        for (let s = 0; s < sides.length; s++) {
          const [dx, dy] = sides[s];
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const border = typeKeys[currentGrid[ny * n + nx]];
          if (border === 'fresh' || border === 'stream' || border === 'tidal' ||
              border === 'aquatic' || border === 'paddy') continue;
          const seed = Math.abs(Math.sin((x * 41 + y * 29 + s * 17) * 1.37)) * 14913.7;
          if (seed - Math.floor(seed) > (name === 'stream' ? .82 : .52)) continue;
          const spread = (seed - Math.floor(seed)) * 2 - 1;
          const px = wx + dx * CELL * .48 + (dy ? spread * .34 : 0);
          const pz = wz + dy * CELL * .48 + (dx ? spread * .34 : 0);
          const scale = .065 + ((seed * 7) % 1) * .085;
          const bedY=heightAt(px,pz);
          pebbleDummy.position.set(px,bedY+scale*.36,pz);
          if(bedY<.026 && bedY+1.3*scale>0 && spray.length<480){
            const count=name==='stream'?6:2;
            for(let j=0;j<count;j++){
              const angle=seed+j*2.4;
              spray.push([px-dx*scale*.96+Math.cos(angle)*scale*.57,
                WATER_STYLES[name].y,pz-dy*scale*.96+Math.sin(angle)*scale*.57,
                count===6?1:.36,angle]);
            }
          }
          pebbleDummy.scale.set(scale * (1.25 + ((seed * 3) % 1) * .5), scale, scale);
          pebbleDummy.rotation.set(((seed * 2) % 1) * .5, seed, ((seed * 5) % 1) * .4);
          pebbleDummy.updateMatrix();
          pebbles.setMatrixAt(pebbleCount, pebbleDummy.matrix);
          pebbleColor.setHSL(.12, .06, .44 + .12 * ((seed * 11) % 1));
          pebbles.setColorAt(pebbleCount, pebbleColor);
          pebbleCount++;
          if (pebbleCount >= maxPebbles) break;
        }
      }
    }
    pebbles.count = pebbleCount;
    pebbles.instanceMatrix.needsUpdate = true;
    if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
    customRoot.add(pebbles);
    if(spray.length && waterUniform){
      const drops=new T.InstancedMesh(geo('splash',()=>new T.IcosahedronGeometry(1,0)),
        mat('waterSpray',0x54e7ce,{transparent:true,opacity:.78,depthWrite:false}),spray.length);
      drops.material.onBeforeCompile=shader=>{
        shader.uniforms.splashTime=waterUniform.t;
        shader.vertexShader='uniform float splashTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vec3 anchor=instanceMatrix[3].xyz;
          float seed=dot(anchor.xz,vec2(29.7,17.3));
          float phase=fract(seed+splashTime*(1.65+.54*sin(seed)));
          float arc=4.*phase*(1.-phase);
          transformed*=arc;
          transformed.y+=arc*(3.6+2.*sin(seed*5.))-.7;
          transformed.x+=phase*5.;
        `);
      };
      spray.forEach(([x,y,z,strength,a],i)=>{
        pebbleDummy.position.set(x,y,z);
        pebbleDummy.rotation.set(0,a,0);
        pebbleDummy.scale.set(.009,.017,.009).multiplyScalar(strength);
        pebbleDummy.updateMatrix();drops.setMatrixAt(i,pebbleDummy.matrix);
      });
      drops.frustumCulled=false;drops.renderOrder=3;
      customRoot.add(drops);
    }

    buildSpeciesLayer();
    customRoot.traverse(enableObjectShadow);
  }

  function enableObjectShadow(node){
    if(node.isMesh && !node.material?.transparent && !node.material?.isShaderMaterial){
      node.castShadow=node.receiveShadow=true;
    }
  }

  // Tree crowns, shrubs and every ground plant live in one replaceable layer.
  // That way a weather/season change can recolour the vegetation without
  // clearing the houses, lamps or animal perches in customRoot.
  let plantCache=new Map();
  function buildSpeciesLayer() {
    coverSites.length=0; coverRevision++;
    if (speciesRoot) {
      if (speciesRoot.parent) speciesRoot.parent.remove(speciesRoot);
      clearGroup(speciesRoot);
      speciesRoot = null;
    }
    if (!window.PlantArt || !customRoot || !currentGrid) return;
    const n = currentSize;
    const climate = forecast.read(currentSeason, currentNight);
    const ctx = window.PlantArt.makeContext(climate);
    const builder = window.PlantArt.createBuilder();
    const understoryBuilder = window.PlantArt.createBuilder(500000);
    const nextCache=new Map();
    function reuse(key,target,make,site){
      if(target.count>=target.cap)return;
      key=currentSeason+'|'+climate.preset+'|'+climate.fall+'|'+key;
      let record=plantCache.get(key);
      if(!record){
        const part=window.PlantArt.createBuilder();
        make(part);
        record={parts:part.pack(),perches:site?.perches,radius:site?.shelterRadius};
      }else if(site){
        if(record.perches)site.perches=record.perches;
        if(record.radius)site.shelterRadius=record.radius;
      }
      nextCache.set(key,record);
      target.append(record.parts);
    }
    function woody(target,site,tree){
      const key=[tree?'tree':'shrub',site.code,site.seed,site.x,site.y,site.z,site.scale,site.old].join('/');
      reuse(key,target,part=>tree?window.PlantArt.addTree(part,site,ctx):window.PlantArt.addShrub(part,site,ctx),site);
    }
    function groundPlant(target,code,type,x,y,z){
      reuse([type,code,x,y,z].join('/'),target,part=>window.PlantArt.addGroundPlant(part,code,type,x,y,z,ctx));
    }
    for(const site of canopyTreeSites){
      site.perches=[];
      woody(builder,site,true);
    }
    for(const site of canopyShrubSites)woody(builder,site,false);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const type = typeKeys[currentGrid[i]];
      if (!GROUND_PLANT_TYPES.has(type)) continue;
      const code = plantKindCode(i, type);
      const wx = -n * CELL / 2 + (x + .5) * CELL;
      const wz = -n * CELL / 2 + (y + .5) * CELL;
      let baseY = Math.max(heightAt(wx, wz), SEA_LEVEL + .015);
      if (type === 'paddy') baseY = Math.max(heightAt(wx, wz), WATER_STYLES.paddy.y - .012);
      else if (type === 'aquatic') baseY = WATER_STYLES.aquatic.y;
      coverSites.push({kind:type,x:wx,z:wz});
      groundPlant(builder,code,type,wx,baseY,wz);
    }

    // Understory sites are placed in the gaps between trunks, then smaller
    // shrubs and low ground plants sit beneath them. Leaf litter is scattered
    // only outside the trunk radius, so the layers do not intersect.
    const hash01 = value => {
      const v = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    const cellPoint = i => {
      const col = i % n, row = Math.floor(i / n);
      return { x: -n * CELL / 2 + (col + .5) * CELL, z: -n * CELL / 2 + (row + .5) * CELL };
    };
    const treeAtCell = i => {
      const index = cellTreeSite[i];
      return index >= 0 && index < canopyTreeSites.length ? canopyTreeSites[index] : null;
    };
    const shrubPoint = i => {
      const base = cellPoint(i), tree = treeAtCell(i);
      if (!tree) return base;
      let dx = base.x - tree.x, dz = base.z - tree.z, d = Math.hypot(dx, dz);
      if (d >= 1.4) return base;
      const angle = d < .01 ? hash01(i * .173 + 1.7) * Math.PI * 2 : Math.atan2(dz, dx);
      return { x: tree.x + Math.cos(angle) * 1.4, z: tree.z + Math.sin(angle) * 1.4 };
    };
    const groundPoint = i => {
      const base = cellPoint(i), tree = treeAtCell(i);
      const point = { x: base.x, z: base.z };
      if (tree) {
        let dx = point.x - tree.x, dz = point.z - tree.z, d = Math.hypot(dx, dz);
        if (d < .58) {
          const angle = d < .01 ? hash01(i * .211 + 4.3) * Math.PI * 2 : Math.atan2(dz, dx);
          point.x = tree.x + Math.cos(angle) * .58;
          point.z = tree.z + Math.sin(angle) * .58;
        }
      }
      if (typeKeys[currentGrid[i]] === 'shrub' || (currentStackShrub && currentStackShrub[i])) {
        const shrub = currentStackShrub && currentStackShrub[i] ? shrubPoint(i) : base;
        let dx = point.x - shrub.x, dz = point.z - shrub.z, d = Math.hypot(dx, dz);
        if (d < .62) {
          const angle = d < .01 ? hash01(i * .269 + 8.1) * Math.PI * 2 : Math.atan2(dz, dx);
          point.x = shrub.x + Math.cos(angle) * .62;
          point.z = shrub.z + Math.sin(angle) * .62;
        }
      }
      return point;
    };
    const stackShrub = currentStackShrub && currentStackShrub.length === n * n ? currentStackShrub : null;
    const stackGround = currentStackGround && currentStackGround.length === n * n ? currentStackGround : null;
    if (stackShrub) for (let i = 0; i < n * n; i++) {
      const code = stackShrub[i];
      if (!code) continue;
      const p = shrubPoint(i);
      const underShrub = {
        x: p.x, y: heightAt(p.x, p.z), z: p.z, code,
        seed: ((Math.imul(i + 1, 2654435761) ^ 0x9e3779b9) >>> 0),
        scale: .82, understory: true, kind:"shrub"
      };
      woody(understoryBuilder,underShrub,false);
      coverSites.push(underShrub);
    }
    for (let i = 0; i < n * n; i++) {
      const code = stackGround?.[i] || (typeKeys[currentGrid[i]]==='leaf'?37:0);
      if (!code) continue;
      if (code === 37) {
        const center=cellPoint(i),tree=treeAtCell(i);
        coverSites.push({kind:"leaf",x:center.x+(tree ? .30 : 0),z:center.z});
        for(let j=0;j<56;j++){
          const seed=i*117+j*13,a=hash01(seed+.37)*6.283;
          const dx=(hash01(seed+3)-.5)*1.14,dz=(hash01(seed+7)-.5)*1.14;
          const px=center.x+dx,pz=center.z+dz;
          if(tree&&Math.hypot(px-tree.x,pz-tree.z)<.23)continue;
          const pile=Math.max(0,1-Math.hypot(dx,dz)*1.8);
          const start=new T.Vector3(px,heightAt(px,pz)+.009+pile*j*.0012,pz);
          const dir=new T.Vector3(Math.cos(a),.023+hash01(seed+5)*.09,Math.sin(a));
          const len=.124+hash01(seed+8)*.14;
          const tone=[0xad642e,0xc38b40,0x875032,0x976e32,0x917235,0xd4a354][j%6];
          const color=new T.Color(tone).multiplyScalar(ctx.season==='winter'?.63:.75+j*.006);
          understoryBuilder.leaf(j%4?'ovate':'heart',color,start,dir,new T.Vector3(0,1,0),len,len*.47,{cast:false});
          const stem=start.clone();stem.y+=.002;
          if(j%3===0)for(const f of [.29,.53])for(const sign of [-1,1]){
            const fork=stem.clone().addScaledVector(dir,len*f);
            const tip=fork.clone().addScaledVector(dir,len*.19);
            tip.x-=dir.z*sign*len*.21;tip.z+=dir.x*sign*len*.21;
            understoryBuilder.rod('branch',0xcfa067,fork,tip,.0016,{cast:false});
          }
          understoryBuilder.rod('branch',0xe1b979,stem.clone().addScaledVector(dir,-.028),stem.clone().addScaledVector(dir,len),.0027,{cast:false});
        }
        continue;
      }
      const type = window.PlantArt.categoryForCode(code);
      if (!type) continue;
      const p = groundPoint(i);
      coverSites.push({kind:type,x:p.x,z:p.z});
      groundPlant(understoryBuilder,code,type,p.x,heightAt(p.x,p.z),p.z);
    }
    speciesRoot = new T.Group();
    speciesRoot.name = 'Species vegetation';
    customRoot.add(speciesRoot);
    plantCache=nextCache;
    builder.finalize(speciesRoot);
    understoryBuilder.finalize(speciesRoot);
    // Local clusters only. Soft, tapered shafts fade above the canopy and at ground level.
    const crowns=new Map();
    for(const p of canopyTreeSites){
      if(p.perches.length<3||climate.fall||climate.season==='winter'&&p.code!==8)continue;
      const k=Math.floor(p.z/CELL+n/2)*n+Math.floor(p.x/CELL+n/2);
      crowns.set(k,p);
    }
    const denseTrees=[...crowns.values()].filter(p=>{
      const i=Math.floor(p.x/CELL+n/2),j=Math.floor(p.z/CELL+n/2);
      let count=0;
      for(let z=Math.max(0,j-2);z<=Math.min(n-1,j+2);z++)
        for(let x=Math.max(0,i-2);x<=Math.min(n-1,i+2);x++)
          if(crowns.has(z*n+x))count++;
      return count>=9;
    });
    if(denseTrees.length){
      const shafts=matCache.groveLight??=new T.ShaderMaterial({
        uniforms:{clock:seaUniform.t,night:seaUniform.dark,sunX:seaUniform.sunX},
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`uniform float sunX; varying vec2 coord; varying float fade;
          void main(){
            coord=uv;
            vec4 p=instanceMatrix*vec4(position,1.);
            p.xz+=vec2(sunX*.021,.25)*(position.y-2.5)*instanceMatrix[1][1];
            fade=1.-smoothstep(14.,63.,distance(cameraPosition,p.xyz));
            gl_Position=projectionMatrix*viewMatrix*p;
          }`,
        fragmentShader:`varying vec2 coord; varying float fade;uniform float night,clock;
          void main(){
            float v=coord.y;
            float a=smoothstep(.0,.22,v)*(1.-smoothstep(.54,1.,v));
            float rays=.73+.27*sin(coord.x*52.+clock*.46);
            gl_FragColor=vec4(1.,.84,.48,.092*a*fade*rays*(1.-night));
          }`
      });
      const beams=new T.InstancedMesh(geo('lightShaft',()=>new T.CylinderGeometry(.105,.48,5,16,1,true)),shafts,Math.min(36,Math.ceil(denseTrees.length/4)));
      for(let i=0;i<beams.count;i++){
        const p=denseTrees[Math.floor(i*denseTrees.length/beams.count)];
        const tip=p.perches.reduce((a,b)=>a.y>b.y?a:b);
        const height=Math.max(.1,tip.y-p.y);
        beams.setMatrixAt(i,new T.Matrix4().makeScale(1,height/5,1).setPosition(tip.x,p.y+height*.5,tip.z));
      }
      beams.frustumCulled=false;speciesRoot.add(beams);
    }

  }

  // ---------- animals ----------
  // The flock positions for shore birds are laid out inside animateResident, so
  // those companions share the main home and receive a shoreIndex. Non-branch
  // social species use gentle local offsets around their first individual;
  // branch species instead get separate real tree perches in syncAnimals.
  const SOCIAL_GROUP_OFFSETS = {
    SHW014: [[0,0,0],[.34,.04,.10],[-.36,.12,-.12],[.05,.25,-.18],[-.55,.22,.08],[.50,.32,-.20]],
    SHW018: [[0,0,0],[.8,.2,-.3],[-.7,.35,.4],[.45,-.2,.7],[-.9,.45,-.2]],
    SHW019: [[0,0,0],[-.8,.25,.3],[.7,.4,-.4],[-.45,-.18,-.7],[.9,.5,.2]],
    SHW020: [[0,0,0],[.44,.03,.12],[-.38,.10,-.14],[.12,.20,.16],[-.55,.18,-.08]],
    SHW021: [[0,0,0],[.44,0,.18],[-.42,0,.22],[.22,0,-.34],[-.50,0,-.20]],
  };
  const STAYING_TOGETHER = new Set(['SHW007','SHW008','SHW009']);
  function animalPlacement(id) {
    const item=(window.WILDLIFE_PLACEMENTS || []).find(item => item.id === id);
    return item;
  }

  function makeAnimal(id) {
    const item = animalPlacement(id);
    if (!item || typeof window.sculpt !== 'function') return null;
    const number = Number(id.slice(3));
    const model = window.sculpt(item);
    model.traverse(enableObjectShadow);
    // Measure the mesh in a neutral pose; otherwise the random idle phase can
    // put a wader's head down and produce a different adult scale every load.
    if (typeof model.userData.poseBird === 'function') {
      model.userData.poseBird({ time: 0, moving: false, distance: 0, action: 'rest', flying: false });
      model.updateMatrixWorld(true);
    }
    const box = new T.Box3().setFromObject(model, true);
    let base = box.max.x - box.min.x;
    if (item.pose==='wrap' && window.wetlandClimbPoint) {
      base = new T.CatmullRomCurve3(
        Array.from({ length: 31 }, (_, i) => window.wetlandClimbPoint(i / 30))
      ).getLength();
    }
    if (number===34 && model.userData.arcLength) base = model.userData.arcLength;
    const oldLength = (window.isleLengths && window.isleLengths[number - 1]) || .5;
    // One adult-length rule for every species (window.isleLengths is in scene
    // metres). A coiled pose occupies only part of its extended length. The old
    // gecko x2 / wrap-snake 0.55 m overrides made small species monsters.
    const scale=(id==="SHW031"?1.96:1.32)*oldLength*(item.pose==='coil'?.42:1)/Math.max(.001,base);
    const uniform=model.scale.x===1&&model.scale.y===1&&model.scale.z===1&&model.position.lengthSq()===0;
    model.name=id;
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    // Measure only the animal itself. Mate/throat helpers are attached *after*
    // this step so an invisible prop can never inflate baseLift, crown or clearance.
    const box2=uniform?new T.Box3(box.min.clone().multiplyScalar(scale),box.max.clone().multiplyScalar(scale)):new T.Box3().setFromObject(model,true);
    model.userData.clearance=Math.max(.055,Math.hypot(Math.max(-box2.min.x,box2.max.x),Math.max(-box2.min.z,box2.max.z)));
    model.userData.crown=box2.max.y;
    model.userData.boxMinX=box2.min.x;
    model.userData.boxMinY=box2.min.y;
    model.userData.boxMaxX=box2.max.x;
    model.userData.boxMaxZ=box2.max.z;
    // Foot / contact offset: a model placed at y = surface + baseLift has its
    // real foot geometry exactly on that surface. Perched birds use the lowest
    // leg/claw vertex (long tail plumes may legitimately hang below the perch).
    let contactY = box2.min.y;
    if (typeof model.userData.poseBird === 'function') {
      const legBox = new T.Box3();
      let found = false;
      for (const name of ['Left leg', 'Right leg']) {
        const leg = model.getObjectByName(name);
        if (!leg) continue;
        const b = new T.Box3().setFromObject(leg, true);
        if (!b.isEmpty()) { legBox.union(b); found = true; }
      }
      if (found) contactY = legBox.min.y;
    }
    model.userData.baseLift = -contactY;
    model.userData.footY = contactY;
    model.userData.targetScale = scale;
    model.userData.sourceLength = oldLength;
    model.userData.born = 0;
    model.userData.phase = number * 1.37;
    model.userData.propScale = 1 / scale;
    if(number===46){
      const mate=window.sculpt(item);mate.scale.setScalar(.72);mate.position.set(-.07,.35,0);
      mate.userData.stageProp=true;
      model.add(mate);model.userData.mate=mate;mate.visible=false;
    }
    if(number===47){
      const dot=(r,c)=>new T.Mesh(new T.SphereGeometry(r,10,8),new T.MeshLambertMaterial({color:c}));
      const insect=model.userData.insect=dot(.006,0xc6a763);animalRoot.add(insect);insect.visible=false;
      const throat=model.userData.throat=dot(1,0xd9df99);throat.position.set(.32,.155,0);throat.userData.stageProp=true;model.add(throat);throat.visible=false;
    }
    model.traverse(node => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    return model;
  }

  // ---------- perches, trunks and real tree silhouettes ----------
  // The vegetation builder (vendor/plant-art.js) owns the actual tree meshes.
  // These mirrors of its per-tree RNG recover the exact trunk line, girth and
  // crown envelope, so animals can be mounted on the *outside* of a real tree
  // with a controlled foot contact instead of hovering inside foliage.
  const TREE_GEOM_INFO = {
    1:{height:[6.0,8.1],width:[3.0,3.9],shape:'round',crownY:.75,spreadX:.42,spreadY:.12,clusters:10,clusterRadius:.22,leafPad:.30},
    2:{height:[5.0,6.8],width:[2.8,3.5],shape:'round',crownY:.74,spreadX:.42,spreadY:.14,clusters:9,clusterRadius:.22,leafPad:.20},
    3:{height:[6.5,8.5],width:[3.2,4.2],shape:'umbrella',crownY:.82,spreadX:.56,spreadY:.11,clusters:14,clusterRadius:.30,leafPad:.48},
    4:{height:[5.8,7.8],width:[3.0,4.1],shape:'wide',crownY:.74,spreadX:.48,spreadY:.14,clusters:10,clusterRadius:.21,leafPad:.38},
    5:{height:[5.2,7.1],width:[3.0,4.0],shape:'weeping',crownY:.70,spreadX:.30,spreadY:.08,clusters:5,clusterRadius:.20,leafPad:.22},
    6:{height:[5.0,6.9],width:[2.8,3.6],shape:'round',crownY:.75,spreadX:.42,spreadY:.14,clusters:9,clusterRadius:.22,leafPad:.25},
    7:{height:[6.3,8.5],width:[2.8,3.7],shape:'upright',crownY:.76,spreadX:.30,spreadY:.25,clusters:9,clusterRadius:.22,leafPad:.45},
    8:{height:[6.2,8.4],width:[2.6,3.5],shape:'conifer'},
    old:{height:[5.4,7.8],width:[3.0,4.2],shape:'old',crownY:.76,spreadX:.44,spreadY:.16,clusters:10,clusterRadius:.24,leafPad:.26},
  };
  const treeInfoCache = new WeakMap();
  function treeRandom(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function treeGeometry(site) {
    if (!site) return null;
    let wet = false;
    try { wet = !!(forecast && forecast.read(currentSeason, currentNight).fall === 1); } catch (err) { wet = false; }
    const cached = treeInfoCache.get(site);
    if (cached && cached.wet === wet) return cached.value;
    const cfg = site.old ? TREE_GEOM_INFO.old : TREE_GEOM_INFO[site.code];
    if (!cfg) { treeInfoCache.set(site, { wet, value: null }); return null; }
    const rand = treeRandom(site.seed >>> 0);
    const between = (a, b) => a + (b - a) * rand();
    const h = between(cfg.height[0], cfg.height[1]);
    const width = between(cfg.width[0], cfg.width[1]);
    // bark pick consumes one rng call unless the canopy builder is in wet mode
    if (!wet) rand();
    const info = { site, cfg, h, width, conifer: cfg.shape === 'conifer' };
    const lean = (trunkH) => {
      const leanX = (rand() - .5) * h * .055, leanZ = (rand() - .5) * h * .055;
      return {
        x: site.x + leanX, z: site.z + leanZ,
        points: [
          { x: site.x, y: site.y - .14, z: site.z, r: 1 },
          { x: site.x + leanX * .30, y: site.y + trunkH * .35, z: site.z + leanZ * .26, r: .78 },
          { x: site.x + leanX * .66, y: site.y + trunkH * .70, z: site.z + leanZ * .54, r: .55 },
          { x: site.x + leanX, y: site.y + trunkH, z: site.z + leanZ * .82, r: .32 },
        ],
      };
    };
    if (info.conifer) {
      const trunkH = h * .97, radius = h * .027;
      const l = lean(trunkH);
      info.trunkH = trunkH; info.radius = radius;
      info.trunk = l.points.map(point => ({ ...point, r: point.r * radius }));
      info.clusters = [];
      info.crownY = .65; info.spreadX = .47; info.spreadY = .38;
      info.leafPad = .34;
      info.crownBottom = site.y + h * .22;
      info.crownRadiusMax = width * .62 + .50;
      info.tierSpread = t => width * .47 * (1 - Math.max(0, t - .28) * .92);
      treeInfoCache.set(site, { wet, value: info });
      return info;
    }
    const trunkH = cfg.shape === 'umbrella' ? h * .82 : cfg.shape === 'weeping' ? h * .72 : cfg.shape === 'old' ? h * .55 : h * .70;
    const radius = h * (cfg.shape === 'old' ? .046 : .034);
    const l = lean(trunkH);
    info.trunkH = trunkH; info.radius = radius;
    info.trunk = l.points.map(point => ({ ...point, r: point.r * radius }));
    const C = { x: site.x, y: site.y + h * cfg.crownY, z: site.z };
    const sx = width * cfg.spreadX, sy = h * cfg.spreadY;
    const shape = cfg.shape === 'weeping' ? 'umbrella' : cfg.shape;
    const clusters = [];
    for (let i = 0; i < cfg.clusters; i++) {
      let px, py, pz;
      if (shape === 'umbrella' || shape === 'upright') {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * (shape === 'umbrella' ? .96 : .78);
        const jy = shape === 'umbrella' ? (rand() - .5) * sy * .65 : (rand() * 2 - 1) * sy;
        px = C.x + Math.cos(a) * r * sx; py = C.y + jy; pz = C.z + Math.sin(a) * r * sx;
      } else {
        const z0 = rand() * 2 - 1, a = rand() * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - z0 * z0));
        const ux = Math.cos(a) * rr, uy = z0, uz = Math.sin(a) * rr;
        const f = .35 + .65 * Math.cbrt(rand());
        const flat = shape === 'wide' ? .86 : 1;
        px = C.x + ux * sx * f; py = C.y + uy * sy * f * flat; pz = C.z + uz * sx * f;
      }
      const cr = width * cfg.clusterRadius * (.76 + .5 * rand());
      clusters.push({ x: px, y: py, z: pz, r: cr });
    }
    let crownBottom = site.y + h * .30, crownRadiusMax = width * .4;
    for (const c of clusters) {
      crownBottom = Math.min(crownBottom, c.y - c.r - cfg.leafPad);
      crownRadiusMax = Math.max(crownRadiusMax, Math.hypot(c.x - site.x, c.z - site.z) + c.r + cfg.leafPad);
    }
    info.clusters = clusters;
    info.crownBottom = crownBottom;
    info.crownRadiusMax = crownRadiusMax;
    info.leafPad = cfg.leafPad;
    treeInfoCache.set(site, { wet, value: info });
    return info;
  }
  function trunkPointAt(info, y) {
    const pts = info.trunk;
    if (!pts || !pts.length) return { x: info.site.x, y, z: info.site.z, r: .2 };
    if (y <= pts[0].y) return { x: pts[0].x, y, z: pts[0].z, r: pts[0].r };
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (y <= b.y) {
        const t = (y - a.y) / Math.max(1e-5, b.y - a.y);
        return {
          x: a.x + (b.x - a.x) * t, y, z: a.z + (b.z - a.z) * t,
          r: a.r + (b.r - a.r) * t,
        };
      }
    }
    const last = pts[pts.length - 1];
    return { x: last.x, y, z: last.z, r: Math.max(.02, last.r * .55) };
  }
  function perchGroup(key) {
    const group = new T.Group();
    group.name = 'Animal support ' + key;
    customRoot.add(group); perches.set(key, group);
    return group;
  }
  const SUPPORT_UP = new T.Vector3(0, 1, 0);
  function supportStick(group, a, b, radius, material = mat('perchWood', 0xa08060)) {
    const len = a.distanceTo(b);
    if (len < .01) return null;
    const twig = new T.Mesh(geo('perchTwig', () => new T.CylinderGeometry(.51, 1, 1, 9)), material);
    twig.position.copy(a).lerp(b, .5);
    twig.scale.set(radius, len, radius);
    twig.quaternion.setFromUnitVectors(SUPPORT_UP, b.clone().sub(a).normalize());
    twig.castShadow = true; twig.receiveShadow = true;
    group.add(twig);
    return twig;
  }
  function supportLeaf(group, position, sx, sy, sz, rotation, color = 0x6f9a4f) {
    const leaf = new T.Mesh(geo('perchLeaf', () => new T.SphereGeometry(1, 8, 5)), mat('perchLeaf' + color, color));
    leaf.position.copy(position);
    leaf.scale.set(sx, sy, sz);
    leaf.rotation.set(rotation[0], rotation[1], rotation[2]);
    leaf.castShadow = true;
    group.add(leaf);
    return leaf;
  }
  // Select an outer/lower bough on a real tree. The seat is placed below the
  // crown envelope (or beyond the needle spread on conifers), so the perched
  // animal's whole bounding box stays outside the foliage.
  function planOuterPerch(site, info, options, reserved, attempt) {
    const clearance = Math.max(.16, Number(options.clearance) || .28);
    const rise = Math.max(.14, Number(options.rise) || .22);
    const seed = (Number(options.seed) || 0) + 0.0;
    let footY, reach;
    if (info.conifer) {
      const t = .40 + .05 * ((attempt + seed) % 3);
      footY = site.y + info.h * t;
      reach = info.tierSpread(t) + .35 + clearance * .85;
    } else {
      footY = Math.max(site.y + info.h * .32, info.crownBottom - rise - .22);
      reach = Math.max(.90, info.radius + .50 + clearance * .62);
    }
    const item = options.item;
    const desired = item && (Math.abs(item.x - site.x) + Math.abs(item.z - site.z) > .05)
      ? Math.atan2(item.z - site.z, item.x - site.x) : seed * .37;
    const neighbours = [];
    for (const other of canopyTreeSites) {
      if (other === site) continue;
      const oi = treeGeometry(other);
      if (!oi) continue;
      neighbours.push({ x: other.x, z: other.z, r: oi.crownRadiusMax * .58 });
    }
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8 + .23 * seed + attempt * .71;
      const dx = Math.cos(a), dz = Math.sin(a);
      const tx = site.x + dx * reach, tz = site.z + dz * reach;
      let gap = 2.4;
      for (const other of neighbours) {
        gap = Math.min(gap, Math.hypot(tx - other.x, tz - other.z) - other.r - clearance * .4);
      }
      for (const used of reserved) {
        gap = Math.min(gap, Math.hypot(tx - used.x, tz - used.z) - .42 - (used.clearance || .25) - clearance * .25);
      }
      const rank = gap + .24 * Math.cos(a - desired) + .05 * Math.sin(i * 1.7 + seed * .011);
      if (!best || rank > best.rank) best = { rank, dx, dz, x: tx, z: tz };
    }
    if (!best) return null;
    return {
      x: best.x, y: footY, z: best.z, dx: best.dx, dz: best.dz,
      site, info, reach, clearance,
    };
  }
  // Physical bough geometry for an outer perch. The final twig end is placed
  // so its *top surface* is exactly at plan.y (the model's foot contact plane).
  function buildPerchBranch(itemId, plan, index, opts = {}) {
    const key = itemId + ':branch:' + index;
    const group = perchGroup(key);
    const info = plan.info, site = plan.site;
    const reach = plan.reach || 1;
    const baseY = Math.max(site.y + .16, plan.y - (.42 + reach * .10));
    const start = trunkPointAt(info, baseY);
    const p0 = new T.Vector3(start.x, baseY, start.z);
    // The twig end radius is .51 x the passed radius, so the centre sits
    // 0.0184 m below plan.y and the top surface lands exactly at plan.y.
    const p2 = new T.Vector3(plan.x, plan.y - .0184, plan.z);
    const p1 = p0.clone().lerp(p2, .56);
    p1.y = Math.min(p2.y - .02, p0.y + (p2.y - p0.y) * .58 + .10);
    if(itemId==='SHW016'){
      const axis=new T.Vector3(plan.dx,0,plan.dz);
      const seat=new T.Vector3(plan.x,plan.y-.006,plan.z);
      const bend=seat.clone().addScaledVector(axis,-.29);
      supportStick(group,p0,bend,.032);
      supportStick(group,bend,seat.clone().addScaledVector(axis,.36),.009);
      const cross=new T.Vector3(-plan.dz,0,plan.dx);
      supportStick(group,seat.clone().addScaledVector(cross,-.054),seat.clone().addScaledVector(cross,.054),.008);
      return group;
    }
    supportStick(group, p0, p1, .056);
    supportStick(group, p1, p2, .036);
    const side = new T.Vector3(-plan.dz, 0, plan.dx);
    // Perched birds hop ~0.19 m along their facing during the idle cycle. The
    // bough therefore continues outward as a horizontal landing twig so both
    // the home seat and the hop landing are physically supported.
    const outward = new T.Vector3(plan.dx, 0, plan.dz);
    const extStart = p2.clone().addScaledVector(outward, -.08);
    extStart.y = plan.y - .026;
    const extEnd = p2.clone().addScaledVector(outward, .38);
    extEnd.y = plan.y - .0133;
    supportStick(group, extStart, extEnd, .026);
    const footSeat=new T.Vector3(plan.x,plan.y-.016,plan.z);
    supportStick(group,footSeat.clone().addScaledVector(side,-.082),footSeat.clone().addScaledVector(side,.082).setY(plan.y-.0082),.016);
    supportStick(group, extStart.clone().lerp(extEnd, .35),
      extStart.clone().lerp(extEnd, .35).addScaledVector(side, .06).add(new T.Vector3(0, -.026, 0)), .015);
    const q = p1.clone().lerp(p2, .86);
    supportStick(group, q, q.clone().addScaledVector(side, .060).add(new T.Vector3(0, .020, 0)), .017);
    supportStick(group, q, q.clone().addScaledVector(side, -.050).add(new T.Vector3(0, .016, 0)), .014);
    if (opts.nest) {
      const cradle = p1.clone().lerp(p2, .78);
      supportStick(group, cradle, cradle.clone().addScaledVector(side, .17).add(new T.Vector3(0, .005, 0)), .032);
      supportStick(group, cradle, cradle.clone().addScaledVector(side, -.17).add(new T.Vector3(0, .005, 0)), .032);
    }
    // Sparse leaves along the inner half of the bough; never around the seat.
    for (let i = 0; i < 3; i++) {
      const t = .30 + i * .18;
      const p = p0.clone().lerp(p2, t).addScaledVector(side, (i % 2 ? .5 : -.5) * (.12 + i * .035));
      p.y -= .05 + i * .01;
      supportLeaf(group, p, .15, .022, .055, [.34, i * 1.27 + .5, .25 + i * .4], i % 2 ? 0x5d8a46 : 0x74a052);
    }
    return group;
  }
  function animalSeed(id) {
    let seed = 0;
    for (const ch of String(id)) seed = (Math.imul(seed, 33) + ch.charCodeAt(0)) | 0;
    return seed >>> 0;
  }
  // Branch perches are now built as dedicated outer boughs of real trees. The
  // first pass spreads a group across different trees; the second pass reuses
  // trees at a different azimuth when the island has too few large trees.
  function branchPerchPlan(item, count, reservedTrees, options = {}) {
    const clearance = Math.max(.16, Number(options.clearance) || .28);
    const reserved = options.reserved || [];
    const sites = [];
    for (const site of canopyTreeSites) {
      const info = treeGeometry(site);
      if (!info) continue;
      sites.push({ site, info, d: Math.hypot(site.x - item.x, site.z - item.z) });
    }
    if (!sites.length) return null;
    sites.sort((a, b) => a.d - b.d);
    const seed = animalSeed(item.id) + (options.seedOffset || 0);
    const picked = [];
    const make = entry => planOuterPerch(entry.site, entry.info, { ...options, item, clearance, seed }, reserved, picked.length);
    for (const entry of sites) {
      if (picked.length >= count) break;
      if (reservedTrees.has(entry.site)) continue;
      const plan = make(entry);
      if (!plan) continue;
      reservedTrees.add(entry.site);
      picked.push(plan);
      reserved.push({ x: plan.x, z: plan.z, clearance });
    }
    let guard = 0;
    while (picked.length < count && guard < sites.length * 4) {
      const entry = sites[guard++ % sites.length];
      const plan = make(entry);
      if (!plan) continue;
      picked.push(plan);
      reserved.push({ x: plan.x, z: plan.z, clearance });
    }
    if (!picked.length) return null;
    picked.forEach((plan, index) => buildPerchBranch(item.id, plan, index, {
      nest: options.nestIndex === index,
    }));
    return picked;
  }
  // Fallback when the island has no real canopy trees: a free-standing twig
  // with a top surface exactly at the returned foot height.
  function perchFor(item, reserved, options = {}) {
    const clearance = Math.max(.16, Number(options.clearance) || .28);
    const roots = groveCenters;
    let nearest = [Infinity, Infinity];
    for (const p of roots) {
      if (Math.hypot(p[0] - item.x, p[1] - item.z) < Math.hypot(nearest[0] - item.x, nearest[1] - item.z)) nearest = p;
    }
    const bush = !Number.isFinite(nearest[0]) || Math.hypot(nearest[0] - item.x, nearest[1] - item.z) > 4.6;
    const baseX = bush ? item.x : nearest[0], baseZ = bush ? item.z : nearest[1];
    let score = -Infinity, tip = null;
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, dx = Math.cos(a), dz = Math.sin(a), reach = bush ? .86 : 1.38;
      const u = baseX + dx * reach, v = baseZ + dz * reach;
      let gap = 5;
      for (const [tx, tz] of roots) {
        if (tx === baseX && tz === baseZ) continue;
        gap = Math.min(gap, Math.hypot(u - tx, v - tz) - 1.5);
      }
      for (const other of reserved) {
        gap = Math.min(gap, Math.hypot(u - other.x, v - other.z) - .40 - (other.clearance || .25));
      }
      const rank = gap + .42 * Math.abs(dx) + .10 * dz + .06 * Math.sin(i * 13 + (item.yaw || 0));
      if (rank > score) { score = rank; tip = { x: u, z: v, dx, dz }; }
    }
    const groundY = heightAt(baseX, baseZ);
    const footY = groundY + (bush ? 1.42 : 2.08 + .15 * Math.sin(item.yaw || 0));
    const group = perchGroup(item.id + ':fallback');
    const p0 = new T.Vector3(baseX, footY - .78, baseZ);
    if(bush)supportStick(group,new T.Vector3(baseX,groundY-.04,baseZ),p0,.098);
    const p2 = new T.Vector3(tip.x, footY - .031, tip.z);
    const p1 = p0.clone().lerp(p2, .60);
    p1.y = Math.max(p0.y + .10, Math.min(p2.y - .12, footY - .34));
    supportStick(group, p0, p1, .085);
    supportStick(group, p1, p2, .065);
    const side = new T.Vector3(-tip.dz, 0, tip.dx);
    const outward = new T.Vector3(tip.dx, 0, tip.dz);
    const extStart = p2.clone().addScaledVector(outward, -.045); extStart.y = footY - .056;
    const extEnd = p2.clone().addScaledVector(outward, .34); extEnd.y = footY - .0286;
    supportStick(group, extStart, extEnd, .056);
    supportStick(group, p1, p1.clone().addScaledVector(side, .16).add(new T.Vector3(0, .16, 0)), .032);
    for (let i = 0; i < 4; i++) {
      supportLeaf(group, p1.clone().add(new T.Vector3(Math.cos(i * 1.53) * .16, .18 + i * .04, Math.sin(i * 1.53) * .16)),
        .15, .035, .064, [.3, i * 1.53, .36], i % 2 ? 0x729447 : 0x5f8a44);
    }
    reserved.push({ x: tip.x, z: tip.z, clearance });
    return { ...tip, y: footY };
  }

  // ---------- contacts for the remaining surfaces ----------
  // Keep a ground animal out of trunks and the cabin footprint, without
  // touching the player's walking collider or the habitat placement rules.
  function resolveGroundSite(x, z, clearance, seed = 0) {
    let px = x, pz = z;
    const r = Math.max(.18, clearance) + .23;
    for (let pass = 0; pass < 2; pass++) {
      for (const site of canopyTreeSites) {
        const info = treeGeometry(site);
        if (!info) continue;
        const rad = Math.max(.12, info.trunk[0].r) + .05;
        let dx = px - site.x, dz = pz - site.z, d = Math.hypot(dx, dz);
        if (d < r + rad) {
          if (d < .002) { const a = seed * 1.7 + 1.3; dx = Math.cos(a); dz = Math.sin(a); d = 1; }
          const push = (r + rad - d) / d;
          px += dx * push; pz += dz * push;
        }
      }
    }
    if (cabinSeed.set) {
      const c = Math.cos(cabinSeed.rotation), s = Math.sin(cabinSeed.rotation);
      let lx = (px - cabinSeed.x) * c - (pz - cabinSeed.z) * s;
      let lz = (px - cabinSeed.x) * s + (pz - cabinSeed.z) * c;
      const halfW = 3.12 + r, halfD = 2.55 + r;
      if (Math.abs(lx) < halfW && Math.abs(lz) < halfD) {
        const ox = halfW - Math.abs(lx), oz = halfD - Math.abs(lz);
        if (ox < oz) lx = Math.sign(lx || 1) * halfW; else lz = Math.sign(lz || 1) * halfD;
        px = cabinSeed.x + lx * c + lz * s;
        pz = cabinSeed.z - lx * s + lz * c;
      }
    }
    return { x: px, z: pz };
  }
  function waterLevelAtPoint(x, z) {
    if (!currentGrid || !currentSize) return null;
    const i = Math.floor(x / CELL + currentSize / 2), j = Math.floor(z / CELL + currentSize / 2);
    if (i < 0 || j < 0 || i >= currentSize || j >= currentSize) return null;
    const kind = typeKeys[currentGrid[j * currentSize + i]];
    if (kind === 'fresh' || kind === 'stream' || kind === 'aquatic') return WATER_STYLES[kind].y;
    if (kind === 'paddy') return WATER_STYLES.paddy.y;
    if (kind === 'tidal' || kind === 'mudflat' || kind === 'rock') return SEA_LEVEL;
    return null;
  }
  function rankedMountTrees(item) {
    const out = [];
    for (const site of canopyTreeSites) {
      const info = treeGeometry(site);
      if (!info) continue;
      out.push({ site, info, d: Math.hypot(site.x - item.x, site.z - item.z) });
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  // Vertical trunk climbers (woodpecker): belly/toes sit on the bark of the
  // real trunk, facing it. foot offset = trunk radius + the model's forward reach.
  function trunkMountPlan(item, model, reservedTrees) {
    const d = model.userData;
    const allTrees = rankedMountTrees(item);
    // Bark-climbing birds prefer broadleaf trunks; pine boughs hide the bird.
    const broadleaf = allTrees.filter(t => !t.info.conifer);
    const trees = broadleaf.length ? broadleaf : allTrees;
    const free = trees.filter(t => !reservedTrees.has(t.site));
    const queue = (free.length ? free : trees).slice(0, 8);
    const seed = animalSeed(item.id);
    for (const { site, info } of queue) {
      const a = (seed % 6283) / 1000 + (info.radius * 17.3) % (Math.PI * 2);
      const dirx = Math.cos(a), dirz = Math.sin(a);
      // Keep the mount below the first crown branches so limbs never cover it.
      const mountY = site.y + Math.max(.82, Math.min(1.28, info.h * .17));
      if (mountY < site.y + .55) continue;
      const tp = trunkPointAt(info, mountY);
      const offset = tp.r + Math.max(.02, -d.boxMinX) + .012;
      reservedTrees.add(site);
      return {
        x: tp.x + dirx * offset, z: tp.z + dirz * offset, y: mountY,
        yaw: Math.atan2(-dirz, dirx), treeSite: site, info, dirx, dirz, trunkRadius: tp.r,
      };
    }
    return null;
  }
  // Tree-climbing snakes: a sloping outer bough, below the crown, with the
  // helix centred on the bough line and a limb back to the real trunk.
  function wrapMountPlan(item, model, reservedTrees, reserved = []) {
    const d = model.userData, s = d.targetScale;
    const trees = rankedMountTrees(item);
    const free = trees.filter(t => !reservedTrees.has(t.site));
    const queue = (free.length ? free : trees).slice(0, 10);
    const seed = animalSeed(item.id);
    for (const { site, info } of queue) {
      const neighbours = [];
      for (const other of canopyTreeSites) {
        if (other === site) continue;
        const oi = treeGeometry(other);
        if (oi) neighbours.push({ x: other.x, z: other.z, r: oi.crownRadiusMax * .5 });
      }
      let best = null;
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8 + seed * .011;
        const dx = Math.cos(a), dz = Math.sin(a);
        const reach0 = info.radius + .16 + .12 * s;
        const tx = site.x + dx * reach0, tz = site.z + dz * reach0;
        let gap = 2.4;
        for (const other of neighbours) gap = Math.min(gap, Math.hypot(tx - other.x, tz - other.z) - other.r);
        for (const used of reserved) gap = Math.min(gap, Math.hypot(tx - used.x, tz - used.z) - .5 - (used.clearance || .25));
        const rank = gap + .2 * Math.cos(a - Math.atan2(item.z - site.z, item.x - site.x));
        if (!best || rank > best.rank) best = { rank, a, dx, dz, x: tx, z: tz };
      }
      if (!best) continue;
      const originY = heightAt(best.x, best.z) + .38 + d.baseLift;
      const tp = trunkPointAt(info, originY + .10 * s);
      const offset = Math.max(info.radius + .16 + .12 * s, tp.r + .12 * s + .16);
      const x = site.x + best.dx * offset, z = site.z + best.dz * offset;
      reservedTrees.add(site);
      reserved.push({ x, z, clearance: .3 * s });
      return {
        x, z, y: heightAt(x, z) + .38 + d.baseLift, lift: .38,
        yaw: Math.atan2(-best.dz, best.dx), treeSite: site, info, dirx: best.dx, dirz: best.dz,
      };
    }
    return null;
  }
  function buildWrapSupport(item, model, d, plan) {
    const group = perchGroup(item.id + ':wrap');
    const s = d.targetScale, yaw = plan.yaw;
    const x = model.position.x, y = model.position.y, z = model.position.z;
    const dirx = Math.cos(yaw), dirz = -Math.sin(yaw);
    const A = new T.Vector3(x, y + .10 * s, z);
    const B = new T.Vector3(x + dirx * .66 * s, y + .89 * s, z + dirz * .66 * s);
    const tp = trunkPointAt(plan.info, Math.max(plan.info.site.y + .3, A.y - .22));
    const trunkStart = new T.Vector3(tp.x, tp.y, tp.z);
    const stub = A.clone().lerp(B, .03);
    supportStick(group, trunkStart, stub, .05 * s + .02);
    const mid = A.clone().lerp(B, .5);
    supportStick(group, stub, mid, .047 * s);
    supportStick(group, mid, B, .041 * s);
    const side = new T.Vector3(-dirz, 0, dirx);
    for (const f of [-1, 1]) {
      const q = A.clone().lerp(B, .35 + f * .12);
      const tip = q.clone().addScaledVector(side, f * .25 * s).add(new T.Vector3(0, .10 * s, 0));
      supportStick(group, q, tip, .012 * s + .008);
      supportLeaf(group, tip, .16, .028, .07, [.25, f * 1.2, .3], f > 0 ? 0x6a964d : 0x7ba85a);
    }
    return group;
  }
  function addReedStalk(group, x, z, groundY, topY, lean, seed) {
    const p0 = new T.Vector3(x, groundY, z);
    const p1 = new T.Vector3(x + lean * .35, groundY + (topY - groundY) * .55, z + lean * .22);
    const p2 = new T.Vector3(x + lean, topY, z + lean * .38);
    const base = .011 + (seed % 3) * .003;
    supportStick(group, p0, p1, base, mat('reedStalk', 0x7b8b50));
    supportStick(group, p1, p2, base * .78, mat('reedStalk', 0x7b8b50));
    if (seed % 3 !== 1) {
      const head = new T.Mesh(geo('reedPlume', () => new T.SphereGeometry(1, 7, 5)), mat('reedHead', 0xa88e56));
      head.position.set(p2.x, p2.y + .08, p2.z);
      head.scale.set(.032, .115, .030);
      head.rotation.z = lean * 1.4;
      head.castShadow = true;
      group.add(head);
    }
  }
  function buildReedSupport(item, model, d) {
    const group = perchGroup(item.id + ':reed');
    const home = model.position.clone();
    const ground = (x, z) => Math.max(SEA_LEVEL - .02, heightAt(x, z));
    const seed = animalSeed(item.id);
    const seats = item.id === 'SHW017'
      ? [[0, 0], [.48, .17], [-.42, .09], [.12, -.52]]
      : [[0, 0]];
    seats.forEach(([dx, dy], i) => {
      const sx = home.x + dx, sz = home.z, top = home.y + dy - d.baseLift;
      const g = ground(sx, sz);
      const lean = .05 * Math.sin(seed + i * 2.3);
      addReedStalk(group, sx, sz, g, top + .36, lean, seed + i);
      addReedStalk(group, sx - .05, sz - .05, g, top + .22, lean + .04, seed + i + 7);
      supportLeaf(group, new T.Vector3(sx + .03, top - .014, sz), .10, .010, .024, [.06, seed * .3 + i, .10], 0x6b974c);
      supportLeaf(group, new T.Vector3(sx - .02, top - .016, sz + .01), .085, .010, .022, [.12, seed * .3 + i + 1.1, -.14], 0x5f8b45);
      supportLeaf(group, new T.Vector3(sx - .02, top - .24, sz - .04), .18, .016, .032, [.1, i * 1.2 + seed * .2, .2], 0x76a052);
    });
    if (item.id === 'SHW028') {
      const top = home.y - d.baseLift;
      supportLeaf(group, new T.Vector3(home.x, top - .016, home.z), .26, .016, .13, [.015, seed * .3, .03], 0x5b8c4b);
      const g = ground(home.x, home.z);
      for (const [dx, dz] of [[-.10, -.13], [.09, -.15]]) {
        addReedStalk(group, home.x + dx, home.z + dz, g, top + .42 + Math.abs(dx) * 2, .06 * Math.sign(dx || 1), seed + 3 + (dx > 0 ? 1 : 0));
      }
    }
    const extra = item.id === 'SHW028' ? 2 : 3;
    for (let i = 0; i < extra; i++) {
      const a = seed * .01 + 2.2 + i * 2.1, r = .30 + i * .05;
      const sx = home.x + Math.cos(a) * r, sz = home.z + Math.sin(a) * r;
      const g = ground(sx, sz);
      addReedStalk(group, sx, sz, g, Math.max(home.y + .08, g + 1.05 + i * .08), .07 * Math.sin(a * 1.7), seed + 31 + i);
      supportLeaf(group, new T.Vector3(sx + .06, g + .62 + i * .08, sz), .14, .015, .034, [.3, a, .25], 0x6e9a4b);
    }
    return group;
  }
  function buildLeafSupport(item, model, d) {
    const group = perchGroup(item.id + ':leaf');
    const x = model.position.x, y = model.position.y, z = model.position.z;
    const top = y - d.baseLift;
    const g = heightAt(x, z);
    const water = waterLevelAtPoint(x, z);
    const baseY = Math.max(g, (water ?? g) - .02);
    const seed = animalSeed(item.id);
    supportStick(group, new T.Vector3(x - .02, baseY, z - .02), new T.Vector3(x - .01, top - .06, z - .01), .017, mat('leafStalk', 0x5c8a4a));
    // The broad leaf's top surface is exactly the frog's foot contact plane.
    const leaf = new T.Mesh(geo('broadLeaf', () => new T.SphereGeometry(1, 12, 7)), mat('broadLeaf', 0x4f894a));
    leaf.position.set(x, top - .016, z);
    leaf.scale.set(.24, .016, .16);
    leaf.rotation.y = seed * .002;
    leaf.castShadow = true; leaf.receiveShadow = true;
    group.add(leaf);
    // Flush midrib and radiating veins (kept below the foot contact plane).
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7 + seed * .002;
      const ex = x + Math.cos(a) * .205, ez = z + Math.sin(a) * .132;
      supportStick(group, new T.Vector3(x + Math.cos(a) * .015, top - .003, z + Math.sin(a) * .01),
        new T.Vector3(ex, top - .006, ez), .0018, mat('leafVein', 0x3d6d3b));
    }
    for (const [sx, sz, s, rot] of [[.30, .14, .18, .4], [-.27, .19, .17, 1.2], [-.05, -.28, .16, 2.1]]) {
      const px = x + sx, pz = z + sz, gy = heightAt(px, pz);
      const ly = top - .16 - Math.abs(sx) * .1;
      supportStick(group, new T.Vector3(px, Math.max(gy, baseY), pz), new T.Vector3(px, ly - .03, pz), .010, mat('leafStalk', 0x5c8a4a));
      const other = new T.Mesh(geo('broadLeaf', () => new T.SphereGeometry(1, 12, 7)), mat('broadLeaf2', 0x588f4a));
      other.position.set(px, ly, pz);
      other.scale.set(s, s * .070, s * .70);
      other.rotation.y = rot;
      other.castShadow = true;
      group.add(other);
    }
    for (let i = 0; i < 4; i++) {
      const a = seed * .01 + 2.0 + i * 1.7, r = .42 + i * .05;
      const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
      const gy = Math.max(SEA_LEVEL - .02, heightAt(sx, sz));
      addReedStalk(group, sx, sz, gy, Math.max(y + .10, gy + .86 + i * .08), .06 * Math.sin(a * 2), seed + 5 + i);
      supportLeaf(group, new T.Vector3(sx + .05, gy + .55 + i * .07, sz), .13, .015, .034, [.32, a, .22], 0x6c994c);
    }
    return group;
  }
  function buildRockSupport(item, model, d) {
    const group = perchGroup(item.id + ':rock');
    const x = model.position.x, y = model.position.y, z = model.position.z;
    const seed = animalSeed(item.id);
    // Matches motion.js heightSampler: the stone top is y + .025 at its centre.
    const stone = new T.Mesh(geo('perchStone', () => new T.SphereGeometry(1, 14, 9)), stoneSurface());
    stone.position.set(x, y - .195, z);
    stone.scale.set(.55, .22, .35);
    stone.rotation.y = seed * .002;
    if(item.id==='SHW045'){
      stone.geometry=geo('viperSlab',()=>new T.CylinderGeometry(1,1.17,2,15));
      stone.scale.set(.54,.16,.46);
      stone.position.y=d.supportY-.16;
    }
    stone.castShadow = true; stone.receiveShadow = true;
    group.add(stone);
    for (let i = 0; i < 3; i++) {
      const a = seed * .01 + i * 2.1, r = .50 + i * .14;
      const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
      const s = .14 + i * .035, gy = heightAt(sx, sz);
      const pebble = new T.Mesh(fieldRock(i),
        mat(i % 2 ? 'perchStoneDark' : 'perchStoneLight', i % 2 ? 0x86867c : 0xa6a397));
      pebble.position.set(sx, gy + s * .22, sz);
      pebble.scale.set(s, s * .46, s * .72);
      pebble.rotation.y = a;
      pebble.castShadow = true; pebble.receiveShadow = true;
      group.add(pebble);
    }
    return group;
  }
  function findBankSite(x, z) {
    if (!currentGrid) return null;
    const n = currentSize, cx = Math.floor(x / CELL + n / 2), cz = Math.floor(z / CELL + n / 2);
    const water = new Set(['fresh', 'tidal', 'stream', 'aquatic']);
    for (let r = 1; r <= 12; r++) {
      let best = null, bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const X = cx + dx, Y = cz + dy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const kind = typeKeys[currentGrid[Y * n + X]];
        if (water.has(kind)) continue;
        const p = cellCenter(X, Y);
        if (heightAt(p.x, p.z) < SEA_LEVEL + .02) continue;
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) return best;
    }
    return null;
  }

  // Resolve once per habitat/phase. Never build scenery for a hiding pose.
  // Index nearby stones once per landscape, including the small paired stones.
  const reservedCover=new Set();
  let stoneRevision=-1;
  function indexStoneGaps(){
    if(stoneRevision===coverRevision)return;
    stoneRevision=coverRevision;
    const bins=new Map(),key=(x,z)=>Math.floor(x/3)+','+Math.floor(z/3);
    for(const o of rockObstacles){
      const k=key(o.x,o.z);
      if(!bins.has(k))bins.set(k,[]);
      bins.get(k).push(o);
      o.mesh?.updateMatrixWorld(true);
    }
    for(const o of rockObstacles){
      o.nearby=[];
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const bin=bins.get(key(o.x+i*3,o.z+j*3));
        if(bin)o.nearby.push(...bin);
      }
      o.partner=o.nearby.find(q=>q!==o&&Math.hypot(q.x-o.x,q.z-o.z)<(q.r+o.r)*1.65&&Math.hypot(q.x-o.x,q.z-o.z)>(q.r+o.r)*.75);
    }
  }
  // Trace inward at eye height. The head clears the real silhouette while
  // the rest of the pose stays behind the lip, even on uneven ground.
  function fitStoneOpening(a,d){
    const direction=new T.Vector3(Math.cos(a.yaw),0,-Math.sin(a.yaw));
    const eye=a.snake?Math.max(.024,d.targetScale*.096):Math.max(.012,(d.crown+d.baseLift)*.62);
    const origin=a.p.clone().addScaledVector(direction,1.6);
    origin.y=heightAt(a.p.x,a.p.z)+eye;
    const ray=new T.Raycaster(origin,direction.clone().negate(),0,2.45);
    const meshes=a.stone.nearby.filter(o=>o.mesh&&Math.hypot(o.x-a.p.x,o.z-a.p.z)<1.4).map(o=>o.mesh);
    const hit=ray.intersectObjects(meshes,false)[0];
    if(!hit)return;
    a.lip=hit.point.clone().addScaledVector(direction,.018);
    const reach=a.snake?d.coilReach||.08:Math.max(.018,d.boxMaxX*.68);
    a.p.copy(a.lip).addScaledVector(direction,-reach);
    a.p.y=heightAt(a.p.x,a.p.z)+(a.snake?0:d.baseLift);
  }
  const hiddenActions=new Set(['hide','shelter','hibernate']);
  function shelterPlan(id,d,f,mode){
    const entry=window.wildlifeBehavior(id,f);
    const loc=entry?.location||'';
    const hare=id==='SHW004'&&(mode==='shelter'||mode==='alert'&&/灌/.test(loc));
    const peek=(mode==='alert'&&/石堆/.test(loc)&&/探视/.test(entry.type))||(mode==='ambush'&&/石缝/.test(loc));
    if(!hiddenActions.has(mode)&&!hare&&!peek)return null;
    const home=d.home, bird=+id.slice(3)>=5&&+id.slice(3)<=25;
    const snake=['snake','thick','slender','viper'].includes(d.source.shape);
    const picks=[], phase=(animalSeed(id)%997)*2.4;
    const offer=(x,z,kind,rank,r=0,y=null,yaw=null,stone=null)=>{
      const dx=home.x-x,dz=home.z-z,dist=Math.hypot(dx,dz);
      yaw??=dist>.05?Math.atan2(-dz,dx):phase;
      const px=x+Math.cos(yaw)*r,pz=z-Math.sin(yaw)*r;
      const slot=[Math.round(px*3),Math.round(pz*3),Math.round((y||0)*3)].join('/');
      if(picks.some(p=>p.slot===slot))return;
      const score=dist+rank+(dist>12?12:0)+(reservedCover.has(slot)?20:0);
      if(picks.length>=Math.max(1,d.friends.length+1)&&picks.at(-1).score<=score)return;
      const h=y??heightAt(px,pz);
      if(y==null&&h<SEA_LEVEL-.01)return;
      const depth=kind==='leaf'?.53:kind==='洞口'?.34:0;
      const lift=snake?0:d.baseLift-depth*(d.crown+d.baseLift);
      picks.push({stone,slot,score,kind,yaw,p:new T.Vector3(px,h+lift,pz),snake});
      picks.sort((a,b)=>a.score-b.score);
      if(picks.length>d.friends.length+1)picks.pop();
    };
    if(bird){
      for(const t of canopyTreeSites)for(const b of t.perches||[]){
        const p=b.shelter||b;
        offer(p.x,p.z,'枝叶',/芦苇/.test(loc)?9:0,0,p.y+.015,Math.atan2(-b.dz,b.dx)+(id==='SHW010'?Math.PI:0));
      }
    }
    if(!bird&&!hare){
      if(d.burrow&&/洞|穴/.test(loc))offer(d.burrow.x,d.burrow.z,'洞口',-3,0,null,d.burrow.yaw);
      indexStoneGaps();
      for(const o of rockObstacles){
        const rank=/石|裂隙/.test(loc)?0:8;
        // At the outward junction of two neighbouring stones, leave a
        // clear line of sight to the snout. Prefer a seam to a lone edge.
        const near=o.partner;
        if(near){
          let yaw=Math.atan2(near.x-o.x,near.z-o.z);
          if((home.x-o.x)*Math.cos(yaw)-(home.z-o.z)*Math.sin(yaw)<0)yaw+=Math.PI;
          offer((o.x+near.x)/2,(o.z+near.z)/2,'石缝',rank,(o.r+near.r)*.49,null,yaw,o);
        }else offer(o.x,o.z,'石侧',rank+1,o.r*1.18,null,null,o);
      }
      if(/枯木|腐木/.test(loc))for(let i=0;i<currentGrid.length;i++){
        if(typeKeys[currentGrid[i]]!=='deadwood')continue;
        const x=i%currentSize,z=Math.floor(i/currentSize),p=cellCenter(x,z);
        offer(p.x,p.z,'枯木',0,.16,null,-.5+((x*7+z*3)%10)/10);
      }
      if(/泥洞|泥岸/.test(loc)){
        const bank=findBankSite(home.x,home.z);
        if(bank)offer(bank.x,bank.z,'泥岸',1);
      }
    }
    if(!bird)for(const t of canopyShrubSites)offer(t.x,t.z,'灌丛',hare?0:9,t.shelterRadius||.38);
    for(const t of coverSites){
      const k=t.kind;
      if(hare&&k!=='shrub')continue;
      if(bird&&k!=='reed'&&k!=='saltmarsh')continue;
      if(k==='shrub')offer(t.x,t.z,'灌丛',hare?0:9,t.shelterRadius||.32);
      else if(k==='leaf'&&!hare)offer(t.x,t.z,'leaf',/叶/.test(loc)?0:6,.06);
      else if(k==='reed'||k==='saltmarsh')offer(t.x,t.z,'苇丛',/芦苇/.test(loc)?0:7,.16,heightAt(t.x,t.z)+(bird?.29:.02));
      else if(['grass','groundcover','dryfarm','paddy','aquatic'].includes(k)){
        const broad=id==='SHW047'&&k!=='grass';
        offer(t.x,t.z,broad?'叶下':'草丛',broad?0:/草/.test(loc)?3:10,.12,broad?heightAt(t.x,t.z)+.09:null);
      }
    }
    for(const a of picks)if(a.stone)fitStoneOpening(a,d);
    return picks.length?picks:null;
  }
  function placeHidden(body,d,time,mode){
    const u=body.userData,a=u.cover;
    const slow=mode==='hibernate',t=time*(slow?.92:2.05)+body.id;
    const peek=Math.max(0,Math.sin(t*.58))**6;
    body.position.copy(a.p);
    body.rotation.set(0,a.yaw+.055*Math.sin(t*.74),.018*Math.sin(t));
    if(a.snake)body.rotation.z=0;
    else{
      const rise=Math.max(.04,d.crown+d.baseLift);
      body.position.y+=rise*(.018*Math.sin(t)+(slow?.02:.075)*peek);
      if(d.source.shape==='hare'&&body.morphTargetInfluences){
        body.morphTargetInfluences[0]=.06*Math.sin(t)+.24*peek;
        body.morphTargetInfluences[2]=.86-.17*peek;
      }
    }
  }
  function lightAtOpening(body,d){
    const u=body.userData,a=u.discoveryAnchor;
    if(!a)return;
    if(u.cover?.lip)a.copy(u.cover.lip);
    else if(u.cover?.snake&&u.snout)a.copy(u.snout).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position);
    else{
      a.copy(body.position);
      a.y+=d.crown;
      if(u.cover){
        const reach=(d.source.id==='SHW010'?-1:1)*Math.min(.25,Math.max(.02,d.boxMaxX*.72));
        a.x+=reach*Math.cos(body.rotation.y);a.z-=reach*Math.sin(body.rotation.y);
      }else if(d.wallNormal)a.addScaledVector(d.wallNormal,.045);
    }
  }
  function makeShelterFx(kind, id, model, d) {
    const bodyLength = (d.sourceLength || .5) * (d.targetScale || 1);
    const L = Math.min(1.8, Math.max(.28, Math.min(bodyLength, (d.crown || .4) * 1.45)));
    const H = Math.min(1.6, Math.max(.14, d.crown || L * .48));
    const seed = (animalSeed(id) % 997) / 997;
    const phase = seed * Math.PI * 2;
    const group = new T.Group();
    group.name = 'Shelter ' + kind + ' ' + id;
    const root = new T.Group();
    group.add(root);
    const discGeo = geo('shelterDisc', () => new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2));
    const add = (geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, parent = root) => {
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = mesh.receiveShadow = true; mesh.userData.cover = true;
      parent.add(mesh); return mesh;
    };
    if (kind === 'puddle') {
      const water = new T.MeshStandardMaterial({ color: 0x7fb1c4, roughness: .16, metalness: .12, transparent: true, opacity: .58, depthWrite: false });
      add(discGeo, water, 0, .003, 0, L * .82, 1, L * .64, 0, 0, 0).castShadow = false;
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const ringMat = new T.MeshBasicMaterial({ color: 0xd9f2ff, transparent: true, opacity: .45, depthWrite: false });
        const ring = add(geo('shelterRing', () => new T.RingGeometry(.72, 1, 28).rotateX(-Math.PI / 2)), ringMat,
          0, .008, 0, .2, 1, .2, 0, 0, 0, root);
        ring.castShadow = false; rings.push(ring);
      }
      const dropCount = 34;
      const dropGeo = new T.BufferGeometry();
      const dropPos = new Float32Array(dropCount * 3);
      dropGeo.setAttribute('position', new T.BufferAttribute(dropPos, 3));
      const drops = new T.Points(dropGeo, new T.PointsMaterial({
        color: 0xdff6ff, size: Math.max(.03, L * .075), transparent: true, opacity: .9,
        depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true,
      }));
      drops.frustumCulled = false; root.add(drops);
      const dropPhases = Array.from({ length: dropCount }, (_, i) => ({
        angle: i * 2.399963, phase: (i * .137) % 1, speed: .55 + (i % 5) * .11,
        radius: .18 + (i % 7) * .075, height: .12 + (i % 4) * .055,
      }));
      const fx = { kind, group, root, L, H, phase, drops: { points: drops, geo: dropGeo, phases: dropPhases }, rings };
      shelterRoot?.add(group);
      return fx;
    }
  }
  function updateShelterFx(id, model, d, mode, time, f) {
    const kind='puddle';
    let fx=shelterFx.get(id);
    if(id!=='SHW023'||mode!=='bathe'){
      if(fx)fx.group.visible=false;
      return;
    }
    if (!fx || fx.kind !== kind) {
      if (fx) shelterRoot?.remove(fx.group);
      fx = makeShelterFx(kind, id, model, d);
      shelterFx.set(id, fx);
    }
    fx.group.visible = true;
    if (kind === 'puddle') {
      // The bird is stationary in the puddle; follow its actual foot position
      // so the water never sits a step beside it after a placement correction.
      fx.group.position.set(model.position.x, heightAt(model.position.x, model.position.z) + .006, model.position.z);
      fx.group.rotation.y = model.rotation.y;
    } else {
      fx.group.position.copy(model.position);
      fx.group.rotation.y = model.rotation.y;
    }
    if (fx.drops) {
      const pos = fx.drops.geo.attributes.position;
      for (let i = 0; i < fx.drops.phases.length; i++) {
        const p = fx.drops.phases[i];
        const u = (time * p.speed * .65 + p.phase) % 1;
        const r = u * p.radius * fx.L;
        pos.setXYZ(i, Math.cos(p.angle) * r, .02 + Math.sin(Math.PI * u) * p.height * fx.L, Math.sin(p.angle) * r * .8);
      }
      pos.needsUpdate = true;
      fx.rings.forEach((ring, i) => {
        const u = (time * .55 + i / 3) % 1;
        ring.scale.setScalar(.18 + u * .5 * fx.L);
        ring.material.opacity = .42 * (1 - u) * (1 - u);
      });
    }
  }

  function findWaterSite(x, z) {
    if (!currentGrid) return null;
    const n = currentSize, cx = Math.floor(x / CELL + n / 2), cz = Math.floor(z / CELL + n / 2);
    const water = new Set(['fresh', 'stream', 'aquatic', 'tidal']);
    for (let r = 0; r <= 8; r++) {
      let best = null, bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const X = cx + dx, Y = cz + dy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const kind = typeKeys[currentGrid[Y * n + X]];
        if (!water.has(kind)) continue;
        const p = cellCenter(X, Y);
        const level = waterLevelAtPoint(p.x, p.z);
        if (level == null || heightAt(p.x, p.z) > level + .005) continue;
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) return best;
    }
    return null;
  }
  // ---------- lightweight wildlife props ----------
  // Small modelled food items, prey, tongues, eggs and nest material. Every
  // prop is modelled in real metres; beak props are rescaled by propScale so
  // they stay physically sized on the head.
  const PROP_MATERIALS = new Map();
  function propMaterial(color, options = {}) {
    const key = color + ':' + (options.opacity ?? '') + ':' + (options.emissive ?? '') + ':' + (options.side ?? '');
    if (!PROP_MATERIALS.has(key)) {
      PROP_MATERIALS.set(key, new T.MeshLambertMaterial({ color, ...options }));
    }
    return PROP_MATERIALS.get(key);
  }
  function propEllipsoid(parent, color, x, y, z, sx, sy, sz, rotation = [0, 0, 0], options = {}) {
    const mesh = new T.Mesh(geo('propSphere', () => new T.SphereGeometry(1, 10, 7)), propMaterial(color, options));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0);
    parent.add(mesh);
    return mesh;
  }
  function propRod(parent, color, ax, ay, az, bx, by, bz, radius, options = {}) {
    const a = new T.Vector3(ax, ay, az), b = new T.Vector3(bx, by, bz);
    const len = a.distanceTo(b);
    if (len < 1e-5) return null;
    const mesh = new T.Mesh(geo('propRod', () => new T.CylinderGeometry(.55, 1, 1, 5)), propMaterial(color, options));
    mesh.position.copy(a).lerp(b, .5);
    mesh.scale.set(radius, len, radius);
    mesh.quaternion.setFromUnitVectors(SUPPORT_UP, b.clone().sub(a).normalize());
    parent.add(mesh);
    return mesh;
  }
  function makeWildlifeProp(kind) {
    const g = new T.Group();
    g.name = 'wildlife-prop:' + kind;
    g.userData.stageProp = true;
    const ell = (c, x, y, z, sx, sy, sz, rot, opts) => propEllipsoid(g, c, x, y, z, sx, sy, sz, rot, opts);
    const rod = (c, a, b, r, opts) => propRod(g, c, a[0], a[1], a[2], b[0], b[1], b[2], r, opts);
    const wing = { transparent: true, opacity: .58, depthWrite: false, side: T.DoubleSide };
    switch (kind) {
      case 'insect':
        ell(0x7a6437, .008, 0, 0, .013, .0052, .0058);
        ell(0x2e2822, -.002, .001, 0, .0058, .0058, .0058);
        ell(0x2e2822, -.010, .002, 0, .0042, .0042, .0042);
        ell(0x17130f, -.012, .004, .0036, .0015, .0015, .0015);
        ell(0x17130f, -.012, .004, -.0036, .0015, .0015, .0015);
        ell(0xd4d7ca, -.001, .007, .011, .014, .0011, .0048, [.35, -.3, .15], wing);
        ell(0xd4d7ca, -.001, .007, -.011, .014, .0011, .0048, [.35, .3, -.15], wing);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rod(0x342c24, [-.006 + i * .007, -.002, 0], [-.008 + i * .008, -.010, s * .013], .00045);
        rod(0x342c24, [-.013, .006, .002], [-.021, .011, .004], .00035);
        rod(0x342c24, [-.013, .006, -.002], [-.020, .010, -.005], .00035);
        break;
      case 'fly':
        ell(0x3a352f, .006, 0, 0, .010, .0048, .0052);
        ell(0x22201c, -.001, .001, 0, .0048, .0048, .0048);
        ell(0x2c1a15, -.007, .002, 0, .0038, .0038, .0038);
        ell(0x9b4a38, -.008, .004, .0026, .0017, .0017, .0017);
        ell(0x9b4a38, -.008, .004, -.0026, .0017, .0017, .0017);
        ell(0xdde0d5, .002, .006, .009, .0125, .0012, .0052, [.4, -.35, .2], wing);
        ell(0xdde0d5, .002, .006, -.009, .0125, .0012, .0052, [.4, .35, -.2], wing);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rod(0x2b2622, [-.006 + i * .006, -.002, 0], [-.008 + i * .007, -.011, s * .012], .0004);
        break;
      case 'moth':
        ell(0x6d5b48, .005, 0, 0, .010, .005, .0055);
        ell(0x51443a, -.002, .001, 0, .0042, .0042, .0042);
        ell(0x4b3d30, -.007, .002, 0, .0032, .0032, .0032);
        ell(0xe4ddc8, .000, .006, .012, .0145, .0011, .0082, [.25, -.3, .1], { ...wing, opacity: .62 });
        ell(0xe4ddc8, .000, .006, -.012, .0145, .0011, .0082, [.25, .3, -.1], { ...wing, opacity: .62 });
        rod(0x4b3d30, [-.008, .006, .002], [-.017, .013, .006], .0005);
        rod(0x4b3d30, [-.008, .006, -.002], [-.017, .013, -.006], .0005);
        break;
      case 'berry':
        ell(0x4b2e5a, -.006, .008, .003, .007, .007, .007);
        ell(0x5c3a70, .003, .009, -.005, .0065, .0065, .0065);
        ell(0x3f274e, .005, .008, .007, .006, .006, .006);
        rod(0x5a6b3d, .002, .009, 0, .016, .019, .004, .0012);
        ell(0x5c8647, .017, .021, .005, .009, .0012, .0042, [.1, .9, .2]);
        break;
      case 'seed':
        ell(0xc9a85b, .000, .007, 0, .008, .0055, .0045, [0, 0, .1]);
        ell(0xb08f47, .006, .006, .002, .0065, .0045, .0038, [0, .5, -.2]);
        break;
      case 'worm':
        for(let i=0;i<24;i++)ell(i===6||i===7?0xd99a77:i%2?0xa35445:0xc4735a,0,0,0,1,1,1);
        ell(0x492b20,0,0,0,1,1,1);
        for(let i=0;i<15;i++)ell([0x72452b,0x936341,0xb98554,0x5d3928][i%4],0,0,0,1,1,1);
        break;
      case 'grub':
        for (let i = 0; i < 4; i++) ell(i % 2 ? 0xe4d4a4 : 0xd7c58f, -.011 + i * .0075, .007, Math.sin(i * 1.1) * .0015, .006, .0046, .0046);
        ell(0x8c633c, .022, .008, 0, .004, .0036, .0036);
        break;
      case 'fish':
        ell(0x8f9f9c, 0, .012, 0, .031, .0125, .0072);
        ell(0x6e8484, -.004, .019, 0, .024, .0058, .0055);
        ell(0xb5c2bd, .001, .006, 0, .022, .0048, .005);
        ell(0xa9b7b2, -.036, .012, .0055, .011, .006, .0018, [0, .45, .2]);
        ell(0xa9b7b2, -.036, .012, -.0055, .011, .006, .0018, [0, -.45, .2]);
        ell(0x6c8585, -.002, .026, 0, .010, .0065, .0014, [0, 0, -.3]);
        ell(0x121719, .019, .017, .0047, .0026, .0026, .0012);
        ell(0x121719, .019, .017, -.0047, .0026, .0026, .0012);
        ell(0xdfe6de, -.002, .010, 0, .010, .0012, .003, [0, 0, .1], { opacity: .35, transparent: true, depthWrite: false });
        break;
      case 'frog':
        ell(0x718a47, 0, .014, 0, .017, .011, .014);
        ell(0x829b52, .018, .019, 0, .0095, .0082, .010);
        ell(0x516637, -.012, .014, .009, .011, .008, .0055, [.3, .4, .3]);
        ell(0x516637, -.012, .014, -.009, .011, .008, .0055, [-.3, -.4, -.3]);
        ell(0xb7c47f, 0, .009, 0, .012, .0045, .009);
        ell(0xe0c24f, .022, .026, .0058, .0032, .0032, .0032);
        ell(0xe0c24f, .022, .026, -.0058, .0032, .0032, .0032);
        ell(0x15130f, .023, .027, .0068, .0015, .0017, .0012);
        ell(0x15130f, .023, .027, -.0068, .0015, .0017, .0012);
        rod(0x5d733c, [.016, .008, .007], [.026, .002, .012], .0016);
        rod(0x5d733c, [.016, .008, -.007], [.026, .002, -.012], .0016);
        rod(0x5d733c, [-.014, .008, .007], [-.028, .002, .013], .0018);
        rod(0x5d733c, [-.014, .008, -.007], [-.028, .002, -.013], .0018);
        break;
      case 'mouse':
        ell(0x8a8174, 0, .016, 0, .026, .014, .012);
        ell(0x9a9184, .028, .022, 0, .012, .010, .0095);
        ell(0xa89f90, .034, .019, 0, .007, .0048, .005);
        ell(0x746c60, .033, .020, .0045, .0014, .0014, .0011);
        ell(0x746c60, .033, .020, -.0045, .0014, .0014, .0011);
        ell(0x9b8476, .020, .032, .007, .0062, .0072, .0022, [.2, 0, -.3]);
        ell(0x9b8476, .020, .032, -.007, .0062, .0072, .0022, [-.2, 0, -.3]);
        rod(0xb19483, [-.024, .010, 0], [-.060, .006, .010], .0015);
        ell(0x746c60, .038, .024, 0, .0022, .0022, .0022);
        break;
      case 'mudPellet':
        ell(0x8c7759, 0, .010, 0, .012, .010, .011);
        ell(0x9c8668, .009, .007, .004, .007, .006, .007);
        ell(0x77664d, -.007, .006, -.004, .007, .006, .0065);
        break;
      case 'twig':
        rod(0x71583d, -.045, .004, 0, .046, .009, .006, .0024);
        rod(0x71583d, -.006, .006, 0, .022, .020, -.014, .0019);
        rod(0x7c6a4a, -.020, .006, .002, -.036, .016, .010, .0014);
        ell(0x6e9a4d, .050, .010, .007, .013, .0014, .0048, [.2, .6, .2]);
        break;
      case 'egg':
        ell(0xded7be, 0, .014, 0, .011, .015, .011);
        ell(0x9c8a6b, .004, .018, .008, .0016, .0016, .001, [0, 0, 0]);
        ell(0x9c8a6b, -.004, .011, .009, .0014, .0014, .0009);
        break;
      case 'woodchip':
        for (let i = 0; i < 5; i++) {
          ell(i % 2 ? 0xb3915c : 0xd0b278, (i - 2) * .006, .004 + (i % 2) * .005, ((i * 7) % 5 - 2) * .004, .0045, .0016, .0032, [i * .7, i * 1.1, .2]);
        }
        break;
      case 'eggstring':
        for (let i = 0; i < 6; i++) {
          const x = -.045 + i * .020, z = Math.sin(i * 1.4) * .015;
          ell(0xdfe7d6, x, .008, z, .0072, .0072, .0072, [0, 0, 0], { transparent: true, opacity: .68 });
          ell(0x262924, x, .008, z, .0026, .0026, .0026);
        }
        rod(0x7e9a86, -.052, .007, 0, .064, .007, .006, .0012);
        break;
      default:
        break;
    }
    return g;
  }
  function makeTongueProp() {
    const g = new T.Group();
    g.name = 'snake tongue';
    g.userData.stageProp = true;
    propRod(g, 0xa33b4d, 0, 0, 0, .034, 0, 0, .0018);
    propRod(g, 0xb5485d, .030, 0, 0, .054, 0, .011, .0013);
    propRod(g, 0xb5485d, .030, 0, 0, .054, 0, -.011, .0013);
    return g;
  }
  function buildReedNest(model, d) {
    const group = perchGroup(model.name + ':nest');
    const home = model.position.clone();
    const top = home.y - d.baseLift;
    const nx = home.x + .34, nz = home.z + .24, ny = top + .12;
    for (const [ox, oz] of [[-.05, 0], [.05, .02], [0, -.05]]) {
      const gx = nx + ox, gz = nz + oz;
      addReedStalk(group, gx, gz, Math.max(SEA_LEVEL - .02, heightAt(gx, gz)), ny + .26, .03, 71);
    }
    const cup = new T.Mesh(geo('reedCup', () => new T.SphereGeometry(1, 12, 7)), mat('reedCup', 0x6c5a3f));
    cup.position.set(nx, ny, nz); cup.scale.set(.085, .052, .085); cup.castShadow = true;
    group.add(cup);
    const rim = new T.Mesh(geo('reedRim', () => new T.TorusGeometry(.076, .013, 5, 14)), mat('reedRim', 0x89744f));
    rim.rotation.x = Math.PI / 2; rim.position.set(nx, ny + .045, nz); rim.castShadow = true;
    group.add(rim);
    for (let i = 0; i < 3; i++) {
      const egg = new T.Mesh(geo('nestEgg', () => new T.SphereGeometry(1, 10, 8)), mat('nestEgg', 0xded7be));
      egg.position.set(nx + (i - 1) * .032, ny + .040, nz + (i % 2 ? .018 : -.014));
      egg.scale.set(.018, .024, .018);
      egg.rotation.z = (i - 1) * .25;
      group.add(egg);
    }
    const leaf = supportLeaf(group, new T.Vector3(nx - .11, ny + .10, nz - .02), .20, .022, .045, [.2, 1.2, .35], 0x6c984c);
    group.visible = false;
    return group;
  }
  function buildSwallowNest(item, model, d) {
    const all = geckoWalls.filter(m => m.house);
    if (!all.length) return null;
    // Two swallow species may breed at once; keep their mud nests on separate
    // eave mounts instead of stacking them on the same wall point.
    let mounts = all.filter(m => !swallowNestMounts.has(m));
    if (!mounts.length) mounts = all;
    let best = null, bestD = Infinity;
    for (const m of mounts) {
      const dist = Math.hypot(m.point.x - model.position.x, m.point.z - model.position.z);
      if (dist < bestD) { bestD = dist; best = m; }
    }
    if (!best) return null;
    swallowNestMounts.add(best);
    const normal = new T.Vector3(Math.sin(best.yaw), 0, Math.cos(best.yaw));
    const group = perchGroup(item.id + ':nest');
    const bx = best.point.x + normal.x * .012, bz = best.point.z + normal.z * .012;
    const by = best.point.y + .28;
    const cx = bx + normal.x * .065, cz = bz + normal.z * .065;
    const base = new T.Mesh(geo('swallowNestBase', () => new T.SphereGeometry(1, 12, 7)), mat('mudNest', 0x9a8464));
    base.position.set(cx, by, cz);
    base.scale.set(.085, .052, .085);
    base.rotation.y = best.yaw;
    base.castShadow = true;
    group.add(base);
    const bowl = new T.Mesh(geo('swallowNestCup', () => new T.SphereGeometry(1, 12, 7)), mat('mudNestDark', 0x6d5a42));
    bowl.position.set(cx, by + .038, cz);
    bowl.scale.set(.064, .032, .064);
    group.add(bowl);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const pel = new T.Mesh(geo('mudPelletBall', () => new T.SphereGeometry(1, 7, 5)), mat('mudNest', 0x9a8464));
      pel.position.set(cx + Math.cos(a) * .072, by + .022 + (i % 2) * .014, cz + Math.sin(a) * .072);
      pel.scale.setScalar(.018 + (i % 3) * .003);
      group.add(pel);
    }
    for (let i = 0; i < 3; i++) {
      const egg = new T.Mesh(geo('nestEgg', () => new T.SphereGeometry(1, 10, 8)), mat('nestEgg', 0xded7be));
      egg.position.set(cx + (i - 1) * .026, by + .060, cz + (i % 2 ? .012 : -.012));
      egg.scale.set(.014, .019, .014);
      group.add(egg);
    }
    group.visible = false;
    const perch = new T.Vector3(cx + normal.x * .035, by + .085, cz + normal.z * .035);
    return { group, perch, normal, wallPoint: best.point.clone() };
  }
  function setupStageProps(item, model, d) {
    // Remove any previous stage props (models persist while the island changes).
    for (const prop of d.beakProps || []) prop.parent?.remove(prop);
    for (const prop of d.worldProps || []) animalRoot.remove(prop);
    d.beakProps = []; d.beakPropByKind = null; d.worldProps = [];
    d.tongue = null; d.prey = null; d.toadFly = null; d.toadEggs = null; d.chips = null;
    d.nestStage = null;
    if (!d.throat && item.id === 'SHW046') {
      const throat = new T.Mesh(geo('propSphere', () => new T.SphereGeometry(1, 10, 7)), propMaterial(0xd9df99));
      throat.position.set(.40, .20, 0);
      throat.visible = false;
      throat.userData.stageProp = true;
      model.add(throat);
      d.throat = throat;
    }
    const head = model.getObjectByName('Neck and head');
    if (head && head.userData.beakTip) {
      const table = {
        SHW010: ['grub'], SHW011: ['insect'], SHW013: ['insect'], SHW014: ['twig'], SHW015: ['twig'],
        SHW016: ['insect', 'seed'], SHW017: ['insect'], SHW018: ['fly', 'mudPellet'], SHW019: ['fly', 'mudPellet'],
        SHW020: ['berry'], SHW021: ['berry'], SHW022: ['worm'], SHW023: ['worm'], SHW024: ['worm'], SHW025: ['worm'],
      }[item.id];
      if (table) {
        d.beakPropByKind = {};
        for (const kind of table) {
          const prop = makeWildlifeProp(kind);
          prop.position.copy(head.userData.beakTip);
          prop.scale.setScalar(d.propScale * (kind === 'twig' ? 1.35 : 1));
          prop.visible = false;
          head.add(prop);
          d.beakProps.push(prop);
          d.beakPropByKind[kind] = prop;
        }
      }
      if (item.id === 'SHW010') {
        const chips = makeWildlifeProp('woodchip');
        chips.position.copy(head.userData.beakTip);
        chips.scale.setScalar(d.propScale);
        chips.visible = false;
        head.add(chips);
        d.chips = chips; d.beakProps.push(chips);
      }
    }
    const info = animalPlacement(item.id);
    if (['snake', 'slender', 'thick', 'viper'].includes(info.shape)) {
      if (model.userData.tongueTip) {
        const tongue = makeTongueProp();
        tongue.position.copy(model.userData.tongueTip);
        if (model.userData.headQuat) tongue.quaternion.copy(model.userData.headQuat);
        d.tongueScale = Math.min(1.6, .55 + (d.sourceLength || .8) * .55);
        tongue.scale.setScalar(d.propScale * d.tongueScale);
        tongue.visible = false;
        model.add(tongue);
        d.tongue = tongue; d.beakProps.push(tongue);
      }
      const preyKind = {
        SHW034: 'frog', SHW035: 'fish', SHW036: 'fish', SHW037: 'mouse', SHW038: 'mouse',
        SHW039: 'mouse', SHW041: 'mouse', SHW042: 'frog', SHW043: 'frog', SHW044: 'worm', SHW045: 'mouse',
      }[item.id];
      if (preyKind) {
        const prey = makeWildlifeProp(preyKind);
        prey.visible = false;
        prey.userData.kind = preyKind;
        animalRoot.add(prey);
        d.prey = prey; d.worldProps.push(prey);
      }
    }
    if (item.id === 'SHW046') {
      const fly = makeWildlifeProp('moth'); fly.visible = false;
      animalRoot.add(fly); d.toadFly = fly; d.worldProps.push(fly);
      const eggs = makeWildlifeProp('eggstring'); eggs.visible = false;
      animalRoot.add(eggs); d.toadEggs = eggs; d.worldProps.push(eggs);
    }
    if (item.id === 'SHW017') {
      d.nestStage = buildReedNest(model, d);
    } else if (item.id === 'SHW018' || item.id === 'SHW019') {
      const nest = buildSwallowNest(item, model, d);
      if (nest) {
        d.nestStage = nest.group;
        model.userData.nestPerch = nest.perch;
        model.userData.nestNormal = nest.normal;
      } else {
        delete model.userData.nestPerch; delete model.userData.nestNormal;
      }
    }
    hideStageProps(model, d);
  }
  function hideStageProps(model, d) {
    for (const prop of d.beakProps || []) prop.visible = false;
    for (const prop of d.worldProps || []) prop.visible = false;
    if (d.nestStage) d.nestStage.visible = false;
    if (d.prey) d.prey.visible = false;
    const eggs = magpieNests.get(model.name)?.group?.userData?.eggs;
    if (eggs) eggs.visible = false;
    const fx = shelterFx.get(model.name);
    if (fx) fx.group.visible = false;
  }
  function updateStageProps(id, model, d, mode, time, f) {
    const preset = f?.preset || '';
    if (d.beakPropByKind) {
      for (const [kind, prop] of Object.entries(d.beakPropByKind)) {
        let on = false;
        if (kind === 'insect') {
          if (id === 'SHW013') on = mode === 'alert' && preset === 'summer';
          else if (id === 'SHW011' || id === 'SHW017') on = mode === 'nest';
          else if (id === 'SHW016') on = mode === 'forage';
        } else if (kind === 'fly') on = (id === 'SHW018' || id === 'SHW019') && mode === 'hunt';
        else if (kind === 'mudPellet') on = (id === 'SHW018' || id === 'SHW019') && mode === 'nest';
        else if (kind === 'twig') on = (id === 'SHW014' || id === 'SHW015') && mode === 'nest';
        else if (kind === 'berry') on = (id === 'SHW020' || id === 'SHW021') && mode === 'forage';
        else if (kind === 'worm') on = ['SHW022', 'SHW023', 'SHW024', 'SHW025'].includes(id) && mode === 'forage';
        else if (kind === 'seed') on = id === 'SHW016' && mode === 'hang';
        else if (kind === 'grub') on = id === 'SHW010' && ['peck', 'climb', 'forage'].includes(mode);
        if(kind==='worm'&&on){
          prop.updateWorldMatrix(true,false);
          const tip=new T.Vector3().setFromMatrixPosition(prop.matrixWorld);
          const ground=heightAt(tip.x,tip.z),h=tip.y-ground;
          on=h>.004&&h<.165;
          if(on){
            const anchor=prop.userData.anchor;
            if(!anchor||anchor.distanceTo(new T.Vector3(tip.x,ground,tip.z))>.043)
              prop.userData.anchor=new T.Vector3(tip.x+.009,ground,tip.z);
            const base=prop.userData.anchor;
            const inv=prop.matrixWorld.clone().invert();
            const unit=1/prop.getWorldScale(new T.Vector3()).x;
            const up=new T.Vector3(0,1,0);
            let prev=tip.clone().applyMatrix4(inv);
            prop.children.forEach((piece,i)=>{
              if(i<24){
                const f=(i+1)/24,next=tip.clone().lerp(base,f);
                next.z+=Math.sin(f*Math.PI)*(.002+.008*Math.max(0,1-h/.09))*Math.sin(time*5+f*4);
                next.applyMatrix4(inv);
                piece.position.copy(prev).lerp(next,.5);
                const r=unit*(i===6||i===7?.0039:.0031);
                piece.scale.set(r,prev.distanceTo(next)*.65+r*.48,r);
                piece.quaternion.setFromUnitVectors(up,next.clone().sub(prev).normalize());
                prev=next;
              }else{
                const a=i*2.4,r=i===24?0:.012+.012*Math.sin(i*7)**2;
                const size=unit*(i===24?.009:.003+.004*Math.cos(i*4)**2);
                piece.position.copy(base).add(new T.Vector3(r*Math.cos(a),.001,r*Math.sin(a))).applyMatrix4(inv);
                piece.quaternion.copy(prop.getWorldQuaternion(new T.Quaternion())).invert();
                piece.scale.set(size,i===24?.001*unit:size*.76,size*.83);
              }
            });
          }
        }
        prop.visible = on;
      }
    }
    if (d.chips) {
      const on = id === 'SHW010' && ['peck', 'climb', 'forage'].includes(mode);
      d.chips.visible = on;
      if (on) d.chips.rotation.x = time * 8.1 + Math.sin(time * 13) * .4;
    }
    if (id === 'SHW014' || id === 'SHW015') {
      const eggs = magpieNests.get(id)?.group?.userData?.eggs;
      if (eggs) eggs.visible = mode === 'nest';
    }
    if (d.nestStage) d.nestStage.visible = mode === 'nest';
    if (d.tongue) {
      const active = !['hide', 'hibernate', 'shelter', 'roost', 'coil', 'tuck'].includes(mode);
      const cycle = ((time * .62 + d.phase * .37) % 2.6 + 2.6) % 2.6;
      const flick = active && cycle < .34 ? Math.sin(Math.PI * cycle / .34) : 0;
      d.tongue.position.copy(d.snout||d.tongueTip);
      if(d.snout&&d.snoutRotation)d.tongue.quaternion.copy(d.snoutRotation);
      else if(d.headQuat)d.tongue.quaternion.copy(d.headQuat);
      d.tongue.visible = flick > .03;
      if (flick > .03) d.tongue.scale.setScalar(d.propScale * d.tongueScale * (.35 + .65 * flick));
    }
    if (d.prey) {
      const active = ['hunt', 'ambush'].includes(mode) || (id === 'SHW035' && mode === 'swim');
      d.prey.visible = active;
      if (active && model.userData.headMarker) {
        model.updateMatrixWorld(true);
        const headWorld = (d.snout||model.userData.headMarker).clone().applyMatrix4(model.matrixWorld);
        const forward = new T.Vector3(1, 0, 0);
        if (d.snout&&d.snoutRotation) forward.applyQuaternion(d.snoutRotation);
        else if (d.headQuat) forward.applyQuaternion(d.headQuat);
        forward.applyQuaternion(model.quaternion);
        forward.y = 0;
        if (forward.lengthSq() < .01) forward.set(Math.cos(model.rotation.y), 0, -Math.sin(model.rotation.y));
        forward.normalize();
        const dist = Math.max(.22, (d.sourceLength || .7) * .30);
        const px = headWorld.x + forward.x * dist, pz = headWorld.z + forward.z * dist;
        const kind = d.prey.userData.kind;
        const level = waterLevelAtPoint(px, pz);
        if (kind === 'fish') {
          d.prey.position.set(px, (level ?? heightAt(px, pz)) - .030, pz);
          d.prey.rotation.set(0, Math.atan2(forward.z, -forward.x), Math.sin(time * 3.1 + d.phase) * .12);
        } else {
          // Rock/brook snakes hunt on the raised stone; keep the prey on its
          // real top instead of sinking it into the boulder.
          let py = heightAt(px, pz);
          if (d.supportType === 'rock' || d.supportType === 'brook') {
            const dx = (px - d.home.x) / .55, dz = (pz - d.home.z) / .35, sq = dx * dx + dz * dz;
            if (sq <= 1) py = d.home.y - .195 + .22 * Math.sqrt(Math.max(0, 1 - sq));
          }
          if (level != null && level > py + .004) py = level + .004;
          d.prey.position.set(px, py + .003, pz);
          d.prey.rotation.set(0, Math.atan2(forward.z, -forward.x), 0);
        }
      }
    }
    if (d.toadFly) {
      const on = id === 'SHW046' && mode === 'hunt';
      d.toadFly.visible = on;
      if (on) {
        const base = model.position, a = time * .9 + d.phase;
        d.toadFly.position.set(base.x + .18 + .10 * Math.cos(a), base.y + .30 + .06 * Math.sin(a * 1.3), base.z + .06 + .06 * Math.sin(a));
        d.toadFly.rotation.set(0, a, Math.sin(a * 3.1) * .3);
      }
    }
    if (d.toadEggs) {
      const on = id === 'SHW046' && mode === 'breed';
      d.toadEggs.visible = on;
      if (on) {
        const ex = model.position.x - .22, ez = model.position.z + .08;
        d.toadEggs.position.set(ex, heightAt(ex, ez) + .006, ez);
        d.toadEggs.rotation.y = model.rotation.y + .4;
      }
    }
    if (id === 'SHW046' && d.throat) {
      const calling = mode === 'breed' || mode === 'court';
      d.throat.visible = calling;
      if (calling) d.throat.scale.setScalar(.07 + .11 * Math.max(0, Math.sin(time * 8.5 + d.phase)));
    }
    // Mammals have a single rigid mesh, so add a small whole-body sniff/scan
    // accent for alert and foraging stages (never while hibernating).
    if (['SHW001', 'SHW002', 'SHW003', 'SHW004'].includes(id)) {
      if (mode === 'alert') {

        model.rotation.x = .010 * Math.sin(time * 5.2 + d.phase);
      } else if (mode === 'forage' || mode === 'stalk') {

        model.rotation.x = .012 * (0.5 + 0.5 * Math.sin(time * 5.6 + d.phase));
      } else {
        model.rotation.x = 0;
      }
    }
    updateShelterFx(id, model, d, mode, time, f);
  }
  function buildBurrowSupport(item, model, d) {
    const group = perchGroup(item.id + ':burrow');
    const x = model.position.x, y = model.position.y, z = model.position.z;
    const yaw = model.rotation.y;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw);
    const seed = animalSeed(item.id);
    const r = Math.max(.36, d.clearance * .8 + .2);
    const gap=r+d.clearance+.035;
    const bx=x-fx*gap,bz=z-fz*gap;
    const base = heightAt(bx, bz);
    d.burrow={x:bx+fx*r*.82,z:bz+fz*r*.82,yaw};
    const mound = new T.Mesh(geo('burrowMound', () => new T.SphereGeometry(1, 14, 8)), mat('burrowDirt', 0x79694f));
    mound.position.set(bx, base + r * .05, bz);
    mound.scale.set(r, r * .34, r * .72);
    mound.rotation.y = yaw;
    mound.castShadow = true; mound.receiveShadow = true;
    group.add(mound);
    const mouth = new T.Mesh(geo('burrowMouth', () => new T.SphereGeometry(1, 12, 7)), mat('burrowHole', 0x1d1814));
    mouth.position.set(bx + fx * r * .58, base + r * .14, bz + fz * r * .58);
    mouth.scale.set(r * .34, r * .26, r * .15);
    mouth.rotation.y = yaw;
    group.add(mouth);
    for (let i = 0; i < 3; i++) {
      const a = seed * .01 + i * 2.2;
      const sx = bx + Math.cos(a) * r * .85, sz = bz + Math.sin(a) * r * .85;
      const peb = new T.Mesh(fieldRock(i), mat('perchStoneLight', 0xa6a397));
      peb.position.set(sx, heightAt(sx, sz) + .04, sz);
      peb.scale.set(.08 + i * .02, .04, .06);
      peb.rotation.y = a;
      peb.castShadow = true;
      group.add(peb);
    }
    return group;
  }

  function magpieForagePoint(item, index) {
    const n = currentSize;
    const cx = Math.floor(item.x / CELL + n / 2), cz = Math.floor(item.z / CELL + n / 2);
    const dry = new Set(['grass', 'dryfarm', 'bare', 'flower', 'groundcover', 'leaf']);
    let best = null, bestScore = -Infinity;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const X = cx + dx, Y = cz + dy;
      if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
      const kind = typeKeys[currentGrid[Y * n + X]];
      if (!dry.has(kind)) continue;
      const d = Math.hypot(dx, dy);
      let score = -d;
      if (kind === 'grass' || kind === 'dryfarm') score += 1.6;
      else if (kind === 'bare' || kind === 'flower') score += .8;
      else if (kind === 'groundcover') score += .6;
      else if (kind === 'leaf') score += .25;
      if (score > bestScore) {
        bestScore = score;
        best = { x: -n * CELL / 2 + (X + .5) * CELL, z: -n * CELL / 2 + (Y + .5) * CELL, kind };
      }
    }
    if (!best) return { x: item.x, z: item.z, kind: 'ground' };
    const angle = (index + 1) * 2.39996 + 0.7;
    return { x: best.x + Math.cos(angle) * .24, z: best.z + Math.sin(angle) * .24, kind: best.kind };
  }

  function ensureMagpieNest(id, site) {
    const old = magpieNests.get(id);
    if (!site) {
      if (old) { animalDecorRoot.remove(old.group); magpieNests.delete(id); }
      return null;
    }
    let entry = old;
    if (!entry) {
      const group = new T.Group();
      group.name = 'Magpie nest ' + id;
      const twigGeo = geo('magpieNestTwig', () => new T.CylinderGeometry(.52, 1, 1, 5));
      const twigMat = mat('magpieNestTwig', 0x6d573d);
      const bowlGeo = geo('magpieNestBowl', () => new T.SphereGeometry(1, 12, 6));
      const bowlMat = mat('magpieNestBowl', 0x3f3024);
      const bowl = new T.Mesh(bowlGeo, bowlMat);
      bowl.scale.set(.13, .04, .13); bowl.position.y = .038;
      bowl.castShadow = true; bowl.receiveShadow = true; group.add(bowl);
      for (let layer = 0; layer < 2; layer++) {
        const count = layer ? 12 : 17;
        for (let i = 0; i < count; i++) {
          const angle = i / count * Math.PI * 2 + layer * .27;
          const radius = .108 + layer * .012;
          const twig = new T.Mesh(twigGeo, twigMat);
          twig.position.set(Math.cos(angle) * radius, .052 + layer * .035, Math.sin(angle) * radius);
          twig.rotation.set(.36 + layer * .18, -angle, Math.PI * .5 + (i % 3 - 1) * .12, 'YXZ');
          twig.scale.set(.008, .21 - layer * .025, .008);
          twig.castShadow = true; twig.receiveShadow = true; group.add(twig);
        }
      }
      for (let i = 0; i < 6; i++) {
        const twig = new T.Mesh(twigGeo, twigMat);
        twig.position.set((i % 3 - 1) * .05, .02 + (i % 2) * .012, (i < 3 ? -1 : 1) * .04);
        twig.rotation.set(Math.PI / 2, 0, i * 1.05, 'YXZ');
        twig.scale.set(.008, .20, .008);
        twig.castShadow = true; twig.receiveShadow = true; group.add(twig);
      }
      // A couple of cradle sticks keep the cup visibly seated on the bough.
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + .4;
        const twig = new T.Mesh(twigGeo, twigMat);
        twig.position.set(Math.cos(a) * .075, -.01, Math.sin(a) * .075);
        twig.rotation.set(.22, -a, Math.PI / 2 + (i - 1) * .14, 'YXZ');
        twig.scale.set(.011, .22, .011);
        twig.castShadow = true; group.add(twig);
      }
      const eggs = new T.Group();
      eggs.name = 'Nest eggs';
      for (let i = 0; i < 3; i++) {
        const egg = new T.Mesh(geo('nestEgg', () => new T.SphereGeometry(1, 10, 8)), mat('nestEgg', 0xded7be));
        egg.position.set((i - 1) * .042, .062 + (i === 1 ? .004 : 0), (i % 2 ? -.018 : .02));
        egg.scale.set(.026, .035, .026);
        egg.rotation.z = (i - 1) * .25;
        egg.castShadow = true;
        eggs.add(egg);
      }
      eggs.visible = false;
      group.add(eggs);
      group.userData.eggs = eggs;
      animalDecorRoot.add(group);
      entry = { group, site };
      magpieNests.set(id, entry);
    }
    entry.site = site;
    entry.group.position.set(site.x, site.y - .015, site.z);
    entry.group.rotation.y = Math.atan2(-site.dz, site.dx) || 0;
    entry.group.scale.setScalar(id === 'SHW015' ? 1.22 : 1.0);
    return entry.group;
  }

  function makeMagpieMotion(model, info, options) {
    const home = options.home;
    const alt = options.alt || null;
    const nest = options.nest || null;
    const ground = options.ground || { x: home.x, z: home.z };
    const baseLift = Number(options.baseLift) || 0;
    const index = Number(options.index) || 0;
    const cycleLength = Number(options.cycleLength) || 18;
    const phase = Number(options.phase) || 0;
    const hasAlt = !!alt && Math.hypot(alt.x - home.x, alt.z - home.z) > .18;
    const homePos = new T.Vector3(home.x, home.y + baseLift, home.z);
    const altPos = hasAlt ? new T.Vector3(alt.x, alt.y + baseLift, alt.z) : homePos.clone();
    const nestPos = nest ? new T.Vector3(nest.x, nest.y + baseLift + .075, nest.z) : null;
    const groundPos = new T.Vector3(ground.x, heightAt(ground.x, ground.z) + baseLift, ground.z);
    const homeYaw = Math.atan2(-home.dz, home.dx);
    const altYaw = hasAlt ? Math.atan2(-alt.dz, alt.dx) : homeYaw;
    const nestYaw = nest ? Math.atan2(-nest.dz, nest.dx) : homeYaw;
    const groundYaw = Math.atan2(-(ground.z - home.z), ground.x - home.x);
    const restRoute = [{ kind: 'perch', who: 'home', dur: 1 }];
    const forageRoute = hasAlt ? [
      { kind: 'perch', who: 'home', dur: .12 },
      { kind: 'fly', from: 'home', to: 'ground', dur: .12 },
      { kind: 'ground', dur: .40 },
      { kind: 'fly', from: 'ground', to: 'alt', dur: .10 },
      { kind: 'perch', who: 'alt', dur: .16 },
      { kind: 'fly', from: 'alt', to: 'home', dur: .10 },
    ] : [
      { kind: 'perch', who: 'home', dur: .12 },
      { kind: 'fly', from: 'home', to: 'ground', dur: .12 },
      { kind: 'ground', dur: .52 },
      { kind: 'fly', from: 'ground', to: 'home', dur: .14 },
      { kind: 'perch', who: 'home', dur: .10 },
    ];
    const generalRoute = hasAlt ? [
      { kind: 'perch', who: 'home', dur: .10 },
      { kind: 'fly', from: 'home', to: 'alt', dur: .10 },
      { kind: 'perch', who: 'alt', dur: .20 },
      { kind: 'fly', from: 'alt', to: 'ground', dur: .10 },
      { kind: 'ground', dur: .30 },
      { kind: 'fly', from: 'ground', to: 'home', dur: .10 },
      { kind: 'perch', who: 'home', dur: .10 },
    ] : [
      { kind: 'perch', who: 'home', dur: .12 },
      { kind: 'fly', from: 'home', to: 'ground', dur: .12 },
      { kind: 'ground', dur: .38 },
      { kind: 'fly', from: 'ground', to: 'home', dur: .16 },
      { kind: 'perch', who: 'home', dur: .22 },
    ];
    const nestRoute = nest ? (hasAlt ? [
      { kind: 'perch', who: 'home', dur: .08 },
      { kind: 'fly', from: 'home', to: 'nest', dur: .10 },
      { kind: 'perch', who: 'nest', dur: .24 },
      { kind: 'fly', from: 'nest', to: 'alt', dur: .08 },
      { kind: 'perch', who: 'alt', dur: .15 },
      { kind: 'fly', from: 'alt', to: 'nest', dur: .10 },
      { kind: 'perch', who: 'nest', dur: .15 },
      { kind: 'fly', from: 'nest', to: 'home', dur: .10 },
    ] : [
      { kind: 'perch', who: 'home', dur: .08 },
      { kind: 'fly', from: 'home', to: 'nest', dur: .10 },
      { kind: 'perch', who: 'nest', dur: .30 },
      { kind: 'fly', from: 'nest', to: 'home', dur: .14 },
      { kind: 'perch', who: 'home', dur: .38 },
    ]) : null;
    const routes = { rest: restRoute, forage: forageRoute, general: generalRoute, nest: nestRoute };
    const actions = ['inspect', 'preen', 'inspect', 'call', 'tilt', 'inspect'];
    const anchor = who => who === 'home' ? homePos : who === 'alt' ? altPos : who === 'nest' ? nestPos : groundPos;
    const pos = new T.Vector3();
    const from = new T.Vector3(), to = new T.Vector3();
    let heading = Number.isFinite(model.rotation.y) ? model.rotation.y : homeYaw;
    let previousTime = null, cycleIndex = -1, styleKey = 'general', restReturn = null;
    const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

    return (time, mode, state = {}) => {
      if (!Number.isFinite(time)) return;
      const t = time + phase;
      const cycle = Math.floor(t / cycleLength);
      const u = (t - cycle * cycleLength) / cycleLength;
      const resting = state.weather === 'rain' || state.light === 'night' ||
        ['roost', 'shelter', 'hibernate', 'hide', 'tuck', 'rest'].includes(mode);
      // Weather/night can change mid-cycle. Do not keep a magpie on a foraging
      // route for another 15 s; fly it back to the home bough and roost.
      if (resting && styleKey !== 'rest') {
        styleKey = 'rest'; cycleIndex = cycle;
        restReturn = model.position.distanceTo(homePos) > .06
          ? { from: model.position.clone(), start: t } : null;
      } else if (!resting && styleKey === 'rest') {
        cycleIndex = -1; restReturn = null;
      }
      if (cycle !== cycleIndex) {
        cycleIndex = cycle;
        styleKey = resting ? 'rest' : (mode === 'nest' && nestRoute ? 'nest'
          : ['forage', 'hop', 'active', 'peck', 'graze'].includes(mode) ? 'forage' : 'general');
      }
      const route = routes[styleKey] || routes.general;
      let remaining = u, segment = route[route.length - 1], segmentT = 1;
      for (const entry of route) {
        if (remaining <= entry.dur || entry === route[route.length - 1]) {
          segment = entry;
          segmentT = entry.dur > 0 ? Math.min(1, Math.max(0, remaining / entry.dur)) : 1;
          break;
        }
        remaining -= entry.dur;
      }
      let action = 'inspect', moving = false, flying = false, distance = 0, targetYaw = heading;
      if (segment.kind === 'fly') {
        from.copy(anchor(segment.from));
        to.copy(anchor(segment.to));
        const k = segmentT * segmentT * (3 - 2 * segmentT);
        pos.lerpVectors(from, to, k);
        const distanceTo = from.distanceTo(to);
        pos.y += Math.sin(Math.PI * segmentT) * Math.min(2.1, .55 + distanceTo * .22);
        flying = true; moving = true;
        if (distanceTo > .04) targetYaw = Math.atan2(-(to.z - from.z), to.x - from.x);
      } else if (segment.kind === 'ground') {
        const wave = Math.sin(Math.PI * segmentT);
        const gx = ground.x + Math.sin(segmentT * Math.PI * 3 + phase * .7) * .26 * wave;
        const gz = ground.z + Math.cos(segmentT * Math.PI * 2 + phase * 1.3) * .20 * wave;
        const hop = Math.pow(Math.max(0, Math.sin(segmentT * Math.PI * 5 + phase)), 2) * .035 * wave;
        pos.set(gx, heightAt(gx, gz) + baseLift + hop, gz);
        moving = true;
        action = Math.sin(time * 2.4 + phase) > -.35 ? 'peck' : 'inspect';
        targetYaw = groundYaw + Math.sin(time * .7 + phase) * .65;
      } else {
        const who = segment.who;
        pos.copy(anchor(who));
        targetYaw = who === 'alt' ? altYaw : who === 'nest' ? nestYaw : homeYaw;
        if (styleKey === 'rest') action = 'tuck';
        else if (who === 'nest') action = Math.sin(time * .7 + phase) > 0 ? 'preen' : 'inspect';
        else action = actions[Math.abs(Math.floor(time * .34 + phase)) % actions.length];
      }
      if (restReturn && resting) {
        const k = Math.min(1, Math.max(0, (t - restReturn.start) / 1.8));
        const s = k * k * (3 - 2 * k);
        pos.lerpVectors(restReturn.from, homePos, s);
        pos.y += Math.sin(Math.PI * k) * .45;
        flying = true; moving = true; action = 'inspect'; targetYaw = homeYaw;
        if (k >= 1) restReturn = null;
      }
      const travelX=pos.x-model.position.x,travelZ=pos.z-model.position.z;
      if(!moving)targetYaw=segment.who==="nest"?nestYaw:segment.who==="alt"?altYaw:homeYaw;
      else if(!flying&&Math.hypot(travelX,travelZ)>.0001)targetYaw=Math.atan2(-travelZ,travelX);
      if (previousTime === null) heading = targetYaw;
      else {
        const dt = Math.min(.12, Math.max(0, time - previousTime));
        heading += turn(heading, targetYaw) * Math.min(1, dt * 7.5);
      }
      previousTime = time;
      model.position.copy(pos);
      model.rotation.set(0, heading, 0);
      model.userData.poseBird({ time: time + phase * .37, moving, distance: moving ? time * 1.15 : 0, action, flying });
    };
  }

  let followLights, lightsGroup, visitorId;
  let hintLights=true;
  function setHintLights(on){
    hintLights=on;
    if(lightsGroup)lightsGroup.visible=on;
    if(!on)clearBehaviorTarget();
  }
  const lightClock={value:0};
  function syncAnimals(list, newIds = []) {
    if (!animalRoot) return;
    for (const fx of shelterFx.values()) shelterRoot?.remove(fx.group);
    shelterFx.clear();
    const wanted = new Set(list.map(a => a.id));
    for (const [id, model] of animals) {
      if (!wanted.has(id)) {
        if(model.userData.insect)animalRoot.remove(model.userData.insect);
        for(const other of model.userData.friends||[])animalRoot.remove(other);
        for(const prop of model.userData.worldProps||[])animalRoot.remove(prop);
        animalRoot.remove(model);
        animals.delete(id);
      }
    }
    for (const [id, nest] of magpieNests) {
      if (!wanted.has(id)) { animalDecorRoot.remove(nest.group); magpieNests.delete(id); }
    }
    for(const group of perches.values())customRoot.remove(group);
    perches.clear();
    swallowNestMounts = new Set();
    const reserved=[];
    const reservedBranchTrees = new Set();
    for (const item of list) {
      let model = animals.get(item.id);
      if (!model) {
        model = makeAnimal(item.id);
        if (!model) continue;
        animals.set(item.id, model);
        animalRoot.add(model);
      }
      const info=animalPlacement(item.id),d=model.userData;
      if(item.pending){const now=forecast.read(currentSeason,currentNight);d.visitPhase=now.preset+':'+now.light;}
      const perched=info.surface==='branch';
      const groupCount=Math.max(1,Math.min(12,Number(item.group)||1));
      const isMagpie=item.id==='SHW014'||item.id==='SHW015';
      // The first groupCount entries are home seats, the next groupCount are
      // alternate trees (magpies), and the last is the nest bough.
      const nestIndex=isMagpie?groupCount*2:-1;
      const branchPlan=perched?branchPerchPlan(item,isMagpie?groupCount*2+1:groupCount,reservedBranchTrees,{
        clearance:d.clearance,rise:d.crown,reserved,nestIndex,
      }):null;
      let {x,z}=item,lift=0;
      let yaw=item.yaw||0;
      let perchSite=null,mount=null,wrapPlan=null,trunkPlan=null;
      if(perched){
        perchSite=(branchPlan&&branchPlan[0])||perchFor(item,reserved,{clearance:d.clearance,rise:d.crown});
        x=perchSite.x;z=perchSite.z;lift=perchSite.y-heightAt(x,z);
        yaw=Math.atan2(-perchSite.dz,perchSite.dx);
      }else if(info.pose==='wrap'){
        wrapPlan=wrapMountPlan(item,model,reservedBranchTrees,reserved);
        if(wrapPlan){
          x=wrapPlan.x;z=wrapPlan.z;lift=wrapPlan.y-heightAt(x,z)-d.baseLift;yaw=wrapPlan.yaw;
        }else{
          const p=resolveGroundSite(item.x,item.z,d.clearance,animalSeed(item.id));
          x=p.x;z=p.z;lift=.38;yaw=0;
        }
        d.wrapYaw=yaw;d.wrapPlan=wrapPlan;
      }else if(info.surface==='trunk'){
        trunkPlan=trunkMountPlan(item,model,reservedBranchTrees);
        if(trunkPlan){
          x=trunkPlan.x;z=trunkPlan.z;lift=trunkPlan.y-heightAt(x,z)-d.baseLift;yaw=trunkPlan.yaw;
        }else{
          const p=resolveGroundSite(item.x,item.z,d.clearance,animalSeed(item.id));
          x=p.x;z=p.z;lift=0;yaw=item.yaw||0;
        }
        d.trunkPlan=trunkPlan;
      }else if(info.surface==='wall'){
        const kind=currentGrid[Math.floor(z/CELL+currentSize/2)*currentSize+Math.floor(x/CELL+currentSize/2)];
        const score=m=>Math.hypot(m.point.x-x,m.point.z-z)+(!!m.house===(kind===typeIndex.house)?0:2);
        const found=geckoWalls.reduce((a,b)=>!a||score(b)<score(a)?b:a,null);
        if(found){
          const normal=new T.Vector3(Math.sin(found.yaw),0,Math.cos(found.yaw));
          const point=found.point.clone().addScaledVector(normal,.005);
          mount={...found,point,normal};
          x=point.x;z=point.z;yaw=found.yaw;
          lift=point.y-heightAt(x,z)-d.baseLift;
        }else lift=.02;
      }else if(info.surface==='air'){
        lift=2.7;
      }else{
        // ground, reed, leaf, rock, brook, burrow, water...
        const p=resolveGroundSite(x,z,d.clearance,animalSeed(item.id));
        x=p.x;z=p.z;
        if(currentGrid&&(item.id==='SHW031'||item.id==='SHW045')){
          const radius=item.id==='SHW045'?.61:.22;
          for(let k=0;k<96;k++){
            const a=k*2.4,r=.21*Math.sqrt(k);
            const q=new T.Vector3(x+r*Math.cos(a),0,z+r*Math.sin(a));
            if(!clearWalk(q,q,radius))continue;
            const col=Math.floor(q.x/CELL+currentSize/2),row=Math.floor(q.z/CELL+currentSize/2);
            if(lyraSolid.has(typeKeys[currentGrid[row*currentSize+col]]))continue;
            x=q.x;z=q.z;break;
          }
        }
        if(info.pose==='swim'){
          const level=waterLevelAtPoint(x,z);
          const waterY=level==null?SEA_LEVEL:level;
          lift=waterY+.015-heightAt(x,z)-d.baseLift;
        }else if(info.surface==='rock'||info.surface==='brook'){
          lift=item.id==='SHW045'?.39:.235;
        }else if(info.surface==='reed'){
          lift=1.08;
        }else if(info.surface==='leaf'){
          lift=.14;
        }else{
          lift=0;
        }
      }
      model.scale.setScalar(d.targetScale);
      model.position.set(x,heightAt(x,z)+d.baseLift+lift,z);
      model.rotation.set(0,yaw,0);
      d.lastSafe=null;d.home=model.position.clone();d.lift=lift;d.shoreIndex=0;d.groupCount=groupCount;
      d.branchPerch=perchSite;d.wallMount=mount;d.wrapYaw=info.pose==='wrap'?yaw:undefined;
      d.bankSite=item.id==='SHW035'?findBankSite(x,z):null;
      d.coverKey=null;d.cover=null;d.burrow=null;d.hideHome=null;
      d.faceOut=mount?.normal?{x:mount.normal.x,z:mount.normal.z}
        :trunkPlan?{x:trunkPlan.dirx,z:trunkPlan.dirz}
        :info.pose==='wrap'&&wrapPlan?{x:wrapPlan.dirx,z:wrapPlan.dirz}
        :{x:Math.cos(yaw),z:-Math.sin(yaw)};
      // Expected foot/contact plane for QA snapshots (null = vertical mount / airborne).
      let supportY=null;
      if(info.surface==='branch'&&perchSite) supportY=perchSite.y;
      else if(['air','wall','trunk'].includes(info.surface)||info.pose==='wrap') supportY=null;
      else if(info.pose==='swim') supportY=heightAt(x,z)+lift;
      else if(info.surface==='rock'||info.surface==='brook') supportY=heightAt(x,z)+lift+.025;
      else supportY=heightAt(x,z)+lift;
      d.supportY=supportY;d.supportType=info.surface;
      // Stationary poses (bask/ambush/roost/...) park at the support surface.
      // Rock/brook animals stand on motion.js's stone dome, whose top is
      // 2.5 cm above the initial anchor; keep that offset when frozen.
      d.freezeHome=d.home.clone();
      if(info.surface==='rock'||info.surface==='brook')d.freezeHome.y+=.025;
      d.mountNormal=mount?mount.normal.clone():null;
      d.mountedVertically=info.surface==='wall'||info.surface==='trunk';
      d.trunkMountY=trunkPlan?trunkPlan.y:null;
      const context={ground:heightAt,clearPath:groundResidents.has(info.surface)?(a,b)=>clearWalk(a,b,d.clearance):null,trees:[],creek:()=>999,partners:null,waterDistance:(u,v)=>{
        const i=Math.floor(u/CELL+currentSize/2),j=Math.floor(v/CELL+currentSize/2);
        return surface[currentGrid[j*currentSize+i]]?.water?0:1.2;
      }};
      const layout=STAYING_TOGETHER.has(item.id)
        ? Array.from({length:groupCount-1},()=>[0,0,0])
        : (SOCIAL_GROUP_OFFSETS[item.id]||[]).slice(1,groupCount);
      for(const other of d.friends||[])animalRoot.remove(other);
      d.friends=layout.map(([dx,dy,dz],index)=>{
        const other=window.sculpt(info);other.traverse(enableObjectShadow);other.scale.copy(model.scale);
        const planSite=perched ? branchPlan?.[index+1]||perchFor({...item,id:item.id+':mate'+index,x:item.x+dx,z:item.z+dz},reserved,{clearance:d.clearance,rise:d.crown}) : null;
        if(planSite){
          other.position.set(planSite.x,planSite.y+d.baseLift,planSite.z);
          other.rotation.y=Math.atan2(-planSite.dz,planSite.dx);
          other.userData.branchPerch=planSite;
        }else{
          const seaLevel=!['branch','air','trunk','wall'].includes(info.surface);
          other.position.copy(d.home).add(new T.Vector3(dx,seaLevel?0:dy,dz));
          if(seaLevel)other.position.y=heightAt(d.home.x+dx,d.home.z+dz)+d.baseLift;
          other.rotation.y=Math.atan2(dz,-dx);
        }
        other.userData.shoreIndex=index+1;
        animalRoot.add(other);return other;
      });
      // Contact fixtures (outer perches are already built by branchPerchPlan).
      if(perched){ /* branch geometry created above */ }
      else if(info.pose==='wrap'&&wrapPlan) buildWrapSupport(item,model,d,wrapPlan);
      else if(info.surface==='reed') buildReedSupport(item,model,d);
      else if(info.surface==='leaf') buildLeafSupport(item,model,d);
      else if(info.surface==='rock'||info.surface==='brook') d.supportGroup=buildRockSupport(item,model,d);
      else if(info.surface==='burrow') d.supportGroup=buildBurrowSupport(item,model,d);
      setupStageProps(item,model,d);
      if(isMagpie){
        const birds=[model,...d.friends];
        const homeFor=(bird,index)=>{
          const site=(branchPlan&&branchPlan[index])||(index===0?perchSite:null);
          if(site)return site;
          return {x:bird.position.x,z:bird.position.z,y:bird.position.y-d.baseLift,dx:Math.cos(bird.rotation.y),dz:-Math.sin(bird.rotation.y)};
        };
        const nestSite=branchPlan?(branchPlan[groupCount*2]||branchPlan[groupCount]||branchPlan[0]||null):null;
        ensureMagpieNest(item.id,nestSite);
        for(let index=0;index<birds.length;index++){
          const bird=birds[index];
          const home=homeFor(bird,index);
          const alt=branchPlan?.[groupCount+index]||null;
          const ground=magpieForagePoint(item,index);
          const seed=(animalSeed(item.id)+index*7919)>>>0;
          const cycleLength=16+(index%4)*2.2+((seed%997)/997)*2.0;
          const phase=((index+((seed%97)/97))/Math.max(1,groupCount))*cycleLength+((seed%89)/89)*2.2;
          bird.userData.motion=makeMagpieMotion(bird,info,{
            home,alt,ground,nest:nestSite,index,groupCount,baseLift:d.baseLift,cycleLength,phase,
          });
        }
        d.motion=model.userData.motion;
        d.source=info;
        d.noWall=false;
        continue;
      }
      if(d.friends.length)context.partners=[model,...d.friends];
      for(const other of d.friends)other.userData.motion=window.animateResident(other,info,context);
      d.wallNormal=mount?mount.normal.clone():null;
      if(info.surface==='wall'){
        d.source=info;
        model.visible=!!mount;
        d.noWall=!mount;
        if(mount){
          const crawl=window.makeWetlandCrawler(model,info,{...context,mount});
          d.motion=(time,mode)=>{
            if(['shelter','hide','hibernate','ambush','bask','roost','tuck'].includes(mode))crawl(time,'alert');
            else crawl(time,mode);
          };
        } else d.motion=()=>{};
        continue;
      }
      const crawl=window.makeWetlandCrawler(model,info,context);
      // Anchor both swimmers on water, preserving each mesh’s original rest pose.
      let swimCrawl=null;
      if(item.id==='SHW036'||item.id==='SHW035'){
        const site=findWaterSite(x,z);
        if(site){
          const level=waterLevelAtPoint(site.x,site.z);
          const waterY=(level==null?heightAt(site.x,site.z):level)+.012;
          const keepPos=model.position.clone(),keepRot=model.rotation.clone();
          model.position.set(site.x,waterY,site.z);
          model.rotation.set(0,item.yaw||0,0);
          const swimItem={...info,bindPose:info.pose,id:'SHW035',pose:'swim',surface:'water'};
          swimCrawl=window.makeWetlandCrawler(model,swimItem,context);
          model.position.copy(keepPos);model.rotation.copy(keepRot);
          d.swimSite={x:site.x,y:waterY,z:site.z};
        }
      }
      d.swimCrawl=swimCrawl;
      const stillModes=['bask','coil','ambush','shelter','hide','tuck','roost','hibernate','hang'];
      const animatedWhenStill=['SHW034','SHW035','SHW042'];
      d.motion=crawl?(time,mode)=>{
        if(mode==='swim'&&swimCrawl){swimCrawl(time,mode);return;}
        // Tucked-away snakes and lizards keep a small, living motion: a
        // breathing coil, a tongue flick or a peeking head. They are parked
        // at their cover site instead of freezing in the open.
        if(hiddenActions.has(mode)){
          model.position.copy(d.hideHome||d.freezeHome||d.home);
          model.rotation.set(0,item.yaw||0,0);
          crawl(time,mode);
          return;
        }
        if(mode==='ambush'&&d.cover){crawl(time,'hide');return;}
        if(info.pose==='wrap'){
          crawl(time,mode);
          if(Number.isFinite(d.wrapYaw))model.rotation.set(0,d.wrapYaw,0);
          return;
        }
        if(!animatedWhenStill.includes(item.id)&&stillModes.includes(mode)){
          model.position.copy(d.freezeHome);model.rotation.set(0,item.yaw||0,0);
          if(d.resetSnake){d.resetSnake();d.snout=null;}
          else if(item.id!=='SHW031'&&(mode==='hide'||mode==='hibernate'))model.position.y-=.03;
          return;
        }
        if(item.id==='SHW035'&&mode!=='swim'){
          crawl(time,mode);
          // The revised behaviour table observes this semi-aquatic snake
          // basking / sheltering on the bank, so move it to the nearest dry cell.
          const bank=d.bankSite;
          if(bank&&['bask','ambush','shelter','hide','roost','tuck','hibernate'].includes(mode)){
            model.position.set(bank.x,heightAt(bank.x,bank.z)+d.baseLift,bank.z);
            model.rotation.set(0,item.yaw||0,0);
          }
          return;
        }
        crawl(time,mode);
        if(info.surface==='reed'&&['lizard','skink','gecko'].includes(info.shape)){
          model.position.x=d.home.x+Math.max(-.05,Math.min(.05,model.position.x-d.home.x));
          model.position.z=d.home.z+Math.max(-.04,Math.min(.04,model.position.z-d.home.z));
        }
      }:window.animateResident(model,info,context);
      d.source=info;
    }
    if(lightsGroup){
      lightsGroup.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
      scene.remove(lightsGroup);
    }
    lightsGroup=new T.Group();lightsGroup.visible=hintLights;
    scene.add(lightsGroup);
    for(const model of animals.values()){
      const a=model.userData.discoveryAnchor=new T.Vector3();
      a.copy(model.position);
      a.y+=model.userData.crown;
    }
    const pending=[];
    for(const [id,m] of animals){
      m.userData.visitGlow=list.some(it=>it.id===id&&it.pending);
      pending.push(m);
      for(const friend of m.userData.friends){
        friend.userData.discoveryAnchor=new T.Vector3();
        friend.userData.glowOwner=m.userData;
        pending.push(friend);
      }
    }
    visitorId=list.find(item=>item.pending)?.id;
    followLights=pending.length?window.isleLights(lightsGroup,pending,lightClock):null;
  }


  function disposeBehaviorLights() {
    if (!behaviorLightsGroup) return;
    behaviorLightsGroup.traverse(node => {
      node.geometry?.dispose();
      node.material?.dispose();
    });
    scene.remove(behaviorLightsGroup);
    behaviorLightsGroup = null;
    behaviorFollow = null;
    behaviorLightsModel = null;
  }

  function markBehaviorTarget(id, ms = 75000) {
    if (!id) {
      disposeBehaviorLights();
      behaviorLightsId = null;
      return;
    }
    behaviorLightsId = id;
    behaviorLightsUntil = performance.now() + Math.max(3000, Number(ms) || 75000);
    const model = animals.get(id);
    if (!model || !window.isleLights) {
      disposeBehaviorLights();
      return;
    }
    if (behaviorLightsModel === model && behaviorLightsGroup) return;
    disposeBehaviorLights();
    behaviorLightsModel = model;
    behaviorLightsGroup = new T.Group();
    behaviorLightsGroup.name = 'Wildlife behaviour lights';
    scene.add(behaviorLightsGroup);
    behaviorFollow = window.isleLights(behaviorLightsGroup, [model], lightClock);
    behaviorFollow(currentNight);
  }

  function clearBehaviorTarget(id = null) {
    if (id && behaviorLightsId !== id) return;
    behaviorLightsId = null;
    disposeBehaviorLights();
  }

  function updateBehaviorLights() {
    if (!behaviorLightsGroup && (!behaviorLightsId || performance.now()>behaviorLightsUntil))return;
    const model = behaviorLightsId ? animals.get(behaviorLightsId) : null;
    if (model && behaviorLightsModel !== model) {
      const remaining = behaviorLightsUntil - performance.now();
      if (remaining > 0) {
        markBehaviorTarget(behaviorLightsId, remaining);
        return;
      }
    }
    if(!behaviorLightsGroup)return;
    const active = !!model && model.visible && model.userData.islandActive !== false &&
      !roomReturn && performance.now() <= behaviorLightsUntil;
    behaviorLightsGroup.visible = active;
    if (active) {
      behaviorFollow?.(currentNight);
      return;
    }
    if (performance.now() > behaviorLightsUntil || !model) {
      disposeBehaviorLights();
      behaviorLightsId = null;
    }
  }

  // ---------- cabin ----------
  let cabinSeed = { x: 0, z: 0, rotation: 0, set: false };
  function positionCabinIfKnown() {
    if (!cabinGroup || !cabinSeed.set) return;
    // Clear the crest of the rolling terrain across the entire floor.
    const y = Math.max(.215,heightAt(cabinSeed.x, cabinSeed.z));
    cabinGroup.position.set(cabinSeed.x, y + 0.02, cabinSeed.z);
    cabinGroup.rotation.y = cabinSeed.rotation;
  }

  function setCabin(x, z, rotation = 0) {
    if (!cabinRoot) return;
    cabinSeed = { x, z, rotation, set: true };
    if (!cabinGroup) {
      if (typeof window.buildCaretakerHouse !== 'function') return;
      try {
        const house = window.buildCaretakerHouse(0, 0, 0);
        cabinModel = house;
        house.group.scale.setScalar(.8);
        house.group.rotation.y = 0;
        house.group.traverse(node => {
          if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
          }
        });
        cabinGroup = new T.Group();
        cabinGroup.add(house.group);
        // A short timber landing runs from the front step toward the water.
        const dock = new T.Group();
        const dockWood = mat('dockWood', 0x765334);
        const dockDark = mat('dockDark', 0x57402b);
        for (let i = 0; i < 17; i++) {
          const plank = new T.Mesh(new T.BoxGeometry(1.38, .075, .27), i % 3 === 0 ? dockDark : dockWood);
          plank.position.set(0, .045, 2.34 + i * .31);
          plank.castShadow = true;
          plank.receiveShadow = true;
          dock.add(plank);
        }
        for (const z of [3.0, 4.8, 6.6, 8.2]) {
          for (const x of [-.56, .56]) {
            const post = new T.Mesh(new T.CylinderGeometry(.06, .075, 1.15, 7), dockDark);
            post.position.set(x, -.38, z);
            post.castShadow = true;
            dock.add(post);
          }
        }
        cabinGroup.add(dock);
        cabinRoot.add(cabinGroup);
        applyLighting();
      } catch (err) {
        console.error('cabin failed', err);
        return;
      }
    }
    positionCabinIfKnown();
    cabinGroup.updateMatrixWorld(true);
    if(window.LyraActor){
      if(!lyraActor){
        lyraActor=new window.LyraActor(scene);
        lyraActor.attach(cabinGroup,cabinModel);
        lyraActor.setBridge({
          heightAt: (x,z) => heightAt(x,z),
          findSpots: () => lyraFindSpots(),
          findPath: (from,to) => lyraFindPath(from,to),
        });
        lyraActor.setSeason(seasonKey(currentSeason));
        if(currentNight)lyraActor.enterRoom(true);
        else lyraActor.enterOutside();
      }else{
        lyraActor.refreshStations();
      }
    }
  }

  // ---------- brush preview and picking ----------
  function makeMarker() {
    markerMaterial = new T.MeshBasicMaterial({
      color: 0xfff3b0, side: T.DoubleSide, transparent: true, opacity: .9,
      depthTest: false, depthWrite: false,
    });
    marker = new T.GridHelper(CELL,1,0xfff6bd,0xfff6bd); marker.material.depthTest=false; marker.material.transparent=true;
    marker.userData.side=1;
    marker.renderOrder = 20;
    marker.visible = false;
    scene.add(marker);
  }

  function cellCenter(x, y) {
    return {
      x: -currentSize * CELL / 2 + (x + .5) * CELL,
      z: -currentSize * CELL / 2 + (y + .5) * CELL,
    };
  }

  // One instanced overlay per stroke, independent of the full habitat rebuild.
  let strokeMesh;
  const strokeSlots=new Map(),strokeMatrix=new T.Matrix4(),strokeTint=new T.Color();
  function previewCell(i,erase){
    if(!erase&&WATER_STYLES[typeKeys[currentGrid[i]]]){
      wetCells.add(i);
      return;
    }
    if(!strokeMesh){
      const tile=new T.PlaneGeometry(CELL,CELL).rotateX(-Math.PI/2);
      const ink=new T.MeshBasicMaterial({transparent:true,opacity:.81,depthWrite:false,depthTest:false});
      strokeMesh=new T.InstancedMesh(tile,ink,currentSize*currentSize);
      strokeMesh.count=0;strokeMesh.frustumCulled=false;strokeMesh.renderOrder=18;
      strokeMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(strokeMesh);
    }
    const slot=strokeSlots.get(i)??strokeMesh.count++;
    strokeSlots.set(i,slot);
    const p=cellCenter(i%currentSize,Math.floor(i/currentSize));
    const k=typeKeys[currentGrid[i]],water=WATER_STYLES[k];
    const y=water?.y??Math.max(SEA_LEVEL,heightAt(p.x,p.z));
    strokeMesh.setMatrixAt(slot,strokeMatrix.makeTranslation(p.x,y+.025,p.z));
    strokeMesh.setColorAt(slot,strokeTint.setHex(erase?0xf3be95:water?0x57becd:k==='bare'?0xd9b988:0x91be61));
    strokeMesh.instanceMatrix.needsUpdate=strokeMesh.instanceColor.needsUpdate=true;
    strokeMesh.visible=true;
  }
  function clearStroke(){
    wetCells.clear();
    if(strokeMesh){strokeMesh.count=0;strokeMesh.visible=false;}
    strokeSlots.clear();
  }
  function setBrush(cell, size, visible = true) {
    brush.cell = cell;
    brush.size = size;
    brush.visible = visible && !!cell;
    updateMarker();
  }

  function updateMarker() {
    if (!marker) return;
    if (!brush.visible || !brush.cell) {
      marker.visible = false;
      return;
    }
    const p = cellCenter(brush.cell.x, brush.cell.y);
    const y = Math.max(SEA_LEVEL + .04, heightAt(p.x, p.z)) + .05;
    marker.position.set(p.x, y, p.z);
    if(brush.size%2===0){ marker.position.x-=CELL/2; marker.position.z-=CELL/2; }
    if(marker.userData.side!==brush.size){
      marker.geometry.dispose();
      const helper=new T.GridHelper(CELL*brush.size,brush.size,0xfff6bd,0xfff6bd);
      marker.geometry=helper.geometry;
      helper.material.dispose();
      marker.userData.side=brush.size;
    }
    marker.visible = true;
  }

  function screenRay(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if(document.pointerLockElement===canvas){clientX=rect.left+rect.width/2;clientY=rect.top+rect.height/2}
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new T.Vector2(nx, ny), camera);
    return raycaster;
  }

  function pickCell(clientX, clientY) {
    if (!currentSize || roomReturn) return null;
    const r = screenRay(clientX, clientY);
    const hit = new T.Vector3();
    if (!r.ray.intersectPlane(pickPlane, hit)) return null;
    // Refine the hit on hills and banks, especially when zoomed in.
    for(let k=0;k<2;k++){
      const h=Math.max(SEA_LEVEL,heightAt(hit.x,hit.z));
      r.ray.at((h-r.ray.origin.y)/r.ray.direction.y,hit);
    }
    const x = Math.floor(hit.x / CELL + currentSize / 2);
    const z = Math.floor(hit.z / CELL + currentSize / 2);
    if (x < 0 || z < 0 || x >= currentSize || z >= currentSize) return null;
    return { x, y: z };
  }

  function pickLyra(x,y){
    if(!lyraActor?.ready||!lyraActor.group.visible)return false;
    const ray=screenRay(x,y);
    // Skinned bounds from a previous pose can exclude the current arms.
    lyraActor.group.updateMatrixWorld(true);
    const meshes=[];
    lyraActor.model.traverseVisible(o=>{
      if(!o.isMesh)return;
      if(o.isSkinnedMesh)o.computeBoundingSphere();
      meshes.push(o);
    });
    const hit=ray.intersectObjects(meshes,false)[0];
    if(!hit||walking&&hit.distance>8)return false;
    const limit=hit.distance-.025;
    return !ray.intersectObjects([cabinGroup,customRoot].filter(o=>o?.visible),true)
      .some(h=>h.distance<limit&&h.object.material?.visible&&!h.object.material.transparent);
  }

  function pickCabin(clientX, clientY) {
    if (!cabinGroup) return false;
    const r = screenRay(clientX, clientY);
    const hits = r.intersectObject(cabinGroup, true);
    return hits.length > 0 && hits[0].distance < (walking?8:500);
  }

  function pickAnimal(clientX, clientY) {
    if (!animalRoot || !animalRoot.children.length) return null;
    const r = screenRay(clientX, clientY);
    const facing=m=>!m.userData.wallNormal||m.userData.wallNormal.dot(camera.position.clone().sub(m.position))>0;
    if(!roomReturn){
      const rect=canvas.getBoundingClientRect();
      if(document.pointerLockElement===canvas){clientX=rect.left+rect.width/2;clientY=rect.top+rect.height/2}
      let best=26,selected=null;
      for(const [id,leader] of animals){
        const d=leader.userData;
        if(!hintLights||!(d.visitGlow||d.behaviorGlow)||!facing(leader))continue;
        for(const body of [leader,...d.friends]){
          const a=body.userData.discoveryAnchor;
          if(!body.visible||!a)continue;
          const lo=a.clone().project(camera),hi=a.clone();hi.y+=1;hi.project(camera);
          if(Math.abs(lo.z)>1||Math.abs(hi.z)>1)continue;
          const x=(lo.x+1)*rect.width/2+rect.left-clientX,y=(1-lo.y)*rect.height/2+rect.top-clientY;
          const dx=(hi.x-lo.x)*rect.width/2,dy=(lo.y-hi.y)*rect.height/2;
          const t=T.MathUtils.clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
          const gap=Math.hypot(x+t*dx,y+t*dy);
          if(gap<best){best=gap;selected=id}
        }
      }
      if(selected)return selected;
    }
    const hits = r.intersectObjects(animalRoot.children.filter(m=>m.visible&&facing(m)), true);
    if(!hits.length){
      // A small screen-space tolerance helps select slender tails and small birds.
      const offsets=[[4,0],[-4,0],[0,4],[0,-4]];
      const rect=canvas.getBoundingClientRect();
      const origin=r.ray.direction.clone();
      for(const [dx,dy] of offsets){
        const point=camera.position.clone().add(origin).project(camera);
        r.setFromCamera(new T.Vector2(point.x+dx*2/rect.width,point.y+dy*2/rect.height),camera);
        r.intersectObjects(animalRoot.children.filter(m=>m.visible&&facing(m)),true,hits);
        if(hits.length)break;
      }
      if(!hits.length)return null;
    }
    for (const [id, model] of animals) {
      if(!model.visible)continue;
      let node = hits[0].object;
      let isMine = false;
      while (node) {
        if (node === model || model.userData.friends?.includes(node)) { isMine = true; break; }
        node = node.parent;
      }
      if (isMine) return id;
    }
    return null;
  }

  // ---------- camera & render ----------
  function applyCamera() {
    if (!camera) return;
    const s = Math.sin(orbit.polar), c = Math.cos(orbit.polar);
    camera.position.set(
      orbit.target.x + orbit.distance * s * Math.sin(orbit.yaw),
      orbit.target.y + orbit.distance * c,
      orbit.target.z + orbit.distance * s * Math.cos(orbit.yaw)
    );
    camera.lookAt(orbit.target);
  }

  let fitDistance=100;
  function fitCameraSize(size, resetOrientation = true,limitOnly=false) {
    if (!camera || !size) return;
    const width = size * CELL;
    const aspect = camera.aspect || 1;
    const targetWidth = width * 1.14;
    const hFov = 2 * Math.atan(Math.tan(T.MathUtils.degToRad(FOV / 2)) * aspect);
    const verticalNeeded = width * .86;
    const d = Math.max(targetWidth / (2 * Math.tan(hFov / 2)), verticalNeeded / (2 * Math.tan(T.MathUtils.degToRad(FOV / 2))) * 1.18);
    fitDistance=d;
    if(limitOnly)return;
    orbit.distance=d;
    if (!orbit.target) orbit.target = new T.Vector3(0, .4, 0);
    if (resetOrientation) {
      orbit.target.set(0,.4,0);
      orbit.yaw = 0;
      orbit.polar = .82;
    }
    applyCamera();
  }

  function fitCamera(animate = false) {
    fitCameraSize(currentSize, true);
  }

  function rotate(dx, dy) {
    if (!orbit) return;
    orbit.yaw -= dx * .0042;
    if(!topView) orbit.polar=T.MathUtils.clamp(orbit.polar-dy*.005,.04,.85);
    applyCamera();
  }

  function groundAtPointer(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))return null;
    camera.updateMatrixWorld();
    return screenRay(x,y).ray.intersectPlane(pickPlane,new T.Vector3());
  }
  function shiftView(dx,dz){
    const limit=currentSize*CELL*.5;
    orbit.target.x=T.MathUtils.clamp(orbit.target.x+dx,-limit,limit);
    orbit.target.z=T.MathUtils.clamp(orbit.target.z+dz,-limit,limit);
    applyCamera();
    camera.updateMatrixWorld();
  }
  function panView(x,y,toX,toY){
    const a=groundAtPointer(x,y),b=groundAtPointer(toX,toY);
    if(a&&b)shiftView(a.x-b.x,a.z-b.z);
  }
  function zoom(delta,x,y) {
    const before=groundAtPointer(x,y);
    if (!orbit) return;
    const factor = Math.exp(Math.max(-1, Math.min(1, delta / 110)) * .235);
    orbit.distance=T.MathUtils.clamp(orbit.distance*factor,Math.max(14,fitDistance*.13),fitDistance*1.18);
    applyCamera();
    const after=groundAtPointer(x,y);
    if(before&&after)shiftView(before.x-after.x,before.z-after.z);
  }

  // First-person wheel zoom is optical (FOV), so the player stays put and
  // only the visible field of view changes.
  function walkZoom(delta) {
    if (!walking || !camera || roomReturn) return;
    if(following&&!roomReturn){boom=T.MathUtils.clamp(boom+Math.sign(delta),-1,3);updateWalkCamera();return}
    const factor = Math.exp(T.MathUtils.clamp(delta / 110, -1, 1) * .19);
    const fov = T.MathUtils.clamp(camera.fov * factor, 32, 80);
    if (Math.abs(fov - camera.fov) < .01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function toggleTopView() {
    if (!orbit) return topView;
    if (!topView) {
      savedOrbit = { yaw: orbit.yaw, polar: orbit.polar, distance: orbit.distance };
      topView = true;
      orbit.polar = .16;
      orbit.yaw = 0;
      applyCamera();
    } else {
      topView = false;
      if (savedOrbit) Object.assign(orbit, savedOrbit);
      else fitCamera();
      applyCamera();
    }
    return topView;
  }

  function walkableCell(x, y) {
    if (x < 0 || y < 0 || x >= currentSize || y >= currentSize) return false;
    const name = typeKeys[currentGrid[y * currentSize + x]];
    return name!=='house'&&!WATER_NAMES.has(name) && heightAt(
      -currentSize * CELL / 2 + (x + .5) * CELL,
      -currentSize * CELL / 2 + (y + .5) * CELL
    ) > SEA_LEVEL;
  }

  const LYRA_OPEN = new Set(['grass','flower','leaf','bare','groundcover','dryfarm']);
  const LYRA_WATER_NEAR = new Set(['fresh','stream','mud','aquatic','reed','saltmarsh']);
  const LYRA_WOOD_NEAR = new Set(['broadleaf','mixed','oldtree','shrub','bamboo']);
  const LYRA_MEADOW_NEAR = new Set(['grass','flower','leaf','dryfarm','paddy','groundcover']);
  const LYRA_SHORE_NEAR = new Set(['tidal','mudflat','rock']);
  const LYRA_STEP_COST = {
    grass:.82, flower:.95, leaf:1.0, bare:.95, groundcover:1.16, dryfarm:1.22, paddy:1.35,
    mud:1.18, mudflat:1.4, rock:1.8, stone:2.4, deadwood:2.6, shrub:3.3, broadleaf:4.4,
    mixed:4.8, bamboo:5.0, oldtree:3.8, saltmarsh:1.9, reed:2.1, aquatic:2.1,
  };

  const lyraSolid=new Set(['wall','lamp','stone','deadwood','oldtree','house','broadleaf','mixed','bamboo','shrub','reed','rock']);
  function inStudio(p){
    const x=p.x-cabinSeed.x,z=p.z-cabinSeed.z,c=Math.cos(cabinSeed.rotation),s=Math.sin(cabinSeed.rotation);
    return {x:x*c-z*s,z:x*s+z*c};
  }
  function lyraCellWalkable(x, y) {
    if (!walkableCell(x, y)) return false;
    const name = typeKeys[currentGrid[y * currentSize + x]];
    if(lyraSolid.has(name))return false;
    if(cabinSeed.set){
      const p=inStudio(cellCenter(x,y));
      if(Math.abs(p.x)<3.12&&Math.abs(p.z)<2.55)return false;
      if(p.x>.37&&p.x<2.66&&p.z>3.33&&p.z<5.69)return false;
    }
    return true;
  }

  function lyraNearestWalkable(cx, cy, maxRing = 12) {
    if (lyraCellWalkable(cx, cy)) return [cx, cy];
    for (let r = 1; r <= maxRing; r++) {
      let best = null, bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!lyraCellWalkable(x, y)) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = [x, y]; }
      }
      if (best) return best;
    }
    return null;
  }

  function lyraFindSpots() {
    if (lyraSpotsCache) return lyraSpotsCache.slice();
    if (!currentGrid || !currentSize) return [];
    const n = currentSize;
    const homeX = cabinSeed.set ? cabinSeed.x : 0;
    const homeZ = cabinSeed.set ? cabinSeed.z : 0;
    const raw = [];
    for (let y = 2; y < n - 2; y++) for (let x = 2; x < n - 2; x++) {
      const name = typeKeys[currentGrid[y * n + x]];
      if (!LYRA_OPEN.has(name) || !lyraCellWalkable(x, y)) continue;
      let nearHouse = false;
      for (let dy = -2; dy <= 2 && !nearHouse; dy++) for (let dx = -2; dx <= 2; dx++) {
        const tx = x + dx, ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
        if (typeKeys[currentGrid[ty * n + tx]] === 'house') { nearHouse = true; break; }
      }
      if (nearHouse) continue;
      // Leave room for a deployed easel and for turning around.
      if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>!lyraCellWalkable(x+dx,y+dy)))continue;
      const wx = -n * CELL / 2 + (x + .5) * CELL;
      const wz = -n * CELL / 2 + (y + .5) * CELL;
      const homeDist = Math.hypot(wx - homeX, wz - homeZ);
      if (homeDist < 4.5 || homeDist > 58) continue;
      let water = 0, wood = 0, meadow = 0, shore = 0;
      const target = {
        water: { x: wx, z: wz, d: Infinity }, wood: { x: wx, z: wz, d: Infinity },
        meadow: { x: wx, z: wz, d: Infinity }, shore: { x: wx, z: wz, d: Infinity },
      };
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (!dx && !dy) continue;
        const tx = x + dx, ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
        const d = Math.hypot(dx, dy);
        const w = 1 / (d + .55);
        const txName = typeKeys[currentGrid[ty * n + tx]];
        const twx = -n * CELL / 2 + (tx + .5) * CELL;
        const twz = -n * CELL / 2 + (ty + .5) * CELL;
        if (LYRA_WATER_NEAR.has(txName)) { water += w; if (d < target.water.d) { target.water.d = d; target.water.x = twx; target.water.z = twz; } }
        if (LYRA_WOOD_NEAR.has(txName)) { wood += w; if (d < target.wood.d) { target.wood.d = d; target.wood.x = twx; target.wood.z = twz; } }
        if (LYRA_MEADOW_NEAR.has(txName)) { meadow += w; if (d < target.meadow.d) { target.meadow.d = d; target.meadow.x = twx; target.meadow.z = twz; } }
        if (LYRA_SHORE_NEAR.has(txName)) { shore += w; if (d < target.shore.d) { target.shore.d = d; target.shore.x = twx; target.shore.z = twz; } }
      }
      raw.push({ cx: x, cy: y, x: wx, z: wz, water, wood, meadow, shore, target, homeDist });
    }
    if (!raw.length) { lyraSpotsCache = []; return []; }
    const themes = [
      { name: 'water', score: 'water', min: .16, count: 3, actions: ['paint', 'telescope'], target: 'water' },
      { name: 'wood', score: 'wood', min: .13, count: 3, actions: ['telescope', 'notes'], target: 'wood' },
      { name: 'meadow', score: 'meadow', min: .35, count: 2, actions: ['paint', 'notes'], target: 'meadow' },
      { name: 'shore', score: 'shore', min: .10, count: 2, actions: ['telescope', 'paint'], target: 'shore' },
    ];
    const chosen = [];
    const addSpot = (c, theme) => {
      const t = c.target[theme.target] || c.target.wood || c.target.water || c.target.shore || c.target.meadow;
      const yaw = t && isFinite(t.d) && t.d < Infinity
        ? Math.atan2(t.x - c.x, t.z - c.z)
        : Math.atan2(c.x - homeX, c.z - homeZ);
      const spot = {
        id: theme.name + '-' + c.cx + '-' + c.cy, theme: theme.name,
        x: c.x, z: c.z, y: heightAt(c.x, c.z) + .025, yaw,
        actions: theme.actions.slice(), score: c[theme.score],
      };
      chosen.push(spot);
    };
    themes.forEach((theme, themeIndex) => {
      const list = raw.filter(c => c[theme.score] >= theme.min).sort((a, b) => {
        const ha = 1 + .035 * Math.abs(Math.sin(a.cx * 17.3 + a.cy * 31.7 + themeIndex * 4.1));
        const hb = 1 + .035 * Math.abs(Math.sin(b.cx * 17.3 + b.cy * 31.7 + themeIndex * 4.1));
        return b[theme.score] * hb - a[theme.score] * ha;
      });
      let added = 0;
      for (const c of list) {
        if (added >= theme.count) break;
        if (chosen.some(s => Math.hypot(s.x - c.x, s.z - c.z) < 4.4)) continue;
        addSpot(c, theme);
        added++;
      }
    });
    if (chosen.length < 2) {
      const fallbackTheme = { name: 'meadow', score: 'meadow', actions: ['notes', 'paint', 'telescope'], target: 'meadow' };
      const list = raw.slice().sort((a, b) => b.meadow - a.meadow);
      let wanted = 3 - chosen.length;
      for (const c of list) {
        if (wanted <= 0) break;
        if (chosen.some(s => Math.hypot(s.x - c.x, s.z - c.z) < 4.4)) continue;
        addSpot(c, fallbackTheme);
        wanted--;
      }
    }
    lyraSpotsCache = chosen;
    return chosen.slice();
  }

  function lyraFindPath(from, to) {
    if (!currentGrid || !currentSize || !from || !to) return null;
    const n = currentSize;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const cellOf = p => [
      clamp(Math.floor(p.x / CELL + n / 2), 0, n - 1),
      clamp(Math.floor(p.z / CELL + n / 2), 0, n - 1),
    ];
    const home=lyraActor?.stations?.outside?.position;
    const onLanding=p=>home&&Math.hypot(p.x-home.x,p.z-home.z)<.22;
    const exit=onLanding(from),enter=onLanding(to);
    const gate=cabinGroup.localToWorld(new T.Vector3(3.12,0,4.98));
    const startRaw = cellOf(exit?gate:from), endRaw = cellOf(enter?gate:to);
    if(!lyraCellWalkable(...endRaw))return null;
    const start = lyraNearestWalkable(startRaw[0], startRaw[1], 14);
    const end = lyraNearestWalkable(endRaw[0], endRaw[1], 14);
    if (!start || !end) return null;
    const sx = start[0], sy = start[1], ex = end[0], ey = end[1];
    const avoid = walking ? [
      Math.floor(walk.x / CELL + n / 2),
      Math.floor(walk.z / CELL + n / 2),
    ] : null;
    const startIndex = sy * n + sx, goalIndex = ey * n + ex;
    const costs = new Float32Array(n * n).fill(Infinity);
    const previous = new Int32Array(n * n).fill(-1);
    const open = [];
    const pushOpen = (node, f) => {
      open.push([node, f]);
      let i = open.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (open[p][1] <= open[i][1]) break;
        [open[p], open[i]] = [open[i], open[p]];
        i = p;
      }
    };
    const popOpen = () => {
      const top = open[0];
      const last = open.pop();
      if (open.length) {
        open[0] = last;
        let i = 0;
        while (true) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < open.length && open[l][1] < open[m][1]) m = l;
          if (r < open.length && open[r][1] < open[m][1]) m = r;
          if (m === i) break;
          [open[m], open[i]] = [open[i], open[m]];
          i = m;
        }
      }
      return top;
    };
    const heuristic = (x, y) => {
      const dx = Math.abs(x - ex), dy = Math.abs(y - ey);
      return (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)) * .78;
    };
    costs[startIndex] = 0;
    pushOpen(startIndex, heuristic(sx, sy));
    const neighbors = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
    while (open.length) {
      const [node] = popOpen();
      if (node === goalIndex) break;
      const x = node % n, y = Math.floor(node / n);
      for (const [dx, dy, factor] of neighbors) {
        const nx = x + dx, ny = y + dy;
        if (!lyraCellWalkable(nx, ny)) continue;
        if (dx && dy && (!lyraCellWalkable(x + dx, y) || !lyraCellWalkable(x, y + dy))) continue;
        const nm = typeKeys[currentGrid[ny * n + nx]];
        const base = LYRA_STEP_COST[nm] ?? 1.55;
        const avoidPenalty = avoid ? Math.max(0, 2.0 - Math.hypot(nx - avoid[0], ny - avoid[1])) : 0;
        const next = ny * n + nx;
        const candidate = costs[node] + base * factor * (1 + avoidPenalty * 2.4);
        if (candidate >= costs[next]) continue;
        costs[next] = candidate;
        previous[next] = node;
        pushOpen(next, candidate + heuristic(nx, ny));
      }
    }
    if (goalIndex !== startIndex && previous[goalIndex] < 0) return null;
    const cells = [];
    if (startIndex === goalIndex) cells.push(goalIndex);
    else {
      let cur = goalIndex;
      while (cur >= 0) {
        cells.push(cur);
        if (cur === startIndex) break;
        cur = previous[cur];
      }
      if (cells[cells.length - 1] !== startIndex) return null;
      cells.reverse();
    }
    const worldPoint = i => ({ x: -n * CELL / 2 + (i % n + .5) * CELL, z: -n * CELL / 2 + (Math.floor(i / n) + .5) * CELL });
    const path = [];
    if(exit)path.push({x:gate.x,z:gate.z});
    const fc = worldPoint(startIndex);
    if (Math.hypot(from.x - fc.x, from.z - fc.z) > .22) path.push(fc);
    cells.slice(1).forEach(index => {
      path.push(worldPoint(index));
    });
    if (!path.length) path.push(fc);
    if(enter)path.push({x:gate.x,z:gate.z});
    const last = path[path.length - 1];
    if (Math.hypot(to.x - last.x, to.z - last.z) > .22) path.push({ x: to.x, z: to.z });
    return path;
  }

  function walkStart() {
    const tx = currentSize * .5;
    const ty = currentSize * .64;
    let best = null;
    for (let r = 0; r < currentSize && !best; r++) {
      for (let y = Math.floor(ty - r); y <= ty + r && !best; y++) {
        for (let x = Math.floor(tx - r); x <= tx + r && !best; x++) {
          if (!openGround(x, y)) continue;
          if (Math.abs(x - tx) <= r && Math.abs(y - ty) <= r) best = { x, y };
        }
      }
    }
    if (!best) return null;
    const wx = -currentSize * CELL / 2 + (best.x + .5) * CELL;
    const wz = -currentSize * CELL / 2 + (best.y + .5) * CELL;
    return { x: wx, z: wz };
  }

  // A fixed interior view kept strictly inside the room. It frames the whole
  // back wall (bookshelf and map) while keeping the player at a natural size;
  // the camera never drifts out through the door or walls.
  const ROOM_VIEW = { position: [-2.45, 2.82, 1.95], target: [.15, .95, -1.2], fov: 72 };
  const roomCameraPosition = new T.Vector3(), roomCameraTarget = new T.Vector3();
  function applyRoomCamera() {
    if (!cabinModel) return;
    const group = cabinModel.group;
    roomCameraPosition.fromArray(ROOM_VIEW.position);
    roomCameraTarget.fromArray(ROOM_VIEW.target);
    group.localToWorld(roomCameraPosition);
    group.localToWorld(roomCameraTarget);
    camera.position.copy(roomCameraPosition);
    camera.lookAt(roomCameraTarget);
    if (Math.abs(camera.fov - ROOM_VIEW.fov) > .01) {
      camera.fov = ROOM_VIEW.fov;
      camera.updateProjectionMatrix();
    }
  }
  function updateWalkCamera() {
    if (roomReturn) { applyRoomCamera(); return; }
    if(walking&&!following&&!roomReturn)return applyCamera();
    if (!walking) return;
    camera.rotation.order = 'YXZ';
    let eyeY=heightAt(walk.x,walk.z)+walk.eye;
    if(cabinModel){
      const p=cabinModel.group.worldToLocal(new T.Vector3(walk.x,0,walk.z));
      const threshold=Math.max(Math.abs(p.x),p.z-2.5);
      const blend=roomReturn?1:1-T.MathUtils.smoothstep(threshold,.4,1.35);
      eyeY=T.MathUtils.lerp(eyeY,cabinGroup.position.y+1.24,blend);
    }
    camera.position.set(walk.x,eyeY,walk.z);
    camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
    if(following||roomReturn){
      const back=roomReturn?1.15:4.6+boom*.85,yaw=walk.yaw;
      const pitch=T.MathUtils.clamp(walk.pitch,-.54,-.27);
      camera.position.set(walk.x+Math.sin(yaw)*back,(roomReturn?eyeY-.3:heightAt(walk.x,walk.z)+1.05)-back*Math.tan(pitch),walk.z+Math.cos(yaw)*back);
      camera.rotation.set(pitch,yaw,0,'YXZ');
    }
  }

  let route=[],lastFoot=null,stride=0,following=false,boom=0;
  function follow(value){
    following=!!value;
    if(following){boom=0;walk.pitch=-.34;}
    else if(!roomReturn)walk.pitch=-.13;
    camera.fov=following?58:62;camera.updateProjectionMatrix();
    if(walking)updateWalkCamera();
  }
  function cancelGuide(reason='cancel'){
    if(!route.length)return;
    route=[];
    window.dispatchEvent(new CustomEvent('guide-end',{detail:reason}));
  }

  // Use the same footprint for steering, route visibility and manual movement.
  const plantPassage=new Set(['oldtree','mixed','broadleaf','shrub','bamboo']);
  function playerFree(x,z){
    if(hitsCottage(x,z,.48))return false;
    const cell=v=>Math.floor(v/CELL+currentSize/2);
    for(const u of [cell(x-.24),cell(x+.24)])for(const v of [cell(z-.24),cell(z+.24)]){
      const kind=typeKeys[currentGrid[v*currentSize+u]];
      if(!walkableCell(u,v)||(lyraSolid.has(kind)&&!plantPassage.has(kind)))return false;
    }
    if(cabinSeed.set){
      const p=inStudio({x,z});
      if(Math.abs(p.x)<3.36&&Math.abs(p.z)<2.79||
         p.x>.13&&p.x<2.9&&p.z>3.09&&p.z<5.93)return false;
    }
    if(!plantBodies.get(cell(z)*currentSize+cell(x))?.some(([u,v,r2])=>(x-u)**2+(z-v)**2<r2)){
      if(rockObstacles.some(o=>(x-o.x)**2+(z-o.z)**2<(o.r+.26)**2))return false;
      // Do not walk through the little explorer, Lyra, or a resident animal.
      for(const [,model] of animals){
        const d=model.userData;
        if(!model.visible||!d.islandActive||!d.source)continue;
        if(['air','branch','trunk','wall','reed','water'].includes(d.source.surface))continue;
        const radius=Math.min(.55,Math.max(.22,(d.clearance||.2)*.42+.18));
        if((x-model.position.x)**2+(z-model.position.z)**2<(radius+.2)**2)return false;
        // Group companions (magpie flocks, swallows...) are separate meshes in
        // the same resident, so test them too instead of only the leader.
        for(const mate of d.friends||[]){
          if((x-mate.position.x)**2+(z-mate.position.z)**2<(radius+.2)**2)return false;
        }
      }
      if(lyraActor?.ready&&!lyraActor.inside&&!lyraActor.transit&&lyraActor.group.visible){
        const p=lyraActor.group.position;
        if((x-p.x)**2+(z-p.z)**2<(.42+.2)**2)return false;
      }
      return true;
    }
    return false;
  }
  function openGround(x,y){
    const tile=cellCenter(x,y);if(hitsCottage(tile.x,tile.z,.28))return false;
    const p=cellCenter(x,y);
    return playerFree(p.x,p.z);
  }
  function clearSegment(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
    for(let i=1;i<=n;i++)if(!playerFree(a.x+dx*i/n,a.z+dz*i/n))return false;
    return true;
  }
  function landing(x,y){
    const p=cellCenter(x,y);
    if(playerFree(p.x,p.z))return p;
    if(!plantPassage.has(typeKeys[currentGrid[y*currentSize+x]]))return null;
    let best=null,dist=Infinity;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const q={x:p.x+i*CELL/2,z:p.z+j*CELL/2},d=Math.hypot(q.x-walk.x,q.z-walk.z);
      if(d<dist&&playerFree(q.x,q.z)){best=q;dist=d}
    }
    return best;
  }
  function navigate(x,y,fine=false){
    const goal=landing(x,y);
    if(!walking||roomReturn||!goal)return false;
    const step=fine?CELL/2:CELL,n=fine?currentSize*2+1:currentSize;
    const toGrid=a=>Math.round(a/step+(n-1)/2);
    const start=toGrid(walk.z)*n+toGrid(walk.x);
    const end=toGrid(goal.z)*n+toGrid(goal.x),path=[];
    if(clearSegment(walk,goal))path.push(goal);
    else{
      if(start===end)return !fine&&navigate(x,y,true);
      const prev=new Int32Array(n*n).fill(-1),cost=new Float64Array(n*n).fill(Infinity);
      const invalid=new Set();
      const points=new Map([[start,walk]]),front=new Map([[start,0]]);
      cost[start]=0;
      while(front.size){
        let k,best=Infinity;
        for(const [j,f] of front)if(f<best){best=f;k=j}
        if(k===end)break;
        front.delete(k);
        const p=points.get(k);
        for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
          const u=k%n+dx,v=Math.floor(k/n)+dz,j=v*n+u;
          if(u<0||v<0||u>=n||v>=n||cost[j]<=cost[k]||invalid.has(j))continue;
          const q=points.get(j)||(j===end?goal:fine?{x:(u-currentSize)*step,z:(v-currentSize)*step}:cellCenter(u,v));
          if(!points.has(j)&&!playerFree(q.x,q.z)){invalid.add(j);continue}
          const g=cost[k]+Math.hypot(q.x-p.x,q.z-p.z);
          if(g>=cost[j]||!clearSegment(p,q))continue;
          points.set(j,q);prev[j]=k;cost[j]=g;
          front.set(j,g+Math.hypot(goal.x-q.x,goal.z-q.z));
        }
      }
      if(prev[end]<0)return !fine&&navigate(x,y,true);
      const raw=[];
      for(let k=end;k!==start;k=prev[k])raw.push(points.get(k));
      for(let i=raw.length-1;i>=0;){
        const from=path.at(-1)||walk;
        let j=0;
        while(j<i&&!clearSegment(from,raw[j]))j++;
        path.push(raw[j]);i=j-1;
      }
    }
    route=path.reverse();
    walk.keys.clear();updateWalkCamera();
    return true;
  }
  function footstep(){
    if(lastFoot){
      const d=Math.hypot(walk.x-lastFoot.x,walk.z-lastFoot.z);
      if(d<1)stride+=d;
      if(stride>.98){
        stride=0;
        const cell=v=>Math.floor(v/CELL+currentSize/2);
        if(!roomReturn&&LYRA_MEADOW_NEAR.has(typeKeys[currentGrid[cell(walk.z)*currentSize+cell(walk.x)]]))
          window.islandSound('step');
      }
    }
    lastFoot={x:walk.x,z:walk.z};
  }
  function toggleWalking(force, startAt = null) {
    const target = typeof force === 'boolean' ? force : !walking;
    if (target === walking) return walking;
    if (target) {
      const start = startAt && Number.isFinite(startAt.x) && Number.isFinite(startAt.z) && (roomReturn||playerFree(startAt.x,startAt.z))
        ? startAt
        : walkStart();
      if (!start) return false;
      walking = true;
      walk.x = start.x;
      walk.z = start.z;
      walk.yaw = Number.isFinite(start.yaw) ? start.yaw : 0;
      walk.pitch = Number.isFinite(start.pitch) ? start.pitch : -.25;
      walk.keys.clear();
      marker.visible = false;
      camera.fov = 62;
      camera.updateProjectionMatrix();
      updateWalkCamera();
      return true;
    }
    cancelGuide();following=false;lastFoot=null;
    walking = false;
    walk.keys.clear();
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    applyCamera();
    return false;
  }

  function walkLook(dx, dy) {
    if (!walking || roomReturn)return;
    if(route.length)cancelGuide();
    walk.yaw -= dx * .0042;
    walk.pitch=T.MathUtils.clamp(walk.pitch-dy*.0042,-.54,-.27);
    updateWalkCamera();camera.updateMatrixWorld();
  }

  function stepWalk(dt) {
    if (!walking || !dt) return;
    const active = document.activeElement;
    if (active && active.matches && active.matches('input, textarea, select, [contenteditable="true"]')) {
      walk.keys.clear(); return;
    }
    if(document.querySelector('dialog[open]:not(#lyra-chat)')){walk.keys.clear();return}
    const local=(x,z)=>cabinModel.group.worldToLocal(new T.Vector3(x,0,z));
    if(cabinModel){
      const p=local(walk.x,walk.z);
      cabinModel.open=Math.abs(p.x)<.82 && Math.abs(p.z-2.5)<1.32;
    }
    const forward = (walk.keys.has('w') ? 1 : 0) - (walk.keys.has('s') ? 1 : 0);
    const side = (walk.keys.has('d') ? 1 : 0) - (walk.keys.has('a') ? 1 : 0);
    footstep();
    if(forward||side||roomReturn)cancelGuide();
    if(route.length){
      const point=route[route.length-1], x=point.x-walk.x,z=point.z-walk.z;
      const d=Math.hypot(x,z), step=Math.min(dt*(walk.keys.has('shift')?6.6:4.5),d);
      if(d>.001){
        const turn=Math.atan2(-x,-z)-walk.yaw;
        const delta=Math.atan2(Math.sin(turn),Math.cos(turn));
        walk.yaw+=T.MathUtils.clamp(delta,-dt*5.6,dt*5.6);
        if(Math.abs(delta)>.45){updateWalkCamera();return}
        const nx=walk.x+step*x/d,nz=walk.z+step*z/d;
        if(!clearSegment(walk,{x:nx,z:nz})){
          const goal=route[0],cell=v=>Math.floor(v/CELL+currentSize/2);
          if(!navigate(cell(goal.x),cell(goal.z),true))cancelGuide('blocked');
          return;
        }
        walk.x=nx;walk.z=nz;
      }
      if(d<=step){if(route.length===1)cancelGuide("arrived");else route.pop()}
      updateWalkCamera();return;
    }
    if (!forward && !side) { updateWalkCamera(); return; }
    const speed = (walk.keys.has('shift') ? 5.6 : 3.2) * dt;
    const len = Math.hypot(forward, side) || 1;
    const f = forward / len, r = side / len;
    const dx = (-Math.sin(walk.yaw) * f + Math.cos(walk.yaw) * r) * speed;
    const dz = (-Math.cos(walk.yaw) * f - Math.sin(walk.yaw) * r) * speed;
    const nx = walk.x + dx, nz = walk.z + dz;
    const passage=p=>Math.abs(p.x)<.39 && p.z>1.98;
    if(cabinModel){
      const next=local(nx,nz);
      if(passage(next)&&Math.abs(cabinModel.door.rotation.y)>1.05 &&
        (roomReturn?next.z>=2.5:next.z<2.5)){
        walk.x=nx;walk.z=nz;
        if(roomReturn)exitRoom(true);else enterRoom(true);
        updateWalkCamera();
        return;
      }
    }
    if(roomReturn){
      const free=(x,z)=>{
        const p=cabinModel.group.worldToLocal(new T.Vector3(x,0,z));
        return (passage(p)&&p.z<2.5) || Math.abs(p.x)<2.92 && Math.abs(p.z)<2.15 &&
          !cabinModel.obstacles.some(([a,b,w,d])=>Math.abs(p.x-a)<w/2+.19&&Math.abs(p.z-b)<d/2+.19);
      };
      if(free(nx,walk.z)) walk.x=nx;
      if(free(walk.x,nz)) walk.z=nz;
      updateWalkCamera();
      return;
    }
    const cx = (x) => Math.floor(x / CELL + currentSize / 2);
    const outside=(x,z)=>{
      if(cabinModel){
        const p=local(x,z);
        if(passage(p)&&p.z>=2.5&&p.z<3.9)return true;
        if(Math.abs(p.x)<3.36&&Math.abs(p.z)<2.67)return false;
      }
      return playerFree(x,z);
    };
    if(outside(nx,walk.z))walk.x=nx;
    if(outside(walk.x,nz))walk.z=nz;
    updateWalkCamera();
  }

  function resize() {
    if (!renderer || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setPixelRatio(Math.min(1.7, window.devicePixelRatio || 1));
    renderer.setSize(w, h);
    if (camera) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  }

  function setSeason(label) {
    currentSeason = label;
    currentCondition = label;
    rebuildGrove();
    rebuildCustom();
    applyLighting();
    // Terrain colour gets a subtle seasonal shift.
    updateTerrain();
    lyraActor?.setSeason(seasonKey(label));
  }

  let isMorning=false;
  function setDusk(t,minute){
    if(Number.isFinite(minute)){
      isMorning=minute<720;
      cabinModel?.setClimate({minute});
    }
    if(Number.isFinite(minute)){
      const next=Math.round(8*Math.max(0,Math.min(1,(540-minute)/150,minute/240)))/8;
      if(next!==morningFrost){
        morningFrost=next;
        if(['春晴','秋晴','冬晴'].includes(currentSeason))updateTerrain();
      }
    }
    darkness=t;
    const mix=(from,to)=>new T.Color(from).lerp(new T.Color(to),t);
    hemi.intensity=1.36-.84*t;sun.intensity=2.64-2.18*t;
    hemi.color.copy(mix(0xfff8da,0x7d9bb8));
    hemi.groundColor.copy(mix(0x87b4ae,0x263a48));
    sun.color.copy(mix(0xffebbf,0x94bcff)).lerp(new T.Color(0xffaa61),Math.sin(Math.PI*t)*.65);
    scene.background.copy(mix(currentSeason==='冬晴'?0x91c7d5:0x8fd0d5,0x1d303e)).lerp(new T.Color(0xffbe91),Math.sin(Math.PI*t)*.52);
    scene.fog.color.copy(mix(currentSeason==='冬晴'?0xc8dfe0:0xd3dfc1,0x223747));
    scene.fog.density=.0025+.0017*t;
    const f=forecast.read(currentSeason,currentNight);
    sun.color.lerp(new T.Color(f.light==='night'?0x94bcff:f.sunTint),.5*(1-t));
    scene.background.lerp(new T.Color(f.sky),.76*(1-t));
    scene.fog.color.lerp(new T.Color(f.fog),.7*(1-t));
    scene.fog.density*=f.density+(f.preset==='autumn'?morningFrost*.58:0);
    hemi.intensity*=f.ambient;
    sun.intensity*=f.direct;
    seaUniform.sunX.value=sun.position.x=18*Math.cos(Math.PI*T.MathUtils.clamp(((minute??(isMorning?360:1080))-360)/720,0,1));
    sun.position.y=1.9+(f.sunHeight-1.9)*(1-Math.sin(t*Math.PI));
    scene.fog.color.lerp(new T.Color(0xffae88),Math.sin(t*Math.PI)*.53);
    if(f.fall)hemi.color.lerp(new T.Color(0xdce7f4),.75*(1-t));
    const rain=currentSeason.endsWith('雨'),snow=currentSeason.endsWith('雪');
    if(rain||snow){
      sun.intensity*=rain?.9:1;
      scene.fog.density+=rain?.0018:.001;
      scene.background.lerp(new T.Color(rain?0x91aab8:0xe2edf6),.65*(1-t));
    }
    seaUniform.dark.value=t+(1-t)*(rain?.21:0);
  }
  function setNight(night) {
    currentNight = !!night;
    applyLighting();
  }

  function buildMaxGuide() {
    if (maxGuide) scene.remove(maxGuide);
    const r = currentSize * CELL / 2;
    const y = SEA_LEVEL + .08;
    const points = [
      new T.Vector3(-r, y, -r), new T.Vector3(r, y, -r),
      new T.Vector3(r, y, r), new T.Vector3(-r, y, r),
    ];
    const geo = new T.BufferGeometry().setFromPoints(points);
    const mat = new T.LineDashedMaterial({
      color: 0xffe6a1, dashSize: 1.5, gapSize: 1.1,
      transparent: true, opacity: .62, depthTest: false,
    });
    maxGuide = new T.LineLoop(geo, mat);
    maxGuide.computeLineDistances();
    maxGuide.renderOrder = 60;
    maxGuide.frustumCulled = false;
    maxGuide.visible = false;
    scene.add(maxGuide);
  }

  function setMaxGuide(visible) {
    if (!maxGuide) return;
    maxGuide.visible = !!visible;
  }

  // Check the footprint along a walk, including the edge of the studio deck.
  const groundResidents=new Set(['grass','burrow','litter','shrub','leaf']);
  function clearWalk(a,b,r){
    const steps=Math.max(1,Math.ceil(a.distanceTo(b)/.18));
    for(let i=1;i<=steps;i++){
      const x=a.x+(b.x-a.x)*i/steps,z=a.z+(b.z-a.z)*i/steps;
      for(const dx of [-r,0,r])for(const dz of [-r,0,r]){
        const u=Math.floor((x+dx)/CELL+currentSize/2),v=Math.floor((z+dz)/CELL+currentSize/2);
        if(!walkableCell(u,v))return false;
        const kind=typeKeys[currentGrid[v*currentSize+u]];
        if(lyraSolid.has(kind)&&!LYRA_WOOD_NEAR.has(kind))return false;
      }
      if(canopyShrubSites.some(site=>(x-site.x)**2+(z-site.z)**2<(r+.19)**2)||hitsCottage(x,z,r)||groveCenters.some(([u,v])=>(x-u)**2+(z-v)**2<(r+.46)**2))return false;
      if(cabinSeed.set){
        const p=inStudio({x,z});
        if(Math.abs(p.x)<3.12+r&&Math.abs(p.z)<2.55+r||
           p.x>.37-r&&p.x<2.66+r&&p.z>3.33-r&&p.z<5.69+r)return false;
      }
    }
    return true;
  }

  const occupied=[];
  const residentView=new T.Frustum(), residentMatrix=new T.Matrix4(), residentBounds=new T.Sphere();
  let residentTick=0;
  function stepResident(body,d,time,mode,state){
    const oldYaw=body.rotation.y;
    const p=body.position,r=d.clearance,grounded=groundResidents.has(d.source.surface);
    const last=body.userData.lastSafe;
    const u=body.userData;
    let advance=true;
    if(animals.size>=12 && last && u.lastMode===mode && d.showStart===undefined && d!==animals.get(visitorId)?.userData){
      residentBounds.center.copy(p);
      residentBounds.radius=Math.max(1.6,r*3);
      const interval=!residentView.intersectsSphere(residentBounds)?5:p.distanceToSquared(camera.position)>324?2:1;
      advance=(residentTick+body.id)%interval===0;
    }
    u.lastMode=mode;
    if(advance){
      const near=walking && !roomReturn && d.showStart===undefined && (p.x-walk.x)**2+(p.z-walk.z)**2<25;
      const delta=time-u.motionStamp;
      u.localTime=last && delta>=0 && delta<1 ? u.localTime+delta*(near?(d.source.surface==='branch'?.24:.5):1):time;
      u.motionStamp=time;
      if(u.cover&&u.poseBird)u.poseBird({time:u.localTime,moving:false,distance:0,action:'shelter',flying:false});
      else body.userData.motion(u.localTime,mode,state);
    }
    if(u.cover){
      placeHidden(body,d,time,mode);
      (u.lastSafe??=new T.Vector3()).copy(p);
      occupied.push(u.residentFootprint??={p,r});
      return;
    }
    const hiding=hiddenActions.has(mode);
    const blocked=()=>occupied.some(o=>Math.abs(p.y-o.p.y)<Math.max(.12,(r+o.r)*.68)&&
      (p.x-o.p.x)**2+(p.z-o.p.z)**2<(r+o.r)**2);
    if(!hiding&&(advance&&grounded&&!clearWalk(last||p,p,r)||blocked())){
      if(last)p.copy(last);
      if(grounded&&(!last||blocked()||!clearWalk(p,p,r))){
        const home=d.home;
        for(let i=1;i<=64;i++){
          const a=i*2.4,s=(r+.12)*Math.sqrt(i);
          p.set(home.x+s*Math.cos(a),home.y,home.z+s*Math.sin(a));
          p.y+=heightAt(p.x,p.z)-heightAt(home.x,home.z);
          if(clearWalk(p,p,r)&&!blocked())break;
          if(i===64){p.copy(last||home);body.visible=false;body.userData.lastSafe=null;return;}
        }
      }
    }
    // A blocked step cannot rotate the entire animal on planted feet.
    if(last && (grounded||d.source.surface==='mud') && last.distanceToSquared(p)<1e-10)
      body.rotation.y=oldYaw;
    if((advance||!last||!last.equals(p))&&body.userData.fitSnake&&mode!=='swim'&&!d.mountedVertically)body.userData.fitSnake();
    (body.userData.lastSafe??=new T.Vector3()).copy(p);
    occupied.push(u.residentFootprint??={p,r});
  }

  function activityFor(id,f,item){
    return window.wildlifeActivity(id,f,item);
  }
  function weathersFor(id){
    const info=animalPlacement(id);
    if(!info)return [];
    const labels=['春晴','春雨','夏晴','夏雨','秋晴','秋雨','冬晴','冬雪'],out=[];
    for(const label of labels){
      for(const dark of [false,true]){
        const next=forecast.read(label,dark);
        const mode=activityFor(id,next,info);
        if(mode!=='away'){out.push(label);break;}
      }
    }
    return out;
  }
  function currentBehavior(id){
    const info=animalPlacement(id);
    if(!info)return null;
    const f=forecast.read(currentSeason,currentNight);
    const model=animals.get(id);
    const scheduled=model?.userData.missingCover?null:window.wildlifeBehavior(id,f);
    const activity=activityFor(id,f,info);
    const cover=model?.userData.cover;
    const label=cover?.kind==='leaf'?'落叶层':cover?.kind;
    let verb=scheduled?.type||'避雨';
    if(cover?.snake){
      if(scheduled?.mode==='hibernate')verb='盘紧身体越冬，缓慢呼吸';
      else if(scheduled?.mode==='ambush')verb='盘身伏击，探头守候';
      else verb+='，盘紧身体，微微探头';
    }else if(scheduled?.mode==='hibernate'){
      verb=id==='SHW001'?'蜷成一团冬眠，背部轻轻起伏':verb+'，呼吸轻缓';
    }else if(cover?.kind==='枝叶')verb='缩颈收翅，停在枝间避雨';
    else if(id==='SHW004')verb+='，伏低身体，偶尔动动耳朵';
    return {
      poseText:cover&&verb?label+' · '+verb:model?.userData.missingCover?'停下来观察四周':null,
      id,type:scheduled?.type||null,mode:scheduled?.mode||null,description:scheduled?.description||'',
      activity:model?.userData.mode||activity,visible:!!model?.visible,preset:f.preset,light:f.light,
    };
  }
  function sightings(id,allowedLabels){
    const info=animalPlacement(id),f=forecast.read(currentSeason,currentNight);
    const mode=activityFor(id,f,info);
    if(mode!=='away')return '此刻可见 · '+(window.wildlifeBehavior(id,f)?.type||'在栖息地附近活动');
    const allowed=allowedLabels?new Set(allowedLabels):null,times=[];
    for(const label of ['春晴','春雨','夏晴','夏雨','秋晴','秋雨','冬晴','冬雪']){
      if(allowed&&!allowed.has(label))continue;
      for(const dark of [false,true]){
        const next=forecast.read(label,dark);
        if(activityFor(id,next,info)!=='away')times.push(next.label+(dark?'夜晚':'白天'));
      }
    }
    return '暂时不在外面。'+(times.length?'试试'+times.slice(0,3).join('、')+'。':'');
  }
  // ---------- QA / photo-mode interface ----------
  // Box of the animal's own geometry. Stage props (food, prey, throat sacs,
  // mates) are tagged userData.stageProp and never inflate the measured box.
  const _animalBoxTmp = new T.Box3();
  function animalWorldBox(model, includeProps = false) {
    const box = new T.Box3();
    let any = false;
    model.updateMatrixWorld(true);
    const visit = node => {
      if (!includeProps && node.userData && node.userData.stageProp) return;
      if (node.isMesh && node.geometry) {
        if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
        if (node.geometry.boundingBox) {
          _animalBoxTmp.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
          if (!_animalBoxTmp.isEmpty()) { box.union(_animalBoxTmp); any = true; }
        }
      }
      for (const child of node.children) visit(child);
    };
    visit(model);
    return any ? box : null;
  }
  function saveFocusCamera() {
    if (activeFocus || !orbit) return;
    focusSaved = {
      walking,
      walk: { x: walk.x, z: walk.z, yaw: walk.yaw, pitch: walk.pitch },
      orbit: { yaw: orbit.yaw, polar: orbit.polar, distance: orbit.distance, target: orbit.target.clone() },
      topView, fov: camera.fov,
    };
  }
  function prepareOrbitCamera() {
    saveFocusCamera();
    if (walking) toggleWalking(false);
    topView = false;
  }
  // Freeze / resume the whole simulation. Rendering and camera APIs keep working.
  function setPaused(next) {
    paused = !!next;
    clockLast = performance.now();
    return paused;
  }
  // Direct orbit camera control (azimuthal yaw, polar from +Y, distance, target).
  function setCameraOrbit(options = {}) {
    if (!orbit || !camera) return null;
    prepareOrbitCamera();
    const o = options || {};
    if (Number.isFinite(o.yaw)) orbit.yaw = o.yaw;
    if (Number.isFinite(o.polar)) orbit.polar = T.MathUtils.clamp(o.polar, .02, 1.52);
    if (Number.isFinite(o.distance)) orbit.distance = Math.max(.12, o.distance);
    const target = o.target;
    if (Array.isArray(target) && target.length >= 3) orbit.target.set(target[0], target[1], target[2]);
    else if (target && target.isVector3) orbit.target.copy(target);
    else if (target && Number.isFinite(target.x) && Number.isFinite(target.z)) {
      orbit.target.set(target.x, Number.isFinite(target.y) ? target.y : orbit.target.y, target.z);
    }
    applyCamera();
    activeFocus = { type: 'orbit' };
    return { yaw: orbit.yaw, polar: orbit.polar, distance: orbit.distance, target: orbit.target.toArray() };
  }
  // Convenience view: {x,z,y,target,distance,height,yaw/side,polar,top}
  function setView(options = {}) {
    const o = options || {};
    let target = o.target;
    if (!target && Number.isFinite(o.x) && Number.isFinite(o.z)) {
      const ty = Number.isFinite(o.y) ? o.y : heightAt(o.x, o.z) + (Number.isFinite(o.lift) ? o.lift : .6);
      target = { x: o.x, y: ty, z: o.z };
    }
    const distance = Number.isFinite(o.distance) ? o.distance : 6;
    let polar = 1.16;
    if (Number.isFinite(o.polar)) polar = o.polar;
    else if (o.top) polar = .06;
    else if (Number.isFinite(o.height)) polar = Math.acos(Math.max(-.98, Math.min(.98, o.height / Math.max(.05, distance))));
    const yaw = Number.isFinite(o.yaw) ? o.yaw : Number.isFinite(o.side) ? o.side : 0;
    return setCameraOrbit({ yaw, polar, distance, target });
  }
  // Near-camera for a single plant / structure. y is the absolute target height
  // (omit it and pass options.lift to aim above the ground).
  function focusPoint(worldX, z, y, options = {}) {
    if (!Number.isFinite(worldX) || !Number.isFinite(z)) return null;
    const o = options || {};
    const targetY = Number.isFinite(y) ? y : heightAt(worldX, z) + (Number.isFinite(o.lift) ? o.lift : .6);
    const distance = Number.isFinite(o.distance) ? o.distance : 3.2;
    const yaw = Number.isFinite(o.side) ? o.side : Number.isFinite(o.yaw) ? o.yaw : .65;
    let polar = Number.isFinite(o.polar) ? o.polar : 1.16;
    if (Number.isFinite(o.height)) polar = Math.acos(Math.max(-.98, Math.min(.98, o.height / Math.max(.05, distance))));
    return setCameraOrbit({ yaw, polar, distance, target: [worldX, targetY, z] });
  }
  // Frame one animal in a comfortable 3/4 view. Leaves walking mode and uses the
  // normal orbit camera, so gameplay and saved progress are unaffected.
  function focusAnimal(id, options = {}) {
    const model = animals.get(id);
    if (!model) return null;
    const o = options || {};
    const box = animalWorldBox(model);
    if (!box) return null;
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, .06);
    const distance = Number.isFinite(o.distance) ? o.distance : Math.min(30, Math.max(.45, maxDim * 2.5 + .32));
    const d = model.userData;
    const sideMap = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
    const face = d.faceOut || { x: Math.cos(model.rotation.y), z: -Math.sin(model.rotation.y) };
    const baseYaw = Math.atan2(face.x, face.z);
    const vertical = !!d.mountedVertically || !!d.wrapPlan;
    const spread = vertical ? 1.02 : .55;
    let signed = spread;
    const anchorTree = d.branchPerch && d.branchPerch.site ? d.branchPerch.site
      : d.trunkPlan && d.trunkPlan.treeSite ? d.trunkPlan.treeSite
      : d.wrapPlan && d.wrapPlan.treeSite ? d.wrapPlan.treeSite : null;
    if (anchorTree) {
      const distPlus = Math.hypot(center.x + Math.sin(baseYaw + spread) * distance - anchorTree.x,
        center.z + Math.cos(baseYaw + spread) * distance - anchorTree.z);
      const distMinus = Math.hypot(center.x + Math.sin(baseYaw - spread) * distance - anchorTree.x,
        center.z + Math.cos(baseYaw - spread) * distance - anchorTree.z);
      signed = distPlus >= distMinus ? spread : -spread;
    }
    let yaw = baseYaw + signed;
    if (typeof o.side === 'string' && sideMap[o.side] !== undefined) yaw = baseYaw + sideMap[o.side];
    else if (Number.isFinite(o.side)) yaw = o.side;
    const surface = d.source ? d.source.surface : '';
    const lowSupport = surface === 'rock' || surface === 'brook';
    const platform = surface === 'reed' || surface === 'leaf';
    let polar = 1.16;
    if (vertical) polar = 1.36;
    else if (lowSupport) polar = .94;
    else if (platform) polar = .88;
    else if (maxDim < .2) polar = 1.02;
    if (Number.isFinite(o.polar)) polar = o.polar;
    if (Number.isFinite(o.height)) polar = Math.acos(Math.max(-.98, Math.min(.98, o.height / Math.max(.05, distance))));
    setCameraOrbit({ yaw, polar, distance, target: [center.x, center.y, center.z] });
    activeFocus = { type: 'animal', id };
    return {
      id, distance, yaw, polar, target: center.toArray(),
      box: { min: box.min.toArray(), max: box.max.toArray() },
      instant: !!o.instant,
    };
  }
  // Bring the camera to Lyra for a greeting shot. Call greetLyra() first/after;
  // wait ~0.6-1.2 s for the wave, then setPaused(true) if you want to freeze it.
  function focusLyra(options = {}) {
    if (!lyraActor || !lyraActor.group) return null;
    const o = options || {};
    const g = lyraActor.group;
    let center = null, maxDim = 1;
    if (lyraActor.model) {
      const box = new T.Box3().setFromObject(lyraActor.model, true);
      if (!box.isEmpty()) {
        center = box.getCenter(new T.Vector3());
        const size = box.getSize(new T.Vector3());
        maxDim = Math.max(size.x, size.y, size.z, .3);
      }
    }
    if (!center) center = new T.Vector3(g.position.x, g.position.y + .6, g.position.z);
    const distance = Number.isFinite(o.distance) ? o.distance : Math.max(1.05, maxDim * 2.1);
    const forward = new T.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
    let yaw = Math.atan2(forward.x, forward.z);
    const sideMap = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
    if (Number.isFinite(o.side)) yaw = o.side;
    else if (typeof o.side === 'string' && sideMap[o.side] !== undefined) yaw += sideMap[o.side];
    else yaw += .26;
    let polar = Number.isFinite(o.polar) ? o.polar : 1.30;
    if (Number.isFinite(o.height)) polar = Math.acos(Math.max(-.98, Math.min(.98, o.height / Math.max(.05, distance))));
    const lift = Number.isFinite(o.faceLift) ? o.faceLift : maxDim * .10;
    setCameraOrbit({
      yaw, polar, distance,
      target: [center.x, center.y + lift, center.z],
    });
    activeFocus = { type: 'lyra' };
    return {
      ok: !!lyraActor.ready, visible: !!g.visible, inside: !!lyraActor.inside, transit: !!lyraActor.transit,
      distance, yaw, polar, target: [center.x, center.y + lift, center.z], group: g.position.toArray(),
    };
  }
  function restoreFocusCamera() {
    if (!focusSaved) return false;
    const saved = focusSaved;
    if (saved.walking) {
      if (walking) toggleWalking(false);
      toggleWalking(true, { x: saved.walk.x, z: saved.walk.z, yaw: saved.walk.yaw, pitch: saved.walk.pitch });
      walk.x = saved.walk.x; walk.z = saved.walk.z; walk.yaw = saved.walk.yaw; walk.pitch = saved.walk.pitch;
      updateWalkCamera();
    } else if (walking) {
      toggleWalking(false);
    }
    topView = !!saved.topView;
    if (orbit) {
      orbit.yaw = saved.orbit.yaw; orbit.polar = saved.orbit.polar;
      orbit.distance = saved.orbit.distance; orbit.target.copy(saved.orbit.target);
    }
    if (camera) { camera.fov = saved.fov; camera.updateProjectionMatrix(); }
    if (walking) follow(true); else applyCamera();
    focusSaved = null; activeFocus = null;
    return true;
  }
  function getAnimalSnapshot() {
    const out = {};
    if (!animalRoot) return out;
    for (const [id, model] of animals) {
      const d = model.userData;
      const box = animalWorldBox(model);
      const min = box ? box.min.toArray() : null, max = box ? box.max.toArray() : null;
      const p = model.position;
      out[id] = {
        id,
        position: [p.x, p.y, p.z],
        crown: d.crown,
        scale: model.scale.x,
        box: box ? { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] } : null,
        visible: !!model.visible,
        mode: d.mode || null,
        surface: d.source ? d.source.surface : null,
        groupCount: d.groupCount || 1,
        baseLift: d.baseLift,
        footY: d.footY,
        groundY: currentSize ? heightAt(p.x, p.z) : null,
        supportY: Number.isFinite(d.supportY) ? d.supportY : null,
        clearance: d.clearance,
        targetScale: d.targetScale,
        footError: box && Number.isFinite(d.supportY) ? min[1] - d.supportY : null,
        // Foot-plane contact uses the leg/claw minimum stored at build time, so
        // long tail plumes hanging below a perch do not count as "sunk feet".
        contactY: Number.isFinite(d.footY) ? p.y + d.footY : null,
        supportError: Number.isFinite(d.footY) && Number.isFinite(d.supportY)
          ? p.y + d.footY - d.supportY : null,
        wallNormal: d.wallNormal ? d.wallNormal.toArray() : null,
        verticalMount: !!d.mountedVertically,
        home: d.home ? d.home.toArray() : null,
        length: d.sourceLength,
      };
    }
    return out;
  }
  function getSceneRefs() {
    return {
      scene, camera, renderer, canvas,
      animalRoot, customRoot, animalDecorRoot, speciesRoot,
      animals, canopyTreeSites, geckoWalls, groveCenters, perches, magpieNests, lightsGroup,
      placements: window.WILDLIFE_PLACEMENTS || [],
      heightAt, cellCenter, treeGeometry, trunkPointAt,
      get grid() { return currentGrid; },
      get size() { return currentSize; },
      get typeKeys() { return typeKeys; },
      get season() { return currentSeason; },
      get night() { return currentNight; },
      get paused() { return paused; },
      get orbit() { return orbit; },
      get walking() { return walking; },
      get topView() { return topView; },
      get lyra() { return lyraActor; },
    };
  }

  let resumeFrames=0,shadersReady=false;
  const framesInFlight=[];
  function gpuBusy(){
    if(!framesInFlight.length)return false;
    const gl=renderer.getContext();
    while(framesInFlight.length){
      if(gl.clientWaitSync(framesInFlight[0],0,0)===gl.TIMEOUT_EXPIRED)break;
      gl.deleteSync(framesInFlight.shift());
    }
    return framesInFlight.length>=2;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - clockLast) / 1000 || 0);
    clockLast = now;
    if(!shadersReady||(!window.__islandSkipIntro&&document.getElementById('title-menu')?.hidden===false))return;
    // Keep the last island frame behind modal pages. Only the fitting room needs a live preview.
    // The modeless Lyra chat sheet is intentionally not in this list: the island stays live.
    if(document.getElementById('closet')?.open){
      elapsed+=dt;
      window.Wardrobe?.frame(elapsed,false,false);
      return;
    }
    if(document.querySelector('#lyra-help[open],#welcome[open],#field-journal[open],#material-library[open],#wildlife-atlas[open],#pause-dialog[open],#cabin-dialog[open],#caretaker-wall[open],#observation-island[open]'))return;
    if(resumeFrames>0){resumeFrames--;return}
    // Keep UI events responsive when the GPU is still drawing the previous island frames.
    if(gpuBusy()){clockLast-=dt*1000;return}
    // Paused QA/photo mode: keep rendering and camera control, freeze simulation
    // time so animals, weather and walking stay exactly where they were.
    flushWaterStroke();
    if (paused) { renderer.render(scene, camera); return; }
    elapsed += dt;
    if (seaUniform) seaUniform.t.value = elapsed;
    window.PlantArt?.brush?.(walking?walk:null,dt,elapsed,heightAt);
    if (waterUniform) {
      waterUniform.t.value = elapsed;
      waterUniform.sunPower.value=T.MathUtils.clamp(sun.intensity/2.4,0,1)*T.MathUtils.smoothstep(sun.position.y,2,14);
      waterUniform.dark.value = seaUniform?.dark.value || 0;
    }
    if (cabinModel) {
      cabinModel.update?.(elapsed);
      const angle=cabinModel.door.rotation;
      angle.y=T.MathUtils.damp(angle.y,(cabinModel.open||lyraActor?.atDoor)?-1.48:0,10,dt);
    }
    if(lyraActor){
      const playerPoint = walking ? { x: walk.x, z: walk.z } : null;
      lyraActor.schedule(currentNight);
      lyraActor.update(dt,elapsed,camera.position,playerPoint);
      if(!currentNight&&walking&&lyraActor.ready&&!lyraActor.inside&&!lyraActor.transit){
        const distance=Math.hypot(walk.x-lyraActor.group.position.x,walk.z-lyraActor.group.position.z);
        if(distance>4.6)lyraNearby=false;
        else if(!lyraNearby&&distance<3.1&&lyraActor.explore?.phase!=='walk'){
          lyraNearby=true;
          if(elapsed-lyraGreetAt>22&&lyraActor.greet())lyraGreetAt=elapsed;
        }
      }else lyraNearby=false;
    }
    if(currentNight&&lampHaloMaterial){
      const flicker=.92+.055*Math.sin(elapsed*4.7)+.025*Math.sin(elapsed*11.3);
      lampHaloMaterial.opacity=.88*flicker;
      if(lampAuraMaterial)lampAuraMaterial.opacity=.30*(.94+.06*Math.sin(elapsed*2.3));
      if(windowHaloMaterial)windowHaloMaterial.opacity=.58*(.94+.035*Math.sin(elapsed*2.7)+.018*Math.sin(elapsed*7.1));
      if(windowAuraMaterial)windowAuraMaterial.opacity=.16*(.93+.045*Math.sin(elapsed*2.3)+.02*Math.sin(elapsed*5.9));
      if(lampPoolMaterial)lampPoolMaterial.opacity=.36*flicker;
      if(lampGlassMaterial)lampGlassMaterial.emissiveIntensity=2.05+.16*Math.sin(elapsed*5.6);
      for(const {light,base} of lampLights)light.intensity=base*flicker;
    }
    const f=forecast.read(currentSeason,currentNight);
    f.darkness=darkness;
    f.morning=isMorning;f.sunX=sun.position.x;
    if(roomReturn && exitCue)exitCue.position.set(0,1.22,2.08),exitCue.translateX(-.0064*(1+Math.cos(elapsed*3)));
    forecast.update(f,elapsed,camera.position,walking,roomReturn);
    occupied.length=0;
    residentTick++;
    if(animals.size>=12){
      camera.updateMatrixWorld();
      residentView.setFromProjectionMatrix(residentMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    reservedCover.clear();
    for(const [id,model] of animals){
      const d=model.userData;
      const activity=activityFor(id,f,d.source);
      // Keep the arrival pose after discovery until the weather or day phase changes.
      const phase=f.preset+':'+f.light;
      if(visitorId===id)d.visitPhase=phase;
      else if(d.visitPhase!==phase)d.visitPhase=null;
      let mode=activity==='away'&&d.visitPhase===phase?'alert':activity;
      d.mode=mode;
      const key=phase+':'+mode+':'+coverRevision;
      if(d.coverKey!==key){
        d.coverKey=key;
        const plans=shelterPlan(id,d,f,mode);
        d.missingCover=!plans&&(hiddenActions.has(mode)||(id==='SHW004'&&mode==='alert'&&/灌/.test(window.wildlifeBehavior(id,f)?.location||'')));
        [model,...d.friends].forEach((body,i)=>{
          const u=body.userData;
          if(u.cover&&!plans?.[i]){
            body.position.copy(u.preCover);body.quaternion.copy(u.preRotation);
          }
          if(plans&&!u.cover){u.preCover=body.position.clone();u.preRotation=body.quaternion.clone();}
          u.cover=plans?.[i]||null;
          u.hideHome=u.cover?.p;u.hideAlert=!!u.cover&&mode==='alert';
          u.lastSafe=null;
        });
      }
      if(d.missingCover)d.mode=mode='alert';
      if(d.supportGroup&&['rock','brook'].includes(d.source.surface))
        d.supportGroup.visible=!d.cover&&!(d.fitSnake&&['hunt','forage','stalk','swim'].includes(mode));
      if(d.cover)reservedCover.add(d.cover.slot);
      for(const other of d.friends)if(other.userData.cover)reservedCover.add(other.userData.cover.slot);
      model.visible=d.islandActive=mode!=='away'&&!roomReturn&&!d.noWall;
      for(const other of d.friends){
        other.visible=model.visible&&(!d.cover||!!other.userData.cover);
        if(other.visible){
          stepResident(other,d,elapsed,mode,f);
          lightAtOpening(other,d);
        }
        else other.userData.lastSafe=null;
      }
      if(!model.visible){d.lastSafe=null;if(d.insect)d.insect.visible=false;hideStageProps(model,d);continue}
      const clock=d.showStart===undefined?elapsed:d.showStart+(elapsed-d.showStart)*.42;
      stepResident(model,d,clock,mode,f);
      updateStageProps(id,model,d,mode,elapsed,f);
      lightAtOpening(model,d);
    }
    lightClock.value=elapsed;
    followLights?.(currentNight);
    updateBehaviorLights();
    stepWalk(dt);
    lantern.position.copy(camera.position);
    lantern.intensity=walking&&!roomReturn?darkness*3.7:0;
    if (terrainMesh && currentSize && !walking) updateMarker();
    const exhibit=portraitModel||animals.get(visitorId);
    const isolate=exhibit?.visible&&exhibit.userData.showStart!==undefined;
    if(isolate)exhibit.visible=false;
    try{
      window.Wardrobe?.frame(elapsed,walking,roomReturn);
      renderer.render(scene,camera);
      const gl=renderer.getContext();
      const fence=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(fence)framesInFlight.push(fence);
    }
    finally{if(isolate)exhibit.visible=true}
  }

  function init(el, config) {
    container = el;
    typeKeys = config.typeKeys;
    typeIndex = config.typeIndex;
    buildSurfaces();
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(1.7, window.devicePixelRatio || 1));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputColorSpace = T.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    canvas = renderer.domElement;
    scene = new T.Scene();
    scene.background = new T.Color(0x8fd0d5);
    scene.fog = new T.FogExp2(0xa9d5cf, 0.0025);
    camera = new T.PerspectiveCamera(FOV, container.clientWidth / Math.max(1, container.clientHeight), .08, 950);
    orbit = { yaw: 0, polar: .92, distance: 80, target: new T.Vector3(0, .4, 0) };
    applyCamera();
    createSea();
    createWorldGroups();
    makeMarker();
    forecast=window.islandForecast(scene);
    setupLighting();
    initGroveGlobals();
    raycaster = new T.Raycaster();
    pickPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', e => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (!walking || document.querySelector('dialog[open]:not(#lyra-chat)')) return;
      const k = e.key.toLowerCase();
      const map = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
      const key = map[k] || k;
      if (['w', 'a', 's', 'd', 'shift'].includes(key)) {
        walk.keys.add(key);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => {
      const k = e.key.toLowerCase();
      const map = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
      walk.keys.delete(map[k] || k);
    });
    window.addEventListener('blur', () => walk.keys.clear());
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(container);
    }
    requestAnimationFrame(frame);
    const mapTarget=new T.WebGLRenderTarget(360,360);
    mapTarget.texture.colorSpace=renderer.outputColorSpace;
    const mapPixels=new Uint8Array(360*360*4);let mapVersion=0;
    let portraitRenderer;
    return {
      canvas,
      prepareScene(){
        if(!renderer.compileAsync){shadersReady=true;return}
        const complete=()=>{shadersReady=true};
        // Some helpers expose a non-rendering material property. Warm only renderable meshes.
        const batch=new T.Group(),seen=new Set();
        scene.traverseVisible(o=>{
          if(!o.isMesh||!o.material?.isMaterial||seen.has(o.material))return;
          seen.add(o.material);batch.children.push(o);
        });
        try{renderer.compileAsync(batch,camera,scene).then(complete,complete)}
        catch(e){complete();console.warn('Shader warmup skipped',e)}
        setTimeout(complete,3500);
      },
      get shadersReady(){return shadersReady},
      resumeAfterMenu(){resumeFrames=2},navigate,follow,cancelGuide,
      get buildZoom(){return !following||roomReturn||boom===0},
      get following(){return walking&&following&&!roomReturn},
      get guiding(){return !!route.length},
      get guideDistance(){
        let from=walk,total=0;
        for(let i=route.length-1;i>=0;i--){const p=route[i];total+=Math.hypot(p.x-from.x,p.z-from.z);from=p}
        return total;
      },
      wardrobeSite(){return {...cabinSeed,openGround,heightAt,cellCenter,size:currentSize,cell:CELL}},
      roomFloorY(){return cabinGroup?cabinGroup.position.y:.012},
      portrait(id,screen,reduced,social=false){
        const model=animals.get(id);
        if(!model)return null;
        const box=animalWorldBox(model);
        if(!box)return null;
        const center=box.getCenter(new T.Vector3());
        const ndc=center.clone().project(camera), rect=canvas.getBoundingClientRect();
        const x=rect.left+rect.width*T.MathUtils.clamp((1+ndc.x)/2,0,1);
        const y=rect.top+rect.height*T.MathUtils.clamp((1-ndc.y)/2,0,1);
        // Render the same live pose on transparent pixels. Keep its island
        // parent and animation clock intact, including the articulated birds.
        portraitRenderer??=new T.WebGLRenderer({canvas:screen,alpha:true,antialias:true,preserveDrawingBuffer:true});
        const stage=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,.001,100);
        const key=new T.DirectionalLight(0xfff4df,1.4);
        const rim=new T.DirectionalLight(0xffe4a8,1.25);
        stage.add(new T.HemisphereLight(0xfffaff,0xf4d5b8,1.25),key,rim);
        stage.children.push(model);
        const orientation=new T.Quaternion(), axis=new T.Vector3(), size=new T.Vector3();
        const started=performance.now(), cycleMs=5200;
        const data=model.userData;
        portraitModel=model;data.showStart=elapsed;
        let frameId,last=-Infinity,radius=0;
        function draw(now){
          const progress=reduced?3:Math.min(3,(now-started)/cycleMs);
          if(progress<3)frameId=requestAnimationFrame(draw);
          if(now-last<32&&progress<3)return;
          last=now;
          const phase=progress===3?1:progress%1;
          data.showPhase=phase;
          if(data.glance!==undefined&&!data.cover){
            model.morphTargetInfluences[data.glance]=Math.sin(phase*Math.PI)**4;
            if(id==='SHW004')model.morphTargetInfluences[0]=.18*Math.sin(phase*12.566)+.55*Math.exp(-(((phase-.44)/.06)**2));
          }
          model.getWorldQuaternion(orientation);
          const angle=.31+.22*Math.sin(phase*Math.PI)**2;
          axis.set(Math.sin(angle),data.source?.surface==='air'?.39:.15,Math.cos(angle)).normalize().applyQuaternion(orientation);
          const bounds=animalWorldBox(model);
          if(!bounds)return;
          bounds.getCenter(center);
          bounds.getSize(size);
          // Size the visible silhouette in camera space, excluding folded-away wings.
          cam.position.copy(center).addScaledVector(axis,5);
          cam.lookAt(center);cam.updateMatrixWorld();
          const viewBox=new T.Box3(), part=new T.Box3(), transform=new T.Matrix4();
          model.traverseVisible(node=>{
            if(!node.isMesh||node.userData.stageProp)return;
            if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
            transform.multiplyMatrices(cam.matrixWorldInverse,node.matrixWorld);
            if(node===model&&(data.glance!==undefined||data.fitSnake)){
              const positions=node.geometry.attributes.position,point=new T.Vector3();
              for(let k=0;k<positions.count;k+=4)viewBox.expandByPoint(point.fromBufferAttribute(positions,k).applyMatrix4(transform));
            }else viewBox.union(part.copy(node.geometry.boundingBox).applyMatrix4(transform));
          });
          if(viewBox.isEmpty())return;
          viewBox.getCenter(center).applyMatrix4(cam.matrixWorld);
          viewBox.getSize(size);
          const fit=Math.max(size.x,size.y)*.56;
          radius=radius?Math.max(fit*.95,radius+(fit-radius)*.075):fit;
          cam.zoom=1/Math.max(radius,.01);
          cam.updateProjectionMatrix();
          cam.position.copy(center).addScaledVector(axis,radius*4);
          cam.lookAt(center);
          key.position.set(3,5,4).applyQuaternion(orientation);
          rim.position.set(-3,3,-4).applyQuaternion(orientation);
          const mate=social&&data.friends.find(m=>m.visible);
          if(!mate){portraitRenderer.render(stage,cam);return}
          const w=screen.width,h=screen.height,slot=stage.children.length-1;
          const nod=Math.sin(phase*Math.PI*4),span=w*(.51+.033*nod);
          portraitRenderer.setViewport(w*.03,h*.24,span,h*.52);
          portraitRenderer.render(stage,cam);
          const box=animalWorldBox(mate);
          if(box){
            stage.children[slot]=mate;
            box.getCenter(center);
            mate.getWorldQuaternion(orientation);
            axis.set(-.38,.15,-1).normalize().applyQuaternion(orientation);
            cam.position.copy(center).addScaledVector(axis,radius*4);
            cam.lookAt(center);
            portraitRenderer.autoClear=false;
            portraitRenderer.clearDepth();
            portraitRenderer.setViewport(w*.97-span,h*(.24+.035*nod),span,h*.52);
            portraitRenderer.render(stage,cam);
            portraitRenderer.autoClear=true;
            stage.children[slot]=model;
          }
          portraitRenderer.setViewport(0,0,w,h);
        }
        draw(started);
        return {x,y,stop(){
          cancelAnimationFrame(frameId);
          portraitModel=null;delete data.showStart;delete data.showPhase;
          if(data.glance!==undefined)model.morphTargetInfluences[data.glance]=0;
          stage.children.pop();portraitRenderer.renderLists.dispose();
        }};
      },
      drawMap(ctx,span){
        const size=360,r=span*CELL/2;
        const cam=new T.OrthographicCamera(-r,r,r,-r,.1,350);
        cam.position.set(0,140,.001);cam.lookAt(0,0,0);
        const target=mapTarget;
        const fog=scene.fog;scene.fog=null;
        const hidden=[marker,animalRoot,animalDecorRoot,lightsGroup,behaviorLightsGroup,forecast.precipitation].filter(Boolean);
        const before=hidden.map(m=>m.visible);hidden.forEach(m=>m.visible=false);
        const pixels=mapPixels;
        const version=++mapVersion,gl=renderer.getContext();
        const put=()=>{
          const im=ctx.createImageData(size,size);
          for(let y=0;y<size;y++)im.data.set(pixels.subarray((359-y)*1440,(360-y)*1440),y*1440);
          ctx.putImageData(im,0,0);
        };
        try{
          renderer.setRenderTarget(target);renderer.render(scene,cam);
          if(!gl.fenceSync){renderer.readRenderTargetPixels(target,0,0,size,size,pixels);put();return}
          // Read the minimap only after the GPU has finished the transfer.
          const buffer=gl.createBuffer();
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
          gl.bufferData(gl.PIXEL_PACK_BUFFER,pixels.byteLength,gl.STREAM_READ);
          gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,0);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
          const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
          function finish(){
            const status=gl.clientWaitSync(fence,0,0);
            if(version===mapVersion&&status===gl.TIMEOUT_EXPIRED){requestAnimationFrame(finish);return}
            if(version===mapVersion&&status!==gl.WAIT_FAILED){
              gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
              gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pixels);
              gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);put();
            }
            gl.deleteSync(fence);gl.deleteBuffer(buffer);
          }
          requestAnimationFrame(finish);
        }finally{
          renderer.setRenderTarget(null);scene.fog=fog;
          hidden.forEach((m,i)=>m.visible=before[i]);
        }
      },
      get visitorPosition(){
        const guest=animals.get(visitorId);
        return guest?.visible&&!roomReturn?guest.position:null;
      },
      observe(id){
        cancelGuide();
        const m=animals.get(id);
        // Leaving the cabin restores visibility on the next animation frame.
        if(!m||roomReturn||m.userData.noWall||m.userData.mode==='away')return false;
        const d=m.userData,box=animalWorldBox(m);
        const center=box?box.getCenter(new T.Vector3()):new T.Vector3(m.position.x,m.position.y+d.crown*.55,m.position.z);
        const clearance=Math.max(.08,Number(d.clearance)||.2);
        const dist=Math.max(.85,clearance*2+.55);
        const normal=d.wallNormal;
        const baseAngle=normal?Math.atan2(normal.x,normal.z):m.rotation.y-.45;
        const candidates=[];
        for(let i=0;i<16;i++)candidates.push(baseAngle+i*Math.PI/8);
        let stand=null;
        for(const a of candidates){
          const x=m.position.x+Math.sin(a)*dist,z=m.position.z+Math.cos(a)*dist;
          if(heightAt(x,z)<=SEA_LEVEL)continue;
          const ci=Math.floor(x/CELL+currentSize/2),cj=Math.floor(z/CELL+currentSize/2);
          if(!playerFree(x,z))continue;
          if(!clearWalk(new T.Vector3(x,0,z),new T.Vector3(x,0,z),clearance+.06))continue;
          stand={x,z};break;
        }
        if(!stand){
          for(let radius=.6;radius<=12&&!stand;radius+=.4)for(const a of candidates){
            const x=m.position.x+Math.sin(a)*radius,z=m.position.z+Math.cos(a)*radius;
            if(playerFree(x,z)){stand={x,z};break}
          }
          if(!stand)return false;
        }
        if(!walking)toggleWalking(true,stand);
        walk.x=stand.x;walk.z=stand.z;walk.keys.clear();
        walk.yaw=Math.atan2(walk.x-center.x,walk.z-center.z);
        follow(true);return true;
      },
      sightings,weathersFor,currentBehavior,behaviorGlow(id,on){const m=animals.get(id);if(m)m.userData.behaviorGlow=on},canWalk:(x,y)=>!!landing(x,y),playerFree,
      animalDistance(id){const m=animals.get(id);return m?Math.min(...[m,...m.userData.friends].filter(b=>b.visible).map(b=>Math.hypot(b.position.x-walk.x,b.position.z-walk.z))):Infinity},
      get player(){return {x:walk.x,z:walk.z,yaw:walk.yaw}},
      get lyra(){return lyraActor;},
      greetLyra(){if(!lyraActor||!lyraActor.greet())return false;lyraGreetAt=elapsed;return true;},
      markBehaviorTarget, clearBehaviorTarget,
      teleport(x,y){
        const point=cellCenter(x,y);
        if(!walking){toggleWalking(true,point);follow(true)}
        walk.x=point.x;walk.z=point.z;walk.keys.clear();updateWalkCamera();
      },
      openDoor(){if(cabinModel)cabinModel.open=true},enterRoom,exitRoom,hitsShelf,hitsWallMap,get indoors(){return !!roomReturn},setBrush, pickCell, pickCabin, pickLyra, pickAnimal,
      updateBuildLimit:size=>fitCameraSize(size,false,true),rotate, zoom, panView, previewCell, clearStroke, walkZoom, toggleTopView, toggleWalking, walkLook,
      setHintLights, setIsland, setCabin, setSeason, setDusk, setNight, syncAnimals,
      cellCenter, fitCamera, fitCameraSize, setMaxGuide,
      // QA / photo-mode API (see helper implementations above)
      setPaused, getPaused(){return paused;},
      getAnimalSnapshot, getSceneRefs,
      focusAnimal, focusPoint, focusLyra,
      setCameraOrbit, setView, restoreFocusCamera,
      get paused(){return paused;},
      get focus(){return activeFocus?{...activeFocus}:null;},
      get renderMode(){return walking?'walking':topView?'top':'orbit';},
      get cell() { return CELL; },
      get cameraFov() { return camera ? camera.fov : 0; },
      get size() { return currentSize; },
      get topView() { return topView; },
      get walking() { return walking; },
    };
  }

  window.World3D = { init };
})();


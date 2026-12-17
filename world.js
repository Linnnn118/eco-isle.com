/* 3D island world for 潮汐手记 3.0.
   The old game's sea, grove and animal sculptures are reused; the 3.0 grid,
   grading and arrivals are driven by the engine in app.js. */
(function () {
  'use strict';

  const T = window.THREE;
  const CELL = 1.2;
  const SEA_LEVEL = -0.30;
  const BLOCK = 5;
  const SEGMENTS = 300;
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
  let forecast, lantern, darkness=0;
  let currentCondition = '春晴';
  let currentSeason = '春晴';
  let currentNight = false;
  let lampLights = [], lampGlassMaterial = null, lampHaloMaterial = null, lampPoolMaterial = null;
  let lampAuraMaterial = null, windowHaloMaterial = null, windowAuraMaterial = null;
  let lyraSpotsCache = null;
  let canopyTreeSites = [], canopyShrubSites = [];
  let speciesRoot = null;
  let behaviorLightsGroup = null, behaviorFollow = null, behaviorLightsModel = null;
  let behaviorLightsId = null, behaviorLightsUntil = 0;
  let lyraActor = null, lyraGreetAt = -99;

  let terrainGeo, terrainMesh, terrainMaterial, terrainColor;
  let sea, seaUniform;

  let treeRoot, customRoot, animalRoot, cabinRoot, waterRoot, animalDecorRoot;
  const groveCenters=[];
  const perches=new Map();
  const magpieNests=new Map();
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
  function enterRoom(){
    if(!cabinModel || roomReturn) return;
    treeRoot.visible=customRoot.visible=animalDecorRoot.visible=false;
    if(lyraActor)lyraActor.enterRoom(currentNight);
    roomReturn={walking,x:walk.x,z:walk.z,yaw:walk.yaw,pitch:walk.pitch};
    walking=true;
    const p=cabinModel.group.localToWorld(new T.Vector3(0,0,1.8));
    Object.assign(walk,{x:p.x,z:p.z,yaw:cabinGroup.rotation.y,pitch:-.12});
    walk.keys.clear();
    marker.visible=false;
    camera.fov=71;
    camera.updateProjectionMatrix();
    updateWalkCamera();
  }
  function exitRoom(){
    if(!roomReturn)return;
    treeRoot.visible=customRoot.visible=animalDecorRoot.visible=true;
    const old=roomReturn;
    roomReturn=null;
    Object.assign(walk,{x:old.x,z:old.z,yaw:old.yaw,pitch:old.pitch});
    walk.keys.clear();
    if(!old.walking)toggleWalking(false);
    else{camera.fov=62;camera.updateProjectionMatrix();updateWalkCamera()}
    if(lyraActor){lyraActor.enterOutside();if(lyraActor.greet())lyraGreetAt=elapsed;}
  }
  function hitsShelf(x,y){
    return screenRay(x,y).intersectObject(cabinModel.bookshelf).length>0;
  }
  const walk = { x: 0, z: 0, yaw: 0, pitch: -.04, eye: 1.62, keys: new Set() };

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
    const geo = new T.PlaneGeometry(720, 720, 240, 240).rotateX(-Math.PI / 2);
    seaUniform = { coast:{value:null}, t: { value: 0 }, dark: { value: 0 } };
    const mat = new T.ShaderMaterial({
      uniforms: seaUniform,
      vertexShader: `
        varying vec3 p;
        uniform float t;
        void main() {
          p = position;
          p.y += .028 * sin(p.x * 1.7 + p.z * .9 + t * .8);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        varying vec3 p;
        uniform float t, dark; uniform sampler2D coast;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise2(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
        }
        vec3 oceanColor(vec2 p, float time) {
          float swell = noise2(p * .085 + vec2(time * .028, 0.));
          vec2 q = p + vec2(swell * 1.7, noise2(p * .15) * 2.);
          float wave = sin(dot(q, vec2(.93, 3.2)) - time * 1.6) * .53
            + sin(dot(q, vec2(-2.2, 2.45)) - time * 1.27) * .32
            + sin(dot(q, vec2(1.6, 5.55)) - time * 2.08) * .15;
          float sparkle = smoothstep(.65, .96, wave) * smoothstep(.42, .83, noise2(p * 1.8 + time * .12));
          return mix(vec3(.075,.52,.69),vec3(.25,.78,.82), swell * .73 + .11)
            + wave * .019 + sparkle * .21;
        }
        void main() {
          vec3 c = oceanColor(p.xz, t);
          vec2 uv = p.xz / 180. + .5;
          float d = texture2D(coast,uv).r * 10. + 0.5 * noise2(p.xz*1.7+t*.23);
          float shoal = 1.-smoothstep(.3,8.,d);
          c = mix(c,vec3(.52,.91,.83),shoal*.78);
          float crest = abs(d-1.55-.58*sin(t*1.65+noise2(p.xz*.21)*3.));
          float foam = 1.-smoothstep(.08,.54,crest);
          foam += .43*(1.-smoothstep(.03,.29,abs(crest-1.32)));
          c = mix(c,vec3(.97,1.,.94),min(1.,foam)*(.45+.55*noise2(p.xz*3.)));
          gl_FragColor = vec4(mix(c, c * vec3(.22, .32, .48), dark), 1.);
        }`,
    });
    sea = new T.Mesh(geo, mat);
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
    scene.add(treeRoot, customRoot, animalRoot, cabinRoot, waterRoot, animalDecorRoot);
    window.world = treeRoot;
  }

  function setupLighting() {
    hemi = new T.HemisphereLight(0xfff8da, 0x87b4ae, 1.75);
    sun = new T.DirectionalLight(0xfff1d2, 2.2);
    sun.position.set(-18, 30, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.normalBias = 0.025;
    sun.shadow.bias = -0.0002;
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
    if (matCache.hutWindow) matCache.hutWindow.emissiveIntensity = currentNight ? 1.15 : .06;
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
      near: 0.5, far: worldWidth * 3.5,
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
    terrainMaterial = new T.MeshLambertMaterial({ vertexColors: true });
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
    const tx = u - i0, ty = v - j0;
    const t00 = surface[currentGrid[j0 * n + i0]];
    const t10 = surface[currentGrid[j0 * n + i1]];
    const t01 = surface[currentGrid[j1 * n + i0]];
    const t11 = surface[currentGrid[j1 * n + i1]];
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    let h = t00.height * w00 + t10.height * w10 + t01.height * w01 + t11.height * w11;
    const r = t00.r * w00 + t10.r * w10 + t01.r * w01 + t11.r * w11;
    const g = t00.g * w00 + t10.g * w10 + t01.g * w01 + t11.g * w11;
    const b = t00.b * w00 + t10.b * w10 + t01.b * w01 + t11.b * w11;
    const ripple = Math.sin(x * 1.4 + z * .7) * Math.cos(z * 1.1 - x * .35);
    if (h > SEA_LEVEL) {
      h += ripple * .045 + Math.sin(x * .33 + 1.1) * Math.cos(z * .28) * .035;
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

  function updateTerrain() {
    if (!terrainGeo || !currentGrid) return;
    const pos = terrainGeo.attributes.position;
    const col = terrainColor;
    const weather=forecast.read(currentSeason,currentNight);
    const pigment=new T.Color(weather.ground),brushColor=new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      sampleSurface(x, z, sampleOut);
      pos.setY(i, sampleOut.h);
      brushColor.setRGB(sampleOut.r,sampleOut.g,sampleOut.b);
      if(sampleOut.h>.01&&sampleOut.g>sampleOut.r*.97){
        const texture=.93+.05*Math.sin(x*.59+Math.cos(z*.72))+.03*Math.cos(z*.78);
        brushColor.lerp(pigment,weather.strength*.83).multiplyScalar(texture);
      }
      col.setXYZ(i,brushColor.r,brushColor.g,brushColor.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    terrainGeo.computeVertexNormals();
  }

  function rebuildLand() {
    if (!currentGrid || !currentSize) return;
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
    updateTerrain();
    rebuildGrove();
    rebuildCustom();
    rebuildWater();
  }

  let currentTouched;
  function setIsland(grid, size, seasonLabel = '春晴',touched=null,plantKinds=null) {
    currentTouched=touched;
    currentPlantKinds=plantKinds;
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
    rebuildLand();
    positionCabinIfKnown();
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
        canopyTreeSites.push({ x: p.x, y: heightAt(p.x, p.z), z: p.z, type, code, old: type === 'oldtree', seed: ((Math.imul(i + 1, 2654435761) ^ 0x9e3779b9) >>> 0) });
      } else {
        if (code < 10 || code > 15) code = window.PlantArt?.defaultSpeciesForType?.('shrub', i % n, Math.floor(i / n)) || 10;
        canopyShrubSites.push({ x: p.x, y: heightAt(p.x, p.z), z: p.z, type, code, seed: ((Math.imul(i + 1, 2246822519) ^ 0x85ebca6b) >>> 0) });
      }
    }
    groveCenters.length=0;
    for(const site of canopyTreeSites) groveCenters.push([site.x,site.z]);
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
  function rebuildWater() {
    if (!waterRoot || !currentGrid) return;
    if (waterMesh) {
      waterMesh.geometry.dispose();
      waterMesh = null;
    }
    clearGroup(waterRoot);
    const n = currentSize, grid = currentGrid;
    const positions = [], colors = [], flows = [], cellUVs = [], edgeMasks = [], indices = [];
    let vertex = 0;
    const isStream = (x, y) => x >= 0 && y >= 0 && x < n && y < n && typeKeys[grid[y * n + x]] === 'stream';
    const isWater = (x, y) => x < 0 || y < 0 || x >= n || y >= n ||
      !!WATER_STYLES[typeKeys[grid[y * n + x]]] || typeKeys[grid[y * n + x]] === 'tidal';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const kind = typeKeys[grid[y * n + x]];
        const style = WATER_STYLES[kind];
        if (!style) continue;
        const x0 = -n * CELL / 2 + x * CELL, z0 = -n * CELL / 2 + y * CELL;
        const x1 = x0 + CELL, z1 = z0 + CELL;
        positions.push(x0, style.y, z0, x1, style.y, z0, x1, style.y, z1, x0, style.y, z1);
        colors.push(...style.color, ...style.color, ...style.color, ...style.color);
        cellUVs.push(0, 0, 1, 0, 1, 1, 0, 1);
        const edge = [!isWater(x - 1, y) ? 1 : 0, !isWater(x + 1, y) ? 1 : 0, !isWater(x, y - 1) ? 1 : 0, !isWater(x, y + 1) ? 1 : 0];
        for (let i = 0; i < 4; i++) edgeMasks.push(...edge);
        let flow = [0, 0];
        if (kind === 'stream') {
          let horizontal = 0, vertical = 0, horizontalSign = 0, verticalSign = 0;
          for (const d of [-2, -1, 1, 2]) {
            if (isStream(x + d, y)) { horizontal++; horizontalSign += Math.sign(d); }
            if (isStream(x, y + d)) { vertical++; verticalSign += Math.sign(d); }
          }
          if (horizontal || vertical) {
            flow = horizontal >= vertical ? [horizontalSign || 1, 0] : [0, verticalSign || 1];
          } else {
            flow = [1, 0];
          }
        }
        for (let i = 0; i < 4; i++) flows.push(...flow);
        indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
        vertex += 4;
      }
    }
    if (!positions.length) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new T.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('aFlow', new T.Float32BufferAttribute(flows, 2));
    geometry.setAttribute('aCellUV', new T.Float32BufferAttribute(cellUVs, 2));
    geometry.setAttribute('aEdgeMask', new T.Float32BufferAttribute(edgeMasks, 4));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    if (!waterUniform) waterUniform = { t: { value: 0 }, dark: { value: 0 } };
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
          attribute vec3 aColor;
          attribute vec2 aFlow;
          attribute vec2 aCellUV;
          attribute vec4 aEdgeMask;
          varying vec3 vWorld;
          varying vec3 vColor;
          varying vec2 vFlow;
          varying vec2 vCellUV;
          varying vec4 vEdgeMask;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.);
            vWorld = world.xyz;
            vColor = aColor;
            vFlow = aFlow;
            vCellUV = aCellUV;
            vEdgeMask = aEdgeMask;
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: `
          varying vec3 vWorld;
          varying vec3 vColor;
          varying vec2 vFlow;
          varying vec2 vCellUV;
          varying vec4 vEdgeMask;
          uniform float t, dark;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise2(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                       mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
          }
          void main() {
            vec2 p = vWorld.xz;
            float moving = step(.01, length(vFlow));
            vec2 direction = normalize(vFlow + vec2(1e-4));
            float along = dot(p, direction);
            float across = dot(p, vec2(-direction.y, direction.x));
            float n1 = noise2(p * 1.18 + vec2(t * .055, t * .025));
            float n2 = noise2(p * 2.65 - vec2(t * .09, t * .045));
            float calm = sin(p.x * 1.35 + n1 * 5.1 + t * .82) * sin(p.y * 1.22 - n2 * 4.2 - t * .66) * .5 + .5;
            float ripple = mix(n1 * .72 + n2 * .28, calm, .26);
            float flowWave = sin(along * 1.18 - t * 1.28 + across * .34 + n1 * 3.0) * .5 + .5;
            ripple = mix(ripple, flowWave, moving);
            float detail = noise2(p * 4.1 + vec2(t * .07, t * .03));
            float flowStreak = moving * pow(max(0., sin(along * 1.7 - t * 1.85 + sin(across * 1.55) * .85)), 10.);
            float sparkle = smoothstep(.84, .98, ripple * .62 + n1 * .38 + detail * .11);
            vec3 c = vColor * (.89 + ripple * .14);
            c += vec3(.27, .40, .34) * sparkle * .30;
            c += vec3(.20, .29, .27) * flowStreak * .55;
            c += vec3(.035, .055, .05) * detail;
            float edgeX = min(vEdgeMask.x > .5 ? vCellUV.x : 1., vEdgeMask.y > .5 ? 1. - vCellUV.x : 1.);
            float edgeZ = min(vEdgeMask.z > .5 ? vCellUV.y : 1., vEdgeMask.w > .5 ? 1. - vCellUV.y : 1.);
            float edge = min(edgeX, edgeZ);
            float foam = (1. - smoothstep(.015, .17, edge)) * (.52 + .48 * noise2(p * 4.4 + vec2(t * .17, 0.)));
            vec3 view = normalize(cameraPosition - vWorld);
            float fresnel = pow(1. - clamp(view.y, 0., 1.), 3.);
            c = mix(c, vec3(.61, .80, .83), fresnel * .18);
            c = mix(c, vec3(.88, .97, .91), foam * .74);
            c *= mix(1., .52, dark);
            float shoreFade = smoothstep(0., .12, edge);
            gl_FragColor = vec4(c, (.87 + ripple * .06 + foam * .06) * (.5 + .5 * shoreFade));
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
      for(let i=0;i<8;i++)box(st.wall,sign*halfW,eave+i*.062,0,.055,.068,st.d*(1-i*.112));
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
    group.scale.setScalar(st.scale);
    return group;
  }

  function rebuildCustom() {
    if (!customRoot || !currentGrid) return;
    clearGroup(customRoot);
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
    const rockGeo = geo('rock', () => new T.IcosahedronGeometry(1, 1));
    const leafGeo = geo('leaf', () => new T.SphereGeometry(1, 5, 4));
    const bambooMat = mat('bamboo', 0x5f8b4d);
    const bambooLight = mat('bambooLight', 0x8da65e);
    const reedMat = mat('reed', 0x7f8e50);
    const reedHead = mat('reedHead', 0xa88e56);
    const padMat = mat('pad', 0x5d8f50);
    const rockMat = mat('rock', 0x8e8d83);
    const stoneMat = mat('stone', 0xa09d92);
    const logMat = mat('log', 0x73543c);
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
            const r = new T.Mesh(rockGeo, rockMat);
            r.scale.set(.5 + i * .16, .32 + i * .1, .48 + i * .12);
            r.rotation.y = i * 1.3;
            r.castShadow = true;
            add(r, px, heightAt(px, pz) + .19 + i * .05, pz);
          }
        }
        if (leaf >= 1) {
          for (let i = 0; i < 8; i++) {
            const px = axis('leaf',i,0) + (((i * 37) % 21) / 21 - .5) * .96;
            const pz = axis('leaf',i,1) + (((i * 29) % 19) / 19 - .5) * .96;
            const m = new T.Mesh(leafGeo, logMat);
            m.scale.set(.15, .025, .07);
            m.rotation.y = i * .8;
            add(m, px, heightAt(px, pz) + .02, pz);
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
            const rock = new T.Mesh(rockGeo, stoneMat);
            rock.scale.set(.26 + i * .1, .18 + i * .07, .25 + i * .08);
            rock.rotation.y = x + y + i;
            rock.castShadow = true;
            add(rock, px, heightAt(px, pz) + .12, pz);
          }
        } else if (k === idx.deadwood) {
          const log = new T.Mesh(geo("fallenLog",()=>new T.CylinderGeometry(.82,1,2,12)), logMat);
          log.scale.set(.19, .68, .19);
          log.rotation.x = Math.PI/2;
          log.rotation.y = -.5 + ((x * 7 + y * 3) % 10) / 10;
          log.castShadow = true;
          const turn=log.rotation.y;
          add(log,wx,y0+.19,wz,turn);
          const cut=new T.Mesh(geo('woodCut',()=>new T.CylinderGeometry(.145,.145,.015,12)),mat('woodCut',0xd4ac72));
          cut.rotation.x=Math.PI/2;
          add(cut,wx+Math.sin(turn)*.685,y0+.19,wz+Math.cos(turn)*.685,turn);
        } else if (k === idx.leaf) {
          // ground litter is represented by the terrain colour; a few tiny leaves add texture
          if ((x + y) % 3 === 0) {
            const lf = new T.Mesh(leafGeo, logMat);
            lf.scale.set(.1, .02, .06);
            lf.rotation.y = x * .7;
            add(lf, wx + .16, y0 + .025, wz - .12);
          }
        } else if (k === idx.house) {
          if (houseAnchors.has(y*n+x)) add(villageHouse(x+y),wx,y0,wz,((x+y)%3-1)*.09);
        } else if (k === idx.wall) {
          const segment = new T.Mesh(geo('gardenWall',()=>new T.BoxGeometry(1.15,.53,.24)),wallMat);
          const cap=new T.Mesh(geo('wallCap',()=>new T.BoxGeometry(1.19,.072,.34)),mat('wallSlate',0x535e62));
          cap.position.y=.292;segment.add(cap);
          segment.position.y = .265;
          segment.castShadow = true;
          add(segment, wx, y0, wz, ((x + y) % 2) ? .12 : 0);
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
    const maxBlades = 0;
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
        if(name==='grass'&&!currentTouched?.[y*n+x])amount=2;
        else if(name==='grass'||name==='flower')amount=4;
        else if (name === 'saltmarsh') amount = 2;
        else if (name === 'groundcover') amount = 1;
        else if (name === 'vine') amount = 1;
        else if (name === 'shrub' || name === 'broadleaf' || name === 'mixed' || name === 'bamboo' || name === 'oldtree') amount = 1;
        else if (name === 'dryfarm' || name === 'paddy') amount = 1;
        for (let i = 0; i < amount && bladeCount < maxBlades; i++) {
          const wx0 = -n * CELL / 2 + (x + .5) * CELL;
          const wz0 = -n * CELL / 2 + (y + .5) * CELL;
          const a = Math.sin((x * 17 + y * 29 + i * 13) * 1.73) * 43758.5453;
          const b = Math.sin((x * 31 + y * 11 + i * 7) * 2.11) * 9631.531;
          const px = wx0 + ((a - Math.floor(a)) - .5) * CELL * .86;
          const pz = wz0 + ((b - Math.floor(b)) - .5) * CELL * .86;
          const h=(name==='grass'&&!currentTouched?.[y*n+x] ? .065 : .18) + ((x * 5 + y * 3 + i) % 7) * .015;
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
    const pebbleGeo = geo('bankPebble', () => new T.IcosahedronGeometry(1, 1));
    const pebbleMat = mat('bankPebble', 0x8f8d80);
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
          pebbleDummy.position.set(px, heightAt(px, pz) + scale * .36, pz);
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

    buildSpeciesLayer();
  }

  // Tree crowns, shrubs and every ground plant live in one replaceable layer.
  // That way a weather/season change can recolour the vegetation without
  // clearing the houses, lamps or animal perches in customRoot.
  function buildSpeciesLayer() {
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
    for (const site of canopyTreeSites) {
      site.perches = [];
      window.PlantArt.addTree(builder, site, ctx);
    }
    for (const site of canopyShrubSites) window.PlantArt.addShrub(builder, site, ctx);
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
      window.PlantArt.addGroundPlant(builder, code, type, wx, baseY, wz, ctx);
    }
    speciesRoot = new T.Group();
    speciesRoot.name = 'Species vegetation';
    customRoot.add(speciesRoot);
    builder.finalize(speciesRoot);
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
    return (window.WILDLIFE_PLACEMENTS || []).find(item => item.id === id);
  }

  function makeAnimal(id) {
    const item = animalPlacement(id);
    if (!item || typeof window.sculpt !== 'function') return null;
    const number = Number(id.slice(3));
    const model = window.sculpt(item);
    const box = new T.Box3().setFromObject(model, true);
    let base = box.max.x - box.min.x;
    if (number === 40 && window.wetlandClimbPoint) {
      base = new T.CatmullRomCurve3(
        Array.from({ length: 31 }, (_, i) => window.wetlandClimbPoint(i / 30))
      ).getLength();
    }
    const oldLength = (window.isleLengths && window.isleLengths[number - 1]) || .5;
    const scale=number===34?.96/model.userData.arcLength:
      (number===47?1.75:1.32)*oldLength*(item.pose==='coil'?.42:1)/Math.max(.001,base);
    model.name=id;
    if(number===46){
      const mate=window.sculpt(item);mate.scale.setScalar(.72);mate.position.set(-.07,.35,0);
      model.add(mate);model.userData.mate=mate;mate.visible=false;
    }
    if(number===47){
      const dot=(r,c)=>new T.Mesh(new T.SphereGeometry(r,10,8),new T.MeshLambertMaterial({color:c}));
      const insect=model.userData.insect=dot(.006,0xc6a763);animalRoot.add(insect);insect.visible=false;
      const throat=model.userData.throat=dot(1,0xd9df99);throat.position.set(.32,.155,0);model.add(throat);throat.visible=false;
    }
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const box2 = new T.Box3().setFromObject(model, true);
    model.userData.crown=box2.max.y;
    model.userData.baseLift = -box2.min.y;
    model.userData.targetScale = scale;
    model.userData.born = 0;
    model.userData.phase = number * 1.37;
    model.traverse(node => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    return model;
  }

  // Put the feet on a lateral twig below the foliage, clear of nearby trunks.
  function perchFor(item,reserved){
    const roots=groveCenters;
    const nearest=roots.reduce((best,p)=>Math.hypot(p[0]-item.x,p[1]-item.z)<Math.hypot(best[0]-item.x,best[1]-item.z)?p:best,[Infinity,Infinity]);
    const bush=Math.hypot(nearest[0]-item.x,nearest[1]-item.z)>4.6;
    const [x,z]=bush?[item.x,item.z]:nearest;
    let score=-Infinity,tip;
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,dx=Math.cos(a),dz=Math.sin(a),reach=bush?.96:1.63;
      const u=x+dx*reach,v=z+dz*reach;
      let gap=5;
      for(const [tx,tz] of roots){
        if(tx===x&&tz===z)continue;
        gap=Math.min(gap,Math.hypot(u-tx,v-tz),Math.hypot(u+.85*dx-tx,v+.85*dz-tz));
      }
      for(const other of reserved)gap=Math.min(gap,Math.hypot(u-other.x,v-other.z)*.65);
      const rank=gap+.42*Math.abs(dx)+.10*dz+.06*Math.sin(i*13+item.yaw);
      if(rank>score){score=rank;tip={x:u,z:v,dx,dz}}
    }
    const y=heightAt(x,z)+(bush?1.42:2.08+.15*Math.sin(item.yaw));
    const {dx,dz}=tip;
    const root=new T.Vector3(x,bush?heightAt(x,z):y-.5,z);
    const fork=new T.Vector3(x+dx*.7,y-.06,z+dz*.7);
    const end=new T.Vector3(tip.x+dx*.45,y,tip.z+dz*.45);
    const branch=new T.Group();
    function stick(a,b,width){
      const twig=new T.Mesh(geo('perchTwig',()=>new T.CylinderGeometry(.51,1,1,9)),mat('perchWood',0x705135));
      twig.position.copy(a).lerp(b,.5);
      twig.scale.set(width,a.distanceTo(b),width);
      twig.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());
      twig.castShadow=true;branch.add(twig);
    }
    stick(root,fork,.105);stick(fork,end,.065);
    const bud=fork.clone().add(new T.Vector3(-dz*.41,.22,dx*.41));
    stick(fork,bud,.036);
    for(let i=0;i<4;i++){
      const leaf=new T.Mesh(geo('twigLeaf',()=>new T.SphereGeometry(1,7,5)),mat('twigGreen',0x729447));
      leaf.scale.set(.15,.035,.064);leaf.rotation.set(.3,i*1.53,.36);
      leaf.position.copy(bud).add(new T.Vector3(Math.cos(i*1.53)*.1,i*.036,-Math.sin(i*1.53)*.1));branch.add(leaf);
    }
    customRoot.add(branch);perches.set(item.id,branch);
    reserved.push(tip);
    return {...tip,y:y+.04};
  }

  function animalSeed(id) {
    let seed = 0;
    for (const ch of String(id)) seed = (Math.imul(seed, 33) + ch.charCodeAt(0)) | 0;
    return seed >>> 0;
  }

  // Pick real perches on the trees themselves. The first pass spreads a group
  // across different trees; the second pass only reuses a tree if the island
  // simply does not have enough large trees.
  function branchPerchPlan(item, count, reservedTrees) {
    const sites = canopyTreeSites.filter(site => site.perches && site.perches.length);
    if (!sites.length) return null;
    const ranked = sites.map(site => ({ site, d: Math.hypot(site.x - item.x, site.z - item.z) }))
      .sort((a, b) => a.d - b.d);
    const picked = [];
    const seed = animalSeed(item.id);
    const addPerch = (site, pass) => {
      const list = site.perches;
      if (!list || !list.length) return false;
      const k = Math.abs(Math.imul(seed + picked.length * 97 + pass * 53, 31) + Math.round(site.x * 13 + site.z * 7)) % list.length;
      picked.push({ ...list[k], site });
      return true;
    };
    for (const { site } of ranked) {
      if (picked.length >= count) break;
      if (reservedTrees.has(site)) continue;
      reservedTrees.add(site);
      addPerch(site, 0);
    }
    if (picked.length < count) {
      for (const { site } of ranked) {
        if (picked.length >= count) break;
        addPerch(site, 1);
      }
    }
    return picked.length ? picked : null;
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
    let previousTime = null, cycleIndex = -1, styleKey = 'general';
    const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

    return (time, mode, state = {}) => {
      if (!Number.isFinite(time)) return;
      const t = time + phase;
      const cycle = Math.floor(t / cycleLength);
      const u = (t - cycle * cycleLength) / cycleLength;
      if (cycle !== cycleIndex) {
        cycleIndex = cycle;
        const resting = state.weather === 'rain' || state.light === 'night' ||
          ['roost', 'shelter', 'hibernate', 'hide', 'tuck', 'rest'].includes(mode);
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

  let followLights, lightsGroup;
  const lightClock={value:0};
  function syncAnimals(list, newIds = []) {
    if (!animalRoot) return;
    const wanted = new Set(list.map(a => a.id));
    for (const [id, model] of animals) {
      if (!wanted.has(id)) {
        if(model.userData.insect)animalRoot.remove(model.userData.insect);
        for(const other of model.userData.friends||[])animalRoot.remove(other);
        animalRoot.remove(model);
        animals.delete(id);
      }
    }
    for (const [id, nest] of magpieNests) {
      if (!wanted.has(id)) { animalDecorRoot.remove(nest.group); magpieNests.delete(id); }
    }
    for(const group of perches.values())customRoot.remove(group);
    perches.clear();
    const reserved=[];
    const reservedBranchTrees = new Set();
    for (const item of list) {
      let model = animals.get(item.id);
      const isNew = !model;
      if (!model) {
        model = makeAnimal(item.id);
        if (!model) continue;
        animals.set(item.id, model);
        animalRoot.add(model);
      }
      const info=animalPlacement(item.id),d=model.userData;
      const perched=info.surface==='branch';
      const groupCount=Math.max(1,Math.min(12,Number(item.group)||1));
      const isMagpie=item.id==='SHW014'||item.id==='SHW015';
      const branchPlan=perched?branchPerchPlan(item,isMagpie?groupCount*2+1:groupCount,reservedBranchTrees):null;
      let {x,z}=item,lift=0;
      let yaw=item.yaw||0;
      let perchSite=null;
      if(perched){
        perchSite=(branchPlan&&branchPlan[0])||perchFor(item,reserved);
        x=perchSite.x;z=perchSite.z;lift=perchSite.y-heightAt(x,z);
        yaw=Math.atan2(-perchSite.dz,perchSite.dx);
      }else if(info.surface==='trunk'&&groveCenters.length){
        const tree=groveCenters.reduce((a,b)=>Math.hypot(a[0]-x,a[1]-z)<Math.hypot(b[0]-x,b[1]-z)?a:b);
        x=tree[0];z=tree[1]+.37;lift=1.75;
      }else if(info.surface==='wall'){
        const cx=Math.floor(x/CELL+currentSize/2),cz=Math.floor(z/CELL+currentSize/2);
        const kind=currentGrid[cz*currentSize+cx];
        lift=kind===typeIndex.house?.34:kind===typeIndex.rock?.22:.18;
      }else lift=({air:2.7,reed:1.1,rock:.2,leaf:.14})[info.surface]||0;
      if(!isNew&&d.home.x===x&&d.home.z===z&&d.lift===lift&&d.groupCount===groupCount)continue;
      model.scale.setScalar(d.targetScale);
      model.position.set(x,heightAt(x,z)+d.baseLift+lift,z);
      model.rotation.set(0,yaw,0);
      d.home=model.position.clone();d.lift=lift;d.shoreIndex=0;d.groupCount=groupCount;
      d.branchPerch=perchSite;
      const context={ground:heightAt,trees:[],creek:()=>999,partners:null,waterDistance:(u,v)=>{
        const i=Math.floor(u/CELL+currentSize/2),j=Math.floor(v/CELL+currentSize/2);
        return surface[currentGrid[j*currentSize+i]]?.water?0:1.2;
      }};
      const layout=STAYING_TOGETHER.has(item.id)
        ? Array.from({length:Math.max(1,groupCount-1)},()=>[0,0,0])
        : (SOCIAL_GROUP_OFFSETS[item.id]||[]).slice(1,groupCount);
      for(const other of d.friends||[])animalRoot.remove(other);
      d.friends=layout.map(([dx,dy,dz],index)=>{
        const other=window.sculpt(info);other.scale.copy(model.scale);
        const planSite=perched && branchPlan ? branchPlan[index+1] : null;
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
      if(isMagpie){
        const birds=[model,...d.friends];
        const homeFor=(bird,index)=>{
          const site=(branchPlan&&branchPlan[index])||(index===0?perchSite:null);
          if(site)return site;
          return {x:bird.position.x,z:bird.position.z,y:bird.position.y-d.baseLift,dx:Math.cos(bird.rotation.y),dz:-Math.sin(bird.rotation.y)};
        };
        let nestSite=branchPlan?(branchPlan[groupCount*2]||branchPlan[groupCount]||branchPlan[0]||null):null;
        if(branchPlan&&branchPlan[groupCount*2]&&nestSite?.site?.perches?.length){
          const treeSite=nestSite.site;
          const top=treeSite.perches.reduce((a,b)=>b.y>a.y?b:a,nestSite);
          nestSite={...top,site:treeSite};
        }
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
        continue;
      }
      if(d.friends.length)context.partners=[model,...d.friends];
      for(const other of d.friends)other.userData.motion=window.animateResident(other,info,context);
      const crawl=window.makeWetlandCrawler(model,info,context);
      d.motion=crawl?(time,mode)=>{
        if(!['SHW034','SHW035','SHW042'].includes(item.id)&&['bask','coil','ambush','shelter','hide','tuck','roost','hibernate','hang'].includes(mode)){
          model.position.copy(d.home);model.rotation.set(0,item.yaw||0,0);
          if(mode==='hide'||mode==='hibernate')model.position.y-=.035;
        }else crawl(time,mode);
      }:window.animateResident(model,info,context);
      d.source=info;
    }
    if(lightsGroup){
      lightsGroup.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});
      scene.remove(lightsGroup);
    }
    lightsGroup=new T.Group();
    scene.add(lightsGroup);
    for(const model of animals.values()){
      const a=model.userData.discoveryAnchor=new T.Vector3();
      a.copy(model.position);
      a.y+=model.userData.crown;
    }
    const pending=list.filter(item=>item.pending).map(item=>animals.get(item.id)).filter(Boolean);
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
    if (!behaviorLightsGroup) return;
    const model = behaviorLightsId ? animals.get(behaviorLightsId) : null;
    if (model && behaviorLightsModel !== model) {
      const remaining = behaviorLightsUntil - performance.now();
      if (remaining > 0) {
        markBehaviorTarget(behaviorLightsId, remaining);
        return;
      }
    }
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
    const y = heightAt(cabinSeed.x, cabinSeed.z);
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
        if(roomReturn)lyraActor.enterRoom(currentNight);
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
    const x = Math.floor(hit.x / CELL + currentSize / 2);
    const z = Math.floor(hit.z / CELL + currentSize / 2);
    if (x < 0 || z < 0 || x >= currentSize || z >= currentSize) return null;
    return { x, y: z };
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
    const hits = r.intersectObjects(animalRoot.children.filter(m=>m.visible), true);
    if(!hits.length){
      // A small screen-space tolerance helps select slender tails and small birds.
      const offsets=[[4,0],[-4,0],[0,4],[0,-4]];
      const rect=canvas.getBoundingClientRect();
      const origin=r.ray.direction.clone();
      for(const [dx,dy] of offsets){
        const point=camera.position.clone().add(origin).project(camera);
        r.setFromCamera(new T.Vector2(point.x+dx*2/rect.width,point.y+dy*2/rect.height),camera);
        r.intersectObjects(animalRoot.children.filter(m=>m.visible),true,hits);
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

  function fitCameraSize(size, resetOrientation = true) {
    if (!camera || !size) return;
    const width = size * CELL;
    const aspect = camera.aspect || 1;
    const targetWidth = width * 1.14;
    const hFov = 2 * Math.atan(Math.tan(T.MathUtils.degToRad(FOV / 2)) * aspect);
    const verticalNeeded = width * .86;
    const d = Math.max(targetWidth / (2 * Math.tan(hFov / 2)), verticalNeeded / (2 * Math.tan(T.MathUtils.degToRad(FOV / 2))) * 1.18);
    orbit.distance = d;
    if (!orbit.target) orbit.target = new T.Vector3(0, .4, 0);
    if (resetOrientation) {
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
    if (!topView) orbit.polar = T.MathUtils.clamp(orbit.polar - dy * .005, .04, 1.49);
    applyCamera();
  }

  function zoom(delta) {
    if (!orbit) return;
    const factor = Math.exp(Math.max(-1, Math.min(1, delta / 600)) * .11);
    orbit.distance = T.MathUtils.clamp(orbit.distance * factor, worldWidth * .17, worldWidth * 2.4);
    applyCamera();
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

  function lyraCellWalkable(x, y) {
    if (!walkableCell(x, y)) return false;
    const name = typeKeys[currentGrid[y * currentSize + x]];
    return name !== 'wall' && name !== 'lamp';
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
    const startRaw = cellOf(from), endRaw = cellOf(to);
    const start = lyraNearestWalkable(startRaw[0], startRaw[1], 14);
    const end = lyraNearestWalkable(endRaw[0], endRaw[1], 14);
    if (!start || !end) return null;
    const sx = start[0], sy = start[1], ex = end[0], ey = end[1];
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
        const next = ny * n + nx;
        const candidate = costs[node] + base * factor;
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
    const fc = worldPoint(startIndex);
    if (Math.hypot(from.x - fc.x, from.z - fc.z) > .22) path.push(fc);
    cells.slice(1).forEach(index => {
      path.push(worldPoint(index));
    });
    if (!path.length) path.push(fc);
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
          if (!walkableCell(x, y)) continue;
          if (Math.abs(x - tx) <= r && Math.abs(y - ty) <= r) best = { x, y };
        }
      }
    }
    if (!best) return null;
    const wx = -currentSize * CELL / 2 + (best.x + .5) * CELL;
    const wz = -currentSize * CELL / 2 + (best.y + .5) * CELL;
    return { x: wx, z: wz };
  }

  function updateWalkCamera() {
    if (!walking) return;
    camera.rotation.order = 'YXZ';
    camera.position.set(walk.x, roomReturn?cabinGroup.position.y+1.24:heightAt(walk.x, walk.z) + walk.eye, walk.z);
    camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
  }

  function toggleWalking(force, startAt = null) {
    const target = typeof force === 'boolean' ? force : !walking;
    if (target === walking) return walking;
    if (target) {
      const start = startAt && Number.isFinite(startAt.x) && Number.isFinite(startAt.z)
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
    walking = false;
    walk.keys.clear();
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    applyCamera();
    return false;
  }

  function walkLook(dx, dy) {
    if (!walking) return;
    walk.yaw -= dx * .0042;
    walk.pitch = T.MathUtils.clamp(walk.pitch - dy * .0042, -1.51, 1.51);
    updateWalkCamera();camera.updateMatrixWorld();
  }

  function stepWalk(dt) {
    if (!walking || !dt) return;
    if(document.querySelector('dialog[open]')){walk.keys.clear();return}
    const forward = (walk.keys.has('w') ? 1 : 0) - (walk.keys.has('s') ? 1 : 0);
    const side = (walk.keys.has('d') ? 1 : 0) - (walk.keys.has('a') ? 1 : 0);
    if (!forward && !side) { updateWalkCamera(); return; }
    const speed = (walk.keys.has('shift') ? 5.6 : 3.2) * dt;
    const len = Math.hypot(forward, side) || 1;
    const f = forward / len, r = side / len;
    const dx = (-Math.sin(walk.yaw) * f + Math.cos(walk.yaw) * r) * speed;
    const dz = (-Math.cos(walk.yaw) * f - Math.sin(walk.yaw) * r) * speed;
    const nx = walk.x + dx, nz = walk.z + dz;
    if(roomReturn){
      const free=(x,z)=>{
        const p=cabinModel.group.worldToLocal(new T.Vector3(x,0,z));
        return Math.abs(p.x)<2.92 && Math.abs(p.z)<2.15 &&
          !cabinModel.obstacles.some(([a,b,w,d])=>Math.abs(p.x-a)<w/2+.19&&Math.abs(p.z-b)<d/2+.19);
      };
      if(free(nx,walk.z)) walk.x=nx;
      if(free(walk.x,nz)) walk.z=nz;
      updateWalkCamera();
      return;
    }
    const cx = (x) => Math.floor(x / CELL + currentSize / 2);
    if (walkableCell(cx(nx), cx(walk.z))) walk.x = nx;
    if (walkableCell(cx(walk.x), cx(nz))) walk.z = nz;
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
    applyLighting();
    rebuildGrove();
    // Recolour only the replaceable vegetation layer; houses, lamps and
    // animal perches stay in customRoot.
    buildSpeciesLayer();
    // Terrain colour gets a subtle seasonal shift.
    updateTerrain();
    lyraActor?.setSeason(seasonKey(label));
  }

  function setDusk(t){
    darkness=t;
    const mix=(from,to)=>new T.Color(from).lerp(new T.Color(to),t);
    hemi.intensity=1.75-1.17*t;sun.intensity=2.2-1.78*t;
    hemi.color.copy(mix(0xfff8da,0x7d9bb8));
    hemi.groundColor.copy(mix(0x87b4ae,0x263a48));
    sun.color.copy(mix(0xfff1d2,0x94bcff)).lerp(new T.Color(0xffaa61),Math.sin(Math.PI*t)*.65);
    scene.background.copy(mix(currentSeason==='冬晴'?0x91c7d5:0x8fd0d5,0x1d303e)).lerp(new T.Color(0xffbe91),Math.sin(Math.PI*t)*.52);
    scene.fog.color.copy(mix(currentSeason==='冬晴'?0xc8dfe0:0xa9d5cf,0x223747));
    scene.fog.density=.0025+.0017*t;
    const f=forecast.read(currentSeason,currentNight);
    sun.color.lerp(new T.Color(f.light==='night'?0x94bcff:f.sunTint),.5*(1-t));
    scene.background.lerp(new T.Color(f.sky),.76*(1-t));
    scene.fog.color.lerp(new T.Color(f.fog),.7*(1-t));
    scene.fog.density*=f.density;
    hemi.intensity*=f.ambient;
    sun.intensity*=f.direct;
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

  function activityFor(id,f,item){
    if(f.preset==='summerRain'){
      const m=window.wildlifeActivity(id,{...f,preset:'summer'},item);
      return m==='away'||item.surface==='air'?'away':id==='SHW046'||id==='SHW047'?'rain-active':'shelter';
    }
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
        if(mode!=='away'&&mode!=='shelter'){out.push(label);break;}
      }
    }
    return out;
  }
  function currentBehavior(id){
    const info=animalPlacement(id);
    if(!info)return null;
    const f=forecast.read(currentSeason,currentNight);
    const lookup=f.preset==='summerRain'?{...f,preset:'springRain'}:f;
    const scheduled=window.wildlifeBehavior?.(id,lookup)||window.wildlifeBehavior?.(id,f)||null;
    const activity=activityFor(id,f,info);
    const model=animals.get(id);
    return {
      id,type:scheduled?.type||null,mode:scheduled?.mode||null,description:scheduled?.description||'',
      activity,visible:!!model?.visible,preset:f.preset,light:f.light,
    };
  }
  function sightings(id,allowedLabels){
    const info=animalPlacement(id),f=forecast.read(currentSeason,currentNight);
    const mode=activityFor(id,f,info);
    if(mode!=='away'&&mode!=='shelter')return '此刻可见 · '+(window.wildlifeBehavior(id,f)?.type||'在栖息地附近活动');
    const allowed=allowedLabels?new Set(allowedLabels):null,times=[];
    for(const label of ['春晴','春雨','夏晴','夏雨','秋晴','秋雨','冬晴','冬雪']){
      if(allowed&&!allowed.has(label))continue;
      for(const dark of [false,true]){
        const next=forecast.read(label,dark);
        if(activityFor(id,next,info)!=='away'&&activityFor(id,next,info)!=='shelter')times.push(next.label+(dark?'夜晚':'白天'));
      }
    }
    return '暂时不在外面。'+(times.length?'试试'+times.slice(0,3).join('、')+'。':'');
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - clockLast) / 1000 || 0);
    clockLast = now;
    elapsed += dt;
    if (seaUniform) seaUniform.t.value = elapsed;
    if (waterUniform) {
      waterUniform.t.value = elapsed;
      waterUniform.dark.value = seaUniform?.dark.value || 0;
    }
    if (cabinModel) cabinModel.update?.(elapsed);
    if(lyraActor){
      lyraActor.update(dt,elapsed);
      if(lyraActor.ready&&!lyraActor.inside&&elapsed-lyraGreetAt>22){
        const who=walking?new T.Vector3(walk.x,0,walk.z):orbit.target;
        if(lyraActor.near(who,walking?3.1:5.6)&&lyraActor.greet())lyraGreetAt=elapsed;
      }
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
    forecast.update(f,elapsed,camera.position,walking,roomReturn);
    for(const [id,model] of animals){
      const d=model.userData;
      const activity=activityFor(id,f,d.source);
      const mode=activity==='away'||activity==='shelter'?'active':activity;
      d.mode=mode;
      model.visible=d.islandActive=mode!=='away'&&!roomReturn;
      for(const other of d.friends){
        other.visible=model.visible;
        if(model.visible)other.userData.motion(elapsed,mode,f);
      }
      if(!model.visible){if(d.insect)d.insect.visible=false;continue}
      d.motion(elapsed,mode,f);
      d.discoveryAnchor.copy(model.position);d.discoveryAnchor.y+=d.crown;
    }
    lightClock.value=elapsed;
    followLights?.(currentNight);
    updateBehaviorLights();
    stepWalk(dt);
    lantern.position.copy(camera.position);
    lantern.intensity=walking&&!roomReturn?darkness*3.7:0;
    if (terrainMesh && currentSize && !walking) updateMarker();
    renderer.render(scene, camera);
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
      if (!walking || document.querySelector('dialog[open]')) return;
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
    const mapPixels=new Uint8Array(360*360*4);
    return {
      canvas,
      drawMap(ctx,span){
        const size=360,r=span*CELL/2;
        const cam=new T.OrthographicCamera(-r,r,r,-r,.1,350);
        cam.position.set(0,140,.001);cam.lookAt(0,0,0);
        const target=mapTarget;
        const fog=scene.fog;scene.fog=null;
        const hidden=[marker,animalRoot,animalDecorRoot,lightsGroup,behaviorLightsGroup,forecast.precipitation].filter(Boolean);
        const before=hidden.map(m=>m.visible);hidden.forEach(m=>m.visible=false);
        const pixels=mapPixels;
        renderer.setRenderTarget(target);renderer.render(scene,cam);
        renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
        renderer.setRenderTarget(null);scene.fog=fog;
        hidden.forEach((m,i)=>m.visible=before[i]);
        const im=ctx.createImageData(size,size);
        for(let y=0;y<size;y++)im.data.set(pixels.subarray((359-y)*1440,(360-y)*1440),y*1440);
        ctx.putImageData(im,0,0);
      },
      observe(id){
        const m=animals.get(id);
        if(!m||!m.visible||roomReturn)return false;
        const p=m.position,dist=Math.max(1.25,m.userData.targetScale*.35);
        if(!walking)toggleWalking(true,{x:p.x,z:p.z+dist});
        walk.x=p.x;walk.z=p.z+dist;walk.yaw=0;
        walk.pitch=Math.atan2(p.y+m.userData.crown*.6-heightAt(walk.x,walk.z)-walk.eye,dist);
        updateWalkCamera();return true;
      },
      sightings,weathersFor,currentBehavior,canWalk:walkableCell,
      get player(){return {x:walk.x,z:walk.z,yaw:walk.yaw}},
      get lyra(){return lyraActor;},
      greetLyra(){if(!lyraActor||!lyraActor.greet())return false;lyraGreetAt=elapsed;return true;},
      markBehaviorTarget, clearBehaviorTarget,
      teleport(x,y){
        const point=cellCenter(x,y);
        if(!walking)toggleWalking(true,point);
        walk.x=point.x;walk.z=point.z;walk.keys.clear();updateWalkCamera();
      },
      enterRoom,exitRoom,hitsShelf,get indoors(){return !!roomReturn},setBrush, pickCell, pickCabin, pickAnimal,
      rotate, zoom, toggleTopView, toggleWalking, walkLook,
      setIsland, setCabin, setSeason, setDusk, setNight, syncAnimals,
      cellCenter, fitCamera, fitCameraSize, setMaxGuide,
      get cell() { return CELL; },
      get size() { return currentSize; },
      get topView() { return topView; },
      get walking() { return walking; },
    };
  }

  window.World3D = { init };
})();

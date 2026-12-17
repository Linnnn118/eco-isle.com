/* Lyra v11 seasonal character, her little outdoor atelier and her indoor poses. */
(() => {
  const T = window.THREE;
  const SCALE = .42;
  const HIP_HEIGHT = 1.698;
  const MODEL_URLS = {
    spring: 'assets/lyra/spring.glb',
    summer: 'assets/lyra/summer.glb',
    autumn: 'assets/lyra/autumn.glb',
    winter: 'assets/lyra/winter.glb',
  };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const BONES = ['root','hips','spine','chest','neck','head','shoulderL','upper_armL','forearmL','handL','shoulderR','upper_armR','forearmR','handR','thighL','shinL','footL','thighR','shinR','footR'];
  const WOOD = 0x755235, DARK_WOOD = 0x543b29, IRON = 0x3d3731, CANVAS = 0xf3e8cf;

  class LyraActor {
    constructor(scene) {
      this.scene = scene;
      this.group = new T.Group();
      this.group.name = 'Lyra · 四季小探险家';
      this.group.visible = false;
      scene.add(this.group);
      this.model = null;
      this.mixer = null;
      this.actions = {};
      this.baseAction = null;
      this.baseName = '';
      this.basePose = null;
      this.bones = {};
      this.ready = false;
      this.season = null;
      this.loadingSeason = null;
      this.loadToken = 0;
      this.mode = 'outside';
      this.inside = false;
      this.outsideAction = 'paint';
      this.stageEnd = 0;
      this.poseBlend = null;
      this.time = 0;
      this.greeting = false;
      this.greetUntil = 0;
      this.cabinGroup = null;
      this.cabinModel = null;
      this.stations = {};
      this.outdoorStage = null;
      this.loader = new window.GLTFLoader();
      this.rotations = [0, 0, 0];
      this._tmpV = new T.Vector3();
      this._tmpQ = new T.Quaternion();
      this._tmpQ2 = new T.Quaternion();
      this.bridge = null;
      this.explore = {
        phase: 'home', atHome: true, spot: null, path: [], pathIndex: 0,
        action: null, lastAction: null, lastTheme: null, walkingHome: false,
        phaseUntil: 0, nextDepartAt: 0, pendingAction: null,
      };
      this.walkFrom = null;
      this.walkStartedAt = 0;
      this.walkClipActive = false;
      this.fieldKit = null;
      this.fieldEasel = null;
      this.fieldTelescope = null;
      this.fieldCanvas = null;
      this._buildProps();
      this._buildFieldKit();
    }

    _buildProps() {
      const g = new T.Group();
      g.name = 'Lyra hand props';
      this.scene.add(g);
      this.propGroup = g;
      const lambert = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: .82, ...extra });
      const wood = lambert(0x9a6a42), dark = lambert(0x3e352f), paper = lambert(0xf7eedb), leaf = lambert(0x5f8a61);
      const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
        const mesh = new T.Mesh(geometry, material);
        mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
      };
      // paint brush (long axis = local +Y, touching the canvas)
      const brush = new T.Group();
      add(brush, new T.CylinderGeometry(.011, .015, .20, 6), wood, 0, 0, 0);
      add(brush, new T.ConeGeometry(.018, .075, 6), dark, 0, .135, 0);
      brush.visible = false; g.add(brush); this.brush = brush;
      // palette
      const palette = new T.Group();
      const board = add(palette, new T.CylinderGeometry(.105, .105, .014, 18), wood, 0, 0, 0);
      board.scale.z = .72;
      [0xd66f60, 0xe4c35c, 0x74a57e, 0x6f8eb5].forEach((color, i) => {
        add(palette, new T.SphereGeometry(.022, 7, 5), lambert(color), -.052 + i * .033, .014, -.022 + (i % 2) * .036);
      });
      palette.visible = false; g.add(palette); this.palette = palette;
      // little field notebook (pages face local +Y)
      const notebook = new T.Group();
      add(notebook, new T.BoxGeometry(.20, .016, .26), lambert(0x496452), 0, -.012, 0);
      add(notebook, new T.BoxGeometry(.185, .018, .244), paper, 0, .002, 0);
      add(notebook, new T.BoxGeometry(.012, .020, .25), lambert(0xe0c58c), 0, .006, 0);
      for (let i = 0; i < 3; i++) add(notebook, new T.BoxGeometry(.12 - i * .02, .002, .008), lambert(0x9f9885), .022, .012, -.06 + i * .06);
      notebook.visible = false; g.add(notebook); this.notebook = notebook;
      // pencil (axis +Y)
      const pencil = new T.Group();
      add(pencil, new T.CylinderGeometry(.006, .007, .17, 6), lambert(0xd6a64b), 0, 0, 0);
      add(pencil, new T.ConeGeometry(.011, .024, 6), dark, 0, -.095, 0);
      pencil.visible = false; g.add(pencil); this.pencil = pencil;
      // book for bed reading (pages flat in local XZ plane, normal +Y)
      const bedBook = new T.Group();
      add(bedBook, new T.BoxGeometry(.34, .015, .25), lambert(0x704c34), 0, -.010, 0);
      const leftPage = add(bedBook, new T.BoxGeometry(.155, .014, .23), paper, -.079, .008, 0); leftPage.rotation.z = .10;
      const rightPage = add(bedBook, new T.BoxGeometry(.155, .014, .23), paper, .079, .008, 0); rightPage.rotation.z = -.10;
      add(bedBook, new T.BoxGeometry(.012, .018, .245), lambert(0x8d6945), 0, .005, 0);
      for (let i = 0; i < 3; i++) {
        add(bedBook, new T.BoxGeometry(.12, .002, .006), lambert(0x8f8a70), -.075, .019, -.07 + i * .065);
        add(bedBook, new T.BoxGeometry(.12, .002, .006), lambert(0x8f8a70), .075, .019, -.07 + i * .065);
      }
      bedBook.visible = false; g.add(bedBook); this.bedBook = bedBook;
      this.propGroup.visible = true;
    }

    attach(cabinGroup, cabinModel) {
      this.cabinGroup = cabinGroup;
      this.cabinModel = cabinModel;
      this._buildOutdoorStage();
      this.refreshStations();
      this._applyStation();
    }

    setBridge(bridge) {
      this.bridge = bridge;
    }

    _buildFieldKit() {
      const kit = new T.Group();
      kit.name = 'Lyra field studio';
      this.scene.add(kit);
      this.fieldKit = kit;
      const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: .86, ...extra });
      const wood = mat(0x8a5a38), dark = mat(0x493426), canvas = mat(0xf4e8d0), brass = mat(0xb68a43, { metalness: .45, roughness: .38 });
      const paper = mat(0xf9f1dd), soil = mat(0x53734a), ocean = mat(0x6fb0b6);
      const shadow = mesh => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };
      const box = (parent, material, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
        const mesh = shadow(new T.Mesh(new T.BoxGeometry(w, h, d), material));
        mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); parent.add(mesh); return mesh;
      };
      const cyl = (parent, material, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, radial = 10) => {
        const mesh = shadow(new T.Mesh(new T.CylinderGeometry(rt, rb, h, radial), material));
        mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); parent.add(mesh); return mesh;
      };
      const rod = (parent, material, ax, ay, az, bx, by, bz, radius) => {
        const a = new T.Vector3(ax, ay, az), b = new T.Vector3(bx, by, bz);
        const mesh = shadow(new T.Mesh(new T.CylinderGeometry(radius, radius, a.distanceTo(b), 8), material));
        mesh.position.copy(a).lerp(b, .5);
        mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        parent.add(mesh); return mesh;
      };

      // A small three-legged field easel; its painted side faces the character.
      const easel = new T.Group();
      kit.add(easel); this.fieldEasel = easel;
      rod(easel, wood, -.28, 0, .08, -.17, 1.20, -.05, .028);
      rod(easel, wood, .28, 0, .08, .17, 1.20, -.05, .028);
      rod(easel, dark, 0, 0, -.30, 0, 1.15, -.08, .032);
      box(easel, wood, .66, .05, .10, 0, .75, .00, -.12);
      box(easel, dark, .06, .06, .55, 0, 1.00, -.02, -.15);
      const fieldCanvas = box(easel, canvas, .64, .49, .028, 0, 1.14, .065, -.13);
      this.fieldCanvas = fieldCanvas;
      box(easel, ocean, .52, .10, .012, 0, 1.015, .082, -.13);
      box(easel, soil, .36, .10, .013, -.03, 1.16, .092, -.13, 0, .08);
      box(easel, mat(0xe4b85c), .16, .10, .014, .16, 1.28, .094, -.13, 0, .16);
      box(easel, mat(0x4c6a58), .68, .045, .07, 0, 1.405, .035, -.13);
      box(easel, wood, .44, .08, .26, .57, .14, .25, 0, .28);
      for (let i = 0; i < 4; i++) cyl(easel, mat([0xd66f60, 0xe4c35c, 0x679b79, 0x6a8db3][i]), .03, .03, .09, .42 + i * .095, .235, .22, 0, 0, 0, 8);
      easel.visible = false;

      // A brass spotting telescope on a timber tripod.
      const tel = new T.Group();
      kit.add(tel); this.fieldTelescope = tel;
      const hub = new T.Vector3(0, 1.20, 0);
      for (const [x, z] of [[-.31, .22], [.31, .22], [0, -.32]]) {
        rod(tel, wood, hub.x, hub.y, hub.z, x, 0, z, .030);
        cyl(tel, dark, .035, .045, .06, x, .03, z, 0, 0, 0, 8);
      }
      cyl(tel, brass, .045, .055, .16, 0, 1.28, 0, 0, 0, 0, 12);
      box(tel, dark, .16, .06, .17, 0, 1.34, 0, 0, .2);
      box(tel, brass, .24, .035, .055, 0, 1.39, 0, 0, 0, 0);
      // A low panning grip, braced back toward the observer.
      rod(tel, brass, 0, 1.34, 0, -.16, 1.05, -.40, .018);
      rod(tel, dark, -.16, 1.05, -.40, -.16, 1.04, -.47, .030);
      const scope = new T.Group();
      scope.position.set(0, 1.46, 0);
      scope.rotation.x = Math.PI / 2 - .13;
      tel.add(scope);
      cyl(scope, brass, .054, .068, .72, 0, 0, 0, 0, 0, 0, 16); // main tube
      cyl(scope, brass, .078, .078, .07, 0, .37, 0, 0, 0, 0, 16); // objective shade
      cyl(scope, mat(0x232e38, { roughness: .2, metalness: .1 }), .062, .062, .012, 0, .41, 0, 0, 0, 0, 16); // lens
      cyl(scope, brass, .038, .048, .10, 0, -.38, 0, 0, 0, 0, 12); // eyepiece
      cyl(scope, dark, .052, .038, .05, 0, -.45, 0, 0, 0, 0, 12); // eyecup
      for (const y of [-.25, .23]) cyl(scope, dark, .072, .072, .032, 0, y, 0, 0, 0, 0, 14);
      cyl(scope, dark, .022, .022, .055, .09, -.12, 0, 0, 0, Math.PI / 2, 10); // focus knob
      box(scope, dark, .13, .045, .045, .13, .12, 0, 0, 0, 0);
      cyl(scope, brass, .022, .028, .27, .14, .12, 0, 0, 0, 0, 10); // small finder
      box(scope, brass, .035, .025, .035, .14, .08, 0, 0, 0, 0);
      tel.visible = false;
    }

    refreshStations() {
      if (!this.cabinGroup || !this.cabinModel) return;
      this.cabinGroup.updateMatrixWorld(true);
      const cq = new T.Quaternion(), hq = new T.Quaternion();
      this.cabinGroup.getWorldQuaternion(cq);
      this.cabinModel.group.getWorldQuaternion(hq);
      const yawQ = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a);
      const xQ = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a);
      // Outdoor atelier on the little side landing beside the dock.
      const outLocal = new T.Vector3(2.04, .086, 4.86);
      this.stations.outside = {
        position: this.cabinGroup.localToWorld(outLocal.clone()),
        quaternion: cq.clone().multiply(yawQ(-2.31)),
      };
      // Seated at the chair of her writing desk.
      const seat = this.cabinModel.group.localToWorld(new T.Vector3(1.72, .4825, -1.07));
      const rootY = seat.y - HIP_HEIGHT * SCALE + .015;
      this.stations.desk = {
        position: new T.Vector3(seat.x, rootY, seat.z),
        quaternion: hq.clone().multiply(yawQ(Math.PI + .04)),
      };
      // Lying prone across the bed, head towards the room.
      const bedBase = this.cabinModel.group.localToWorld(new T.Vector3(-1.87, .92, -2.02));
      this.stations.bed = {
        position: new T.Vector3(bedBase.x, bedBase.y + .16, bedBase.z),
        quaternion: hq.clone().multiply(xQ(Math.PI / 2)),
      };
      if (this.inside || !this.explore || this.explore.atHome) this._applyStation();
    }

    _applyStation() {
      if (!this.inside && this.explore && !this.explore.atHome && this.explore.spot) {
        const spot = this.explore.spot;
        this.group.position.set(spot.x, spot.y, spot.z);
        this.group.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), spot.yaw || 0);
        return;
      }
      const station = this.inside ? this.stations[this.mode] : this.stations.outside;
      if (!station) return;
      this.group.position.copy(station.position);
      this.group.quaternion.copy(station.quaternion);
    }

    _buildOutdoorStage() {
      if (this.outdoorStage || !this.cabinGroup) return;
      const g = new T.Group();
      g.name = 'Lyra painting landing';
      const mat = (name, color, opts = {}) => {
        const key = 'lyra-' + name;
        if (!this[key]) this[key] = new T.MeshStandardMaterial({ color, roughness: .9, ...opts });
        return this[key];
      };
      const wood = mat('wood', WOOD), darkWood = mat('darkWood', DARK_WOOD), iron = mat('iron', IRON), canvasMat = mat('canvas', CANVAS);
      const addBox = (material, w, h, d, x, y, z, ry = 0, rx = 0) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
        m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
        m.castShadow = m.receiveShadow = true; g.add(m); return m;
      };
      const addCyl = (material, rt, rb, h, x, y, z, rx = 0, rz = 0) => {
        const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, 9), material);
        m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz;
        m.castShadow = true; g.add(m); return m;
      };
      // a wider timber landing to the right of the dock
      for (let i = 0; i < 6; i++) addBox(i % 2 ? darkWood : wood, 1.78, .075, .30, 1.59, .046, 3.78 + i * .31);
      for (const z of [3.82, 4.82, 5.60]) for (const x of [.76, 2.36]) {
        addCyl(darkWood, .055, .07, 1.15, x, -.50, z);
      }
      addBox(wood, 1.86, .055, .07, 1.59, .083, 3.63);
      addBox(wood, 1.86, .055, .07, 1.59, .083, 5.62);
      // easel
      const easel = new T.Group(); easel.position.set(1.693, .084, 4.543); easel.rotation.y = .83;
      g.add(easel);
      const eadd = (material, w, h, d, x, y, z, rx = 0, rz = 0) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
        m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; m.castShadow = true; easel.add(m); return m;
      };
      eadd(wood, .055, 1.35, .06, -.33, .68, 0, 0, .14);
      eadd(wood, .055, 1.35, .06, .33, .68, 0, 0, -.14);
      eadd(wood, .055, 1.15, .07, 0, .63, -.27, -.24, 0);
      eadd(wood, .94, .055, .11, 0, .92, .02);
      const table = eadd(canvasMat, .86, .68, .035, 0, 1.25, .035, -.12, 0);
      this.easelCanvas = table;
      // a loose painted island on the canvas: simple, slightly naive sea/land dabs
      eadd(mat('sea', 0x79b9c0), .72, .16, .012, 0, 1.12, .063, -.12, 0);
      eadd(mat('land', 0xb9c47d), .45, .20, .014, -.06, 1.29, .073, -.12, .13);
      eadd(mat('sun', 0xe7bc6a), .15, .15, .016, .23, 1.45, .077, -.12, .2);
      // little paint box and jar
      addBox(wood, .50, .11, .28, 2.04, .14, 4.08, .24);
      for (let i = 0; i < 4; i++) addCyl(mat('paint' + i, [0xd66f60, 0xe5c35c, 0x5f9b7b, 0x6e8eb5][i]), .038, .038, .10, 1.88 + i * .105, .255, 4.05, 0, 0);
      // a notebook and a tiny flag on a post, so the stage reads as a field studio
      addBox(canvasMat, .32, .035, .23, 2.17, .16, 4.57, -.35);
      addBox(0x405b4d, .34, .018, .25, 2.17, .142, 4.57, -.35);
      addCyl(darkWood, .025, .035, 1.05, 2.34, .60, 5.37);
      addBox(0xdda355, .36, .20, .03, 2.18, .98, 5.37, 0, 0);
      // little bench with a folded sketched cloth
      addBox(wood, .82, .065, .30, 2.07, .44, 5.13, .06);
      for (const x of [1.72, 2.42]) addBox(darkWood, .07, .40, .07, x, .21, 5.13);
      this.cabinGroup.add(g);
      this.outdoorStage = g;
    }

    setSeason(key) {
      if (!MODEL_URLS[key]) key = 'spring';
      if (this.season === key || this.loadingSeason === key) return;
      this.loadingSeason = key;
      const token = ++this.loadToken;
      if (location.protocol === 'file:') {
        // Browsers refuse fetch() for file:// pages, so the offline copy is
        // shipped as gzipped base64 scripts and parsed in memory.
        this._loadEmbeddedSeason(key, token);
      } else {
        this.loader.load(MODEL_URLS[key], gltf => this._seasonLoaded(key, token, gltf), undefined, err => {
          if (token !== this.loadToken) return;
          console.warn('Lyra model failed, trying the embedded copy', key, err);
          this._loadEmbeddedSeason(key, token);
        });
      }
    }

    _seasonLoaded(key, token, gltf) {
      if (token !== this.loadToken) return;
      this.loadingSeason = null;
      this.season = key;
      this._installModel(gltf);
    }

    _seasonFailed(key, token, err) {
      if (token !== this.loadToken) return;
      this.loadingSeason = null;
      console.warn('Lyra embedded model failed', key, err);
    }

    _loadEmbeddedSeason(key, token) {
      const cached = window.__LYRA_EMBEDDED?.[key];
      if (cached) return this._parseEmbedded(key, token, cached);
      const script = document.createElement('script');
      script.async = true;
      script.src = 'assets/lyra/embedded/' + key + '.js';
      script.onload = () => {
        if (token !== this.loadToken) return;
        const data = window.__LYRA_EMBEDDED?.[key];
        if (!data) return this._seasonFailed(key, token, new Error('embedded data missing'));
        this._parseEmbedded(key, token, data);
      };
      script.onerror = err => this._seasonFailed(key, token, err || new Error('embedded script failed'));
      document.head.appendChild(script);
    }

    _parseEmbedded(key, token, base64) {
      if (!window.DecompressionStream) {
        this._seasonFailed(key, token, new Error('DecompressionStream unavailable'));
        return;
      }
      try {
        const raw = atob(base64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        new Response(stream).arrayBuffer().then(buffer => {
          if (token !== this.loadToken) return;
          this.loader.parse(buffer, '', gltf => this._seasonLoaded(key, token, gltf), err => this._seasonFailed(key, token, err));
        }).catch(err => this._seasonFailed(key, token, err));
      } catch (err) {
        this._seasonFailed(key, token, err);
      }
    }

    _installModel(gltf) {
      if (this.model) {
        this.group.remove(this.model);
        if (this.mixer) this.mixer.stopAllAction();
      }
      const model = gltf.scene;
      model.scale.setScalar(SCALE);
      model.traverse(node => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.frustumCulled = false;
          if (node.material) {
            node.material.side = T.FrontSide;
            node.material.needsUpdate = true;
          }
        }
      });
      this.model = model;
      this.group.add(model);
      this.bones = {};
      for (const name of BONES) this.bones[name] = model.getObjectByName(name);
      this.bouquet = model.getObjectByName('V11_Spring_Bouquet') || null;
      const mixer = new T.AnimationMixer(model);
      this.mixer = mixer;
      this.actions = {};
      for (const clip of gltf.animations || []) {
        const suffix = clip.name.toLowerCase();
        for (const type of ['Idle', 'Wave', 'Walk', 'Crouch', 'Jump']) {
          if (suffix.endsWith(type.toLowerCase())) this.actions[type] = mixer.clipAction(clip);
        }
      }
      this.ready = true;
      this.baseAction = null;
      this.baseName = 'pose';
      this.greeting = false;
      this.mixer.stopAllAction();
      // Capture one clean Idle frame as our pose base. Custom actions write on
      // top of this every frame, so poses can never accumulate into a lean.
      this.basePose = null;
      const idle = this.actions.Idle;
      if (idle) {
        idle.reset();
        idle.setLoop(T.LoopRepeat, Infinity);
        idle.clampWhenFinished = false;
        idle.enabled = true;
        idle.setEffectiveTimeScale(1);
        idle.setEffectiveWeight(1);
        idle.play();
        this.mixer.update(.001);
        this.basePose = new Map();
        for (const name of BONES) {
          const bone = this.bones[name];
          if (bone) this.basePose.set(name, { q: bone.quaternion.clone(), p: bone.position.clone(), s: bone.scale.clone() });
        }
        this.mixer.stopAllAction();
        for (const action of Object.values(this.actions)) action.stop();
      }
      this.group.visible = true;
      this.walkClipActive = false;
      this.walkFrom = null;
      if (!this.inside && this.explore.phase === 'walk') {
        // A seasonal reload should not teleport her out of the tour.
        this.group.updateMatrixWorld(true);
      } else {
        this._applyStation();
        if (!this.inside && this.explore.phase === 'home') {
          this._updateStageTimer(true);
          if (this.explore.nextDepartAt < this.time + 2) this.explore.nextDepartAt = this.time + 5 + Math.random() * 4;
        }
      }
    }

    _playBase(name, { once = false, fade = .35 } = {}) {
      const next = this.actions[name];
      if (!next) return;
      if (this.baseAction === next && !once) return;
      const prev = this.baseAction;
      next.reset();
      next.setLoop(once ? T.LoopOnce : T.LoopRepeat, once ? 1 : Infinity);
      next.clampWhenFinished = once;
      next.enabled = true;
      next.setEffectiveTimeScale(1);
      next.setEffectiveWeight(1);
      if (prev && prev !== next) {
        if (fade > 0) next.crossFadeFrom(prev, fade, false);
        else { prev.stop(); next.setEffectiveWeight(1); }
      } else if (fade > 0) {
        next.fadeIn(fade);
      }
      next.play();
      this.baseAction = next;
      this.baseName = name;
    }

    _updateStageTimer(force = false) {
      if (!force && this.time < this.stageEnd) return;
      if (!force && this.outsideAction === 'paint') this.outsideAction = 'notes';
      else if (!force && this.outsideAction === 'notes') this.outsideAction = 'paint';
      if (force && !this.time) this.time = 0;
      const duration = this.outsideAction === 'paint' ? 15 : 11;
      this.stageEnd = this.time + duration;
    }

    _rot(name, axis, angle) {
      const bone = this.bones[name];
      if (!bone || Math.abs(angle) < 1e-5) return;
      this.model.updateMatrixWorld(true);
      this._tmpV.set(axis[0], axis[1], axis[2]).normalize();
      this.model.getWorldQuaternion(this._tmpQ);
      this._tmpV.applyQuaternion(this._tmpQ.clone().invert());
      bone.parent.getWorldQuaternion(this._tmpQ2);
      this._tmpV.applyQuaternion(this._tmpQ2.clone().invert());
      bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(this._tmpV, angle));
      this.model.updateMatrixWorld(true);
    }

    _rotateBoneDirection(bone, fromWorld, toWorld) {
      if (!bone) return;
      const from = fromWorld.clone().normalize();
      const to = toWorld.clone().normalize();
      if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
      const delta = new T.Quaternion().setFromUnitVectors(from, to);
      if (Math.abs(delta.w) > 1 - 1e-8) return;
      const worldQuat = bone.getWorldQuaternion(new T.Quaternion());
      const parentQuat = bone.parent.getWorldQuaternion(new T.Quaternion());
      bone.quaternion.copy(parentQuat.invert().multiply(delta.multiply(worldQuat)));
      this.model.updateMatrixWorld(true);
    }

    // Two-bone analytic reach. The elbow is placed toward a local pole vector
    // (down and outward), which keeps the arm's side silhouette natural.
    _reachArm(side, targetLocal, poleLocal = null) {
      const upper = this.bones['upper_arm' + side];
      const lower = this.bones['forearm' + side];
      const hand = this.bones['hand' + side];
      if (!upper || !lower || !hand) return;
      this.model.updateMatrixWorld(true);
      this.group.updateMatrixWorld(true);
      const groupQ = this.group.getWorldQuaternion(new T.Quaternion());
      const target = this.group.localToWorld(targetLocal.clone());
      const shoulder = upper.getWorldPosition(new T.Vector3());
      const elbow = lower.getWorldPosition(new T.Vector3());
      const wrist = hand.getWorldPosition(new T.Vector3());
      const l1 = shoulder.distanceTo(elbow), l2 = elbow.distanceTo(wrist);
      if (l1 < 1e-5 || l2 < 1e-5) return;
      const toTarget = target.clone().sub(shoulder);
      const rawDist = toTarget.length();
      if (rawDist < 1e-5) return;
      const dir = toTarget.clone().multiplyScalar(1 / rawDist);
      const dist = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - 1e-4, rawDist));
      const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
      const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      const pole = (poleLocal || new T.Vector3(side === 'L' ? .65 : -.65, -.9, -.25)).clone().applyQuaternion(groupQ);
      let perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir)));
      if (perp.lengthSq() < 1e-6) {
        const down = new T.Vector3(0, -1, 0).applyQuaternion(groupQ);
        perp = down.sub(dir.clone().multiplyScalar(down.dot(dir)));
        if (perp.lengthSq() < 1e-6) perp = new T.Vector3(1, 0, 0).applyQuaternion(groupQ);
      }
      perp.normalize();
      const elbowTarget = shoulder.clone().addScaledVector(dir, along).addScaledVector(perp, height);
      this._rotateBoneDirection(upper, elbow.clone().sub(shoulder), elbowTarget.clone().sub(shoulder));
      const elbowNow = lower.getWorldPosition(new T.Vector3());
      const wristNow = hand.getWorldPosition(new T.Vector3());
      const reachable = shoulder.clone().addScaledVector(dir, dist);
      this._rotateBoneDirection(lower, wristNow.clone().sub(elbowNow), reachable.clone().sub(elbowNow));
    }

    _captureQuats() {
      const out = new Map();
      for (const name of BONES) {
        const bone = this.bones[name];
        if (bone) out.set(name, bone.quaternion.clone());
      }
      return out;
    }

    _applyOutsidePose(stage) {
      if (stage === 'paint') this._posePaint(this.time);
      else this._poseNotes(this.time);
    }

    _applyFieldPose(action) {
      if (action === 'telescope') this._poseTelescope(this.time);
      else if (action === 'notes') this._poseNotes(this.time);
      else this._posePaint(this.time);
    }

    _applyPoseBlend() {
      if (!this.poseBlend) return;
      const progress = Math.min(1, (this.time - this.poseBlend.start) / this.poseBlend.duration);
      if (progress >= 1) { this.poseBlend = null; return; }
      const ease = progress * progress * (3 - 2 * progress);
      for (const name of BONES) {
        const bone = this.bones[name];
        const from = this.poseBlend.from.get(name);
        if (!bone || !from) continue;
        const to = bone.quaternion.clone();
        bone.quaternion.copy(from).slerp(to, ease);
      }
    }

    isAwayFromHome() {
      return !!this.ready && !this.inside && !!this.explore && !this.explore.atHome && this.explore.phase === 'activity';
    }

    _pickFieldAction(spot) {
      const actions = (spot.actions && spot.actions.length ? spot.actions : ['notes']).slice();
      let pool = actions.filter(a => a !== this.explore.lastAction);
      if (!pool.length) pool = actions;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    _startWalkClip() {
      const walk = this.actions.Walk;
      this.mixer.stopAllAction();
      for (const action of Object.values(this.actions)) action.stop();
      if (!walk) { this.walkClipActive = false; return; }
      walk.reset();
      walk.setLoop(T.LoopRepeat, Infinity);
      walk.clampWhenFinished = false;
      walk.enabled = true;
      walk.setEffectiveTimeScale(1);
      walk.setEffectiveWeight(1);
      walk.play();
      this.walkClipActive = true;
      this.baseName = 'Walk';
    }

    _stopWalkClip() {
      this.mixer.stopAllAction();
      for (const action of Object.values(this.actions)) action.stop();
      this.walkClipActive = false;
    }

    _beginWalk(walkingHome) {
      this.explore.phase = 'walk';
      this.explore.atHome = false;
      this.explore.walkingHome = !!walkingHome;
      this.explore.pathIndex = 0;
      this.explore.poseBlend = null;
      this.poseBlend = null;
      this.walkFrom = this._captureQuats();
      this.walkStartedAt = this.time;
      this._startWalkClip();
    }

    _planFieldTrip() {
      if (!this.bridge?.findSpots || !this.bridge?.findPath) return false;
      const spots = this.bridge.findSpots();
      if (!spots || !spots.length) return false;
      const current = this.explore.spot;
      let candidates = spots.filter(spot => {
        if (current && spot.id === current.id) return false;
        if (current && Math.hypot(spot.x - current.x, spot.z - current.z) < 2.4) return false;
        return true;
      });
      if (!candidates.length) candidates = spots.slice();
      const ranked = candidates.map(spot => {
        const distance = Math.hypot(spot.x - this.group.position.x, spot.z - this.group.position.z);
        let weight = 1 / (1 + distance / 22) + Math.random() * .28;
        if (spot.actions && spot.actions.some(a => a !== this.explore.lastAction)) weight += .28;
        if (spot.theme === this.explore.lastTheme) weight -= .12;
        return { spot, weight };
      }).sort((a, b) => b.weight - a.weight);
      for (const { spot } of ranked.slice(0, Math.min(6, ranked.length))) {
        const distance = Math.hypot(spot.x - this.group.position.x, spot.z - this.group.position.z);
        if (distance > 42) continue;
        const target = new T.Vector3(spot.x, spot.y, spot.z);
        const path = this.bridge.findPath(this.group.position, target);
        if (!path || !path.length) continue;
        const action = this._pickFieldAction(spot);
        this.explore.pendingAction = action;
        this.explore.lastAction = action;
        this.explore.lastTheme = spot.theme || null;
        this.explore.targetSpot = spot;
        this.explore.path = path;
        this._beginWalk(false);
        return true;
      }
      return false;
    }

    _planReturnHome() {
      if (!this.bridge?.findPath || !this.stations.outside) return false;
      const home = this.stations.outside.position;
      const path = this.bridge.findPath(this.group.position, home);
      if (!path || !path.length) return false;
      this.explore.pendingAction = null;
      this.explore.targetSpot = null;
      this.explore.path = path;
      this._beginWalk(true);
      return true;
    }

    _finishFieldActivity() {
      const streak = this.explore.fieldStreak || 0;
      const wantsHome = Math.random() < (streak >= 3 ? .62 : .24);
      let started = false;
      if (wantsHome) started = this._planReturnHome();
      if (!started) started = this._planFieldTrip();
      if (!started) started = this._planReturnHome();
      if (!started) this.explore.phaseUntil = this.time + 4;
    }

    _arriveWalk() {
      const from = this._captureQuats();
      this._stopWalkClip();
      this.walkFrom = null;
      this.poseBlend = { from, start: this.time, duration: .38 };
      if (this.explore.walkingHome) {
        this.explore.phase = 'home';
        this.explore.atHome = true;
        this.explore.spot = null;
        this.explore.action = null;
        this.explore.walkingHome = false;
        this.explore.path = [];
        this.explore.fieldStreak = 0;
        this._applyStation();
        this.outsideAction = Math.random() < .55 ? 'paint' : 'notes';
        this.stageEnd = this.time + (this.outsideAction === 'paint' ? 13 : 10);
        this.explore.nextDepartAt = this.time + 6 + Math.random() * 6;
      } else {
        const spot = this.explore.targetSpot;
        if (!spot) {
          this.explore.phase = 'home';
          this.explore.atHome = true;
          this._applyStation();
          this._stopWalkClip();
          return;
        }
        this.explore.phase = 'activity';
        this.explore.atHome = false;
        this.explore.spot = spot;
        this.explore.action = this.explore.pendingAction || this._pickFieldAction(spot);
        this.explore.lastAction = this.explore.action;
        this.explore.lastTheme = spot.theme || null;
        this.explore.phaseUntil = this.time + 18 + Math.random() * 13;
        this.explore.fieldStreak = (this.explore.fieldStreak || 0) + 1;
        this.group.position.set(spot.x, spot.y, spot.z);
        this.group.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), spot.yaw || 0);
      }
      this.group.updateMatrixWorld(true);
    }

    _updateWalk(dt) {
      if (!this.walkClipActive) {
        this.walkFrom = this._captureQuats();
        this.walkStartedAt = this.time;
        this._startWalkClip();
      }
      this.mixer.update(dt);
      if (this.walkFrom) {
        const progress = Math.min(1, (this.time - this.walkStartedAt) / .32);
        const ease = progress * progress * (3 - 2 * progress);
        if (progress >= 1) this.walkFrom = null;
        else {
          for (const name of BONES) {
            const bone = this.bones[name];
            const from = this.walkFrom.get(name);
            if (!bone || !from) continue;
            const to = bone.quaternion.clone();
            bone.quaternion.copy(from).slerp(to, ease);
          }
        }
      }
      const path = this.explore.path || [];
      let target = path[this.explore.pathIndex];
      let yawTarget = null;
      let remaining = 1.62 * dt;
      while (target && remaining > 0) {
        const dx = target.x - this.group.position.x;
        const dz = target.z - this.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < .001) {
          this.explore.pathIndex++;
          target = path[this.explore.pathIndex];
          continue;
        }
        yawTarget = Math.atan2(dx, dz);
        if (dist <= remaining) {
          this.group.position.x = target.x;
          this.group.position.z = target.z;
          remaining -= dist;
          this.explore.pathIndex++;
          target = path[this.explore.pathIndex];
        } else {
          this.group.position.x += dx / dist * remaining;
          this.group.position.z += dz / dist * remaining;
          remaining = 0;
        }
      }
      if (yawTarget !== null) {
        this._yawEuler = this._yawEuler || new T.Euler();
        this._yawEuler.setFromQuaternion(this.group.quaternion, 'YXZ');
        let delta = yawTarget - this._yawEuler.y;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const yaw = this._yawEuler.y + delta * Math.min(1, dt * 7.5);
        this.group.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), yaw);
      }
      if (this.bridge?.heightAt) {
        const groundY = this.bridge.heightAt(this.group.position.x, this.group.position.z) + .02;
        this.group.position.y += (groundY - this.group.position.y) * Math.min(1, dt * 7);
      }
      if (this.explore.pathIndex >= path.length) {
        this._arriveWalk();
      }
    }

    _posePaint(t) {
      this.model.updateMatrixWorld(true);
      const sway = Math.sin(t * 1.7);
      this._rot('spine', X, .025 + .008 * sway);
      this._rot('neck', X, .012);
      this._rot('head', X, .035 + .008 * Math.sin(t * 1.2));
      this._rot('head', Y, .06 * Math.sin(t * .8));
      // right hand makes small brush arcs on the canvas
      this._rot('upper_armR', X, -1.05);
      this._rot('upper_armR', Y, .20);
      this._rot('forearmR', X, -.20);
      this._rot('handR', X, -.10);
      // left forearm holds a palette steady near her waist
      this._rot('upper_armL', X, -.55);
      this._rot('upper_armL', Z, .18);
      this._rot('forearmL', X, -.55);
      this._rot('handL', X, -.08);
      // Reach for the canvas with a brush-length of clearance, and support the
      // palette with the left hand.
      const exploring = this.explore && this.explore.phase === 'activity' && !this.explore.atHome;
      let canvasLocal;
      if (exploring) canvasLocal = new T.Vector3(0, 1.14, .435);
      else {
        const cw = this.easelCanvas?.getWorldPosition(new T.Vector3());
        canvasLocal = cw ? this.group.worldToLocal(cw) : new T.Vector3(0, 1.25, .46);
      }
      const shoulderR = this.bones.upper_armR.getWorldPosition(new T.Vector3());
      const shoulderRLocal = this.group.worldToLocal(shoulderR);
      const aim = canvasLocal.clone().sub(shoulderRLocal).normalize();
      const handR = canvasLocal.clone().addScaledVector(aim, -.245);
      handR.x += Math.sin(t * 2.8) * .016;
      handR.y += Math.sin(t * 2.8 + 1.1) * .012;
      this._reachArm('R', handR);
      this._reachArm('L', new T.Vector3(.16, .97 + .004 * sway, .14));
    }

    _poseNotes(t) {
      this.model.updateMatrixWorld(true);
      const sway = Math.sin(t * 1.5);
      this._rot('spine', X, .035 + .007 * sway);
      this._rot('neck', X, .02);
      this._rot('head', X, .065 + .008 * Math.sin(t * 1.2));
      this._rot('head', Y, -.05 * Math.sin(t * .7));
      // notebook held close in left hand, pencil in right
      this._rot('upper_armL', X, -.55);
      this._rot('upper_armL', Z, .14);
      this._rot('forearmL', X, -.60);
      this._rot('handL', X, -.12);
      this._rot('upper_armR', X, -.75);
      this._rot('upper_armR', Y, .16);
      this._rot('forearmR', X, -.75);
      this._rot('handR', X, -.15);
      const writeX = -.01 + .012 * Math.sin(t * 5.2);
      const writeY = .008 * Math.sin(t * 5.2 + 1.0);
      this._reachArm('L', new T.Vector3(.10, 1.16 + .004 * sway, .18));
      this._reachArm('R', new T.Vector3(writeX, 1.16 + writeY, .20));
    }

    _poseDesk(t) {
      this.model.updateMatrixWorld(true);
      this._rot('thighL', X, -1.42);
      this._rot('shinL', X, 1.38);
      this._rot('thighR', X, -1.42);
      this._rot('shinR', X, 1.38);
      this._rot('spine', X, .045 + .007 * Math.sin(t * 1.4));
      this._rot('neck', X, .025);
      this._rot('head', X, .06 + .01 * Math.sin(t * 1.1));
      this._rot('head', Y, .04 * Math.sin(t * .8));
      // left hand keeps the journal open; right hand writes
      this._rot('upper_armL', X, -.30);
      this._rot('upper_armL', Z, .15);
      this._rot('forearmL', X, -1.20);
      this._rot('handL', X, -.10);
      this._rot('upper_armR', X, -.42);
      this._rot('upper_armR', Y, .15);
      this._rot('forearmR', X, -1.10 + .055 * Math.sin(t * 5.6));
      this._rot('forearmR', Z, .05 * Math.sin(t * 5.6));
      this._rot('handR', X, -.14 + .10 * Math.sin(t * 5.6));
    }

    _poseTelescope(t) {
      this.model.updateMatrixWorld(true);
      // Leaning into a spotting scope: weight forward, eye at the eyepiece,
      // right hand feathering the panning grip.
      this._rot('spine', X, .13 + .006 * Math.sin(t * 1.25));
      this._rot('neck', X, .04);
      this._rot('head', X, .05 + .015 * Math.sin(t * .9));
      this._rot('head', Y, .045 * Math.sin(t * .62));
      this._rot('head', Z, .035 * Math.sin(t * .45));
      this._rot('upper_armR', X, -.72);
      this._rot('upper_armR', Y, .16);
      this._rot('forearmR', X, -.70);
      this._rot('handR', X, -.14);
      this._reachArm('R', new T.Vector3(-.11 + .01 * Math.sin(t * 2.1), 1.06 + .008 * Math.sin(t * 1.4), .19));
      this._rot('upper_armL', X, -.28);
      this._rot('upper_armL', Z, .16);
      this._rot('forearmL', X, -.75);
      this._rot('handL', X, -.12);
    }

    _poseBed(t) {
      this.model.updateMatrixWorld(true);
      // The body lies prone; neck and head lift just enough to read.
      this._rot('neck', X, -.48);
      this._rot('head', X, -.50 + .018 * Math.sin(t * 1.1));
      this._rot('head', Y, .05 * Math.sin(t * .7));
      this._rot('spine', X, -.06);
      this._rot('thighL', X, -.10);
      this._rot('shinL', X, .16);
      this._rot('thighR', X, -.08);
      this._rot('shinR', X, .13);
      this._rot('upper_armL', X, -1.50);
      this._rot('upper_armL', Z, .15);
      this._rot('forearmL', X, -.92);
      this._rot('handL', X, -.15);
      this._rot('upper_armR', X, -1.48);
      this._rot('upper_armR', Z, -.14);
      this._rot('forearmR', X, -.90 + .03 * Math.sin(t * 2.1));
      this._rot('handR', X, -.15);
    }

    _placeFieldKit() {
      this.group.updateMatrixWorld(true);
      const aq = this.group.getWorldQuaternion(new T.Quaternion());
      if (this.fieldEasel?.visible) {
        const p = this.group.localToWorld(new T.Vector3(0, 0, .50));
        this.fieldEasel.position.copy(p);
        this.fieldEasel.quaternion.copy(aq).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI));
        this.fieldEasel.updateMatrixWorld(true);
      }
      if (this.fieldTelescope?.visible) {
        const p = this.group.localToWorld(new T.Vector3(.04, 0, .60));
        this.fieldTelescope.position.copy(p);
        this.fieldTelescope.quaternion.copy(aq);
        this.fieldTelescope.updateMatrixWorld(true);
      }
    }

    _updateProps() {
      if (!this.propGroup) return;
      const showing = this.ready && !this.greeting;
      const outside = showing && !this.inside;
      const home = outside && this.explore?.phase === 'home';
      const exploring = outside && this.explore?.phase === 'activity' && !this.explore.atHome;
      const walking = outside && this.explore?.phase === 'walk';
      const paint = !walking && ((home && this.outsideAction === 'paint') || (exploring && this.explore.action === 'paint'));
      const notes = !walking && ((home && this.outsideAction === 'notes') || (exploring && this.explore.action === 'notes'));
      const telescope = !walking && exploring && this.explore.action === 'telescope';
      const desk = showing && this.inside && this.mode === 'desk';
      const bed = showing && this.inside && this.mode === 'bed';
      this.brush.visible = paint;
      this.palette.visible = paint;
      this.notebook.visible = notes;
      this.pencil.visible = notes || desk;
      this.bedBook.visible = bed;
      this.fieldEasel.visible = exploring && this.explore.action === 'paint';
      this.fieldTelescope.visible = telescope;
      if (this.bouquet) this.bouquet.visible = this.greeting;
      if (!showing || walking) return;
      this.model.updateMatrixWorld(true);
      this.group.updateMatrixWorld(true);
      this._placeFieldKit();
      const handR = this.bones.handR?.getWorldPosition(new T.Vector3());
      const handL = this.bones.handL?.getWorldPosition(new T.Vector3());
      if (!handR || !handL) return;
      const aq = this.group.getWorldQuaternion(new T.Quaternion());
      const xQ = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a);
      if (paint) {
        const canvasMesh = exploring ? this.fieldCanvas : this.easelCanvas;
        const canvas = canvasMesh ? canvasMesh.getWorldPosition(new T.Vector3()) : null;
        const dir = canvas ? canvas.clone().sub(handR).normalize() : new T.Vector3(0, 0, 1).applyQuaternion(aq);
        this.brush.position.copy(handR).addScaledVector(dir, .075);
        this.brush.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
        const palm = this.group.worldToLocal(handL.clone()).add(new T.Vector3(0, -.025, .035));
        this.palette.position.copy(this.group.localToWorld(palm));
        this.palette.quaternion.copy(aq).multiply(xQ(-.38));
      }
      if (notes) {
        const palm = this.group.worldToLocal(handL.clone()).add(new T.Vector3(-.085, 0, .065));
        this.notebook.position.copy(this.group.localToWorld(palm));
        this.notebook.quaternion.copy(aq).multiply(xQ(-1.05));
        const pdir = new T.Vector3(.06, -.26, .22).normalize().applyQuaternion(aq);
        this.pencil.position.copy(handR).addScaledVector(pdir, .06);
        this.pencil.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), pdir.clone().negate());
      }
      if (desk) {
        const pdir = new T.Vector3(.05, -.20, .34).normalize().applyQuaternion(aq);
        this.pencil.position.copy(handR).addScaledVector(pdir, .06);
        this.pencil.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), pdir.clone().negate());
      }
      if (bed && this.cabinModel) {
        const houseQ = this.cabinModel.group.getWorldQuaternion(new T.Quaternion());
        this.bedBook.position.copy(this.cabinModel.group.localToWorld(new T.Vector3(-1.87, .99, -.26)));
        this.bedBook.quaternion.copy(houseQ).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -.08));
      }
    }

    enterOutside() {
      this.inside = false;
      this.mode = 'outside';
      this.greeting = false;
      this.poseBlend = null;
      this.walkFrom = null;
      this.walkClipActive = false;
      this.mixer?.stopAllAction();
      for (const action of Object.values(this.actions)) action.stop();
      this.baseAction = null;
      this.baseName = 'pose';
      if (this.outdoorStage) this.outdoorStage.visible = true;
      this.explore.phase = 'home';
      this.explore.atHome = true;
      this.explore.spot = null;
      this.explore.path = [];
      this.explore.pathIndex = 0;
      this.explore.action = null;
      this.explore.pendingAction = null;
      this.explore.walkingHome = false;
      this.explore.fieldStreak = 0;
      this.explore.nextDepartAt = this.time + 6 + Math.random() * 5;
      this._applyStation();
      this.outsideAction = 'paint';
      this._updateStageTimer(true);
    }

    enterRoom(night) {
      this.inside = true;
      this.mode = night ? 'bed' : 'desk';
      this.greeting = false;
      this.poseBlend = null;
      this.walkFrom = null;
      this.walkClipActive = false;
      this.mixer?.stopAllAction();
      for (const action of Object.values(this.actions)) action.stop();
      this.baseAction = null;
      this.baseName = 'pose';
      if (this.outdoorStage) this.outdoorStage.visible = false;
      this.explore.phase = 'home';
      this.explore.atHome = true;
      this.explore.spot = null;
      this.explore.path = [];
      this.explore.pathIndex = 0;
      this.explore.action = null;
      this.explore.pendingAction = null;
      this.explore.walkingHome = false;
      this._applyStation();
    }

    setInsideMode(night) {
      if (!this.inside) return;
      const mode = night ? 'bed' : 'desk';
      if (this.mode === mode) return;
      this.mode = mode;
      this._applyStation();
    }

    greet() {
      if (!this.ready || this.inside || this.greeting) return false;
      const wave = this.actions.Wave;
      if (!wave) return false;
      this.mixer.stopAllAction();
      this.walkClipActive = false;
      this.walkFrom = null;
      this.poseBlend = null;
      wave.reset();
      wave.setLoop(T.LoopOnce, 1);
      wave.clampWhenFinished = true;
      wave.enabled = true;
      wave.setEffectiveTimeScale(1);
      wave.setEffectiveWeight(1);
      wave.play();
      this.greeting = true;
      this.greetUntil = this.time + 2.35;
      this.baseName = 'Wave';
      return true;
    }

    _restoreBase() {
      if (!this.basePose) return;
      for (const [name, pose] of this.basePose) {
        const bone = this.bones[name];
        if (!bone) continue;
        bone.quaternion.copy(pose.q);
        bone.position.copy(pose.p);
        bone.scale.copy(pose.s);
      }
      this.model.updateMatrixWorld(true);
    }

    near(point, radius = 3.2) {
      if (!this.ready || this.inside) return false;
      return point.distanceTo(this.group.position) < radius;
    }

    update(dt, time) {
      this.time += dt;
      if (!this.ready) return;
      if (this.greeting) {
        this.mixer.update(dt);
        this._updateProps();
        if (this.time < this.greetUntil) return;
        this.greeting = false;
        this.mixer.stopAllAction();
        for (const action of Object.values(this.actions)) action.stop();
        this.baseName = 'pose';
        return;
      }
      if (this.inside) {
        this.poseBlend = null;
        this._restoreBase();
        if (this.mode === 'desk') this._poseDesk(this.time);
        else this._poseBed(this.time);
        this._updateProps();
        return;
      }
      if (this.explore.phase === 'walk') {
        this._updateWalk(dt);
        this._updateProps();
        return;
      }
      this._restoreBase();
      if (this.explore.phase === 'activity') {
        this._applyFieldPose(this.explore.action);
      } else {
        if (this.time >= this.stageEnd) {
          const previous = this.outsideAction;
          this._applyOutsidePose(previous);
          this.poseBlend = { from: this._captureQuats(), start: this.time, duration: .6 };
          this.outsideAction = previous === 'paint' ? 'notes' : 'paint';
          this.stageEnd = this.time + (this.outsideAction === 'paint' ? 15 : 11);
          this._restoreBase();
        }
        this._applyOutsidePose(this.outsideAction);
      }
      this._applyPoseBlend();
      this._updateProps();
      if (this.explore.phase === 'home') {
        if (this.time >= this.explore.nextDepartAt) {
          if (!this._planFieldTrip()) this.explore.nextDepartAt = this.time + 6;
        }
      } else if (this.explore.phase === 'activity' && this.time >= this.explore.phaseUntil) {
        this._finishFieldActivity();
      }
    }
  }

  window.LyraActor = LyraActor;
})();

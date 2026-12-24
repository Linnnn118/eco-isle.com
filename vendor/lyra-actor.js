/* Lyra v11 seasonal character, her little outdoor atelier and her indoor poses. */
(() => {
  const T = window.THREE;
  const SCALE = .42;
  // One painted surface shared by the two easels. Its local Z is the brush contact.
  function landscape(board,w,h,depth){
    const paper=document.createElement('canvas');
    paper.width=768;paper.height=600;
    const c=paper.getContext('2d');
    let seed=47;
    const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const wash=(y,end,a,b)=>{
      const g=c.createLinearGradient(0,y,0,end);
      g.addColorStop(0,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(0,y,768,end-y);
    };
    const dab=(x,y,w,h,color,a=0)=>{
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,a,0,Math.PI*2);c.fill();
    };
    wash(0,304,'#79bfda','#ffe4b2');
    dab(541,159,66,66,'#fff1b3');
    for(let i=0;i<80;i++){
      const x=rnd()*750;
      dab(x,112+49*Math.sin(x*.012)+rnd()*23,12+rnd()*54,3+rnd()*11,'#fff9e55c');
    }
    wash(294,600,'#61a6b1','#9cdaca');
    for(let i=0;i<790;i++){
      const x=rnd()*768,y=300+rnd()*295;
      dab(x,y,2+rnd()*18,.5+rnd()*2,Math.abs(x-541)<rnd()*92?'#ffecafad':'#fffbe653');
    }
    for(const [path,color] of [
      ['M0 300V210Q64 153 171 236T317 246Q376 197 457 300Z','#8ca8a1'],
      ['M768 311V218Q706 196 643 261L589 303Z','#638d89'],
      ['M0 412V289Q134 233 225 308T460 372Q317 416 0 412','#eecb87'],
      ['M0 397V277Q128 231 221 301T437 365Q285 395 0 397','#86a753'],
      ['M0 600V470Q91 418 216 503T768 465V600Z','#557e51']
    ]){c.fillStyle=color;c.fill(new Path2D(path));}
    for(let i=0;i<52;i++){
      const x=24+rnd()*224,y=287+x*.28+rnd()*24;
      c.fillStyle='#73543a';c.fillRect(x,y-35,4,47);
      for(let j=0;j<8;j++)dab(x+rnd()*29-14,y-30-rnd()*37,14,17,['#386958','#528357','#a8be58'][j%3]);
    }
    c.fillStyle='#fff7df';c.fill(new Path2D('M493 410L538 337V410Z M545 353L574 410H545Z'));
    c.fillStyle='#ae5940';c.fill(new Path2D('M480 416H584L565 432H501Z'));
    for(let i=0;i<510;i++){
      const x=rnd()*768,y=510+90*rnd();
      if(y>555-48*Math.cos(x*.009))dab(x,y,2+rnd()*6,2+rnd()*6,['#eb965c','#fff5cd','#e5c04f','#89aa51'][i%4],rnd()*3);
    }
    c.strokeStyle='#fff4dd';c.lineWidth=28;c.strokeRect(0,0,768,600);
    const map=new T.CanvasTexture(paper);map.colorSpace=T.SRGBColorSpace;
    const art=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map}));
    art.position.z=depth/2+.001;board.add(art);
    return art;
  }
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
      this.viewer = null;
      this.player = null;
      this.resumeFacing=null;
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
      this.walkRig = null;
      this.walkLegs = null;
      this.walkCycle = 0;
      this.walkPrevCycle = undefined;
      this.arriveTurn = null;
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
      const ferrule=lambert(0xd4aa63,{metalness:.54,roughness:.29});
      add(brush,new T.CylinderGeometry(.017,.014,.045,16),ferrule,0,.092,0);
      add(brush,new T.ConeGeometry(.009,.032,12),lambert(0x397e84),0,.159,0);
      for(const y of [-.079,-.065,.072])add(brush,new T.CylinderGeometry(.015,.015,.004,16),ferrule,0,y,0);
      brush.visible = false; g.add(brush); this.brush = brush;
      // palette
      const palette = new T.Group();
      const board = add(palette, new T.CylinderGeometry(.105, .105, .014, 18), wood, 0, 0, 0);
      board.scale.z = .78;
      add(palette,new T.TorusGeometry(.014,.004,6,18),dark,-.068,.01,.018).rotation.x=Math.PI/2;
      [0xd66f60, 0xe4c35c, 0x74a57e, 0x6f8eb5].forEach((color, i) => {
        add(palette, new T.SphereGeometry(.019, 14, 9), lambert(color,{roughness:.34}), -.044+i*.038, .011, -.045+.009*(i-1.3)**2).scale.set(1,.48,.86);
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
      add(pencil, new T.ConeGeometry(.011, .024, 6), dark, 0, -.095, 0).rotation.z=Math.PI;
      pencil.visible = false; g.add(pencil); this.pencil = pencil;
      // book for bed reading (pages flat in local XZ plane, normal +Y)
      const bedBook = new T.Group();
      add(bedBook, new T.BoxGeometry(.34, .015, .25), lambert(0x704c34), 0, -.010, 0);
      const leftPage = add(bedBook, new T.BoxGeometry(.155, .014, .23), paper, -.079, .008, 0); leftPage.rotation.z = .10;
      const rightPage = add(bedBook, new T.BoxGeometry(.155, .014, .23), paper, .079, .008, 0); rightPage.rotation.z = -.10;
      add(bedBook, new T.BoxGeometry(.012, .018, .245), lambert(0x8d6945), 0, .005, 0);
      for (let i = 0; i < 3; i++) {
        add(leftPage, new T.BoxGeometry(.12, .002, .006), lambert(0x8f8a70), 0, .008, -.07 + i * .065);
        add(rightPage, new T.BoxGeometry(.12, .002, .006), lambert(0x8f8a70), 0, .008, -.07 + i * .065);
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
      this.fieldPaintSurface=landscape(fieldCanvas,.64,.49,.028);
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
      // A pair of low panning grips, braced back toward the observer.
      for (const side of [-1, 1]) {
        rod(tel, brass, 0, 1.34, 0, .16 * side, 1.05, -.40, .018);
        rod(tel, dark, .16 * side, 1.05, -.40, .16 * side, 1.04, -.47, .030);
      }
      const scope = new T.Group();
      scope.position.set(0, 1.46, 0);
      scope.rotation.x = Math.PI / 2 - .13;
      tel.add(scope);
      cyl(scope, brass, .054, .068, .72, 0, 0, 0, 0, 0, 0, 16); // main tube
      cyl(scope, brass, .078, .078, .07, 0, .37, 0, 0, 0, 0, 16); // objective shade
      cyl(scope, mat(0x232e38, { roughness: .2, metalness: .1 }), .062, .062, .012, 0, .41, 0, 0, 0, 0, 16); // lens
      cyl(scope, brass, .038, .048, .10, 0, -.38, 0, 0, 0, 0, 12); // eyepiece
      cyl(scope, dark, .052, .038, .05, 0, -.45, 0, 0, 0, 0, 12); // eyecup
      // The eyepiece needs to sit at Lyra's eye rather than inside her hat brim.
      tel.scale.y = .90;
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
      const outLocal = new T.Vector3(2.121, .086, 4.94);
      this.stations.outside = {
        position: this.cabinGroup.localToWorld(outLocal.clone()),
        quaternion: cq.clone().multiply(yawQ(-2.31)),
      };
      // Seated at the chair of her writing desk.
      const seat = this.cabinModel.group.localToWorld(new T.Vector3(1.72, .52, -1.29));
      const rootY = seat.y - HIP_HEIGHT * SCALE + .072;
      this.stations.desk = {
        position: new T.Vector3(seat.x, rootY, seat.z),
        quaternion: hq.clone().multiply(yawQ(Math.PI)),
      };
      // Lying prone across the bed, head towards the room.
      const bedBase = this.cabinModel.group.localToWorld(new T.Vector3(-1.87, .855, -2.12));
      this.stations.bed = {
        position: new T.Vector3(bedBase.x, bedBase.y + .16, bedBase.z),
        quaternion: hq.clone().multiply(xQ(Math.PI / 2)),
      };
      if (this.inside || !this.explore || this.explore.atHome) this._applyStation();
    }

    _applyStation() {
      if(this.transit)return;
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
      this.homePaintSurface=landscape(table,.86,.68,.035);
      // little paint box and jar
      addBox(wood, .50, .11, .28, 2.04, .14, 4.08, .24);
      for (let i = 0; i < 4; i++) addCyl(mat('paint' + i, [0xd66f60, 0xe5c35c, 0x5f9b7b, 0x6e8eb5][i]), .038, .038, .10, 1.88 + i * .105, .255, 4.05, 0, 0);
      // a notebook and a tiny flag on a post, so the stage reads as a field studio
      addBox(canvasMat, .32, .035, .23, 2.17, .16, 4.57, -.35);
      addBox(0x405b4d, .34, .018, .25, 2.17, .142, 4.57, -.35);
      addCyl(darkWood, .025, .035, 1.05, .83, .60, 5.52);
      addBox(0xdda355, .36, .20, .03, 1.01, .98, 5.52, 0, 0);
      // little bench with a folded sketched cloth
      addBox(wood, .82, .065, .30, 1.23, .44, 5.34, .06);
      for (const x of [.88, 1.58]) addBox(darkWood, .07, .40, .07, x, .21, 5.34);
      this.cabinGroup.add(g);
      this.outdoorStage = g;
    }

    setSeason(key) {
      if (!MODEL_URLS[key]) key = 'spring';
      if (this.season === key || this.loadingSeason === key) return;
      this.loadingSeason = key;
      const token = ++this.loadToken;
      // Loading the seasonal 4.5 MB model during the title screen delays
      // first paint and the "continue" button on slower connections. Wait
      // until the player actually leaves the title menu; the globe opening
      // still gives the model time to arrive before they need Lyra.
      this._waitForEntryThenLoad(key, token);
    }

    _waitForEntryThenLoad(key, token) {
      if (token !== this.loadToken) return;
      const menu = document.querySelector('#title-menu');
      if (menu && !menu.hidden) {
        this._entryTimer = setTimeout(() => this._waitForEntryThenLoad(key, token), 220);
        return;
      }
      this._beginSeasonLoad(key, token);
    }

    _beginSeasonLoad(key, token) {
      if (token !== this.loadToken) return;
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

    _face(mesh){
      // Packed bind-space coordinates measured on each seasonal head.
      const marks={spring:[119,121,171,126,144,96],summer:[117,131,167,134,141,103],
        autumn:[118,141,165,139,137,115],winter:[110,97,155,106,134,79]};
      const key=Object.keys(marks).find(k=>mesh.name.toLowerCase().includes(k));
      if(!key)return;
      const [x,y,u,v,m,n]=marks[key];
      this.indoorUniform={value:0};
      const mood=this.mood={value:new T.Vector2()};
      const mat=mesh.material=mesh.material.clone();
      mat.roughness=.84;mat.metalness=0;
      mat.customProgramCacheKey=()=>'lyra-face-'+key;
      mat.onBeforeCompile=s=>{
        s.uniforms.mood=mood;
        s.uniforms.breeze=this.hairWind;
        s.uniforms.indoors=this.indoorUniform;
        s.vertexShader='uniform float breeze; uniform vec2 mood; varying vec3 localHead;\n'+s.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          localHead=127.5*(position+1.);
          vec2 eye=localHead.x<${((x+u)/2).toFixed(1)}?vec2(${x}.,${y}.):vec2(${u}.,${v}.);
          vec2 e=localHead.xy-eye;
          vec2 lip=localHead.xy-vec2(${m}.,${n}.);
          float front=smoothstep(151.,177.,localHead.z);
          // Gather the back and sides into uneven, gravity-drawn locks.
          vec2 radial=localHead.xz-vec2(142.,130.);
          float az=atan(radial.x,-radial.y);
          float fall=(1.-smoothstep(85.,214.,localHead.y))*(1.-smoothstep(129.,174.,localHead.z));
          ${key==='winter'?`
          // Keep knit ribs above the nape independent of flowing hair.
          float rim=135.+.19*(localHead.z-110.);
          float rear=1.-smoothstep(134.,183.,localHead.z);
          fall*=1.-smoothstep(rim-28.,rim-4.,localHead.y);
          float band=rear*(1.-smoothstep(0.,15.,abs(localHead.y-rim)));
          transformed.y+=band*(rim-localHead.y)*.58/127.5;
          transformed.z+=front*exp(-dot(lip-vec2(0.,9.),lip-vec2(0.,9.))*.014)*5.6/127.5;
          `:''}
          float drift=breeze*1.65+localHead.y*.043;
          float loose=fall*fall*(1.-smoothstep(105.,143.,localHead.y));
          transformed.xz+=loose*vec2(4.1*sin(drift)+1.7*sin(2.3*drift+az*4.),
            -3.+2.6*cos(drift+az*2.))/127.5;
          float lock=az*18.+.48*sin(localHead.y*.048+az*3.);
          float ridge=cos(lock)+.32*cos(lock*2.+.5);
          transformed.xz+=normalize(radial+vec2(.001))*fall*(3.+3.15*ridge)/127.5;
          transformed.y-=fall*fall*(16.+4.*cos(lock)+2.*sin(az*7.))/127.5;
          // Round the projecting tip below the lip without moving the mouth.
          float profile=front*(1.-smoothstep(14.,41.,abs(lip.x)));
          float nose=1.-smoothstep(2.,14.,abs(lip.y-10.));
          transformed.z+=profile*(-2.8-10.5*nose*smoothstep(182.,211.,localHead.z))/127.5;
          transformed.x+=front*lip.x*.065*(1.-smoothstep(19.,45.,length(lip)))/127.5;
          float jaw=(1.-smoothstep(-18.,-2.,lip.y))*smoothstep(150.,196.,localHead.z)
                    *(1.-smoothstep(8.,34.,abs(lip.x)));
          transformed.zy+=vec2(-18.,3.)*jaw/127.5;
          float cheek=front*(1.-smoothstep(12.,43.,abs(lip.x)))*(1.-smoothstep(12.,38.,abs(lip.y)));
          float plane=203.-.009*lip.x*lip.x-.016*lip.y*lip.y+3.*nose;
          transformed.z=mix(transformed.z,plane/127.5-1.,cheek*.41);
          ${key==='spring'?`
          // Roll the underside of the chin back to the throat, leaving the nose forward.
          float chinY=max(0.,22.-lip.y);
          float contour=204.-.012*lip.x*lip.x-.0105*chinY*chinY+2.55*exp(-.030*(lip.y-14.)*(lip.y-14.));
          float jawMask=smoothstep(153.,184.,localHead.z)*(1.-smoothstep(18.,48.,abs(lip.x)))*(1.-smoothstep(18.,33.,lip.y));
          transformed.z=mix(transformed.z,contour/127.5-1.,jawMask*.94);
          transformed.y+=jawMask*(1.-smoothstep(-20.,-7.,lip.y))*3./127.5;
          `:''}
          float lid=(1.-smoothstep(.68,1.38,length(e/vec2(15.,19.))))*front;
          // Keep the eye patches aimed below the horizon while reading.
          transformed.y-=max(0.,-mood.y)*lid*3.1/127.5;
          transformed.y-=mood.x*lid*(e.y+.018*e.x*e.x)*.84/127.5;
          float smile=front*(1.-smoothstep(.45,1.,length(lip/vec2(21.,13.))));
          transformed.y-=smile*max(0.,-mood.y)*lip.y*.86/127.5;
          transformed.xy+=smile*max(0.,mood.y)*vec2(lip.x*.21,.035*lip.x*lip.x-.14*lip.y)/127.5;
        `);
        s.fragmentShader='uniform float indoors; varying vec3 localHead;\n'+s.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          ${key==='winter'?`
          if(indoors>.5){
            // The winter scan contains a fixed wink and part of the old collar.
            if(localHead.y<63.+min(12.,abs(localHead.x-134.)*.19) && localHead.z>124. && localHead.z<185. && diffuseColor.r>.15)discard;
            if(localHead.z>173.){
              vec2 d=localHead.xy-(localHead.x<132.?vec2(106.,96.):vec2(157.,105.));
              d.y-=.19*d.x;
              float outline=length(d/vec2(11.,12.));
              float mask=1.-smoothstep(1.,1.36,outline);
              vec3 color=vec3(.86,.625,.44);
              vec2 iris=(d-vec2(localHead.x<132.?1.:-1.,-2.7))/vec2(8.9,10.5);
              float r=length(iris);
              vec3 brown=mix(vec3(.043,.019,.011),vec3(.33,.153,.059),smoothstep(-.2,.94,-iris.y));
              brown=mix(brown,vec3(.022,.012,.009),1.-smoothstep(.5,.59,r));
              brown+=vec3(.85)*(1.-smoothstep(.14,.22,length(iris-vec2(-.27,.27))));
              brown+=vec3(.46)*(1.-smoothstep(.06,.11,length(iris-vec2(.32,.1))));
              vec3 white=mix(vec3(.88,.8,.68),brown,1.-smoothstep(.92,1.,r));
              color=mix(color,mix(white,vec3(.061,.026,.012),smoothstep(.83,.96,outline)),1.-smoothstep(.96,1.03,outline));
              diffuseColor.rgb=mix(diffuseColor.rgb,color,mask);
            }
          }`:''}
          // Trim remnants of the scanned collar below the jaw.
          if(localHead.y<${n}. - 26. && localHead.z>129. && abs(localHead.x-${m}.)<46. && diffuseColor.r>.14) discard;
          if(indoors>.5 && localHead.z<145. && localHead.y>105. && diffuseColor.r>.32) discard;
          if(indoors>.5 && localHead.y>${({summer:162,spring:156,autumn:166,winter:141})[key]}. - smoothstep(59.,82.,abs(localHead.x-${m}.))*12.) discard;
          ${key==='summer'?'if(localHead.x>205.&&localHead.z>150.&&localHead.y>165.&&localHead.y<180.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.48,.27),smoothstep(150.,162.,localHead.z)*(1.-smoothstep(186.,198.,localHead.z)));':''}
          float side=abs(localHead.x-142.);
          float hairMask=max(1.-smoothstep(121.,152.,localHead.z),max(smoothstep(46.,64.,side),smoothstep(159.,182.,localHead.y)));
          hairMask*=1.-smoothstep(.09,.29,diffuseColor.r);
          float strand=atan(localHead.x-142.,130.-localHead.z)*93.+4.*sin(localHead.y*.095+localHead.x*.035)+localHead.z*.21;
          float glint=pow(.5+.5*cos(strand*2.7+1.6*sin(strand*.79)),6.)
            *(.6+.4*sin(localHead.y*.23+strand*.57));
          float thread=sin(strand*1.57+.9*sin(strand*.36));
          float fiber=1.-smoothstep(1.2,4.,fwidth(strand));
          vec3 umber=vec3(.088,.041,.023);
          diffuseColor.rgb=mix(diffuseColor.rgb,umber,.42*hairMask);
          diffuseColor.rgb+=hairMask*(vec3(.067,.039,.021)*glint+vec3(.019,.012,.008)*fiber*thread
              +vec3(.013,.008,.004)*cos(strand*.19)-.004);
        `);
      };
    }

    _installModel(gltf) {
      if (this.model) {
        for(const limb of this.limbs||[])this.group.remove(...limb.drivers);
        this.group.remove(this.model);
        if (this.mixer) this.mixer.stopAllAction();
      }
      const model = gltf.scene;
      this.skirtSeat={value:0};
      model.scale.setScalar(SCALE);
      model.traverse(node => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.frustumCulled = false;
          if (node.material) {
            if(/head/i.test(node.name)&&node.geometry.attributes.position.count>50000)this._face(node);
            node.material.side = /dress|cloth|skirt|collar|sleeve|coat/i.test(node.material.name)?T.DoubleSide:T.FrontSide;
            if(node.material.name==='V11_DressYellow')this._springSkirt(node);
            node.material.needsUpdate = true;
          }
        }
      });
      this.model = model;
      this.group.add(model);
      this.bones = {};
      for (const name of BONES) this.bones[name] = model.getObjectByName(name);
      this.hairWind={value:this.time||0};
      this._bindArms();
      this.gear=[];
      model.traverse(o=>{
        if(o.isMesh&&(/Bino|Strap|Lens|Autumn_Brass/.test(o.material.name)||/SummerHeadMesh/.test(o.name)&&o.geometry.attributes.position.count<5000))this.gear.push(o);
      });
      // Close the cut through the integrated hat with a fluted hair crown.
      const hair=this.crown=new T.Group();
      this.bones.head.add(hair);
      const [cx,cy,cz]=({winter:[.02,.158,-.11],spring:[-.02,.19,-.08],summer:[-.04,.22,-.08],autumn:[-.02,.24,-.08]})[this.season];
      hair.position.set(cx,cy,cz);
      const mat=new T.MeshStandardMaterial({color:0x493124,roughness:.78});
      mat.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float a=vHair.x*47.+1.6*sin(vHair.y*7.+vHair.z*5.)+vHair.z*9.;
          float tuft=.5+.5*sin(a+.41*sin(a*3.));
          float silk=sin(a*5.+sin(vHair.y*22.))*sin(vHair.z*12.+a*2.);
          diffuseColor.rgb*=.86+.24*tuft+.14*silk;
        `);
        s.fragmentShader='varying vec3 vHair;\n'+s.fragmentShader;
        s.vertexShader='varying vec3 vHair;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vHair=position;');
      };
      const dome=new T.SphereGeometry(1,96,40);
      const pos=dome.attributes.position;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.atan2(x,z);
        const r=1+.024*Math.cos(16*a+2*y)+.013*Math.cos(29*a-3*y);
        pos.setXYZ(i,.665*x*r,.55*y+.27*z,.636*z*r-.075+Math.min(y,0)*.68*Math.max(z,0));
      }
      dome.computeVertexNormals();
      const crown=new T.Mesh(dome,mat);crown.castShadow=true;hair.add(crown);
      // A continuous inner layer follows the temples below the old brim.
      const lining=new T.Mesh(new T.SphereGeometry(1,40,26),mat);
      lining.scale.set(.563,.357,this.season==='winter'?.367:this.season==='spring'?.455:.493);
      lining.position.set(0,.056,this.season==='winter'?-.09:.015);
      // Fill the forehead seam between the face scan and swept fringe.
      if(this.season==='autumn'||this.season==='winter'||this.season==='spring'){
        const sweep=new T.Mesh(new T.SphereGeometry(1,36,20),mat);
        sweep.scale.set(.382,this.season==="spring"?.144:.13,.09);
        sweep.position.set(-.055,this.season==='autumn'?.106:.198,this.season==='winter'?.478:.514);
        sweep.rotation.z=-.16;hair.add(sweep);
      }
      hair.add(lining);
      // Overlapping curls behind the neck cover gaps in the scanned hair.
      const backHair=new T.Group();
      backHair.position.copy(hair.position);
      this.bones.head.add(backHair);
      this.looseLocks=[];
      // A recessed core hides scan seams. Broad roots open into layered
      // S-curves, with narrower, offset waves framing the temples.
      const core=new T.Mesh(new T.SphereGeometry(1,36,24),mat);
      core.position.set(0,-.31,-.37);
      core.scale.set(.566,.59,.375);
      backHair.add(core);
      const waves=new T.MeshStandardMaterial({color:0x543629,roughness:.71});
      waves.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec2 lockUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n lockUV=uv;');
        shader.fragmentShader='varying vec2 lockUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float arc=lockUV.y*6.283185;
          float strand=arc+.085*sin(6.*lockUV.x+arc);
          float fine=sin(21.*strand+sin(5.*strand))*.046+sin(37.*strand)*.027;
          float sheen=pow(max(0.,cos(11.*lockUV.x+.45*sin(arc))),6.);
          diffuseColor.rgb*=.89+.09*cos(5.*strand)+fine+.13*sheen;
          diffuseColor.rgb*=.82+.26*smoothstep(.04,.66,lockUV.x);
        `);
      };
      const addWave=(points,width,depth,phase)=>{
        const curve=new T.CatmullRomCurve3(points);
        const rows=26,sides=12;
        const g=new T.TubeGeometry(curve,rows,1,sides,false);
        const pos=g.attributes.position;
        for(let j=0;j<=rows;j++){
          const t=j/rows,c=curve.getPointAt(t),twist=.32*Math.sin(5*t+phase);
          const taper=(.22+.78*T.MathUtils.smoothstep(t,0,.26))*(1-.994*T.MathUtils.smoothstep(t,.55,1));
          for(let k=0;k<=sides;k++){
            const a=2*Math.PI*k/sides+twist;
            const p=c.clone().addScaledVector(g.normals[j],-Math.cos(a)*width*taper)
              .addScaledVector(g.binormals[j],Math.sin(a)*depth*taper);
            pos.setXYZ(j*(sides+1)+k,p.x,p.y,p.z);
          }
        }
        g.computeVertexNormals();
        const lock=new T.Mesh(g,waves);
        lock.castShadow=lock.receiveShadow=true;
        backHair.add(lock);this.looseLocks.push(lock);
      };
      for(let layer=0;layer<2;layer++){
        const n=layer?14:13;
        for(let i=0;i<n;i++){
          const a=(i/(n-1)-.5)*(layer?3.06:2.89),phase=i*2.4+layer*.82;
          const length=(layer?.94:1.105)+.069*Math.cos(phase)-.085*Math.abs(Math.sin(a));
          const points=Array.from({length:14},(_,j)=>{
            const t=j/13,body=Math.sin(t*Math.PI),bend=Math.sin(t*8.4+phase*.21);
            const spread=.453+.117*body+.056*layer+.041*t*bend;
            const depth=.415+.144*body+.088*layer+.055*t*Math.cos(9*t+phase);
            return new T.Vector3(Math.sin(a)*spread+.037*t*Math.sin(8*t+phase),
              .083-length*t,-.134-Math.cos(a)*depth-.14*t+.048*bend);
          });
          addWave(points,layer?.076:.112,layer?.064:.098,phase);
        }
      }
      for(const side of [-1,1])for(let i=0;i<4;i++){
        const phase=i*.83+side*.24;
        const points=Array.from({length:14},(_,j)=>{
          const t=j/13;
          return new T.Vector3(side*(.496+.115*Math.sin(Math.PI*t)+.042*Math.sin(8*t+phase)+i*.008),
            .072-(.86+.058*i)*t,.176-i*.108-.245*t+.073*Math.sin(9*t+phase));
        });
        addWave(points,.082-i*.006,.066,phase);
      }
      // Flare into the shoulders and under the jaw in neck-bone space.
      const profile=[[.17,-.13],[.161,-.09],[.135,-.055],[.119,-.01],
        [.113,.045],[.115,.103],[.126,.148],[.155,.188],[.19,.22]];
      const neck=new T.Mesh(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),36),
        new T.MeshStandardMaterial({color:0xf2cda5,roughness:.85}));
      neck.scale.z=.93;
      neck.position.z=.012;
      this.bones.neck.add(neck);
      // Side locks overlap the scanned nape and conceal the hat cut.
      for(const sign of [-1,1])for(let j=0;j<4;j++){
        const lock=new T.Mesh(new T.SphereGeometry(1,20,20),mat);
        lock.position.set(sign*(.511+.042*Math.sin(j)),.01-.067*j,.151-.163*j);
        lock.scale.set(.162,.334+.02*j,.188);
        lock.rotation.x=-.42;lock.rotation.z=sign*.16;
        hair.add(lock);
      }
      for(let i=-5;i<=5;i++){
        const curl=new T.Mesh(new T.SphereGeometry(1,18,14),mat);
        curl.position.set(.103*i,(this.season==='winter'?.423:.381)-.012*i*i+.031*Math.sin(i*1.4),.457-.009*i*i);
        curl.rotation.z=-.68+.12*i;curl.scale.set(.138,.25+.055*Math.sin(i*2),.122);hair.add(curl);
      }
      this.bones.head.scale.multiplyScalar(.89);
      this.headSize=this.bones.head.scale.clone();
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
        this.bones.head.scale.copy(this.headSize);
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
      this.walkRig = null;
      this.walkLegs = null;
      this.walkCycle = 0;
      this.walkPrevCycle = undefined;
      this.arriveTurn = null;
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
      this._tmpV.applyQuaternion(this._tmpQ);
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
      // Start a quarter cycle in: the support foot is under the body (so a
      // turn at departure cannot strand it) and the other foot is already
      // lifting into the first step.
      this.walkCycle = .25;
      this.walkLegs = null;
      this.walkPrevCycle = undefined;
      this.arriveTurn = null;
      this.baseName = 'Walk';
      // The scanned Walk clip lifts both feet through the whole cycle and its
      // natural cadence is far slower than the tour speed, so it skates badly.
      // When the leg rig is usable the walk is posed procedurally (_poseWalk);
      // the clip only remains as a fallback for a rig without legs.
      if (this._hasWalkLegs()) { this.walkClipActive = true; return; }
      if (!walk) { this.walkClipActive = false; return; }
      walk.reset();
      walk.setLoop(T.LoopRepeat, Infinity);
      walk.clampWhenFinished = false;
      walk.enabled = true;
      walk.setEffectiveTimeScale(1);
      walk.setEffectiveWeight(1);
      walk.play();
      this.walkClipActive = true;
    }

    _stopWalkClip() {
      this.mixer.stopAllAction();
      for (const action of Object.values(this.actions)) action.stop();
      this.walkClipActive = false;
      this.walkCycle = 0;
      this.walkLegs = null;
      this.walkPrevCycle = undefined;
    }

    _beginWalk(walkingHome) {
      this.explore.phase = 'walk';
      this.explore.atHome = false;
      this.explore.walkingHome = !!walkingHome;
      this.explore.pathIndex = 0;
      this.explore.poseBlend = null;
      this.poseBlend = null;
      this.arriveTurn = null;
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

    refreshRoute(){
      const e=this.explore;
      if(this.transit||this.inside||!this.ready||!this.bridge||e.atHome)return;
      const destination=e.walkingHome?this.stations.outside.position:e.targetSpot;
      const route=destination&&this.bridge.findPath(this.group.position,destination);
      if(route){
        if(e.phase==='walk'){e.path=route;e.pathIndex=0}
        return;
      }
      if(!this._planReturnHome()&&!this._planFieldTrip()){
        this._stopWalkClip();e.phase='activity';e.phaseUntil=this.time+3;
        e.spot={...this.group.position,yaw:this.group.rotation.y};e.action='notes';
      }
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
      const fromYaw = this.group.quaternion.clone();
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
        // _applyStation snaps the yaw; keep the walking heading and let the
        // home branch turn her smoothly to the easel instead of a pivot.
        this.group.quaternion.copy(fromYaw);
        this.outsideAction = Math.random() < .55 ? 'paint' : 'notes';
        this.stageEnd = this.time + (this.outsideAction === 'paint' ? 13 : 10);
        this.explore.nextDepartAt = this.time + 6 + Math.random() * 6;
      } else {
        const spot = this.explore.targetSpot;
        if (!spot) {
          this.explore.phase = 'home';
          this.explore.atHome = true;
          this._applyStation();
          this.group.quaternion.copy(fromYaw);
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
        // Turn to the field pose over a few frames while the legs settle.
        this.arriveTurn = { from: fromYaw, to: this.group.quaternion.clone(), start: this.time, duration: .32 };
        this.group.quaternion.copy(fromYaw);
      }
      this.group.updateMatrixWorld(true);
    }

    _bindArms(){
      // Map the painted skin and sleeves onto pivots measured on the garment.
      this.group.updateWorldMatrix(true,true);
      this.group.updateMatrixWorld(true);
      this.limbs=[];
      this.fingerBends=[];this.gripping=false;
      const inv=this.group.matrixWorld.clone().invert();
      const rise={summer:.009,autumn:-.005,winter:-.005}[this.season]||0;
      for(const sign of [-1,1]){
        const side=sign<0?'R':'L';
        const pivots=[[.098,1.051,-.01],[.186,.882,-.014],[.271,.712,.016]]
          .map(([x,y,z])=>new T.Vector3(sign*x,y+rise,z));
        const drivers=pivots.map(p=>{
          const b=new T.Bone();b.position.copy(p);this.group.add(b);return b;
        });
        if(this.season==='winter'){
          const sleeve=new T.Mesh(new T.SphereGeometry(1,24,18),
            new T.MeshStandardMaterial({color:0x636440,roughness:.94}));
          sleeve.scale.set(.071,.083,.073);
          sleeve.position.copy(pivots[1]).sub(pivots[0]).multiplyScalar(.105);
          drivers[0].add(sleeve);
        }
        this.limbs.push({side,sign,pivots,drivers});
      }
      this.model.traverse(mesh=>{
        if(!mesh.isSkinnedMesh)return;
        const geo=mesh.geometry,{position,skinIndex,skinWeight}=geo.attributes;
        if(mesh.name==='V11_SummerHeadMesh'){
          // Rebuild the damaged temple from the opposite side, preserving the
          // original texture coordinates, skin weights and brim silhouette.
          const ids=geo.index.array,keep=[],mirror=new Map();
          const components=Int32Array.from({length:position.count},(_,i)=>i);
          const root=i=>{
            while(i!==components[i]){components[i]=components[components[i]];i=components[i]}
            return i;
          };
          for(let i=0;i<ids.length;i+=3){
            components[root(ids[i+1])]=root(ids[i]);
            components[root(ids[i+2])]=root(ids[i]);
          }
          const temple=(i,flip)=>{
            const x=127.5*(position.getX(i)+1),y=127.5*(position.getY(i)+1),z=127.5*(position.getZ(i)+1);
            // These are connected components of the shipped summer head.
            if(!flip&&root(i)===root(16915))return false;
            if(flip&&root(i)===root(46831))return false;
            return (flip?284-x:x)>205&&z>144&&y<(flip?157:173)&&y>113;
          };
          const copy=i=>{
            if(!mirror.has(i))mirror.set(i,position.count+mirror.size);
            return mirror.get(i);
          };
          for(let i=0;i<ids.length;i+=3){
            const a=ids[i],b=ids[i+1],c=ids[i+2];
            if(!temple(a,false)&&!temple(b,false)&&!temple(c,false))keep.push(a,b,c);
            if(temple(a,true)||temple(b,true)||temple(c,true))keep.push(copy(a),copy(c),copy(b));
          }
          for(const [name,attr] of Object.entries(geo.attributes)){
            const out=new T.BufferAttribute(new attr.array.constructor((position.count+mirror.size)*attr.itemSize),attr.itemSize,attr.normalized);
            const copyVertex=(dst,src)=>{
              const j=attr.isInterleavedBufferAttribute?src*attr.data.stride+attr.offset:src*attr.itemSize;
              for(let k=0;k<attr.itemSize;k++)out.array[dst*attr.itemSize+k]=attr.array[j+k];
            };
            for(let i=0;i<position.count;i++)copyVertex(i,i);
            for(const [src,dst] of mirror){
              copyVertex(dst,src);
              if(name==='position')out.setXYZ(dst,284/127.5-2-attr.getX(src),attr.getY(src)+.061,attr.getZ(src)-.023);
              if(name==='normal'||name==='tangent')out.setX(dst,-attr.getX(src));
            }
            geo.setAttribute(name,out);
          }
          // Reconstruct the curved edge where fingertips joined the brim.
          const rim=geo.attributes.position;
          for(let i=0;i<position.count;i++){
            if(root(i)!==root(16915))continue;
            const x=(position.getX(i)+1)*127.5,y=(position.getY(i)+1)*127.5,z=(position.getZ(i)+1)*127.5;
            if(x<205||z<150||y>179)continue;
            const w=T.MathUtils.smoothstep(z,150,164)*(1-T.MathUtils.smoothstep(z,185,197));
            const edge=234-.27*(z-155);
            rim.setX(i,(x-Math.max(0,x-edge)*.96*w)/127.5-1);
            rim.setY(i,(y+w*Math.max(0,170+.15*(z-165)-y)*.94)/127.5-1);
          }
          geo.setIndex(keep);
          geo.computeVertexNormals();
        }
        if(/head|Cylinder/i.test(mesh.name))return;
        const bones=mesh.skeleton.bones.slice(),bind=mesh.skeleton.boneInverses.slice();
        const map=new Map();
        for(const {side,drivers,pivots} of this.limbs){
          const ids=['upper_arm','forearm','hand'].map(k=>bones.indexOf(this.bones[k+side]));
          if(ids.includes(-1))continue;
          ids.forEach((id,j)=>{
            const p=pivots[j];
            bind[id]=new T.Matrix4().makeTranslation(-p.x,-p.y,-p.z).multiply(inv).multiply(bones[id].matrixWorld).multiply(bind[id]);
            bones[id]=drivers[j];map.set(id,{ids,pivots});
          });
        }
        const v=new T.Vector3();
        // Keep coat panels, buttons and pockets together across the seated lap.
        if(/^V11_Autumn_(CoatCamel|Placket|Pocket|Button)$|^V11W_(Olive.*|Zip|Button|Scarf.*)$/.test(mesh.material.name)){
          const lap=new T.BufferAttribute(new Float32Array(position.count*4),4);
          const winter=this.season==='winter';
          for(let i=0;i<position.count;i++){
            if(map.has(skinIndex.getX(i)))continue;
            mesh.applyBoneTransform(i,v.fromBufferAttribute(position,i));
            v.applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
            if(v.y>.865||v.y<.28)continue;
            const t=T.MathUtils.clamp((.82-v.y)/(winter?.36:.45),0,1);
            const angle=Math.atan2(v.x,v.z),c=Math.cos(angle),d=Math.sin(angle);
            const front=T.MathUtils.smoothstep(c,-.6,.15),edge=Math.abs(d);
            const top=.815-.042*t-.081*T.MathUtils.smoothstep(t,.74,1);
            const layer=/Button|Pocket|Placket|Zip|Scarf|Light/.test(mesh.material.name)?.013:0;
            const y=T.MathUtils.lerp(.638+.173*(1-t)**3,top,front)-edge**5*.096*t+layer;
            const z=c<0?c*(.11+.04*t):c*(.112+(winter?.253:.302)*t)+edge*.105*t;
            lap.setXYZW(i,d*(.139+.092*t)/SCALE,y/SCALE,z/SCALE,1-T.MathUtils.smoothstep(v.y,.775,.862));
          }
          geo.setAttribute('lap',lap);
          const seat=this.skirtSeat;
          const deform=shader=>{
            shader.uniforms.chair=seat;
            shader.vertexShader='uniform float chair;attribute vec4 lap;\n'+shader.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
              transformed=mix(transformed,lap.xyz,lap.w*chair);`);
          };
          mesh.material=mesh.material.clone();mesh.material.side=T.DoubleSide;
          mesh.material.onBeforeCompile=deform;
          mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
          mesh.customDepthMaterial.onBeforeCompile=deform;
        }
        // Cull only concealed skin in the bind pose, before arms move across the dress.
        if(/^(V11_Skin|V11_Autumn_SkinMat)$/.test(mesh.material.name)&&geo.index){
          const covered=new Uint8Array(position.count);
          for(let i=0;i<position.count;i++){
            if(map.has(skinIndex.getX(i)))continue;
            mesh.applyBoneTransform(i,v.fromBufferAttribute(position,i));
            v.applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
            covered[i]=v.y<(this.season==="summer"?.206:this.season==="autumn"?.31:.242)||(v.y>.576&&v.y<1.028&&Math.abs(v.x)<.147);
          }
          const idx=geo.index.array,keep=[];
          for(let i=0;i<idx.length;i+=3){
            const a=idx[i],b=idx[i+1],c=idx[i+2];
            if(!covered[a]||!covered[b]||!covered[c])keep.push(a,b,c);
          }
          geo.setIndex(keep);
        }
        let used=false;
        for(let i=0;i<position.count;i++){
          const part=map.get(skinIndex.getX(i));if(!part)continue;
          used=true;
          mesh.applyBoneTransform(i,v.fromBufferAttribute(position,i));
          v.applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
          const {ids,pivots}=part;
          if(position.count>30000&&v.x<0&&v.y<.67+rise){
            const p=new T.Vector3().fromBufferAttribute(position,i);
            const curl=T.MathUtils.smoothstep(.67+rise-v.y,0,.061);
            this.fingerBends.push({position,i,p,curl});
          }
          const a=T.MathUtils.smoothstep(v.y,pivots[1].y-.047,pivots[1].y+.047);
          const c=1-T.MathUtils.smoothstep(v.y,pivots[2].y-.024,pivots[2].y+.024);
          skinIndex.setXYZW(i,...ids,0);skinWeight.setXYZW(i,a,1-a-c,c,0);
        }
        if(used)mesh.skeleton=new T.Skeleton(bones,bind);
      });
    }

    // All contact targets live in character space. The prop tip and wrist
    // share one target, so they cannot drift apart while the body sways.
    _contacts(paint,notes,desk,bed,exploring){
      const V=T.Vector3,t=this.time;
      const local=p=>this.group.worldToLocal(p);
      const room=(x,y,z)=>local(this.cabinModel.group.localToWorld(new V(x,y,z)));
      const targets={};
      const hand=(key,p,axis,roll,pole)=>targets[key]={p,axis,roll,pole};
      const tool=(object,tip,axis,length)=>{
        axis.normalize();
        object.position.copy(this.group.localToWorld(tip.clone().addScaledVector(axis,length)));
        object.quaternion.setFromUnitVectors(new V(0,1,0),axis.clone().applyQuaternion(this.group.quaternion));
      };
      const stroke=.019*Math.sin(t*2.2)+.005*Math.sin(t*14);
      const row=.006*Math.cos(t*13);
      const lift=.012*T.MathUtils.smoothstep(Math.cos(t*2.2),.80,1);
      if(bed){
        this.bedBook.position.copy(this.cabinModel.group.localToWorld(new V(-1.87,.876,-.24)));
        this.bedBook.quaternion.copy(this.cabinModel.group.getWorldQuaternion(new T.Quaternion()));
        for(const sign of [-1,1]){
          hand(sign<0?'R':'L',room(-1.87+sign*.202,.906,-.405),
            new V(-sign*.38,1,.045),sign*1.48,new V(sign*.77,-.3,1));
        }
      }else if(desk||notes){
        const dir=new V(-.45,1,-.42).normalize();
        let tip;
        if(desk){
          const page=this.cabinModel.journalPages;
          tip=local(page.localToWorld(new V(.108+stroke,.003+lift,.006+row)));
          hand('L',room(1.49,1.103,-1.664),new V(.03,-.115,1),1.54);
        }else{
          const q=new T.Quaternion().setFromAxisAngle(new V(1,0,0),-.48);
          const center=new V(.012,.958,.316);
          this.notebook.position.copy(this.group.localToWorld(center.clone()));
          this.notebook.quaternion.copy(this.group.quaternion).multiply(q);
          tip=new V(-.043+stroke,.018+lift,.008+row).applyQuaternion(q).add(center);
          dir.applyQuaternion(q);
          hand('L',new V(.123,.906,.263),new V(-.72,.12,.8),-1.32);
        }
        tool(this.pencil,tip,dir,.107);
        const grip=tip.clone().addScaledVector(dir,.055);
        hand('R',grip.add(new V(-.026,.014,-.055)),new V(.32,-.37,1),-.37);
      }else if(paint){
        const surface=exploring?this.fieldPaintSurface:this.homePaintSurface;
        const tip=local(surface.localToWorld(new V(.104+.05*Math.sin(t*1.42),(exploring?0:-.05)+.031*Math.cos(t*2.1),0)));
        const dir=new V(.16,-.45,-1).normalize();
        tool(this.brush,tip,dir.clone().negate(),-.175);
        hand('R',tip.clone().addScaledVector(dir,.175).add(new V(-.022,-.009,-.061)),new V(.26,.16,1),-.31,new V(-1,-.55,.15));
        hand('L',new V(.179,.852,.19),new V(-.28,.12,1),-1.41);
        this.palette.position.copy(this.group.localToWorld(new V(.143,.882,.272)));
        this.palette.quaternion.copy(this.group.quaternion).multiply(new T.Quaternion().setFromAxisAngle(new V(1,0,0),-.17));
      }else if(exploring){
        const scopePoint=(x,y,z)=>local(this.fieldTelescope.localToWorld(new V(x,y,z)));
        hand('R',scopePoint(-.16,1.05,-.405),new V(-.08,-.08,1),-.24,new V(-.65,-.9,-.25));
        hand('L',scopePoint(.16,1.05,-.405),new V(.08,-.08,1),.24,new V(.65,-.9,-.25));
      }
      return targets;
    }

    _fitArms(targets={}){
      if(!this.limbs)return;
      this.group.updateWorldMatrix(true,true);
      const desk=!!targets.R&&this.mode!=='bed';
      if(this.gripping!==desk){
        this.gripping=desk;
        for(const {position,i,p,curl} of this.fingerBends){
          const f=desk?curl:0;
          position.setXYZ(i,p.x+.032*f/SCALE,p.y+.038*f*f/SCALE,p.z-.006*f/SCALE);
        }
        if(this.fingerBends.length)this.fingerBends[0].position.needsUpdate=true;
      }
      const local=b=>this.group.worldToLocal(b.getWorldPosition(new T.Vector3()));
      for(const {sign,side,pivots,drivers} of this.limbs){
        const [arm,lower,palm]=drivers;
        const shoulder=local(this.bones['upper_arm'+side]);
        const elbow=local(this.bones['forearm'+side]),wrist=local(this.bones['hand'+side]);
        const u=pivots[1].clone().sub(pivots[0]),v=pivots[2].clone().sub(pivots[1]);
        const l=u.length(),r=v.length();
        arm.position.copy(shoulder);arm.position.y-=this.mode==='bed'?.006:.025;
        if(targets[side]){
          const contact=targets[side];
          palm.position.copy(contact.p);
          const dir=palm.position.clone().sub(arm.position),d=dir.length();dir.normalize();
          const along=(l*l-r*r+d*d)/(2*d);
          const pole=contact.pole||new T.Vector3(sign*.94,-.68,-.56);
          pole.addScaledVector(dir,-pole.dot(dir)).normalize();
          lower.position.copy(arm.position).addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));

          palm.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),contact.axis.normalize());
          palm.rotateY(contact.roll);
        }else{
          lower.position.copy(arm.position).addScaledVector(elbow.clone().sub(shoulder).normalize(),l);
          palm.position.copy(lower.position).addScaledVector(wrist.clone().sub(elbow).normalize(),r);
          if(!this.greeting&&this.explore.phase!=='walk'){
            const reach=wrist.clone().sub(arm.position);
            if(reach.length()<=l+r){
              const mid=arm.position.clone().lerp(wrist,.5);
              const pole=lower.position.clone().sub(mid);
              reach.normalize();pole.addScaledVector(reach,-pole.dot(reach)).normalize();
              lower.position.copy(mid).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-mid.distanceToSquared(arm.position))));
              palm.position.copy(wrist);
            }
          }
          const direction=palm.position.clone().sub(lower.position).normalize();
          palm.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),direction);
          if(this.greeting&&side==='R'){
            const t=2.35+this.time-this.greetUntil;
            const lift=T.MathUtils.smoothstep(Math.min(t,2.35-t),0,.53);
            const front=new T.Vector3(0,0,1).applyQuaternion(palm.quaternion.clone().invert());
            palm.rotateY(Math.atan2(-front.z,front.x)*lift);
            palm.rotateZ(.24*lift*Math.sin(t*8-.45));
          }
        }
        arm.quaternion.setFromUnitVectors(u.normalize(),lower.position.clone().sub(arm.position).normalize());
        lower.quaternion.setFromUnitVectors(v.normalize(),palm.position.clone().sub(lower.position).normalize());
      }
      this.group.updateMatrixWorld(true);
    }

    _swingArms(waveTime=null) {
      this.bones.head.scale.copy(this.headSize);
      this.group.updateMatrixWorld(true);
      const orientation=this.group.getWorldQuaternion(new T.Quaternion());
      const pos=b=>b.getWorldPosition(new T.Vector3());
      const aim=(a,b,x,y,z)=>this._rotateBoneDirection(a,pos(b).sub(pos(a)),
        new T.Vector3(x,y,z).applyQuaternion(orientation));
      for(const side of ['R','L']){
        const sign=side==='R'?-1:1;
        const arm=this.bones['upper_arm'+side], elbow=this.bones['forearm'+side], hand=this.bones['hand'+side];
        if(waveTime===null){
          const leg=pos(this.bones['shin'+side]).sub(pos(this.bones['thigh'+side])).normalize().applyQuaternion(orientation.clone().invert());
          const swing=T.MathUtils.clamp(-leg.z*1.55,-.68,.68);
          aim(arm,elbow,sign*.34,-1,swing-.12);
          aim(elbow,hand,sign*.14,-1,swing+.24);
        }else{
          const lift=side==='R'?T.MathUtils.smoothstep(Math.min(waveTime,2.35-waveTime),0,.48):0;
          const beat=Math.sin(waveTime*8);
          aim(arm,elbow,sign*(.36+.48*lift),-1+.69*lift,.04+lift);
          const bend=.18+2.38*lift;
          aim(elbow,hand,sign*(.18+lift*(.10+.32*beat)),-Math.cos(bend),Math.sin(bend));
        }
      }
    }

    _hasWalkLegs() {
      return !!(this.basePose && this.bones.root &&
        this.bones.thighL && this.bones.shinL && this.bones.footL &&
        this.bones.thighR && this.bones.shinR && this.bones.footR);
    }

    // Rest measurements of the leg chain, taken once per installed model.
    _measureWalkRig() {
      if (this.walkRig) return this.walkRig;
      if (!this._hasWalkLegs()) return null;
      this._restoreBase();
      this.model.updateMatrixWorld(true);
      this.group.updateMatrixWorld(true);
      const gq = this.group.getWorldQuaternion(new T.Quaternion());
      const inv = this.group.matrixWorld.clone().invert();
      const local = name => this.bones[name].getWorldPosition(new T.Vector3()).applyMatrix4(inv);
      const rel = name => gq.clone().invert().multiply(this.bones[name].getWorldQuaternion(new T.Quaternion()));
      const legLen = local('thighL').distanceTo(local('footL'));
      // Step length equals the leg length; the foot cycle then advances with
      // real distance and the hip drops enough for the leading leg to reach.
      const step = Math.max(.42, Math.min(.62, legLen));
      const reach = step * .5 + .018;
      this.walkRig = {
        legLen, step, half: step * .5, cycle: step * 2,
        dropBase: .006,
        dropBob: Math.max(0, legLen - Math.sqrt(Math.max(.01, legLen * legLen - reach * reach))),
        lift: Math.max(.05, Math.min(.11, legLen * .16)),
        footRest: { L: local('footL'), R: local('footR') },
        footQuat: { L: rel('footL'), R: rel('footR') },
        rootY: this.bones.root.position.y,
      };
      return this.walkRig;
    }

    // Rotate a bone around a character-relative axis (unlike _rot, which uses
    // world axes and is meant for poses at a fixed station).
    _rotRel(name, axis, angle) {
      const bone = this.bones[name];
      if (!bone || Math.abs(angle) < 1e-5) return;
      const v = new T.Vector3(axis[0], axis[1], axis[2])
        .applyQuaternion(this.group.getWorldQuaternion(new T.Quaternion()))
        .applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
      bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(v, angle));
      this.model.updateMatrixWorld(true);
    }

    _walkLocalPoint(x, z) {
      return this.group.localToWorld(new T.Vector3(x, 0, z));
    }

    _walkGroundY(p, rig, onTerrain, side) {
      const base = this.group.position.y + rig.footRest[side].y;
      if (!onTerrain || !this.bridge?.heightAt) return base;
      // Follow the island height field only gently. The group's own height
      // easing handles big steps (such as leaving the raised landing); a hard
      // per-foot terrain snap would make her squat before the body descends.
      const terrain = this.bridge.heightAt(p.x, p.z) + .02;
      return base + T.MathUtils.clamp(terrain - this.group.position.y, -.025, .025);
    }

    // Two-bone solve for one leg. The ankle target is in world space; the knee
    // is pushed towards the character's forward axis and the sole is kept level.
    _solveWalkLeg(side, target, pitch, rig) {
      const thigh = this.bones['thigh' + side], shin = this.bones['shin' + side], foot = this.bones['foot' + side];
      if (!thigh || !shin || !foot) return;
      const hip = thigh.getWorldPosition(new T.Vector3());
      const knee = shin.getWorldPosition(new T.Vector3());
      const ankle = foot.getWorldPosition(new T.Vector3());
      const l1 = hip.distanceTo(knee), l2 = knee.distanceTo(ankle);
      const to = target.clone().sub(hip);
      const raw = to.length();
      if (raw < 1e-5 || l1 < 1e-5 || l2 < 1e-5) return;
      const dir = to.multiplyScalar(1 / raw);
      const dist = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - .003, raw));
      const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
      const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      const gq = this.group.getWorldQuaternion(new T.Quaternion());
      const pole = new T.Vector3(0, .08, 1).applyQuaternion(gq);
      const perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir)));
      if (perp.lengthSq() < 1e-6) perp.set(0, 1, 0).applyQuaternion(gq).sub(dir.clone().multiplyScalar(dir.y));
      perp.normalize();
      const kneeTarget = hip.clone().addScaledVector(dir, along).addScaledVector(perp, height);
      this._rotateBoneDirection(thigh, knee.clone().sub(hip), kneeTarget.clone().sub(hip));
      const kneeNow = shin.getWorldPosition(new T.Vector3());
      const ankleNow = foot.getWorldPosition(new T.Vector3());
      this._rotateBoneDirection(shin, ankleNow.clone().sub(kneeNow), target.clone().sub(kneeNow));
      const footWorld = this.group.getWorldQuaternion(new T.Quaternion())
        .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch))
        .multiply(rig.footQuat[side]);
      const parentQ = foot.parent.getWorldQuaternion(new T.Quaternion());
      foot.quaternion.copy(parentQ.invert().multiply(footWorld));
      this.model.updateMatrixWorld(true);
    }

    _applyWalkBlend() {
      if (!this.walkFrom) return;
      const progress = Math.min(1, (this.time - this.walkStartedAt) / .32);
      const ease = progress * progress * (3 - 2 * progress);
      if (progress >= 1) { this.walkFrom = null; return; }
      for (const name of BONES) {
        const bone = this.bones[name];
        const from = this.walkFrom.get(name);
        if (!bone || !from) continue;
        const to = bone.quaternion.clone();
        bone.quaternion.copy(from).slerp(to, ease);
      }
    }

    // Pose Lyra for one walking frame. `moved` is the horizontal distance her
    // body actually covered since the previous frame, so the gait phase (and
    // every foot contact) follows distance rather than time. That is what
    // removes the skating: while a foot is in stance its target is a fixed
    // world point, and the body travels over it. `onTerrain` switches between
    // the island height field and the flat cabin floor.
    _poseWalk(dt, moved, onTerrain = true, turned = 0) {
      if (this._hasWalkLegs()) {
        const rig = this._measureWalkRig();
        // Turns also take steps: a pivoting body advances the gait slightly so
        // the planted foot is picked up before it can be left far behind.
        const advance = moved + Math.abs(turned) * .45;
        this.walkCycle = ((this.walkCycle || 0) + advance / rig.cycle) % 1;
        const u = this.walkCycle;
        // If a large frame or a fast turn jumped most of a step, re-seat both
        // feet under the body instead of keeping an anchor from two steps ago.
        const prevU = this.walkPrevCycle;
        const jump = prevU === undefined ? 0 : (u - prevU + 1) % 1;
        if (jump > .42) this.walkLegs = null;
        this.walkPrevCycle = u;
        this._restoreBase();
        // _updateWalk has already moved/turned the group this frame; refresh its
        // world matrix before targets and IK are solved in world space.
        this.group.updateMatrixWorld(true);
        this.model.updateMatrixWorld(true);
        const root = this.bones.root;
        // Pelvis bob: lowest when the legs are spread at contact, highest over
        // the straight support leg. The foot IK below makes the feet compensate.
        const bob = rig.dropBase + rig.dropBob * (.5 + .5 * Math.cos(u * Math.PI * 4));
        root.position.y = rig.rootY - bob / SCALE;
        const sway = Math.sin(u * Math.PI * 2);
        const twice = Math.cos(u * Math.PI * 4);
        this._rotRel('hips', Y, .045 * sway);
        this._rotRel('spine', X, .06 + .016 * twice);
        this._rotRel('chest', Y, -.075 * sway);
        this._rotRel('neck', X, -.024);
        this._rotRel('head', X, -.03 - .008 * twice);
        this._rotRel('head', Y, .028 * sway);
        if (!this.walkLegs) {
          this.walkLegs = {};
          for (const side of ['L', 'R']) {
            const v = (u + (side === 'R' ? .5 : 0)) % 1;
            const leg = { stance: v < .5, anchor: new T.Vector3(), liftoff: new T.Vector3(), last: new T.Vector3(), pitch: 0 };
            if (leg.stance) leg.anchor.copy(this._walkLocalPoint(rig.footRest[side].x, rig.half - rig.step * (v / .5)));
            else leg.liftoff.copy(this._walkLocalPoint(rig.footRest[side].x, -rig.half));
            leg.last.copy(leg.stance ? leg.anchor : leg.liftoff);
            this.walkLegs[side] = leg;
          }
        }
        const targets = this._walkTargets || (this._walkTargets = { L: new T.Vector3(), R: new T.Vector3() });
        for (const side of ['L', 'R']) {
          const leg = this.walkLegs[side];
          const v = (u + (side === 'R' ? .5 : 0)) % 1;
          const stance = v < .5;
          if (stance !== leg.stance) {
            if (stance) leg.anchor.copy(leg.last);
            else leg.liftoff.copy(leg.anchor);
            leg.stance = stance;
          }
          const target = targets[side];
          if (stance) {
            // Planted: stay on the world point where the swing ended.
            target.copy(leg.anchor);
            target.y = this._walkGroundY(target, rig, onTerrain, side);
            leg.pitch = 0;
          } else {
            const s = (v - .5) / .5;
            const land = this._walkLocalPoint(rig.footRest[side].x, rig.half);
            const e = s * s * (3 - 2 * s);
            target.x = leg.liftoff.x + (land.x - leg.liftoff.x) * e;
            target.z = leg.liftoff.z + (land.z - leg.liftoff.z) * e;
            target.y = this._walkGroundY(target, rig, onTerrain, side) + rig.lift * Math.sin(Math.PI * Math.pow(s, .9));
            leg.pitch = -.22 * Math.sin(Math.PI * s);
          }
          leg.last.copy(target);
        }
        // If a turn or a slope pushes a foot beyond reach, lower the hips just
        // enough instead of letting the ankle slide or the leg lock straight.
        this.model.updateMatrixWorld(true);
        let extraDrop = 0;
        for (const side of ['L', 'R']) {
          // Only the planted foot constrains the pelvis; a swing foot that is
          // briefly out of reach just trails until it comes forward.
          if (!this.walkLegs[side].stance) continue;
          const hip = this.bones['thigh' + side].getWorldPosition(new T.Vector3());
          const t = targets[side];
          const horiz2 = (t.x - hip.x) ** 2 + (t.z - hip.z) ** 2;
          const reach2 = rig.legLen * rig.legLen;
          if (horiz2 < reach2) {
            const have = hip.y - t.y, need = Math.sqrt(reach2 - horiz2);
            if (have > need) extraDrop = Math.max(extraDrop, have - need + .0015);
          }
        }
        if (extraDrop > 0) { root.position.y -= extraDrop / SCALE; this.model.updateMatrixWorld(true); }
        for (const side of ['L', 'R']) this._solveWalkLeg(side, targets[side], this.walkLegs[side].pitch, rig);
        this._swingArms();
        this._applyWalkBlend();
        return;
      }
      // No usable leg rig: keep the bundled clip but scale its cadence to the
      // distance actually covered, and layer the arm swing on top as before.
      const walk = this.actions.Walk;
      this.mixer.update(dt);
      if (walk) walk.setEffectiveTimeScale(T.MathUtils.clamp(dt > 1e-5 ? moved / dt / .6 : 1, .35, 2.5));
      this._swingArms();
      this._applyWalkBlend();
    }

    _updateWalk(dt) {
      if (!this.walkClipActive) {
        this.walkFrom = this._captureQuats();
        this.walkStartedAt = this.time;
        this._startWalkClip();
      }
      const path = this.explore.path || [];
      const pos = this.group.position;
      // Heading to the next point, used to slow the stride through sharp turns
      // so she turns over a planted foot rather than pivoting while moving.
      let yawTarget = null;
      for (let i = this.explore.pathIndex; i < path.length; i++) {
        const dx = path[i].x - pos.x, dz = path[i].z - pos.z;
        if (Math.hypot(dx, dz) > .001) { yawTarget = Math.atan2(dx, dz); break; }
      }
      this._yawEuler = this._yawEuler || new T.Euler();
      this._yawEuler.setFromQuaternion(this.group.quaternion, 'YXZ');
      let turnError = 0;
      if (yawTarget !== null) {
        turnError = yawTarget - this._yawEuler.y;
        while (turnError > Math.PI) turnError -= Math.PI * 2;
        while (turnError < -Math.PI) turnError += Math.PI * 2;
        turnError = Math.abs(turnError);
      }
      // Remaining route length: ease down over the final half metre instead of
      // stopping dead, while the foot cycle continues to follow real distance.
      let remaining = 0;
      for (let i = this.explore.pathIndex; i < path.length; i++) {
        const p = path[i], prev = i === this.explore.pathIndex ? pos : path[i - 1];
        remaining += Math.hypot(p.x - prev.x, p.z - prev.z);
      }
      const endEase = remaining <= .01 ? 1 : .25 + .75 * T.MathUtils.smoothstep(remaining, 0, .5);
      const turnEase = 1 - T.MathUtils.smoothstep(turnError, .45, 1.1);
      let budget = 1.62 * dt * endEase * turnEase;
      if (remaining <= .02) budget = remaining + .001;
      const startX = pos.x, startZ = pos.z;
      let target = path[this.explore.pathIndex];
      while (target && budget > 0) {
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < .001) {
          this.explore.pathIndex++;
          target = path[this.explore.pathIndex];
          continue;
        }
        yawTarget = Math.atan2(dx, dz);
        if (dist <= budget) {
          pos.x = target.x;
          pos.z = target.z;
          budget -= dist;
          this.explore.pathIndex++;
          target = path[this.explore.pathIndex];
        } else {
          pos.x += dx / dist * budget;
          pos.z += dz / dist * budget;
          budget = 0;
        }
      }
      let turned = 0;
      if (yawTarget !== null) {
        this._yawEuler.setFromQuaternion(this.group.quaternion, 'YXZ');
        let delta = yawTarget - this._yawEuler.y;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const step = delta * Math.min(1, dt * 7.5);
        turned = Math.abs(step);
        const yaw = this._yawEuler.y + step;
        this.group.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), yaw);
      }
      if (this.bridge?.heightAt) {
        const groundY = this.bridge.heightAt(pos.x, pos.z) + .02;
        pos.y += (groundY - pos.y) * Math.min(1, dt * 7);
      }
      const moved = Math.hypot(pos.x - startX, pos.z - startZ);
      this._poseWalk(dt, moved, true, turned);
      if (this.explore.pathIndex >= path.length) {
        this._arriveWalk();
      }
    }

    _facingCanvas(){
      return this.explore?.phase!=='home' || this.group.quaternion.angleTo(this.stations.outside.quaternion)<.12;
    }

    _posePaint(t) {
      if(!this._facingCanvas())return;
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

    _springSkirt(mesh) {
      // Spring GLB uses normalized coordinates. The seat top is at 1.45 in rig space.
      const geo=mesh.geometry,src=geo.attributes.position;
      const target=new T.BufferAttribute(new Float32Array(src.count*3),3);
      const smooth=T.MathUtils.smoothstep;
      for(let i=0;i<src.count;i++){
        const x=src.getX(i),y=src.getY(i),z=src.getZ(i);
        const t=T.MathUtils.clamp((.438-y)/.599,0,1);
        const a=Math.atan2(x*.70,z),c=Math.cos(a),s=Math.sin(a);
        const front=smooth(c,-.22,.55),side=smooth(Math.abs(s),.68,.97);
        const fold=.021*t*Math.sin(12*a+.65*t);
        // Keep the back inside the chair posts and let the outer hem fall past the seat.
        const width=.30+t*(.40+.105*front)+fold;
        const depth=c<0?c*(.24+.105*t):c*(.24+.69*t)+.12*t*side;
        const lap=1.86-.13*t-.16*smooth(t,.73,1)+fold;
        const back=1.469+.49*(1-smooth(t,0,.52))+.017*(1-t)+fold*.25;
        const drop=.27*side*smooth(Math.abs(s*width),.625,.70);
        target.setXYZ(i,s*width,back+(lap-back)*front-drop,depth);
      }
      const posed=new T.BufferGeometry();
      posed.setIndex(geo.index);
      posed.setAttribute('position',target);
      posed.computeVertexNormals();
      geo.setAttribute('seatPos',target);
      geo.setAttribute('seatNormal',posed.attributes.normal);
      const seat=this.skirtSeat;
      const deform=shader=>{
        shader.uniforms.seated=seat;
        shader.uniforms.fabricTime=this.hairWind;
        shader.fragmentShader='varying vec3 clothP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          float angle=atan(clothP.x*.7,clothP.z);
          float drop=1.-smoothstep(-.18,.39,clothP.y);
          float crease=cos(12.*angle+.7*drop);
          vec2 loom=vec2(clothP.x+clothP.z*.7,clothP.y)*650.;
          float weave=dot(cos(loom),1.-smoothstep(vec2(.8),vec2(3.),fwidth(loom)));
          diffuseColor.rgb*=1.+.036*weave+drop*(.07*crease-.055*pow(.5-.5*crease,3.));
          diffuseColor.rgb*=1.-.17*exp(-abs(clothP.y+.13)*180.);`);
        shader.vertexShader='uniform float fabricTime;varying vec3 clothP;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          clothP=position;
          float torso=smoothstep(.37,.55,position.y)*(1.-smoothstep(.82,.96,position.y));
          transformed.z*=1.+.14*torso;
          transformed.x*=1.+.036*torso;
          float drop=1.-smoothstep(-.18,.39,position.y);
          float a=atan(position.x*.70,position.z);
          float pleat=cos(12.*a+.7*drop);
          transformed.xz*=1.+drop*(.041*pleat+.013*cos(24.*a)-.045);
          transformed.y-=drop*(.04+.009*pleat);
          transformed.x+=drop*drop*.014*sin(fabricTime*1.6+position.y*4.);`);
        shader.vertexShader='uniform float seated; attribute vec3 seatPos,seatNormal;\n'+shader.vertexShader
          .replace('#include <skinning_vertex>',`#include <skinning_vertex>
          transformed=mix(transformed,seatPos,seated*(1.-smoothstep(.31,.437,position.y)));`)
          .replace('#include <skinnormal_vertex>',`#include <skinnormal_vertex>
          objectNormal=mix(objectNormal,seatNormal,seated*(1.-smoothstep(.31,.437,position.y)));`);
      };
      mesh.material.side=T.DoubleSide;
      mesh.material.onBeforeCompile=deform;
      mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
      mesh.customDepthMaterial.onBeforeCompile=deform;
    }

    _poseDesk(t) {
      this.model.updateMatrixWorld(true);
      this._rot('thighL', X, -1.42);
      this._rot('shinL', X, 1.38);
      this._rot('thighR', X, -1.42);
      this._rot('shinR', X, 1.38);
      this._rot('spine', X, .045 + .007 * Math.sin(t * 1.4));
      this._rot('neck', X, .025);
      this._rot('head', X, .235 + .015 * Math.sin(t * 1.1));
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
      // The two panning grips are solved by the shared hand contacts below,
      // so arms never drift through the tube while the body sways.
      this._rot('upper_armR', X, -.42);
      this._rot('upper_armR', Y, .12);
      this._rot('forearmR', X, -.86);
      this._rot('handR', X, -.14);
      this._rot('upper_armL', X, -.42);
      this._rot('upper_armL', Y, -.12);
      this._rot('forearmL', X, -.86);
      this._rot('handL', X, -.14);
    }

    _poseBed(t) {
      this.model.updateMatrixWorld(true);
      // The body lies prone; neck and head lift just enough to read.
      this._rot('chest',X,-.21+.013*Math.sin(t*1.65));
      this._rot('neck', X, -.36);
      this._rot('head',Z,.085+.028*Math.sin(t*.74));
      this._rot('head', X, -.34 + .014 * Math.sin(t * 1.1));
      // Sweep across a line, then return to the start of the next one.
      const read=(t*.24)%1;
      this._rot('head',Y,.115*(read-T.MathUtils.smoothstep(read,.87,1)-.43));
      this._rot('spine', X, -.06);
      this._rot('thighL', X, -.10);
      this._rot('shinL', X, .56+.13*Math.sin(t*1.35));
      this._rot('thighR', X, -.08);
      this._rot('shinR', X, .32+.11*Math.sin(t*1.35+1.9));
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
        const p = this.group.localToWorld(new T.Vector3(0, 0, .61));
        this.fieldEasel.position.copy(p);
        this.fieldEasel.quaternion.copy(aq).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI));
        this.fieldEasel.updateMatrixWorld(true);
      }
      if (this.fieldTelescope?.visible) {
        // Autumn and winter heads sit lower than the spring/summer scan, so
        // their eyepiece is brought down/back to the same eye line.
        const [dz,dy]={spring:[0,0],summer:[0,0],autumn:[.035,-.032],winter:[-.047,-.065]}[this.season]||[0,0];
        const p = this.group.localToWorld(new T.Vector3(.04,dy,.69+dz));
        this.fieldTelescope.position.copy(p);
        this.fieldTelescope.quaternion.copy(aq);
        this.fieldTelescope.updateMatrixWorld(true);
      }
    }

    _updateProps() {

      if (!this.propGroup) return;
      const showing = this.ready && !this.greeting && !this.transit;
      const outside = showing && !this.inside;
      const home = outside && this.explore?.phase === 'home';
      const exploring = outside && this.explore?.phase === 'activity' && !this.explore.atHome;
      const walking = outside && this.explore?.phase === 'walk';
      const facingCanvas = this._facingCanvas();
      const paint = facingCanvas && !walking && ((home && this.outsideAction === 'paint') || (exploring && this.explore.action === 'paint'));
      const notes = !walking && ((home && this.outsideAction === 'notes') || (exploring && this.explore.action === 'notes'));
      const telescope = !walking && exploring && this.explore.action === 'telescope';
      const desk = showing && this.inside && this.mode === 'desk';
      const bed = showing && this.inside && this.mode === 'bed';
      this.brush.visible = paint;
      this.palette.visible = paint;
      this.notebook.visible = notes;
      this.pencil.visible = notes || desk;
      this.bedBook.visible = bed;
      // Freestanding equipment stays at its last world transform during the wave.
      if(!this.greeting){
        this.fieldEasel.visible = exploring && this.explore.action === 'paint';
        this.fieldTelescope.visible = telescope;
      }
      if (this.bouquet) this.bouquet.visible = false;
      if (!showing || walking) {if(this.ready)this._fitArms();return;}
      this.model.updateMatrixWorld(true);
      this.group.updateMatrixWorld(true);
      this._placeFieldKit();
      this._fitArms(this._contacts(paint,notes,desk,bed,exploring));
    }

    // While the player is in the cabin Lyra stays at her desk, so the promise
    // "walk in and talk to her face to face" is true at any hour.
    summonInside(night){
      if(!this.ready)return;
      this.pinned=true;
      this.transit=null;this.atDoor=false;this._stopWalkClip();
      if(!this.inside||this.mode==='outside'||this.mode==='travel'||
         (!!night&&this.mode!=='bed')||(!night&&this.mode==='bed'))this.enterRoom(!!night);
      this.departAt=this.time+1e9;
    }
    releaseFromPlayer(night){
      if(!this.pinned)return;
      this.pinned=false;
      if(night)return;
      this.transit=null;this.atDoor=false;this._stopWalkClip();
      this.enterOutside();
    }

    schedule(night){
      if(this.pinned)return;
      if(!this.ready||this.chatting||this.greeting||this.transit)return;
      const e=this.explore;
      if(!this.inside){
        if(!night)return;
        if(!e.atHome){
          if(!e.walkingHome&&this.time>=(this.retryHome||0)){
            this.retryHome=this.time+3;
            this._planReturnHome();
          }
          return;
        }
      }else if(night&&this.mode==='bed')return;
      else if(!night&&this.mode==='desk'&&this.time<this.departAt)return;
      const dest=night?'bed':this.mode==='bed'?'desk':'outside';
      const room=this.cabinModel.group;
      const point=(x,z)=>room.localToWorld(new T.Vector3(x,.005,z));
      const lane=[this.cabinGroup.localToWorld(new T.Vector3(1.45,.086,5.27)),
        this.cabinGroup.localToWorld(new T.Vector3(0,.086,5.22)),this.cabinGroup.localToWorld(new T.Vector3(0,.086,2.88)),point(0,1.6),point(0,.78)];
      const bed=[point(-.36,.67),point(-.37,-.38)];
      const desk=[point(1.05,.25),point(1.07,-1.08)];
      const path=this.inside?(this.mode==='bed'?bed:desk).slice().reverse():lane;
      path.push(...(dest==='bed'?bed:dest==='desk'?desk:lane.reverse()));
      const end=this.stations[dest];
      this.transit={dest,path,end,source:this.mode,phase:this.inside?'rise':'walk',t:0,
        origin:this.group.position.clone(),q:this.group.quaternion.clone()};
      this._beginWalk(false);
      this.mode='travel';
    }

    _travel(dt){
      const trip=this.transit,g=this.group;
      if(!this.walkClipActive)this._startWalkClip();
      const local=this.cabinModel.group.worldToLocal(g.position.clone());
      this.atDoor=Math.abs(local.x)<.88&&Math.abs(local.z-2.5)<1.22;
      this.inside=local.z<2.5;
      if(trip.phase==='walk'){
        // Move first, then pose the walk from the distance actually covered, so
        // the room transit uses the same grounded gait as the field tour.
        const beforeX=g.position.x,beforeZ=g.position.z;
        const yawBefore=g.quaternion.clone();
        const p=trip.path[0],d=p.clone().sub(g.position),len=d.length();
        if(len<.025){
          trip.path.shift();
          if(!trip.path.length){
            trip.phase='settle';trip.t=0;trip.origin.copy(g.position);trip.q.copy(g.quaternion);
          }
        }else{
          g.position.addScaledVector(d,Math.min(1,dt*1.34/len));
          g.quaternion.slerp(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(d.x,d.z)),1-Math.exp(-dt*9));
        }
        const moved=Math.hypot(g.position.x-beforeX,g.position.z-beforeZ);
        const turned=2*Math.acos(Math.min(1,Math.abs(g.quaternion.dot(yawBefore))));
        this._poseWalk(dt,moved,false,turned);
        this._updateProps();
        return;
      }
      this.mixer.update(dt);this._swingArms();this._updateProps();
      const rise=trip.phase==='rise';
      const k=T.MathUtils.smoothstep(trip.t+=dt,0,1.26);
      const p=rise?trip.path[0]:trip.end.position;
      const q=rise?this.cabinGroup.getWorldQuaternion(new T.Quaternion()):trip.end.quaternion;
      const pose=rise?trip.source:trip.dest;
      if(pose!=='outside'){
        const walking=this._captureQuats();
        this._restoreBase();
        if(pose==='bed')this._poseBed(this.time);
        else this._poseDesk(this.time);
        for(const [name,q] of walking)this.bones[name].quaternion.slerp(q,rise?k:1-k);
        this._fitArms();
      }
      g.position.lerpVectors(trip.origin,p,k);
      if(pose==='bed')g.position.y+=Math.sin(k*Math.PI)*.23;
      g.quaternion.slerpQuaternions(trip.q,q,k);
      if(k<1)return;
      if(rise){
        // Blend out of the rising/sitting pose into the walk instead of popping.
        trip.phase='walk';
        this.walkFrom=this._captureQuats();
        this.walkStartedAt=this.time;
        this.walkCycle=.25;this.walkLegs=null;this.walkPrevCycle=undefined;
        return;
      }
      this.transit=null;this.atDoor=false;this._stopWalkClip();
      if(trip.dest==='outside')this.enterOutside();
      else{this.enterRoom(trip.dest==='bed');this.departAt=this.time+32}
    }

    enterOutside() {
      this.inside = false;
      this.mode = 'outside';
      this.greeting = false;
      this.poseBlend = null;
      this.walkFrom = null;
      this.walkClipActive = false;
      this.walkLegs = null;
      this.walkCycle = 0;
      this.arriveTurn = null;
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
      this.explore.nextDepartAt = this.time + 35 + Math.random() * 10;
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
      this.walkLegs = null;
      this.walkCycle = 0;
      this.arriveTurn = null;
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
      this._applyStation();
    }

    greet() {
      if (!this.ready || this.inside || this.transit || this.greeting) return false;
      const wave = this.actions.Wave;
      if (!wave) return false;
      this.mixer.stopAllAction();
      this._restoreBase();
      this.walkClipActive = false;
      this.walkFrom = null;
      this.arriveTurn = null;
      this.poseBlend = null;
      wave.reset();
      wave.setLoop(T.LoopOnce, 1);
      wave.clampWhenFinished = true;
      wave.enabled = true;
      wave.setEffectiveTimeScale(1);
      wave.setEffectiveWeight(1);
      wave.play();
      this.resumeFacing=this.group.quaternion.clone();
      if(this.explore.phase==='activity')this.explore.phaseUntil=Math.max(this.explore.phaseUntil+2.35,this.time+9);
      if(this.explore.phase==='home'){
        this.explore.nextDepartAt=Math.max(this.explore.nextDepartAt+2.35,this.time+9);
        this.stageEnd=Math.max(this.stageEnd+2.35,this.time+9);
      }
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

    update(dt, time, viewer, player = null) {
      if(this.chatting&&this.ready)return;
      this.viewer=viewer||null;
      this.player=player||null;
      this.time += dt;
      if (!this.ready) return;
      const indoors=this.inside;
      this.crown.visible=indoors;
      this.hairWind.value=this.time;
      this.looseLocks.forEach((lock,i)=>{
        const wind=this.time*1.65+i*.21;
        lock.rotation.z=.035*Math.sin(wind)+.017*Math.sin(wind*2.2);
        lock.rotation.x=.026*Math.cos(wind+i*.36);
      });
      for(const o of this.gear)o.visible=!indoors;
      if(this.indoorUniform)this.indoorUniform.value=+indoors;
      const trip=this.transit;
      const sitting=trip ? (trip.phase==='rise'&&trip.source==='desk'?1-T.MathUtils.smoothstep(trip.t+dt,0,1.26):
        trip.phase==='settle'&&trip.dest==='desk'?T.MathUtils.smoothstep(trip.t+dt,0,1.26):0)
        : +(this.inside&&this.mode==='desk');
      this.skirtSeat.value=sitting;
      if(this.transit){this._travel(dt);return}
      if(this.mood){
        const phase=(this.time+.27*Math.sin(this.time*1.41))%3.81;
        this.mood.value.set((this.mode==="bed"?.07:0)+Math.exp(-Math.pow((phase-.36)/.074,2)),this.greeting?1:this.mode==='bed'?-.91:this.mode==='desk'?-.55:.34+.23*Math.sin(this.time*1.7));
      }
      if (this.greeting) {
        const remaining=this.greetUntil-this.time;
        if(remaining<.76&&this.resumeFacing){
          this.group.quaternion.slerp(this.resumeFacing,1-Math.exp(-dt*9));
        }else if(viewer){
          const p=this.group.position, yaw=Math.atan2(viewer.x-p.x,viewer.z-p.z);
          this.group.quaternion.slerp(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw),1-Math.exp(-dt*11));
        }
        this.mixer.update(dt);
        // The Wave clip and the paint pose can leave a twist in the arm chain at
        // the easel. Restore the arm bones before applying the custom wave.
        for (const name of ['shoulderR','upper_armR','forearmR','handR','shoulderL','upper_armL','forearmL','handL']) {
          const bone=this.bones[name], rest=this.basePose?.get(name);
          if (bone&&rest) bone.quaternion.copy(rest.q);
        }
        this._swingArms(2.35+this.time-this.greetUntil);
        this._updateProps();
        if (this.time < this.greetUntil) return;
        if(this.resumeFacing)this.group.quaternion.copy(this.resumeFacing);
        this.resumeFacing=null;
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
        // A greeting leaves Lyra facing the viewer. Turn back before reaching.
        this.group.quaternion.slerp(this.stations.outside.quaternion,1-Math.exp(-dt*8));
        this._applyOutsidePose(this.outsideAction);
      }
      if (this.arriveTurn) {
        // Finish the arrival turn at the field spot over a few frames.
        const k = Math.min(1, (this.time - this.arriveTurn.start) / this.arriveTurn.duration);
        const e = k * k * (3 - 2 * k);
        this.group.quaternion.slerpQuaternions(this.arriveTurn.from, this.arriveTurn.to, e);
        if (k >= 1) this.arriveTurn = null;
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

/* Species-scale plant modelling for the 3.0 material palette.
   One generic leaf-card system is shared by tree crowns, shrubs, crops and
   ground flora, so every E-material has its own silhouette, leaf shape, bark,
   flowers or fruit instead of collapsing to a single meadow sprite. */
(function () {
  'use strict';
  const T = window.T;
  if (!T) return;
  const PI = Math.PI;
  const UP = new T.Vector3(0, 1, 0);
  const ZERO = new T.Vector3(0, 0, 0);

  function mulberry32(a) {
    a = a | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rngFor(x, z, salt = 0) {
    const n = Math.imul(Math.round(x * 91.7) + 17, 73856093) ^ Math.imul(Math.round(z * 113.3) + 31, 19349663) ^ Math.imul(salt + 1, 83492791);
    return mulberry32(n >>> 0);
  }
  function between(rng, a, b) { return a + (b - a) * rng(); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  function randomUnit(rng) {
    const z = rng() * 2 - 1, a = rng() * PI * 2, r = Math.sqrt(Math.max(0, 1 - z * z));
    return new T.Vector3(Math.cos(a) * r, z, Math.sin(a) * r);
  }

  // A handful of leaf outlines, all normalised to base y=0, tip y=1, width 1.
  const OVATE = [[0,0],[.20,.10],[.39,.30],[.46,.52],[.36,.75],[.16,.92],[0,1],[-.16,.92],[-.36,.75],[-.46,.52],[-.39,.30],[-.20,.10]];
  const LANCE = [[0,0],[.20,.15],[.34,.38],[.32,.65],[.18,.87],[0,1],[-.18,.87],[-.32,.65],[-.34,.38],[-.20,.15]];
  const DIAMOND = [[0,0],[.50,.47],[.28,.79],[0,1],[-.28,.79],[-.50,.47]];
  const HEART = [[0,.18],[-.22,.03],[-.45,.10],[-.48,.34],[-.38,.58],[-.20,.80],[0,1],[.20,.80],[.38,.58],[.48,.34],[.45,.10],[.22,.03]];
  const NEEDLE = [[0,0],[.45,.25],[.25,.75],[0,1],[-.25,.75],[-.45,.25]];
  const BLADE = [[0,0],[.45,.15],[.40,.55],[.22,.85],[0,1],[-.22,.85],[-.40,.55],[-.45,.15]];
  const PETAL = [[0,0],[.38,.15],[.48,.42],[.36,.75],[.12,.95],[0,1],[-.12,.95],[-.36,.75],[-.48,.42],[-.38,.15]];
  const SERRATE = [[0,0],[.22,.10],[.44,.26],[.36,.42],[.48,.58],[.34,.74],[.20,.88],[0,1],[-.20,.88],[-.34,.74],[-.48,.58],[-.36,.42],[-.44,.26],[-.22,.10]];
  const LEAFLET = [[0,0],[.50,.38],[.38,.72],[0,1],[-.38,.72],[-.50,.38]];

  const geos = {};
  function normalizeLeaf(geo, width = 1, length = 1) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const w = Math.max(1e-4, bb.max.x - bb.min.x);
    const h = Math.max(1e-4, bb.max.y - bb.min.y);
    geo.translate(-(bb.min.x + bb.max.x) * .5, -bb.min.y, 0);
    geo.scale(width / w, length / h, 1);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
  function shapeLeaf(points, key) {
    if (geos[key]) return geos[key];
    const shape = new T.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    const geo = new T.ShapeGeometry(shape, 1);
    geos[key] = normalizeLeaf(geo);
    return geos[key];
  }
  function mergeGeos(parts) {
    const positions = [], normals = [], matrix = new T.Matrix4(), normalMatrix = new T.Matrix3();
    for (const part of parts) {
      const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
      const p = g.getAttribute('position'), n = g.getAttribute('normal');
      normalMatrix.getNormalMatrix(part.matrix);
      for (let i = 0; i < p.count; i++) {
        const v = new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(part.matrix);
        const nv = n ? new T.Vector3().fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize() : new T.Vector3(0, 0, 1);
        positions.push(v.x, v.y, v.z);
        normals.push(nv.x, nv.y, nv.z);
      }
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    return out;
  }
  function part(geometry, x, y, z, rz, sx, sy) {
    const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), rz || 0);
    return { geometry, matrix: new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), q, new T.Vector3(sx || 1, sy || 1, 1)) };
  }
  function compoundLeaf(key, leaflet, parts) {
    if (geos[key]) return geos[key];
    const merged = mergeGeos(parts.map(p => ({ geometry: geos[leaflet], matrix: p })));
    geos[key] = normalizeLeaf(merged);
    return geos[key];
  }
  function curvedBlade(key, segments = 5, bend = .34) {
    if (geos[key]) return geos[key];
    const pos = [], idx = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const half = .5 * Math.pow(1 - t, .58);
      const y = t, z = bend * t * t;
      pos.push(-half, y, z, half, y, z);
      if (i < segments) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geos[key] = normalizeLeaf(geo);
    return geos[key];
  }
  function padGeometry(key) {
    if (geos[key]) return geos[key];
    const shape = new T.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(Math.cos(.18), Math.sin(.18));
    shape.absarc(0, 0, 1, .18, PI * 2 - .18, false);
    shape.lineTo(0, 0);
    const geo = new T.ShapeGeometry(shape, 18);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    geos[key] = geo;
    return geo;
  }
  // Prepare the shared geometry library.
  shapeLeaf(OVATE, 'ovate');
  shapeLeaf(LANCE, 'lanceolate');
  shapeLeaf(DIAMOND, 'diamond');
  shapeLeaf(HEART, 'heart');
  shapeLeaf(NEEDLE, 'needle');
  shapeLeaf(BLADE, 'blade');
  shapeLeaf(PETAL, 'petal');
  shapeLeaf(SERRATE, 'serrate');
  shapeLeaf(LEAFLET, 'leaflet');
  curvedBlade('grass');
  padGeometry('pad');
  {
    const rachis = new T.PlaneGeometry(1, 1);
    const rachisQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0);
    const rachisM = new T.Matrix4().compose(new T.Vector3(0, .5, 0), rachisQ, new T.Vector3(.018, 1, 1));
    const stemLineGeo = new T.PlaneGeometry(1, 1);
    const pinnateParts = [{ geometry: stemLineGeo, matrix: rachisM }];
    for (let j = 0; j < 3; j++) {
      const y = .19 + j * .19;
      const len = .45 - j * .07;
      for (const side of [-1, 1]) {
        const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), side * .92);
        pinnateParts.push({ geometry: geos.leaflet, matrix: new T.Matrix4().compose(new T.Vector3(0, y, 0), q, new T.Vector3(.27, len, 1)) });
      }
    }
    const tipQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0);
    pinnateParts.push({ geometry: geos.leaflet, matrix: new T.Matrix4().compose(new T.Vector3(0, .73, 0), tipQ, new T.Vector3(.23, .26, 1)) });
    const pin = mergeGeos(pinnateParts);
    geos.pinnate = normalizeLeaf(pin);

    const palmateParts = [];
    for (let j = 0; j < 5; j++) {
      const ang = (j - 2) * .52;
      const len = j === 2 ? .98 : .78 - Math.abs(j - 2) * .06;
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -ang);
      palmateParts.push(new T.Matrix4().compose(new T.Vector3(0, .02, 0), q, new T.Vector3(.44, len, 1)));
    }
    // The five leaflets radiate from one base; the fan is normalised like a leaf.
    const pal = mergeGeos(palmateParts.map(m => ({ geometry: geos.leaflet, matrix: m })));
    geos.palmate = normalizeLeaf(pal);

    const trifoliateParts = [];
    for (const [ang, len, wid] of [[-.88, .78, .46],[0, .92, .50],[.88, .78, .46]]) {
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -ang);
      trifoliateParts.push(new T.Matrix4().compose(new T.Vector3(0, .01, 0), q, new T.Vector3(wid, len, 1)));
    }
    const tri = mergeGeos(trifoliateParts.map(m => ({ geometry: geos.leaflet, matrix: m })));
    geos.trifoliate = normalizeLeaf(tri);

    const fernParts = [{ geometry: stemLineGeo, matrix: rachisM }];
    for (let j = 0; j < 10; j++) {
      const y = .08 + j * .088;
      const len = .23 * Math.sin(Math.min(1, (j + 1) / 10 * PI)) + .04;
      for (const side of [-1, 1]) {
        const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), side * 1.17);
        fernParts.push({ geometry: geos.leaflet, matrix: new T.Matrix4().compose(new T.Vector3(0, y, 0), q, new T.Vector3(.30, len, 1)) });
      }
    }
    const fern = mergeGeos(fernParts);
    geos.fern = normalizeLeaf(fern);
  }

  // Solid plant parts.
  geos.bambooNode=new T.CylinderGeometry(1,1,1,12);
  geos.trunk = new T.CylinderGeometry(.70, 1, 1, 8);
  geos.branch = new T.CylinderGeometry(.34, 1, 1, 6);
  geos.stem = new T.CylinderGeometry(.64, 1, 1, 5);
  geos.berry = new T.SphereGeometry(1, 8, 6);
  geos.cone = new T.ConeGeometry(1, 1, 8);
  geos.disc = new T.CircleGeometry(1, 14);
  geos.floret = new T.SphereGeometry(1, 7, 5);
  geos.dome = new T.SphereGeometry(1, 12, 8);

  const materials = {
    leaf: new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide }),
    solid: new T.MeshLambertMaterial({ color: 0xffffff }),
  };
  const tmpQ = new T.Quaternion(), tmpQ2 = new T.Quaternion(), tmpM = new T.Matrix4();
  function leafQuat(tip, normal) {
    const y = tip.clone().normalize();
    let z = normal.clone().sub(y.clone().multiplyScalar(normal.dot(y)));
    if (z.lengthSq() < 1e-7) {
      z = new T.Vector3(1, 0, 0).sub(y.clone().multiplyScalar(y.x));
      if (z.lengthSq() < 1e-7) z = new T.Vector3(0, 0, 1).sub(y.clone().multiplyScalar(y.z));
    }
    z.normalize();
    const x = new T.Vector3().crossVectors(y, z).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  }
  function yQuat(dir) {
    const d = dir.clone().normalize();
    return new T.Quaternion().setFromUnitVectors(UP, d);
  }

  class PlantBuilder {
    constructor(cap = 400000) {
      this.buckets = new Map();
      this.count = 0;
      this.cap = cap;
    }
    _add(geoKey, matKey, matrix, color, cast, receive) {
      if (this.count >= this.cap) return;
      if(this.aquatic)matKey=matKey==='leaf'?'waterLeaf':'waterStem';
      const key = geoKey + '|' + matKey + '|' + (cast ? 1 : 0) + '|' + (receive ? 1 : 0);
      let bucket = this.buckets.get(key);
      if (!bucket) { bucket = { geoKey, matKey, cast, receive, items: [] }; this.buckets.set(key, bucket); }
      bucket.items.push({ matrix, color: color && color.isColor ? color : new T.Color(color) });
      this.count++;
    }
    leaf(geoKey, color, base, tipDir, faceNormal, length, width, opts = {}) {
      if (length <= 0 || width <= 0) return;
      if(!/petal|flower|fruit|seed/i.test(geoKey)){
        width*=geoKey==='needle'?1.22:1.32;
        length*=1.16;
      }
      const q = leafQuat(tipDir, faceNormal);
      tmpM.compose(base, q, new T.Vector3(width, length, length));
      this._add(geoKey, 'leaf', tmpM.clone(), color, opts.cast !== false, opts.receive !== false);
    }
    rod(geoKey, color, a, b, radius, opts = {}) {
      const dir = b.clone().sub(a);
      const len = dir.length();
      if (len < 1e-4) return;
      const q = yQuat(dir);
      tmpM.compose(a.clone().add(b).multiplyScalar(.5), q, new T.Vector3(radius, len, radius));
      this._add(geoKey, opts.mat || 'solid', tmpM.clone(), color, opts.cast !== false, opts.receive !== false);
    }
    solid(geoKey, color, position, scale, quat = null, opts = {}) {
      tmpM.compose(position, quat || tmpQ2.identity(), scale);
      this._add(geoKey, opts.mat || 'solid', tmpM.clone(), color, opts.cast === true, opts.receive !== false);
    }
    ring(geoKey, color, position, radius, height, opts = {}) {
      this.solid(geoKey, color, position, new T.Vector3(radius, height, radius), null, opts);
    }
    // Keep typed instance data for unchanged sites, not thousands of JS matrices.
    pack(){
      const parts=[];
      for(const [key,b] of this.buckets){
        const n=b.items.length,m=new Float32Array(n*16),c=new Float32Array(n*3);
        for(let i=0;i<n;i++){
          b.items[i].matrix.toArray(m,i*16);
          b.items[i].color.toArray(c,i*3);
        }
        parts.push({key,geoKey:b.geoKey,matKey:b.matKey,receive:b.receive,n,m,c});
      }
      return parts;
    }
    append(parts){
      for(const part of parts){
        const n=Math.min(part.n,this.cap-this.count);
        if(n<=0)break;
        let b=this.buckets.get(part.key);
        if(!b){
          b={geoKey:part.geoKey,matKey:part.matKey,receive:part.receive,items:[]};
          this.buckets.set(part.key,b);
        }
        (b.blocks??=[]).push({part,n});
        b.packed=(b.packed||0)+n;
        this.count+=n;
      }
    }
    finalize(root) {
      for (const bucket of this.buckets.values()) {
        const geo = geos[bucket.geoKey] || geos[branchKey(bucket.geoKey)];
        const material = materials[bucket.matKey] || materials.solid;
        const count=bucket.items.length+(bucket.packed||0);
        if (!geo || !count) continue;
        const mesh = new T.InstancedMesh(geo, material, count);
        if(bucket.blocks){
          mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
          let offset=bucket.items.length;
          for(const {part,n} of bucket.blocks){
            mesh.instanceMatrix.array.set(n===part.n?part.m:part.m.subarray(0,n*16),offset*16);
            mesh.instanceColor.array.set(n===part.n?part.c:part.c.subarray(0,n*3),offset*3);
            offset+=n;
          }
        }
        for (let i = 0; i < bucket.items.length; i++) {
          mesh.setMatrixAt(i, bucket.items[i].matrix);
          mesh.setColorAt(i, bucket.items[i].color);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if(bucket.matKey.startsWith('water'))mesh.customDepthMaterial=waveDepth;
        mesh.castShadow = true;
        mesh.receiveShadow = bucket.receive;
        mesh.frustumCulled = false;
        mesh.name = 'plant-detail-' + bucket.geoKey;
        root.add(mesh);
      }
    }
  }
  function branchKey(key) { return key; }

  // Species-specific leaf colours and silhouettes.
  const TREE = {
    1: { name: '香樟', shape: 'round', evergreen: true, height: [6.0, 8.1], width: [3.0, 3.9], clusters: 10, leavesPerCluster: 250, clusterRadius: .22, crownY: .75, spreadX: .42, spreadY: .12, leafKind: 'ovate', leafColors: [0x2e6438, 0x3a7443, 0x468249, 0x578e54], leafLength: [.17, .26], leafWidth: .48, bark: [0x574636, 0x67553f, 0x79664d], flowers: { seasons: ['spring'], kind: 'panicle', colors: [0xe6e9a0, 0xf0edbf], size: .016, clusters: 6, count: 14 }, fruits: { seasons: ['autumn', 'winter'], kind: 'berry', colors: [0x35243e, 0x463252], size: .016, clusters: 6, count: 6 } },
    2: { name: '朴树', shape: 'round', evergreen: false, height: [5.0, 6.8], width: [2.8, 3.5], clusters: 9, leavesPerCluster: 235, clusterRadius: .22, crownY: .74, spreadX: .42, spreadY: .14, leafKind: 'serrate', leafColors: [0x487c3c, 0x578b46, 0x6a9a52, 0x7ea85e], leafLength: [.11, .17], leafWidth: .58, bark: [0x655a4a, 0x756a57, 0x867a63], flowers: { seasons: ['spring'], kind: 'panicle', colors: [0xc8d489, 0xd9dca3], size: .012, clusters: 5, count: 12 }, fruits: { seasons: ['autumn'], kind: 'berry', colors: [0xc87a32, 0xd78e3d], size: .026, clusters: 6, count: 7 } },
    3: { name: '梧桐', shape: 'umbrella', evergreen: false, height: [6.5, 8.5], width: [3.2, 4.2], clusters: 14, leavesPerCluster: 230, clusterRadius: .30, crownY: .82, spreadX: .56, spreadY: .11, leafKind: 'palmate', leafColors: [0x487f41, 0x5b954c, 0x70a858, 0x86b564], leafLength: [.30, .45], leafWidth: .88, bark: [0x5e6c53, 0x738163, 0x889475], flowers: { seasons: ['spring'], kind: 'panicle', colors: [0xcbd778, 0xdfe69d], size: .014, clusters: 6, count: 16 }, fruits: { seasons: ['autumn'], kind: 'seed', colors: [0xc3b477, 0xd4c486], size: .022, clusters: 4, count: 4 } },
    4: { name: '枫杨', shape: 'wide', evergreen: false, height: [5.8, 7.8], width: [3.0, 4.1], clusters: 10, leavesPerCluster: 180, clusterRadius: .21, crownY: .74, spreadX: .48, spreadY: .14, leafKind: 'pinnate', leafColors: [0x477d3d, 0x588f47, 0x6a9d51, 0x7eaa5e], leafLength: [.24, .35], leafWidth: .55, bark: [0x5c5447, 0x6e6554, 0x7f7560], flowers: { seasons: ['spring'], kind: 'catkin', colors: [0xb9c27a, 0xcfd399], size: .015, clusters: 8, count: 4 }, fruits: { seasons: ['summer'], kind: 'panicle', colors: [0x9daf6c, 0xb6c383], size: .020, clusters: 4, count: 5 } },
    5: { name: '垂柳', shape: 'weeping', evergreen: false, height: [5.2, 7.1], width: [3.0, 4.0], clusters: 5, leavesPerCluster: 200, clusterRadius: .20, crownY: .70, spreadX: .30, spreadY: .08, leafKind: 'lanceolate', leafColors: [0x679f48, 0x7fb25a, 0x95c072, 0xadd187], leafLength: [.12, .18], leafWidth: .25, bark: [0x60574a, 0x706654, 0x827661], flowers: { seasons: ['spring'], kind: 'catkin', colors: [0xc4cb86, 0xd4d79e], size: .014, clusters: 6, count: 3 } },
    6: { name: '乌桕', shape: 'round', evergreen: false, height: [5.0, 6.9], width: [2.8, 3.6], clusters: 9, leavesPerCluster: 235, clusterRadius: .22, crownY: .75, spreadX: .42, spreadY: .14, leafKind: 'diamond', leafColors: [0x3c733d, 0x4e8846, 0x639b52, 0x7eae60], leafLength: [.15, .22], leafWidth: .64, bark: [0x5c5245, 0x6e6251, 0x81735e], flowers: { seasons: ['summer'], kind: 'panicle', colors: [0xc8d07e, 0xd8db9a], size: .012, clusters: 4, count: 10 }, fruits: { seasons: ['autumn', 'winter'], kind: 'berry', colors: [0xf2eeda, 0xdcd6bb], size: .021, clusters: 6, count: 7 } },
    7: { name: '泡桐', shape: 'upright', evergreen: false, height: [6.3, 8.5], width: [2.8, 3.7], clusters: 9, leavesPerCluster: 190, clusterRadius: .22, crownY: .76, spreadX: .30, spreadY: .25, leafKind: 'heart', leafColors: [0x3f753c, 0x518943, 0x659b4f, 0x7aaa5c], leafLength: [.29, .42], leafWidth: .82, bark: [0x5a5042, 0x6c604f, 0x7e705b], flowers: { seasons: ['spring'], kind: 'blossom', colors: [0xb9a8d6, 0xc9b5e0, 0xdcc4eb], size: .055, clusters: 6, count: 4 }, fruits: { seasons: ['autumn'], kind: 'capsule', colors: [0x8d7a52, 0xa18b5e], size: .035, clusters: 4, count: 4 } },
    8: { name: '马尾松', shape: 'conifer', evergreen: true, height: [6.2, 8.4], width: [2.6, 3.5], needleKind: 'needle', needleColors: [0x2b5a35, 0x35653e, 0x426f47, 0x4d7a4e], needleLength: [.11, .17], needleWidth: .05, bark: [0x6b4a35, 0x7d583e, 0x8e6746], cones: { seasons: ['autumn', 'winter'], colors: [0x6e4e35, 0x7f5a3e] } },
  };
  const OLD_TREE = { name: '老树', shape: 'old', evergreen: false, height: [5.4, 7.8], width: [3.0, 4.2], clusters: 10, leavesPerCluster: 225, clusterRadius: .24, crownY: .76, spreadX: .44, spreadY: .16, leafKind: 'ovate', leafColors: [0x3b6e3d, 0x4c8047, 0x5e9152, 0x73a05f], leafLength: [.15, .23], leafWidth: .55, bark: [0x473b30, 0x594b3b, 0x6b5946] };
  const SHRUB = {
    10: { name: '女贞', shape: 'upright', evergreen: true, height: [1.6, 2.5], width: [1.25, 1.8], clusters: 5, leavesPerCluster: 70, clusterRadius: .27, leafKind: 'ovate', leafColors: [0x2f5b35, 0x3d6c41, 0x4d7b4b, 0x608b59], leafLength: [.08, .12], leafWidth: .45, bark: [0x5b5444, 0x6c6351], flowers: { seasons: ['summer'], kind: 'panicle', colors: [0xe9edcd, 0xf4f5dd], size: .018, clusters: 5, count: 4 }, fruits: { seasons: ['autumn', 'winter'], kind: 'berry', colors: [0x293348, 0x39435a], size: .022, clusters: 6, count: 6 } },
    11: { name: '海桐', shape: 'round', evergreen: true, height: [1.1, 1.8], width: [1.35, 1.9], clusters: 5, leavesPerCluster: 75, clusterRadius: .30, leafKind: 'ovate', leafColors: [0x2c5639, 0x3a6645, 0x4a7552, 0x5d8460], leafLength: [.09, .14], leafWidth: .44, bark: [0x625746, 0x746653], flowers: { seasons: ['spring'], kind: 'blossom', colors: [0xf3f1d9, 0xfffbed, 0xe4e9c5], size: .040, clusters: 4, count: 2 }, fruits: { seasons: ['autumn'], kind: 'capsule', colors: [0xa08a58, 0xb59d68], size: .026, clusters: 4, count: 5 } },
    12: { name: '火棘', shape: 'spreading', evergreen: true, height: [1.0, 1.8], width: [1.45, 2.05], clusters: 5, leavesPerCluster: 68, clusterRadius: .29, leafKind: 'lanceolate', leafColors: [0x3d6a39, 0x4c7a45, 0x5d8951, 0x6f9960], leafLength: [.065, .105], leafWidth: .36, bark: [0x4f4338, 0x605243], flowers: { seasons: ['spring'], kind: 'panicle', colors: [0xf0eed4, 0xfaefd7], size: .020, clusters: 4, count: 2 }, fruits: { seasons: ['autumn', 'winter'], kind: 'berry', colors: [0xdc562a, 0xef7338, 0xd94324], size: .034, clusters: 7, count: 8 }, thorns: true },
    13: { name: '枸杞', shape: 'arching', evergreen: false, height: [.9, 1.5], width: [1.3, 1.9], clusters: 4, leavesPerCluster: 55, clusterRadius: .28, leafKind: 'lanceolate', leafColors: [0x5b8940, 0x749b51, 0x8bae63, 0xa4bd78], leafLength: [.06, .09], leafWidth: .40, bark: [0x54453a, 0x6c5642], flowers: { seasons: ['summer'], kind: 'blossom', colors: [0xa786c5, 0xb99ada, 0xc9acdf], size: .028, clusters: 4, count: 2 }, fruits: { seasons: ['autumn'], kind: 'berry', colors: [0xd3422d, 0xe35c3a], size: .032, clusters: 6, count: 6 } },
    14: { name: '接骨木', shape: 'large', evergreen: false, height: [1.7, 2.7], width: [1.55, 2.25], clusters: 6, leavesPerCluster: 68, clusterRadius: .28, leafKind: 'pinnate', leafColors: [0x47763b, 0x598c48, 0x6fa058, 0x83af65], leafLength: [.18, .26], leafWidth: .55, bark: [0x5e5144, 0x706250], flowers: { seasons: ['summer'], kind: 'panicle', colors: [0xf0edd2, 0xf8f3df], size: .016, clusters: 7, count: 7 }, fruits: { seasons: ['autumn'], kind: 'berry', colors: [0x8d3a2c, 0xa54832], size: .030, clusters: 6, count: 7 } },
    15: { name: '野蔷薇', shape: 'arch', evergreen: false, height: [1.0, 1.7], width: [1.55, 2.15], clusters: 5, leavesPerCluster: 58, clusterRadius: .28, leafKind: 'pinnate', leafColors: [0x497a3d, 0x5c8f4a, 0x70a059, 0x87b06a], leafLength: [.12, .18], leafWidth: .52, bark: [0x504138, 0x665243], flowers: { seasons: ['spring', 'summer'], kind: 'blossom', colors: [0xf3c9cf, 0xf7d9db, 0xffffff, 0xe8aab7], size: .045, clusters: 5, count: 3 }, fruits: { seasons: ['autumn'], kind: 'hip', colors: [0xb9412d, 0xd15038], size: .032, clusters: 5, count: 4 }, thorns: true },
  };
  const TYPE_DEFAULTS = {
    broadleaf: [1, 2, 3, 4, 5, 6, 7], mixed: [8, 8, 8, 8, 1, 2, 4, 5, 7], shrub: [10, 11, 12, 13, 14, 15],
    bamboo: [9], paddy: [16], dryfarm: [17, 18, 19], grass: [20, 21], flower: [22, 23], reed: [24, 25, 26, 27],
    saltmarsh: [28, 29], aquatic: [30, 31, 32], groundcover: [33, 34], vine: [35, 36], oldtree: [1, 2],
  };
  const CATEGORY = {
    1:'tree',2:'tree',3:'tree',4:'tree',5:'tree',6:'tree',7:'tree',8:'tree',9:'bamboo',10:'shrub',11:'shrub',12:'shrub',13:'shrub',14:'shrub',15:'shrub',
    16:'paddy',17:'dryfarm',18:'dryfarm',19:'dryfarm',20:'grass',21:'grass',22:'flower',23:'flower',24:'reed',25:'reed',26:'reed',27:'reed',
    28:'saltmarsh',29:'saltmarsh',30:'aquatic',31:'aquatic',32:'aquatic',33:'groundcover',34:'groundcover',35:'vine',36:'vine',
    100:'grass',
  };
  const GROUND_TYPES = new Set(['bamboo','paddy','dryfarm','grass','flower','reed','saltmarsh','aquatic','groundcover','vine']);
  // Unassigned grass cells are mostly a short meadow. Tall white plume grass
  // and foxtail stand only in occasional coherent patches, rather than covering
  // the whole island. 100 is an internal code for that short meadow cover.
  const MEADOW = 100;
  function tallGrassPatch(x, z) {
    const broad = Math.sin(x * .31 + Math.sin(z * .27) * 1.35) * .62
      + Math.cos(z * .23 - x * .11) * .38;
    return broad > .54;
  }
  function defaultSpeciesForType(type, x, y) {
    if (type === 'grass') {
      if (!tallGrassPatch(x, y)) return MEADOW;
      return Math.sin((x + 5) * .19 - (y + 2) * .16) > 0 ? 20 : 21;
    }
    const list = TYPE_DEFAULTS[type];
    if (!list) return 0;
    const qx = Math.floor(x / 3), qy = Math.floor(y / 3);
    const h = Math.abs(Math.sin(qx * 12.9898 + qy * 78.233 + type.length * 1.37));
    const idx = Math.abs((Math.imul(qx, 7) + Math.imul(qy, 11) + Math.floor(h * list.length)) % list.length);
    return list[idx];
  }
  function categoryForCode(code) { return CATEGORY[code] || ''; }
  function makeContext(climate = {}) {
    const tint = new T.Color(climate.leaves || '#7f9d56');
    const white = new T.Color(0xf4f6f0);
    return { climate, season: climate.season || 'spring', tint, white, tintStrength: Number(climate.strength) || .5, ice: Number(climate.ice) || 0 };
  }
  function leafColor(hex, ctx, rng, evergreen = false) {
    const c = new T.Color(hex);
    if (c.g > c.r * .95) {
      const strength = ctx.tintStrength * (evergreen ? .27 : .55);
      c.lerp(ctx.tint, strength);
      if (ctx.ice > .25 && rng() < .34) c.lerp(ctx.white, .78);
    }
    c.offsetHSL((rng() - .5) * .018, (rng() - .5) * .045, (rng() - .5) * .085);
    return c;
  }
  function productColor(hex) { return new T.Color(hex); }

  function crownClusters(base, h, width, cfg, rng, shape) {
    const C = base.clone().add(new T.Vector3(0, h * cfg.crownY, 0));
    const sx = width * cfg.spreadX, sy = h * cfg.spreadY;
    const out = [];
    for (let i = 0; i < cfg.clusters; i++) {
      let p;
      if (shape === 'umbrella') {
        const a = rng() * PI * 2, r = Math.sqrt(rng()) * .96;
        p = new T.Vector3(C.x + Math.cos(a) * r * sx, C.y + (rng() - .5) * sy * .65, C.z + Math.sin(a) * r * sx);
      } else if (shape === 'upright') {
        const a = rng() * PI * 2, r = Math.sqrt(rng()) * .78;
        p = new T.Vector3(C.x + Math.cos(a) * r * sx, C.y + (rng() * 2 - 1) * sy, C.z + Math.sin(a) * r * sx);
      } else if (shape === 'wide') {
        const u = randomUnit(rng), rr = .35 + .65 * Math.cbrt(rng());
        p = new T.Vector3(C.x + u.x * sx * rr, C.y + u.y * sy * rr * .86, C.z + u.z * sx * rr);
      } else {
        const u = randomUnit(rng), rr = .35 + .65 * Math.cbrt(rng());
        p = new T.Vector3(C.x + u.x * sx * rr, C.y + u.y * sy * rr, C.z + u.z * sx * rr);
      }
      out.push({ x: p.x, y: p.y, z: p.z, r: width * cfg.clusterRadius * (.76 + .5 * rng()) });
    }
    return out;
  }

  function addLeafCluster(builder, center, radius, count, cfg, rng, ctx, opts = {}) {
    for (let i = 0; i < count; i++) {
      const dir = randomUnit(rng);
      const dist = radius * (.26 + .74 * Math.cbrt(rng()));
      const pos = new T.Vector3(center.x + dir.x * dist, center.y + dir.y * dist, center.z + dir.z * dist);
      if(opts.bark!=null){
        // Distribute blades along radiating shoots instead of inside empty space.
        const shoots=Math.max(4,Math.ceil(count/8)),slot=i%shoots;
        const a=slot*2.39996+center.x,y=1-2*(slot+.5)/shoots,horizontal=Math.sqrt(1-y*y);
        dir.set(horizontal*Math.cos(a),y,horizontal*Math.sin(a));
        const origin=new T.Vector3(center.x,center.y,center.z);
        const length=radius*.92;
        if(i<shoots)builder.rod('branch',opts.bark,origin,origin.clone().addScaledVector(dir,length),.011,{cast:false});
        pos.copy(origin).addScaledVector(dir,length*(.98-.82*Math.floor(i/shoots)/Math.ceil(count/shoots)));
      }
      const face = dir.clone().addScaledVector(randomUnit(rng), .35).addScaledVector(UP, .10).normalize();
      let tip = UP.clone().addScaledVector(randomUnit(rng), .72);
      tip.addScaledVector(dir, -tip.dot(dir));
      if (tip.lengthSq() < .02) tip.crossVectors(dir, new T.Vector3(1, 0, 0));
      tip.normalize();
      const len = between(rng, cfg.leafLength[0], cfg.leafLength[1]);
      const wid = len * cfg.leafWidth;
      const color = leafColor(pick(rng, cfg.leafColors), ctx, rng, cfg.evergreen);
      const scale=ctx.season==='summer'?1.25:!cfg.evergreen&&ctx.season==='spring'?.56:1;
      if(cfg.evergreen && !ctx.ice)color.lerp(new T.Color(ctx.season==='winter'||ctx.climate.preset==='spring'?0x596453:0x245033),.68);
      if(!cfg.evergreen && ctx.season==='autumn'){
        color.lerp(new T.Color(ctx.climate.fall?0x96632c:0xe7ad36),.81);
        if(ctx.climate.fall)tip.y=-Math.abs(tip.y);
      }
      builder.leaf(cfg.leafKind, color, pos, tip, face, len*scale, wid*scale, { cast: opts.cast !== false });
    }
  }

  function pointOnPath(points, t) {
    const scaled = Math.max(0, Math.min(1, t)) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(scaled));
    return points[i].clone().lerp(points[i + 1], scaled - i);
  }

  function addTrunk(builder, base, h, trunkH, radius, bark, rng) {
    const leanX = (rng() - .5) * h * .055, leanZ = (rng() - .5) * h * .055;
    const points = [
      new T.Vector3(base.x, base.y - .14, base.z),
      new T.Vector3(base.x + leanX * .30, base.y + trunkH * .35, base.z + leanZ * .26),
      new T.Vector3(base.x + leanX * .66, base.y + trunkH * .70, base.z + leanZ * .54),
      new T.Vector3(base.x + leanX, base.y + trunkH, base.z + leanZ * .82),
    ];
    const radii = [radius, radius * .78, radius * .55, radius * .32];
    for (let i = 0; i < 3; i++) builder.rod('trunk', bark, points[i], points[i + 1], radii[i], { cast: true });
    return points;
  }

  function addBlossomHead(builder, pos, normal, petalCount, petalColors, petalLen, petalWidth, centerColor, rng, opts = {}) {
    const n = normal.clone().normalize();
    const ref = Math.abs(n.y) < .9 ? UP : new T.Vector3(1, 0, 0);
    const u = new T.Vector3().crossVectors(n, ref).normalize();
    const v = new T.Vector3().crossVectors(n, u).normalize();
    for (let i = 0; i < petalCount; i++) {
      const a = i / petalCount * PI * 2 + rng() * .2;
      const inward = new T.Vector3().copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      const tip = inward.clone().multiplyScalar(.92).addScaledVector(n, .34);
      const color = productColor(pick(rng, petalColors));
      builder.leaf('petal', color, pos, tip, n, petalLen, petalWidth, { cast: false });
    }
    builder.solid('berry', productColor(centerColor), pos.clone().addScaledVector(n, .015), new T.Vector3(petalLen * .18, petalLen * .18, petalLen * .18), null, { cast: false });
  }

  function productSites(clusters, count, rng, spread = .88) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const c = clusters[Math.floor(rng() * clusters.length)];
      const dir = randomUnit(rng);
      out.push({ x: c.x + dir.x * c.r * spread, y: c.y + dir.y * c.r * spread, z: c.z + dir.z * c.r * spread, dir });
    }
    return out;
  }

  function addFlowerProduct(builder, cfg, flower, clusters, rng, ctx) {
    const sites = productSites(clusters, flower.clusters || 4, rng, .88);
    for (const site of sites) {
      const center = new T.Vector3(site.x, site.y, site.z);
      if (flower.kind === 'blossom') {
        for (let j = 0; j < (flower.count || 3); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .18, (rng() - .5) * .12, (rng() - .5) * .18));
          const normal = site.dir.clone().add(new T.Vector3((rng() - .5) * .5, .35, (rng() - .5) * .5)).normalize();
          addBlossomHead(builder, pos, normal, 5, flower.colors, flower.size, flower.size * .60, 0xe4c25c, rng);
        }
      } else if (flower.kind === 'panicle') {
        for (let j = 0; j < (flower.count || 10); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .24, (rng() - .5) * .18, (rng() - .5) * .24));
          builder.solid('berry', productColor(pick(rng, flower.colors)), pos, new T.Vector3(flower.size, flower.size * .75, flower.size), null, { cast: false });
        }
      } else if (flower.kind === 'catkin') {
        for (let j = 0; j < (flower.count || 3); j++) {
          const start = center.clone().add(new T.Vector3((rng() - .5) * .22, 0, (rng() - .5) * .22));
          const len = .22 + rng() * .20;
          const end = start.clone().add(new T.Vector3((rng() - .5) * .10, -len, (rng() - .5) * .10));
          builder.rod('stem', productColor(pick(rng, flower.colors)), start, end, .004, { cast: false });
          for (let k = 1; k <= 5; k++) {
            const p = start.clone().lerp(end, k / 6);
            builder.solid('berry', productColor(pick(rng, flower.colors)), p, new T.Vector3(flower.size, flower.size * 1.55, flower.size), null, { cast: false });
          }
        }
      } else {
        for (let j = 0; j < (flower.count || 10); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .22, (rng() - .5) * .16, (rng() - .5) * .22));
          builder.solid('berry', productColor(pick(rng, flower.colors)), pos, new T.Vector3(flower.size, flower.size, flower.size), null, { cast: false });
        }
      }
    }
  }

  function addFruitProduct(builder, cfg, fruit, clusters, rng, ctx) {
    const sites = productSites(clusters, fruit.clusters || 5, rng, .90);
    for (const site of sites) {
      const center = new T.Vector3(site.x, site.y, site.z);
      if (fruit.kind === 'cone') {
        for (let j = 0; j < (fruit.count || 3); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .22, -.08 - rng() * .16, (rng() - .5) * .22));
          const q = yQuat(new T.Vector3((rng() - .5) * .3, -1, (rng() - .5) * .3));
          const s = fruit.size || .08;
          builder.solid('cone', productColor(pick(rng, fruit.colors)), pos, new T.Vector3(s * .65, s * 2.2, s * .65), q, { cast: false });
        }
      } else if (fruit.kind === 'catkin') {
        for (let j = 0; j < (fruit.count || 3); j++) {
          const start = center.clone().add(new T.Vector3((rng() - .5) * .18, 0, (rng() - .5) * .18));
          const end = start.clone().add(new T.Vector3((rng() - .5) * .10, -.25 - rng() * .22, (rng() - .5) * .10));
          for (let k = 1; k <= 5; k++) {
            const p = start.clone().lerp(end, k / 6);
            builder.solid('berry', productColor(pick(rng, fruit.colors)), p, new T.Vector3(fruit.size, fruit.size * 1.55, fruit.size), null, { cast: false });
          }
        }
      } else if (fruit.kind === 'capsule') {
        for (let j = 0; j < (fruit.count || 4); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .22, (rng() - .5) * .18, (rng() - .5) * .22));
          builder.solid('berry', productColor(pick(rng, fruit.colors)), pos, new T.Vector3(fruit.size, fruit.size * 1.2, fruit.size), null, { cast: false });
          builder.solid('cone', productColor(0x7f6842), pos.clone().add(new T.Vector3(0, fruit.size * 1.05, 0)), new T.Vector3(fruit.size * .34, fruit.size * .55, fruit.size * .34), null, { cast: false });
        }
      } else if (fruit.kind === 'hip') {
        for (let j = 0; j < (fruit.count || 4); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .24, (rng() - .5) * .16, (rng() - .5) * .24));
          builder.solid('berry', productColor(pick(rng, fruit.colors)), pos, new T.Vector3(fruit.size, fruit.size * 1.25, fruit.size), null, { cast: false });
        }
      } else if (fruit.kind === 'seed') {
        for (let j = 0; j < (fruit.count || 5); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .20, (rng() - .5) * .15, (rng() - .5) * .20));
          builder.solid('berry', productColor(pick(rng, fruit.colors)), pos, new T.Vector3(fruit.size, fruit.size, fruit.size), null, { cast: false });
        }
      } else {
        for (let j = 0; j < (fruit.count || 5); j++) {
          const pos = center.clone().add(new T.Vector3((rng() - .5) * .24, (rng() - .5) * .18, (rng() - .5) * .24));
          builder.solid('berry', productColor(pick(rng, fruit.colors)), pos, new T.Vector3(fruit.size, fruit.size, fruit.size), null, { cast: false });
        }
      }
    }
  }

  function addProducts(builder, cfg, clusters, rng, ctx) {
    if (!cfg) return;
    if (cfg.flowers && cfg.flowers.seasons.includes(ctx.season)) addFlowerProduct(builder, cfg, cfg.flowers, clusters, rng, ctx);
    if (cfg.fruits && cfg.fruits.seasons.includes(ctx.season)) addFruitProduct(builder, cfg, cfg.fruits, clusters, rng, ctx);
  }

  function addWeepingStrands(builder, base, h, width, cfg, rng, ctx) {
    const count = 15 + Math.floor(rng() * 7);
    for (let i = 0; i < count; i++) {
      const a = rng() * PI * 2;
      const r0 = width * (.08 + rng() * .32);
      const topY = base.y + h * (.62 + rng() * .12);
      const start = new T.Vector3(base.x + Math.cos(a) * r0, topY, base.z + Math.sin(a) * r0);
      const out = width * (.08 + rng() * .24);
      const len = h * (.18 + rng() * .22);
      const p1 = new T.Vector3(start.x + Math.cos(a) * out * .46, topY - len * .18, start.z + Math.sin(a) * out * .46);
      const p2 = new T.Vector3(start.x + Math.cos(a) * out, topY - len, start.z + Math.sin(a) * out);
      builder.rod('branch', pick(rng, cfg.bark), start, p1, .009, { cast: true });
      builder.rod('branch', pick(rng, cfg.bark), p1, p2, .006, { cast: true });
      const leaves = 8 + Math.floor(rng() * 5);
      for (let j = 0; j < leaves; j++) {
        const t = (j + .5) / leaves;
        const u = 1 - t;
        const center = new T.Vector3(
          u * u * start.x + 2 * u * t * p1.x + t * t * p2.x,
          u * u * start.y + 2 * u * t * p1.y + t * t * p2.y,
          u * u * start.z + 2 * u * t * p1.z + t * t * p2.z
        ).add(new T.Vector3((rng() - .5) * .16, 0, (rng() - .5) * .16));
        const face = new T.Vector3(Math.cos(a), .06, Math.sin(a)).addScaledVector(randomUnit(rng), .35).normalize();
        const tip = new T.Vector3(Math.cos(a) * .16, -1, Math.sin(a) * .16).addScaledVector(randomUnit(rng), .28).normalize();
        const lenLeaf = between(rng, cfg.leafLength[0], cfg.leafLength[1]);
        builder.leaf(cfg.leafKind, leafColor(pick(rng, cfg.leafColors), ctx, rng, false), center, tip, face, lenLeaf, lenLeaf * cfg.leafWidth, { cast: true });
      }
    }
  }

  function addOldTreeDetails(builder, base, h, cfg, rng, points) {
    // A raised, uneven wound lip around a recessed dark heartwood centre.
    const radius=h*.046;
    for(const side of [1,-1]){
      const middle=pointOnPath(points,side===1?.21:.36);
      const r=radius*(side===1?1:.79);
      const front=middle.clone().add(new T.Vector3(0,0,side*r*.80));
      for(const [depth,w,l,tone] of [[.01,.79,1.36,0x52301b],[.14,.67,1.19,0x31190f],[.19,.53,1.02,0x120c09]]){
        builder.solid('berry',tone,front.clone().add(new T.Vector3(0,0,side*r*depth)),new T.Vector3(w*r,l*r,.16*r));
      }
      const lip=a=>front.clone().add(new T.Vector3(r*.67*Math.cos(a)*(1+.075*Math.sin(a*3)),r*1.21*Math.sin(a),side*r*(.32+.09*Math.sin(a*5))));
      for(let i=0;i<24;i++){
        const a=i*PI/12;
        builder.rod('trunk',i<12?0x734323:0xa06a39,lip(a),lip(a+PI/12),r*.19);
      }
    }
    const angle = rng() * PI * 2;
    // Flared roots with understory leaves at the edge of the bole.
    for(let i=0;i<7;i++){
      const a=angle+i*PI*2/7,dx=Math.cos(a),dz=Math.sin(a);
      const root=base.clone().add(new T.Vector3(dx*.52,.032,dz*.52));
      builder.rod('branch',productColor(0x57412d),pointOnPath(points,.10),root,.066);
      builder.rod('branch',productColor(0x493925),root,base.clone().add(new T.Vector3(dx*.81,-.024,dz*.81)),.032);
    }
    for (let i = 0; i < 86; i++) {
      const a = rng() * PI * 2, r = .29 + rng() * .52;
      const p = new T.Vector3(base.x + Math.cos(a) * r, base.y + .03 + rng() * .08, base.z + Math.sin(a) * r);
      builder.leaf('ovate', productColor(pick(rng, [0x4f6f3d, 0x5d7f47, 0x6b8d52])), p, new T.Vector3((rng() - .5) * .5, .8, (rng() - .5) * .5), new T.Vector3((rng() - .5) * .8, .3, (rng() - .5) * .8), .14+rng()*.18, .078, { cast: false });
    }
  }

  function addTree(builder, site, ctx) {
    const cfg = site.old ? OLD_TREE : TREE[site.code];
    if (!cfg) return;
    const rng = site.seed ? mulberry32(site.seed) : rngFor(site.x, site.z, site.code || 0);
    const base = new T.Vector3(site.x, site.y, site.z);
    const h = between(rng, cfg.height[0], cfg.height[1]);
    const width = between(rng, cfg.width[0], cfg.width[1]);
    const wet=ctx.climate.fall===1;
    const bark = wet?(ctx.season==='spring'?0x354748:0x433932):pick(rng, cfg.bark);
    if (cfg.shape === 'conifer') { addConifer(builder, base, h, width, cfg, rng, ctx, site); return; }
    const trunkH = cfg.shape === 'umbrella' ? h * .82 : cfg.shape === 'weeping' ? h * .72 : cfg.shape === 'old' ? h * .55 : h * .70;
    const radius = h * (cfg.shape === 'old' ? .046 : .034);
    const points = addTrunk(builder, base, h, trunkH, radius, bark, rng);
    const shape = cfg.shape === 'weeping' ? 'umbrella' : cfg.shape;
    const clusters = crownClusters(base, h, width, cfg, rng, shape);
    for (const [clusterIndex, c] of clusters.entries()) {
      const t = .32 + rng() * .43;
      const start = pointOnPath(points, t);
      const end = new T.Vector3(c.x, c.y, c.z);
      builder.rod('branch', pick(rng, cfg.bark), start, end, h * (.006 + rng() * .0035), { cast: true });
      // Expose a few real branch points for perching birds. These are on the
      // tree's own branches; the world uses them instead of inventing a twig
      // for each bird.
      if (site.perches) {
        const u = .48 + .24 * (.5 + .5 * Math.sin(site.x * 1.7 + site.z * .83 + clusterIndex * 2.1));
        const p = start.clone().lerp(end, u);
        p.y += Math.max(.022, h * .004);
        const dx = end.x - start.x, dz = end.z - start.z;
        site.perches.push({ shelter: start.clone().lerp(end,.84), x: p.x, y: p.y, z: p.z, dx, dz, code: site.code || 0, treeX: site.x, treeZ: site.z });
      }
      if(ctx.ice){
        const lift=new T.Vector3(0,h*.008,0);
        builder.rod('branch',ctx.white,start.clone().add(lift),end.clone().add(lift),h*.004,{cast:false});
      }
      if(!cfg.evergreen && (ctx.season==='winter'||ctx.climate.preset==='spring')){
        for(const side of [-1,1]){
          const tip=end.clone().add(new T.Vector3(side*c.r*.42,c.r*.63,Math.sin(clusterIndex)*c.r*.3));
          builder.rod('branch',bark,end,tip,h*.004,{cast:true});
          if(ctx.season==='spring')builder.solid('berry',new T.Color(0xbbcf64),tip,new T.Vector3(.042,.084,.042),null,{cast:false});
        }
        if(ctx.season==='winter')continue;
      }
      const density=cfg.evergreen?1:ctx.season==='spring'?.34:ctx.climate.preset==='autumnRain'?.43:1;
      addLeafCluster(builder,c,c.r,Math.ceil(cfg.leavesPerCluster*density*1.28),cfg,rng,ctx,{bark});
    }
    if (ctx.season!=='winter' && cfg.shape === 'weeping') addWeepingStrands(builder, base, h, width, cfg, rng, ctx);
    if (cfg.shape === 'old') addOldTreeDetails(builder, base, h, cfg, rng, points);
    if(ctx.season!=='winter') addProducts(builder, cfg, clusters, rng, ctx);
  }

  function addNeedleCluster(builder, center, cfg, rng, ctx, count = 14, spread = .13) {
    for (let i = 0; i < count; i++) {
      const dir = randomUnit(rng);
      const base = new T.Vector3(center.x + dir.x * spread * rng(), center.y + dir.y * spread * rng(), center.z + dir.z * spread * rng());
      base.lerp(center,.94);
      let tip = dir.clone().addScaledVector(UP, .35 + rng() * .35);
      const face = new T.Vector3(-dir.z, .3, dir.x).addScaledVector(randomUnit(rng), .35);
      const len = between(rng, cfg.needleLength[0], cfg.needleLength[1]);
      builder.leaf('needle', leafColor(pick(rng, cfg.needleColors), ctx, rng, true), base, tip, face, len*1.64, len * cfg.needleWidth*2.45, { cast: true });
    }
  }

  function addConifer(builder, base, h, width, cfg, rng, ctx, site) {
    const trunkH = h * .97;
    const points = addTrunk(builder, base, h, trunkH, h * .027, pick(rng, cfg.bark), rng);
    const tiers = 9;
    for (let k = 0; k < tiers; k++) {
      const t = .24 + k * (.72 / (tiers - 1));
      const count = 6 - Math.floor(k * .42)+(rng()<.4?1:0);
      const spread = width * .47 * (1 - Math.max(0, (t - .28)) * .92);
      for (let j = 0; j < count; j++) {
        const a = k * 2.4 + j * PI * 2 / count + (rng() - .5) * .75;
        const start = pointOnPath(points, Math.min(.993,t+(rng()-.5)*.105));
        const len = spread * (.68 + rng() * .55);
        const end = start.clone().add(new T.Vector3(Math.cos(a) * len, len * (.28*t-.11) + (rng() - .5) * .39, Math.sin(a) * len));
        builder.rod('branch', pick(rng, cfg.bark), start, end, h * .0075, { cast: true });
        if (site.perches) {
          const p = start.clone().lerp(end, .58);
          p.y += Math.max(.020, h * .005);
          site.perches.push({ shelter: start.clone().lerp(end,.84), x: p.x, y: p.y, z: p.z, dx: end.x - start.x, dz: end.z - start.z, code: site.code || 0, treeX: site.x, treeZ: site.z });
        }
        for (const s of [.24,.4,.57,.72,.86,.99]) {
          const c = start.clone().lerp(end, s);
          const side=s===.24||s===.57||s===.86?1:-1;
          const tip=c.clone().add(new T.Vector3(Math.cos(a+side*.9)*.21,.12+rng()*.1,Math.sin(a+side*.9)*.21));
          builder.rod('branch',pick(rng,cfg.bark),c,tip,h*.0026);
          addNeedleCluster(builder,c,cfg,rng,ctx,21,.095);
          addNeedleCluster(builder,tip,cfg,rng,ctx,35,.115);
        }
      }
    }
    addNeedleCluster(builder, new T.Vector3(base.x, base.y + trunkH, base.z), cfg, rng, ctx, 125, .21);
    if (cfg.cones && cfg.cones.seasons.includes(ctx.season)) {
      for (let k = 0; k < 5; k++) {
        const t = .52 + rng() * .35;
        const p = pointOnPath(points, t).add(new T.Vector3((rng() - .5) * width * .5, -.12, (rng() - .5) * width * .5));
        const s = .045 + rng() * .025;
        builder.solid('cone', productColor(pick(rng, cfg.cones.colors)), p, new T.Vector3(s * .7, s * 2.1, s * .7), yQuat(new T.Vector3((rng() - .5) * .5, -1, (rng() - .5) * .5)), { cast: false });
      }
    }
  }

  function addShrub(builder, site, ctx) {
    const cfg = SHRUB[site.code];
    if (!cfg) return;
    const rng = site.seed ? mulberry32(site.seed) : rngFor(site.x, site.z, site.code || 0);
    const base = new T.Vector3(site.x, site.y, site.z);
    const scale = Math.max(.55, Math.min(1.25, Number(site.scale) || 1));
    const h = between(rng, cfg.height[0], cfg.height[1]) * scale;
    const width = between(rng, cfg.width[0], cfg.width[1]) * scale;
    site.shelterRadius = width*.38;
    const stemCount = ({ upright: 4, round: 4, spreading: 5, arching: 4, large: 5, arch: 4 })[cfg.shape] || 4;
    const clusters = [];
    for (let k = 0; k < stemCount; k++) {
      const a = k * PI * 2 / stemCount + (rng() - .5) * .7;
      let reach, top;
      if (cfg.shape === 'upright') { reach = width * (.12 + rng() * .16); top = h * (.68 + rng() * .25); }
      else if (cfg.shape === 'round') { reach = width * (.20 + rng() * .18); top = h * (.58 + rng() * .27); }
      else if (cfg.shape === 'spreading') { reach = width * (.27 + rng() * .22); top = h * (.48 + rng() * .22); }
      else if (cfg.shape === 'arching') { reach = width * (.26 + rng() * .25); top = h * (.42 + rng() * .25); }
      else if (cfg.shape === 'large') { reach = width * (.20 + rng() * .26); top = h * (.55 + rng() * .27); }
      else { reach = width * (.30 + rng() * .22); top = h * (.40 + rng() * .25); }
      const start = new T.Vector3(base.x + (rng() - .5) * .10 * scale, base.y, base.z + (rng() - .5) * .10 * scale);
      const mid = new T.Vector3(base.x + Math.cos(a) * reach * .58, base.y + top * .60, base.z + Math.sin(a) * reach * .58);
      const end = new T.Vector3(base.x + Math.cos(a) * reach, base.y + top, base.z + Math.sin(a) * reach);
      const stemColor = pick(rng, cfg.bark);
      builder.rod('stem', stemColor, start, mid, h * .022, { cast: true });
      builder.rod('stem', stemColor, mid, end, h * .014, { cast: true });
      const c = { x: end.x, y: end.y + .05, z: end.z, r: width * cfg.clusterRadius * (.8 + .4 * rng()) };
      clusters.push(c);
      addLeafCluster(builder, c, c.r, cfg.leavesPerCluster, cfg, rng, ctx);
      if (cfg.shape === 'arching' || cfg.shape === 'arch' || cfg.shape === 'spreading') {
        const side = new T.Vector3(Math.cos(a) * reach * .55, .25, Math.sin(a) * reach * .55);
        const tip = end.clone().add(side);
        builder.rod('stem', stemColor, end, tip, h * .008, { cast: true });
        const sc = { x: tip.x, y: tip.y + .05, z: tip.z, r: width * cfg.clusterRadius * .72 };
        clusters.push(sc);
        addLeafCluster(builder, sc, sc.r, Math.round(cfg.leavesPerCluster * .45), cfg, rng, ctx);
      }
    }
    if (clusters.length) {
      const top = { x: base.x + (rng() - .5) * width * .15, y: base.y + h * (.72 + rng() * .14), z: base.z + (rng() - .5) * width * .15, r: width * cfg.clusterRadius * .9 };
      clusters.push(top);
      addLeafCluster(builder, top, top.r, Math.round(cfg.leavesPerCluster * .65), cfg, rng, ctx);
    }
    if (cfg.thorns) {
      for (let i = 0; i < 8; i++) {
        const c = clusters[i % clusters.length];
        const dir = randomUnit(rng);
        const p = new T.Vector3(c.x, c.y - rng() * .35, c.z);
        builder.rod('branch', productColor(0x7d4a2e), p, p.clone().addScaledVector(dir, .18 + rng() * .12), .010, { cast: false });
      }
    }
    addProducts(builder, cfg, clusters, rng, ctx);
  }

  function addBlade(builder, base, height, width, angle, lean, colors, rng, ctx, opts = {}) {
    const tip = new T.Vector3(base.x + Math.cos(angle) * lean * height, base.y + height, base.z + Math.sin(angle) * lean * height);
    const dir = tip.clone().sub(base).normalize();
    const face = new T.Vector3(Math.cos(angle), .15, Math.sin(angle)).addScaledVector(randomUnit(rng), .35);
    const color = leafColor(pick(rng, colors), ctx, rng, opts.evergreen !== false);
    builder.leaf(opts.geo || 'grass', color, base, dir, face, height, width, { cast: !!opts.cast });
  }

  function addStemRod(builder, base, top, radius, colors, rng, ctx, opts = {}) {
    const color = leafColor(pick(rng, colors), ctx, rng, opts.evergreen !== false);
    builder.rod(opts.geo || 'stem', color, base, top, radius, { cast: !!opts.cast });
  }

  function addGrainSpray(builder, origin, direction, length, count, grainColors, grainSize, rng) {
    const end = origin.clone().addScaledVector(direction, length);
    builder.rod('stem', productColor(0x8a9652), origin, end, .004, { cast: false });
    for (let i = 0; i < count; i++) {
      const t = .14 + .86 * (i / Math.max(1, count - 1));
      const p = origin.clone().lerp(end, t).add(new T.Vector3((rng() - .5) * .07, (rng() - .5) * .04, (rng() - .5) * .07));
      builder.solid('berry', productColor(pick(rng, grainColors)), p, new T.Vector3(grainSize, grainSize * 1.45, grainSize), null, { cast: false });
    }
  }

  function addBlossomStem(builder, base, height, lean, colors, petalColors, petalCount, petalLen, centerColor, rng, ctx, opts = {}) {
    const top = new T.Vector3(base.x + Math.cos(lean) * height * .18, base.y + height, base.z + Math.sin(lean) * height * .18);
    addStemRod(builder, base, top, opts.radius || .006, colors, rng, ctx);
    const normal = new T.Vector3(Math.cos(lean) * .28, 1, Math.sin(lean) * .28);
    addBlossomHead(builder, top, normal, petalCount, petalColors, petalLen, opts.petalWidth || petalLen * .48, centerColor, rng, opts);
    return top;
  }

  function addGrassCell(builder, x, y, z, code, rng, ctx) {
    if(ctx.season==='autumn' && rng()<(ctx.climate.fall?.58:.13)){
      builder.leaf('petal',new T.Color(rng()<.5?0xb67428:0x794727),new T.Vector3(x,y+.021,z),new T.Vector3(Math.cos(x),0,Math.sin(x)),UP,.23,.17,{cast:false});
    }
    if (code === MEADOW) {
      const blades = 8 + Math.floor(rng() * 4);
      const colors = [0x6f954f, 0x7fa35b, 0x8eae66, 0x9fba72, 0x73984e];
      for (let i = 0; i < blades; i++) {
        const a = rng() * PI * 2;
        const base = new T.Vector3(x + (rng() - .5) * .58, y, z + (rng() - .5) * .58);
        const summer=ctx.season==='summer',winter=ctx.season==='winter';
        const h=(.07+rng()*.13)*(summer?1.4:winter?.47:1);
        const color=new T.Color(ctx.climate.preset==='spring'&&i%2?0xbea468:ctx.climate.grass);
        color.multiplyScalar(.73+rng()*.56);
        if(ctx.ice && i%3===0)color.copy(ctx.white);
        addBlade(builder,base,h,summer?.022:.012,a,winter?.94:.34,[color],rng,ctx,{evergreen:true});
        if(ctx.climate.fall===1 && i===0)builder.solid('berry',new T.Color(0xcce8ed),base.clone().add(new T.Vector3(.34*h*Math.cos(a),h,.34*h*Math.sin(a))),new T.Vector3(.014,.014,.014),null,{cast:false});
      }
      return;
    }
    const white = code === 20;
    const blades = white ? 6 + Math.floor(rng() * 3) : 5 + Math.floor(rng() * 3);
    const colors = white ? [0x7f9852, 0x91a55f, 0xa6b56d, 0xb8c17f] : [0x618b44, 0x769d51, 0x8caf62, 0xa2bd73];
    for (let i = 0; i < blades; i++) {
      const a = rng() * PI * 2;
      const base = new T.Vector3(x + (rng() - .5) * .62, y, z + (rng() - .5) * .62);
      const h = white ? .30 + rng() * .38 : .17 + rng() * .24;
      addBlade(builder, base, h, white ? .010 + rng() * .006 : .012 + rng() * .008, a, .18 + rng() * .30, colors, rng, ctx, { evergreen: true });
    }
    const stems = white ? 2 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 2);
    for (let i = 0; i < stems; i++) {
      const a = rng() * PI * 2, r = rng() * .32;
      const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      const h = white ? .50 + rng() * .30 : .25 + rng() * .17;
      const top = new T.Vector3(base.x + Math.cos(a) * .12, y + h, base.z + Math.sin(a) * .12);
      addStemRod(builder, base, top, .007, colors, rng, ctx);
      if (white) {
        for (let j = 0; j < 9; j++) {
          const aa = j * 2.4 + i;
          const p = top.clone().add(new T.Vector3((rng() - .5) * .07, (rng() - .5) * .08, (rng() - .5) * .07));
          builder.leaf('blade', productColor(pick(rng, [0xf1ead2, 0xe7e0c5, 0xdcd4b8])), p, new T.Vector3(Math.cos(aa) * .5, 1, Math.sin(aa) * .5), new T.Vector3(Math.cos(aa), .2, Math.sin(aa)), .13 + rng() * .08, .010 + rng() * .004, { cast: false });
        }
      } else {
        for (let j = 0; j < 11; j++) {
          const p = top.clone().add(new T.Vector3((rng() - .5) * .06, j * .010, (rng() - .5) * .06));
          builder.solid('berry', productColor(pick(rng, [0x94a13a, 0xa6ad47, 0xb8b553])), p, new T.Vector3(.018, .022, .018), null, { cast: false });
        }
        for (let j = 0; j < 5; j++) {
          const aa = j * 1.4 + i;
          builder.leaf('blade', productColor(0xc2bd7e), top.clone(), new T.Vector3(Math.cos(aa) * .4, 1, Math.sin(aa) * .4), new T.Vector3(Math.cos(aa), .2, Math.sin(aa)), .07, .004, { cast: false });
        }
      }
    }
  }

  function addFlowerCell(builder, x, y, z, code, rng, ctx) {
    if (code === 22) {
      // dandelion: low serrated rosette and yellow composite heads
      const leaves = 6 + Math.floor(rng() * 4);
      for (let i = 0; i < leaves; i++) {
        const a = i / leaves * PI * 2 + rng() * .4;
        const base = new T.Vector3(x + Math.cos(a) * .08, y, z + Math.sin(a) * .08);
        const tip = new T.Vector3(Math.cos(a) * 1.0, .12, Math.sin(a) * 1.0);
        builder.leaf('serrate', leafColor(pick(rng, [0x4f8e3e, 0x609b49, 0x76a956]), ctx, rng, false), base, tip, new T.Vector3(Math.cos(a) * .18, 1, Math.sin(a) * .18), .13 + rng() * .08, .075 + rng() * .03, { cast: false });
      }
      const stems = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < stems; i++) {
        const a = rng() * PI * 2;
        const base = new T.Vector3(x + Math.cos(a) * rng() * .18, y, z + Math.sin(a) * rng() * .18);
        const top = new T.Vector3(base.x + (rng() - .5) * .08, y + .14 + rng() * .12, base.z + (rng() - .5) * .08);
        addStemRod(builder, base, top, .006, [0x6b9446, 0x7fa650], rng, ctx);
        if (ctx.season === 'spring' || ctx.season === 'summer') {
          addBlossomHead(builder, top, new T.Vector3((rng() - .5) * .5, 1, (rng() - .5) * .5), 15, [0xf3cd32, 0xf7dc4c, 0xe7ba28], .028, .006, 0xd9a41d, rng);
        } else {
          for (let j = 0; j < 9; j++) {
            const aa = j * 2.4;
            builder.leaf('blade', productColor(pick(rng, [0xf4f1e0, 0xece8d6])), top.clone(), new T.Vector3(Math.cos(aa) * .6, .5, Math.sin(aa) * .6), new T.Vector3(Math.cos(aa), .3, Math.sin(aa)), .045, .006, { cast: false });
          }
          builder.solid('berry', productColor(0xe9e4cf), top.clone(), new T.Vector3(.018, .018, .018), null, { cast: false });
        }
      }
    } else {
      // Aster: upright leafy stems with lavender composite flowers
      const stems = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < stems; i++) {
        const a = rng() * PI * 2, r = rng() * .28;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        const h = .38 + rng() * .42;
        const top = new T.Vector3(base.x + (rng() - .5) * .10, y + h, base.z + (rng() - .5) * .10);
        addStemRod(builder, base, top, .009, [0x608844, 0x71964f], rng, ctx);
        for (let j = 0; j < 5; j++) {
          const p = base.clone().lerp(top, .25 + j * .13);
          const aa = j * 1.7 + i;
          builder.leaf('blade', leafColor(pick(rng, [0x5e8742, 0x729a52, 0x88ab62]), ctx, rng, false), p, new T.Vector3(Math.cos(aa) * .65, .35, Math.sin(aa) * .65), new T.Vector3(Math.cos(aa), .2, Math.sin(aa)), .12 + rng() * .06, .012 + rng() * .005, { cast: false });
        }
        if (ctx.season === 'summer' || ctx.season === 'autumn') {
          addBlossomHead(builder, top, new T.Vector3((rng() - .5) * .4, 1, (rng() - .5) * .4), 15, [0x9b6fc2, 0xad82d0, 0xb995d8], .034, .006, 0xe1bd45, rng);
        } else {
          builder.solid('berry', productColor(0x746b54), top.clone(), new T.Vector3(.022, .022, .022), null, { cast: false });
        }
      }
    }
  }

  function addRiceCell(builder, x, y, z, rng, ctx) {
    const autumn = ctx.season === 'autumn' || ctx.season === 'winter';
    const leafColors = autumn ? [0xa9a255, 0xb9ad60, 0xc7b96c] : [0x5f9442, 0x72a24f, 0x87b05e];
    const grainColors = autumn ? [0xd1bb61, 0xdbc56e, 0xc4ad52] : [0xb7cd70, 0xc7d77e, 0xa8c162];
    const tillers = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < tillers; i++) {
      const a = i * 2.4 + rng();
      const base = new T.Vector3(x + Math.cos(a) * rng() * .36, y, z + Math.sin(a) * rng() * .36);
      const h = .48 + rng() * .30;
      const top = new T.Vector3(base.x + Math.cos(a) * .08, y + h, base.z + Math.sin(a) * .08);
      addStemRod(builder, base, top, .008, leafColors, rng, ctx);
      for (let j = 0; j < 4; j++) {
        const baseLeaf = base.clone().lerp(top, .12 + j * .17);
        addBlade(builder, baseLeaf, .28 + rng() * .18, .012 + rng() * .004, a + j * 1.5, .24 + rng() * .2, leafColors, rng, ctx);
      }
      if (autumn) {
        const dir = new T.Vector3(Math.cos(a) * .45, -1, Math.sin(a) * .45).normalize();
        addGrainSpray(builder, top, dir, .17 + rng() * .08, 10 + Math.floor(rng() * 5), grainColors, .014, rng);
      }
    }
  }

  function addWheatCell(builder, x, y, z, rng, ctx) {
    const gold = ctx.season === 'summer' || ctx.season === 'autumn';
    const leafColors = gold ? [0xa6a052, 0xb7ae61, 0xc9bd71] : [0x638f42, 0x76a14d, 0x8ab15d];
    const grainColors = gold ? [0xcab363, 0xd8c273, 0xc3a94f] : [0x9fb45d, 0xadbf68];
    const tillers = 5 + Math.floor(rng() * 3);
    for (let i = 0; i < tillers; i++) {
      const a = i * 1.9 + rng() * 1.4;
      const base = new T.Vector3(x + Math.cos(a) * rng() * .36, y, z + Math.sin(a) * rng() * .36);
      const h = .48 + rng() * .32;
      const top = new T.Vector3(base.x + Math.cos(a) * .03, y + h, base.z + Math.sin(a) * .03);
      addStemRod(builder, base, top, .007, leafColors, rng, ctx);
      for (let j = 0; j < 3; j++) {
        addBlade(builder, base.clone().lerp(top, .14 + j * .2), .24 + rng() * .15, .010 + rng() * .004, a + j * 1.7, .14 + rng() * .16, leafColors, rng, ctx);
      }
      const spike = top.clone().add(new T.Vector3(0, .02, 0));
      for (let j = 0; j < 12; j++) {
        const p = spike.clone().add(new T.Vector3((rng() - .5) * .035, j * .014, (rng() - .5) * .035));
        builder.solid('berry', productColor(pick(rng, grainColors)), p, new T.Vector3(.013, .022, .013), null, { cast: false });
      }
      for (let j = 0; j < 7; j++) {
        const aa = j * 2.4;
        builder.leaf('needle', productColor(0xcfc079), spike.clone().add(new T.Vector3(0, .20, 0)), new T.Vector3(Math.cos(aa) * .55, .8, Math.sin(aa) * .55), new T.Vector3(Math.cos(aa), .1, Math.sin(aa)), .10 + rng() * .04, .004, { cast: false });
      }
    }
  }

  function addSoybeanCell(builder, x, y, z, rng, ctx) {
    const plants = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < plants; i++) {
      const a = rng() * PI * 2, r = rng() * .32;
      const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      const h = .30 + rng() * .22;
      const top = new T.Vector3(base.x + (rng() - .5) * .08, y + h, base.z + (rng() - .5) * .08);
      addStemRod(builder, base, top, .012, [0x6b9849, 0x7ea456, 0x91b164], rng, ctx);
      for (let j = 0; j < 4; j++) {
        const p = base.clone().lerp(top, .20 + j * .17).add(new T.Vector3((rng() - .5) * .06, 0, (rng() - .5) * .06));
        const aa = j * 1.55 + i;
        const tip = new T.Vector3(Math.cos(aa) * .60, .55, Math.sin(aa) * .60);
        builder.leaf('trifoliate', leafColor(pick(rng, [0x4f8440, 0x61964c, 0x75a85a]), ctx, rng, false), p, tip, new T.Vector3(Math.cos(aa), .3, Math.sin(aa)), .14 + rng() * .06, .18 + rng() * .06, { cast: false });
      }
      if (ctx.season === 'spring' || ctx.season === 'summer') {
        for (let j = 0; j < 2; j++) {
          const p = base.clone().lerp(top, .45 + j * .18);
          addBlossomHead(builder, p, new T.Vector3((rng() - .5) * .4, 1, (rng() - .5) * .4), 5, [0xf0edd7, 0xe7ddc0], .022, .011, 0xd4b45b, rng);
        }
      }
      for (let j = 0; j < 4; j++) {
        const p = base.clone().lerp(top, .3 + j * .16).add(new T.Vector3((rng() - .5) * .12, 0, (rng() - .5) * .12));
        builder.solid('berry', productColor(pick(rng, [0x7f9c4e, 0x91aa57])), p, new T.Vector3(.018, .055, .018), null, { cast: false });
      }
    }
  }

  function addRapeseedCell(builder, x, y, z, rng, ctx) {
    const flowering = ctx.season === 'spring';
    const stems = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < stems; i++) {
      const a = rng() * PI * 2, r = rng() * .30;
      const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      const h = .55 + rng() * .36;
      const top = new T.Vector3(base.x + (rng() - .5) * .12, y + h, base.z + (rng() - .5) * .12);
      addStemRod(builder, base, top, .012, [0x628e43, 0x76a052], rng, ctx);
      for (let j = 0; j < 4; j++) {
        const p = base.clone().lerp(top, .12 + j * .18);
        const aa = j * 1.7 + i;
        builder.leaf('serrate', leafColor(pick(rng, [0x4e8040, 0x60924b, 0x74a658]), ctx, rng, false), p, new T.Vector3(Math.cos(aa) * .7, .3, Math.sin(aa) * .7), new T.Vector3(Math.cos(aa), .2, Math.sin(aa)), .14 + rng() * .07, .085 + rng() * .035, { cast: false });
      }
      if (flowering) {
        for (let j = 0; j < 7; j++) {
          const p = top.clone().add(new T.Vector3(Math.sin(j * 1.7 + i) * .06, j * .035, Math.cos(j * 1.7 + i) * .06));
          addBlossomHead(builder, p, new T.Vector3((rng() - .5) * .4, 1, (rng() - .5) * .4), 4, [0xf5d43a, 0xf7df58, 0xe8c22b], .032, .024, 0xd4ab1f, rng);
        }
      } else {
        for (let j = 0; j < 5; j++) {
          const p = top.clone().add(new T.Vector3(Math.sin(j * 1.5 + i) * .07, j * .045, Math.cos(j * 1.5 + i) * .07));
          builder.solid('berry', productColor(pick(rng, [0x93a85c, 0x9fb665])), p, new T.Vector3(.012, .045, .012), null, { cast: false });
        }
      }
    }
  }

  function addBambooCell(builder, x, y, z, rng, ctx) {
    const culms = 2 + Math.floor(rng() * 2);
    const culmColors = [0x6f8f4c, 0x82a057, 0x96a865, 0xaeb575];
    const leafColors = [0x5c8843, 0x6f9b50, 0x82ac5e, 0x97b96e];
    for (let i = 0; i < culms; i++) {
      const a = rng() * PI * 2, rad = rng() * .34;
      const base = new T.Vector3(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad);
      const h = 4.0 + rng() * 2.0;
      const top = new T.Vector3(base.x + (rng() - .5) * .22, y + h, base.z + (rng() - .5) * .22);
      const color = leafColor(pick(rng, culmColors), ctx, rng, true);
      const radius=.035+rng()*.012;
      const direction=top.clone().sub(base).normalize();
      builder.rod('trunk', color, base, top, radius, { cast: true });
      const nodes = Math.round(h/.36 + rng()*2);
      for (let j = 1; j <= nodes; j++) {
        const t = j / (nodes + .4);
        const p = base.clone().lerp(top, t);
        const r=radius*(1-.30*t);
        builder.rod('bambooNode',color.clone().multiplyScalar(.64),p.clone().addScaledVector(direction,-.013),p,r*1.06,{cast:false});
        builder.rod('bambooNode',color.clone().multiplyScalar(1.32),p,p.clone().addScaledVector(direction,.012),r*1.13,{cast:false});
        if (t > .45) {
          const branches = 1 + Math.floor(rng() * 2);
          for (let k = 0; k < branches; k++) {
            const ang = a+j*3.04+k*1.4+rng()*.42;
            const len = .22 + rng() * .26;
            const end = p.clone().add(new T.Vector3(Math.cos(ang) * len, .10 + rng() * .14, Math.sin(ang) * len));
            builder.rod('branch', color, p, end, .008, { cast: false });
            const leaves = 3 + Math.floor(rng() * 3);
            for (let l = 0; l < leaves; l++) {
              const aa = ang + (l - leaves * .5) * .42;
              const lp = p.clone().lerp(end,.48+.52*l/(leaves-1));
              const lenLeaf = .16 + rng() * .09;
              builder.leaf('lanceolate', leafColor(pick(rng, leafColors), ctx, rng, true), lp, new T.Vector3(Math.cos(aa) * .8, .12-.56*l/leaves, Math.sin(aa) * .8), new T.Vector3(Math.cos(aa) * .3, 1, Math.sin(aa) * .3), lenLeaf, lenLeaf * .17, { cast: false });
            }
          }
        }
      }
      for (let l = 0; l < 9; l++) {
        const aa = l * 2.4 + i;
        const lp = top.clone().add(new T.Vector3((rng() - .5) * .12, (rng() - .5) * .1, (rng() - .5) * .12));
        const lenLeaf = .17 + rng() * .09;
        builder.leaf('lanceolate', leafColor(pick(rng, leafColors), ctx, rng, true), lp, new T.Vector3(Math.cos(aa) * .7, -.3, Math.sin(aa) * .7), new T.Vector3(Math.cos(aa) * .3, 1, Math.sin(aa) * .3), lenLeaf, lenLeaf * .27, { cast: false });
      }
    }
  }

  function addReedCell(builder, x, y, z, code, rng, ctx) {
    if (code === 24) {
      const stems = 4 + Math.floor(rng() * 3);
      for (let i = 0; i < stems; i++) {
        const a = rng() * PI * 2, r = rng() * .36;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        const h = 1.0 + rng() * .55;
        const top = new T.Vector3(base.x + (rng() - .5) * .14, y + h, base.z + (rng() - .5) * .14);
        addStemRod(builder, base, top, .011, [0x7c8c4d, 0x8a9a59], rng, ctx, { cast: true });
        for (let j = 0; j < 4; j++) {
          addBlade(builder, base.clone().lerp(top, .22 + j * .16), .28 + rng() * .18, .022 + rng() * .008, a + j * 1.3, .32 + rng() * .25, [0x728547, 0x839551, 0x96a35b], rng, ctx, { geo: 'blade', evergreen: false });
        }
        for (let j = 0; j < 12; j++) {
          const aa = j * 2.7 + i;
          builder.leaf('blade', productColor(pick(rng, [0xb5a87c, 0xc4b790, 0xa99b70])), top.clone().add(new T.Vector3((rng() - .5) * .05, (rng() - .5) * .09, (rng() - .5) * .05)), new T.Vector3(Math.cos(aa) * .5, .7, Math.sin(aa) * .5), new T.Vector3(Math.cos(aa), .3, Math.sin(aa)), .16 + rng() * .07, .018, { cast: false });
        }
      }
    } else if (code === 25) {
      const stems = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < stems; i++) {
        const a = rng() * PI * 2, r = rng() * .32;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        const h = .75 + rng() * .45;
        const top = new T.Vector3(base.x + (rng() - .5) * .08, y + h, base.z + (rng() - .5) * .08);
        addStemRod(builder, base, top, .006, [0x7b8a50, 0x8c9a5b], rng, ctx);
        builder.solid('stem', productColor(pick(rng, [0x6b4b31, 0x765538])), top.clone().add(new T.Vector3(0, .10, 0)), new T.Vector3(.038, .25, .038), null, { cast: false });
        builder.solid('stem', productColor(0x997b4b), top.clone().add(new T.Vector3(0, .25, 0)), new T.Vector3(.008, .14, .008), null, { cast: false });
      }
      for (let i = 0; i < 6; i++) {
        const a = rng() * PI * 2, r = rng() * .32;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        addBlade(builder, base, .85 + rng() * .50, .028 + rng() * .010, a, .10 + rng() * .16, [0x7a8f4c, 0x8ba05b, 0x9caa64], rng, ctx, { geo: 'blade', evergreen: false });
      }
    } else if (code === 26) {
      const plants = 2 + Math.floor(rng() * 2);
      for (let i = 0; i < plants; i++) {
        const a = rng() * PI * 2, r = rng() * .30;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        for (let j = 0; j < 7; j++) {
          const aa = a + (j - 3) * .28;
          addBlade(builder, base, .65 + rng() * .40, .032 + rng() * .012, aa, .14 + rng() * .16, [0x699044, 0x7a9e50, 0x8daa5e], rng, ctx, { geo: 'blade', evergreen: false });
        }
        const top = new T.Vector3(base.x + Math.cos(a) * .10, y + .55, base.z + Math.sin(a) * .10);
        addStemRod(builder, base, top, .008, [0x7b954f, 0x8ca659], rng, ctx);
        builder.solid('stem', productColor(0xa9aa6a), top.clone(), new T.Vector3(.018, .13, .018), null, { cast: false });
      }
    } else {
      const stems = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < stems; i++) {
        const a = rng() * PI * 2, r = rng() * .3;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        const h = .65 + rng() * .45;
        const top = new T.Vector3(base.x + (rng() - .5) * .12, y + h, base.z + (rng() - .5) * .12);
        addStemRod(builder, base, top, .009, [0x5f7d49, 0x719051], rng, ctx);
        for (let j = 0; j < 5; j++) {
          builder.leaf('lanceolate', leafColor(pick(rng, [0x517b43, 0x648c4e, 0x799e5a]), ctx, rng, false), base.clone().lerp(top, .15 + j * .16), new T.Vector3(Math.sin(j * 1.3 + i) * .6, .35, Math.cos(j * 1.3 + i) * .6), new T.Vector3(Math.sin(j * 1.3 + i), .2, Math.cos(j * 1.3 + i)), .10 + rng() * .06, .025 + rng() * .01, { cast: false });
        }
        if (ctx.season === 'summer') {
          for (let j = 0; j < 5; j++) {
            addBlossomHead(builder, top.clone().add(new T.Vector3((rng() - .5) * .06, j * .035, (rng() - .5) * .06)), new T.Vector3((rng() - .5) * .4, 1, (rng() - .5) * .4), 6, [0xb43e86, 0xc15798, 0xd16bad], .030, .013, 0xe0b54d, rng);
          }
        }
      }
    }
  }

  function addSaltmarshCell(builder, x, y, z, code, rng, ctx) {
    if (code === 28) {
      const stems = 5 + Math.floor(rng() * 3);
      for (let i = 0; i < stems; i++) {
        const base = new T.Vector3(x + (rng() - .5) * .52, y, z + (rng() - .5) * .52);
        const top = new T.Vector3(base.x + (rng() - .5) * .20, y + .55 + rng() * .32, base.z + (rng() - .5) * .20);
        addStemRod(builder, base, top, .009, [0x6d7e4a, 0x7e8e54, 0x91995d], rng, ctx);
        for (let j = 0; j < 4; j++) {
          builder.solid('berry', productColor(pick(rng, [0x8a7851, 0x9a865b])), top.clone().add(new T.Vector3((rng() - .5) * .05, j * .025, (rng() - .5) * .05)), new T.Vector3(.016, .028, .016), null, { cast: false });
        }
        addBlade(builder, base, .28 + rng() * .16, .015, rng() * PI * 2, .30, [0x74864b, 0x829354, 0x96a260], rng, ctx, { evergreen: false });
      }
    } else {
      const plants = 3 + Math.floor(rng() * 2);
      for (let i = 0; i < plants; i++) {
        const a = rng() * PI * 2, r = rng() * .32;
        const base = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        const h = .32 + rng() * .26;
        const top = new T.Vector3(base.x + (rng() - .5) * .12, y + h, base.z + (rng() - .5) * .12);
        const colors = ctx.season === 'autumn' ? [0x9d4645, 0xb15248, 0x8b3d45, 0x8a6b45] : [0x6f8e58, 0x7f9d60, 0x8ca468, 0xa27a56];
        addStemRod(builder, base, top, .012, colors, rng, ctx, { evergreen: false });
        for (let j = 0; j < 12; j++) {
          const aa = rng() * PI * 2;
          const p = base.clone().lerp(top, .2 + rng() * .8);
          builder.leaf('lanceolate', leafColor(pick(rng, colors), ctx, rng, false), p, new T.Vector3(Math.cos(aa) * .6, .25, Math.sin(aa) * .6), new T.Vector3(Math.cos(aa), .2, Math.sin(aa)), .07 + rng() * .05, .014 + rng() * .006, { cast: false });
        }
      }
    }
  }

  function addAquaticCell(builder, x, y, z, code, rng, ctx) {
    if (code === 30) {
      const pads = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < pads; i++) {
        const a = rng() * PI * 2, r = rng() * .36;
        const p = new T.Vector3(x + Math.cos(a) * r, y + .006, z + Math.sin(a) * r);
        const qy = new T.Quaternion().setFromAxisAngle(UP, rng() * PI * 2);
        const qx = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -PI / 2);
        builder.solid('pad', leafColor(pick(rng, [0x4b8847, 0x5d9752, 0x6ba55c]), ctx, rng, false), p, new T.Vector3(.17 + rng() * .10, .17 + rng() * .10, 1), qy.multiply(qx), { mat: 'leaf', cast: false });
      }
      if (rng() > .25) {
        const p = new T.Vector3(x + (rng() - .5) * .4, y + .05, z + (rng() - .5) * .4);
        addBlossomHead(builder, p, new T.Vector3((rng() - .5) * .3, 1, (rng() - .5) * .3), 14, [0xf4d6dc, 0xf9e4e7, 0xeac0c8], .042, .016, 0xe6c35b, rng);
      }
    } else if (code === 31) {
      const leaves = 8 + Math.floor(rng() * 4);
      for (let i = 0; i < leaves; i++) {
        const a = rng() * PI * 2, r = rng() * .20;
        const base = new T.Vector3(x + Math.cos(a) * r, y - .02, z + Math.sin(a) * r);
        addBlade(builder, base, .22 + rng() * .28, .018 + rng() * .006, a, .10 + rng() * .16, [0x456f40, 0x57804a, 0x6b9256], rng, ctx, { geo: 'blade', evergreen: false });
      }
    } else {
      const stems = 2 + Math.floor(rng() * 2);
      for (let i = 0; i < stems; i++) {
        const a = rng() * PI * 2, r = rng() * .26;
        const base = new T.Vector3(x + Math.cos(a) * r, y - .02, z + Math.sin(a) * r);
        const top = new T.Vector3(base.x + Math.cos(a) * .12, y + .18 + rng() * .12, base.z + Math.sin(a) * .12);
        addStemRod(builder, base, top, .006, [0x4e7e48, 0x609052], rng, ctx);
        for (let j = 0; j < 8; j++) {
          const p = base.clone().lerp(top, .15 + rng() * .85);
          const aa = rng() * PI * 2;
          builder.leaf('lanceolate', leafColor(pick(rng, [0x4c7e43, 0x5d8e4c, 0x709e58]), ctx, rng, false), p, new T.Vector3(Math.cos(aa) * .7, .25, Math.sin(aa) * .7), new T.Vector3(Math.cos(aa), .15, Math.sin(aa)), .08 + rng() * .05, .010, { cast: false });
        }
      }
    }
  }

  function addGroundcoverCell(builder, x, y, z, code, rng, ctx) {
    if (code === 33) {
      for (let i = 0; i < 3; i++) {
        const a = rng() * PI * 2, r = rng() * .28;
        const p = new T.Vector3(x + Math.cos(a) * r, y + .025, z + Math.sin(a) * r);
        builder.solid('dome', leafColor(pick(rng, [0x56723f, 0x667d48, 0x75894f, 0x4f6d3d]), ctx, rng, true), p, new T.Vector3(.13 + rng() * .08, .045 + rng() * .025, .11 + rng() * .08), null, { cast: false });
      }
      for (let i = 0; i < 26; i++) {
        const a = rng() * PI * 2, r = rng() * .45;
        const base = new T.Vector3(x + Math.cos(a) * r, y + .03, z + Math.sin(a) * r);
        builder.leaf('ovate', leafColor(pick(rng, [0x5d7945, 0x728c50, 0x849b5e]), ctx, rng, true), base, new T.Vector3(Math.cos(a) * .7, .25, Math.sin(a) * .7), new T.Vector3(Math.cos(a), .35, Math.sin(a)), .035 + rng() * .025, .016 + rng() * .01, { cast: false });
      }
    } else {
      const fronds = 5 + Math.floor(rng() * 4);
      for (let i = 0; i < fronds; i++) {
        const a = i / fronds * PI * 2 + rng() * .6;
        const base = new T.Vector3(x + Math.cos(a) * rng() * .14, y, z + Math.sin(a) * rng() * .14);
        const tip = new T.Vector3(Math.cos(a) * .95, .72 + rng() * .25, Math.sin(a) * .95);
        builder.leaf('fern', leafColor(pick(rng, [0x4d7a43, 0x5f8c4d, 0x729c59]), ctx, rng, false), base, tip, new T.Vector3(Math.cos(a) * .3, 1, Math.sin(a) * .3), .26 + rng() * .12, .34 + rng() * .10, { cast: false });
      }
      for (let i = 0; i < 3; i++) {
        const a = rng() * PI * 2;
        builder.leaf('fern', leafColor(pick(rng, [0x5f8c4d, 0x729c59]), ctx, rng, false), new T.Vector3(x + (rng() - .5) * .2, y, z + (rng() - .5) * .2), new T.Vector3(Math.cos(a) * .5, .85, Math.sin(a) * .5), new T.Vector3(Math.cos(a), 1, Math.sin(a)), .18 + rng() * .08, .24 + rng() * .08, { cast: false });
      }
    }
  }

  function addVineCell(builder, x, y, z, code, rng, ctx) {
    const runners = 4 + Math.floor(rng() * 3);
    const leafKind = code === 35 ? 'heart' : 'ovate';
    const leafColors = code === 35 ? [0x396b45, 0x4b7e50, 0x5d905d, 0x70a06b] : [0x3f6e4f, 0x507f59, 0x659366, 0x79a67b];
    for (let i = 0; i < runners; i++) {
      const a = i / runners * PI * 2 + rng() * .7;
      const start = new T.Vector3(x + (rng() - .5) * .12, y + .015, z + (rng() - .5) * .12);
      const len = .35 + rng() * .30;
      const end = new T.Vector3(start.x + Math.cos(a) * len, y + .03 + rng() * .08, start.z + Math.sin(a) * len);
      builder.rod('stem', leafColor(pick(rng, leafColors), ctx, rng, true), start, end, .005, { cast: false });
      for (let j = 0; j < 5; j++) {
        const p = start.clone().lerp(end, .20 + j * .16);
        const aa = a + (j % 2 ? .5 : -.5) + rng() * .3;
        const lenLeaf = code === 35 ? .10 + rng() * .05 : .065 + rng() * .035;
        builder.leaf(leafKind, leafColor(pick(rng, leafColors), ctx, rng, true), p, new T.Vector3(Math.cos(aa) * .8, .35, Math.sin(aa) * .8), new T.Vector3(Math.cos(aa) * .3, 1, Math.sin(aa) * .3), lenLeaf, lenLeaf * (code === 35 ? .7 : .47), { cast: false });
      }
    }
    for (let i = 0; i < 3; i++) {
      const p = new T.Vector3(x + (rng() - .5) * .45, y + .28 + rng() * .25, z + (rng() - .5) * .45);
      if (code === 35) builder.solid('berry', productColor(pick(rng, [0x6f8a4b, 0x7f974e])), p, new T.Vector3(.025, .030, .025), null, { cast: false });
      else addBlossomHead(builder, p, new T.Vector3((rng() - .5) * .5, 1, (rng() - .5) * .5), 5, [0xf6f4e4, 0xffffff, 0xedeed7], .020, .009, 0xe3c25d, rng);
    }
  }

  function addGroundPlant(builder, code, type, x, y, z, ctx) {
    if (!GROUND_TYPES.has(type)) return;
    const category = categoryForCode(code);
    if (!category || !GROUND_TYPES.has(category)) {
      code = defaultSpeciesForType(type, x, z);
    }
    if (!code) return;
    const rng = rngFor(x, z, code);
    switch (categoryForCode(code)) {
      case 'bamboo': addBambooCell(builder, x, y, z, rng, ctx); break;
      case 'paddy': addRiceCell(builder, x, y, z, rng, ctx); break;
      case 'dryfarm': {
        if (code === 17) addWheatCell(builder, x, y, z, rng, ctx);
        else if (code === 18) addSoybeanCell(builder, x, y, z, rng, ctx);
        else addRapeseedCell(builder, x, y, z, rng, ctx);
        break;
      }
      case 'grass': addGrassCell(builder, x, y, z, code, rng, ctx); break;
      case 'flower': addFlowerCell(builder, x, y, z, code, rng, ctx); break;
      case 'reed': addReedCell(builder, x, y, z, code, rng, ctx); break;
      case 'saltmarsh': addSaltmarshCell(builder, x, y, z, code, rng, ctx); break;
      case 'aquatic':
        builder.aquatic=true;
        addAquaticCell(builder,x,y,z,code,rng,ctx);
        builder.aquatic=false;
        break;
      case 'groundcover': addGroundcoverCell(builder, x, y, z, code, rng, ctx); break;
      case 'vine': addVineCell(builder, x, y, z, code, rng, ctx); break;
    }
  }

  const contact = new T.Vector4(0,0,0,0), clock={value:0};
  let nearby=false;
  function brush(player,dt,time,ground){
    clock.value=time;
    if(!player){nearby=false;contact.w=0;return;}
    const {x,z}=player;
    const distance=Math.hypot(contact.x-x,contact.z-z);
    const moving=nearby && distance>.0001 && distance<.6;
    const strength=T.MathUtils.damp(contact.w,moving?1:0,moving?9:4,dt);
    contact.set(x,ground(x,z),z,strength);
    nearby=true;
  }
  function bendLeaves(material){
    material.onBeforeCompile=shader=>{
      shader.uniforms.brushPoint={value:contact};
      shader.uniforms.brushTime=clock;
      shader.vertexShader=(material===materials.leaf?'#define WIND_LEAF\n':'')+'varying float sunPatch;\n'+shader.vertexShader;
      shader.fragmentShader='varying float sunPatch;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb*=mix(vec3(.83,.91,.89),vec3(1.2,1.10,.96),sunPatch);`);
      shader.vertexShader='uniform vec4 brushPoint; uniform float brushTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        sunPatch=.5;
        #ifdef USE_INSTANCING
          vec3 base=(modelMatrix*instanceMatrix[3]).xyz;
          vec3 offset=base-brushPoint.xyz;
          #ifdef WIND_LEAF
          float gust=sin(dot(base.xz,vec2(.51,.27))-brushTime*1.74)+.35*sin(base.z*1.91+base.x*1.13-brushTime*2.37);
          float tip=clamp(position.y+ROOT,0.,1.);
          float pool=sin(base.x*.66+base.z*.41-brushTime*.29)+sin(base.z*1.13-base.x*.52+brushTime*.38);
          sunPatch=clamp(.26+.32*tip+.24*pool+.075*gust,0.,1.);
          vec3 breeze=vec3(.88,.0,.33)*(.16+.24*gust)*length(instanceMatrix[1].xyz)*tip*tip;
          mat3 axes=mat3(instanceMatrix);
          transformed+=vec3(dot(axes[0],breeze),dot(axes[1],breeze),dot(axes[2],breeze))/
            max(vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2])),vec3(.000001));
          #endif
          float touch=brushPoint.w*(1.-smoothstep(.18,1.05,length(offset.xz)))
            *(1.-smoothstep(1.0,1.85,abs(offset.y)));
          if(touch>.001){
            float wave=sin(brushTime*8.+offset.x*3.+offset.z*2.);
            vec3 push=vec3(offset.x+.31*wave,0.,offset.z+.19*wave);
            vec3 axis=instanceMatrix[1].xyz;
            vec3 side=instanceMatrix[0].xyz;
            vec3 depth=instanceMatrix[2].xyz;
            transformed+=touch*.046*clamp(position.y+ROOT,0.,1.)*
              vec3(dot(push,side),dot(push,axis),dot(push,depth))/
              max(vec3(dot(side,side),dot(axis,axis),dot(depth,depth)),vec3(.000001));
          }
        #endif
      `.replaceAll('ROOT',material===materials.leaf?'0.0':'0.5'));
    };
    material.customProgramCacheKey=()=>material===materials.leaf?'brushLeaf':'brushGrass';
  }
  bendLeaves(materials.leaf);
  const waterWave=`
    float waterWave(vec2 p,float time){
      return .008*sin(dot(p,vec2(3.1,2.2))-time*1.74)
            +.0045*sin(dot(p,vec2(-4.5,3.7))+time*2.34);
    }`;
  function floatWithWater(material){
    material.onBeforeCompile=shader=>{
      shader.uniforms.waterTime=clock;
      shader.vertexShader='uniform float waterTime;\n'+waterWave+'\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 point=(instanceMatrix*vec4(position,1.)).xyz;
          float lift=waterWave(point.xz,waterTime);
          vec3 motion=vec3(lift*.45,lift,lift*.29)*smoothstep(-.015,.014,point.y);
          mat3 basis=mat3(instanceMatrix);
          transformed+=vec3(dot(basis[0],motion),dot(basis[1],motion),dot(basis[2],motion))/
            max(vec3(.0000001),vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        #endif
      `);
    };
    material.customProgramCacheKey=()=> 'aquaticWave';
    return material;
  }
  materials.waterLeaf=floatWithWater(materials.leaf.clone());
  materials.waterStem=floatWithWater(materials.solid.clone());
  const waveDepth=floatWithWater(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}));
  window.PlantArt = {
    waterWave,
    brush,bendLeaves,
    createBuilder: (cap) => new PlantBuilder(cap),
    makeContext,
    addTree,
    addShrub,
    addGroundPlant,
    defaultSpeciesForType,
    categoryForCode,
    leafColor,
    productColor,
  };
})();

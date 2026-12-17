(() => {
  const T = THREE;
  const sphere = new T.SphereGeometry(1, 14, 10);
  const cone = new T.CylinderGeometry(.12, 1, 1, 9);
  const vane = new T.SphereGeometry(1, 9, 8);
  const featherVertices = vane.attributes.position;
  for (let index = 0; index < featherVertices.count; index++) {
    const y = featherVertices.getY(index);
    featherVertices.setX(index, featherVertices.getX(index) * (.78 - .31 * y) + .11 * y * y);
    featherVertices.setZ(index, featherVertices.getZ(index) + .13 * y * y);
  }
  vane.computeVertexNormals();
  const wingShapes = new Set(['godwit', 'stint', 'dunlin', 'cuckoo', 'woodpecker', 'oriole', 'paradise',
    'shrike', 'magpie', 'tit', 'warbler', 'swallow', 'bulbul', 'myna', 'thrush']);
  const longBills = {godwit: .48, stint: .17, dunlin: .26, woodpecker: .24, oriole: .19, swallow: .11};
  const longTails = {paradise: .82, magpie: .64, cuckoo: .47, shrike: .34, woodpecker: .31, swallow: .43};
  const dark = new T.Color(0x20232b);
  const ivory = new T.Color(0xfff5df);
  const blush = new T.Color(0xe6a49a);
  const legDefault = new T.Color(0x625252);
  const billDefault = new T.Color(0x3d3837);
  const gold = new T.Color(0xbe853f);
  const crownRed = new T.Color(0xb84638);
  const russet = new T.Color(0xbd7547);
  const up = new T.Vector3(0, 1, 0);

  function joint(parent, name, x = 0, y = 0, z = 0) {
    const part = new T.Group();
    part.name = name;
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }

  // Merge the pieces attached to each pivot, keeping one material and one draw per pivot.
  function plumage(parent, material) {
    const positions = [], normals = [], colors = [], indices = [];
    const transform = new T.Object3D();
    const point = new T.Vector3(), normal = new T.Vector3(), basis = new T.Matrix3();
    const start = new T.Vector3(), end = new T.Vector3(), direction = new T.Vector3();
    const color = new T.Color();
    function append(geometry, tint, underside, variation) {
      transform.updateMatrix();
      basis.getNormalMatrix(transform.matrix);
      const {position, normal: sourceNormal} = geometry.attributes;
      const baseIndex = positions.length / 3;
      for (let index = 0; index < position.count; index++) {
        point.fromBufferAttribute(position, index).applyMatrix4(transform.matrix);
        normal.fromBufferAttribute(sourceNormal, index).applyNormalMatrix(basis);
        positions.push(point.x, point.y, point.z);
        normals.push(normal.x, normal.y, normal.z);
        const shade = 1 + .048 * Math.sin(point.x * 32 + point.z * 21) *
          Math.cos(point.y * 28 - point.z * 15);
        color.copy(tint);
        if (underside) color.lerp(underside, 1 - T.MathUtils.smoothstep(normal.y, -.67, .12));
        color.multiplyScalar(shade * variation);
        colors.push(color.r, color.g, color.b);
      }
      for (let index = 0; index < geometry.index.count; index++) indices.push(baseIndex + geometry.index.getX(index));
    }
    return {
      egg(x, y, z, sx, sy, sz, tint, underside = null, tilt = 0) {
        transform.position.set(x, y, z);
        transform.rotation.set(0, 0, tilt);
        transform.scale.set(sx, sy, sz);
        append(sphere, tint, underside, 1);
      },
      strip(a, b, width, depth, tint, geometry = vane, variation = 1) {
        start.fromArray(a);
        end.fromArray(b);
        direction.subVectors(end, start);
        transform.position.copy(start).lerp(end, .5);
        transform.scale.set(width, direction.length() * (geometry === cone ? 1 : .5), depth);
        transform.quaternion.setFromUnitVectors(up, direction.normalize());
        append(geometry, tint, null, variation);
      },
      finish() {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
        geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices);
        const mesh = new T.Mesh(geometry, material);
        parent.add(mesh);
      }
    };
  }

  window.buildWetlandBird = (item, palette, material) => {
    const {shape, surface, id} = item;
    if (!wingShapes.has(shape)) return null;
    const number = Number(id.slice(3));
    const airborne = surface === 'air';
    const climbing = shape === 'woodpecker';
    const wader = ['godwit', 'stint', 'dunlin'].includes(shape);
    const bodyHeight = airborne ? .43 : climbing ? .49 : wader ? (shape === 'godwit' ? .64 : .42) : .30;
    const neckX = climbing ? -.02 : .175;
    const neckY = bodyHeight + .068;
    const headX = climbing ? -.075 : wader ? .12 : .125;
    const headY = climbing ? .29 : wader ? .24 : .157;
    const [back, belly, headColor, covert, billColor = billDefault] = palette.map(color =>
      color.clone().offsetHSL(0, .095, .032));
    if(number===11){
      back.set('#f1ba21');belly.set('#ffd63d');headColor.set('#ffcc28');
      covert.set('#34303a');billColor.set('#e48a59');
    }
    if(number===15){back.set(0x243440);covert.set(0x244e60);belly.set(0xf5f0df);headColor.set(0x1a222a)}
    if(number===20){back.set(0x788147);covert.set(0x586839);belly.set(0xeee8cc);headColor.set(0x36372f)}
    const body = new T.Group();
    body.name = 'Bird';
    const torso = joint(body, 'Chest');
    const skin = plumage(torso, material);
    skin.egg(-.035, bodyHeight, 0, .327, .199, .18, back, belly, climbing ? 1.32 : .24);
    skin.egg(.125, bodyHeight -.013, 0, .183, .171, .154, belly, belly, .45);
    for (const side of [-1, 1]) {
      for (let index = 0; index < 13; index++) {
        const fraction = index / 12;
        const x = .16 - fraction * .31;
        const y = bodyHeight - .128 + .026 * Math.sin(fraction * Math.PI);
        const z = side * (.091 + .064 * Math.sin(fraction * Math.PI));
        const barring = number === 5 || number === 6 || number === 9 || number === 22 || number === 25;
        skin.strip([x + .043,y + .048,z], [x,y - .012,z + side * .004],
          .034, .012, barring && index % 2 === 0 ? covert : belly, vane, .91 + .03 * (index % 4));
      }
    }
    skin.finish();

    const head = joint(torso, 'Neck and head', neckX, neckY);
    const face = plumage(head, material);
    face.strip([-.053,-.052,0], [headX,headY,0], wader ? .070 : .111,
      wader ? .072 : .105, belly);
    face.egg(headX, headY, 0, .146, .138, .132, headColor, number === 11 ? headColor : belly);
    const beakLength = longBills[shape] || .134;
    const facing = climbing ? -1 : 1;
    const beakX = headX + .105 * facing;
    const beakY = headY - .020;
    const beakTip = beakX + beakLength * facing;
    const beakSlope = shape === 'dunlin' ? -.045 : shape === 'godwit' ? .010 : -.012;
    face.strip([beakX,beakY + .004,0], [beakTip,beakY + beakSlope,0],
      wader ? .025 : .048, wader ? .019 : .045, billColor, cone);
    if (shape === 'godwit') {
      face.strip([T.MathUtils.lerp(beakX, beakTip, .71),beakY + .003,0], [beakTip,beakY + beakSlope,0],
        .010, .009, dark, cone);
    }
    if (number === 10) face.egg(headX + .02, headY + .105, 0, .067, .039, .087, crownRed);
    const crest = shape === 'myna' || shape === 'paradise' || shape === 'bulbul';
    if (crest) {
      for (let index = 0; index < 7; index++) {
        const side = (index - 3) / 3;
        face.strip([headX + .018,headY + .078,side * .077],
          [headX - .099,headY + .162 - .039 * Math.abs(side),side * .051],
          .033, .014, headColor, vane, .85 + .035 * index);
      }
    }
    const eye = joint(head, 'Eyes and catchlights', headX, headY + .032);
    const eyes = plumage(eye, material);
    for (const side of [-1, 1]) {
      const z = side * .121;
      const eyeX = .054 * facing;
      const eyeY = headY + .032;
      if ([10, 16, 20, 25].includes(number)) {
        face.egg(headX - .035, headY - (number === 20 ? -.058 : .039), side * .109,
          .074, .038, .025, ivory, null, .10);
      }
      if (number === 11 || number === 13) {
        face.strip([headX - .122,eyeY - .01,z - side * .057],
          [headX + .107,eyeY + .01,z - side * .037], .045, .030, dark);
      }
      const eyeRing = number === 12 ? new T.Color(0x78abb9) : [6, 21, 23].includes(number) ? gold : headColor;
      face.egg(headX + eyeX, eyeY, z, .052, .052, .027, eyeRing);
      eyes.egg(eyeX, 0, z + side * .015, .041, .043, .018, dark);
      eyes.egg(eyeX + .011, .016, z + side * .029, .014, .015, .005, ivory);
      eyes.egg(eyeX - .011, -.011, z + side * .030, .006, .006, .004, ivory);
      face.egg(headX + .005, headY - .035, side * .119, .033, .019, .010, blush);
    }

    face.egg(beakX - facing*.004, beakY + .008, 0, wader?.020:.032, wader?.016:.026, wader?.017:.026,
      headColor, null, 1);
    for (const side of [-1,1]) face.egg(beakX + facing*.012, beakY + .010, side*.011,
      .006,.005,.004, dark);
    face.strip([headX + .045*facing, headY - .030, 0], [beakX - facing*.010, beakY - .030, 0],
      wader?.012:.018, .006, dark, cone, .9);
    // Short nape feathers, brow and cheek contour.
    for(const side of [-1,1]){
      if(number===20){
        for(let i=0;i<7;i++){
          const a=i*.2;
          face.strip([headX-.028-a*.06,headY+.119-a*.045,side*.079],
            [headX-.117-a*.04,headY+.118-a*.065,side*.084],.028,.014,ivory,vane,.94);
        }
        face.egg(headX-.052,headY-.021,side*.119,.046,.046,.013,ivory);
      }
      face.strip([headX+.031,headY+.081,side*.105],[headX+.10,headY+.062,side*.089],.016,.009,headColor,vane,1.14);
    }
    face.finish();
    eyes.finish();
    head.scale.setScalar(1.065);
    const jaw = joint(head, 'Lower bill', beakX, beakY);
    const lower = plumage(jaw, material);
    lower.strip([-.004 * facing,-.020,0], [beakLength * facing,beakSlope - .009,0],
      wader ? .013 : .023, wader ? .017 : .034, billColor, cone, .85);
    lower.finish();

    const trail = joint(torso, 'Tail', -.23, bodyHeight - .032);
    const rectrices = plumage(trail, material);
    const tailLength = longTails[shape] || .265;
    for (let index = -5; index <= 5; index++) {
      const fraction = Math.abs(index) / 5;
      const length = tailLength * (shape === 'swallow' ? .50 + fraction * .50 : 1 - fraction * .24);
      const drop = shape === 'paradise' ? -.40 : climbing ? -.34 : -.10;
      const end = [-length, drop * (1 - fraction * .32), index * (airborne ? .039 : .024)];
      const pigment = (number === 5 || number === 6 || number === 21) && index % 3 === 0 ? belly : covert;
      if(number===15||number===14){
        const sheen=new T.Color(number===15?(index%2?0x28585c:0x304861):0x789dba);
        rectrices.strip([-.065,.004,index*.014],[end[0],end[1]+.011,end[2]],.025,.009,sheen,vane,1.07);
      }
      rectrices.strip([.04,.015,index * .013], end, .050 - fraction * .015, .018, pigment, vane, 1 - fraction * .15);
    }
    for (let coverts = -2; coverts <= 2; coverts++) {
      rectrices.strip([-.01,.032,coverts*.018],[-.155,.048+Math.abs(coverts)*.008,coverts*.024],
        .052,.018,coverts%2?belly:covert,vane,.95);
    }
    rectrices.egg(-.205,.012,0,.062,.032,.052,back,covert,.1);
    rectrices.finish();

    const wings = [], legs = [];
    const legColor = wader ? dark : [21, 23].includes(number) ? billColor : legDefault;
    for (const side of [-1, 1]) {
      const shoulder = joint(torso, side < 0 ? 'Left shoulder' : 'Right shoulder', .025, bodyHeight + .047, side * .128);
      const upper = plumage(shoulder, material);
      if (airborne) {
        upper.strip([.006,.008,0], [-.058,.015,side * .45], .111, .149, back);
        for (let index = 0; index < 16; index++) {
          const span = .035 + index * .025;
          const x = -.08 - span * .21;
          upper.strip([x,.003,side * span], [x - .22 - .25 * span,-.031,side * (span + .06)],
            .055, .025, covert, vane, .86 + .034 * (index % 5));
          if (index % 2 === 0) upper.strip([x + .092,.035,side * span], [x - .077,.046,side * (span + .029)],
            .042, .019, back, vane, .91 + .035 * (index % 4));
        }
        const elbow = joint(shoulder, 'Wing bend', -.065, .018, side * .395);
        const tips = plumage(elbow, material);
        tips.strip([.025,0,0], [-.192,-.017,side * .397], .077, .093, back);
        for (let index = 0; index < 14; index++) {
          const fraction = index / 13;
          const span = .03 + fraction * .33;
          const x = -.18 * fraction;
          tips.strip([x,.0,side * span], [x - .22 - .05 * fraction,-.031,side * (span + .11 + .045 * fraction)],
            .047 - fraction * .020, .017, covert, vane, .87 + .04 * (index % 4));
          tips.strip([x + .034,.016,side * span], [x - .072,.022,side * (span + .07)],
            .033 - fraction * .015, .016, back, vane, .87 + .06 * (index % 4));
        }
        tips.finish();
        wings.push({side, shoulder, elbow});
      } else {
        upper.egg(-.092, -.030, side * .035, .205, .117, .063, back, covert, .18);
        upper.strip([-.004,-.006,side*.055],[-.268,-.056,side*.066],.066,.030,covert,vane,.93);
        for (let prim = 0; prim < 5; prim++) {
          const f = prim / 4;
          upper.strip([-.108,-.018+f*.008,side*(.052+f*.014)],
            [-.286-.072*f,-.058-f*.024,side*(.082+f*.026)],
            .040-f*.006,.015,prim%2?covert:back,vane,.90+f*.04);
        }
        for (let row = 0; row < 4; row++) {
          const layer = row / 3;
          for (let index = 0; index < 9; index++) {
            const fraction = index / 8;
            const x = .037 - fraction * .24;
            const y = -.088 + layer * .145 - fraction * .061;
            const z = side * (.024 + .069 * Math.sin((fraction * .66 + .13) * Math.PI));
            const whitePatch = [10, 15, 21].includes(number) && row > 0 && index < 3;
            const pigment = whitePatch ? ivory : (row === 3 && number !== 14 ? back : covert);
            upper.strip([x,y,z], [x - .143 + layer * .034,y - .041,z - side * .015],
              .031, .017, pigment, vane, .86 + .04 * (index % 4));
          }
        }
        wings.push({side, shoulder});
      }
      upper.finish();

      const leg = joint(body, side < 0 ? 'Left leg' : 'Right leg', .012, bodyHeight - .12, side * .096);
      const legsAndClaws = plumage(leg, material);
      const toeY = airborne ? -.07 : climbing ? -.153 : -leg.position.y + .02;
      const toeX = airborne ? -.23 : climbing ? -.205 : .090;
      const knee = airborne ? [-.105,-.095,0] : [-.033, toeY * .53, side * .009];
      const toe = [toeX, toeY, 0];
      legsAndClaws.strip([0,.012,0], knee, .043, .043, back);
      legsAndClaws.strip(knee, toe, wader ? .015 : .022, .019, legColor, cone);
      for (let finger = -1; finger <= 1; finger++) {
        const spread = finger * .031;
        const distal = [toeX + (climbing ? -.051 : .064), toeY, spread];
        const tip = [distal[0] + (climbing ? -.025 : .051), toeY - .023, spread * 1.55];
        legsAndClaws.strip(toe, distal, .012, .013, legColor, cone);
        legsAndClaws.strip(distal, tip, .009, .010, dark, cone);
      }
      if (!wader) legsAndClaws.strip(toe, [toeX - .059,toeY - .012,side * .028], .013, .010, legColor, cone);
      legsAndClaws.finish();
      legs.push({side, leg});
    }

    const idleFlick=(t,id)=>Math.pow(Math.max(0,Math.cos(t*(1.31+id*.011))),16);
    const phase = Math.random() * 10;
    body.userData.discoveryHeight = neckY + headY + .21;
    body.userData.poseBird = ({time, moving, distance, action, attention, flying=false}) => {
      const t = time + phase;
      const interval = (t % 12.7) / 12.7;
      const localAction = action || (interval > .74 ? 'preen' : interval > .49 ? 'inspect' : interval > .36 ? 'call' : 'rest');
      const inspect = ['inspect','peck','hang','alert'].includes(localAction);
      const preen = localAction === 'preen';
      const call = localAction === 'call';
      const cold=localAction==='huddle',sleep=localAction==='roost';
      const tuck=cold||localAction==='tuck'||localAction==='roost'||localAction==='shelter';
      const bathe=localAction==='bathe';
      const hang=localAction==='hang';
      const nod = Math.max(0, Math.sin(t * (climbing||localAction==='peck' ? 17 : 7))) ** 3;
      const foragesLow = inspect && !moving && (wader || shape === 'thrush');
      const feedingDepth = foragesLow ? nod * (wader ? .12 : .081) : 0;
      const happyBounce = !airborne && !tuck && !preen && (localAction === 'tilt' || localAction === 'inspect')
        ? .012 * Math.pow(Math.max(0, Math.sin(t * 2.25)), 6) : 0;
      torso.position.y = -feedingDepth + .007 * Math.sin(t * 3) + happyBounce;
      torso.rotation.z=hang?-.84:tuck?-.10:bathe?.10*Math.sin(t*21):0;
      const balance=idleFlick(t,number);
      const yaw = Number.isFinite(attention) ? attention : Math.sin(t * 1.6) * (inspect ? .63 : .21);
      eye.scale.y = 1 - .94 * Math.max(0, Math.cos(t * 1.73)) ** 48;
      head.rotation.y = airborne ? .12 * Math.sin(t * 1.9) :
        T.MathUtils.clamp(yaw + (preen ? .75 : 0), -1.22, 1.22) * (foragesLow ? 1 - .73 * nod : 1);
      const dippingAngle = climbing ? .24 : foragesLow ? (shape === 'stint' ? -1.32 : -1.18) : -.43;
      head.rotation.z = airborne ? .075 * Math.sin(t * 2.2) : inspect ? dippingAngle * nod :
        preen ? -.27 - Math.sin(t * 8) * .14 : .091 * Math.sin(t * 2.75);
      head.position.set(neckX,neckY,0);
      if(tuck){
        head.rotation.y=sleep?2.76:cold?2.17:1.68;
        head.rotation.z=sleep?-.56:-.34;
        head.position.x-=sleep?.24:cold?.17:.09;
        head.position.y-=sleep?.13:cold?.11:.05;
        if(sleep)eye.scale.y=.075;
        if(cold)torso.position.y-=.12;
      }
      if(call)head.rotation.z+=.26*nod;
      head.rotation.x = localAction==='tilt'?.54*Math.sin(t*4.2):airborne ? 0 : Math.sin(t * 1.35) * (preen ? .72 : .11);
      if(!airborne&&!moving&&!tuck&&!preen){
        head.rotation.x+=balance*(number===20?.35:.16);
        head.rotation.y+=.16*Math.tanh(6*Math.sin(t*.83));
        torso.rotation.z+=.024*Math.sin(t*2.2);
      }
      jaw.rotation.z = call ? -facing * .27 * nod : 0;
      trail.rotation.z = Math.sin(t * (airborne ? 3.1 : 2.6)) * (airborne ? .15 : .09) + (preen ? -.16 : 0);
      trail.rotation.y = Math.sin(t * 2.2) * .12;
      if(!airborne&&!tuck){
        trail.rotation.z+=balance*(number===15?.31:.17);
        trail.scale.z=1+.16*balance+(flying?.22:0);
      }
      if (airborne) {
        const burst = .18 + .82 * T.MathUtils.smoothstep(Math.sin(t * 1.7), -.60, .31);
        const cycle = t * (number === 18 ? 31 : 27);
        const stroke = Math.sin(cycle) * burst;
        const bend = Math.sin(cycle - .82) * burst;
        for (const {side, shoulder, elbow} of wings) {
          shoulder.rotation.x = -side * (.09 + .94 * stroke);
          shoulder.rotation.y = side * (.04 + .21 * bend);
          elbow.rotation.x = -side * (.12 + .48 * bend);
          elbow.rotation.y = side * (.075 - .31 * stroke);
        }
      } else {
        for (const {side, shoulder} of wings) {
          shoulder.rotation.x = side * (flying||bathe ? .48+.76*Math.sin(t*(bathe?21:26)) : (preen ? -.36 : 0) + .038 * Math.sin(t * 3.3));
          shoulder.rotation.y = side * (flying ? -.55 : call ? -.20 * nod : 0);
        }
        const stride = Number.isFinite(distance) ? distance * (wader ? 25 : 37) : t * 8;
        for (const {side, leg} of legs) {
          const step = Math.sin(stride + (side < 0 ? 0 : Math.PI));
          leg.visible=!((cold||localAction==='tuck')&&side>0);
          leg.rotation.z = moving ? .31 * step : 0;
          leg.position.y = bodyHeight - .12 + (moving ? Math.max(0, step) * .12 : localAction==='tuck'&&side>0?.14:0);
        }
      }
    };
    body.userData.poseBird({time: 0, moving: false});
    return body;
  };
})();

(() => {
  // Let the preview paint before synchronous WebGL setup.
  requestAnimationFrame(()=>requestAnimationFrame(init));
  function init(){
  if(window.__islandSkipIntro) return;
  if(window.startGlobeThree?.()) return;
  const cloudVeil=document.createElement('div');
  cloudVeil.className='opening-cloud-veil';
  document.querySelector('#opening').append(cloudVeil);
  const width = 1440;
  const height = 900;
  const random = d3.randomLcg(121.48);
  const range = (a, b) => a + random() * (b - a);
  const pick = values => values[Math.floor(random() * values.length)];

  function svg(host) {
    return d3.select(host).append('svg').attr('viewBox', '0 0 1440 900')
      .attr('preserveAspectRatio', 'xMidYMid slice').attr('aria-hidden', 'true');
  }

  function gradient(s, id, colors, radial = false) {
    const g = s.append('defs').append(radial ? 'radialGradient' : 'linearGradient').attr('id', id);
    if (!radial) g.attr('x2', '0%').attr('y2', '100%');
    else if (id !== 'globe-shadow') g.attr('cx','.37').attr('cy','.32').attr('r','.73');
    g.selectAll('stop').data(colors).join('stop')
      .attr('offset', (_, i) => i / (colors.length - 1))
      .attr('stop-color', d => d === 'transparent' ? colors[colors.length - 2] : d)
      .attr('stop-opacity', d => d === 'transparent' ? 0 : 1);
    return 'url(#' + id + ')';
  }

  function rect(s, fill, x = 0, y = 0, w = width, h = height) {
    return s.append('rect').attr('x', x).attr('y', y).attr('width', w).attr('height', h).attr('fill', fill);
  }

  function path(s, d, fill) {
    return s.append('path').attr('d', d).attr('fill', fill);
  }

  const cloudOutline = d3.line().curve(d3.curveCardinalClosed.tension(.72));
  function cloudBank(host, formations) {
    return host.selectAll('g.cloud').data(formations).join('g')
      .attr('class','cloud').attr('transform',d => `translate(${d.x},${d.y}) scale(${d.scale})`)
      .each(function() {
        const cloud = d3.select(this);
        const lobes = [];
        const count = Math.floor(range(5,10));
        for (let i=0; i<count; i++) {
          const x = (i/(count-1)-.5)*177;
          const dome = Math.cos(x/63);
          lobes.push({x,y:-dome*range(12,48),rx:range(27,50),ry:range(20,50)});
        }
        for (let i=0; i<5; i++) {
          lobes.push({x:range(-91,91),y:range(-18,18),rx:range(25,48),ry:range(11,29)});
        }
        function profile(lobe, stretch=1) {
          return cloudOutline(d3.range(8).map(i=>{
            const a=i*Math.PI/4, edge=range(.81,1.16);
            return [lobe.x+Math.cos(a)*lobe.rx*edge*stretch,lobe.y+Math.sin(a)*lobe.ry*edge];
          }));
        }
        cloud.append('ellipse').attr('cx',9).attr('cy',18).attr('rx',124).attr('ry',42)
          .attr('fill','url(#cloud-halo)').attr('opacity',.68);
        cloud.append('g').attr('filter','url(#cloud-soft-edge)').selectAll('path').data(lobes).join('path')
          .attr('d',d=>profile(d)).attr('fill','url(#cloud-volume)').attr('opacity',.83);
        for (const lobe of lobes.filter((_,i)=>i%3===0)) {
          path(cloud,profile({...lobe,y:lobe.y-6,rx:lobe.rx*.83,ry:lobe.ry*.73}),'url(#cloud-light)')
            .attr('opacity',.54);
        }
      });
  }

  const cameraRadius=zoom=>233+1927*Math.pow(zoom,2.85);
  const phase=(value,from,to)=>d3.easeCubicInOut(Math.max(0,Math.min(1,(value-from)/(to-from))));

  const opening = svg('#opening-stage');
  rect(opening, gradient(opening, 'opening-paper', ['#fcf8ef','#f3eee5']));
  const shadow = gradient(opening, 'globe-shadow', ['#817b6252','transparent'], true);
  opening.append('ellipse').attr('cx',720).attr('cy',703).attr('rx',190).attr('ry',22).attr('fill',shadow);
  const world = opening.append('g');
  const defs = opening.append('defs');
  defs.append('filter').attr('id','cloud-soft-edge').attr('x','-20%').attr('y','-25%')
    .attr('width','140%').attr('height','150%').append('feGaussianBlur').attr('stdDeviation',3.3);
  gradient(opening,'cloud-volume',['#fffdf5','#f6f1e5','#eae7dd','#d8dfdc'],true);
  gradient(opening,'cloud-light',['#fffff8','#fcf9ee','transparent'],true);
  gradient(opening,'cloud-halo',['#a3b9b356','#dce1d778','transparent'],true);
  const projection = d3.geoOrthographic().precision(.65).clipAngle(90).clipExtent([[-45,-45],[1485,945]]);
  const land = {type:'GeometryCollection',geometries:window.globeCoastlines};
  const reducedLand = {type:'GeometryCollection',geometries:land.geometries.filter(shape => d3.geoArea(shape) > .000018)};
  const mint=d3.interpolateRgbBasis(['#83b09a','#9ec5a8','#b5d6b1','#d4e5be','#e9e9c8']);
  const sky=d3.interpolateRgbBasis(['#83b7d0','#92c4da','#a9d2e4','#b9dae9','#cbe5ee']);
  const mintTones=d3.range(12).map(i=>mint(i/11));
  const skyTones=d3.range(12).map(i=>sky(i/11));
  const mask = document.createElement('canvas');
  mask.width = 1440;
  mask.height = 720;
  const maskContext = mask.getContext('2d',{willReadFrequently:true});
  const map = d3.geoEquirectangular().scale(mask.width / (2*Math.PI)).translate([mask.width/2, mask.height/2]);
  maskContext.beginPath();
  d3.geoPath(map,maskContext)(land);
  maskContext.fill();
  const pixels = maskContext.getImageData(0,0,mask.width,mask.height).data;
  function isLand(point) {
    const [x,y] = map(point).map(Math.floor);
    return pixels[(x + y * mask.width)*4 + 3] > 180;
  }
  function noise(x,y) {
    const ix=Math.floor(x),iy=Math.floor(y);
    const fade=t=>t*t*(3-2*t);
    function corner(u,v) {
      let h=Math.imul(u,374761393)+Math.imul(v,668265263);
      h=Math.imul(h^(h>>>13),1274126177);
      return ((h^(h>>>16))>>>0)/4294967295;
    }
    const tx=fade(x-ix), ty=fade(y-iy);
    const a=corner(ix,iy)*(1-tx)+corner(ix+1,iy)*tx;
    const b=corner(ix,iy+1)*(1-tx)+corner(ix+1,iy+1)*tx;
    return a*(1-ty)+b*ty;
  }
  function elevation(lon,lat) {
    const mass=(x,y,w,h)=>Math.exp(-Math.pow((lon-x)/w,2)-Math.pow((lat-y)/h,2));
    const warp=noise(lon*.15,lat*.18);
    const plateau=mass(87,33+warp*2.6,16.5,6.3);
    const ridge=mass(80,30,19,3.8)*Math.pow(noise(lon*.65+lat*.18,lat*.91),2);
    return plateau*(.62+.27*noise(lon*.41,lat*.83))+.38*ridge+
      .19*mass(106,30,13,13)*noise(lon*.83,lat*.5)+.09*noise(lon*.46+warp*3,lat*.7);
  }
  const meshPoints=[];
  for(let lat=-86;lat<=86;lat+=3.2) {
    for(let lon=-180;lon<=180;lon+=3.2) {
      meshPoints.push([lon+range(-1.15,1.15),lat+range(-1.05,1.05)]);
    }
  }
  const mesh=d3.Delaunay.from(meshPoints);
  const vectors=meshPoints.map(([lon,lat])=>surfacePoint(lon,lat));
  const screen=vectors.map(()=>new Float32Array(3));
  const faces=[];
  for(let i=0;i<mesh.triangles.length;i+=3) {
    const ids=mesh.triangles.subarray(i,i+3);
    const [a,b,c]=Array.from(ids,id=>meshPoints[id]);
    if(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[0]-c[0]),Math.abs(b[0]-c[0]))>7 ||
      Math.max(Math.abs(a[1]-b[1]),Math.abs(a[1]-c[1]),Math.abs(b[1]-c[1]))>7) continue;
    const lon=(a[0]+b[0]+c[0])/3,lat=(a[1]+b[1]+c[1])/3;
    const h=elevation(lon,lat), slope=elevation(lon-.6,lat+.55)-elevation(lon+.6,lat-.55);
    const shade=noise(lon*.42,lat*.39);
    const index=t=>Math.max(0,Math.min(11,Math.round(t*11)));
    faces.push({ids,turf:index(.41+h*.53+slope*.67+(shade-.5)*.44),water:index(.51+(shade-.5)*.52)});
  }
  const surfaceScale=.75;
  const surface = world.append('foreignObject').attr('width',width).attr('height',height)
    .append('xhtml:canvas').attr('width',width*surfaceScale).attr('height',height*surfaceScale)
    .style('width',width+'px').style('height',height+'px').node().getContext('2d');
  surface.scale(surfaceScale,surfaceScale);
  function surfacePoint(lon,lat) {
    const lambda=lon*Math.PI/180, phi=lat*Math.PI/180;
    return [Math.cos(phi)*Math.cos(lambda),Math.cos(phi)*Math.sin(lambda),Math.sin(phi)];
  }
  const bankColors=['#c2ba9e','#cfc5a9','#dad0b3','#e2d6b9','#ede0c5','#f1e7ce'];

  // Record the same clipped rings used by the top surface for the exposed side faces.
  const coastRings=[];
  let ring=null;
  const coastOutline=d3.geoPath(projection,{
    moveTo(x,y){ring=[[x,y]];},
    lineTo(x,y){if(ring)ring.push([x,y]);},
    closePath(){if(ring?.length>2)coastRings.push(ring);ring=null;}
  });

  function wash(ctx, colors) {
    colors.forEach((color,i)=>ctx.addColorStop(i/(colors.length-1),color));
    return ctx;
  }

  function paintSurface(cx,cy,r,zoom,center,detail) {
    const ctx=surface;
    ctx.clearRect(0,0,width,height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx,cy,r,0,Math.PI*2);
    ctx.clip();
    ctx.fillStyle=wash(ctx.createRadialGradient(cx-r*.29,cy-r*.34,r*.06,cx,cy,r*1.1),
      ['#d6edf0','#bddfe9','#a5ccdf','#87b3cd']);
    ctx.fillRect(0,0,width,height);
    const longitude=center[0]*Math.PI/180, latitude=center[1]*Math.PI/180;
    const sinLon=Math.sin(longitude),cosLon=Math.cos(longitude);
    const sinLat=Math.sin(latitude),cosLat=Math.cos(latitude);
    for(let i=0;i<vectors.length;i++) {
      const [vx,vy,vz]=vectors[i], equator=vx*cosLon+vy*sinLon;
      const p=screen[i];
      p[0]=cx+r*(vy*cosLon-vx*sinLon);
      p[1]=cy+r*(equator*sinLat-vz*cosLat);
      p[2]=equator*cosLat+vz*sinLat;
    }
    const water=skyTones.map(()=>new Path2D()), turf=mintTones.map(()=>new Path2D());
    function facet(path,a,b,c) {
      // Tiny curved corners soften the molded triangular facets.
      path.moveTo(a[0]*.93+c[0]*.07,a[1]*.93+c[1]*.07);
      path.quadraticCurveTo(a[0],a[1],a[0]*.93+b[0]*.07,a[1]*.93+b[1]*.07);
      path.lineTo(b[0]*.93+a[0]*.07,b[1]*.93+a[1]*.07);
      path.quadraticCurveTo(b[0],b[1],b[0]*.93+c[0]*.07,b[1]*.93+c[1]*.07);
      path.lineTo(c[0]*.93+b[0]*.07,c[1]*.93+b[1]*.07);
      path.quadraticCurveTo(c[0],c[1],c[0]*.93+a[0]*.07,c[1]*.93+a[1]*.07);
      path.closePath();
    }
    for(const {ids,turf:landTone,water:seaTone} of faces) {
      const a=screen[ids[0]],b=screen[ids[1]],c=screen[ids[2]];
      if(Math.min(a[2],b[2],c[2])<0 ||
        Math.max(a[0],b[0],c[0])<0 || Math.min(a[0],b[0],c[0])>width ||
        Math.max(a[1],b[1],c[1])<0 || Math.min(a[1],b[1],c[1])>height) continue;
      facet(water[seaTone],a,b,c);
      facet(turf[landTone],a,b,c);
    }
    ctx.globalAlpha=.39;
    for(let i=0;i<water.length;i++) {
      ctx.fillStyle=skyTones[i];
      ctx.fill(water[i]);
    }
    ctx.globalAlpha=1;
    const geometry=zoom>.64&&detail?land:reducedLand;
    coastRings.length=0;
    coastOutline(geometry);
    const coast=new Path2D();
    for(const points of coastRings) {
      coast.moveTo(...points[0]);
      for(let i=1;i<points.length;i++) coast.lineTo(...points[i]);
      coast.closePath();
    }
    const depth=7+zoom*15;
    ctx.lineJoin='round';
    ctx.lineWidth=8+zoom*24;
    ctx.strokeStyle='#c3e0cf70';
    ctx.stroke(coast);
    ctx.save();
    ctx.translate(depth*.57,depth*.94);
    ctx.shadowColor='#59878645';
    ctx.shadowBlur=5+zoom*5;
    ctx.fillStyle='#729b9557';
    ctx.fill(coast);
    ctx.restore();
    const sideFaces=bankColors.map(()=>new Path2D());
    for(const points of coastRings) {
      for(let i=0;i<points.length;i++) {
        const [x,y]=points[i], [u,v]=points[(i+1)%points.length];
        const dx=u-x,dy=v-y, distance=Math.hypot(dx,dy);
        if(distance<.35)continue;
        const orientation=(dy*.83-dx*.56)/distance;
        const pigment=Math.max(0,Math.min(5,Math.round(2.35+orientation*2.45+Math.sin((x+y)*.38)*.3)));
        const side=sideFaces[pigment];
        const delta=depth*(.86+.14*Math.sin(x*.031+y*.026));
        const end=depth*(.86+.14*Math.sin(u*.031+v*.026));
        side.moveTo(x,y);
        side.lineTo(u,v);
        side.lineTo(u+end*.4,v+end);
        side.lineTo(x+delta*.4,y+delta);
        side.closePath();
      }
    }
    for(let i=0;i<sideFaces.length;i++) {
      ctx.fillStyle=bankColors[i];
      ctx.fill(sideFaces[i]);
    }
    // Molded shelves step out from the upper cap at the shore.
    ctx.save();
    ctx.translate(depth*.25,depth*.59);
    ctx.fillStyle='#d9d7b5';
    ctx.fill(coast);
    ctx.strokeStyle='#eee4c9';
    ctx.lineWidth=1.1+zoom*1.4;
    ctx.stroke(coast);
    ctx.restore();
    ctx.fillStyle=wash(ctx.createLinearGradient(cx-r*.6,cy-r,cx+r*.4,cy+r),
      ['#d5e8c8','#b8d6b3','#9fc5aa','#89b49e']);
    ctx.fill(coast);
    ctx.clip(coast);
    ctx.globalAlpha=.55;
    for(let i=0;i<turf.length;i++) {
      ctx.fillStyle=mintTones[i];
      ctx.fill(turf[i]);
    }
    ctx.globalAlpha=1;
    ctx.strokeStyle='#f0e9ce';
    ctx.lineWidth=2.6+zoom*4;
    ctx.stroke(coast);
    const shade=ctx.createRadialGradient(cx-r*.31,cy-r*.42,r*.16,cx,cy,r);
    shade.addColorStop(0,'#fff5de46');
    shade.addColorStop(.58,'#f9eabb00');
    shade.addColorStop(1,'#658e7345');
    ctx.globalAlpha=1-zoom*.72;
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,width,height);
    if(zoom>.53) {
      ctx.globalAlpha=Math.min(1,(zoom-.53)*2.4)*.85;
      ctx.lineWidth=2.1+zoom*1.9;
      ctx.strokeStyle='#75bac0';
      ctx.beginPath();
      const river=[[110.3,30.9],[111.4,30.5],[112.2,30.1],[113,30.5],[114.3,30.6],
        [115.5,29.9],[116.1,29.8],[117.2,30.1],[118.2,31.1],[118.8,32],[119.7,32.1],
        [120.3,32],[121.1,31.7],[121.9,31.35]];
      for(let i=0;i<river.length;i++) {
        const [x,y]=projection(river[i]);
        if(!i) ctx.moveTo(x,y);
        else ctx.quadraticCurveTo(x-3,y-4,x,y);
      }
      ctx.stroke();
    }
    ctx.restore();
    return coast;
  }
  const markers = world.append('g');
  const vegetation = d3.range(43).map((_,i)=>({
    point:[range(54,145),range(16,72)], size:range(.9,1.66), type:i%3, tilt:range(-14,14)
  })).concat([
    {point:[116.1,36],size:.81,type:0,tilt:-6},
    {point:[116.7,36.1],size:.98,type:2,tilt:6},
    {point:[115.65,35.86],size:.66,type:1,tilt:-3},
    {point:[116.3,26.6],size:.72,type:2,tilt:-7},
    {point:[115.56,26.4],size:.86,type:0,tilt:2}
  ]).filter(d=>isLand(d.point));
  const trees = markers.selectAll('g').data(vegetation).join('g').each(function(d) {
    const tree=d3.select(this);
    const tip=range(-2.4,2.4), height=range(8.5,14);
    tree.append('ellipse').attr('class','tree-shadow').attr('cx',4).attr('cy',1)
      .attr('rx',8).attr('ry',2.7).attr('fill','#73968672');
    const growth=tree.append('g');
    path(growth,`M-1.2,2 Q0,-5 ${tip-1},${-height} L${tip+1},${-height} Q2,-4 1.4,2Z`,'#ac9573');
    const crownRadius=d.type===1?4.7:6.9;
    const crownHeight=d.type===1?8.2:d.type===2?4.9:6.4;
    const crownY=-height-2.7;
    const colors=[['#80ab91','#a5c9a7','#c7dfb9'],['#82a99c','#a1c5ad','#c1dbbe'],['#88a990','#aecaa9','#d5e2bd']][d.type];
    const edge=d3.range(7).map(i=>{
      const a=i*Math.PI*2/7, waviness=range(.87,1.12);
      return [tip+crownRadius*Math.cos(a)*waviness,crownY+crownHeight*Math.sin(a)*waviness];
    });
    path(growth,cloudOutline(edge),colors[0]);
    const light=[tip-crownRadius*.25,crownY-crownHeight*.24];
    for(let i=0;i<edge.length;i++) {
      const a=edge[i],b=edge[(i+1)%edge.length];
      const inset=([x,y])=>[light[0]+.86*(x-light[0]),light[1]+.86*(y-light[1])];
      path(growth,cloudOutline([light,inset(a),inset(b)]),colors[i>=3&&i<=5?2:1])
        .attr('opacity',i<3?.55:.86);
    }
  });
  // Shanghai Tower in Lujiazui, WGS84. The marker stays at the real coordinate;
  // the deliberately enlarged miniature can be inset from the generalized coast.
  const target = [121.50127,31.23550];
  const locator=world.append('g');
  const tether=path(locator,'','none').attr('stroke','#f5f0da').attr('stroke-width',1.6)
    .attr('stroke-dasharray','2.5 3').attr('stroke-linecap','round');
  const site=locator.append('circle').attr('r',3.3).attr('fill','#fff8e8').attr('stroke','#7fa18e')
    .attr('stroke-width',1);
  function groundPosition(coast,x,y,magnification) {
    const footprint=[[-89,1],[-64,-13],[-25,-23],[14,-23],[54,-19],[81,-10],
      [93,0],[76,13],[40,22],[-9,26],[-52,21],[-76,13],[0,0]];
    function fits(offset) {
      return footprint.every(([u,v])=>surface.isPointInPath(coast,
        (x-offset+u*magnification)*surfaceScale,(y+offset*.13+v*magnification)*surfaceScale));
    }
    if(fits(0)) return {x,y};
    for(let offset=5;offset<=245;offset+=5) {
      if(!fits(offset)) continue;
      let low=offset-5,high=offset;
      for(let i=0;i<5;i++) {
        const middle=(low+high)/2;
        if(fits(middle)) high=middle;
        else low=middle;
      }
      return {x:x-high,y:y+high*.13};
    }
    return null;
  }
  const pin = world.append('g');
  window.drawShanghaiCity(pin);
  const label = pin.append('g').attr('transform','translate(43,-62)');
  path(label,'M1,10 Q-8,21 -19,24 L4,1Z','#f7ebda');
  rect(label,'#f7ebda',0,-14,88,29).attr('rx',8).attr('stroke','#fff2dc').attr('stroke-width',.48);
  label.append('text').attr('x',44).attr('y',5).attr('text-anchor','middle')
    .attr('fill','#51483a').attr('font-family','Georgia,serif').attr('font-size',16).text('Shanghai');
  const cloudDeck = opening.append('g').attr('display','none');
  const distantClouds=cloudDeck.append('g');
  const nearClouds=cloudDeck.append('g');
  cloudBank(distantClouds,d3.range(21).map(()=>({x:range(-330,1710),y:range(-100,1000),scale:range(.85,1.95)})));
  cloudBank(nearClouds,d3.range(14).map(()=>({x:range(-300,1700),y:range(-100,950),scale:range(1.3,2.25)})));
  const wisps = opening.append('g');
  cloudBank(wisps,[
    {x:397,y:425,scale:.52},{x:1012,y:463,scale:.34},
    {x:666,y:163,scale:.54},{x:1122,y:592,scale:.62},{x:304,y:247,scale:.31}
  ]);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let start = null;
  let clock = 0;
  let previousFrame = -Infinity;
  let paintedIdle = false;
  let frameCost=0;
  let fullDetail=true;
  const cover = d3.select('#opening');
  cover.on('click.opening', begin).on('keydown.opening', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      begin();
    }
  });

  const flight = d3.timer(t => {
    clock = t;
    if (start === null) {
      world.attr('transform',`translate(0,${reduced ? 0 : 9*Math.sin(t/1900)})`);
      if (paintedIdle) return;
      paintedIdle = true;
    } else {
      if (t-previousFrame<15) return;
      previousFrame=t;
    }
    const elapsed = start === null ? 0 : (t - start) / 1000;
    const zoom = d3.easeSinInOut(Math.min(1, elapsed / 5.08));
    const dive = d3.easeCubicIn(Math.max(0,Math.min(1,(elapsed - 5.08) / 7.5)));
    const scale = cameraRadius(zoom) + 1600 * dive;
    const center = [d3.interpolateNumber(104,88+dive*10)(zoom),
      d3.interpolateNumber(27,13+dive*11)(zoom)];
    projection.rotate([-center[0],-center[1]]).translate([720,410]).scale(scale);
    // Track Shanghai off the center of the sphere, keeping the curved ocean limb in frame.
    const [cityX,cityY]=projection(target);
    const globeCenter=[710+(612-cityX)*zoom,410+(548-cityY)*zoom];
    projection.translate(globeCenter);
    if (start !== null) world.attr('transform',`translate(0,${reduced ? 0 : 9*Math.sin(start/1900)*(1-zoom)})`);
    const renderStart=performance.now();
    const coast=paintSurface(globeCenter[0],globeCenter[1],scale,zoom,center,fullDetail);
    if(start===null)document.querySelector('#opening-poster')?.remove();
    const renderCost=performance.now()-renderStart;
    frameCost=frameCost*.88+renderCost*.12;
    if(start!==null && frameCost>18) fullDetail=false;
    const visible = point => d3.geoDistance(center,point)<1.49;
    trees.attr('opacity',1-Math.max(0,zoom-.72)*1.2)
      .attr('display',d=>visible(d.point)?null:'none')
      .attr('transform',d=>{
        const [x,y]=projection(d.point);
        const tangent=Math.atan2(x-globeCenter[0],Math.max(80,globeCenter[1]-y+scale*.43))*180/Math.PI;
        return `translate(${x},${y}) rotate(${tangent*(1-zoom)*.72+d.tilt}) scale(${d.size*Math.pow(scale/233,.25)})`;
      });
    const cityProgress=phase(zoom,.10,.81);
    const [siteX,siteY]=projection(target);
    const incidence=Math.max(0,Math.cos(d3.geoDistance(center,target)));
    const cityScale=1.13*(scale/2160)*Math.sqrt(incidence);
    const ground=groundPosition(coast,siteX,siteY,cityScale);
    pin.attr('visibility',ground?'visible':'hidden').attr('opacity',cityProgress);
    if(ground) pin.attr('transform',`translate(${ground.x},${ground.y}) scale(${cityScale})`);
    const showLocator=ground && Math.abs(ground.x-siteX)>8;
    locator.attr('opacity',showLocator?phase(zoom,.52,.91)*.8:0);
    site.attr('cx',siteX).attr('cy',siteY);
    if(showLocator) tether.attr('d',`M${ground.x},${ground.y+13*cityScale} Q${siteX-18},${siteY+15} ${siteX},${siteY}`);
    label.attr('opacity',phase(zoom,.51,.9));
    world.select('foreignObject').style('filter',zoom>.35?`blur(${phase(zoom,.35,.96)*1.35}px)`:null);
    const mist = d3.easeCubicInOut(Math.max(0,Math.min(1,(elapsed - 5.3)/4.2)));
    cloudVeil.style.opacity=String(phase(elapsed,11.225,12.375));
    wisps.attr('opacity',.76*(1-zoom)).attr('transform',`translate(${14*Math.sin(t/4100)},${5*Math.sin(t/2600)})`);
    cloudDeck.attr('display',mist>0?null:'none').attr('opacity',mist);
    distantClouds.attr('transform',`translate(${-dive*280-4*elapsed},${-dive*170}) scale(${1+dive*.33})`);
    nearClouds.attr('display',mist>.22?null:'none').attr('opacity',Math.max(0,(mist-.22)/.78))
      .attr('transform',`translate(${-dive*510-11*elapsed},${-dive*302}) scale(${1+dive*.76})`);
    if (start !== null && elapsed >= 12.65) reveal();
  });

  function begin() {
    if(start!==null)return;
    start = clock;
    cover.on('.opening',null).style('cursor','wait');
    d3.select('#opening-prompt').transition().duration(400).style('opacity',0);
    if (reduced||cover.node().dataset.dressing) reveal();
  }

  function reveal() {
    flight.stop();
    cloudVeil.style.opacity='1';
    window.enterIsland(cover.node(),reduced||!!cover.node().dataset.dressing);
  }
  cover.node().dataset.ready='true';
  if(cover.node().dataset.enterRequested)requestAnimationFrame(begin);
  }
})();

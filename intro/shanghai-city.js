(() => {
  const materials = {
    ochre: ['#f2daba','#e3bf98','#c5a182','#a18470','#c2a581','#f5e3c6'],
    rose: ['#f0d1c3','#dfb3a7','#c49789','#a4837b','#c4a094','#f7deca'],
    cream: ['#f6ecd0','#e7d9b8','#c7b796','#a39883','#d2c29c','#faf0d6'],
    stone: ['#dfe5ce','#c4d5bc','#a7bda9','#879d91','#b3c7ae','#eff0da'],
    glass: ['#d5e5e5','#b4d2d9','#8fb9c7','#779ba8','#a5c6d0','#e9eeea']
  };
  const landmarks = [
    {id:'pearl',x:-30,y:2,width:19,height:91},
    {id:'jinmao',x:-10,y:-6,width:15,height:70},
    {id:'tower',x:11,y:-3,width:20,height:108},
    {id:'financial',x:29,y:1,width:19,height:92}
  ];

  function outline(points) {
    return 'M'+points.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join('L')+'Z';
  }
  function shape(host, points, fill) {
    return host.append('path').attr('d',outline(points)).attr('fill',fill);
  }
  function trace(host,d,stroke,width,opacity=1) {
    return host.append('path').attr('d',d).attr('fill','none').attr('stroke',stroke)
      .attr('stroke-width',width).attr('opacity',opacity).attr('stroke-linecap','round');
  }
  function paletteBetween(a,b,t) {
    return d3.interpolateLab(a,b)(t);
  }

  function paintedFace(host, corners, colors, random, rows, columns) {
    const point=(u,v)=>{
      const [a,b,c,d]=corners;
      return [
        (a[0]*(1-u)+b[0]*u)*(1-v)+(d[0]*(1-u)+c[0]*u)*v,
        (a[1]*(1-u)+b[1]*u)*(1-v)+(d[1]*(1-u)+c[1]*u)*v
      ];
    };
    shape(host,corners,colors[0]);
    for(let row=0;row<rows;row++) {
      for(let col=0;col<columns;col++) {
        const u=col/columns,v=row/rows;
        const du=(.71+random()*.27)/columns,dv=(.54+random()*.42)/rows;
        const segment=[point(u,v+.12*dv),point(u+du,v),point(u+du,v+dv*.64),
          point(u+du*.26,v+dv),point(u,v+dv*.85)];
        shape(host,segment,paletteBetween(colors[0],colors[1],random()*.77+.12))
          .attr('opacity',.34+random()*.33);
      }
    }
  }

  function model(host,d,random) {
    const c=materials[d.material];
    function volume(parent,w,depth,h,roof) {
      const l=-w/2,r=w/2,z=-h, dx=depth*.58, dy=depth*.48;
      const front=[[l,z],[r,z],[r,0],[l,0]];
      const side=[[r,z],[r+dx,z-dy],[r+dx,-dy],[r,0]];
      const top=[[l,z],[l+dx,z-dy],[r+dx,z-dy],[r,z]];
      const rows=Math.max(3,Math.round(h/2.2));
      paintedFace(parent,side,[c[2],c[3]],random,rows,2);
      paintedFace(parent,front,[c[1],c[0]],random,rows,3);
      paintedFace(parent,top,[c[4],c[0]],random,2,3);
      trace(parent,`M${l},-.1 L${l},${z} L${l+dx},${z-dy}`,c[5],.51,.55);
      trace(parent,`M${r},-.1 L${r},${z}`,c[3],.39,.61);
      for(let n=0;n<rows-1;n++) {
        const y=z+2.1+n*(h-3)/rows;
        for(let bay=0;bay<Math.max(2,Math.round(w/2.3));bay++) {
          if(random()<.17) continue;
          const bays=Math.max(2,Math.round(w/2.3));
          const x=l+(bay+.37)*w/bays;
          trace(parent,`M${x},${y} l${w/bays*.39},-.12`,random()<.24?c[5]:c[3],.34+random()*.32,.5+random()*.31);
        }
      }
      if(roof==='gable'||roof==='mansard'||roof==='cupola') {
        const ridge=[l+w*.47,z-(roof==='cupola'?w*.72:w*.38)];
        const back=[ridge[0]+dx,ridge[1]-dy];
        shape(parent,[[l,z],ridge,[r,z]],c[4]);
        paintedFace(parent,[ridge,back,[r+dx,z-dy],[r,z]],[c[2],c[4]],random,3,3);
        trace(parent,`M${l},${z}L${ridge[0]},${ridge[1]}L${back[0]},${back[1]}`,c[5],.55,.9);
        if(roof==='cupola') trace(parent,`M${ridge[0]},${ridge[1]}v-2.2`,c[3],.5);
      } else {
        const inset=roof==='stepped'?.22:.14, upper=roof==='stepped'?2.8:1.05;
        const lip=[[l+w*inset,z-upper],[r-w*inset,z-upper],[r-w*inset,z],[l+w*inset,z]];
        paintedFace(parent,lip,[c[0],c[1]],random,2,3);
        trace(parent,`M${l+w*inset},${z-upper}h${w*(1-2*inset)}`,c[5],.51,.84);
      }
    }
    volume(host,d.width,d.depth,d.height,d.roof);
    const [offset,w,h]=d.annex;
    volume(host.append('g').attr('transform',`translate(${offset},1.1)`),w,d.depth*.65,h,'terrace');
  }

  function precinct(city,random) {
    const coast='M-87,1 Q-73,-11 -49,-17 Q-30,-25 -11,-21 Q15,-19 32,-22 Q57,-18 69,-13 Q83,-10 91,-2 Q91,4 81,8 Q65,16 49,17 Q18,23 -10,20 Q-36,24 -58,17 Q-78,12 -87,1Z';
    city.append('path').attr('d',coast).attr('transform','translate(1,6)').attr('fill','#bdaf90');
    city.append('path').attr('d',coast).attr('transform','translate(0,3)').attr('fill','#d6c9aa');
    city.append('path').attr('d',coast).attr('fill','#a9c59b');
    trace(city,'M-87,1 Q-77,12 -57,17 Q-33,23 -10,20 Q20,23 49,17 Q75,14 90,2','#f2dfa9',2.2);
    trace(city,'M-82,2 C-59,1 -54,9 -26,8 S17,5 34,5 S61,11 84,0','#efe1b5',3.1);
    trace(city,'M-48,-14 Q-26,1 -27,18 M10,-18 Q-3,1 9,18 M60,-12 Q41,1 49,15','#dbd1a0',1.75);
    for(let i=0;i<80;i++) {
      const a=random()*2*Math.PI, r=Math.sqrt(random())*.9;
      const x=Math.cos(a)*84*r, y=Math.sin(a)*20*r;
      trace(city,`M${x},${y}q1,-.35 ${1+random()*2},-.4`,random()<.55?'#e1d29c':'#889e62',.3+random()*.38,.67);
    }
  }

  window.drawShanghaiCity = function(host) {
    const city=host.append('g').attr('data-city-model','shanghai');
    const random=d3.randomLcg(94.72);
    precinct(city,random);
    const district=window.shanghaiDistrict.map(building=>({...building,draw:'district'}));
    const featured=landmarks.map(building=>({...building,draw:'landmark'}));
    const trees=[[-80,5],[-71,9],[-57,14],[-39,17],[-24,16],[-17,20],[-1,19],[19,20],
      [35,16],[53,16],[69,12],[80,7],[-16,-10],[39,1],[-38,2],[-67,-5]]
      .map(([x,y])=>({x,y,draw:'tree'}));
    for(const d of district.concat(featured)) {
      const cast=Math.min(23,1+d.height*.20);
      shape(city,[[d.x-d.width*.44,d.y],[d.x+d.width*.44,d.y-1],
        [d.x+cast,d.y+cast*.38],[d.x+cast*.65,d.y+cast*.52]],'#66774f').attr('opacity',.19);
    }
    for(const d of district.concat(featured,trees).sort((a,b)=>a.y-b.y)) {
      const item=city.append('g').attr('transform',`translate(${d.x},${d.y})`);
      if(d.draw==='landmark') {
        item.attr('data-building',d.id).html(window.shanghaiLandmarks[d.id].markup);
      } else if(d.draw==='district') {
        item.attr('data-building',d.id);
        model(item,d,random);
      } else {
        const h=2.8+random()*3.2;
        trace(item,'M0,0 l.3,-3.5','#8f7950',.61);
        shape(item,[[0,-h-1],[-2.5,-h*.56],[-2.2,-1],[.1,-.7],[2.7,-2.1],[1.7,-h]],'#69884b');
        shape(item,[[0,-h-1],[-2.5,-h*.56],[-1.5,-h*.34],[.2,-h*.55],[1.4,-h+.28]],'#a4b767');
        trace(item,'M-1.8,-2.5l.65,-.9','#c3cd83',.52);
      }
    }
  };
})();

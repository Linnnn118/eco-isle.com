(() => {
  const T=THREE;
  const {smoothstep,lerp}=T.MathUtils;
  const up=new T.Vector3(0,1,0);
  const forward=new T.Vector3(1,0,0);
  const outward=new T.Vector3(0,0,1);
  
  
  const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  window.wetlandClimbPoint=t=>{
    const angle=t*Math.PI*3.6;
    const radius=.049+.058*T.MathUtils.smoothstep(t,0,.65)-.052*T.MathUtils.smoothstep(t,.80,.98);
    return new T.Vector3(.66*t+.77*radius*Math.cos(angle),.10+.79*t-.64*radius*Math.cos(angle),radius*Math.sin(angle));
  };

  function motionBuffer(model,copy=true){
    const geo=model.geometry;
    geo.computeBoundingSphere();
    geo.boundingSphere.radius+=.95;
    geo.boundingBox=null;
    const position=geo.attributes.position;
    position.setUsage(T.DynamicDrawUsage);
    if(model.morphTargetInfluences)model.morphTargetInfluences.fill(0);
    if(copy)return {position,rest:position.array.slice()};
  }

  function heightSampler(anchor,item,ground){
    if(item.pose==='swim')return ()=>anchor.y;
    if(item.surface==='reed')return ()=>anchor.y-.004;
    if(item.surface!=='rock'&&item.surface!=='brook')return ground;
    return (x,z)=>{
      const dx=(x-anchor.x)/.55,dz=(z-anchor.z)/.35;
      const squared=dx*dx+dz*dz;
      const stone=anchor.y-.195+.22*Math.sqrt(Math.max(0,1-squared));
      return squared<=1?Math.max(stone,ground(x,z)):ground(x,z);
    };
  }

  // A cubic starts along the current gaze and ends along the travel tangent.
  // Wall crawlers use the same curve in the local XY plane.
  window.islandStepCurve=(p,a,b,t,yaw,wall=false)=>{
    const dx=b.x-a.x,dy=wall?b.y-a.y:a.z-b.z;
    const length=Math.hypot(dx,dy);
    if(length<.0001)return yaw;
    const angle=Math.atan2(dy,dx),delta=turn(yaw,angle);
    const lead=Math.min(.32,length*.36),bend=Math.sin(delta*.5)*lead;
    const x1=lead*Math.cos(yaw),y1=lead*Math.sin(yaw);
    const x2=.71*dx+bend*dy/length,y2=.71*dy-bend*dx/length;
    const u=1-t;
    const coord=(x,y,z)=>3*u*u*t*x+3*u*t*t*y+t*t*t*z;
    const tangent=(x,y,z)=>u*u*x+2*u*t*(y-x)+t*t*(z-y);
    p.x=a.x+coord(x1,x2,dx);
    if(wall)p.y=a.y+coord(y1,y2,dy);
    else p.z=a.z-coord(y1,y2,dy);
    return Math.atan2(tangent(y1,y2,dy),tangent(x1,x2,dx));
  };

  function tracks(origin,surface,waterDistance,creek,radius,wall){
    const from=origin.clone(),dest=origin.clone(),next=origin.clone();
    let timeUntilMove=.35+Math.random()*1.3;
    let elapsed=0,duration=0,length=0;
    function valid(a,b){
      if(wall||surface==='reed')return true;
      for(let i=1;i<=5;i++){
        const x=lerp(a.x,b.x,i/5),z=lerp(a.z,b.z,i/5);
        const d=waterDistance(x,z);
        if(surface==='water'&&d>1.03)return false;
        if(surface==='mud'&&(d<.82||d>1.55))return false;
        if(!['mud','water','brook'].includes(surface)&&
            (d<1.02||z<-112&&Math.abs(creek(z)-x)<1.7))return false;
      }
      return true;
    }
    let initialYaw=0;
    return (dt,position,yaw)=>{
      if(elapsed>=duration){
        timeUntilMove-=dt;
        if(timeUntilMove>0)return null;
        initialYaw=yaw;
        from.copy(position);
        for(let attempt=0;attempt<12;attempt++){
          const angle=Math.random()*Math.PI*2,r=radius*(.44+Math.random()*.56);
          next.set(origin.x+Math.cos(angle)*r,origin.y,origin.z+Math.sin(angle)*r);
          if(wall)next.set(origin.x+Math.cos(angle)*r*.66,origin.y+Math.sin(angle)*r,origin.z);
          if(next.distanceToSquared(from)<radius*radius*.11||!valid(from,next))continue;
          dest.copy(next);
          length=dest.distanceTo(from);
          elapsed=0;
          duration=wall? .65+length*2.8:1.1+length*(1.35+Math.random()*.7);
          timeUntilMove=.35+Math.random()*2.0+(Math.random()<.22?1.6:0);
          break;
        }
        if(elapsed>=duration){timeUntilMove=.45;return null;}
      }
      elapsed=Math.min(duration,elapsed+dt);
      const progress=elapsed/duration;
      return {from,dest,progress,length,initialYaw,t:smoothstep(progress,0,1)};
    };
  }

  // Resample a widening spiral by arc length. The last bend opens
  // towards +X so the snout can reach the mouth of a real gap.
  function coilCentersFor(length,width,count){
    const turns=Math.max(.92,Math.min(2.1,Math.sqrt(length/(width*8.8))-.38));
    const path=new T.CatmullRomCurve3(Array.from({length:101},(_,i)=>{
      const u=i/100,a=(u-1)*turns*2*Math.PI,r=.32+.68*u;
      return new T.Vector3(r*Math.cos(a)+.28*u**18,0,r*Math.sin(a));
    }));
    const scale=length/path.getLength();
    return path.getSpacedPoints(count).map((p,i)=>{
      const t=i/count;
      p.multiplyScalar(scale);
      p.y=width*(.2+.8*smoothstep(t,0,.65))+.004+.028*t**12;
      return p;
    });
  }

  // Rebuilding the island rebinds existing meshes, sometimes twice for a
  // land/water pair. Never treat the last animated pose as the bind pose.
  const snakeRest=new WeakMap();
  function snakeAnimation(model,item,{ground,waterDistance,creek}){
    const ringCount=item.id==='SHW034'?144:80,radialCount=16;
    const geo=model.geometry;
    const {position,normal:normals}=geo.attributes;
    if(!snakeRest.has(geo)){
      snakeRest.set(geo,{rest:position.array.slice(),restNormals:normals.array.slice()});
    }
    const {rest,restNormals}=snakeRest.get(geo);
    position.array.set(rest);
    normals.array.set(restNormals);
    position.needsUpdate=normals.needsUpdate=true;
    motionBuffer(model,false);
    normals.setUsage(T.DynamicDrawUsage);
    const origin=model.position.clone(),scale=model.scale.x;
    const wrap=item.pose==='wrap';
    const baseCoiled=['coil','hidden'].includes(item.bindPose||item.pose);
    const coiled=baseCoiled||wrap;
    const width=item.id==='SHW034'?.050:item.shape==='thick'||item.shape==='viper'?.103:item.shape==='slender'?.045:.070;
    const variant=Math.sin(Number(item.id.slice(3))*1.81);
    const curve=new T.CatmullRomCurve3(Array.from({length:31},(_,i)=>{
      const t=i/30,a=t*9.6,r=.18+t*.42;
      if(wrap)return wetlandClimbPoint(t);
      if(coiled){
        const y=item.id==='SHW045'?width*(.20+.80*smoothstep(t,0,.65))+.095*t**14:width+t*t*.13;
        return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r*.76);
      }
      return new T.Vector3(t*1.64-.83,width+t**8*.1,Math.sin(t*8+variant)*(.21-t*.07));
    }));
    const oldCenters=[],newCenters=[],oldFrames=[],newFrames=[];
    const frame=()=>[new T.Vector3(),new T.Vector3(),new T.Vector3()];
    function setFrame(axes,tangent){
      axes[0].copy(tangent).normalize();
      axes[2].crossVectors(axes[0],up).normalize();
      axes[1].crossVectors(axes[2],axes[0]);
    }
    for(let i=0;i<=ringCount;i++){
      const t=i/ringCount;
      oldCenters.push(curve.getPointAt(t));
      newCenters.push(new T.Vector3());
      oldFrames.push(frame());
      newFrames.push(frame());
      setFrame(oldFrames[i],curve.getTangentAt(t));
    }
    let restLength=0;
    for(let i=1;i<=ringCount;i++)restLength+=oldCenters[i].distanceTo(oldCenters[i-1]);
    const coilCenters=coilCentersFor(restLength,width,ringCount);
    const snoutLength=width*(item.shape==='viper'?1.10:item.shape==='thick'?1.07:item.shape==='slender'?.95:1)*2.28;
    model.userData.coilReach=(coilCenters[ringCount].x+snoutLength*.48)*scale;
    const snoutBasis=new T.Matrix4();
    // Tube triangles repeat ring vertices after merging. Match the tessellation's six indices per quad.
    const rings=Uint8Array.from({length:position.count},(_,i)=>{
      const row=Math.floor(i/(radialCount*6));
      if(row>=ringCount)return ringCount;
      const corner=i%6;
      return row+(corner===1||corner===3||corner===4?1:0);
    });
    const delta=new T.Vector3(),basis=new T.Vector3();
    const offsets=new Float32Array(rest.length),directions=new Float32Array(rest.length);
    for(let i=0;i<rings.length;i++){
      const ring=rings[i],axes=oldFrames[ring],j=i*3;
      delta.fromArray(rest,j).sub(oldCenters[ring]);
      basis.fromArray(restNormals,j);
      for(let axis=0;axis<3;axis++){
        offsets[j+axis]=delta.dot(axes[axis]);
        directions[j+axis]=basis.dot(axes[axis]);
      }
    }
    // Resolve terrain contact after the island has applied collision corrections.
    // Both crawlers of the brook snake share the same undistorted rest mesh.
    model.userData.resetSnake=()=>{
      position.array.set(rest);normals.array.set(restNormals);
      position.needsUpdate=normals.needsUpdate=true;
    };
    const lift=new Float32Array(ringCount+1);
    const bottom=new Uint32Array(ringCount+1);
    model.userData.fitSnake=()=>{
      const p=model.position,c=Math.cos(model.rotation.y),s=Math.sin(model.rotation.y),a=position.array;
      lift.fill(0);
      let moved=false;
      // Sample the lowest vertex of each cross-section instead of every triangle.
      bottom.fill(0xffffffff);
      for(let i=0;i<rings.length;i+=3){
        const k=rings[i];
        if(bottom[k]===0xffffffff||a[i*3+1]<a[bottom[k]*3+1])bottom[k]=i;
      }
      for(const i of bottom){
        if(i===0xffffffff)continue;
        const j=i*3,x=a[j]*scale,z=a[j+2]*scale;
        const gap=(ground(p.x+x*c+z*s,p.z-x*s+z*c)+.0015-p.y)/scale-a[j+1];
        if(gap>lift[rings[i]]){lift[rings[i]]=gap;moved=true}
      }
      if(!moved)return;
      for(let i=1;i<=ringCount;i++)lift[i]=Math.max(lift[i],lift[i-1]-.025);
      for(let i=ringCount;i>0;i--)lift[i-1]=Math.max(lift[i-1],lift[i]-.025);
      for(let i=0;i<rings.length;i++)a[i*3+1]+=lift[rings[i]];
      position.needsUpdate=true;
    };
    const surface=heightSampler(origin,item,ground);
    const travel=tracks(origin,item.surface,waterDistance,creek,
      item.surface==='rock'||item.surface==='brook'?.60:item.surface==='mud'?.46:.69,false);
    const centerTangent=new T.Vector3();
    let lastMode,previous=0,cycle=variant*5,coilBlend=baseCoiled?1:0,heading=model.rotation.y;
    let journey=0,swimClock=0,amplitude=.065;
    return (time,mode)=>{
      if(previous&&time>=previous&&time-previous<.016&&lastMode===mode)return;
      lastMode=mode;
      if(!previous)model.geometry.boundingBox?.expandByScalar(.85);
      const dt=.54*(previous?Math.min(.075,time-previous):1/60);
      previous=time;
      swimClock+=dt;
      time=swimClock;
      const hiding=['shelter','hide','hibernate'].includes(mode);
      const swimming=item.id==='SHW035'&&mode==='swim';
      let move=wrap||mode==='coil'||hiding||item.id==='SHW042'||item.id==='SHW035'||item.id==='SHW034'?null:travel(dt,model.position,heading);
      if(item.id==='SHW035'&&!swimming&&!hiding){model.position.copy(origin);heading=.2;}
      if(item.id==='SHW042'&&!hiding){
        journey=model.userData.nearBank===false?0:Math.min(1,journey+dt/27);
        const u=smoothstep(journey,0,1);
        model.position.set(origin.x-.87*u,origin.y,origin.z-1.01*u);
        heading=2.28;move=null;
      }
      if(swimming){
        // Keep the full head-to-tail sweep inside the chosen water cell.
        const a=time*.88+variant,reach=Math.min(.20,Math.max(.055,.64-scale));
        model.position.x=origin.x-reach*Math.cos(a);
        model.position.z=origin.z+reach*Math.sin(a);
        heading=a-Math.PI/2;move=null;
      }
      const hunting=mode==='hunt'||mode==='forage'||mode==='stalk';
      if(move){
        heading=window.islandStepCurve(model.position,move.from,move.dest,move.t,move.initialYaw);
      }
      if(wrap)heading=0;
      model.rotation.set(0,heading,0);
      if(!wrap&&!hiding)model.position.y=(hunting?ground:surface)(model.position.x,model.position.z);
      // Coil only when resting/sheltering. A moving snake keeps its full,
      // arc-length-correct body instead of stretching like modelling clay.
      const wantCoil=hiding?1:wrap?0:(hiding||mode==='coil'||mode==='tuck'||(baseCoiled&&!move&&!swimming))?1:0;
      if(hiding)coilBlend=1; else if(wrap)coilBlend=0; else coilBlend+=(wantCoil-coilBlend)*Math.min(1,dt*2.4);
      cycle+=dt*(move?(item.pose==='swim'?13:9):wrap?1.15:.75);
      amplitude+=((move ? .17 : .065)-amplitude)*Math.min(1,dt*4);
      const cos=Math.cos(heading),sin=Math.sin(heading);
      for(let i=0;i<=ringCount;i++){
        const t=i/ringCount,old=oldCenters[i],center=newCenters[i];
        const radius=width*(.20+.80*smoothstep(t,0,.65))*(1-.55*smoothstep(t,.80,.97));
        if(hiding){
          const pulse=time*(mode==='hibernate'?.84:2.1)+variant;
          center.copy(coilCenters[i]).multiplyScalar(1+.014*Math.sin(pulse));
          center.y+=.005*Math.sin(pulse+t)+.012*t**8*(1+Math.sin(pulse));
          center.z+=.025*t**9*Math.sin(pulse*.71);
          continue;
        }
        if(wrap){
          // A small shift along the same sloping branch keeps the coils in contact.
          const climb=(mode==='shelter'?.004:.034)*Math.sin(cycle*.55);
          center.copy(old).addScaledVector(oldFrames[i][0],climb*t*t);
          const rest=.5+.5*Math.sin(time*.72+variant);
          if(t>.84)center.addScaledVector(new T.Vector3(-.64,.53,.52),.065*rest*T.MathUtils.smoothstep(t,.84,1));
          continue;
        }
        if(item.id==='SHW034'){
          const px=origin.x+(old.x*cos+old.z*sin)*scale,pz=origin.z+(-old.x*sin+old.z*cos)*scale;
          center.set(old.x,(surface(px,pz)-model.position.y)/scale+radius+t**9*(.115+.014*Math.sin(time*2)),old.z);
        } else if(swimming){
          // Propagate a bend from neck to tail with fixed segment lengths.
          const bend=(.14+.57*(1-t))*Math.sin(10*t+time*3.7+variant);
          const prev=newCenters[i-1],step=1.64/ringCount;
          const x=i?prev.x+step*Math.cos(bend):-.79;
          const z=i?prev.z+step*Math.sin(bend):-.065*Math.cos(time*3.7+variant);
          center.set(x,-.045+.029*t+.068*t**8+.005*Math.sin(10*t+time*3.7),z);
          continue;
        } else {
          // Travelling wave; the body keeps a constant arc length.
          const flex=Math.sin(8.8*t+cycle);
          const x=t*1.58-.79+.035*flex*Math.cos(8.8*t+cycle);
          const lateralWave=item.id==='SHW042'?Math.sin(t*10+time*1.58)*(.16-.08*t):flex*amplitude*(1.12-.48*t);
          const z=lateralWave;
          const px=model.position.x+(x*cos+z*sin)*scale;
          const pz=model.position.z+(-x*sin+z*cos)*scale;
          // A travelling body follows terrain, never the isolated basking slab.
          const contact=((hunting?ground(px,pz):surface(px,pz))-model.position.y)/scale;
          center.set(x,contact+radius+.009+t**14*(move?.020:.064+.018*Math.sin(time*2.6+variant)),z);
        }
        if(coilBlend>.001){
          const c=coilCenters[i];
          const breathe=1+.016*Math.sin(time*1.55+variant)*(1-.3*t);
          center.x=lerp(center.x,c.x*breathe,coilBlend);
          center.y=lerp(center.y,c.y+.004*Math.sin(time*1.5+t*3+variant),coilBlend);
          center.z=lerp(center.z,c.z*breathe,coilBlend)+coilBlend*(1-t)*.012*Math.sin(time*1.1+variant);
        }
      }
      for(let i=0;i<=ringCount;i++){
        centerTangent.copy(newCenters[Math.min(ringCount,i+1)]).sub(newCenters[Math.max(0,i-1)]);
        setFrame(newFrames[i],centerTangent);
      }
      const tipAxes=newFrames[ringCount];
      (model.userData.snout??=new T.Vector3()).copy(newCenters[ringCount]).addScaledVector(tipAxes[0],snoutLength).addScaledVector(tipAxes[1],-width*.12);
      (model.userData.snoutRotation??=new T.Quaternion()).setFromRotationMatrix(snoutBasis.makeBasis(...tipAxes));
      for(let i=0;i<rings.length;i++){
        const j=i*3,ring=rings[i],axes=newFrames[ring];
        delta.copy(newCenters[ring]);
        basis.set(0,0,0);
        for(let axis=0;axis<3;axis++){
          delta.addScaledVector(axes[axis],offsets[j+axis]);
          basis.addScaledVector(axes[axis],directions[j+axis]);
        }
        position.setXYZ(i,delta.x,delta.y,delta.z);
        normals.setXYZ(i,basis.x,basis.y,basis.z);
      }
      position.needsUpdate=true;
      normals.needsUpdate=true;
    };
  }

  function lizardAnimation(model,item,{ground,waterDistance,creek,mount}){
    const ranges=model.geometry.userData.crawlLegRanges||model.userData.crawlLegRanges;
    if(!ranges)return null;
    const {position,rest:current}=motionBuffer(model);
    const gecko=item.shape==='gecko';
    // Never use a previous animation frame as the next bind pose.
    const rest=model.geometry.userData.crawlerRest??=current;
    position.array.set(rest);
    position.needsUpdate=true;
    model.geometry.computeBoundingSphere();
    model.geometry.boundingSphere.radius+=.45;
    const wall=item.surface==='wall';
    const origin=model.position.clone(),scale=model.scale.x;
    const surface=heightSampler(origin,item,ground);
    const wallPosition=new T.Vector3();
    const yaw=new T.Quaternion().setFromAxisAngle(up,mount?.yaw||0);
    if(wall)origin.set(0,0,0);
    const radius=wall?(mount?.house?.146:.084):item.surface==='reed'?.085:item.surface==='rock'||item.surface==='brook'?.49:.86;
    const travel=tracks(origin,item.surface,waterDistance,creek,radius,wall);
    const wallMount=new T.Quaternion().setFromAxisAngle(forward,Math.PI/2);
    const legByVertex=new Int8Array(position.count).fill(-1);
    const weights=new Float32Array(position.count);
    const legReach=item.shape==='gecko'?.31:item.shape==='skink'?.25:.27;
    const feet=Array.from({length:4},(_,leg)=>{
      const [start,end]=ranges[leg];
      for(let i=start;i<end;i++){
        legByVertex[i]=leg;
        weights[i]=smoothstep(Math.abs(rest[i*3+2]),.085,.302);
      }
      return {x:0,y:0,z:0,baseX:leg%2===0?-.13:.34,baseZ:(leg<2?-1:1)*legReach};
    });
    let heading=wall?Math.PI*.39:model.rotation.y;
    let previous=0,beat=Math.random()*6,activity=0;
    function onSurface(){
      if(wall){
        model.position.copy(wallPosition).applyQuaternion(yaw).add(mount?.point||origin);
        model.quaternion.setFromAxisAngle(outward,heading).multiply(wallMount).premultiply(yaw);
      }else{
        model.position.y=surface(model.position.x,model.position.z);
        model.rotation.set(0,heading,0);
      }
    }
    if(wall)onSurface();
    return (time,mode)=>{
      if(time<previous)previous=0;
      if(previous&&time-previous<.028)return;
      if(!previous)model.geometry.boundingBox?.expandByScalar(.40);
      const dt=previous?Math.min(.075,time-previous):1/60;
      previous=time;
      const move=['alert','hide','shelter','hibernate'].includes(mode)?null:travel(dt*(mode==='shelter'?.34:1),wall?wallPosition:model.position,heading);
      const progress=move?.progress??1;
      if(move){
        const {from,dest,t}=move;
        heading=window.islandStepCurve(wall?wallPosition:model.position,from,dest,t,move.initialYaw,wall);
      }
      onSurface();
      activity=lerp(activity,move?1:0,Math.min(1,dt*10));
      beat+=dt*(move?9.6+Math.min(4,move.length/scale*.55):2.15);
      const cos=Math.cos(heading),sin=Math.sin(heading);
      const distance=(move?.length??0)/scale;
      const stepCount=Math.max(1,Math.ceil(distance/(wall?.34:.72)));
      const envelope=smoothstep(progress,0,.16)*(1-smoothstep(progress,.83,1));
      for(let leg=0;leg<feet.length;leg++){
        const foot=feet[leg];
        const phase=(stepCount*(move?.t??1)+(leg===0||leg===3?0:.5))%1;
        const swing=smoothstep(phase,.53,1);
        // During stance, pulling the toe back matches the advancing torso.
        foot.x=(.265-phase+swing)*Math.min(.39,distance/stepCount)*envelope;
        foot.y=Math.sin(swing*Math.PI)*(wall?.052:.073)*envelope;
        foot.z=Math.sign(foot.baseZ)*Math.sin(swing*Math.PI)*(wall?.032:.063)*envelope;
        if(!wall){
          const x=foot.baseX+foot.x,z=foot.baseZ+foot.z;
          const worldX=(x*cos+z*sin)*scale+model.position.x;
          const worldZ=(-x*sin+z*cos)*scale+model.position.z;
          foot.y+=T.MathUtils.clamp((surface(worldX,worldZ)-model.position.y)/scale-.005,-.048,.052);
        }
      }
      for(let i=0;i<position.count;i++){
        const j=i*3,x=rest[j],y=rest[j+1],z=rest[j+2];
        const leg=legByVertex[i],weight=weights[i];
        if(leg>=0){
          const foot=feet[leg];
          position.setXYZ(i,x+foot.x*weight,y+foot.y*weight,z+foot.z*weight+(gecko?.017*activity*Math.sin(beat-3*x)*(1-weight):0));
        }else{
          const tail=smoothstep(-x,.25,1.13);
          const head=smoothstep(x,.22,.55);
          if(gecko){
            const look=Math.sin(beat*.43)*(.5+.5*Math.sin(beat*.21))*(1-activity);
            const bend=.017*activity*Math.sin(beat-3*x)*(1-tail);
            const lift=.012+.009*Math.sin(beat*.61)+.013*Math.abs(look);
            position.setXYZ(i,x,y+head*lift+.003*Math.sin(beat*.83)*smoothstep(y,.06,.2),
              z+bend+head*.041*look+tail*(.025+.086*activity)*Math.sin(beat*.83-3*tail));
            continue;
          }
          const sway=Math.sin(beat+tail*3)*tail*(.07+.15*activity);
          const alert=(1-activity)*Math.sin(beat*.52);
          position.setXYZ(i,x,Math.max(.005,y+Math.sin(beat*.38)*head*.025+alert*head*.043),z+sway+Math.sin(beat*.37+2)*head*.038+alert*head*.053);
        }
      }
      position.needsUpdate=true;
    };
  }

  window.makeWetlandCrawler=(model,item,context)=>{
    if(['snake','slender','thick','viper'].includes(item.shape))return snakeAnimation(model,item,context);
    if(['gecko','skink','lizard'].includes(item.shape))return lizardAnimation(model,item,context);
    return null;
  };
})();

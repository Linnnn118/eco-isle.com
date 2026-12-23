// Adapted from 1.0 wetland-game.js, batched for editable terrain.
const plantMat=new T.MeshLambertMaterial(),leafGeo=new T.IcosahedronGeometry(1,0)
let vegetation=[]
function grove(){
 for(let m of vegetation)m.dispose?.()
 vegetation=[]
 let seed=369
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),between=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)]
 const ground=height,habitatRandom=random,jitter=random,swatches=a=>a.map(c=>new T.Color(c))
 const stems=[],plants=[],heads=[],branches=[],crowns=[],leafSections=new Map()
    const bark=swatches(['#665337','#806947','#94805a','#a8956d']);
    const foliage=swatches(['#194b36','#2b7046','#318d54','#548849','#86b34e','#c9d676']);
    function tuft(x,z,h,reed=false){
      const y=ground(x,z),angle=habitatRandom()*6.28;
      const color=new T.Color().setHSL(.205+jitter()*.085,.39,.37+jitter()*.2);
      stems.push({x,y:y+h/2,z,sx:reed?.014:.009,sy:h,sz:.013,color});
      for(let j=0;j<3;j++){
        const a=angle+2.1*j,r=reed?.18:.075;
        plants.push({x:x+r*Math.sin(a),z:z+r*Math.cos(a),y:y+h*(.42+j*.18),
          sx:reed?.052:.026,sy:.018,sz:r*1.65,angle:a,tilt:-.45,color});
      }
      if(reed&&jitter()>.07)heads.push({x,y:y+h,z,sx:.044,sy:.17,sz:.037,color:new T.Color('#bdaa76')});
    }
    function leavesAt(x,y,z,r,thickness,count,shade=1){
      const tile=Math.floor(x/21)+','+Math.floor(z/21);
      if(!leafSections.has(tile))leafSections.set(tile,[]);
      const leaves=leafSections.get(tile);
      for(let j=0;j<count*.25;j++){
        const angle=between(0,6.283),rad=Math.sqrt(random())*r;
        const sy=between(.065,.197);
        leaves.push({x:x+Math.cos(angle)*rad,y:y+between(-thickness,thickness)*Math.sqrt(1-rad/r),z:z+Math.sin(angle)*rad,
          sx:sy*.57,sy:sy*.22,sz:sy*between(.83,1.42),angle:between(0,6.28),tilt:between(-.88,.86),roll:between(-.82,.82),
          color:foliage[Math.min(5,Math.floor(random()*4*shade+1.5*(Math.cos(angle+1.4)*.5+.5)))]});
      }
    }
    function bush(x,z,r){
      const y=ground(x,z);
      for(let k=0;k<7;k++){
        const angle=k*Math.PI*2/7,span=between(0,r*.72);
        const s=r*between(.29,.48),xx=x+Math.cos(angle)*span,zz=z+Math.sin(angle)*span,yy=y+s*.75+between(.05,.38);

        leavesAt(xx,yy+s*.29,zz,s*1.37,s*.84,221);
        leavesAt(xx+s*.13,yy+s*.52,zz-s*.07,s*.61,s*.52,91,1.18);
      }
    }
    function tree(x,z,h,width,detailed) {
      const y=ground(x,z),trunkColor=pick(bark);
      const stem=[[x,y-.14,z]];
      const segments=detailed?34:16;
      const lean=h*.030;
      for(let i=1;i<=segments;i++){
        const t=i/segments;
        stem.push([x+Math.sin(i*.73+x)*lean*t,y+h*t*.955,z+Math.cos(i*.61+z)*lean*.9*t]);
        const a=stem[i-1],b=stem[i];

 }
 branches.push({a:stem[0],b:stem[segments],r:h*.036,color:trunkColor})
      // seven crown clusters, each with a dense leaf cloud and a lit crest
      for(let k=0;k<7;k++){
        const a=k*Math.PI*2/7+between(-.42,.42),reach=width*between(.26,.72);
        const bx=x+Math.cos(a)*reach,bz=z+Math.sin(a)*reach,by=y+h*between(.74,1.04);
        const start=stem[Math.floor(segments*(.35+(k%3)*.10))];
        const fork=[start[0]+(bx-start[0])*.52,start[1]+(by-start[1])*.46,start[2]+(bz-start[2])*.52];
        branches.push({a:start,b:fork,r:h*.026,color:trunkColor});
        branches.push({a:fork,b:[bx,by,bz],r:h*.015,color:trunkColor});
        for(let i=0;i<(detailed?6:3);i++){
          const r=width*between(.16,.30),xx=bx+between(-r,r),zz=bz+between(-r,r),yy=by+between(-r*.42,r*.95);
          crowns.push({x:xx,y:yy,z:zz,sx:r*.94,sy:r*.68,sz:r*.93,angle:a,color:pick(foliage)});
          {
            branches.push({a:fork,b:[xx,yy,zz],r:h*.0055,color:trunkColor});
            leavesAt(xx,yy+.20*r,zz,r*1.52,r*.82,120);
            leavesAt(xx,yy+.56*r,zz,r*.92,r*.52,120,1.12);
          }
        }
      }
    }

 if(conditions()[0]==='秋')foliage.splice(0,6,...swatches(['#963e29','#c36030','#de8930','#e69c40','#ecb649','#ffd26a']))
 for(let k in grid){
 if(island===1&&k==64)continue
 seed=1481*(+k+1)
 let {x,z}=pos(+k),t=grid[k]
 if(!window.skipGroveCanopies&&island===1&&t===1&&k%3!==0&&pathDistance(x,z)>3&&Math.hypot(x+3,z-9)>9){
 tree(x-2,z-1,between(5,8),between(2.7,4),false)
 bush(x-1,z-2,1.6)
 }
 if(!window.skipGroveCanopies&&island===1&&t===2){bush(x-1.8,z+.5,1.35);bush(x-2.6,z-.3,.95)}
 if(!window.skipGroveCanopies&&t===2)tree(x,z,between(4.8,7.5),between(2.4,3.3),false)
 if(!window.skipGroveCanopies&&t===3)bush(x,z,1.32)
 if([1,2,3,6,9].includes(t))for(let j=0;j<(t===6?120:island?43:16);j++){
 let u=x+between(-.46,.46)*span(),v=z+between(-.46,.46)*span()
 if(island===1&&(pathDistance(u,v)<1||Math.abs(u+3)<3.1&&Math.abs(v-9)<2.9))continue; if(Math.hypot(u-x,v-z)>.48)tuft(u,v,t===6?between(.75,1.8):between(.1,.31),t===6)
 }
 }
 const o=new T.Object3D(),up=new T.Vector3(0,1,0)
 function batch(g,items,shadow){
 if(!items.length)return
 let m=new T.InstancedMesh(g,plantMat,items.length)
 items.forEach((p,i)=>{
 if(p.a){
 let a=new T.Vector3(...p.a),b=new T.Vector3(...p.b)
 o.position.lerpVectors(a,b,.5);o.scale.set(p.r,a.distanceTo(b),p.r)
 o.quaternion.setFromUnitVectors(up,b.sub(a).normalize())
 }else{
 o.position.set(p.x,p.y,p.z);o.scale.set(p.sx,p.sy,p.sz);o.rotation.set(p.tilt||0,p.angle||0,p.roll||0)
 }
 o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,p.color)
 })
 m.castShadow=!!shadow;m.receiveShadow=true;world.add(m);vegetation.push(m)
 }
 batch(stem,branches.concat(stems),true);batch(ball,crowns,true)
 batch(leafGeo,plants.concat(...leafSections.values()).map(p=>({...p,sx:p.sx*1.18,sy:p.sy*1.13,sz:p.sz*1.18})),true);batch(ball,heads)
}

global.window=global;require('./data.js');require('./plant-traits.js');require('./vendor/wildlife-placements.js');
const {IslandEngine}=require('./engine.js');const fs=require('fs');
const save=JSON.parse(fs.readFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/current-tide3.json','utf8'));
const D=window.DEMO;const idx=Object.fromEntries(Object.keys(D.types).map((k,i)=>[k,i]));const n=save.size;const g=Uint8Array.from(save.grid);
const sp=D.species.find(s=>s.id==='SHW003');console.log('coreTypes',sp.coreTypes,'gates',sp.gates.map(x=>x.text));
const posOf=t=>{const a=[];for(let i=0;i<g.length;i++)if(g[i]===idx[t])a.push([i%n,Math.floor(i/n)]);return a};
for(const t of ['house','stream','broadleaf','mixed','shrub','oldtree','deadwood','stone','wall','lamp']){
 const p=posOf(t); if(!p.length){console.log(t,'none');continue}
 const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]); console.log(t,p.length,'bbox',Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),'sample',JSON.stringify(p.slice(0,12)));
}
// house nearest distances to each core type
const hp=posOf('house');
for(const t of sp.coreTypes){const p=posOf(t);let best=1e9,pair=null;for(const [hx,hy] of hp)for(const [x,y] of p){const d=Math.hypot(x-hx,y-hy);if(d<best){best=d;pair=[[hx,hy],[x,y]]}}console.log('nearest',t,'to house',best.toFixed(1),JSON.stringify(pair));}
// streams min/max y; forest below
const st=posOf('stream');const maxY=Math.max(...st.map(p=>p[1])), minY=Math.min(...st.map(p=>p[1])), minX=Math.min(...st.map(p=>p[0])), maxX=Math.max(...st.map(p=>p[0]));
console.log('stream bbox',minX,maxX,minY,maxY);
const below=[];for(let y=maxY+1;y<n;y++)for(let x=0;x<n;x++){const v=g[y*n+x];if(v===idx.broadleaf||v===idx.mixed)below.push([x,y]);}
console.log('below stream forest cells',below.length,'bbox',below.length?[Math.min(...below.map(p=>p[0])),Math.max(...below.map(p=>p[0])),Math.min(...below.map(p=>p[1])),Math.max(...below.map(p=>p[1]))]:null);
// ascii map region
const sym={stream:'~',house:'H',broadleaf:'F',mixed:'M',bamboo:'B',shrub:'s',oldtree:'O',deadwood:'d',grass:'.',bare:' ',gravel:' ',stone:'o',wall:'w',lamp:'*',leaf:',',fresh:'=',paddy:'P',dryfarm:'A',flower:'f',reed:'r',mud:'m',mudflat:'_',rock:'R',tidal:' ',aquatic:'a',shrub:{
}};
const x0=40,x1=115,y0=45,y1=115;let out='';out+='     '+Array.from({length:x1-x0},(_,j)=>((x0+j)%10)).join('')+'\n';
for(let y=y0;y<=y1;y++){let row=String(y).padStart(3)+'  ';for(let x=x0;x<=x1;x++){const t=Object.keys(idx).find(k=>idx[k]===g[y*n+x]);row+=sym[t]||'?';}out+=row+'\n';}
fs.writeFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/map.txt',out);
console.log('map written');

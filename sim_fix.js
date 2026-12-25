global.window=global;require('./data.js');require('./plant-traits.js');require('./vendor/wildlife-placements.js');
const {IslandEngine}=require('./engine.js');const fs=require('fs');
const save=JSON.parse(fs.readFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/current-tide3.json','utf8'));
const D=window.DEMO;const idx=Object.fromEntries(Object.keys(D.types).map((k,i)=>[k,i]));const n=save.size;let g=Uint8Array.from(save.grid);let own=save.owners.slice();let ss=save.stackShrub.slice();
const owned=save.residentCells||{};const residents=new Set(save.everHosted.filter(id=>!save.absent.includes(id)));
function shrubsBelow(){let a=[];for(let y=99;y<n;y++)for(let x=0;x<n;x++){let i=y*n+x;if(g[i]===idx.shrub&&!ss[i])a.push({x,y,i})}return a}
// remove houses
let houses=[];for(let i=0;i<g.length;i++)if(g[i]===idx.house){const x=i%n,y=Math.floor(i/n);houses.push([x,y]);g[i]=idx.bare;for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++)own[yy*n+xx]=0;}
const beforeSh=shrubsBelow().length;
// remove 24 below-stream shrubs, chosen from the farthest south first? We'll choose evenly / center. use first 24 sorted by y desc then x.
let sb=shrubsBelow().sort((a,b)=>b.y-a.y||a.x-b.x).slice(0,24);
for(const c of sb)g[c.i]=idx.bare; // remove shrub to bare (or grass?). Use grass? base bare maybe.
const eng=new IslandEngine(D);const ev=eng.evaluateAll(g,n,residents,[ss.some(Boolean)?ss:null, (save.stackGround||[]).some(Boolean)?save.stackGround:null]);
const bad=ev.results.SHW003;console.log('houses removed',houses.length,'shrubs removed',sb.length,'below stream base shrubs before',beforeSh,'effective shrub after',ev.metrics.eff[idx.shrub]);
console.log('badger total',bad.total,'threshold',bad.threshold,'upper',bad.upper,'gatePass',bad.gatePass,'eligible',bad.eligible,'gates',bad.gates.map(x=>x.text+':'+x.pass+' actual='+x.actual+' target='+x.target));
let failures=[];for(const id of residents){const r=ev.results[id];if(!r||!r.gatePass||r.total<r.threshold-10)failures.push([D.species.find(s=>s.id===id).name,id,'gate='+r?.gatePass,'total='+r?.total,'thr='+r?.threshold]);}
console.log('maintenance failures of other hosted after change:',failures.length,failures.map(x=>x.join(' ')).join('\n'));
// also print other species whose eligibility changes maybe
const origEv=new IslandEngine(D).evaluateAll(Uint8Array.from(save.grid),n,residents,[ (save.stackShrub||[]).some(Boolean)?save.stackShrub:null,(save.stackGround||[]).some(Boolean)?save.stackGround:null]);
for(const sp of D.species){const o=origEv.results[sp.id],a=ev.results[sp.id];if(a && ((a.eligible!==o.eligible)||(a.gatePass!==o.gatePass && residents.has(sp.id)))) console.log('changed eligibility',sp.name,o.eligible,'->',a.eligible,'gate',o.gatePass,'->',a.gatePass,'total',o.total?.toFixed(1),'->',a.total?.toFixed(1));}
// placement for badger: replicate cellsForSpecies
const PLACEMENTS=new Map((window.WILDLIFE_PLACEMENTS||[]).map(x=>[x.id,x]));const SURFACE_TYPES={branch:['broadleaf','mixed','oldtree'],trunk:['oldtree','broadleaf','mixed'],wall:['wall','house'],shrub:['shrub'],mud:['mud','mudflat'],reed:['reed','saltmarsh'],water:['fresh','aquatic','stream','tidal'],brook:['stream'],grass:['grass','paddy','dryfarm','flower'],burrow:['grass','leaf','bare','mud','paddy'],leaf:['reed','paddy','leaf','groundcover'],rock:['rock','stone'],air:['grass','paddy','dryfarm','flower'],litter:['leaf','broadleaf','mixed','grass','oldtree']};
const nearby={SHW003:['shrub']};
function allowed(sp,metrics){const surface=PLACEMENTS.get(sp)?.surface;let choices=surface==='water'?['fresh','stream','aquatic']:SURFACE_TYPES[surface]||[];const pref=choices.filter(t=>metrics.positions[idx[t]]?.length);if(pref.length||surface==='wall')return pref;return (D.species.find(s=>s.id===sp).coreTypes||[]).filter(t=>metrics.positions[idx[t]]?.length);}
function cellsFor(sp,ev,used,settled=false){const m=ev.metrics;const types=allowed(sp,m);const surface=PLACEMENTS.get(sp)?.surface;const cover=nearby[sp]||[];const n=m.size,spacing=5;const dist=new Uint8Array(n*n).fill(255);for(const k of cover)for(const i of m.positions[idx[k]]||[])dist[i]=0;for(let i=0;i<dist.length;i++){if(i%n)dist[i]=Math.min(dist[i],dist[i-1]+1);if(i>=n)dist[i]=Math.min(dist[i],dist[i-n]+1)}for(let i=dist.length-1;i>=0;i--){if(i%n<n-1)dist[i]=Math.min(dist[i],dist[i+1]+1);if(i<dist.length-n)dist[i]=Math.min(dist[i],dist[i+n]+1)}let best=null,score=-Infinity;for(const [priority,type] of types.entries()){for(const i of m.positions[idx[type]]||[]){if(!settled&&dist[i]>8&&surface!=='wall')continue;const x=i%n,y=Math.floor(i/n);if(Math.hypot(x-55,y-95)<4)continue;let gap=12;for(const j of used){gap=Math.min(gap,Math.hypot(x-j%n,y-Math.floor(j/n)));if(gap<spacing&&!settled)break}if(!settled&&gap<(surface==='wall'?1:spacing))continue;const value=gap*2-Math.min(15,dist[i])*3-priority*2+ (0)+Math.min(6, (0))+ (x*0);if(value>score){score=value;best=i}}}
return {best,score,dist}};
const used=new Set(Object.values(owned));const res=cellsFor('SHW003',ev,used);console.log('badger placement best',res.best,res.best!=null?[res.best%n,Math.floor(res.best/n)]:null,'shrubWithin8',res.dist[res.best]);

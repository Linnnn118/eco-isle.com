global.window = global;
require('./data.js');require('./plant-traits.js');require('./vendor/wildlife-placements.js');
const { IslandEngine } = require('./engine.js');
const fs=require('fs');
const save=JSON.parse(fs.readFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/current-tide3.json','utf8'));
const DATA=window.DEMO;
const idx=Object.fromEntries(Object.keys(DATA.types).map((k,i)=>[k,i]));
const plants=Object.fromEntries(DATA.plants.map(p=>[p.code,p]));
const n=save.size, grid=Uint8Array.from(save.grid), shrub=new Int16Array(n*n).fill(-1), ground=new Int16Array(n*n).fill(-1);
let anyS=false,anyG=false;
for(let i=0;i<n*n;i++){
  if(save.stackShrub && save.stackShrub[i]){shrub[i]=idx.shrub;anyS=true}
  const code=save.stackGround?save.stackGround[i]:0; if(!code) continue;
  let type='leaf'; if(code!==37){const p=plants['E'+String(code).padStart(2,'0')]; type=p?.type;} const ti=idx[type]; if(ti!=null){ground[i]=ti;anyG=true}
}
const eng=new IslandEngine(DATA);
const residents=new Set((save.everHosted||[]).filter(id=>!(save.absent||[]).includes(id)));
const extras=[anyS?shrub:null,anyG?ground:null];
const ev=eng.evaluateAll(grid,n,residents,extras);
const sp=DATA.species.find(s=>s.id==='SHW003');
const r=ev.results.SHW003;
const camp=DATA.species.map(s=>({id:s.id,name:s.name,res:ev.results[s.id]&&{eligible:ev.results[s.id].eligible,total:ev.results[s.id].total,gatePass:ev.results[s.id].gatePass}})).filter(x=>x.res);
console.log('save keys',Object.keys(save));console.log('activeSize',save.activeSize,'hosted',save.everHosted.length,'absent',save.absent);
console.log('has badger hosted?',save.everHosted.includes('SHW003'),'absent?',(save.absent||[]).includes('SHW003'));
console.log('badger engine: threshold',r.threshold,'upper',r.upper,'total',r.total,'gatePass',r.gatePass,'eligible',r.eligible);
console.log('badger gates:',r.gates.map(g=>({text:g.text,pass:g.pass,actual:g.actual,target:g.target})));
for(const [k,g] of Object.entries({c:r.c,f:r.f,r:r.r,s:r.s})) console.log(k,g.score,g.details.map(d=>({t:d.text,pass:d.pass,actual:d.actual,target:d.target})));
const m=ev.metrics;
console.log('counts:',Object.fromEntries(['broadleaf','mixed','shrub','grass','dryfarm','paddy','leaf','oldtree','house','deadwood','stone','stream','fresh','flower','mud','mudflat','aquatic','reed','bare','wall','lamp'].map(t=>[t,m.eff[idx[t]]])));
console.log('largest broadleaf+mixed patch',eng.largestPatch(m,[idx.broadleaf,idx.mixed]),'largest broadleaf',eng.largestPatch(m,[idx.broadleaf]));
// Bounding boxes & clusters for stream and forest
for(const t of ['stream','broadleaf','mixed','shrub','grass','oldtree','house']){
  const pos=m.positions[idx[t]]||[];
  if(!pos.length){console.log(t,'none');continue}
  const xs=pos.map(i=>i%n), ys=pos.map(i=>Math.floor(i/n));
  console.log(t,'cells',pos.length,'bbox',Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys));
}
// print locations: stream cells and forest cells below stream
const stream=grid.map((v,i)=>v===idx.stream?i:-1).filter(i=>i>=0);
console.log('stream cell count',stream.length);
console.log('stream cells (x,y):',stream.map(i=>`${i%n},${Math.floor(i/n)}`).join(' '));

global.window=global;require('./data.js');require('./plant-traits.js');require('./vendor/wildlife-placements.js');
const {IslandEngine}=require('./engine.js');const fs=require('fs');
const save=JSON.parse(fs.readFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/current-tide3.json','utf8'));
const D=window.DEMO;const idx=Object.fromEntries(Object.keys(D.types).map((k,i)=>[k,i]));const n=save.size;const g=Uint8Array.from(save.grid);
const reserved=Array.from(save.everHosted).filter(id=>!save.absent.includes(id));
console.log('hosted',reserved.length,reserved.map(id=>D.species.find(s=>s.id===id)?.name).join('、'));
const orig=new IslandEngine(D).evaluateAll(g,n,new Set(reserved)).results;
// remove houses: set center to bare, clear owners 3x3
const g2=Uint8Array.from(g);const own=save.owners.slice();let removed=[];
for(let i=0;i<g.length;i++) if(g[i]===idx.house){const x=i%n,y=Math.floor(i/n);removed.push([x,y]);g2[i]=idx.bare;for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++)own[yy*n+xx]=0;}
const after=new IslandEngine(D).evaluateAll(g2,n,new Set(reserved)).results;
console.log('removed houses',removed);
const bad=after.SHW003;console.log('badger after removal: total',bad.total,'gatePass',bad.gatePass,'eligible',bad.eligible,'gates',bad.gates.map(x=>x.text+':'+x.pass));
let lost=[];for(const id of reserved){const a=after[id],o=orig[id];if(a && (!a.gatePass || a.total<a.threshold-10)) lost.push([id,D.species.find(s=>s.id===id).name,'gatePass='+a.gatePass,'total='+a.total.toFixed(1),'thr='+a.threshold]);}
console.log('would fail maintenance after house removal:',lost.map(x=>x.join(' ')).join('\n')||'none');
// compare gate passes for all hosted
for(const id of reserved){const a=after[id],o=orig[id]; if(a.gatePass!==o.gatePass || Math.abs(a.total-o.total)>0.01) console.log('delta',D.species.find(s=>s.id===id).name, 'total',o.total.toFixed(1),'->',a.total.toFixed(1),'gate',o.gatePass,'->',a.gatePass);}

global.window=global;require('./data.js');require('./plant-traits.js');const {IslandEngine}=require('./engine.js');const fs=require('fs');
const save=JSON.parse(fs.readFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/current-tide3.json','utf8'));
const D=window.DEMO;const idx=Object.fromEntries(Object.keys(D.types).map((k,i)=>[k,i]));const n=save.size;const g=Uint8Array.from(save.grid);
// connected components of broadleaf+mixed
const types=new Set([idx.broadleaf,idx.mixed]);const seen=new Uint8Array(n*n);let comps=[];
for(let i=0;i<n*n;i++){if(seen[i]||!types.has(g[i]))continue;let q=[i],head=0;seen[i]=1;let cells=[];while(head<q.length){const c=q[head++];cells.push(c);const x=c%n,y=Math.floor(c/n);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=n||ny>=n)continue;const j=ny*n+nx;if(seen[j]||!types.has(g[j]))continue;seen[j]=1;q.push(j)}}comps.push(cells)}
comps.sort((a,b)=>b.length-a.length);console.log('top components',comps.slice(0,6).map(c=>({size:c.length,bbox:[Math.min(...c.map(i=>i%n)),Math.min(...c.map(i=>Math.floor(i/n))),Math.max(...c.map(i=>i%n)),Math.max(...c.map(i=>Math.floor(i/n)))]})));
const houses=[];for(let i=0;i<n*n;i++)if(g[i]===idx.house)houses.push([i%n,Math.floor(i/n)]);
function minManhattan(cells,h){const [hx,hy]=h;return Math.min(...cells.map(i=>Math.abs(i%n-hx)+Math.abs(Math.floor(i/n)-hy)))}
const largest=comps[0];console.log('house to largest patch Manhattan',houses.map(h=>minManhattan(largest,h)));console.log('house positions',houses);
// min Euclidean too
function minE(cells,h){const [hx,hy]=h;return Math.sqrt(Math.min(...cells.map(i=>{const x=i%n,y=Math.floor(i/n);return (x-hx)**2+(y-hy)**2})))}console.log('house to largest patch Euclidean',houses.map(h=>minE(largest,h).toFixed(1)));
// largest component only southern? 

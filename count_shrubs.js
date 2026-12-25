global.window=global;require('./data.js');require('./plant-traits.js');require('./vendor/wildlife-placements.js');
const {IslandEngine}=require('./engine.js');const fs=require('fs');
const save=JSON.parse(fs.readFileSync('C:/Users/hebei/Desktop/数字人文大作业/github-upload/_qa/current-tide3.json','utf8'));
const D=window.DEMO;const idx=Object.fromEntries(Object.keys(D.types).map((k,i)=>[k,i]));const n=save.size;const g=Uint8Array.from(save.grid);
const stackShrub=save.stackShrub||[];const stackGround=save.stackGround||[];
function cellCounts(region){
 let base={},stack={}; for(let y=region.y0;y<=region.y1;y++)for(let x=region.x0;x<=region.x1;x++){const i=y*n+x;const t=Object.keys(idx).find(k=>idx[k]===g[i]);base[t]=(base[t]||0)+1;if(stackShrub[i])stack.shrub=(stack.shrub||0)+1;if(stackGround[i])stack.ground=(stack.ground||0)+1;}
 return {base,stack};
}
console.log('whole island',JSON.stringify(cellCounts({x0:0,x1:n-1,y0:0,y1:n-1})));
console.log('below stream y>=99',JSON.stringify(cellCounts({x0:0,x1:n-1,y0:99,y1:n-1})));
console.log('north forest y<=79',JSON.stringify(cellCounts({x0:0,x1:n-1,y0:0,y1:79})));
// list base shrub cells below stream with/without stack
let list=[];for(let y=99;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;if(g[i]===idx.shrub)list.push({x,y,stack:!!stackShrub[i]});}
console.log('below stream base shrubs',list.length,'noStack',list.filter(c=>!c.stack).length,'stack',list.filter(c=>c.stack).length,JSON.stringify(list));
// all base shrubs by region
let all=[];for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;if(g[i]===idx.shrub)all.push({x,y,stack:!!stackShrub[i]});}
console.log('all base shrubs',all.length,'noStack',all.filter(c=>!c.stack).length);

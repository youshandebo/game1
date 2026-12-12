/* Deterministic organic provinces: relaxed Voronoi cells, a shared edge table, and a wild frontier. */
export function hashSeed(value){let h=2166136261;for(const c of String(value||'1936')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function createRng(seed){let a=hashSeed(seed);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const seedFromUser=s=>String(s).replace(/[^A-Za-z0-9\u4e00-\u9fff_-]/g,'').slice(0,24).toUpperCase()||'1936';
function hash(x,y){const s=Math.imul(x|0,73856093)^Math.imul(y|0,19349663);return((s>>>0)%10000)/10000}
const mix=(a,b,t)=>a+(b-a)*t;
function noise(x,y){const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v)}
function terrainNoise(x,y){return noise(x,y)*.58+noise(x*2,y*2)*.26+noise(x*4,y*4)*.11+noise(x*8,y*8)*.05}
export const LANDMARKS=[
 {id:'gold',name:'旧矿脉',glyph:'◇',color:'#d8b25a',text:'矿脉盈余提供每日 +2 税收',bonus:2},
 {id:'farm',name:'丰饶河谷',glyph:'❧',color:'#8fbf6a',text:'每日人口增长 +6',bonus:6},
 {id:'ruins',name:'古代遗迹',glyph:'△',color:'#c79a86',text:'派遣勘探队，发现失落历史'},
 {id:'fort',name:'雪山关隘',glyph:'⌂',color:'#9fb6c4',text:'地势与城墙提供额外防御'},
 {id:'harbor',name:'自由港',glyph:'⌁',color:'#6fb5c9',text:'消耗少许军费建立商路，获得国库收入'},
 {id:'observatory',name:'观星台',glyph:'✧',color:'#c8c08a',text:'探索文化遗产，促进人口和研究'}
];
const FREE_NATIONS=[['苍穹王庭','#d08a5b'],['赤岭合众国','#c97b84'],['北境联邦','#8fbf6a'],['河谷自由邦','#a48ad0'],['南泽共同体','#d6b25a']];
export const WILD_COLOR='#3d4c61';
export const WILD_NAME='野地';
export function randomSeed(){return `WORLD-${Math.floor(Math.random()*99999).toString().padStart(5,'0')}`}
export function describeWorld(map){return map.type==='fantasy'?`${map.title} · ${map.provinces.length} 省`:'欧洲 · 1936 架空剧本'}
const BOUNDS={x0:0,y0:0,x1:1500,y1:1000};
function clip(poly,dx,dy,nx,ny){
 const out=[];const inside=p=>p.x*dx+p.y*dy<=nx*dx+ny*dy;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],ai=inside(a),bi=inside(b);
  if(ai)out.push(a);
  if(ai!==bi){const abx=b.x-a.x,aby=b.y-a.y;const t=(nx*dx+ny*dy-a.x*dx-a.y*dy)/(abx*dx+aby*dy);out.push({x:a.x+abx*t,y:a.y+aby*t});}
 }return out;
}
function cells(sites){
 return sites.map((s,i)=>{
  let poly=[{x:BOUNDS.x0,y:BOUNDS.y0},{x:BOUNDS.x1,y:BOUNDS.y0},{x:BOUNDS.x1,y:BOUNDS.y1},{x:BOUNDS.x0,y:BOUNDS.y1}];
  for(let j=0;j<sites.length;j++){
   if(j===i)continue;const q=sites[j],dx=q.x-s.x,dy=q.y-s.y;
   if(dx*dx+dy*dy>1.2e6)continue;
   poly=clip(poly,dx,dy,(q.x+s.x)/2,(q.y+s.y)/2);
   if(poly.length<3)break;
  }
  return poly;
 });
}
function centroid(poly){
 let area=0,cx=0,cy=0;
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],f=a.x*b.y-b.x*a.y;area+=f;cx+=(a.x+b.x)*f;cy+=(a.y+b.y)*f;}
 if(Math.abs(area)<1e-6)return poly.length?{x:poly.reduce((s,p)=>s+p.x,0)/poly.length,y:poly.reduce((s,p)=>s+p.y,0)/poly.length}:null;
 return {x:cx/(3*area),y:cy/(3*area)};
}
function generateSites(rng,size){
 const sites=[],ox=rng()*40,oy=rng()*40,wx=rng()*40,wy=rng()*40;
 const target={s:112,m:168,l:236}[size]||168;let guard=0;
 while(sites.length<target&&guard++<8000){
  let best=null,bd=-1;
  for(let k=0;k<14;k++){
   const c={x:56+rng()*1388,y:46+rng()*908};
   let d=Infinity;for(const s of sites)d=Math.min(d,Math.hypot(s.x-c.x,s.y-c.y));
   if(d>bd){bd=d;best=c;}
  }
  if(best)sites.push(best);
 }
 for(const s of sites){
  const u=s.x/230+wx,v=s.y/230+wy;
  const qx=s.x+(noise(u,v)-.5)*190,qy=s.y+(noise(v+7.3,u+2.1)-.5)*190;
  const nx=(qx-750)/700,ny=(qy-500)/450,edge=1-nx*nx-ny*ny;
  const n=terrainNoise(s.x/165+ox,s.y/170+oy);
  s.land=edge+(n-.5)*1.55>.3;
 }
 return sites;
}
function forceIslands(sites,rng){
 const land=sites.filter(s=>s.land);
 const far=sites.filter(s=>!s.land&&s.x>150&&s.x<1350&&s.y>130&&s.y<870&&land.every(l=>Math.hypot(l.x-s.x,l.y-s.y)>165));
 const count=1+Math.floor(rng()*3);
 for(let k=0;k<count&&far.length;k++){
  const c=far[Math.floor(rng()*far.length)];
  const group=[c,...far.filter(s=>s!==c&&Math.hypot(s.x-c.x,s.y-c.y)<140).sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y)).slice(0,1+Math.floor(rng()*2))];
  group.forEach(s=>{s.land=true});
  for(const s of group){const i=far.indexOf(s);if(i>=0)far.splice(i,1);}
 }
}
function snap(poly,registry){
 const out=[];
 for(const p of poly){
  let found=null;
  for(const v of registry){if(Math.abs(v.x-p.x)<.8&&Math.abs(v.y-p.y)<.8){found=v;break;}}
  if(!found){found={x:p.x,y:p.y,id:registry.length};registry.push(found);}
  if(out[out.length-1]!==found)out.push(found);
 }
 while(out.length>1&&out[0]===out[out.length-1])out.pop();
 return out;
}
function edgePoints(e){
 const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,len=Math.hypot(dx,dy);
 if(len<26)return [];
 const n=len>86?3:len>46?2:1,nx=-dy/len,ny=dx/len,pts=[];
 for(let i=1;i<=n;i++){
  const t=i/(n+1),k=hash(e.a.id*31+e.b.id*7+i,e.b.id*17+e.a.id*3+i*5),amp=len*.1*(k-.5)*2;
  pts.push({x:e.a.x+dx*t+nx*amp,y:e.a.y+dy*t+ny*amp});
 }
 return pts;
}
const round=p=>`${Math.round(p.x)},${Math.round(p.y)}`;
export function generateWorld(input='1936',attempt=0,size='m'){
 const seed=seedFromUser(input),rng=createRng(seed);
 const sites=generateSites(rng,size);
 forceIslands(sites,rng);
 for(let it=0;it<1;it++){const polys=cells(sites);sites.forEach((s,i)=>{const c=centroid(polys[i]);if(c){s.x=c.x;s.y=c.y;}});}
 const polys=cells(sites);
 const registry=[];
 const snapped=sites.map((s,i)=>s.land? snap(polys[i],registry):[]);
 const edgeMap=new Map();
 snapped.forEach((verts,ci)=>{
  if(verts.length<3)return;
  for(let i=0;i<verts.length;i++){
   const a=verts[i],b=verts[(i+1)%verts.length];
   if(a===b)continue;
   const forward=a.id<b.id,key=forward?`${a.id}-${b.id}`:`${b.id}-${a.id}`;
   let e=edgeMap.get(key);
   if(!e){e={a:forward?a:b,b:forward?b:a,len:Math.hypot(b.x-a.x,b.y-a.y),cells:[]};e.pts=edgePoints(e);edgeMap.set(key,e);}
   e.cells.push(ci);
  }
 });
 const ids=sites.map((s,i)=>i).filter(i=>snapped[i].length>=3);
 const neighbors=new Map(ids.map(i=>[i,[]]));
 const shared=[];
 for(const e of edgeMap.values()){
  if(e.cells.length!==2||e.len<12)continue;
  const [a,b]=e.cells;
  if(!neighbors.has(a)||!neighbors.has(b))continue;
  neighbors.get(a).push(b);neighbors.get(b).push(a);shared.push([a,b,e]);
 }
 const seen=new Set(),components=[];
 for(const id of ids){if(seen.has(id))continue;const queue=[id],group=[];seen.add(id);while(queue.length){const i=queue.pop();group.push(i);for(const n of neighbors.get(i)){if(!seen.has(n)){seen.add(n);queue.push(n);}}}components.push(group);}
 components.sort((a,b)=>b.length-a.length);
 const main=components[0]?components[0].slice():[];
 const islands=components.slice(1).filter(c=>c.length>=1&&c.length<=9).slice(0,5);
 if((!islands.length||main.length+islands.reduce((s,c)=>s+c.length,0)<50)&&attempt<8)return generateWorld(`${hashSeed(seed+':'+attempt)%99999}`,attempt+1,size);
 const keep=[...main,...islands.flat()].sort((a,b)=>a-b);
 const islandOf=new Set(islands.flat());
 const index=new Map(keep.map((old,i)=>[old,i]));
 const remap=keep.map((old,i)=>{const c=centroid(polys[old])||sites[old];return {old,id:i,cx:Math.round(c.x),cy:Math.round(c.y),island:islandOf.has(old),neighbors:neighbors.get(old).filter(n=>index.has(n)).map(n=>index.get(n))};});
 const lanes=[];
 for(const isl of islands){
  let best=null,bd=Infinity;
  for(const i of isl){const a=remap[index.get(i)];if(!a)continue;for(const j of main){const b=remap[index.get(j)];if(!b)continue;const d=Math.hypot(a.cx-b.cx,a.cy-b.cy);if(d<bd){bd=d;best=[a,b];}}}
  if(best){best[0].neighbors.push(best[1].id);best[1].neighbors.push(best[0].id);lanes.push({a:best[0].id,b:best[1].id,x1:best[0].cx,y1:best[0].cy,x2:best[1].cx,y2:best[1].cy});}
 }
 const capitals=[remap.filter(p=>!p.island)[Math.floor(rng()*remap.filter(p=>!p.island).length)]];
 while(capitals.length<6){
  let best=null,bestScore=-1;
  for(const p of remap){if(p.island||capitals.includes(p))continue;let d=Infinity;for(const c of capitals)d=Math.min(d,Math.hypot(p.cx-c.cx,p.cy-c.cy));const score=d*(p.neighbors.length>=3?1:.72);if(score>bestScore){bestScore=score;best=p;}}
  if(!best)break;
  capitals.push(best);
 }
 const dist=new Array(remap.length).fill(Infinity),queue=[];
 capitals.forEach(p=>{dist[p.id]=0;queue.push(p.id);});
 while(queue.length){const i=queue.shift();for(const n of remap[i].neighbors){if(dist[n]>dist[i]+1){dist[n]=dist[i]+1;queue.push(n);}}}
 const nations=[{id:'FRA',name:['晨曦联邦','曙光共和国','星落同盟'][hashSeed(seed)%3],color:'#5fa8d3'},...FREE_NATIONS.map(([name,color],i)=>({id:`N${i+2}`,name,color}))];
 const capitalOf=new Map(capitals.map((p,i)=>[p.id,i]));
 const provinces=remap.map(p=>{
  const prefix=['雾港','高岭','河谷','风原','鸣泽','曜原','森谷','南陆','霜原','白石','金湾','青丘','赤岩','苍林','星滩','铁脊'];
  const suffix=['领','谷地','平原','海岬','山地','荒原','边地'];
  const h=hash(p.old,p.id),ci=capitalOf.get(p.id),isCapital=ci!==undefined,nation=isCapital?nations[ci]:null;
  return {
   id:p.id,name:`${prefix[(p.old+p.id)%prefix.length]}${suffix[(p.old+p.id*3)%suffix.length]}`,
   path:'',owner:isCapital?nation.id:'WILD',nation:isCapital?nation.name:WILD_NAME,nationCode:isCapital?nation.id:'WILD',color:isCapital?nation.color:WILD_COLOR,
   cx:p.cx,cy:p.cy,neighbors:p.neighbors,capital:isCapital,
   army:isCapital?62+Math.floor(rng()*18):Math.max(6,Math.min(34,Math.round(5+5*dist[p.id]+rng()*8))),
   population:isCapital?320+Math.floor(rng()*140):180+Math.floor(rng()*260),
   baseIncome:isCapital?6+Math.floor(rng()*3):2+Math.floor(rng()*4),
   farm:1,industry:1,wall:isCapital?1:0,happiness:94,unrest:false,
   terrain:['平原','海岸','丘陵','山地','平原'][Math.floor(h*5)],landmark:null
  };
 });
 const edges=[],coast=[];
 for(const e of edgeMap.values()){
  const [a,b]=e.cells;
  const inA=index.has(a),inB=index.has(b);
  if(!inA&&!inB)continue;
  const d='M'+[e.a,...e.pts,e.b].map(round).join('L');
  if(inA&&inB&&e.cells.length===2)edges.push({a:index.get(a),b:index.get(b),d});
  else coast.push(d);
 }
 provinces.forEach(p=>{
  const verts=snapped[remap[p.id].old];const pts=[];
  for(let i=0;i<verts.length;i++){
   const a=verts[i],b=verts[(i+1)%verts.length];
   if(a===b)continue;
   const forward=a.id<b.id,key=forward?`${a.id}-${b.id}`:`${b.id}-${a.id}`,e=edgeMap.get(key);
   pts.push(a);
   if(e&&e.pts.length)pts.push(...(forward?e.pts:[...e.pts].reverse()));
  }
  p.path='M'+pts.map(round).join('L')+'Z';
 });
 const xs=provinces.flatMap(p=>p.path.slice(1,-1).split('L').map(s=>+s.split(',')[0])),ys=provinces.flatMap(p=>p.path.slice(1,-1).split('L').map(s=>+s.split(',')[1]));
 const xMin=Math.min(...xs),yMin=Math.min(...ys),xMax=Math.max(...xs),yMax=Math.max(...ys);
 const startX=Math.floor(xMin-30),startY=Math.floor(yMin-30),width=Math.ceil(xMax-xMin+60),height=Math.ceil(yMax-yMin+60);
 const points=provinces.slice().sort((a,b)=>(a.cx+b.cy*2)-(b.cx+b.cy*2));
 for(let i=0;i<points.length;i+=7){const l=LANDMARKS[(i/7|0)%LANDMARKS.length];points[i].landmark={...l,explored:false};if(l.id==='gold')points[i].baseIncome+=2;if(l.id==='farm')points[i].population+=80;if(l.id==='fort'){points[i].wall=2;points[i].terrain='山地';}}
 return {seed,type:'fantasy',title:'星辰新大陆',width,height,startX,startY,regionCols:1,provinces,nations,edges,coast,lanes,startYear:1936,color:'#0d1b26'};
}

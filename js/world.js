/* Deterministic, connected Voronoi provinces: no network requests or map libraries. */
export function hashSeed(value){let h=2166136261;for(const c of String(value||'1936')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function createRng(seed){let a=hashSeed(seed);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const seedFromUser=s=>String(s).replace(/[^A-Za-z0-9\u4e00-\u9fff_-]/g,'').slice(0,24).toUpperCase()||'1936';
function hash(x,y){const s=Math.imul(x|0,73856093)^Math.imul(y|0,19349663);return((s>>>0)%10000)/10000}
const mix=(a,b,t)=>a+(b-a)*t;
function noise(x,y){const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v)}
function terrainNoise(x,y){return noise(x,y)*.58+noise(x*2,y*2)*.26+noise(x*4,y*4)*.11+noise(x*8,y*8)*.05}
export const LANDMARKS=[
 {id:'gold',name:'旧矿脉',glyph:'◇',color:'#a88b55',text:'矿脉盈余提供每日 +2 税收',bonus:2},
 {id:'farm',name:'丰饶河谷',glyph:'❧',color:'#667d52',text:'每日人口增长 +6',bonus:6},
 {id:'ruins',name:'古代遗迹',glyph:'△',color:'#9b7868',text:'派遣勘探队，发现失落历史'},
 {id:'fort',name:'雪山关隘',glyph:'⌂',color:'#6c828b',text:'地势与城墙提供额外防御'},
 {id:'harbor',name:'自由港',glyph:'⌁',color:'#526f7d',text:'消耗少许军费建立商路，获得国库收入'},
 {id:'observatory',name:'观星台',glyph:'✧',color:'#9f956f',text:'探索文化遗产，促进人口和研究'}
];
const FREE_NATIONS=[['苍穹王庭','#ad9279'],['赤岭合众国','#b98285'],['北境联邦','#8d9b75'],['河谷自由邦','#8d8bab'],['南泽共同体','#bfab78']];
export function randomSeed(){return `WORLD-${Math.floor(Math.random()*99999).toString().padStart(5,'0')}`}
export function describeWorld(map){return map.type==='fantasy'?`${map.title} · ${map.provinces.length} 省`:'欧洲 · 1936 架空剧本'}
function clip(poly,dx,dy,nx,ny){
 const out=[];const inside=p=>p.x*dx+p.y*dy<=nx*dx+ny*dy;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],ai=inside(a),bi=inside(b);
  if(ai)out.push(a);
  if(ai!==bi){const abx=b.x-a.x,aby=b.y-a.y;const t=(nx*dx+ny*dy-a.x*dx-a.y*dy)/(abx*dx+aby*dy);out.push({x:a.x+abx*t,y:a.y+aby*t});}
 }return out;
}
function hullClip(p,points){
 const r=135;let poly=[{x:p.x-r,y:p.y-r},{x:p.x+r,y:p.y-r},{x:p.x+r,y:p.y+r},{x:p.x-r,y:p.y+r}];
 for(const q of points){if(q===p)continue;const dx=q.x-p.x,dy=q.y-p.y;if(dx*dx+dy*dy>880*880)continue;poly=clip(poly,dx,dy,(q.x+p.x)/2,(q.y+p.y)/2);if(!poly.length)break;}
 return poly;
}
function generatePoints(random){
 const sites=[];let row=0;
 for(let y=60;y<=890;y+=120){for(let x=30;x<=1470;x+=150){
  const px=x+(row%2?70:0)+(random()-.5)*108,py=y+(random()-.5)*91;
  const nx=(px-780)/710,ny=(py-450)/365,edge=1-nx*nx-ny*ny;
  const n=terrainNoise(px/195+random()*5,py/200+random()*5);
  if(edge+n*.6>.24)sites.push({x:px,y:py,id:sites.length,land:edge+n*.6});
 }row++;}
 return sites;
}
function polygonPath(poly){return 'M'+poly.map(p=>`${Math.round(p.x)},${Math.round(p.y)}`).join('L')+'Z'}
export function generateWorld(input='1936'){
 const seed=seedFromUser(input),rng=createRng(seed),offset=hashSeed(seed)%1000,baseShape=()=>hashSeed(seed)%10;
 const raw=generatePoints(rng);
 const clipped=raw.map(p=>({p,poly:hullClip(p,raw)}));
 const shared=[];
 clipped.forEach(a=>clipped.forEach(b=>{
  if(a.p.id>=b.p.id||!a.poly.length||!b.poly.length)return;
  const keys=new Set(a.poly.map(p=>`${Math.round(p.x)},${Math.round(p.y)}`));
  const count=b.poly.filter(p=>keys.has(`${Math.round(p.x)},${Math.round(p.y)}`)).length;
  if(count>=2)shared.push([a.p.id,b.p.id]);
 }));
 const init=raw.map(p=>({id:p.id,cx:Math.round(p.x),cy:Math.round(p.y),neighbors:[]}));
 shared.forEach(([a,b])=>{init[a].neighbors.push(b);init[b].neighbors.push(a)});
 const seen=new Set(),components=[];
 for(const p of init){if(seen.has(p.id))continue;let queue=[p.id];const group=[];while(queue.length){let i=queue.pop();if(seen.has(i))continue;seen.add(i);group.push(i);init[i].neighbors.forEach(n=>queue.push(n));}components.push(group)}
 components.sort((a,b)=>b.length-a.length);
 const keep=components[0].sort((a,b)=>a-b);
 if(keep.length<25)return generateWorld(`${hashSeed(seed)%99999}`);
 const remap=keep.map((old,i)=>({...init[old],old, id:i}));
 const remapOld=new Map(remap.map(p=>[p.old,p.id]));
 for(const p of remap)p.neighbors=p.neighbors.filter(n=>remapOld.has(n)).map(n=>remapOld.get(n));
 const directions=[...remap].sort((a,b)=>a.cx-b.cx);
 const capitalSites=[];
 for(let i=0;i<6;i++){
  const x=directions[Math.min(remap.length-1,Math.floor(i*remap.length/6))].cx;
  const y=300+i%2*260;
  let c=[...remap].filter(p=>!capitalSites.includes(p)).sort((a,b)=>(a.cx-x)**2+(a.cy-y)**2-((b.cx-x)**2+(b.cy-y)**2))[0]||directions[Math.floor(i*remap.length/6)];
  capitalSites.push(c);
 }
 const assignment=new Map(),queue=[];
 capitalSites.forEach((p,i)=>{assignment.set(p.id,i);queue.push({id:p.id,owner:i,steps:0})});
 while(queue.length){const p=queue.shift();for(const n of remap[p.id].neighbors){if(assignment.has(n))continue;assignment.set(n,p.owner);queue.push({id:n,owner:p.owner,steps:p.steps+1});}}
 const nations=[{id:'FRA',name:['晨曦联邦','曙光共和国','星落同盟'][hashSeed(seed)%3],color:'#7994a4'},...FREE_NATIONS.map(([name,color],i)=>({id:`N${i+2}`,name,color}))];
 const countries=capitalSites.map((p,i)=>p);
 const provinces=remap.map((p,i)=>{
  let prefix=['雾港','高岭','河谷','风原','鸣泽','曜原','森谷','南陆','霜原','白石','金湾','青丘'];
  let suffix=['领','谷地','平原','海岬','山地'];
  let hashNoise=hash(p.old,i);
  const n=p.nationPrefix;
  return {id:p.id,name:`${prefix[(p.old+i)%prefix.length]}${suffix[(i+p.old)%suffix.length]}`,path:polygonPath(clipped[p.old].poly),owner:nations[assignment.get(i)].id,nation:nations[assignment.get(i)].name,nationCode:nations[assignment.get(i)].id,color:nations[assignment.get(i)].color,cx:p.cx,cy:p.cy,neighbors:p.neighbors,capital:false,army:32+Math.floor(rng()*40),population:240+Math.floor(rng()*360),baseIncome:3+Math.floor(rng()*6),farm:1,industry:1,wall:p.cy<260?1:0,happiness:94,unrest:false,terrain:['平原','海岸','丘陵','山地','平原'][Math.floor(hashNoise*5)],landmark:null};
 });
 // Assign exactly one identified capital to every playable nation.
 for(const n of nations){
  let c=provinces.find(p=>p.owner===n.id);if(c)c.capital=true;
 }
 const activePolys=keep.map(old=>clipped[old].poly);
 const xMin=Math.min(...activePolys.flatMap(poly=>poly.map(p=>p.x))),yMin=Math.min(...activePolys.flatMap(poly=>poly.map(p=>p.y)));
 const xMax=Math.max(...activePolys.flatMap(poly=>poly.map(p=>p.x))),yMax=Math.max(...activePolys.flatMap(poly=>poly.map(p=>p.y)));
 const startX=Math.floor(xMin-24),startY=Math.floor(yMin-24),width=Math.ceil(xMax-xMin+48),height=Math.ceil(yMax-yMin+48);
 const points=provinces.slice().sort((a,b)=>(a.cx+b.cy*2)-(b.cx+b.cy*2));
 for(let i=0;i<points.length;i+=7){const l=LANDMARKS[(i/7|0)%LANDMARKS.length];points[i].landmark={...l,explored:false};if(l.id==='gold')points[i].baseIncome+=2;if(l.id==='farm')points[i].population+=80;if(l.id==='fort')points[i].wall=2;if(l.id==='fort')points[i].terrain='山地';}
 return {seed,type:'fantasy',title:'星辰新大陆',width,height,startX,startY,regionCols:1,provinces,nations,startYear:1936,color:'#bebca4'};
}


import {isVisible,isWild,frontView} from './engine.js?v=20261212b';

const TERRAIN_FILL={平原:'#5f9070',丘陵:'#808f5f',山地:'#8195a6',海岸:'#4d94ab'};
function pastel(hex){
 const m=/^#?([\da-f]{6})$/i.exec(hex||'');if(!m)return hex;
 const n=parseInt(m[1],16),r=n>>16&255,g=n>>8&255,b=n&255;
 const mx=Math.max(r,g,b)/255,mn=Math.min(r,g,b)/255,l=(mx+mn)/2,d=mx-mn;
 const s=d===0?0:d/(1-Math.abs(2*l-1)||1e-6);
 let h=0;
 if(d){const R=r/255,G=g/255,B=b/255;h=mx===R?((G-B)/d)%6:mx===G?(B-R)/d+2:(R-G)/d+4;h*=60;if(h<0)h+=360;}
 const L=Math.min(.73,l*.82+.24),S=Math.min(.64,s*.92+.12);
 return `hsl(${Math.round(h)} ${Math.round(S*100)}% ${Math.round(L*100)}%)`;
}
const FOG=[32,38,45];
function toRgb(fill){
 const hex=/^#?([\da-f]{6})$/i.exec(fill||'');
 if(hex){const n=parseInt(hex[1],16);return [n>>16&255,n>>8&255,n&255]}
 const rgb=/rgba?\(([^)]+)\)/.exec(fill||'');
 if(rgb){const v=rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);return [v[0],v[1],v[2]]}
 const hsl=/hsla?\(\s*([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(fill||'');
 if(hsl){
  const H=+hsl[1]/360,S=+hsl[2]/100,L=+hsl[3]/100,q=L<.5?L*(1+S):L+S-L*S,p=2*L-q;
  const f=t=>{t=(t%1+1)%1;return (t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p)*255};
  return [f(H+1/3),f(H),f(H-1/3)].map(Math.round);
 }
 return null;
}
function fogged(fill){
 const c=toRgb(fill);if(!c)return fill;
 const m=(v,i)=>Math.round(v*.42+FOG[i]*.58);
 return `rgb(${m(c[0],0)},${m(c[1],1)},${m(c[2],2)})`;
}
export function displayMode(g,p){
 if(g.displayMode==='army'){if(!isVisible(g,p.id))return {fill:'#2a3038'};const a=Math.floor(p.army);return {fill:`hsl(${Math.max(8,150-a/2.2)},${Math.min(46,18+a/8)|0}%,${Math.max(30,58-a/9)|0}%)`};}
 if(g.displayMode==='terrain')return {fill:TERRAIN_FILL[p.terrain]||'#5f6f66'};
 return {fill:isWild(p)?'#68655b':g.nations[p.owner]?.color||p.color||'#68655b'};
}
export function visibilityFill(g,p){return displayMode(g,p).fill;}

let sizeMap=null,sizeValue=96;
export function provinceSize(map){
 if(sizeMap===map)return sizeValue;
 const ps=map.provinces;let sum=0,n=0;
 ps.forEach(p=>{
  const nums=p.path.slice(1,-1).split('L');let x0=Infinity,x1=-Infinity;
  for(const s of nums){const x=+s.split(',')[0];if(x<x0)x0=x;if(x>x1)x1=x;}
  if(x1>x0){sum+=x1-x0;n++;}
 });
 sizeMap=map;sizeValue=n?sum/n:96;return sizeValue;
}

export function staticLayers(map){
 const borders=(map.edges||[]).map(e=>e.d).join('');
 const coast=(map.coast||[]).join('');
 const lanes=(map.lanes||[]).map(l=>`M${l.x1},${l.y1}L${l.x2},${l.y2}`).join('');
 return {borders,coast,lanes,terrain:''};
}
export function nationBorders(g){
 const owners=g.map.provinces.map(p=>p.owner);
 return {d:(g.map.edges||[]).filter(e=>owners[e.a]!==owners[e.b]).map(e=>e.d).join(''),signature:owners.join(',')};
}

const paths=new WeakMap(),turnSnapshots=new WeakMap();
export function marchPosition(g,job,clock){
 let route=paths.get(job);
 if(!route){const points=(job.path||[job.from,job.to]).map(id=>g.map.provinces[id]).filter(Boolean);let total=0;const segments=[];for(let i=0;i<points.length-1;i++){const d=Math.hypot(points[i+1].cx-points[i].cx,points[i+1].cy-points[i].cy);segments.push(d);total+=d;}route={points,segments,total};paths.set(job,route);}
 const {points,segments,total}=route;
 if(g.mode==='turn')return points[Math.min(job.currentIndex||0,points.length-1)]||points[0]||{x:0,y:0};
 if(points.length<2)return points[0]||{x:0,y:0};
 const progress=Math.max(0,Math.min(1,(clock-job.startedAt)/Math.max(1,job.due-job.startedAt)));
 let left=progress*total;
 for(let i=0;i<segments.length;i++){
  if(left<=segments[i]||i===segments.length-1){const t=segments[i]?Math.min(1,left/segments[i]):1;return {x:points[i].cx+(points[i+1].cx-points[i].cx)*t,y:points[i].cy+(points[i+1].cy-points[i].cy)*t};}
  left-=segments[i];
 }
 return points.at(-1);
}
const SVG_NS='http://www.w3.org/2000/svg',indicatorClocks=new WeakMap();
function svgElement(html){const host=document.createElementNS(SVG_NS,'svg');host.innerHTML=html;return host.firstElementChild;}
export function updateMapDynamics(g,preview,clock){
 const layer=document.getElementById('movementLayer');if(!layer)return;
 if(g.mode==='turn'){
  const next=mapDynamics(g,preview),signature=[g.turn,preview?.join(',')||'',(g.visibleIds||[]).join(','),...(g.jobs||[]).map(j=>`${j.id}:${j.from}:${j.to}:${j.currentIndex||0}:${Math.round(j.amount)}`),...(g.fronts||[]).map(f=>`${f.id}:${Math.round(f.amount)}`)].join('|');
  if(turnSnapshots.get(g)===signature)return;
  turnSnapshots.set(g,signature);layer.replaceChildren(...next.map(x=>x.node));return;
 }
 const next=mapDynamics(g,preview),existing=new Map();
 for(const el of [...layer.children]){const kind=el.dataset.kind;if(kind)existing.set(`${kind}:${el.dataset.job||el.dataset.task||el.dataset.front||''}`,el);}
 for(const {key,node} of next){
  const old=existing.get(key);
  if(!old){layer.append(node);continue;}
  existing.delete(key);
  if(old.dataset.job){old.dataset.amount=node.dataset.amount;const amount=node.querySelector('text').textContent;if(old.querySelector('text').textContent!==amount)old.querySelector('text').textContent=amount;}
  else if(!old.dataset.task&&!old.dataset.front){old.replaceChildren(...node.childNodes);}
 }
 for(const node of existing.values())node.remove();
 for(const job of g.jobs||[]){if(job.type!=='move')continue;const token=layer.querySelector(`[data-job="${job.id}"] .marching-token`);if(!token)continue;const p=marchPosition(g,job,clock);if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y)){token.remove();continue;}token.setAttribute('transform',`translate(${p.x.toFixed(2)},${(p.y-22).toFixed(2)})`);}
 if(clock-(indicatorClocks.get(g)??-Infinity)<200)return;indicatorClocks.set(g,clock);
 for(const mark of layer.querySelectorAll('[data-front]')){const front=(g.fronts||[]).find(f=>String(f.id)===mark.dataset.front),v=front&&frontView(g,front);if(v){const text=`攻 ${v.attack} ⚔ 守 ${v.defense}`,el=mark.querySelector('.front-text');if(el.textContent!==text)el.textContent=text;}}
}
export function mapDynamics(g,preview){
 const active=(g.jobs||[]).filter(job=>job.nation===g.player||isVisible(g,job.type==='move'?job.from:job.province)).map(job=>({job,province:job.type==='move'?job.to:job.province}));

 const jobs=active.filter(({job})=>job.type==='move'&&(isVisible(g,job.from)||job.nation===g.player)).filter(({job:j})=>j.path?.length>1||g.map.provinces[j.from]&&g.map.provinces[j.to]).map(({job:j})=>{
  const pts=(j.path&&j.path.length>1?j.path:[j.from,j.to]).map(id=>g.map.provinces[id]).filter(Boolean);if(pts.length<2)return '';
  const color=g.nations[j.nation]?.color||'#e8c56a';
  if(g.mode==='turn'){
   const index=Math.min(j.currentIndex||0,pts.length-1),point=pts[index],route=pts.slice(index).map(p=>`${p.cx},${p.cy-22}`).join('L');
   return {key:`job:${j.id}`,node:svgElement(`<g data-kind="job" class="moving-army" data-job="${j.id}" pointer-events="none"><path class="march-preview-line" d="M${route}"/><g class="marching-token" data-amount="${j.amount}" style="--armyColor:${color}" transform="translate(${point.cx},${point.cy-12})"><rect x="-14" y="-9" width="28" height="18" rx="2"/><text y="3">${j.amount}</text></g></g>`)};
  }
  const progress=Math.max(0,Math.min(1,(g.clockAt-j.startedAt)/(j.due-j.startedAt))),segs=[];let total=0;
  for(let i=0;i<pts.length-1;i++){const d=Math.hypot(pts[i+1].cx-pts[i].cx,pts[i+1].cy-pts[i].cy);segs.push(d);total+=d;}
  let acc=progress*total,x=pts[0].cx,y=pts[0].cy;
  for(let i=0;i<segs.length;i++){if(acc<=segs[i]||i===segs.length-1){const t=segs[i]?Math.min(1,acc/segs[i]):1;x=pts[i].cx+(pts[i+1].cx-pts[i].cx)*t;y=pts[i].cy+(pts[i+1].cy-pts[i].cy)*t;break;}acc-=segs[i];}
  return {key:`job:${j.id}`,node:svgElement(`<g data-kind="job" class="moving-army" data-job="${j.id}" pointer-events="none"><g class="marching-token" data-amount="${j.amount}" style="--armyColor:${color}" transform="translate(${x},${y-22})"><circle r="13"/><text y="4">${j.amount}</text></g></g>`)};
 });
 const fronts=(g.fronts||[]).map(f=>{
  const t=g.map.provinces[f.to];if(!t||!(f.attacker===g.player||t.owner===g.player||isVisible(g,t.id)))return '';
  const v=frontView(g,f);if(!v)return '';
  return {key:`front:${f.id}`,node:svgElement(`<g data-kind="front" class="front-mark" pointer-events="none" data-front="${f.id}" transform="translate(${t.cx},${t.cy-40})"><rect class="front-plate" x="-54" y="-11" width="108" height="22" rx="5"/><text class="front-text" x="0" y="4">攻 ${v.attack} ⚔ 守 ${v.defense}</text></g>`)};
 });
 const pv=Array.isArray(preview)&&preview.length>2?preview.map(id=>g.map.provinces[id]).filter(Boolean):[];
 const previewSvg=pv.length>1?[{key:'preview:',node:svgElement(`<g data-kind="preview" class="march-preview" pointer-events="none"><path class="march-preview-line" d="M${pv.map(p=>`${p.cx},${p.cy-22}`).join('L')}"/><circle class="march-preview-dot" cx="${pv[pv.length-1].cx}" cy="${pv[pv.length-1].cy-22}" r="10"/></g>`)}]:[];
 return [...previewSvg,...fronts,...jobs];
}

export function updateMapMarkers(g){
 for(const group of document.querySelectorAll('#provinceEffects [data-marker]')){const p=g.map.provinces[group.dataset.marker];if(!p)continue;const army=group.querySelector('.province-army'),text=String(Math.floor(p.army));if(army.textContent!==text)army.textContent=text;group.querySelector('.province-marker').classList.toggle('selected',g.selected===p.id);}
}
function flagGlyph(id,color){
 const vertical=(colors)=>colors.map((c,i)=>`<rect x="${i*8/3}" width="${8/3}" height="6" fill="${c}"/>`).join(''),horizontal=(colors)=>colors.map((c,i)=>`<rect y="${i*2}" width="8" height="2" fill="${c}"/>`).join('');
 const cross=(bg,far,near,thickness)=>`<rect width="8" height="6" fill="${bg}"/><path d="M2.6 0v6M0 3h8" stroke="${far}" stroke-width="${thickness}"/><path d="M2.6 0v6M0 3h8" stroke="${near}" stroke-width="${thickness*.55}"/>`;
 let content;
 if(id==='FRA')content=vertical(['#274f98','#d9dfdc','#b94e4d']);
 else if(id==='DEU')content=horizontal(['#2b2b28','#a7443e','#c09d45']);
 else if(id==='ITA')content=vertical(['#477e62','#deded3','#b65c64']);
 else if(id==='ESP')content=horizontal(['#b9503d','#d1b153','#b9503d']);
 else if(id==='POL')content=horizontal(['#e2ded1','#b95c69']);
 else if(id==='GBR')content=`<rect width="8" height="6" fill="#3d4585"/><path d="M0 0l8 6m0-6L0 6" stroke="#d5ddd9" stroke-width="1.3"/><path d="M0 0l8 6m0-6L0 6" stroke="#b94b4b" stroke-width=".65"/><path d="M4 0v6M0 3h8" stroke="#e0ded2" stroke-width="1.4"/><path d="M4 0v6M0 3h8" stroke="#b9474e" stroke-width=".7"/>`;
 else if(id==='DNK')content=cross('#a54543','#ddd7be','#ddd7be',1.3);
 else if(id==='SWE')content=cross('#447486','#cfb657','#cfb657',1.4);
 else if(id==='NOR')content=cross('#ad4f4e','#e1ddd1','#38537c',1.7);
 else if(id==='CHE')content=cross('#b84e50','#e4ddd1','#e4ddd1',1.9);
 else if(id==='GRC')content=horizontal([...Array(5).fill('#44829b'),'white']);
 else if(id==='PRT')content=`<rect width="8" height="6" fill="#a9514b"/><rect width="2.8" height="6" fill="#4d805e"/><circle cx="2.8" cy="3" r=".8" fill="#ddb65b"/>`;
 else if(id==='BEL')content=vertical(['#2e3026','#d2ad4e','#ad5051']);
 else if(id==='NLD')content=horizontal(['#ad4e49','#dfddd2','#4f658d']);
 else if(id==='AUT')content=horizontal(['#ae5354','#d7d6c2','#ae5354']);
 else if(id==='IRL')content=vertical(['#4e8063','#e2dece','#c99b53']);
 else if(id==='ROU')content=vertical(['#445779','#c5aa52','#ad5051']);
 else if(id==='BGR')content=horizontal(['#dfddd4','#65916a','#a94e50']);
 else if(id==='SVN'||id==='SVK')content=horizontal(['#e0ded2','#507a98','#ad5051']);
 else if(id==='CZE')content=`<rect width="8" height="3" fill="#dddcd1"/><rect y="3" width="8" height="3" fill="#b45054"/><path d="M0 0l3 3L0 6" fill="#506d8b"/>`;
 else if(id==='HRV')content=`${horizontal(['#a95151','#dfddd2','#4e7094'])}<path d="M3 1h2v4H3" fill="#dbcfbd"/>`;
 else content=`<rect width="8" height="6" fill="${color}"/><path d="M3 1l2 2-2 2-2-2" fill="#d1bd79"/>`;
 return `<g class="svg-flag" transform="translate(-16,-4.5)">${content}</g>`;
}
export function mapOverlay(g,k=1){
 const ps=g.map.provinces,s=k.toFixed(3);
 const markers=ps.map(p=>{
  if(!isVisible(g,p.id))return '';
  const own=p.owner===g.player,army=Math.floor(p.army);
  return `<g data-marker="${p.id}" transform="translate(${p.cx},${p.cy})"><g transform="scale(${s})" class="province-marker ${own?'own':''} ${isWild(p)?'wild':''} ${g.selected===p.id?'selected':''}"><rect class="marker-plate" x="-20" y="-7.5" width="40" height="15" rx="1"/>${isWild(p)?'<rect x="-17" y="-4.5" width="8" height="6" fill="#666c64"/>':flagGlyph(p.owner,g.nations[p.owner]?.color||'#777')}<text class="province-army" x="3" y="3.3">${army}</text><text class="capital-mark" x="0" y="-15">${p.capital?'✦':''}</text></g></g>`;
 }).join('');
 const names=Object.values(g.nations).filter(n=>n.alive).map(n=>{
  const own=ps.filter(p=>p.owner===n.id);if(!own.length)return '';
  const cx=own.reduce((s,p)=>s+p.cx,0)/own.length,cy=own.reduce((s,p)=>s+p.cy,0)/own.length;
  const p=[...own].sort((a,b)=>Math.hypot(a.cx-cx,a.cy-cy)-Math.hypot(b.cx-cx,b.cy-cy))[0];
  return `<g class="nation-label" data-nation-name="${n.id}"><text x="${p.cx}" y="${p.cy-26}" class="nation-name">${n.name}</text></g>`;
 }).join('');
 return `<g class="country-names">${names}</g><g class="province-badges">${markers}</g>`;
}

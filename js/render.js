import {visibleArmy,isVisible,isWild} from './engine.js';

const TERRAIN_FILL={平原:'#3c5848',丘陵:'#4b5641',山地:'#4e5b64',海岸:'#2f5665'};
export function displayMode(g,p){
 if(g.displayMode==='army'){const a=visibleArmy(g,p);return {fill:a===null?'#283340':`hsl(${Math.max(8,150-a/2.2)},${Math.min(46,18+a/8)|0}%,${Math.max(24,52-a/9)|0}%)`};}
 if(g.displayMode==='terrain')return {fill:TERRAIN_FILL[p.terrain]||'#3f4a45'};
 return {fill:p.color||g.nations[p.owner]?.color||'#3d4c61'};
}
export function provinceVisibility(g,p){return p.owner===g.player||isVisible(g,p.id)?'visible':'fog';}
export function visibilityFill(g,p){return displayMode(g,p).fill;}

export function staticLayers(map){
 const borders=(map.edges||[]).map(e=>e.d).join('');
 const coast=(map.coast||[]).join('');
 const terrain=map.provinces.map(p=>{
  if(p.terrain==='山地')return `<path class="mountain-mark" d="m${p.cx-37},${p.cy+31} 10,-18 7,11 6,-14 13,21 m-30,-4 10,-10 7,11"/>`;
  if(p.terrain==='丘陵')return `<path class="mountain-mark hill" d="m${p.cx-37},${p.cy+24} 11,-15 12,14 m-4,1 9,-11 11,11"/>`;
  if(p.terrain==='海岸')return `<g class="water-mark"><path d="m${p.cx-30},${p.cy+29} q12,-6 23,0 t23,0"/><path d="m${p.cx-24},${p.cy+36} q12,-5 21,0 t20,0"/></g>`;
  return `<g class="river-mark"><path d="m${p.cx-34},${p.cy+23} 7,-3 q16,11 26,-7 7,-10 16,1"/></g>`;
 }).join('');
 return {borders,coast,terrain};
}
export function nationBorders(g){
 const owners=g.map.provinces.map(p=>p.owner);
 return {d:(g.map.edges||[]).filter(e=>owners[e.a]!==owners[e.b]).map(e=>e.d).join(''),signature:owners.join(',')};
}

export function mapDynamics(g){
 const active=(g.jobs||[]).filter(job=>job.nation===g.player||isVisible(g,job.type==='move'?job.from:job.province)).map(job=>({job,province:job.type==='move'?job.to:job.province}));
 const production=active.filter(({job})=>job.type!=='move').map(({job})=>{const p=g.map.provinces[job.province],progress=Math.max(0,Math.min(1,(g.clockAt-job.startedAt)/(job.due-job.startedAt))),label={recruit:'训练',build:'建设',explore:'勘察',research:'研究'}[job.type];const concurrent=active.filter(x=>x.job.type==='move'&&x.job.to===p.id).length,y=p.cy+16+concurrent*14;return `<g class="province-task" pointer-events="none" transform="translate(${p.cx-28},${y+21})"><rect class="province-queue" x="0" y="0" width="56" height="19" rx="9"/><text class="province-queue-text" x="28" y="13">${label} ${Math.max(0,Math.ceil((job.due-g.clockAt)/1000))}s</text><rect class="province-queue-bar" x="6" y="16" width="${Math.round(44*progress)}" height="1.5"/></g>`;}).join('');
 const jobs=active.filter(({job})=>job.type==='move'&&(isVisible(g,job.from)||job.nation===g.player)).map(({job:j})=>{
  const a=g.map.provinces[j.from],b=g.map.provinces[j.to],progress=Math.max(0,Math.min(1,(g.clockAt-j.startedAt)/(j.due-j.startedAt))),x=a.cx+(b.cx-a.cx)*progress,y=a.cy+(b.cy-a.cy)*progress-22,color=g.nations[j.nation]?.color||'#e8c56a';
  return `<g class="moving-army" pointer-events="none"><path class="march-line" d="M${a.cx},${a.cy-22}L${b.cx},${b.cy-22}"/><circle cx="${x}" cy="${y}" r="13" fill="${color}"/><text x="${x}" y="${y+4}">${j.amount}</text></g>`;
 }).join('');
 return `<g id="movementLayer">${production}${jobs}</g>`;
}

export function mapOverlay(g){
 const ps=g.map.provinces;
 const markers=ps.map(p=>{
  const known=provinceVisibility(g,p)==='visible',army=visibleArmy(g,p),own=p.owner===g.player;
  return `<g data-id="${p.id}" transform="translate(${p.cx},${p.cy})" class="province-marker ${own?'own':''} ${isWild(p)?'wild':''} ${g.selected===p.id?'selected':''} ${known?'':'fog'}"><rect class="marker-plate" x="-18" y="-11" width="36" height="21" rx="10.5"/><text class="province-army" x="0" y="4.5">${army===null?'?':army}</text>${p.capital?'<text class="capital-mark" x="0" y="-15">✦</text>':''}${p.landmark&&known?`<g class="landmark-marker ${p.landmark.explored?'explored':''}" transform="translate(21,-16)"><circle r="7"/><text x="0" y="2.5">${p.landmark.glyph}</text></g>`:''}</g>`;
 }).join('');
 const names=Object.values(g.nations).filter(n=>n.alive).map(n=>{
  const own=ps.filter(p=>p.owner===n.id);if(!own.length)return '';
  const cx=own.reduce((s,p)=>s+p.cx,0)/own.length,cy=own.reduce((s,p)=>s+p.cy,0)/own.length;
  const p=[...own].sort((a,b)=>Math.hypot(a.cx-cx,a.cy-cy)-Math.hypot(b.cx-cx,b.cy-cy))[0];
  return `<g class="nation-label"><text x="${p.cx}" y="${p.cy-26}" class="nation-name">${n.name}</text></g>`;
 }).join('');
 return `<g class="country-names">${names}</g><g class="province-badges">${markers}</g>`;
}

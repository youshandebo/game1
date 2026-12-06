import {visibleArmy,isVisible} from './engine.js';
export function displayMode(g,p){
 const owner=g.nations[p.owner];
 if(g.displayMode==='army')return {fill:`hsl(${Math.max(12,130-p.army/3)},${Math.min(40,12+p.army/9)|0}%,${Math.max(26,61-p.army/7)|0}%)`};
 if(g.displayMode==='terrain')return {fill:{平原:'#b9c097',丘陵:'#beb288',山地:'#adbeb3',海岸:'#92b4ac'}[p.terrain]||'#b4ad8d'};
 return {fill:owner?.color||p.color};
}
export function provinceVisibility(g,p){if(p.owner===g.player||isVisible(g,p.id))return 'visible';return (g.discovered||[]).includes(p.id)?'memory':'hidden';}
export function visibilityFill(g,p){const state=provinceVisibility(g,p);if(state==='hidden')return '#aeb4a0';if(state==='memory')return '#c2c6b0';return displayMode(g,p).fill;}
function drawBorder(ps,a,b){
 const pa=ps[a].path.slice(1,-1).split('L');
 const pb=new Set(ps[b].path.slice(1,-1).split('L'));
 const shared=pa.filter(p=>pb.has(p)).map(p=>p.split(',').map(Number));
 if(shared.length<2)return '';
 const vertices=new Set(shared.map(p=>p.join(','))),edges=[];
 for(let i=0;i<pa.length;i++){const a=pa[i],b=pa[(i+1)%pa.length];if(vertices.has(a)&&vertices.has(b))edges.push(`M${a}L${b}`);}
 const d=edges.join('');
 return `<path class="country-border" d="${d}"/><path class="country-border-light" d="${d}"/>`;
}
function terrain(g){return g.map.provinces.filter(p=>isVisible(g,p.id)).flatMap(p=>{
  if(p.terrain==='山地')return `<path class="mountain-mark" d="m${p.cx-37},${p.cy+31} 10,-18 7,11 6,-14 13,21 m-30,-4 10,-10 7,11"/>`;
  if(p.terrain==='丘陵')return `<path class="mountain-mark hill" d="m${p.cx-37},${p.cy+24} 11,-15 12,14 m-4,1 9,-11 11,11"/>`;
  if(p.terrain==='海岸')return `<g class="water-mark"><path d="m${p.cx-30},${p.cy+29} q12,-6 23,0 t23,0"/><path d="m${p.cx-24},${p.cy+36} q12,-5 21,0 t20,0"/></g>`;
  return `<g class="river-mark"><path d="m${p.cx-34},${p.cy+23} 7,-3 q16,11 26,-7 7,-10 16,1"/></g>`;
 }).join('');
}
export function mapDynamics(g){
 const active=(g.jobs||[]).filter(job=>job.nation===g.player||isVisible(g,job.type==='move'?job.from:job.province)).map(job=>({job,province:job.type==='move'?job.to:job.province}));
 const production=active.filter(({job})=>job.type!=='move').map(({job,province})=>{const p=g.map.provinces[job.province],progress=Math.max(0,Math.min(1,(g.clockAt-job.startedAt)/(job.due-job.startedAt))),label={recruit:'训练',build:'建设',explore:'勘察',research:'研究'}[job.type];const concurrent=active.filter(x=>x.job.type==='move'&&x.job.to===p.id).length,y=p.cy+2+concurrent*14;return `<g class="province-task" pointer-events="none" transform="translate(${p.cx-28},${y+21})"><rect class="province-queue" x="0" y="0" width="56" height="19" rx="2"/><text class="province-queue-text" x="5" y="13">${label} ${Math.max(0,Math.ceil((job.due-g.clockAt)/1000))}s</text><rect fill="#dcc384" x="4" y="16" width="${Math.round(48*progress)}" height="1"/></g>`;}).join('');
 const jobs=active.filter(({job})=>job.type==='move'&&(isVisible(g,job.from)||job.nation===g.player)).map(({job:j})=>{
 const a=g.map.provinces[j.from],b=g.map.provinces[j.to],progress=Math.max(0,Math.min(1,(g.clockAt-j.startedAt)/(j.due-j.startedAt))),x=a.cx+(b.cx-a.cx)*progress,y=a.cy+(b.cy-a.cy)*progress-24,color=g.nations[j.nation]?.color||'#c7b06e';
 return `<g class="moving-army" pointer-events="none"><path d="M${a.cx},${a.cy-24}L${b.cx},${b.cy-24}" /><circle cx="${x}" cy="${y}" r="14" fill="${color}"/><text x="${x}" y="${y+3}">${j.amount}</text></g>`;
 }).join('');
 return `<g id="movementLayer">${production}${jobs}</g>`;
}
export function mapOverlay(g){
 const ps=g.map.provinces;
 const borders=g.map.type==='fantasy'?ps.filter(p=>isVisible(g,p.id)).flatMap(p=>p.neighbors.filter(n=>n>p.id&&isVisible(g,n)&&ps[n].owner!==p.owner).map(n=>drawBorder(ps,p.id,n))).join(''):'';
 const labels=ps.filter(p=>isVisible(g,p.id)).map(p=>`<g data-id="${p.id}" transform="translate(${p.cx},${p.cy+15})" class="province-marker ${p.owner===g.player?'own':''} ${g.selected===p.id?'selected':''}"><path class="banner-line" d="M-10,-17 V17"/><path class="marker-flag" d="M-10,-17 v16 h20 l-5,-6 5,-6Z"/><text class="province-army" x="0" y="-5">${visibleArmy(g,p)??''}</text>${p.landmark?`<g class="landmark-marker ${p.landmark.explored?'explored':''}" transform="translate(15,-30)"><circle r="7"/><text x="0" y="2.5">${p.landmark.glyph}</text></g>`:''}${p.capital?'<text class="capital-mark" x="12" y="14">✦</text>':''}</g>`).join('');
 const names=Object.values(g.nations).filter(n=>n.alive).map(n=>{
  const own=ps.filter(p=>p.owner===n.id);if(!own.length||!own.some(p=>isVisible(g,p.id)))return '';
  const cx=own.reduce((s,p)=>s+p.cx,0)/own.length,cy=own.reduce((s,p)=>s+p.cy,0)/own.length;
  const sorted=[...own].sort((a,b)=>Math.hypot(a.cx-cx,a.cy-cy)-Math.hypot(b.cx-cx,b.cy-cy)),p=sorted[0];
  return `<g class="nation-label"><text x="${p.cx}" y="${p.cy-43}" class="nation-name">${n.name}</text><path d="M${p.cx-8},${p.cy-35}h16"/></g>`;
 }).join('');
 return `<g class="fine-terrain" pointer-events="none">${terrain(g)}</g><g class="country-borders">${borders}</g><g class="country-names">${names}</g><g class="province-badges">${labels}</g>`;
}

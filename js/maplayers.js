/* Shared border graphics and province label placement. */
/* unused candidate map layer kept out of module graph */
function bounds(p){
 const n=p.path.match(/\b\d+[-+]?\d*/g)||[];
 const pairs=p.path.match(/[-+]?\d*\.?\d+/g).map(Number);
 return {x:Math.min(...pairs.filter((x,i)=>i%2===0)),y:Math.min(...pairs.filter((x,i)=>i%2===1)),x2:Math.max(...pairs.filter((x,i)=>i%2===0)),y2:Math.max(...pairs.filter((x,i)=>i%2===1))};
}
function smoothPath(points){
 if(points.length<4)return `M${points.map(p=>`${p[0]},${p[1]}`).join('L')}Z`;
 return `M${points[0][0]},${points[0][1]} ${points.map((p,i)=>{const next=points[(i+1)%points.length];return `Q${p[0]},${p[1]} ${(p[0]+next[0])/2},${(p[1]+next[1])/2}`}).join(' ')}Z`;
}
export function overlayMarkup(game){
 const borders=[],labels=[];
 for(const p of game.map.provinces){
  let n=game.nations[p.owner];if(!n)continue;
  if(game.map.type==='fantasy'){
   labels.push(`<g class="military-plaque" transform="translate(${p.cx},${p.cy+1}) rotate(${p.id%3-1})"><circle r="16" cx="-23" cy="1" /><text x="4" y="8" class="province-troops">${p.army}</text>${p.capital?'<path d="m-2,-27 6,0 0,13" class="capital-mark"/>':''}</g>`);
  }else{
   labels.push(`<g class="military-plaque geographic" transform="translate(${p.cx},${p.cy-5})"><text x="0" y="6" text-anchor="middle" class="province-troops">${p.army}</text>${p.capital?'<text class="capital" x="16" y="-15">✦</text>':''}${p.capital?'<line x1="-25" x2="25" y1="-16" y2="-16"/>':''}</g>`);
  }
 }
 const placed=[];
 for(const n of Object.values(game.nations).filter(n=>n.alive)){
  const own=game.map.provinces.filter(p=>p.owner===n.id);if(!own.length)continue;
  const x=own.reduce((s,p)=>s+p.cx,0)/own.length,y=own.reduce((s,p)=>s+p.cy,0)/own.length;
  const provinces=own.sort((a,b)=>(Math.pow((a.cx-x),2)+Math.pow((a.cy-y)*1.5,2))-(Math.pow((b.cx-x),2)+Math.pow((b.cy-y)*1.5,2)));
  const p=provinces[0];n.labelx=p.cx;n.labely=Math.max(108,p.cy-72);
  labels.push(`<g class="map-country-identity"><rect x="${n.labelx-48}" y="${n.labely-24}" width="96" height="31"/><text x="${n.labelx}" y="${n.labely-4}" text-anchor="middle" style="fill:${n.color}">${n.name}</text></g>`);
 }
 return `<g id="map-nations" pointer-events="none">${labels.join('')}</g><g id="map-landmarks" pointer-events="none">${game.map.provinces.filter(p=>p.landmark).map(p=>`<g transform="translate(${p.cx+27},${p.cy-25})" class="landmark ${p.landmark.explored?'explored':''}"><path class="landmark-hex" d="m0,-11 10,5v11L0,11-10,5V-5Z"/><text x="0" y="4">${p.landmark.glyph}</text></g>`).join('')}</g>`;
}

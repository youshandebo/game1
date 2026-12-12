import {generateWorld,randomSeed,seedFromUser} from './world.js?v=20261212b';
export function createNewGameMenu({root,initial,onStart,onClose}){
 let worldType=initial?.worldType||'europe',seed=initial?.seed||new URLSearchParams(location.search).get('seed')||new URLSearchParams(location.hash.slice(1)).get('seed')||randomSeed(),difficulty=initial?.difficulty||'easy',country=initial?.country||'FRA',size='m',world=null;
 const countries=[['FRA','法兰西'],['DEU','德意志'],['GBR','不列颠'],['ESP','西班牙'],['POL','波兰'],['ITA','意大利']];
 let europeMap=null,europeLoading=false;
 async function loadEurope(){if(europeLoading)return;europeLoading=true;const data=await fetch('data/map.json?v=20261212b').then(r=>r.json());europeMap=data;if(worldType==='europe')draw();}
 const sizes=[['s','小','约 50 省'],['m','中','约 80 省'],['l','大','约 120 省']];
 const diffs=[['easy','从容'],['normal','均衡'],['hard','烽火']];
 function draw(){
  world=worldType==='fantasy'?generateWorld(seed,0,size):europeMap;
  if(worldType==='fantasy'&&!world.nations.some(n=>n.id===country))country='FRA';
  const list=world?world.nations.map(n=>[n.id,n.name]):countries;
  root.innerHTML=`<h2 class="new-journey-title">开启一局新战争</h2><div class="world-type-switch"><button class="${worldType==='fantasy'?'active':''}" data-world="fantasy"><strong>种子新大陆</strong><small>随机世界 · 六方势力</small></button><button class="${worldType==='europe'?'active':''}" data-world="europe"><strong>欧洲 · 1936</strong><small>真实边界 · 23 国</small></button></div><div class="new-world-layout"><section class="preview-world"><div class="preview-frame"><svg viewBox="${world?`${world.startX||0} ${world.startY||0} ${world.width} ${world.height}`:'0 0 1300 950'}" aria-label="新大陆地图预览" id="worldPreview"></svg><span id="worldDescription"></span></div><div class="seed-inline"><label for="seedInput">种子</label><input id="seedInput" value="${seed}" maxlength="24" spellcheck="false" autocomplete="off"><button id="randomSeedBtn" aria-label="随机种子" title="换一个世界">↻</button></div>${worldType==='fantasy'?`<div class="size-inline"><span>地图大小</span>${sizes.map(([id,label,desc])=>`<button class="${size===id?'active':''}" data-size="${id}">${label}<small>${desc}</small></button>`).join('')}</div>`:''}</section><div class="nation-picker"><h3>选择势力</h3><div class="new-nation-list">${list.map(([id,name])=>`<button class="${country===id?'selected':''}" data-country="${id}" style="--n-color:${world?.nations.find(n=>n.id===id)?.color||'#8fa4a2'}"><i></i><span>${name}</span></button>`).join('')}</div><h3 class="difficulty-title">难度</h3><div class="difficulty-switch">${diffs.map(([id,label])=>`<button class="${difficulty===id?'active':''}" data-difficulty="${id}">${label}</button>`).join('')}</div><button class="modal-primary start-world" id="createWorldBtn">开启时代 <span>→</span></button></div></div><button class="modal-secondary" data-close>暂不启程</button>`;
  let preview=world?`<rect x="${world.startX||0}" y="${world.startY||0}" width="${world.width}" height="${world.height}" fill="#10273d"/>${world.provinces.map(p=>`<path d="${p.path}" fill="${p.owner==='WILD'?'#716957':p.color}" stroke="#172322" stroke-width="2"/>`).join('')}${(world.lanes||[]).map(l=>`<path d="M${l.x1},${l.y1}L${l.x2},${l.y2}" fill="none" stroke="#8c9caa" stroke-width="2" stroke-dasharray="7 6"/>`).join('')}`:'<rect width="1300" height="950" fill="#10273d"/>';
  root.querySelector('#worldPreview').innerHTML=preview;
  root.querySelector('#worldDescription').textContent=worldType==='fantasy'?`${world.title} · ${world.provinces.length} 省份 · 6 国`:'欧洲风云 · 129 省份 · 23 国';
  root.querySelectorAll('[data-world]').forEach(b=>b.onclick=()=>{worldType=b.dataset.world;draw()});
  root.querySelectorAll('[data-country]').forEach(b=>b.onclick=()=>{country=b.dataset.country;draw()});
  const input=root.querySelector('#seedInput');
  input.onchange=()=>{seed=seedFromUser(input.value);draw()};
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}};
  root.querySelector('#randomSeedBtn').onclick=()=>{seed=randomSeed();draw()};
  root.querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>{size=b.dataset.size;draw()});
  root.querySelectorAll('[data-difficulty]').forEach(b=>b.onclick=()=>{difficulty=b.dataset.difficulty;draw()});
  root.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(onClose)onClose()});
  root.querySelector('#createWorldBtn').onclick=()=>{seed=seedFromUser(seed);onStart({worldType,seed,difficulty,country,size});};
 }
 draw();
 loadEurope();
}

import {generateWorld,randomSeed,seedFromUser} from './world.js';
export function createNewGameMenu({root,initial,onStart}){
 let worldType='fantasy',seed=new URLSearchParams(location.search).get('seed')||new URLSearchParams(location.hash.slice(1)).get('seed')||randomSeed(),difficulty='easy',country='FRA',world=null;
 const countries=[['FRA','法兰西'],['DEU','德意志'],['GBR','不列颠'],['ESP','西班牙'],['POL','波兰'],['ITA','意大利']];
 function draw(){
  world=worldType==='fantasy'?generateWorld(seed):null;
  if(worldType==='fantasy'&&!world.nations.some(n=>n.id===country))country='FRA';
  const list=worldType==='fantasy'?world.nations.map(n=>[n.id,n.name]):countries;
  root.innerHTML=`<div class="modal-kicker">文明时代 · 星海征途</div><h2 class="new-journey-title">时代从这里开始。</h2><p class="modal-description">选定地图、国家与种子，让这一局历史真正与众不同。</p><div class="world-type-switch"><button class="${worldType==='fantasy'?'active':''}" data-world="fantasy"><strong>种子新大陆</strong><small>随机世界 · 兴趣点 · 六方势力</small></button><button class="${worldType==='europe'?'active':''}" data-world="europe"><strong>欧洲 · 1936</strong><small>真实边界 · 大型古典地图</small></button></div><div class="new-world-layout"><section class="preview-world"><svg viewBox="${world?`${world.startX} ${world.startY} ${world.width} ${world.height}`:'0 0 1300 950'}" aria-label="新大陆地图预览" id="worldPreview"></svg><span id="worldDescription"></span><div class="seed-inline"><label for="seedInput">世界种子</label><input id="seedInput" value="${seed}" maxlength="24" spellcheck="false" autocomplete="off"><button id="randomSeedBtn" aria-label="随机种子" title="重新生成">↻</button></div><p>分享这个号码，就能重现同一个世界。</p></section><div class="nation-picker"><h3>选择你的势力</h3><div class="new-nation-list">${list.map(([id,name])=>`<button class="${country===id?'selected':''}" data-country="${id}" style="--n-color:${world?.nations.find(n=>n.id===id)?.color||'#8fa4a2'}"><i></i><span>${name}</span>${country===id?'✦':''}</button>`).join('')}</div><h3 class="difficulty-title">时局风向</h3><select id="difficulty"><option value="easy" ${difficulty==='easy'?'selected':''}>从容 · 适合首局</option><option value="normal" ${difficulty==='normal'?'selected':''}>均衡 · 势均力敌</option><option value="hard" ${difficulty==='hard'?'selected':''}>烽火 · 强敌环伺</option></select><p class="world-rules">${worldType==='fantasy'?'每个国家占据一处独立疆域。古遗迹、矿脉、自由港与丰饶河谷会改变财政和防御。':'真实欧洲地图，23 个国家与 129 个省份，固定历史格局。'}</p></div></div><button class="modal-primary start-world" id="createWorldBtn">开启时代 <span>→</span></button><button class="modal-secondary" data-close>暂不启程</button>`;
  let preview=world?world.provinces.map(p=>`<path d="${p.path}" fill="${p.color}" stroke="#45564a" stroke-width="3"/>`).join(''):'<path d="M330,190 Q450,120 625,184 L752,108 838,265 885,473 785,702 590,700 422,798 253,614Z" fill="#919e83" stroke="#bac0a2" stroke-width="3"/><text x="650" y="450" text-anchor="middle" fill="#e1dac6" font-size="70">欧洲 1936</text>';
  root.querySelector('#worldPreview').innerHTML=preview;
  root.querySelector('#worldDescription').textContent=world?`${world.title} · ${world.provinces.length} 省份 · 6 国`:'欧洲风云 · 129 省份 · 23 国';
  root.querySelectorAll('[data-world]').forEach(b=>b.onclick=()=>{worldType=b.dataset.world;draw()});
  root.querySelectorAll('[data-country]').forEach(b=>b.onclick=()=>{country=b.dataset.country;draw()});
  const input=root.querySelector('#seedInput');
  input.onchange=()=>{seed=seedFromUser(input.value);draw()};
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}};
  root.querySelector('#randomSeedBtn').onclick=()=>{seed=randomSeed();draw()};
  root.querySelector('#difficulty').onchange=e=>difficulty=e.target.value;
  root.querySelector('#createWorldBtn').onclick=()=>{seed=seedFromUser(seed);onStart({worldType,seed,difficulty,country});};
 }
 draw();
}

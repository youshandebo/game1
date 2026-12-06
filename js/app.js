import * as E from './engine.js';
import {NATION_LORE} from './content.js';
import {generateWorld,randomSeed,describeWorld,createRng} from './world.js';
import {createNewGameMenu} from './newgame.js';
import {displayMode,mapOverlay,mapDynamics,provinceVisibility,visibilityFill} from './render.js';
import {seasonOf} from './seasons.js';
let paused=false,lastLoop=0,lastRender=0,lastPanel=0,lastHintSignature='';
import {createOcean} from './visual.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let game=null,settings=loadSettings(),currentView='map',reportTab='journal',mapReady=false,zoom=1,panX=0,panY=0,busy=false,pointerStart=null,tutorialStep=0;
$('#helpBtn').style.display='grid';
function loadSettings(){try{return JSON.parse(localStorage.getItem('civ-fire-settings'))||{sound:false,reducedMotion:false}}catch{return {sound:false,reducedMotion:false}}}
function toast(text,type=''){const t=document.createElement('div');t.className='toast '+type;t.textContent=text;$('#toastHost').append(t);setTimeout(()=>t.remove(),3300);}
function closeModal(){ $('#modalLayer').hidden=true;$('#modalContent').innerHTML=''; }
function modal(html,className=''){
 $('#modalLayer').hidden=false;$('#modalContent').innerHTML=`<div class="modal-kicker">文明时代 · 烽火</div>${html}`;
 $('#modalContent').className=className;
 $('#modalContent').querySelectorAll('[data-close]').forEach(x=>x.onclick=closeModal);
 return $('#modalContent');
}
function initMap(){
 const svg=$('#mapSvg'),provinces=$('#provinces');
 $('#ocean').innerHTML=`<path class="ocean-fill" d="M-100 -100H1500V1300H-100Z"/><path class="ocean-line" d="M-100 -100H1500V1300H-100Z"/>${createOcean(game)}`;
 const ns='http://www.w3.org/2000/svg';
 svg.setAttribute('viewBox',`${game.map.startX||0} ${game.map.startY||0} ${game.map.width||1300} ${game.map.height||950}`);
 svg.setAttribute('preserveAspectRatio','xMidYMid meet');
 $('#mapViewport').classList.toggle('fantasy-map',game.map.type==='fantasy');
 game.map.provinces.forEach(p=>{
  const el=document.createElementNS(ns,'path');el.setAttribute('d',p.path);el.setAttribute('class','province-fill');el.dataset.id=p.id;el.setAttribute('tabindex','0');el.setAttribute('role','button');el.setAttribute('aria-label',`${p.name}，驻军 ${E.visibleArmy(game,p)??'未知'}`);provinces.append(el);
 });
 provinces.addEventListener('click',e=>{const p=e.target.closest('[data-id]');if(p&&!pointerMoved)handleProvince(+p.dataset.id);});
 svg.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-id]')){e.preventDefault();handleProvince(+e.target.dataset.id)}});
 setupPanZoom();mapReady=true;if(game.map.type==='fantasy')focusCapital();renderMap();
}
function provincePaths(g){
 const by={};for(const p of g.map.provinces){(by[p.owner]??=[]).push(p);}return by;
}
function renderMap(){
 if(!mapReady||!game)return;
 if(!$('#movementLayer'))$('#mapZoom').insertAdjacentHTML('beforeend','<g id="movementLayer"></g>');
 game.map.provinces.forEach(p=>{
  const n=game.nations[p.owner],el=$('#provinces').querySelector(`[data-id="${p.id}"]`);
  el.style.fill=visibilityFill(game,p);el.classList.toggle('hidden-fog',provinceVisibility(game,p)==='hidden');el.classList.toggle('memory-fog',provinceVisibility(game,p)==='memory');
  el.classList.toggle('selected',game.selected===p.id);
  el.classList.toggle('move-target',game.moveMode&&game.selected!==null&&game.map.provinces[game.selected].owner===game.player&&game.map.provinces[game.selected].neighbors.includes(p.id)&&p.owner===game.player);
  el.classList.toggle('battle-target',game.selected!==null&&game.map.provinces[game.selected].owner===game.player&&game.map.provinces[game.selected].neighbors.includes(p.id)&&E.atWar(game,game.player,p.owner));
  el.classList.toggle('uneasy',p.unrest&&p.owner===game.player);
  const badge=$('#provinceEffects').querySelector(`.province-marker[data-id="${p.id}"]`);
  if(badge){badge.classList.toggle('selected',game.selected===p.id);badge.querySelector('.province-army').textContent=E.visibleArmy(game,p)??'';}
  el.setAttribute('aria-label',provinceVisibility(game,p)==='hidden'?'尚未侦察，驻军未知':`${p.name}，${p.owner===game.player?'我方属地':n?.name||p.nation}，驻军 ${E.visibleArmy(game,p)}`);
 });
 $('#journalDot').style.display=game.logs.length&&game.turn>1?'inline-block':'none';
 $('#provinceEffects').innerHTML=mapOverlay(game);
 $('#scenarioLabel').textContent=describeWorld(game.map);
 $('#movementLayer').outerHTML=mapDynamics(game);
}
function render(){
 if(!game)return;
 if(!mapReady)initMap();
 const faction=game.nations[game.player];
 if(!faction?.alive){showGameOver();return;}
 const stats=E.playerStats(game),income=stats.income;document.body.classList.add('compact-map-ui');
 const year=game.year-(game.map.startYear||1936)+2;
 $('#turnOverline').textContent=`${E.dateLabel(game)} · ${Math.floor(game.day)} 天`;
 $('#turnTitle').innerHTML=`<em>${seasonOf(game).icon} · ${seasonOf(game).name}</em>`;
 $('#playerNationName').textContent=faction.name;
 $('#nationStatus').textContent=game.map.type==='fantasy'?`${game.map.seed} · 种子`:`1936 · 欧洲`;
 $('#nationStatus').title='点击复制种子号';$('#nationStatus').setAttribute('role','button');$('#nationStatus').setAttribute('tabindex','0');$('#nationStatus').setAttribute('aria-label',`世界种子 ${game.map.seed||'1936'}，点击复制`);$('#nationStatus').style.cursor='pointer';$('#nationStatus').onclick=copySeed;$('#nationStatus').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();copySeed();}};
 $('#nationFlag').textContent=faction.name.slice(0,1);$('#nationFlag').style.background=faction.color;
 $('#goldValue').textContent=Math.floor(faction.gold).toLocaleString('zh-CN');$('#incomeValue').textContent=`${income.net>=0?'+':''}${income.net} / 日`;
 $('#incomeValue').className=income.net>=0?'positive':'';
 $('#populationValue').textContent=Math.floor(stats.population).toLocaleString('zh-CN');updateArmyHud(game);$('#provinceCountValue').textContent=stats.provinces;
 $$('.province-count').forEach(el=>el.innerHTML=`${String(stats.provinces).padStart(2,'0')}<span> / ${game.map.provinces.length} 省</span>`);
 renderMap();renderSelection();renderActions();
 const v=E.victoryProgress(game);
 if(v.percent>=100&&!game.victoryShown){game.victoryShown=true;E.achievement(game,'conqueror');E.save(game);showVictory();}
 const palettes={1:'#c7bea4',2:'#c6bda1',3:'#cbbda2',4:'#bfbca7'};$('#mapViewport').style.background=palettes[(game.turn-1)%4+1];
 if(currentView==='nation')renderNationPane();
 if(currentView==='diplomacy')renderDiplomacy();
 if(currentView==='reports')renderReports();
}
function canViewProvince(p){return p.owner===game.player||game.visibleIds.includes(p.id);}
function updateArmyHud(g){const a=E.playerArmyStats(g);$('#armyValue').textContent=a.garrison;$('#armyValue').parentElement.querySelector('span').textContent=a.moving?`驻军 · ${a.moving} 行军`:'驻军';}
function renderSelection(){
 const p=game.selected===null?null:game.map.provinces[game.selected];
 $('#selectionPlaceholder').hidden=!!p;$('#selectionContent').hidden=!p;
 $('#mapNotice').style.opacity=p?'0':'1';
 if($('#inspectorEmpty'))$('#inspectorEmpty').style.display=p?'none':'';
 $('#recruitBtn').id='recruitBtn';
 if(!p)return;
 const own=p.owner===game.player,income=E.nationIncome(game,p.owner);
 $('#provinceKicker').textContent=`${own?'我方领土':game.nations[p.owner]?.name||p.nation} · ${p.terrain}${p.capital?' · 首都':''}`;
 $('#provinceName').textContent=provinceVisibility(game,p)==='hidden'?'未侦察地区':p.name;$('#provincePopulation').textContent=canViewProvince(p)?Math.floor(p.population):'情报不足';
 $('#provinceIncome').textContent=canViewProvince(p)?`+${Math.round(p.baseIncome+(p.industry-1)*2+(p.farm-1)*.6)}`:'—';
 $('#provinceArmy').textContent=E.visibleArmy(game,p)??'未知';
 $('#armyHint').textContent=p.unrest?'地方不安 · 需要安定':own?'已就绪 · 可调动':'选择我方省份以指挥军团';
 $('#recruitBtn').disabled=!own;$('#developBtn').disabled=!own;
 $('#developBtn').innerHTML=p.landmark&&!p.landmark.explored&&own?'<span>'+p.landmark.glyph+'</span>勘察':'<span>⌂</span>建设';
 $('#moveBtn').innerHTML=own?'调动<svg viewBox="0 0 24 24"><path d="m8 4 8 8-8 8"/></svg>':canViewProvince(p)?'外交<svg viewBox="0 0 24 24"><path d="m8 4 8 8-8 8"/></svg>':'视野<svg viewBox="0 0 24 24"><path d="m8 4 8 8-8 8"/></svg>';
 $('#provinceKicker').textContent=canViewProvince(p)?`${own?'我方领土':game.nations[p.owner]?.name||p.nation} · ${p.terrain}${p.capital?' · 首都':''}`:'未侦察 · 远离我方边境';
 $('#selectionHint').textContent=!canViewProvince(p)?'尚未侦察。敌方军情不可见，向接壤区域行动以扩大视野。':own?(p.landmark?`${p.landmark.glyph} ${p.landmark.name} · ${p.landmark.explored?'探索已录入卷宗，每日提供发现收入':'选择勘察，发现这片土地的特别之处。'}`:'选择己方省份，再点击相邻省份进行调动。越过国界将进入战争。'):E.atWar(game,game.player,p.owner)?`与${game.nations[p.owner]?.name}处于战争状态。选择相邻的我方驻军发起进攻。`:`驻军 ${E.visibleArmy(game,p)} · 忠诚度 ${Math.floor(p.happiness)}% · 城防 ${p.wall} 级`;

}
function focusCapital(){
 const own=E.provincesOf(game,game.player);if(!own.length)return;
 const cx=own.reduce((s,p)=>s+p.cx,0)/own.length,cy=own.reduce((s,p)=>s+p.cy,0)/own.length;
 zoom=innerWidth<600?1.65:1;panX=innerWidth<600?((game.map.startX||0)+(game.map.width||1300)/2-cx)*zoom:0;panY=innerWidth<600?((game.map.startY||0)+(game.map.height||950)/2-cy)*zoom:0;
 $('#zoomReset').click();
}
function bindMapButtons(){
 $('#zoomReset').click();
}
function jobStatus(job){const left=Math.max(0,Math.ceil((job.due-game.clockAt)/1000)),names={recruit:'征兵',build:'建设',explore:'勘察',research:'研究',move:'行军'};return `${names[job.type]} ${left}s`;}
function renderActions(){
 const jobs=game.jobs.filter(j=>j.nation===game.player),groups=jobs.slice(0,2).map(jobStatus).join(' · ');
 $('#jobSummary').textContent=groups||'随时下达指令';$('#realtimeStatus').textContent=paused?'时间已暂停':`${Math.round(game.day)} 天 · ${jobs.length} 项指令执行中`;
 $('#realtimePause').textContent=paused?'继续':'暂停';$('#realtimePause').setAttribute('aria-label',paused?'继续时间':'暂停时间');
 $('#globalTimeControls').hidden=currentView==='map';$('#globalPause').textContent=paused?'继续':'暂停';$('#globalJobSummary').textContent=paused?'世界静止中':`${Math.floor(game.day)} 天 · 自动演进`;
 $$('[data-speed]').forEach(b=>b.classList.toggle('active',+b.dataset.speed===game.speed));
}
function realtimeRunning(){return !!game&&!paused&&document.visibilityState==='visible'&&$('#welcomeScreen').classList.contains('leaving');}

function handlePanelCompletion(){if(currentView==='nation')renderNationPane();if(currentView==='reports')renderReports();}
function renderSelectionNumbers(){const p=game.map.provinces[game.selected];if(!p)return;$('#selectionPlaceholder').hidden=true;$('#selectionContent').hidden=false;$('#recruitBtn').disabled=p.owner!==game.player;$('#developBtn').disabled=p.owner!==game.player;$('#provinceArmy').textContent=E.visibleArmy(game,p)??'未知';$('#provincePopulation').textContent=canViewProvince(p)?Math.floor(p.population):'情报不足';}
function tick(){
 if(!game||!realtimeRunning())return;
 const now=Date.now(),notes=E.advanceTime(game,now);renderMap();updateRealtimeHud();
 if(notes.length||now-lastRender>1000){
 if(notes.length)notes.slice(0,2).forEach(n=>toast(`${n.title} · ${n.text}`));
 const f=game.nations[game.player],st=E.playerStats(game);$('#goldValue').textContent=Math.floor(f.gold).toLocaleString('zh-CN');$('#populationValue').textContent=Math.floor(st.population).toLocaleString('zh-CN');updateArmyHud(game);$('#provinceCountValue').textContent=st.provinces;$('#incomeValue').textContent=`${st.income.net>=0?'+':''}${st.income.net} / 日`;
 renderSelectionNumbers();if(game.map.provinces[game.selected]?.owner===game.player){$('#recruitBtn').disabled=false;$('#developBtn').disabled=false;}else{$('#recruitBtn').disabled=true;$('#developBtn').disabled=true;}
 if(notes.length&&$('#modalLayer').hidden)handlePanelCompletion();E.save(game);
 }
}
setInterval(tick,250);
function updateRealtimeHud(){
 if(!game)return;$('#turnOverline').textContent=`${E.dateLabel(game)} · ${Math.floor(game.day)} 天`;renderActions();dynamicJobCountdowns();
 const jobs=game.jobs.filter(j=>j.province===game.selected&&j.nation===game.player);const text=jobs.length?jobs.map(jobStatus).join(' · '):'军团待命 · 随时下令';if(game.selected!==null){const p=game.map.provinces[game.selected];$('#armyHint').textContent=canViewProvince(p)?text:'尚未侦察';$('#provincePopulation').textContent=canViewProvince(p)?Math.floor(p.population):'情报不足';$('#provinceArmy').textContent=E.visibleArmy(game,p)??'未知';}
}
function dynamicJobCountdowns(){const ms=game.jobs.find(j=>j.nation===game.player);if($('#modalLayer').hidden===false&&$('#jobClock'))$('#jobClock').textContent=`世界仍在实时运行 · ${game.jobs.filter(j=>j.nation===game.player).length} 项任务进行中`;}
function syncClock(){if(!game)return;const now=Date.now();E.shiftClock(game,now-game.clockAt);}
function togglePause(){paused=!paused;syncClock();$('#modalLayer').hidden=true;renderActions();}

function handleProvince(id){
 if(busy||currentView!=='map')return;
 clearTutorial();
 const p=game.map.provinces[id];
 if(!game.visibleIds.includes(id)&&p.owner!==game.player){game.selected=id;game.moveMode=false;render();E.save(game);return;}
 const r=E.select(game,id);
 if(r.error){toast(r.error,'error');render();return;}
 if(r.transfer!==undefined){transferModal(r.from,r.transfer);render();return;}
 render();E.save(game);
}
function transferModal(from,to){
 const a=game.map.provinces[from],b=game.map.provinces[to],enemy=b.owner!==game.player,max=a.army-10;
 if(max<10){toast('至少需要保留 10 名守军','error');return;}
 const visibleDefenders=E.visibleArmy(game,b);let amount=enemy?(visibleDefenders?2*visibleDefenders:Math.floor(max/2)):Math.floor(max/2);amount=Math.max(10,Math.min(max,amount));
 const show=()=>{
  const html=`<h2>${enemy?'向边境推进':'军团调动'}</h2><p class="modal-description">从 <b>${esc(a.name)}</b> 调往 <b>${esc(b.name)}</b>。<br>${enemy?'军队抵达后自动交战，胜负根据当时守军与地形结算。':'军团将在地图上行进，抵达后并入当地驻军。'}</p><div class="modal-statline"><span>留守 ${a.army-amount} · 对方驻军 ${enemy?E.visibleArmy(game,b)??'未知':b.army}</span><strong>${Math.ceil(E.marchDuration(game,from,to)/1000)}秒</strong></div><div class="number-stepper"><button id="armyDown">−</button><strong id="armyAmount">${amount}<span>调动兵力</span></strong><button id="armyUp">+</button></div><div class="quick-amounts"><button data-frac=".33">三分之一</button><button data-frac=".6">六成兵力</button><button data-frac="1">全部可用</button></div><button class="modal-primary" id="confirmTransfer">${enemy?'出征 · 抵达后交战':'下令出发'}</button><button class="modal-secondary" data-close>取消</button>`;
  const box=modal(html,enemy?'battle-modal':'');
  box.querySelector('#armyDown').onclick=()=>{amount=Math.max(10,amount-10);show()};box.querySelector('#armyUp').onclick=()=>{amount=Math.min(max,amount+10);show()};
  box.querySelectorAll('[data-frac]').forEach(btn=>btn.onclick=()=>{amount=Math.max(10,Math.floor(max*+btn.dataset.frac));show()});
  box.querySelector('#confirmTransfer').onclick=()=>{
   const r=E.transfer(game,from,to,amount);closeModal();
   if(r.error){toast(r.error,'error');render();return;}
   toast(r.success);sound('move');
   E.save(game);render();
  };
 };
 show();
}
function showExplore(id){
 const p=game.map.provinces[id],l=p?.landmark;if(!l)return;
 const box=modal(`<span class="modal-kicker">未知的历史，正在等待发现</span><h2>${l.glyph} ${l.name}</h2><p class="modal-description">${esc(p.name)}是一片不同寻常的土地。${l.text}。</p><div class="modal-statline"><span>国家勘探派遣 · 80 金币 / 12 秒</span><strong><strong>${l.explored?'已勘察':'待发现'}</strong></strong></div><button class="modal-primary" id="exploreNow" ${l.explored?'disabled':''}>${l.explored?'已录入国家卷宗':'派遣勘探队'}</button><button class="modal-secondary" data-close>暂作旁人未至之地</button>`);
 box.querySelector('#exploreNow').onclick=()=>{const result=E.explore(game,id);closeModal();if(result.error)return toast(result.error,'error');toast(result.success);E.save(game);render();};
}
function recruitModal(){
 const p=game.map.provinces[game.selected];if(!p||p.owner!==game.player){toast('请先选择我方省份','error');return;}
 let amount=Math.min(100,Math.floor(game.nations[game.player].gold/3.2),p.population-1);
 amount=Math.max(0,amount-amount%10);
 const show=()=>{
  const cost=E.recruitCost(amount),box=modal(`<span class="modal-kicker">国家动员 · ${esc(p.name)}</span><h2>征召军团</h2><p class="modal-description">金币与人口会在下令时投入，训练 20 秒后驻军到账。训练期间可以继续发布其他命令。</p><div class="modal-statline"><span>本地可动员人口</span><strong>${Math.max(0,p.population-1)}</strong></div><div class="number-stepper"><button id="recruitDown">${amount?'−':''}</button><strong>${amount}<span>每人约 3.2 金币</span></strong><button id="recruitUp">+</button></div><div class="quick-amounts"><button data-amount="50">50 人</button><button data-amount="100">100 人</button><button data-amount="max">可征最大</button></div><div class="modal-statline"><span>预计国库支出</span><strong>−${cost}</strong></div><button class="modal-primary" id="confirmRecruit" ${amount<10||cost>game.nations[game.player].gold?'disabled':''}>开始训练 · 20秒</button><button class="modal-secondary" data-close>返回地图</button>`);
  box.querySelector('#recruitDown').onclick=()=>{amount=Math.max(0,amount-10);show()};
  box.querySelector('#recruitUp').onclick=()=>{amount=Math.min(p.population-1,amount+10);show()};
  box.querySelectorAll('[data-amount]').forEach(btn=>btn.onclick=()=>{amount=btn.dataset.amount==='max'?Math.min(p.population-1,Math.floor(game.nations[game.player].gold/3.3)):+btn.dataset.amount;show()});
  box.querySelector('#confirmRecruit').onclick=()=>{const r=E.recruit(game,amount);closeModal();if(r.error)toast(r.error,'error');else{toast(r.success);E.recordFirst(game,'first-army');sound('coin');}E.save(game);render()};
 };show();
}
function developModal(){
 const p=game.map.provinces[game.selected];if(!p||p.owner!==game.player)return toast('请先选择我方省份','error');
 const options=[['farm','农业垦殖','提高每日税收与人口成长'],['industry','工业发展','提升省份长期税收'],['wall','加固城防','提高守军的防御优势'],['stability','安定民心','恢复地方秩序']];
 const box=modal(`<h2>建设 ${esc(p.name)}</h2><p class="modal-description">建设工程耗时 20 秒，完工后等级与收益才生效。农业 / 工业 / 城防最多 3 级。</p><div class="modal-statline"><span>当前人口 ${p.population} · 忠诚度 ${Math.floor(p.happiness)}%</span><strong>${Math.floor(game.nations[game.player].gold)} 金</strong></div><div class="choice-options">${options.map(([id,name,text])=>`<button class="choice-button" data-development="${id}" ${p[id]>=3?'disabled':''}><strong>${name} ${p[id]!==undefined?`· ${p[id]} 级`:''}</strong><small>${text} <br>${id==='stability'?'220 金币':`${170+p[id]*160} 金币`}</small></button>`).join('')}</div><button class="modal-secondary" data-close>返回地图</button>`);
 box.querySelectorAll('[data-development]').forEach(btn=>btn.onclick=()=>{const r=E.develop(game,btn.dataset.development);closeModal();if(r.error)toast(r.error,'error');else{toast(r.success);E.recordFirst(game,'first-city');sound('build');}E.save(game);render();});
}
function openPanel(title,kicker,html){
 currentView=title==='国家政略'?'nation':title==='外交纵横'?'diplomacy':title==='国家卷宗'?'reports':currentView;
 const desktop=innerWidth>=900&&$('#welcomeScreen').classList.contains('leaving'),welcome=!$('#welcomeScreen').classList.contains('leaving');
 const controls=$('#globalTimeControls');if(controls&&controls.parentElement!==document.body)document.body.append(controls);
 const host=desktop?$('#inspector'):$('#panelHost');
 $('#panelHost').hidden=desktop;if(!desktop)$('#panelHost').classList.toggle('open-welcome',welcome);
 host.innerHTML=`<header class="panel-header"><div class="panel-title"><span>${kicker}</span><h1>${title}</h1></div>${desktop?'':'<button class="close-panel" aria-label="返回地图">×</button>'}</header><div class="panel-content">${html}</div>`;
 if(game&&!welcome){host.prepend($('#globalTimeControls'));$('#globalTimeControls').hidden=false;renderActions();}
 host.querySelector('.close-panel')?.addEventListener('click',()=>{if(welcome){$('#panelHost').hidden=true;$('#panelHost').classList.remove('open-welcome');$('#panelHost').innerHTML='';currentView='map';return;}setView('map');});
 if(desktop)host.scrollTop=0;
 $('#inspector').classList.toggle('has-view',desktop&&!welcome);$('#panelHost').classList.toggle('has-view',!desktop&&!welcome);updateNav();
}
function setView(view){
 const previous=currentView;currentView=view;closeModal();$('#panelHost').hidden=true;if(view==='map'&&$('#globalTimeControls').parentElement!==$('#panelHost'))document.body.append($('#globalTimeControls'));if(view==='map')$('#globalTimeControls').hidden=true;$('#inspector').classList.remove('has-view');$('#panelHost').classList.remove('has-view');updateNav();
 if(view==='map'){$('#panelHost').classList.remove('open-welcome');if(innerWidth>=900&&previous!=='nation')renderSelection();render();return;}
 if(view==='nation')renderNationPane();if(view==='diplomacy')renderDiplomacy();if(view==='reports')renderReports();
}
function updateNav(){$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===currentView));}
function nationPaneHtml(){
 const stats=E.playerStats(game);
 const policies=[['farm','农业垦殖','增长人口与省份收入','增长 · 粮食'],['industry','工业发展','提高持久的税收收入','发展 · 税收'],['wall','巩固城防','让每支驻军更加坚韧','防御 · 城防'],['stability','安定民心','处理地方动荡，恢复忠诚','民生 · 忠诚']];
 return `<section class="policy-hero"><div><span class="eyebrow">治国有常 · 而利民为本</span><h2>${game.nations[game.player].name}</h2><p>${stats.provinces} 省份 · ${stats.army.toLocaleString()} 驻军<br>控制疆域，或赢得外交与时代的认可。</p></div><div class="policy-score">${E.victoryProgress(game).percent}%<small>时代目标</small></div></section><h3 class="section-label">国家财政<span>每日自动结算</span></h3><div class="resource-card"><span>税赋 + 贸易</span><strong>+${stats.income.gross+stats.income.trade}</strong><small>军费 −${stats.income.maintenance}</small></div><h3 class="section-label">省份政令<span>先选中一个省份</span></h3><div class="policy-grid">${policies.map(([id,name,text,k])=>`<button class="policy-item" data-policy="${id}" ${game.selected===null||game.map.provinces[game.selected]?.owner!==game.player?'disabled':''}><span class="eyebrow">${k}</span><strong>${name}</strong><small>${text}</small><span class="level">${game.selected===null?'从地图选择省份':`当前 ${game.map.provinces[game.selected][id]===undefined?Math.floor(game.map.provinces[game.selected].happiness)+'% 忠诚':game.map.provinces[game.selected][id]+' 级'}`}</span></button>`).join('')}</div><div class="treaty-actions" style="margin-top:12px"><button class="treaty-button" id="specialTax">征收特别税</button><button class="treaty-button" id="govGuide">治国指南</button></div><section class="tech-tree"><h3 class="section-label">时代的脚步<span>${game.techs.length} / 4 已解锁</span></h3><div class="policy-grid">${E.TECHS.map(t=>`<button class="policy-item ${game.techs.includes(t.id)?'disabled':''}" data-tech="${t.id}"><span class="eyebrow">${t.icon} · ${game.techs.includes(t.id)?'已完成':'长期研究'}</span><strong>${t.name}</strong><small>${t.desc}</small><span class="level">${game.techs.includes(t.id)?'已生效':`${t.cost} 金币 · 30 秒`}</span></button>`).join('')}</div></section><section class="event-book"><h3>给初临此世的你</h3><p>边界驻军决定安全，也决定高昂的军费。</p><p>先发展经济，再谋求战争。可随时暂停或切换速度。</p><p>控制 ${E.victoryProgress(game).goal} 个省份，即可完成时代征服。不必等到世界只剩你。</p></section>`;
}
function renderNationPane(){
 openPanel('国家政略','内政 · 科技 · 繁荣',nationPaneHtml());
 $$('[data-policy]').forEach(b=>b.onclick=()=>{if(game.selected===null){toast('先回到地图选中一个我方省份','error');return;}setView('map');developModal();});
 $('#specialTax').onclick=()=>{const r=E.tax(game);if(r.error)toast(r.error,'error');else toast(r.success);E.save(game);renderNationPane();render()};
 $('#govGuide').onclick=guide;
 $$('[data-tech]').forEach(b=>b.onclick=()=>{const t=E.TECHS.find(t=>t.id===b.dataset.tech);confirmResearch(t);});
}
function confirmResearch(t){
 if(game.techs.includes(t.id))return toast('这项科技已经研究完成');
 const box=modal(`<h2>${t.name}</h2><p class="modal-description">${t.desc}。研究将带来长久影响，不占用单独的行动槽。</p><div class="modal-statline"><span>学术与工业投入 · 30 秒</span><strong>−${t.cost}</strong></div><button class="modal-primary" id="researchNow">确认研究</button><button class="modal-secondary" data-close>再考虑</button>`);
 box.querySelector('#researchNow').onclick=()=>{const r=E.research(game,t.id);closeModal();toast(r.success||r.error,r.error?'error':'');if(r.success)E.recordFirst(game,'researcher');E.save(game);render()};
}
function rankedNations(){return Object.values(game.nations).filter(n=>n.alive&&n.id!==game.player).sort((a,b)=>E.provincesOf(game,b.id).filter(canViewProvince).length-E.provincesOf(game,a.id).filter(canViewProvince).length)}
function renderDiplomacy(){
 const list=rankedNations();
 const wars=E.atWarNations(game).length;
 openPanel('外交纵横','WAR & PEACE',`<p class="diplomacy-intro">没有永远的敌人，也没有静止的边界。<br>通过贸易改善关系，用同盟换取和平；若局势已无法调和，就将决定留在战场。</p><h3 class="section-label">已知势力<span>${list.length} 个存续国家 · ${wars} 场与我方的战争</span></h3><div class="resource-card"><span>贸易已满的国家</span><strong>${list.filter(n=>n.trade).length}</strong><small>每条约 +7 / 日</small></div><div class="civilization-list">${list.map(n=>civilizationItem(n)).join('')}</div>`);
 $$('.civilization').forEach(b=>b.onclick=()=>openNation(b.dataset.nation));
}
function knownForces(id){const known=E.provincesOf(game,id).filter(p=>game.discovered.includes(p.id));return {count:known.length?`已知 ${known.length} 处`:'未明',troops:known.reduce((a,p)=>a+(E.visibleArmy(game,p)??0),0),partial:true,unknown:!known.length};}
function civilizationItem(n){
 const war=E.atWar(game,game.player,n.id),ps=E.provincesOf(game,n.id),intel=knownForces(n.id);n.trade=E.hasPlayerTradeWith(game,n.id);n.alliance=!!(game.alliances||[]).includes(n.id);
 return `<button class="civilization" data-nation="${n.id}"><span class="mini-nation-flag" style="background:${n.color}">${n.name.slice(0,1)}</span><div class="civilization-info"><strong>${esc(n.name)}${n.alliance?' <small style="display:inline;color:#c2b17b">同盟</small>':''}</strong><small>${intel.count} · ${intel.unknown?'军情未明':'可见驻军 '+intel.troops} · ${n.personality?.name||(n.trade?'贸易伙伴':'主权国家')}</small></div><div class="relation-label"><strong>${war?'交战':game.truceUntil?.[n.id]>game.day?'停战':Math.floor(n.relation)}</strong><small class="${war?'war':''}">${war?'战争中':game.truceUntil?.[n.id]>game.day?`${Math.ceil(game.truceUntil[n.id]-game.day)} 天`:n.alliance?'坚定同盟':n.relation>=40?'友好':n.relation<0?'警惕':'中立'}</small></div><span class="civilization-chevron">›</span></button>`;
}
function openNation(id){
 const n=game.nations[id];if(!n?.alive)return;
 const stats=E.playerStats(game),ps=E.provincesOf(game,id),intel=knownForces(id),war=E.atWar(game,game.player,id);n.trade=E.hasPlayerTradeWith(game,id);n.alliance=(game.alliances||[]).includes(id);
 openPanel('外交纵横','DIPLOMATIC AFFAIRS',`<button class="back-button" id="backDiplomacy">‹ 返回已知势力</button><div class="nation-summary"><span class="mini-nation-flag large" style="background:${n.color}">${n.name.slice(0,1)}</span><div><h2>${n.name}${n.alliance?' · 盟友':''}</h2><p>${NATION_LORE[id]?.motto||n.personality?.name+' · 有自己的战略倾向，谨慎选择和平或战争。'}</p></div></div><div class="nation-metrics"><div><span>已知省份</span><strong>${intel.count}</strong></div><div><span>侦察兵力</span><strong>${intel.unknown?'未知':intel.troops}</strong></div><div><span>关系</span><strong>${war?'战争':Math.floor(n.relation)}</strong></div></div><div class="treaty"><h3 class="treaty-title">关系与国书</h3><p class="treaty-text">${NATION_LORE[id]?.desc||'谨慎交往，国与国之间的承诺需要时间与行动。'}${game.truceUntil[id]>game.day?`<br>停战协定剩余 ${Math.ceil(game.truceUntil[id]-game.day)} 天。`:''}</p><div class="treaty-actions">${war?`<button class="treaty-button" data-diplomacy="peace" data-nation="${id}">提议停战<br><small>双方保留现有领土</small></button>`:`<button class="treaty-button" data-diplomacy="gift" data-nation="${id}">国家赠礼<br><small>300 金币 · 关系 +20</small></button><button class="treaty-button" data-diplomacy="trade" data-nation="${id}" ${n.trade?'disabled':''}>${n.trade?'贸易已签署':'贸易协定'}<br><small>关系 ≥ 10 · 每日 +7</small></button><button class="treaty-button" data-diplomacy="alliance" data-nation="${id}" ${n.alliance?'disabled':''}>${n.alliance?'同盟已缔结':'缔结同盟'}<br><small>需贸易 · 关系 ≥ 60</small></button><button class="treaty-button danger" id="declareWar" data-nation="${id}">正式宣战<br><small>战争将给邻国留下阴影</small></button>`}</div><div class="community-note">提示：作战先选择与我方相邻的己方省份，再点击敌方省份。所有省份都至少保留 10 人驻守。</div></div>`);
 $('#backDiplomacy').onclick=renderDiplomacy;
 $$('[data-diplomacy]').forEach(b=>b.onclick=()=>{const r=E.diplomacy(game,b.dataset.nation,b.dataset.diplomacy);if(r.success){E.recordFirst(game,b.dataset.diplomacy==='alliance'?'diplomat':'none');toast(r.success);}else toast(r.error,'error');E.save(game);render();openNation(id)});
 $('#declareWar')?.addEventListener('click',()=>{
  const box=modal(`<h2>向${n.name}宣战？</h2><p class="modal-description">两国将进入全面战争。贸易中断，其他国家对你的关系将下降。你可以进攻相邻的敌方省份，也可能迎来反攻。</p><div class="modal-statline"><span>${n.relation<0?'局势紧张':'愿你所作决定，值得。'}</span><strong>战争</strong></div><button class="treaty-button danger" id="confirmWar" style="width:100%;padding:14px">确认宣战</button><button class="modal-secondary" data-close>暂不宣战</button>`);
  box.querySelector('#confirmWar').onclick=()=>{const r=E.declareWar(game,id);closeModal();toast(r.success||r.error);E.save(game);render();openNation(id);};
 });
}
function timelineHtml(filter){
 const logs=game.logs.filter(l=>filter==='all'||filter==='diplomatic'?filter==='diplomatic'?l.type==='diplomatic':true:l.type==='military'||l.type==='war'||l.type==='economy');
 if(!logs.length)return `<div class="empty-state"><h2>历史的下一页</h2><p>你的每次抉择，都会在这里留下记录。</p></div>`;
 return logs.map(l=>`<article class="timeline-entry ${l.type}"><span class="timeline-year">${l.year}</span><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p><div class="timeline-time">第 ${Math.floor(l.day??l.turn)} 天 · ${l.type==='war'?'军事战报':l.type==='diplomatic'?'外交卷宗':'国家纪事'}</div></article>`).join('');
}
function renderReports(){
 openPanel('国家卷宗','THE CHRONICLES',`<div class="report-tabs"><button data-report="journal" class="${reportTab==='journal'?'active':''}">编年史</button><button data-report="saves" class="${reportTab==='saves'?'active':''}">卷宗与存档</button><button data-report="achievements" class="${reportTab==='achievements'?'active':''}">时代印记</button></div><section id="reportBody"></section>`);
 $$('[data-report]').forEach(b=>b.onclick=()=>{reportTab=b.dataset.report;renderReports()});
 if(reportTab==='journal')$('#reportBody').innerHTML=timelineHtml('all');
 if(reportTab==='saves')renderSaves();
 if(reportTab==='achievements')renderAchievements();
}
function renderSaves(){
 $('#reportBody').innerHTML=`<h3 class="section-label">旅途可随时中断<span>浏览器本地存储 · 自动保存已开启</span></h3><div class="save-slots">${[1,2,3].map(i=>{let saved=null;try{saved=JSON.parse(localStorage.getItem(`civ-fire-${i}`))}catch{}return `<button class="save-slot" data-save="${i}"><div><strong>号第 ${['一','二','三'][i-1]} 卷</strong><small>${saved?`${saved.nations[saved.player].name} · ${E.dateLabel(saved)}`:'空白卷宗 · 点击写入当前进度'}</small></div><span>${saved?'读取 ›':'存档 ›'}</span></button>`}).join('')}</div><p class="footer-note">自动存档保存在此浏览器中，清理浏览器数据会删除进度。读取卷宗前，请先手动保存当前游戏。</p><button class="modal-primary" id="quickSave" style="margin-top:20px">保存当前进度到一号卷宗</button><button class="settings-link" id="returnWelcome">返回主界面<span>进度已自动保存 ›</span></button>`;
 $$('[data-save]').forEach(b=>b.onclick=()=>{const n=+b.dataset.save,s=E.manualLoad(n);
  if(!s){E.manualSave(game,n);toast(`当前进度已保存到${['一','二','三'][n-1]}号卷宗`);}
  else {const r=confirmLoad(n,s);if(r)E.manualSave(game,n);}
  renderSaves();
 });
 $('#quickSave').onclick=()=>{E.manualSave(game,1);toast('已保存到一号卷宗');renderSaves();$('#returnWelcome').onclick=showWelcome;};$('#returnWelcome').onclick=showWelcome;
}
function confirmLoad(n,s){
 const box=modal(`<h2>读取第${['一','二','三'][n-1]}卷？</h2><p class="modal-description">${s.nations[s.player].name} · ${E.dateLabel(s)}<br>当前未手动保存的进度将被替换，未完成的任务也会保留其剩余时间。</p><button class="modal-primary" id="confirmLoad">读取卷宗</button><button class="modal-secondary" data-close>留在现在</button>`);
 box.querySelector('#confirmLoad').onclick=()=>{const auto=E.load();if(auto)E.manualSave(auto,3);game=s;mapReady=false;zoom=1;panX=0;panY=0;$('#mapZoom').removeAttribute('transform');$('#provinces').innerHTML='';$('#provinceLabels').innerHTML='';$('#provinceLabels').style.display='none';closeModal();setView('map');toast('卷宗已开启，历史从此继续。');};
}
function renderAchievements(){
 const m=E.meta();
 $('#reportBody').innerHTML=`<h3 class="section-label">时代印记<span>${m.achievements.length} / ${E.ACHIEVEMENTS.length} 已解锁</span></h3><div class="achievement-grid">${E.ACHIEVEMENTS.map(a=>`<article class="achievement ${m.achievements.includes(a.id)?'unlocked':''}"><span class="achievement-icon">${a.icon}</span><strong>${a.name}</strong><small>${a.desc}</small></article>`).join('')}</div><section class="event-book"><h3>属于玩家的历史</h3><p>第一次开疆拓土，或邻国递来的一纸同盟。</p><p>这些决定只在你的世界里发生。无需联网，没有对手催促。</p></section>`;
}
function pauseMenu(){
 syncClock();paused=true;renderActions();const box=modal(`<span class="modal-kicker">实时世界已经静止</span><h2>暂停征途</h2><p class="modal-description">生产与行军都已暂停。继续后从当前进度恢复。</p><div style="margin-top:18px"><button class="pause-menu-button" id="resume">继续游戏<span>›</span></button><button class="pause-menu-button" id="pauseSave">手动存档<span>3 个卷宗</span></button><button class="pause-menu-button" id="pauseGuide">玩法指南<span>五分钟入门</span></button><button class="pause-menu-button" id="pauseSettings">偏好与关于<span>关于本作 · 社区</span></button><button class="pause-menu-button" id="pauseWelcome">返回标题<span>进度自动保存</span></button></div>`);
 box.querySelector('#resume').onclick=()=>{closeModal();paused=false;syncClock();renderActions();};box.querySelector('#pauseSave').onclick=()=>{closeModal();reportTab='saves';setView('reports')};box.querySelector('#pauseGuide').onclick=guide;
 box.querySelector('#pauseSettings').onclick=showSettings;box.querySelector('#pauseWelcome').onclick=()=>{closeModal();showWelcome()};
}
function showSettings(){
 openPanel('更多设置','PREFERENCES',`<h3 class="section-label">体验设置<span>偏好自动保存</span></h3><div class="settings-row"><div>军旅音效<small>使用浏览器合成音效，不加载大型音乐文件</small></div><button class="toggle ${settings.sound?'on':''}" id="soundToggle" aria-label="军旅音效"></button></div><div class="settings-row"><div>减少动态效果<small>保留提示内容，关闭转场动画</small></div><button class="toggle ${settings.reducedMotion?'on':''}" id="motionToggle" aria-label="减少动态效果"></button></div><button class="settings-link" id="settingsAbout">关于本作<span>设计·数据·版本 ›</span></button><button class="settings-link" id="settingsCommunity">社区与原作<span>外部链接 ›</span></button><button class="settings-link" id="settingsGuide">玩法指南<span>详细规则 ›</span></button><button class="danger-link" id="restart">重新开始本局</button><p class="footer-note">“文明时代：烽火”是一款独立制作的单机网页策略游戏。原型灵感致敬回合制大战略地图游戏，非官方续作或授权产品。</p>`);
 $('#soundToggle').onclick=()=>{settings.sound=!settings.sound;saveSettings();sound('coin');showSettings()};
 $('#motionToggle').onclick=()=>{settings.reducedMotion=!settings.reducedMotion;saveSettings();showSettings()};$('#settingsAbout').onclick=about;$('#settingsCommunity').onclick=community;$('#settingsGuide').onclick=guide;
 $('#restart').onclick=()=>{E.save(game);newGamePicker()};
}
function saveSettings(){localStorage.setItem('civ-fire-settings',JSON.stringify(settings));document.body.classList.toggle('force-reduce',settings.reducedMotion)}
function guide(){
 openPanel('新手指南','HOW TO LEAD A NATION',`<div class="guide-tips"><strong>实时指挥</strong>金色是选中的省份路径，矩形的默认焦点边框已移除。✦ 为首都。</div><section class="guide-section"><span class="guide-section-number">01</span><h3>让时间推进</h3><p>不需要结束回合。国库、人口与各国 AI 持续演进，6 秒对应游戏 1 天。底部可以暂停，或切换 1× / 2× / 3× 速度。</p></section><section class="guide-section"><span class="guide-section-number">02</span><h3>征召与建设</h3><p>选中省份后点击 <kbd>征兵</kbd> 或 <kbd>建设</kbd>，确认后资源立即投入。训练与工程耗时 20 秒，完工才增加驻军或收益。</p></section><section class="guide-section"><span class="guide-section-number">03</span><h3>看军团行军</h3><p>点击 <kbd>调动</kbd> 再点相邻省份，军队会沿地图线路移动。友好省份抵达后合流；已宣战的敌省抵达后，以当时守军、城防和地形结算战斗。</p></section><section class="guide-section"><span class="guide-section-number">04</span><h3>规划你的沙盒</h3><p>可以同时进行多个省份的生产与调动。赠礼、贸易和同盟随时处理；停止战争需要议和，停战以日期为期。</p></section><section class="guide-section"><span class="guide-section-number">05</span><h3>保存与继续</h3><p>手机可双指缩放，桌面可用滚轮缩放与拖动。<kbd>卷宗</kbd> 支持手动存档，自动保存也保留未完成的任务；返回标题或离开页面不会补发离线收益。</p></section><div class="guide-tips"><strong>即时战略</strong>没有回合行动点，持续下令、建造、行军与拓展疆域。</div><button class="modal-primary" id="tutorialNow" style="margin-top:24px">在地图上开始引导</button>`);
 $('#tutorialNow').onclick=()=>{if(!game)return setView('map');setView('map');startTutorial()};
}
function about(){
 openPanel('关于本作','A SMALL WORLD, YOUR HISTORY',`<div class="about-art"><span class="brand-mark">文<span>明</span></span><div><h2>文明时代：烽火</h2><p>A REALTIME STRATEGY SANDBOX</p></div></div><div class="about-copy"><p>把宏大的历史，放进一段安静的时光。无需结束回合，在国家建设、实时行军与外交纵横之间，写下自己的编年史。</p><p>这是受《文明时代》玩法启发而制作的独立轻量策略沙盒，非官方产品。地图采用架空历史剧本，不还原真实政治边界或历史立场。</p></div><div class="about-meta"><div><span>当前版本</span><strong>2.0 · 实时沙盒</strong></div><div><span>游玩方式</span><strong>单机 · 本地存档</strong></div></div><h3 class="section-label">追求简洁，不等于简单</h3><div class="update-note"><h3>真正的时间流<span>V2.0</span></h3><p>征兵与建设需要 20 秒，军团沿地图行军 4–8 秒才抵达；经济、人口、AI 与外交持续推进，支持 1–3 倍速度与暂停。</p></div><div class="update-note"><h3>专为触屏优化<span>V2.0</span></h3><p>省份边界描边选中，没有矩形焦点框；大点击区域、双指缩放、随时命令与本地存档。</p></div><p class="community-note">地图数据来自 Natural Earth（公有领域）；字体使用 Noto Serif SC / Noto Sans SC。地图仅供架空策略体验。</p><button class="settings-link" id="aboutCommunity">社区与原作入口<span>了解灵感来源 ›</span></button>`);
 $('#aboutCommunity').onclick=community;
}
function community(){
 openPanel('游戏与社区','COMMUNITY & ORIGINS',`<p class="diplomacy-intro">本作提供“社区与原作”入口，外部页面由第三方运营，不代表实时社区评论。以下为官方数据源链接，打开前会离开游戏；进度已保存。</p><a class="external-link" href="https://store.steampowered.com/app/603850/Age_of_History_II/" target="_blank" rel="noopener noreferrer">Age of History II · Steam 商店<span>原作与玩家评价 ↗</span></a><a class="external-link" href="https://steamcommunity.com/app/603850/" target="_blank" rel="noopener noreferrer">原作 Steam 社区<span>讨论与创作 ↗</span></a><a class="external-link" href="https://www.lukaszjakowski.pl/" target="_blank" rel="noopener noreferrer">Łukasz Jakowski Games<span>原作作者 ↗</span></a><a class="external-link" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener noreferrer">Natural Earth 地图数据<span>公有领域 ↗</span></a><div class="community-note">社区中常讨论省份管理、剧本编辑与联盟拉锯；本作将这些习惯的策略乐趣，简化为手机浏览器里可直接完成的一局。</div><p class="footer-note">此页未引用未经核实的玩家评价或“好评率”。外部 Steam 内容可能需要登录，或受到你所在网络环境限制。</p>`);
}
function showWelcome(){
 clearTutorial();closeModal();const controls=$('#globalTimeControls');if(controls&&controls.parentElement!==document.body)document.body.append(controls);$('#panelHost').innerHTML='';$('#panelHost').hidden=true;
 const saveData=game;E.save(game);game=null;$('#welcomeScreen').classList.remove('leaving');
 $('#continueLabel').textContent=saveData?`${saveData.nations[saveData.player]?.name||'历史'} · ${E.dateLabel(saveData)}`:'开启新征途';
 $('#startBtn').firstElementChild.firstChild.textContent=saveData?'继续征途':'踏上征途';
}
function resetMapLayers(){mapReady=false;zoom=1;panX=0;panY=0;$$('#provinces, #provinceLabels, #provinceEffects').forEach(el=>el.innerHTML='');$('#panelHost').innerHTML='';$('#panelHost').hidden=true;}
function randomWorldAgain(){
 if(!game)return;const previous=game,seed=randomSeed(),map=generateWorld(seed),id=map.nations.some(n=>n.id===previous.player)?previous.player:map.nations[0].id;
 game=E.createGame(map,{nation:id,difficulty:previous.difficulty,seed});resetMapLayers();game.selected=E.provincesOf(game,id).find(p=>p.capital)?.id??null;currentView='map';if(map.type==='fantasy')history.replaceState(null,'','#seed='+seed);closeModal();setView('map');E.save(game);toast(`全新世界已生成：${seed}，地理、疆域与兴趣点已重排。`);
}
function confirmNewWorld(){const box=modal(`<h2>换一张地图？</h2><p class="modal-description">会离开当前世界并使用全新随机种子。地图形状、国家疆域、兴趣点都会变化。当前进度仍可手动保存在卷宗后再继续。</p><button class="modal-primary" id="confirmNewWorld">生成全新世界</button><button class="modal-secondary" data-close>先保存或留下</button>`);box.querySelector('#confirmNewWorld').onclick=randomWorldAgain;}
function newGamePicker(){
 closeModal();
 const layer=$('#modalLayer');layer.hidden=false;
 createNewGameMenu({root:$('#modalContent'),onStart:async config=>{
  const map=config.worldType==='fantasy'?generateWorld(config.seed):await getMap();
  map.seed=config.seed;map.startYear=1936;
  let country=config.country||map.nations[0].id;
  if(config.worldType==='fantasy'&&country!=='FRA'){
   const oldColors={};for(const n of map.nations){if(n.id===country)oldColors.player=n.color;}
   const sourceCopy=colorCopy(map,country);
   game=E.createGame(map,{nation:country,difficulty:config.difficulty,seed:config.seed});
   game.mapRequestedStart=sourceCopy;
  }else game=E.createGame(map,{nation:country,difficulty:config.difficulty,seed:config.seed});
  mapReady=false;zoom=1;panX=0;panY=0;$$('.panel-host, #provinces, #provinceLabels, #provinceEffects').forEach(el=>{if(el.id==='panelHost'){el.hidden=true;el.innerHTML=''}else el.innerHTML='';});
  $('#modalLayer').hidden=true;closeModal();
  game.selected=E.provincesOf(game,game.player).find(p=>p.capital)?.id??null;
  $('#welcomeScreen').classList.add('leaving');localStorage.removeItem('civ-fire-tutorial');history.replaceState(null,'',config.worldType==='fantasy'?'#seed='+config.seed:location.pathname);
  E.recordFirst(game,'first-turn');E.save(game);setView('map');render();focusCapital();
 }});
}
function colorCopy(map,id){const p=map.provinces.find(p=>p.owner===id);return p?.name||id}
function copySeed(){
 const text=game?.map?.seed||'1936';
 if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>toast('种子 '+text+' 已复制，可以分享。')).catch(()=>toast('本局种子：'+text));else toast('本局种子：'+text);
}
const nationNamesForPicker={FRA:'法兰西',DEU:'德意志',GBR:'不列颠',ESP:'西班牙',POL:'波兰',ITA:'意大利'};

function startTutorial(){
 if(localStorage.getItem('civ-fire-tutorial')||$('#tutorialTip'))return;
 clearTutorial();clearTutorial();const own=E.provincesOf(game,game.player);const first=own.find(p=>p.neighbors.some(i=>game.map.provinces[i].owner!==game.player))||own[0];game.selected=first.id;render();$('#selectionContent').classList.add('tutorial-focus');
 const el=document.createElement('div');el.id='tutorialTip';el.className='tutorial-tooltip';el.innerHTML='<h3>从一方疆土开始</h3><p>选中省份后，使用征兵、建设与调动。建设需要 20 秒；相邻行军需要 4–8 秒。</p><button id="finishTip">明白了，开始征途</button>';document.body.append(el);$('#finishTip').onclick=()=>{localStorage.setItem('civ-fire-tutorial','1');clearTutorial();toast('先经营，再图远疆。选中相邻省份可调动。');};
}
function clearTutorial(){$('#tutorialTip')?.remove();$('#selectionContent').classList.remove('tutorial-focus');}
function showGameOver(){
 const box=modal(`<h2>一个时代的落幕</h2><p class="modal-description">${game.nations[game.player]?.name||'你的国家'}已经失去全部领土。历史并未停笔，下一段旅程还在等你。</p><div class="modal-statline"><span>经历了 ${Math.floor(game.day)} 天</span><strong>${game.year}</strong></div><button class="modal-primary" id="restartDefeat">开启新旅程</button><button class="modal-secondary" data-close>回看历史</button>`);
 box.querySelector('#restartDefeat').onclick=newGamePicker;
}
function showVictory(){
 modal(`<span class="battle-result-seal">定</span><h2>属于你的时代</h2><p class="modxdal-description"></p><p class="modal-description">从第一座城，到今日的版图。你已控制 ${E.provincesOf(game,game.player).length} 个省份，达成了本局征服目标。你的历史，仍可以继续。</p><div class="modal-statline"><span>${game.nations[game.player].name} · ${Math.floor(game.day)} 天</span><strong>${game.year}</strong></div><button class="modal-primary" data-close>继续统治</button><button class="modal-secondary" id="victoryNewGame">书写另一段历史</button>`,'battle-modal').querySelector('#victoryNewGame').onclick=newGamePicker;
}
function delay(ms){return new Promise(r=>setTimeout(r,ms))}
let audio;
function sound(type){if(!settings.sound)return;try{audio??=new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=type==='war'?120:type==='turn'?220:440;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.2);o.start();o.stop(audio.currentTime+.2)}catch{}}
function setupPanZoom(){
 const svg=$('#mapSvg'),vp=$('#mapViewport');
 const pointers=new Map();let moved=false,pinchDistance=0;
 const apply=()=>{
  if(zoom<1)zoom=1;if(zoom>3.2)zoom=3.2;
  const bounds=viewportBounds();panX=Math.max(-bounds.x,Math.min(bounds.x,panX));panY=Math.max(-bounds.y,Math.min(bounds.y,panY));
  const cx=(game.map.startX||0)+(game.map.width||1300)/2,cy=(game.map.startY||0)+(game.map.height||950)/2;$('#mapZoom').setAttribute('transform',`translate(${cx},${cy}) scale(${zoom}) translate(${-cx+panX/zoom},${-cy+panY/zoom})`);
 };
 const viewportBounds=()=>({x:Math.max(360*(zoom-1),(game.map.width||1300)*(zoom-1)/2),y:Math.max(260*(zoom-1),(game.map.height||950)*(zoom-1)/2)});
 vp.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pointerStart={x:e.clientX,y:e.clientY};pointerMoved=false;if(pointers.size===2){for(const id of pointers.keys())if(!vp.hasPointerCapture(id))vp.setPointerCapture(id);const p=[...pointers.values()];pinchDistance=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)}});
 vp.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>9){pointerMoved=true;if(!vp.hasPointerCapture(e.pointerId))vp.setPointerCapture(e.pointerId);}
  if(pointers.size===2){const p=[...pointers.values()],d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(pinchDistance&&d){zoom*=1+(d-pinchDistance)/450;pinchDistance=d;apply();}}else if(pointers.size===1&&pointerMoved){const sx=(game.map.width||1300)/vp.clientWidth,sy=(game.map.height||950)/vp.clientHeight;panX+=(e.clientX-old.x)*Math.max(sx,sy)/zoom;panY+=(e.clientY-old.y)*Math.max(sx,sy)/zoom;apply();}
 });
 const release=e=>{if(vp.hasPointerCapture(e.pointerId))vp.releasePointerCapture(e.pointerId);pointers.delete(e.pointerId);if(!pointers.size)setTimeout(()=>pointerMoved=false,50)};
 vp.addEventListener('pointerup',release);vp.addEventListener('pointercancel',release);
 vp.addEventListener('wheel',e=>{e.preventDefault();zoom*=e.deltaY>0?.9:1.1;apply();},{passive:false});
 $('#zoomIn').onclick=()=>{zoom*=1.22;apply()};$('#zoomOut').onclick=()=>{zoom*=.82;apply()};$('#zoomReset').onclick=()=>{zoom=1;apply()};
 $('#mapSvg').style.userSelect='none';
}
let pointerMoved=false,mapData;
async function getMap(){mapData??=await fetch('data/map.json').then(r=>r.json());return mapData}
async function start(){
 $('#welcomeScreen').classList.add('leaving');const map=await getMap();const loaded=E.load();
 if(loaded?.player){game=loaded;for(const n of Object.values(game.nations)){n.wars??={};n.trades??={};if(n.war){n.war=false;for(const other of Object.values(game.nations)){if(other.war){n.wars[other.id]=true;other.wars[n.id]=true;}}}}
 }else{const seed=new URLSearchParams(location.search).get('seed')||new URLSearchParams(location.hash.slice(1)).get('seed')||randomSeed(),randomMap=generateWorld(seed);game=E.createGame(randomMap,{nation:'FRA',difficulty:'easy',seed});resetMapLayers();}
 setView('map');render();
 if(!loaded){game.selected=E.provincesOf(game,game.player).find(p=>p.capital)?.id??null;render();if(game.map.type==='fantasy')focusCapital();E.save(game);setTimeout(startTutorial,700);}
}
function bind(){
 $('#mapViewport').append($('#mapMaterials'),$('#mapLegend'),$('.map-caption'),$('#selectionSheet'),$('#endTurnRow'),$('#mobileNav'));
 $$('[data-map]').forEach(b=>b.onclick=()=>{game.displayMode=b.dataset.map;$$('[data-map]').forEach(x=>x.classList.toggle('active',x===b));$('#mapViewport').classList.toggle('nation-hidden',game.displayMode==='terrain');renderMap()});
 $('#mapModeBtn').onclick=()=>{const b=document.body;b.classList.toggle('map-night');$('#mapModeBtn').textContent=b.classList.contains('map-night')?'夜':'昼'};
 $('#centerPlayerBtn').onclick=()=>focusCapital();
 $('#nationStatus').onclick=copySeed;
 $('#startBtn').onclick=start;$('#newSeedBtn').onclick=confirmNewWorld;$('#newGameBtn').onclick=newGamePicker;$('#recruitBtn').onclick=recruitModal;$('#developBtn').onclick=()=>{const p=game?.map.provinces[game.selected];if(p?.landmark&&!p.landmark.explored&&p.owner===game.player)showExplore(p.id);else developModal()};
 $('#moveBtn').onclick=()=>{const p=game.map.provinces[game.selected];if(!p)return toast('请先点击地图上的省份');if(!canViewProvince(p))return toast('尚未侦察。先夺取接壤领土，即可看到敌省驻军。');if(p.owner!==game.player)return openNation(p.owner);game.moveMode=true;renderMap();toast('已进入调动模式：请选择绿色高亮的相邻己方省份');$('#mapNotice').style.opacity='1';$('#mapNotice span').textContent='点击绿色邻省调动，红色邻省进攻';setTimeout(()=>ifHide(),2400)};
 $('#realtimePause').onclick=togglePause;$('#globalPause').onclick=togglePause;$('#globalMap').onclick=()=>{if(paused){paused=false;syncClock();}setView('map');};$$('[data-speed]').forEach(b=>b.onclick=()=>{syncClock();game.speed=+b.dataset.speed;if(paused){paused=false;syncClock();}renderActions();E.save(game);});$('#pauseBtn').onclick=pauseMenu;$('#helpBtn').onclick=guide;$('#settingsDesktop').onclick=showSettings;$('#policyBtn').onclick=()=>setView('nation');
 $$('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));$('#journalBtn').onclick=()=>{reportTab='journal';setView('reports')};$('#overviewBtn').onclick=()=>setView('diplomacy');
 $('#welcomeAbout').onclick=about;$('#welcomeCommunity').onclick=community;$('#welcomeHelp').onclick=guide;$('#populationBtn').onclick=()=>setView('nation');
 $('#mapInfoBtn').onclick=()=>{const fantasy=game?.map.type==='fantasy';modal(`<h2>${fantasy?describeWorld(game.map):'欧洲风云 · 1936'}</h2><p class="modal-description">${fantasy?`世界种子 <b>${esc(game.map.seed)}</b>。${game.map.provinces.length} 个省份、6 个国家，由种子决定形状、疆域与资源。<br><br>同一种子可重现同一张地图；旗帜为驻军，特殊标记为兴趣点。`:'一张经过简化的真实地理地图，129 个省份与 23 个国家。'}<br><br>选择己方省份，再选择相邻省份进行调动。金色边框是当前选中的领土，敌国需先宣战才能进攻。</p><button class="modal-primary" data-close>返回地图</button>`);};
 $('#panelHost').addEventListener('click',e=>{if(e.target.matches('.panel-content')){if(!game)setView('map');}});
 $('#modalLayer').addEventListener('click',e=>{if(e.target===$('#modalLayer'))closeModal()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#modalLayer').hidden)closeModal();else if(currentView!=='map')setView('map');else pauseMenu();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&game)E.save(game)});
}
function ifHide(){$('#mapNotice').style.opacity=game?.selected!==null?'0':'1';$('#mapNotice span').textContent=game?.selected!==null?'点击相邻省份下令':'选择一个省份，开始你的时代'}
bind();
saveSettings();

import * as E from './engine.js?v=20261212b';
import {generateWorld,randomSeed,describeWorld,createRng} from './world.js?v=20261212b';
import {createNewGameMenu} from './newgame.js?v=20261212b';
import {mapOverlay,updateMapMarkers,updateMapDynamics,visibilityFill,staticLayers,nationBorders,provinceSize} from './render.js?v=20261212b';
import {seasonOf} from './seasons.js?v=20261212b';
let moveSourceId=null,routeStops=[],lastRender=0,paintSig='',borderSig='',overlaySig='',movementSig='',dockSig='',mapBound=false,dockPointer=false,dockDirty=false,dockPointerAt=0,lastOwnId=null,prevOwnId=null;
const PRESETS=[['q','30%'],['h','50%'],['m','80%'],['all','100%']];
let dockPreset=localStorage.getItem('civ-fire-dock')||'h';
if(!PRESETS.some(p=>p[0]===dockPreset))dockPreset='h';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let appMarchPreview=null;
let game=null,settings=loadSettings(),currentView='map',reportTab='journal',mapReady=false,zoom=1,panX=0,panY=0,busy=false,pointerStart=null,modalTransition=0,drawerModalActive=false;
function loadSettings(){try{return JSON.parse(localStorage.getItem('civ-fire-settings'))||{sound:false,reducedMotion:false}}catch{return {sound:false,reducedMotion:false}}}
function toast(text,type=''){const host=$('#toastHost');if(host.lastElementChild?.textContent===text)return;while(host.children.length>=(innerWidth<900?1:2))host.firstElementChild.remove();const t=document.createElement('div');t.className='toast '+type;t.textContent=text;host.append(t);if(settings.reducedMotion){setTimeout(()=>t.remove(),3300);return;}requestAnimationFrame(()=>t.classList.add('shown'));setTimeout(()=>{t.classList.add('leaving');setTimeout(()=>t.remove(),150);},3300);}
function closeModal(){clearTimeout(modalTransition);if(drawerModalActive){drawerModalActive=false;setView('map');return;}const host=$('#modalLayer');if(host.hidden)return;const done=()=>{host.hidden=true;host.classList.remove('visible');$('#modalContent').innerHTML='';};if(settings.reducedMotion||innerWidth<=900)return done();host.classList.remove('visible');modalTransition=setTimeout(done,140);}
function modal(html,className=''){
 clearTimeout(modalTransition);
 if(innerWidth<=900&&game&&$('#welcomeScreen').classList.contains('leaving')){
  drawerModalActive=true;$('#modalLayer').hidden=true;openPanel('指令','指令',html);const box=$('#drawerHost');box.querySelectorAll('[data-close]').forEach(x=>x.onclick=closeModal);return box;
 }
 $('#modalLayer').hidden=false;$('#modalContent').innerHTML=html;$('#modalLayer').classList.toggle('visible',!settings.reducedMotion);
 $('#modalContent').className=className;
 $('#modalContent').querySelectorAll('[data-close]').forEach(x=>x.onclick=closeModal);
 return $('#modalContent');
}
function visualClock(){return game.mode==='turn'?game.turn:game.clockAt+Date.now()-game.lastTick;}
function animateMarch(){
 if(!game||!mapReady||(settings.reducedMotion&&game.mode!=='turn'))return;
 const clock=realtimeRunning()?visualClock():game.clockAt;
 updateMapDynamics(game,appMarchPreview,clock);
}
function createPanGesture(){
 const points=new Map(),samples=[];
 let pinchDistance=0,vx=0,vy=0,active=false,lastTime=0,trackingPointer=null,pinching=false,suppressUntilClear=false,bounce=false;
 function push(x,y,t){samples.push({x,y,t});while(samples.length>6||(samples.length&&t-samples[0].t>140))samples.shift();}
 function stop(){active=false;vx=0;vy=0;bounce=false;}
 function down(e){if(e.target.closest('button')||!game)return;
  stop();samples.length=0;trackingPointer=e.pointerId;pointerMoved=false;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===1)pointerStart={x:e.clientX,y:e.clientY};push(panX,panY,e.timeStamp);
  if(points.size===2){pinching=true;const p=[...points.values()];pinchDistance=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);points.forEach((_,id)=>{if(!$('#mapViewport').hasPointerCapture(id))$('#mapViewport').setPointerCapture(id);});}
 }
 function move(e){if(!points.has(e.pointerId))return;
  const vp=$('#mapViewport'),old=points.get(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!vp.hasPointerCapture(e.pointerId))vp.setPointerCapture(e.pointerId);
  if(suppressUntilClear)return;
  if(Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>9)pointerMoved=true;
  if(points.size===2){pinching=true;const p=[...points.values()],d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(pinchDistance&&d){zoom*=1+(d-pinchDistance)/400;pinchDistance=d;applyMapTransform({clamped:true});}return;}
  if(!pointerMoved||pinching)return;
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform($('#mapZoom').getScreenCTM().inverse()),oldPoint=new DOMPoint(old.x,old.y).matrixTransform($('#mapZoom').getScreenCTM().inverse());
  panX+=point.x-oldPoint.x;panY+=point.y-oldPoint.y;applyMapTransform();
  if(trackingPointer===e.pointerId){samples.length=0;push(panX,panY,e.timeStamp);lastTime=e.timeStamp;trackingPointer=null;}
  else if(!trackingPointer)push(panX,panY,e.timeStamp);
 }
 function release(e,cancel=false){
  if(!points.has(e.pointerId))return;
  const wasPinching=pinching||suppressUntilClear;
  points.delete(e.pointerId);if($('#mapViewport').hasPointerCapture(e.pointerId))$('#mapViewport').releasePointerCapture(e.pointerId);
  if(!points.size){pinching=false;suppressUntilClear=false;}
  if(wasPinching)suppressUntilClear=!!points.size;
  if(points.size||wasPinching||cancel||settings.reducedMotion){samples.length=0;stop();}else if(pointerMoved){
   const recent=samples.filter(s=>e.timeStamp-s.t<=140);
   if(recent.length>=2){const dt=recent.at(-1).t-recent[0].t;if(dt>8){vx=(recent.at(-1).x-recent[0].x)/dt;vy=(recent.at(-1).y-recent[0].y)/dt;active=Math.hypot(vx,vy)>.005;lastTime=e.timeStamp;}}
  }
  if(!points.size){bounce=true;setTimeout(()=>pointerMoved=false,70);}
 }
 function frame(t){
  if(!game)return;
  const dt=Math.min(40,Math.max(1,t-(lastTime||t)));lastTime=t;
  if(active&&!settings.reducedMotion){
   panX+=vx*dt;panY+=vy*dt;
   vx*=Math.exp(-dt/220);vy*=Math.exp(-dt/220);applyMapTransform();
   const b=viewportBounds();
   if((panX>b.x&&vx<0)||(panX<-b.x&&vx>0))vx=0;
   if((panY>b.y&&vy<0)||(panY<-b.y&&vy>0))vy=0;
   if(Math.hypot(vx,vy)<.05){active=false;bounce=true;}
   return;
  }
  if(!bounce)return;
  if(settings.reducedMotion){applyMapTransform({clamped:true});bounce=false;return;}
  const b=viewportBounds(),k=1-Math.exp(-dt/170);
  const tx=Math.max(-b.x,Math.min(b.x,panX)),ty=Math.max(-b.y,Math.min(b.y,panY));
  panX+=(tx-panX)*k;panY+=(ty-panY)*k;applyMapTransform();
  if(Math.abs(tx-panX)<.02&&Math.abs(ty-panY)<.02){panX=tx;panY=ty;bounce=false;}
 }
 return {down,move,release,frame,stop};
}
function animateMarchAndFrame(now){panGesture.frame(now);animateMarch(now);requestAnimationFrame(animateMarchAndFrame);}
const panGesture=createPanGesture();
requestAnimationFrame(animateMarchAndFrame);

function provinceEl(id){return $(`#provinces [data-id="${id}"]`)}
function initMap(){
 const svg=$('#mapSvg'),provinces=$('#provinces'),ns='http://www.w3.org/2000/svg',m=game.map;
 provinces.setAttribute('filter','url(#landTexture)');
 $('#provinceBorders').setAttribute('pointer-events','none');
 $('#nationBorders').setAttribute('pointer-events','none');
 $('#provinceEffects').setAttribute('pointer-events','none');
 $('#movementLayer').setAttribute('pointer-events','none');
 const sx=m.startX||0,sy=m.startY||0,w=m.width||1300,h=m.height||950;
 svg.setAttribute('viewBox',`${sx} ${sy} ${w} ${h}`);
 svg.setAttribute('preserveAspectRatio','xMidYMid meet');
 $('#miniMapSvg').setAttribute('viewBox',`${sx} ${sy} ${w} ${h}`);
 for(const [name,value] of [['x',sx],['y',sy],['width',w],['height',h]])$('#miniSea').setAttribute(name,value);
 const sea=`M${sx-260} ${sy-260}h${w+520}v${h+520}h-${w+520}Z`,layers=staticLayers(m);
 $('#ocean').innerHTML=`<path class="ocean-fill" d="${sea}"/><path class="coast-glow" d="${layers.coast}"/>`;
 $('#provinceBorders').innerHTML=`<path class="province-border" d="${layers.borders}"/><path class="sea-lane" d="${layers.lanes||''}"/><g class="terrain-marks">${layers.terrain}</g>`;
 m.provinces.forEach(p=>{
  const el=document.createElementNS(ns,'path');el.setAttribute('d',p.path);el.setAttribute('class','province-fill');el.dataset.id=p.id;el.setAttribute('tabindex','0');el.setAttribute('role','button');provinces.append(el);
 });
 if(!mapBound){mapBound=true;
  provinces.addEventListener('click',e=>{const t=e.target.closest('[data-id]');if(t&&!pointerMoved)handleProvince(+t.dataset.id);});
  svg.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-id]')){e.preventDefault();handleProvince(+e.target.dataset.id)}});
  setupPanZoom();
 }
 paintSig='';borderSig='';dockSig='';paintProvinces();
 mapReady=true;renderMap();requestAnimationFrame(()=>{if(game&&mapReady)focusCapital()});
}
function paintProvinces(){
 const sig=`${game.displayMode||'political'}|${game.map.provinces.map(p=>p.owner).join(',')}|${(game.visibleIds||[]).join(',')}`;
 if(sig===paintSig)return;paintSig=sig;
 game.map.provinces.forEach(p=>{const el=provinceEl(p.id);if(el)el.style.setProperty('--map-fill',visibilityFill(game,p));el.style.fill='var(--map-fill)';});
 const nb=nationBorders(game);
 if(nb.signature!==borderSig){borderSig=nb.signature;$('#nationBorders').innerHTML=`<path class="nation-border-glow" d="${nb.d}"/><path class="nation-border" d="${nb.d}"/>`;}
}
function renderMap(){
 if(!mapReady||!game)return;
 paintProvinces();
 const sel=game.selected===null?null:game.map.provinces[game.selected],own=!!sel&&sel.owner===game.player;
 const tg=new Map((sel?E.targets(game,sel.id):[]).map(t=>[t.id,t]));
 const src=sel?(own?pickExplicitSource(sel.id):pickSource(sel.id)):null,plan=src?E.planMarch(game,game.player,src.id,sel.id):null;
 game.map.provinces.forEach(p=>{
  const el=provinceEl(p.id);if(!el)return;
  const t=tg.get(p.id)||(p.id===game.selected&&src?{kind:own?'reinforce':E.isWild(sel)?'wild':'war'}:null),vis=E.isVisible(game,p.id);
  el.classList.toggle('selected',game.selected===p.id);
  el.classList.toggle('move-target',t?.kind==='reinforce');
  el.classList.toggle('battle-target',t?.kind==='wild'||t?.kind==='war');
  el.classList.toggle('blocked-target',t?.kind==='blocked');
  el.classList.toggle('source-target',!!src&&src.id===p.id);
  el.classList.toggle('uneasy',!!p.unrest&&p.owner===game.player);
  el.setAttribute('aria-label',`${p.name}，${p.owner===game.player?'我方属地':game.nations[p.owner]?.name||p.nation}${vis?`，驻军 ${Math.floor(p.army)}`:'，战争迷雾'}`);
 });
 const structure=[game.player,game.selected,(game.visibleIds||[]).join(','),...game.map.provinces.map(p=>p.owner),...Object.values(game.nations).filter(n=>n.alive).map(n=>n.id)].join('|');
 if(structure!==overlaySig){overlaySig=structure;$('#provinceEffects').innerHTML=mapOverlay(game,markerScale());}
 updateMapMarkers(game);
 appMarchPreview=routeStops.length>1?routeStops:(plan?.ok?plan.path:null);
 $('#journalDot').style.display=game.logs.length&&game.turn>1?'inline-block':'none';
}
let miniMapBounds='';
function updateMiniMap(){
 if(!game||!mapReady)return;
 const matrix=$('#mapSvg').getScreenCTM();if(!matrix)return;
 const viewport=$('#mapViewport').getBoundingClientRect(),inverse=matrix.inverse();
 const topLeft=new DOMPoint(viewport.left,viewport.top).matrixTransform(inverse),bottomRight=new DOMPoint(viewport.right,viewport.bottom).matrixTransform(inverse);
 const values=[Math.min(topLeft.x,bottomRight.x),Math.min(topLeft.y,bottomRight.y),Math.abs(bottomRight.x-topLeft.x),Math.abs(bottomRight.y-topLeft.y)],signature=values.map(v=>v.toFixed(1)).join(',');
 if(signature===miniMapBounds)return;miniMapBounds=signature;
 const rect=$('#miniWindow');rect.setAttribute('x',values[0]);rect.setAttribute('y',values[1]);rect.setAttribute('width',values[2]);rect.setAttribute('height',values[3]);
}
function renderLedger(){
 const n=game.nations[game.player],stats=E.playerStats(game),armies=E.playerArmyStats(game);
 $('#ledgerNation').textContent=n.name+ (game.map.type==='europe'?'王国':'');
 $('#ledgerCores').textContent=`核心 ${stats.provinces}`;
 $('#ledgerFlag').style.background=flagStyle(game.player,n.color);
 $('#ledgerGold').textContent=`国库 ${Math.floor(n.gold)}`;
 $('#ledgerArmy').textContent=`兵力 ${armies.total}`;
 $('#ledgerStability').textContent=`安定 ${stats.happiness}%`;
 $('#ledgerIncome').textContent=`收入 ${stats.income.net>=0?'+':''}${stats.income.net}`;
 $('#ledgerPopulation').textContent=`人口 ${stats.population}`;
 $('#ledgerUpkeep').textContent=`军费 −${stats.income.maintenance}`;
 $('#ledgerDate').textContent=`第 ${game.turn} 回合`;
 updateMiniMap();
}
function renderQuickOrders(){
 const jobs=game.jobs.filter(j=>j.nation===game.player).slice(0,3),icons={move:'i-route',recruit:'i-helmet',build:'i-factory',research:'i-tech'};
 $('#quickOrders').innerHTML=`<button data-quick="nation" class="quick-nation" title="国家概览"><i style="background:${flagStyle(game.player,game.nations[game.player].color)}"></i></button><button data-quick="technology" title="科技与内政"><svg class="ui-icon"><use href="#i-tech"/></svg></button>`+jobs.map(job=>`<button data-quick="job" data-job="${job.id}" title="${job.type==='move'?'行军':job.type==='recruit'?'募兵':job.type==='build'?'建设':'研究'} · 第 ${job.dueTurn??game.turn} 回合"><svg class="ui-icon"><use href="#${icons[job.type]||'i-factory'}"/></svg><small>${job.dueTurn??game.turn}</small></button>`).join('');
}
function render(){
 if(!game)return;
 if(!mapReady)initMap();
 const faction=game.nations[game.player];
 if(!faction?.alive){showGameOver();return;}
 const stats=E.playerStats(game),income=stats.income;
 $('#dateLabel').textContent=E.dateLabel(game);$('#turnLabel').textContent=`Turn: ${game.turn}`;
 $('#playerNationName').textContent=faction.name;
 $('#nationSeed').textContent=game.map.type==='fantasy'?`种子 ${game.map.seed}`:'欧洲 · 1936';
 $('#nationFlag').textContent='';$('#nationFlag').style.background=flagStyle(game.player,faction.color);
 $('#goldValue').textContent=Math.floor(faction.gold).toLocaleString('zh-CN');$('#incomeValue').textContent=`${income.net>=0?'+':''}${income.net} / 日`;
 $('#incomeValue').className=income.net>=0?'positive':'';
 updateArmyHud();$('#provinceCountValue').textContent=stats.provinces;
 $('#movementValue').textContent=E.movementPoints(game,game.player).toFixed(1);$('#movementRate').textContent=`下回合 +${E.baseMovement(game,game.player).toFixed(1)}`;
 renderMap();renderCard();renderDock();renderActions();renderLedger();renderQuickOrders();
 const v=E.victoryProgress(game);
 if(v.percent>=100&&!game.victoryShown){game.victoryShown=true;E.achievement(game,'conqueror');E.save(game);showVictory();}
 if(!$('#drawerHost').hidden){if(currentView==='nation')renderNationPane();if(currentView==='diplomacy')renderDiplomacy();if(currentView==='reports')renderReports();if(currentView==='management')openManagement();}
}
function canViewProvince(){return true}
function updateArmyHud(){const a=E.playerArmyStats(game);$('#armyValue').textContent=a.total.toLocaleString('zh-CN');$('#armyLabel').textContent=a.moving?`外派 ${a.moving}`:'全部驻守';}
function renderCard(){
 const p=game.selected===null?null:game.map.provinces[game.selected];
 $('#cardEmpty').hidden=!!p;$('#cardBody').hidden=!p;
 $('#contextBar').classList.toggle('has-selection',!!p);
 if(!p)return;
 const own=p.owner===game.player,vis=E.isVisible(game,p.id),source=own?pickExplicitSource(p.id):pickSource(p.id);
 $('#provinceKicker').textContent=routeStops.length>1?`移动至 · ${routeStops.map(id=>game.map.provinces[id].name).join(' → ')}`:source?`${source.name} → ${p.name}`:own?'出发地 · 再选目的地':'先选出发地';
 $('#provinceName').textContent=p.name;
 $('#provinceArmy').textContent=vis?Math.floor(p.army):'？';
 $('#provincePopulation').textContent=vis?Math.floor(p.population):'？';
 $('#provinceIncome').textContent=vis?`+${Math.round(p.baseIncome+(p.industry-1)*2+(p.farm-1)*.6)}`:'？';
 $('#provinceWall').textContent=vis?`${p.wall} 级`:'？';
 $('#provinceHint').textContent=provinceHint(p,vis);
}
function dockAmount(p,preset){
 const avail=Math.max(0,Math.floor(p.army));if(avail<1)return 0;
 const v=preset==='q'?Math.floor(avail*.3):preset==='h'?Math.floor(avail*.5):preset==='m'?Math.floor(avail*.8):avail;
 return Math.max(1,Math.min(avail,v));
}
function sendArmy(toId,fromId){
 const from=fromId===undefined||fromId===null?(game.selected===null?null:game.map.provinces[game.selected]):game.map.provinces[fromId];
 if(!from||from.owner!==game.player)return toast('请先选中我方出发省','error');
 const custom=routeStops.length>1&&routeStops[0]===from.id&&routeStops.at(-1)===toId?routeStops:null;
 const plan=E.planMarch(game,game.player,from.id,toId);
 if(!plan.ok)return toast(plan.reason,'error');
 const amount=dockAmount(from,dockPreset);
 if(!amount)return toast('该省已无兵可调','error');
 const r=E.transfer(game,from.id,toId,amount,custom);
 if(r.error){toast(r.error,'error');dockSig='';renderDock();return;}
 moveSourceId=null;routeStops=[];
 toast(`行军令已下达 · ${amount} 人将于下一回合前往 ${game.map.provinces[toId].name}`);
 sound('move');E.save(game);dockSig='';render();
}
function syncOwnHistory(){
 if(lastOwnId!==null||prevOwnId!==null||!game||game.selected===null)return;
 const p=game.map.provinces[game.selected];if(p&&p.owner===game.player)lastOwnId=game.selected;
}
function pickExplicitSource(toId){
 if(moveSourceId!==null&&moveSourceId!==toId){
  const p=game.map.provinces[moveSourceId];
  if(p&&p.owner===game.player&&Math.floor(p.army)>0&&E.planMarch(game,game.player,p.id,toId).ok)return p;
 }
 if(innerWidth<=900)return null;
 syncOwnHistory();
 for(const id of [lastOwnId,prevOwnId]){if(id===null||id===toId)continue;const p=game.map.provinces[id];if(p&&p.owner===game.player&&Math.floor(p.army)>0&&E.planMarch(game,game.player,p.id,toId).ok)return p;}
 return null;
}
function pickSource(toId){
 const t=game.map.provinces[toId];if(!t)return null;
 const explicit=pickExplicitSource(toId);if(explicit)return explicit;
 if(innerWidth<=900)return null;
 return game.map.provinces.filter(p=>p.owner===game.player&&p.id!==toId&&Math.floor(p.army)>0&&E.planMarch(game,game.player,p.id,toId).ok).sort((a,b)=>b.army-a.army)[0]||null;
}
function beginRoute(){
 const p=game.selected===null?null:game.map.provinces[game.selected];
 if(routeStops.length){routeStops=[];toast('已取消移动至路线');render();return;}
 if(moveSourceId===null&&p?.owner===game.player)moveSourceId=p.id;
 if(moveSourceId===null)return toast('先点一个我方出发省，再使用“移动至”','error');
 routeStops=[moveSourceId];setView('map');toast('依次点途经友省，再点目的地，按“移动”确认');render();
}
function extendRoute(id){
 if(game.selected===id){routeStops=[];return openProvincePanel();}
 const last=routeStops.at(-1),previous=routeStops.indexOf(id),target=game.map.provinces[id];
 if(previous>=0)routeStops=routeStops.slice(0,previous+1);
 else{
  if(!game.map.provinces[last].neighbors.includes(id))return toast('只能沿相邻省份规划路线','error');
  const friendly=E.canTraverse(game,game.player,target.owner),enemy=E.isWild(target)||E.atWar(game,game.player,target.owner);
  if(!friendly&&!enemy)return toast('途经地需要通行权，目的地还需要处于战争状态','error');
  routeStops.push(id);
 }
 game.selected=id;dockSig='';render();E.save(game);
}
function marchNote(p){
 if(!E.isVisible(game,p.id))return '战争迷雾：这里与你的疆域不接壤';
 const near=game.map.provinces.find(x=>x.owner===game.player&&x.neighbors.includes(p.id));
 if(!near)return '与你的疆域不接壤';
 return E.planMarch(game,game.player,near.id,p.id).reason||'当前无法出兵';
}
function ownCutOff(id){return !game.map.provinces.some(x=>x.owner===game.player&&x.id!==id&&E.planMarch(game,game.player,x.id,id).ok);}
function quickRecruit(){
 const p=game.selected===null?null:game.map.provinces[game.selected];
 if(!p||p.owner!==game.player)return toast('请先选中我方省份','error');
 if(E.activeJobs(game,p.id,'recruit').length)return toast('此地已有军团在训练','error');
 const gold=game.nations[game.player].gold;
 let amount=Math.min(50,p.population-1,Math.floor(gold/3.2));amount-=amount%10;
 if(amount<10)return toast(gold<32?'国库不足，无法征兵':'本地可动员人口不足','error');
 const r=E.recruit(game,amount);
 toast(r.error||`${p.name} 开始训练 ${amount} 人 · 第 4 回合完成`,r.error?'error':'');
 if(!r.error){E.recordFirst(game,'first-army');sound('coin');}
 E.save(game);dockSig='';render();
}
function battleState(v){return v.win?(v.days<1?'即将占领':`约 ${Math.ceil(v.days)} 天`):'兵力不足';}
function frontSummary(id){const f=E.frontAt(game,id);if(!f)return '';const v=E.frontView(game,f);if(!v)return '';const tags=[...v.defLabels,...v.atkLabels].map(l=>`${l.text} ${l.value}`).join(' · ');return `⚔ ${f.attacker===game.player?'我方进攻':'敌军进攻'} · 攻 ${v.attack} ⚔ 守 ${v.defense} · ${battleState(v)}${tags?`｜${tags}`:''}`;}
function provinceHint(p,vis){
 const front=frontSummary(p.id);if(front)return front;
 if(!vis)return '未探索：先占领附近领土，才能查看兵力与收入。';
 if(p.owner===game.player)return p.landmark?`${p.landmark.glyph} ${p.landmark.name}`:'';
 const name=game.nations[p.owner]?.name||p.nation,src=pickSource(p.id),amount=src?dockAmount(src,dockPreset):0,v=amount?E.forecast(game,game.player,p.id,amount):null;
 const siege=E.encircled(game,p.id)?'包围中 · 军心涣散 · 逃兵 3%/日。':'';
 const base=E.isWild(p)?'野地：可直接进攻。':E.atWar(game,game.player,p.owner)?`正与${name}交战。`:`与${name}尚未宣战，可在外交面板操作。`;
 return siege+base+(v?[...v.defLabels,...v.atkLabels].map(l=>`${l.text} ${l.value}`).join(' · '):'');
}
function renderDock(){
 const dock=$('#commandDock'),mobile=innerWidth<=900;
 if(!game||!mapReady){dock.hidden=true;return;}
 const p=game.selected===null?null:game.map.provinces[game.selected];
 dock.hidden=!p;if(!p){dockSig='';return;}
 const own=p.owner===game.player,src=own?pickExplicitSource(p.id):pickSource(p.id),amount=src?dockAmount(src,dockPreset):0,ready=!!src&&!!amount;
 if(mobile){
  if(dock.dataset.layout!=='mobile'){
   dock.innerHTML='<div class="dock-compact official-mobile-dock"><button class="primary direct-march" title="移动"><span class="direct-label">行进</span><i class="dock-arrow" aria-hidden="true">»</i></button><button data-act="recruit" title="募兵"><span>募兵</span><i class="dock-arrow" aria-hidden="true">›</i></button><button data-act="more" title="更多"><span>更多</span></button><button data-act="province" title="移动至"><span>移动到</span><i class="dock-arrow" aria-hidden="true">»</i></button></div>';
   dock.dataset.layout='mobile';
  }
  const button=dock.querySelector('.direct-march');button.disabled=false;button.classList.toggle('ready',ready);
  if(ready){delete button.dataset.act;button.dataset.target=p.id;button.dataset.from=src.id;button.title=`从${src.name}向${p.name}${own?'调兵':'出兵'} ${amount} 人`;}
  else{delete button.dataset.target;delete button.dataset.from;button.dataset.act='province';button.title=own?'选择目的地，或查看当前省份':'查看目标与行军要求';}
  button.setAttribute('aria-label',button.title);dockSig=String(p.id);return;
 }
 if(dock.dataset.layout!=='classic'){
  dock.innerHTML='<div class="dock-compact"><button class="primary direct-march" title="移动"><span class="direct-label">行进</span><i class="dock-arrow" aria-hidden="true">»</i></button><button data-act="recruit" title="在选中省份募兵"><span>募兵</span><i class="dock-arrow" aria-hidden="true">›</i></button><button data-act="more" title="国家、外交、建设与生产"><span>更多</span></button><button data-act="province" title="逐省规划移动路线"><span>移动到</span><i class="dock-arrow" aria-hidden="true">»</i></button></div>';dock.dataset.layout='classic';
 }
 if(dockSig!==String(p.id))$('#timeTarget').title=`定位 ${p.name}`;
 const button=dock.querySelector('.direct-march');button.dataset.target=p.id;button.dataset.from=src?.id??'';button.disabled=!ready;button.classList.toggle('ready',ready);button.title=src?`${src.name} → ${p.name} · ${amount} 人`:'先点一个仍有驻军的我方省份，再点这里';button.setAttribute('aria-label',button.title);dockSig=String(p.id);
}
function openProvincePanel(){
 const p=game.map.provinces[game.selected];if(!p)return;
 const own=p.owner===game.player,vis=E.isVisible(game,p.id),src=own?pickExplicitSource(p.id):pickSource(p.id),amount=src?dockAmount(src,dockPreset):0,nation=game.nations[p.owner],name=nation?.name||p.nation||'未占领地区';
 const f=!own&&amount?E.forecast(game,game.player,p.id,amount):null,reason=!src&&!own?marchNote(p):'',count=E.provincesOf(game,p.owner).length;
 const raw=own?Math.max(0,Math.min(50,p.population-1,Math.floor(game.nations[game.player].gold/3.2))):0,rec=raw-raw%10,income=Math.round(p.baseIncome+(p.industry-1)*2+(p.farm-1)*.6),flag=flagStyle(p.owner,nation?.color||'#66706a');
 openPanel(esc(name),'省份',`<div class="compact-province aoh-province">
  <div class="aoh-faction-line"><i style="background:${flag}" aria-label="${esc(name)}"></i><div><strong>${esc(name)}${game.map.type==='europe'?'王国':''}</strong><small>${esc(p.name)}${p.capital?' · 首都':''} · 辖区 ${count}</small></div></div>
  <div class="commander-data"><div class="commander-portrait">${own?'<img src="assets/commander.png" alt="统帅画幅"/>':'<svg class="ui-icon"><use href="#i-helmet"/></svg>'}<i style="background:${flag}"></i></div><dl><div><dt>人口</dt><dd>${vis?Math.floor(p.population):'—'}</dd></div><div><dt>驻军</dt><dd>${vis?Math.floor(p.army):'—'}</dd></div><div><dt>地形</dt><dd>${p.terrain}</dd></div><div><dt>安定</dt><dd>${own?Math.floor(p.happiness)+'%':'—'}</dd></div></dl></div>
  <div class="realm-vitals"><div><span>科技等级</span><strong>${own?game.techs.length+' / 4':'—'}</strong></div><div><span>经济</span><strong>${vis?'+'+income:'—'}</strong></div></div>
  <h3 class="aoh-section-heading">外交</h3><button class="aoh-list-row" id="panelDiplomacy"><span class="mini-nation-flag" style="background:${flag}" aria-label="${esc(name)}"></span><span>${own?'文明关系':esc(name)}<small>${own?'贸易、同盟与战争':E.atWar(game,game.player,p.owner)?'交战中':'关系 '+Math.floor(nation?.relation??0)+' · 查看指令'}</small></span><b>${!own&&!E.atWar(game,game.player,p.owner)?Math.floor(nation?.relation??0):E.atWar(game,game.player,p.owner)?'战':'›'}</b></button>
  <h3 class="aoh-section-heading">行动</h3>${own?`<div class="compact-local-actions aoh-decisions"><button id="panelRecruit">募兵${rec?' +'+rec:''}</button><button id="panelDevelop">建设</button><button id="panelSetSource">行军出发地</button></div>`:''}${frontSummary(p.id)||provinceHint(p,vis)?`<p class="province-brief">${esc(frontSummary(p.id)||provinceHint(p,vis))}</p>`:''}
  ${src&&amount?`<h3 class="aoh-section-heading">部队命令</h3><div class="seg">${PRESETS.map(([key,text])=>`<button data-preset="${key}" class="${dockPreset===key?'active':''}">${text}</button>`).join('')}</div><button class="modal-primary compact-action" data-target="${p.id}" data-from="${src.id}">行进 ${amount}</button>`:reason?`<p class="province-brief">${esc(reason)}</p>`:''}${f?`<p class="province-brief">攻 ${f.attack} / 守 ${f.defense} · ${[...f.defLabels,...f.atkLabels].map(l=>`${l.text} ${l.value}`).join(' · ')}</p>`:''}</div>`);
 $$('#drawerHost [data-preset]').forEach(b=>b.onclick=()=>{dockPreset=b.dataset.preset;localStorage.setItem('civ-fire-dock',dockPreset);dockSig='';renderDock();openProvincePanel();});
 const send=$('#drawerHost [data-target]');if(send)send.onclick=()=>{setView('map');sendArmy(p.id,src.id);};
 $('#panelRecruit')?.addEventListener('click',()=>innerWidth<=900?recruitModal():quickRecruit());$('#panelDevelop')?.addEventListener('click',developModal);
 $('#panelDiplomacy')?.addEventListener('click',()=>!own&&nation?.alive?openNation(p.owner):renderDiplomacy());
 $('#panelSetSource')?.addEventListener('click',()=>{moveSourceId=p.id;routeStops=[];setView('map');toast(`${p.name} 已设为出发地 · 请选择目的地`);render();});
}
function showMapInfo(){const fantasy=game?.map.type==='fantasy';modal(`<h2>${fantasy?describeWorld(game.map):'欧洲 · 1936'}</h2><p class="modal-description">${game.map.provinces.length} 个省份${fantasy?' · 随机地图':' · 欧洲 · 23 国'}<br>先选出发地，再选目的地，手机使用“移动”确认出兵，桌面使用“调兵/出兵”。全国征兵、建设与外交在“管理”里。</p><button class="modal-primary" data-close>返回</button>`);}
function openManagement(){
 const tasks=game.jobs.filter(j=>j.nation===game.player&&j.type!=='move').sort((a,b)=>(a.dueTurn??game.turn)-(b.dueTurn??game.turn)),n=game.nations[game.player],stats=E.playerStats(game);
  openPanel('管理','管理',`<div class="nation-ledger"><span>${Math.floor(n.gold)} 金库<small>${stats.income.net>=0?'+':''}${stats.income.net} / 日</small></span><span>${stats.provinces} 省<small>${Math.floor(game.day)} 天 · ${seasonOf(game).name}</small></span></div><nav class="management-links"><button data-view="nation">国家</button><button data-view="diplomacy">外交</button><button data-view="reports">战报</button><button id="manageSettings">设置</button></nav><section class="manager-section"><h3>全军</h3><button class="modal-primary" data-act="recruit-all">全部征兵</button><button class="modal-secondary" data-act="develop-all">全部升级</button><button class="modal-secondary" id="manageGather">内陆调兵到当前省</button><button class="modal-secondary" id="manageTurnRules">回合与行动点</button></section><section class="manager-section"><h3>地图</h3><button id="manageResetZoom">回到全景</button><button id="manageCenter">回首都</button><button id="manageNewMap">换一张地图</button><button id="manageMapInfo">地图信息</button></section>${tasks.length?`<section class="manager-section"><h3>当前生产 · ${tasks.length} 项</h3>${tasks.map(j=>`<div class="queue-row" data-due-turn="${j.dueTurn??game.turn}"><span>${game.map.provinces[j.province]?.name||'国家研究'}<small>${j.type==='recruit'?`训练 ${j.amount} 人`:j.type==='build'?{farm:'农业建设',industry:'工业建设',wall:'城防建设',stability:'安定民心'}[j.buildType]:j.type==='research'?'科技研究':'勘察'}</small></span><strong>第 ${j.dueTurn ?? game.turn} 回合</strong></div>`).join('')}</section>`:''}`);
 $$('#drawerHost [data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
 $('#manageSettings').onclick=showSettings;$('#manageResetZoom').onclick=()=>{setView('map');smoothZoom(1)};$('#manageCenter').onclick=()=>{setView('map');focusCapital()};
 $('#manageNewMap').onclick=confirmNewWorld;$('#manageMapInfo').onclick=showMapInfo;
 $('#manageGather').onclick=()=>{const r=E.gatherInterior(game,game.selected,dockPreset);toast(r.error||r.success,r.error?'error':'');if(!r.error){E.save(game);dockSig='';render();}else if(!game.selected)setView('map');};
 $('#manageTurnRules').onclick=guide;
}
function mapFit(){const m=game.map,vp=$('#mapViewport'),W=vp.clientWidth||innerWidth,H=vp.clientHeight||innerHeight,w=m.width||1300,h=m.height||950,s0=Math.min(W/w,H/h);return {W,H,w,h,s0,ox:(W-w*s0)/2,oy:(H-h*s0)/2,startX:m.startX||0,startY:m.startY||0};}
function markerScale(){const s=mapFit().s0*zoom;return Math.max(.55,Math.min(2.4,.62*provinceSize(game.map)/36,1/s));}
let lastMarkerScale=0;
function viewportBounds(){return {x:Math.max(360*(zoom-1),(game.map.width||1300)*(zoom-1)/2),y:Math.max(260*(zoom-1),(game.map.height||950)*(zoom-1)/2)};}
function applyMapTransform({clamped=false}={}){
 if(!game)return;
 if(zoom<1)zoom=1;if(zoom>3.2)zoom=3.2;
 if(clamped){const b=viewportBounds();panX=Math.max(-b.x,Math.min(b.x,panX));panY=Math.max(-b.y,Math.min(b.y,panY));}

 const cx=(game.map.startX||0)+(game.map.width||1300)/2,cy=(game.map.startY||0)+(game.map.height||950)/2;$('#mapZoom').setAttribute('transform',`translate(${cx},${cy}) scale(${zoom}) translate(${-cx+panX/zoom},${-cy+panY/zoom})`);
 const k=markerScale();
 if(Math.abs(k-lastMarkerScale)>.02){lastMarkerScale=k;if(mapReady)renderMap();}
 updateMiniMap();
}
function focusSelected(){const p=game?.selected===null?null:game?.map.provinces[game?.selected];if(p){if(currentView!=='map')setView('map');zoom=2.2;const f=mapFit(),mx=f.startX+f.w/2,my=f.startY+f.h/2;panX=(f.W/2-f.ox)/f.s0+f.startX-mx-zoom*(p.cx-mx);panY=(f.H/2-f.oy)/f.s0+f.startY-my-zoom*(p.cy-my);applyMapTransform({clamped:true});return;}focusCapital();}
function focusCapital(){
 const own=E.provincesOf(game,game.player);if(!own.length)return;
 const m=game.map,ids=new Set(own.map(p=>p.id));
 own.forEach(p=>p.neighbors.forEach(n=>ids.add(n)));
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 ids.forEach(i=>{const p=m.provinces[i];if(!p)return;x0=Math.min(x0,p.cx);y0=Math.min(y0,p.cy);x1=Math.max(x1,p.cx);y1=Math.max(y1,p.cy);});
 const xc=(x0+x1)/2,yc=(y0+y1)/2,pad=80,rw=Math.max(260,x1-x0+pad*2),rh=Math.max(260,y1-y0+pad*2);
 const f=mapFit(),mobile=f.W<=900,top=mobile?(f.W<600?105:42):$('#hudTop').getBoundingClientRect().bottom,bottom=mobile?f.H-(f.W<600?118:48):$('#hudBottom').getBoundingClientRect().top;
 const availH=Math.max(120,bottom-top-12),availW=f.W-12;
 zoom=Math.max(1,Math.min(f.W<600?3.2:1.8,availW/(rw*f.s0),availH/(rh*f.s0)));
 const mx=f.startX+f.w/2,my=f.startY+f.h/2;
 panX=(f.W/2-f.ox)/f.s0+f.startX-mx-zoom*(xc-mx);
 panY=(top+availH/2-f.oy)/f.s0+f.startY-my-zoom*(yc-my);
 applyMapTransform({clamped:true});
}
function renderActions(){
 $('#nextTurn').disabled=busy;$('#nextTurn').setAttribute('aria-label',busy?'正在结算当前回合':'结束当前回合并结算');$('#nextTurnLabel').textContent=busy?'结算中':'新的回合';$('#turnFlag').style.background=flagStyle(game.player,game.nations[game.player].color);
 $('#turnProvince').textContent=game.map.provinces[game.selected]?.name||game.nations[game.player].name;
 const tasks=game.jobs.filter(j=>j.nation===game.player&&j.type!=='move');$('#productionSummary').textContent=tasks.length?`${tasks.length} 生产`:'';
 $('#hudManageBtn').title=tasks.length?`查看 ${tasks.length} 项生产进度`:'全国管理';
}
function realtimeRunning(){return !!game&&document.visibilityState==='visible'&&$('#welcomeScreen').classList.contains('leaving');}
function handlePanelCompletion(){if(currentView==='nation')renderNationPane();if(currentView==='reports')renderReports();if(currentView==='management')openManagement();}
function updateCardNumbers(){const p=game.map.provinces[game.selected];if(!p)return;const vis=E.isVisible(game,p.id);$('#provinceArmy').textContent=vis?Math.floor(p.army):'？';$('#provincePopulation').textContent=vis?Math.floor(p.population):'？';$('#provinceHint').textContent=provinceHint(p,vis);}
function tick(){if(dockDirty&&!dockPointer&&Date.now()-dockPointerAt>350&&innerWidth<900){dockDirty=false;dockSig='';renderDock();}}
setInterval(tick,250);
function endTurn(){
 if(busy||!game||drawerModalActive)return;
 busy=true;clearTutorial();renderActions();let notes=[];
 try{
  notes=E.advanceTurn(game);moveSourceId=null;routeStops=[];appMarchPreview=null;dockSig='';E.save(game);render();
 }finally{busy=false;renderActions();}
 notes.slice(0,2).forEach(n=>toast(`${n.title} · ${n.text}`));
}
function flagStyle(id,fallback){
 const flags={FRA:'linear-gradient(90deg,#294c8f 33%,#eee 33% 66%,#c64d52 66%)',DEU:'linear-gradient(#222 33%,#aa4342 33% 66%,#c2a450 66%)',GBR:'linear-gradient(35deg,transparent 42%,#eee 42% 50%,#b9474e 50% 57%,transparent 57%),#344b7c',ESP:'linear-gradient(#a93f3b 25%,#d7b451 25% 75%,#a93f3b 75%)',POL:'linear-gradient(#ddd 50%,#b74956 50%)',ITA:'linear-gradient(90deg,#557454 33%,#ddd 33% 66%,#ad4850 66%)'};
 return flags[id]||fallback;
}

function handleProvince(id){
 if(drawerModalActive||busy||currentView!=='map')return;
 clearTutorial();
 const tapped=game.map.provinces[id];
 if(routeStops.length)return extendRoute(id);
 if(game.selected===id)return openProvincePanel();
 const r=E.select(game,id);
 if(r.error){toast(r.error,'error');render();return;}
 if(tapped&&tapped.owner===game.player){if(innerWidth<=900&&moveSourceId===null)moveSourceId=id;prevOwnId=lastOwnId;lastOwnId=id;}
 dockSig='';render();E.save(game);
}
function recruitModal(){
 const p=game.map.provinces[game.selected];if(!p||p.owner!==game.player){toast('请先选择我方省份','error');return;}
 let amount=Math.min(100,Math.floor(game.nations[game.player].gold/3.2),p.population-1);
 amount=Math.max(0,amount-amount%10);
 const show=()=>{
  const cost=E.recruitCost(amount),box=modal(`<span class="modal-kicker">国家动员 · ${esc(p.name)}</span><h2>征召军团</h2><p class="modal-description">金币与人口会在下令时投入，第 4 回合训练完成后驻军到账。训练期间可以继续发布其他命令。</p><div class="modal-statline"><span>本地可动员人口</span><strong>${Math.floor(Math.max(0,p.population-1))}</strong></div><div class="number-stepper"><button id="recruitDown">${amount?'−':''}</button><strong>${amount}<span>每人约 3.2 金币</span></strong><button id="recruitUp">+</button></div><div class="quick-amounts"><button data-amount="50">50 人</button><button data-amount="100">100 人</button><button data-amount="max">可征最大</button></div><div class="modal-statline"><span>预计国库支出</span><strong>−${cost}</strong></div><button class="modal-primary" id="confirmRecruit" ${amount<10||cost>game.nations[game.player].gold?'disabled':''}>开始训练 · 第4回合完成</button><button class="modal-secondary" data-close>返回地图</button>`);
  box.querySelector('#recruitDown').onclick=()=>{amount=Math.max(0,amount-10);show()};
  box.querySelector('#recruitUp').onclick=()=>{amount=Math.min(p.population-1,amount+10);show()};
  box.querySelectorAll('[data-amount]').forEach(btn=>btn.onclick=()=>{amount=btn.dataset.amount==='max'?Math.min(p.population-1,Math.floor(game.nations[game.player].gold/3.3)):+btn.dataset.amount;show()});
  box.querySelector('#confirmRecruit').onclick=()=>{const r=E.recruit(game,amount);closeModal();if(r.error)toast(r.error,'error');else{toast(r.success);E.recordFirst(game,'first-army');sound('coin');}E.save(game);render()};
 };show();
}
function developModal(){
 const p=game.selected===null?null:game.map.provinces[game.selected];if(!p||p.owner!==game.player)return toast('请先选中我方省份','error');
 const gold=Math.floor(game.nations[game.player].gold),busy=E.activeJobs(game,p.id,'build').length;
 const options=[['farm','农业垦殖','税收与人口'],['industry','工业发展','长期税收'],['wall','加固城防','守军更坚韧'],['stability','安定民心','恢复秩序']];
 const box=modal(`<h2>建设 · ${esc(p.name)}</h2><div class="choice-options">${options.map(([id,name,text])=>{const max=id!=='stability'&&p[id]>=3,cost=id==='stability'?220:170+p[id]*160;return `<button class="choice-button" data-development="${id}" ${max||busy||gold<cost?'disabled':''}><strong>${name}${id==='stability'?'':` · ${p[id]} 级`}</strong><small>${text} · ${max?'已满级':cost+' 金'}</small></button>`}).join('')}</div>${busy?'<p class="modal-note">该省已有工程在进行，完工后可继续</p>':''}<button class="modal-secondary" data-close>返回</button>`,'sheet');
 box.querySelectorAll('[data-development]').forEach(btn=>btn.onclick=()=>{const r=E.develop(game,btn.dataset.development);closeModal();if(r.error)toast(r.error,'error');else{toast(r.success);E.recordFirst(game,'first-city');sound('build');}E.save(game);dockSig='';render();});
}
function openPanel(title,kicker,html){
 currentView=kicker==='省份'?'province':title==='国家'?'nation':title==='外交'?'diplomacy':title==='管理'?'management':title==='省份'?'province':title==='战报'?'reports':currentView;
 const welcome=!$('#welcomeScreen').classList.contains('leaving'),host=$('#drawerHost');
 if(host.hidden||currentView!==host.dataset.view){host.hidden=false;host.classList.add('panel-open');}
 host.dataset.view=currentView;
 host.classList.toggle('open-welcome',welcome);
 host.innerHTML=`<header class="panel-header"><div class="panel-title"><span ${title===kicker?'hidden':''}>${kicker}</span><h1>${title}</h1></div><button class="close-panel" aria-label="返回地图">×</button></header><div class="panel-content">${html}</div>`;
 host.querySelector('.close-panel').addEventListener('click',()=>{if(welcome){closeDrawer();currentView='map';updateNav();return;}setView('map');});
 host.scrollTop=0;updateNav();
}
function closeDrawer(){const h=$('#drawerHost');if(h.hidden)return;h.hidden=true;h.innerHTML='';h.classList.remove('open-welcome','panel-open');delete h.dataset.view;}
function setView(view){
 currentView=view;closeModal();
 if(view==='map'){closeDrawer();updateNav();render();return;}
 if(view==='nation')renderNationPane();if(view==='diplomacy')renderDiplomacy();if(view==='reports')renderReports();
}
function updateNav(){$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===currentView));}
function nationPaneHtml(){
 const stats=E.playerStats(game);
 const policies=[['farm','农业垦殖','增长人口与省份收入','增长 · 人口'],['industry','工业发展','提高持久的税收收入','发展 · 税收'],['wall','巩固城防','让每支驻军更加坚韧','防御 · 城防'],['stability','安定民心','处理地方动荡，恢复忠诚','民生 · 忠诚']];
 return `<section class="policy-hero"><div><span class="eyebrow">国民经济</span><h2>${game.nations[game.player].name}</h2><p>${stats.provinces} 省 · ${stats.army.toLocaleString()} 驻军</p></div><div class="policy-score">${E.victoryProgress(game).percent}%<small>胜利进度</small></div></section><h3 class="section-label">收支<span>按日结算</span></h3><div class="resource-card"><span>税赋 + 贸易</span><strong>+${stats.income.gross+stats.income.trade}</strong><small>军费 −${stats.income.maintenance}</small></div><h3 class="section-label">省份建设<span>先选省份</span></h3><div class="policy-grid">${policies.map(([id,name,text,k])=>`<button class="policy-item" data-policy="${id}" ${game.selected===null||game.map.provinces[game.selected]?.owner!==game.player?'disabled':''}><span class="eyebrow">${k}</span><strong>${name}</strong><small>${text}</small><span class="level">${game.selected===null?'从地图选择省份':`当前 ${game.map.provinces[game.selected][id]===undefined?Math.floor(game.map.provinces[game.selected].happiness)+'% 忠诚':game.map.provinces[game.selected][id]+' 级'}`}</span></button>`).join('')}</div><div class="treaty-actions" style="margin-top:12px"><button class="treaty-button" id="specialTax">征收特别税</button><button class="treaty-button" id="govGuide">玩法指南</button></button></div><section class="tech-tree"><h3 class="section-label">科技<span>${game.techs.length} / 4 已解锁</span></h3><div class="policy-grid">${E.TECHS.map(t=>`<button class="policy-item ${game.techs.includes(t.id)?'disabled':''}" data-tech="${t.id}"><span class="eyebrow">${t.icon} · ${game.techs.includes(t.id)?'已完成':'长期研究'}</span><strong>${t.name}</strong><small>${t.desc}</small><span class="level">${game.techs.includes(t.id)?'已生效':`${t.cost} 金币 · 5 回合`}</span></button>`).join('')}</div></section><section class="event-book"><h3>规则</h3><p>边境驻军会产生军费。</p><p>控制 ${E.victoryProgress(game).goal} 个省份即可获胜。</p></section>`;
}
function renderNationPane(){
 const n=game.nations[game.player],stats=E.playerStats(game);
 $('#goldValue').textContent=Math.floor(n.gold);$('#provinceCountValue').textContent=stats.provinces;
 openPanel('国家','国家',nationPaneHtml());
 $$('[data-policy]').forEach(b=>b.onclick=()=>{if(game.selected===null){toast('先回到地图选中一个我方省份','error');return;}setView('map');developModal();});
 $('#specialTax').onclick=()=>{const r=E.tax(game);if(r.error)toast(r.error,'error');else toast(r.success);E.save(game);renderNationPane();render()};
 $('#govGuide').onclick=guide;
 $$('[data-tech]').forEach(b=>b.onclick=()=>{const t=E.TECHS.find(t=>t.id===b.dataset.tech);confirmResearch(t);});
}
function confirmResearch(t){
 if(game.techs.includes(t.id))return toast('这项科技已经研究完成');
 const box=modal(`<h2>${t.name}</h2><p class="modal-description">${t.desc}。研究需要 5 回合，期间可以发布其他指令。</p><div class="modal-statline"><span>学术与工业投入 · 5 回合</span><strong>−${t.cost}</strong></div><button class="modal-primary" id="researchNow">确认研究</button><button class="modal-secondary" data-close>再考虑</button>`);
 box.querySelector('#researchNow').onclick=()=>{const r=E.research(game,t.id);closeModal();toast(r.success||r.error,r.error?'error':'');if(r.success)E.recordFirst(game,'researcher');E.save(game);render()};
}
function rankedNations(){return Object.values(game.nations).filter(n=>n.alive&&n.id!==game.player).sort((a,b)=>E.provincesOf(game,b.id).length-E.provincesOf(game,a.id).length)}
function renderDiplomacy(){
 const list=rankedNations();
 const wars=E.atWarNations(game).length;
 openPanel('外交','外交',`<h3 class="section-label">各国<span>${wars} 场战争</span></h3><div class="civilization-list">${list.map(n=>civilizationItem(n)).join('')}</div>`);
 $$('.civilization').forEach(b=>b.onclick=()=>openNation(b.dataset.nation));
}
function knownForces(id){const ps=E.provincesOf(game,id);return {count:`${ps.length} 处`,troops:ps.reduce((a,p)=>a+Math.floor(p.army),0),partial:false,unknown:false};}
function civilizationItem(n){
 const war=E.atWar(game,game.player,n.id),ps=E.provincesOf(game,n.id),intel=knownForces(n.id);n.trade=E.hasPlayerTradeWith(game,n.id);n.alliance=!!(game.alliances||[]).includes(n.id);
 return `<button class="civilization" data-nation="${n.id}"><span class="mini-nation-flag" style="background:${n.color}">${n.name.slice(0,1)}</span><div class="civilization-info"><strong>${esc(n.name)}${n.alliance?' <small style="display:inline;color:#c2b17b">同盟</small>':''}</strong><small>${intel.count} 处 · 驻军 ${intel.troops}${n.trade?' · 贸易伙伴':''}</small></div><div class="relation-label"><strong>${war?'交战':game.truceUntil?.[n.id]>game.day?'停战':Math.floor(n.relation)}</strong><small class="${war?'war':''}">${war?'战争中':game.truceUntil?.[n.id]>game.day?`${Math.ceil(game.truceUntil[n.id]-game.day)} 天`:n.alliance?'坚定同盟':n.relation>=40?'友好':n.relation<0?'警惕':'中立'}</small></div><span class="civilization-chevron">›</span></button>`;
}
function openNation(id){
 const n=game.nations[id];if(!n?.alive)return;
 const intel=knownForces(id),war=E.atWar(game,game.player,id),allied=E.allied(game,game.player,id);n.trade=E.hasPlayerTradeWith(game,id);n.alliance=allied;
 const allies=(game.alliances||[]).filter(x=>game.nations[x]?.alive&&x!==id&&!E.atWar(game,game.player,x));
 const invited=(game.warAllies?.[id]||[]).filter(x=>game.nations[x]?.alive);
 const actions=war?`<button class="treaty-button" data-diplomacy="peace" data-nation="${id}">停战<small>保留现有领土</small></button>${allies.length?`<button class="treaty-button" id="callAllies" data-nation="${id}">盟友参战<small>${invited.length?`已参战 ${invited.length} · `:'响应后向该国宣战 · '}可借道</small></button>`:''}`:`<button class="treaty-button" data-diplomacy="gift" data-nation="${id}">赠礼<small>300 金 · 关系 +20</small></button><button class="treaty-button" data-diplomacy="trade" data-nation="${id}" ${n.trade?'disabled':''}>${n.trade?'贸易已签署':'贸易协定'}<small>关系 ≥ 10 · 每日 +7</small></button>${allied?`<button class="treaty-button" data-diplomacy="dissolve" data-nation="${id}">解除同盟<small>借道中的军队将撤回</small></button>`:`<button class="treaty-button" data-diplomacy="alliance" data-nation="${id}">缔结同盟<small>需贸易 · 关系 ≥ 60</small></button>`}<button class="treaty-button danger" id="declareWar" data-nation="${id}" ${allied?'disabled title="请先解除同盟"':''}>${allied?'先解除同盟':'宣战'}</button>`;
 openPanel('外交','外交',`<button class="back-button" id="backDiplomacy">‹ 返回列表</button><div class="nation-summary"><span class="mini-nation-flag large" style="background:${n.color}">${n.name.slice(0,1)}</span><div><h2>${n.name}${allied?' · 盟友':''}</h2><p>${allied?'可借道行军；不可驻军':n.trade?'贸易伙伴':'关系影响贸易与同盟'}</p></div></div><div class="nation-metrics"><div><span>省份</span><strong>${intel.count}</strong></div><div><span>兵力</span><strong>${intel.troops}</strong></div><div><span>关系</span><strong>${war?'战争':Math.floor(n.relation)}</strong></div></div><div class="treaty"><div class="treaty-actions">${actions}</div>${war&&invited.length?`<p class="treaty-text">共同作战：${invited.map(x=>game.nations[x].name).join('、')}</p>`:''}<p class="community-note">先选我方出发地，再选目标，最后点“调兵”；可穿过盟友领土。</p></div>`);
 $('#backDiplomacy').onclick=renderDiplomacy;
 $$('[data-diplomacy]').forEach(b=>b.onclick=()=>{const r=E.diplomacy(game,b.dataset.nation,b.dataset.diplomacy);toast(r.error||r.success,r.error?'error':'');if(b.dataset.diplomacy==='alliance'&&!r.error)E.recordFirst(game,'diplomat');E.save(game);render();openNation(id)});
 $('#callAllies')?.addEventListener('click',()=>{const r=E.callAllies(game,id);toast(r.error||r.success,r.error?'error':'');E.save(game);render();openNation(id)});
 $('#declareWar')?.addEventListener('click',()=>{const r=E.declareWar(game,id);if(r.error)return toast(r.error,'error');E.save(game);setView('map');toast('已向 '+n.name+' 宣战 · 点击红框省份进攻');sound('war')});
}
function timelineHtml(filter){
 const logs=game.logs.filter(l=>filter==='all'||filter==='diplomatic'?filter==='diplomatic'?l.type==='diplomatic':true:l.type==='military'||l.type==='war'||l.type==='economy');
 if(!logs.length)return `<div class="empty-state"><h2>暂无战报</h2><p>调兵、战斗和外交操作会记录在这里。</p></div>`;
 return logs.map(l=>`<article class="timeline-entry ${l.type}"><span class="timeline-year">${l.year}</span><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p><div class="timeline-time">第 ${Math.floor(l.day??l.turn)} 天 · ${l.type==='war'?'军事战报':l.type==='diplomatic'?'外交卷宗':'国家纪事'}</div></article>`).join('');
}
function renderReports(){
 openPanel('战报','战报',`<div class="report-tabs"><button data-report="journal" class="${reportTab==='journal'?'active':''}">记录</button><button data-report="saves" class="${reportTab==='saves'?'active':''}">存档</button><button data-report="achievements" class="${reportTab==='achievements'?'active':''}">成就</button></div><section id="reportBody"></section>`);
 $$('[data-report]').forEach(b=>b.onclick=()=>{reportTab=b.dataset.report;renderReports()});
 if(reportTab==='journal')$('#reportBody').innerHTML=timelineHtml('all');
 if(reportTab==='saves')renderSaves();
 if(reportTab==='achievements')renderAchievements();
}
function renderSaves(){
 $('#reportBody').innerHTML=`<h3 class="section-label">本地存档<span>自动保存已开启</span></h3><div class="save-slots">${[1,2,3].map(i=>{let saved=null;try{saved=JSON.parse(localStorage.getItem(`civ-fire-${i}`))}catch{}return `<button class="save-slot" data-save="${i}"><div><strong>存档 ${i}</strong><small>${saved?`${saved.nations[saved.player].name} · ${E.dateLabel(saved)}`:'点击保存当前游戏'}</small></div><span>${saved?'读取 ›':'存档 ›'}</span></button>`}).join('')}</div><p class="footer-note">进度只保存在此浏览器，清除浏览器数据会删除存档。</p><button class="modal-primary" id="quickSave" style="margin-top:20px">保存到存档 1</button><button class="settings-link" id="returnWelcome">返回主界面<span>进度已自动保存 ›</span></button>`;
 $$('[data-save]').forEach(b=>b.onclick=()=>{const n=+b.dataset.save,s=E.manualLoad(n);
  if(!s){E.manualSave(game,n);toast(`已保存到存档 ${n}`);}
  else {const r=confirmLoad(n,s);if(r)E.manualSave(game,n);}
  renderSaves();
 });
 $('#quickSave').onclick=()=>{E.manualSave(game,1);toast('已保存到存档 1');renderSaves();$('#returnWelcome').onclick=showWelcome;};$('#returnWelcome').onclick=showWelcome;
}
function confirmLoad(n,s){
 const box=modal(`<h2>读取存档 ${n}？</h2><p class="modal-description">${s.nations[s.player].name} · ${E.dateLabel(s)}<br>当前未保存的进度将被替换。</p><button class="modal-primary" id="confirmLoad">读取存档</button><button class="modal-secondary" data-close>取消</button>`);
 box.querySelector('#confirmLoad').onclick=()=>{const auto=E.load();if(auto)E.manualSave(auto,3);game=s;resetMapLayers();$('#mapZoom').removeAttribute('transform');closeModal();setView('map');toast('已读取存档');};
}
function renderAchievements(){
 const m=E.meta();
 $('#reportBody').innerHTML=`<h3 class="section-label">成就<span>${m.achievements.length} / ${E.ACHIEVEMENTS.length} 已解锁</span></h3><div class="achievement-grid">${E.ACHIEVEMENTS.map(a=>`<article class="achievement ${m.achievements.includes(a.id)?'unlocked':''}"><span class="achievement-icon">${a.icon}</span><strong>${a.name}</strong><small>${a.desc}</small></article>`).join('')}</div><section class="event-book"><h3>成就说明</h3><p>占领省份、缔结同盟、研究科技，解锁成就。</p></section>`;
}
function pauseMenu(){
 renderActions();const box=modal(`<span class="modal-kicker">回合只在确认后推进</span><h2>征途菜单</h2><p class="modal-description">下达指令后，点击“下一回合”统一结算。当前进度已自动保存。</p><div style="margin-top:18px"><button class="pause-menu-button" id="resume">继续游戏<span>›</span></button><button class="pause-menu-button" id="pauseSave">手动存档<span>3 个卷宗</span></button><button class="pause-menu-button" id="pauseGuide">玩法指南<span>回合与行动点</span></button><button class="pause-menu-button" id="pauseSettings">偏好与关于<span>关于本作 · 社区</span></button><button class="pause-menu-button" id="pauseWelcome">返回标题<span>进度自动保存</span></button></div>`);
 box.querySelector('#resume').onclick=()=>{closeModal();renderActions()};box.querySelector('#pauseSave').onclick=()=>{closeModal();reportTab='saves';setView('reports')};box.querySelector('#pauseGuide').onclick=guide;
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
 openPanel('新手指南','HOW TO LEAD A NATION',`<div class="guide-tips"><strong>回合制指挥</strong>先下达指令，再点击“下一回合”统一结算。✦ 为首都。</div><section class="guide-section"><span class="guide-section-number">01</span><h3>下达指令</h3><p>每次移动或移动至命令消耗 1 行动点。左上图标显示剩余行动点，以及下一回合的基础恢复值；行动点不足时不能继续派兵。</p></section><section class="guide-section"><span class="guide-section-number">02</span><h3>征召、建设与科技</h3><p>征兵和建设需要 4 次回合结算，科技研究需要 5 次。金币与人口在下令时投入，只有完成回合结算后才增加驻军、收益或科技效果。</p></section><section class="guide-section"><span class="guide-section-number">03</span><h3>移动与移动至</h3><p>先点我方出发省，再选目的地。手机使用“移动出发”，桌面使用“调兵/出兵”。“移动至”可逐省规划路线，点回旧节点会回退，双击目的地打开兵力比例与指挥面板。每回合最多前进一个相邻省；抵达友省合流，抵达敌省或野地按战力立即结算，胜方进驻，败方余军按合法路线返回。</p></section><section class="guide-section"><span class="guide-section-number">04</span><h3>外交与AI</h3><p>赠礼、贸易、同盟、宣战与议和随时可处理。盟友可借道并受邀共同作战，通行权失效后不会继续穿过该国。各势力按固定回合顺序行动，顺序与随机状态一同保存在存档中。</p></section><section class="guide-section"><span class="guide-section-number">05</span><h3>保存与继续</h3><p>手机可双指缩放与拖动，桌面可用滚轮缩放。<kbd>卷宗</kbd> 支持手动存档；未执行的行军和生产任务都会随本地存档保留，不会补发离线收益。</p></section><div class="guide-tips"><strong>不要重复结算</strong>结算期间“下一回合”会被锁定。若指令正在确认面板中，请先完成或取消，避免误结算。</div><button class="modal-primary" id="tutorialNow" style="margin-top:24px">在地图上开始引导</button>`);
 $('#tutorialNow').onclick=()=>{if(!game)return setView('map');setView('map');startTutorial()};
}
function about(){
 openPanel('关于本作','A SMALL WORLD, YOUR HISTORY',`<div class="about-art"><span class="brand-mark">文<span>明</span></span><div><h2>文明时代：烽火</h2><p>A TURN-BASED STRATEGY GAME</p></div></div><div class="about-copy"><p>选择出发省、规划移动路线、下达征兵与建设指令，然后在“下一回合”统一结算。地图、行动点、生产、战斗和外交共同构成一局可保存的回合制战略游戏。</p><p>这是受《文明时代》系列界面与大战略玩法启发而制作的独立网页游戏，非官方移植或授权产品。现有地图采用本项目的数据，不声称使用原作精确数值公式。</p></div><div class="about-meta"><div><span>当前版本</span><strong>4.0 · 回合制</strong></div><div><span>游玩方式</span><strong>单机 · 本地存档</strong></div></div><h3 class="section-label">规则与实践</h3><div class="update-note"><h3>先下令，再结算</h3><p>每次行军消耗 1 行动点，每回合最多走过一个相邻省；征兵与建设需 4 次结算，研究需 5 次。各势力按固定回合顺序行动。</p></div><div class="update-note"><h3>为触屏优化</h3><p>省份选中描边、明确出发地、途经路线回退、双指缩放、可滚动指令面板和本地存档。</p></div><p class="community-note">地图数据来自 Natural Earth（公有领域）；字体使用 Noto Serif SC / Noto Sans SC。地图仅供架空策略体验。</p><button class="settings-link" id="aboutCommunity">社区与原作入口<span>了解灵感来源 ›</span></button>`);
 $('#aboutCommunity').onclick=community;
}
function community(){
 openPanel('游戏与社区','COMMUNITY & ORIGINS',`<p class="diplomacy-intro">本作提供“社区与原作”入口，外部页面由第三方运营，不代表实时社区评论。以下为官方数据源链接，打开前会离开游戏；进度已保存。</p><a class="external-link" href="https://store.steampowered.com/app/603850/Age_of_History_II/" target="_blank" rel="noopener noreferrer">Age of History II · Steam 商店<span>原作与玩家评价 ↗</span></a><a class="external-link" href="https://steamcommunity.com/app/603850/" target="_blank" rel="noopener noreferrer">原作 Steam 社区<span>讨论与创作 ↗</span></a><a class="external-link" href="https://www.lukaszjakowski.pl/" target="_blank" rel="noopener noreferrer">Łukasz Jakowski Games<span>原作作者 ↗</span></a><a class="external-link" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener noreferrer">Natural Earth 地图数据<span>公有领域 ↗</span></a><div class="community-note">社区中常讨论省份管理、剧本编辑与联盟拉锯；本作将这些习惯的策略乐趣，简化为手机浏览器里可直接完成的一局。</div><p class="footer-note">此页未引用未经核实的玩家评价或“好评率”。外部 Steam 内容可能需要登录，或受到你所在网络环境限制。</p>`);
}
function showWelcome(){
 clearTutorial();closeModal();closeDrawer();currentView='map';updateNav();
 const saveData=game;E.save(game);game=null;$('#welcomeScreen').classList.remove('leaving');
 $('#continueLabel').textContent=saveData?'继续游戏':'开始游戏';
 mountWelcomeConfig();
}
function resetMapLayers(){panGesture.stop();drawerModalActive=false;mapReady=false;moveSourceId=null;routeStops=[];zoom=1;panX=0;panY=0;paintSig='';borderSig='';overlaySig='';movementSig='';dockSig='';$$('#provinces, #intelMask, #provinceBorders, #nationBorders, #provinceEffects, #movementLayer, #ocean').forEach(el=>el.innerHTML='');closeDrawer();}
function randomWorldAgain(){
 if(!game)return;const previous=game,seed=randomSeed(),map=generateWorld(seed),id=map.nations.some(n=>n.id===previous.player)?previous.player:map.nations[0].id;
 game=E.createGame(map,{nation:id,difficulty:previous.difficulty,seed});resetMapLayers();game.selected=E.provincesOf(game,id).find(p=>p.capital)?.id??null;currentView='map';if(map.type==='fantasy')history.replaceState(null,'','#seed='+seed);closeModal();setView('map');E.save(game);toast(`全新世界已生成：${seed}，地理、疆域与兴趣点已重排。`);
}
function confirmNewWorld(){const box=modal(`<h2>换一张地图？</h2><p class="modal-description">会离开当前世界并使用全新随机种子。地图形状、国家疆域、兴趣点都会变化。当前进度仍可手动保存在卷宗后再继续。</p><button class="modal-primary" id="confirmNewWorld">生成全新世界</button><button class="modal-secondary" data-close>先保存或留下</button>`);box.querySelector('#confirmNewWorld').onclick=randomWorldAgain;}
function newGamePicker(){
 closeModal();
 const layer=$('#modalLayer');layer.hidden=false;
 const content=$('#modalContent');content.className='newgame-modal';
 createNewGameMenu({root:content,onStart:startWithConfig,onClose:closeModal});
}
function mountWelcomeConfig(){const root=$('#welcomeConfig');if(root)createNewGameMenu({root,onStart:startWithConfig});}
async function startWithConfig(config){
  const map=config.worldType==='fantasy'?generateWorld(config.seed,0,config.size):await getMap();
  map.seed=config.seed;map.startYear=1936;
  let country=config.country||map.nations[0].id;
  if(config.worldType==='fantasy'&&country!=='FRA'){
   const oldColors={};for(const n of map.nations){if(n.id===country)oldColors.player=n.color;}
   const sourceCopy=colorCopy(map,country);
   game=E.createGame(map,{nation:country,difficulty:config.difficulty,seed:config.seed});
   game.mapRequestedStart=sourceCopy;
  }else game=E.createGame(map,{nation:country,difficulty:config.difficulty,seed:config.seed});
  resetMapLayers();$('#mapZoom').removeAttribute('transform');
  $('#modalLayer').hidden=true;closeModal();
  game.selected=E.provincesOf(game,game.player).find(p=>p.capital)?.id??null;
  $('#welcomeScreen').classList.add('leaving');localStorage.removeItem('civ-fire-tutorial');history.replaceState(null,'',config.worldType==='fantasy'?'#seed='+config.seed:location.pathname);
  E.recordFirst(game,'first-turn');E.save(game);setView('map');render();focusCapital();
 if(innerWidth<=900)openProvincePanel();
}
function colorCopy(map,id){const p=map.provinces.find(p=>p.owner===id);return p?.name||id}
function copySeed(){
 const text=game?.map?.seed||'1936';
 if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>toast('种子 '+text+' 已复制，可以分享。')).catch(()=>toast('本局种子：'+text));else toast('本局种子：'+text);
}
const nationNamesForPicker={FRA:'法兰西',DEU:'德意志',GBR:'不列颠',ESP:'西班牙',POL:'波兰',ITA:'意大利'};

function startTutorial(){
 if(localStorage.getItem('civ-fire-tutorial')||$('#tutorialTip')||!game)return;
 clearTutorial();const own=E.provincesOf(game,game.player);const first=own.find(p=>p.neighbors.some(i=>game.map.provinces[i].owner!==game.player))||own[0];if(!first)return;game.selected=first.id;dockSig='';render();
 const el=document.createElement('div');el.id='tutorialTip';el.className='tutorial-tooltip';el.innerHTML='<h3>选择目标，再确认出兵</h3><p>先选我方出发地，再选目的地。手机按“移动”出兵；“移动至”可逐省编辑路线，“征兵”可调整人数。点击“下一回合”统一结算。</p><button id="finishTip">开始</button>';document.body.append(el);$('#finishTip').onclick=()=>{localStorage.setItem('civ-fire-tutorial','1');clearTutorial();};
}
function clearTutorial(){$('#tutorialTip')?.remove();}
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
 const vp=$('#mapViewport');
 vp.addEventListener('pointerdown',panGesture.down);
 vp.addEventListener('pointermove',panGesture.move);
 vp.addEventListener('pointerup',e=>panGesture.release(e));
 vp.addEventListener('pointercancel',e=>panGesture.release(e,true));
 let wheelAt=0;
 vp.addEventListener('wheel',e=>{e.preventDefault();panGesture.stop();const now=performance.now();
  if(now-wheelAt<110)return;wheelAt=now;
  if(settings.reducedMotion||Math.abs(zoom-1)<.002){zoom*=e.deltaY>0?.9:1.1;applyMapTransform({clamped:true});return;}
  const start=performance.now();
  const step=t=>{const k=Math.min(1,(t-start)/180);zoom*=1+(e.deltaY>0?-.02:.02)*(1-Math.pow(1-k,3));applyMapTransform({clamped:true});if(k<1)requestAnimationFrame(step);};
  requestAnimationFrame(step);
 },{passive:false});
 $('#zoomIn').onclick=()=>{panGesture.stop();smoothZoom(1.22)};
 $('#zoomOut').onclick=()=>{panGesture.stop();smoothZoom(.82)};
 $('#zoomReset').onclick=()=>{panGesture.stop();smoothZoom(1)};
 $('#mapSvg').style.userSelect='none';$('#mapSvg').style.touchAction='none';
}
function smoothZoom(target){
 panGesture.stop();const startZoom=zoom,goal=Math.max(1,Math.min(3.2,target)),t0=performance.now();
 const step=t=>{const k=Math.min(1,(t-t0)/220),ease=1-Math.pow(1-k,3);zoom=startZoom+(goal-startZoom)*ease;applyMapTransform({clamped:true});if(k<1)requestAnimationFrame(step);};
 if(settings.reducedMotion){zoom=goal;applyMapTransform({clamped:true});return;}requestAnimationFrame(step);
}
let pointerMoved=false,mapData;
async function getMap(){mapData??=await fetch('data/map.json?v=20261212b').then(r=>r.json());return {...mapData,type:'europe'}}
async function start(){
 $('#welcomeScreen').classList.add('leaving');const map=await getMap();const loaded=E.load();
 if(loaded?.player){game=loaded;for(const n of Object.values(game.nations)){n.wars??={};n.trades??={};if(n.war){n.war=false;for(const other of Object.values(game.nations)){if(other.war){n.wars[other.id]=true;other.wars[n.id]=true;}}}}
 }else{const seed=new URLSearchParams(location.search).get('seed')||new URLSearchParams(location.hash.slice(1)).get('seed')||randomSeed(),randomMap=generateWorld(seed);game=E.createGame(randomMap,{nation:'FRA',difficulty:'easy',seed});resetMapLayers();}
 setView('map');render();focusCapital();
 if(!loaded){game.selected=E.provincesOf(game,game.player).find(p=>p.capital)?.id??null;render();E.save(game);setTimeout(startTutorial,700);}
 if(innerWidth<=900)openProvincePanel();
}
function bind(){
 $$('[data-map]').forEach(b=>b.onclick=()=>{game.displayMode=b.dataset.map;$$('[data-map]').forEach(x=>x.classList.toggle('active',x===b));paintSig='';renderMap()});
 $('#centerPlayerBtn').onclick=()=>focusCapital();
 $('#nationChip').onclick=copySeed;
 $('#startBtn').onclick=start;$('#newGameBtn').onclick=newGamePicker;mountWelcomeConfig();
 $('#commandDock').addEventListener('pointerdown',()=>{dockPointer=true;dockPointerAt=Date.now();dockDirty=true;});
 const dockRelease=()=>{if(!dockPointer)return;dockPointerAt=Date.now();setTimeout(()=>{dockPointer=false;if(dockDirty){dockDirty=false;renderDock();}},100);};
 document.addEventListener('pointerup',dockRelease);
 document.addEventListener('pointercancel',dockRelease);
 $('#commandDock').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!game)return;
  if(b.dataset.preset){dockPreset=b.dataset.preset;localStorage.setItem('civ-fire-dock',dockPreset);dockSig='';renderDock();return;}
  if(b.dataset.act==='province')return beginRoute();
  if(b.dataset.target){sendArmy(+b.dataset.target,b.dataset.from===undefined?undefined:+b.dataset.from);return;}
  if(b.dataset.act==='recruit')return innerWidth<=900?recruitModal():quickRecruit();
  if(b.dataset.act==='develop'){const p=game.selected===null?null:game.map.provinces[game.selected];if(!p||p.owner!==game.player)return toast('请先选中我方省份','error');developModal();}
  if(b.dataset.act==='more')return openManagement();
  if(b.dataset.act==='gather'){
   const p=game.map.provinces[game.selected],r=E.gatherInterior(game,game.selected,dockPreset);
   toast(r.error||r.success,r.error?'error':'');if(!r.error){E.save(game);dockSig='';render();}return;
  }
  if(b.dataset.act==='recruit-all'||b.dataset.act==='develop-all'){
   const r=b.dataset.act==='recruit-all'?E.recruitAll(game):E.developAll(game);
   toast(r.error||r.success,r.error?'error':'');
   if(!r.error){if(b.dataset.act==='recruit-all'){E.recordFirst(game,'first-army');sound('coin');}sound('click');}
   E.save(game);dockSig='';render();
  }
 });
 $('#nextTurn').onclick=endTurn;
 $('#hudManageBtn').onclick=renderDiplomacy;
 $('#miniMap').onclick=e=>{if(!game)return;const point=new DOMPoint(e.clientX,e.clientY).matrixTransform($('#miniMapSvg').getScreenCTM().inverse()),m=game.map,f=mapFit(),mx=m.startX||0,my=m.startY||0,cx=mx+(m.width||1300)/2,cy=my+(m.height||950)/2;zoom=Math.max(1.8,zoom);panX=(f.W/2-f.ox)/f.s0+mx-cx-zoom*(point.x-cx);panY=(f.H/2-f.oy)/f.s0+my-cy-zoom*(point.y-cy);applyMapTransform({clamped:true});};
 $('#miniMap').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();smoothZoom(1)}};
 $('#quickOrders').addEventListener('click',e=>{const button=e.target.closest('button[data-quick]');if(!button||!game)return;
  if(button.dataset.quick==='technology'){renderNationPane();$('#drawerHost .tech-tree')?.scrollIntoView({block:'center'});return;}
  if(button.dataset.quick==='nation'){renderNationPane();return;}
  const job=game.jobs.find(j=>String(j.id)===button.dataset.job);if(!job)return;
  if(job.type==='research'){renderNationPane();return;}
  game.selected=job.type==='move'?job.from:job.province;setView('map');focusSelected();openProvincePanel();
 });
 $('#helpBtn').onclick=guide;$('#settingsBtn').onclick=showSettings;
 $('#timeTarget').onclick=focusSelected;
 $('#mapModesToggle').onclick=()=>{const settings=$('#mapMaterials');settings.hidden=!settings.hidden;$('#zoomReset').hidden=settings.hidden;$('#mapModesToggle').classList.toggle('active',!settings.hidden);};
 $$('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
 $('#welcomeAbout').onclick=about;$('#welcomeCommunity').onclick=community;$('#welcomeHelp').onclick=guide;
 $('#drawerHost').addEventListener('click',e=>{const b=e.target.closest('button[data-act="recruit-all"],button[data-act="develop-all"]');if(b&&game){const recruit=b.dataset.act==='recruit-all',r=recruit?E.recruitAll(game):E.developAll(game);toast(r.error||r.success,r.error?'error':'');if(!r.error&&recruit)E.recordFirst(game,'first-army');if(!r.error)sound('coin');E.save(game);dockSig='';render();return;}
 if(e.target.matches('.panel-content')&&!game)closeDrawer();});
 $('#modalLayer').addEventListener('click',e=>{if(e.target===$('#modalLayer'))closeModal()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#modalLayer').hidden)closeModal();else if(currentView!=='map')setView('map');else pauseMenu();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&game)E.save(game)});
}
bind();
let resizeTimer;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(game&&mapReady){focusCapital();renderMap()}},180)});
saveSettings();

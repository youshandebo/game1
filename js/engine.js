const FRA='FRA';
export const WILD='WILD';
export const isWild=p=>p?.owner===WILD;
const TERRAIN={平原:.12,丘陵:.22,山地:.34,海岸:.2};
export const FRONT_K=.348;
const pct=v=>`${v>=0?'+':''}${Math.round(v*100)}%`;
export const DAY_MS=6000,STEP_MS=200,BUILD_MS=20000;
export const TECHS=[
 {id:'civic',name:'国民动员',icon:'旗',desc:'可动员人口 +8%',cost:520},
 {id:'industry',name:'工业体系',icon:'工',desc:'税收收入 +15%',cost:680},
 {id:'logistics',name:'战时铁路',icon:'轨',desc:'每回合行动点恢复 2.4 → 3.0',cost:540},
 {id:'doctrine',name:'现代军制',icon:'军',desc:'部队战斗力 +12%',cost:850}
];
export const DIFFICULTIES={easy:{name:'从容 · 新手',income:1.15,aggression:.65,aiIncome:.9},normal:{name:'均衡 · 标准',income:1,aggression:1,aiIncome:1},hard:{name:'烽火 · 挑战',income:.92,aggression:1.45,aiIncome:1.18}};
export const nationNames={FRA:'法兰西',DEU:'德意志',GBR:'不列颠',ESP:'西班牙',POL:'波兰',ITA:'意大利',PRT:'葡萄牙',DNK:'丹麦',AUT:'奥地利',IRL:'爱尔兰',CHE:'瑞士',BEL:'比利时',NLD:'荷兰',CZE:'捷克斯洛伐克',HUN:'匈牙利',GRC:'希腊',SWE:'瑞典',NOR:'挪威',HRV:'克罗地亚',SVK:'斯洛伐克',SVN:'斯洛文尼亚',ROU:'罗马尼亚',BGR:'保加利亚'};
import {createRng,hashSeed} from './world.js?v=20261212b';
import {seasonOf} from './seasons.js?v=20261212b';
const nationPowerPriorities={DEU:1.5,ESP:.65,ITA:.9,POL:.7,GBR:.7,AUT:.6};
function random(g){let a=(Number.isInteger(g.randomState)?g.randomState:hashSeed(g.map.seed))>>>0;a=a+0x6D2B79F5|0;g.randomState=a>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}
export function clone(o){return JSON.parse(JSON.stringify(o));}
function hash(s){let a=7;for(const c of s)a=(a*31+c.charCodeAt(0))|0;return Math.abs(a);}
export function allied(g,a,b){return a===g.player&&a!==b&&(g.alliances||[]).includes(b)&&g.nations[a]?.alive&&g.nations[b]?.alive;}
function jointAllies(g,nation){const ids=new Set();for(const [enemy,idsForWar] of Object.entries(g.warAllies||{}))if(idsForWar.includes(nation)&&atWar(g,g.player,enemy)&&atWar(g,nation,enemy))ids.add(nation);return [...ids];}
export function canTraverse(g,nation,owner){return owner===nation||(nation===g.player&&(allied(g,nation,owner)||jointAllies(g,nation).some(id=>id===owner)));}
export function updateVisibility(g){const visible=new Set();for(const p of g.map.provinces.filter(p=>p.owner===g.player||canTraverse(g,g.player,p.owner))){visible.add(p.id);for(const id of p.neighbors)visible.add(id);}g.discovered=[...new Set([...(g.discovered||[]),...visible])];g.visibleIds=[...visible];return visible;}
export function visibleArmy(g,p){return p.owner===g.player||(g.visibleIds||[]).includes(p.id)?Math.floor(p.army):null;}
export function isVisible(g,id){return g.map.provinces[id]?.owner===g.player||(g.visibleIds||[]).includes(id);}
export function playerArmyStats(g){const own=provincesOf(g,g.player),moving=(g.jobs||[]).filter(j=>j.nation===g.player&&j.type==='move').reduce((s,j)=>s+j.amount,0),front=(g.fronts||[]).filter(f=>f.attacker===g.player).reduce((s,f)=>s+f.amount,0),garrison=own.reduce((s,p)=>s+p.army,0);return {garrison,moving:Math.round(moving+front),total:Math.round(garrison+moving+front)};}
export function baseMovement(g,nation){const id=typeof nation==='string'?nation:nation?.id;return id===g.player&&g.techs?.includes('logistics')?3:2.4;}
export function movementPoints(g,nation=g.player){const id=typeof nation==='string'?nation:g.nations[nation]?.id;return g.nations[id]?.movePoints??baseMovement(g,id);}
function orderForTurn(g,turn){const ids=Object.values(g.nations).filter(n=>n.alive).map(n=>n.id),rng=createRng(`${g.map.seed||g.fate||'1936'}:${turn}`);for(let i=ids.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}return ids;}
function initClock(g,now=Date.now()){if(!g?.map?.provinces||!g?.nations)return null;if(g.discovered!==undefined&&!Array.isArray(g.discovered))g.discovered=[];g.warAllies=g.warAllies||{};updateVisibility(g);g.version=3;g.mode='realtime';g.notifications=[];g.day=Number.isFinite(g.day)?g.day:Math.max(0,(g.year||1936)-(g.map.startYear||1936));g.clockAt=now;g.lastTick=now;g.speed=g.speed||1;g.jobs=g.jobs||[];g.nextJobId=g.nextJobId||1;g.fronts=Array.isArray(g.fronts)?g.fronts:[];g.nextFrontId=g.nextFrontId||1;g.aiNextThink=g.aiNextThink||{};g.lastAnnualLog=g.lastAnnualLog||Math.floor(g.day/365);g.truceUntil=g.truceUntil||{};for(const n of Object.values(g.nations||{})){if(n.truce>0&&!g.truceUntil[n.id])g.truceUntil[n.id]=g.day+Math.max(5,n.truce*30);n.truce=0;}g.turn=Math.floor(g.day)+1;return g;}
function settleMigratedArmy(g,nation,from,amount){const home=g.map.provinces[from]?.owner===nation?g.map.provinces[from]:g.map.provinces.find(p=>p.owner===nation);if(home)home.army+=amount;}
function migrateJobs(g,now){const jobs=[];for(const old of g.jobs||[]){const job={...old},remaining=Math.max(0,(Number(old.due)||now)-now);job.startedTurn=g.turn;job.dueTurn=g.turn+Math.max(1,Math.ceil(remaining/DAY_MS));if(job.type==='move'){job.currentIndex=0;job.segment=0;job.path=Array.isArray(job.path)&&job.path.length>1?job.path:[job.from,job.to];job.to=job.path[1];jobs.push(job);}else jobs.push(job);}g.jobs=jobs;
 for(const f of g.fronts||[]){const from=g.map.provinces[f.from],target=g.map.provinces[f.to],amount=Math.max(0,f.amount||0);if(!from||!target||!amount)continue;if(target.owner===f.attacker){target.army+=amount;continue;}const valid=from.owner===f.attacker&&from.neighbors.includes(target.id)&&(isWild(target)||atWar(g,f.attacker,target.owner));if(valid)g.jobs.push({id:g.nextJobId++,type:'move',nation:f.attacker,from:from.id,to:target.id,path:[from.id,target.id],amount,currentIndex:0,segment:0,startedTurn:g.turn,dueTurn:g.turn+1});else settleMigratedArmy(g,f.attacker,from.id,amount);}g.fronts=[];}
export function normalizeGame(g,now=Date.now()){if(!g?.map?.provinces||!g?.nations)return null;if(!g.map.type)g.map.type='europe';const savedTurn=g.turn;if(g.version===3)initClock(g,now);else if(g.version!==4)return null;if(g.version===3){g.turn=Number.isInteger(savedTurn)?savedTurn:g.turn;g.version=4;g.mode='turn';migrateJobs(g,now);}g.version=4;g.mode='turn';g.turn=Number.isInteger(g.turn)?g.turn:Math.floor(g.day)+1;g.jobs=Array.isArray(g.jobs)?g.jobs:[];g.fronts=Array.isArray(g.fronts)?g.fronts:[];g.notifications=Array.isArray(g.notifications)?g.notifications:[];g.nextJobId=g.nextJobId||1;g.randomState=Number.isInteger(g.randomState)?g.randomState:createRng(g.map.seed||'1936')();for(const n of Object.values(g.nations))if(!Number.isFinite(n.movePoints))n.movePoints=baseMovement(g,n.id);if(!Array.isArray(g.turnOrder)||!g.turnOrder.length)g.turnOrder=orderForTurn(g,g.turn);updateVisibility(g);return g;}
export function dateOf(g,day=g.day){return new Date(Date.UTC((g.map.startYear||1936),0,1)+Math.floor(day)*86400000);}
export function dateLabel(g){const d=dateOf(g);return `${d.getUTCFullYear()}年${d.getUTCMonth()+1}月${d.getUTCDate()}日`;}
export function log(g,type,title,text){g.logs.unshift({year:dateOf(g).getUTCFullYear(),day:g.day,turn:Math.floor(g.day)+1,type,title,text});if(g.logs.length>120)g.logs.pop();}
export function createGame(map,choice={}){
 const rng=createRng(map.seed||'1936'),nation=choice.nation||'FRA',difficulty=choice.difficulty||'easy',start=map.startYear||1936;
 const g={version:4,mode:'turn',map:clone(map),player:map.nations.some(n=>n.id===nation)?nation:map.nations[0].id,difficulty,day:0,clockAt:Date.now(),lastTick:Date.now(),speed:1,turn:1,year:start,phase:'play',selected:null,target:null,logs:[{year:start,day:0,turn:1,type:'story',title:'历史，从你的选择开始',text:map.type==='fantasy'?'新大陆的第一次勘探，等待着国家的开拓者':'国内尚未统一，欧洲暗流涌动。'}],eventsSeen:[],techs:[],victoryShown:false,alliances:[],warAllies:{},nations:{},fate:choice.seed||map.seed||'1936',randomState:rng(),jobs:[],fronts:[],nextFrontId:1,notifications:[],nextJobId:1,aiNextThink:{},truceUntil:{},lastAnnualLog:0};
 const owners=new Set(g.map.provinces.map(p=>p.owner));
 for(const n of map.nations){if(!owners.has(n.id))continue;const ai=[{type:'merchant',name:'商贸联盟',income:1.1,aggression:.65},{type:'warlike',name:'尚武集团',income:.96,aggression:1.32},{type:'neutral',name:'守序议会',income:1,aggression:.83}][hash(n.id)%3];g.nations[n.id]={id:n.id,name:map.type==='fantasy'?n.name:(nationNames[n.id]||n.name),color:n.color,alive:true,gold:n.id===g.player?2480:1450+Math.floor(rng()*400),relation:0,wars:{},trades:{},trade:false,alliance:false,truce:0,human:n.id===g.player,personality:ai};}
 for(const n of Object.values(g.nations))if(n.id==='FRA'&&n.id!==nation&&map.type!=='fantasy')n.color='#9a7f70';
 capitals(g);g.map.provinces.forEach(p=>{if(p.owner===nation){p.farm=1;p.industry=1;}p.happiness=90;p.unrest=false;});
 const politicalColors={FRA:'#527fac',DEU:'#a26858',ITA:'#768e5b',ESP:'#b5a058',GBR:'#956684',POL:'#567cab',PRT:'#a68556',DNK:'#90a265',AUT:'#b58958',IRL:'#527f70',CHE:'#9e7266',BEL:'#658779',NLD:'#9f927d',CZE:'#b88176',HUN:'#839765',GRC:'#568597',SWE:'#9c876b',NOR:'#ba9b62',HRV:'#a57870',SVK:'#958366',SVN:'#619290',ROU:'#a39659',BGR:'#a57683'};
 if(map.type!=='fantasy')for(const n of Object.values(g.nations))n.color=politicalColors[n.id]||n.color;
 seedPlayer(g,nation);for(const n of Object.values(g.nations))n.movePoints=baseMovement(g,n.id);g.turnOrder=orderForTurn(g,g.turn);updateVisibility(g);return g;
}
function capitals(g){const starts={FRA:'巴黎',DEU:'柏林',GBR:'英格兰',ITA:'罗马',ESP:'马德里',POL:'华沙',PRT:'里斯本',DNK:'丹麦',AUT:'维也纳',IRL:'爱尔兰',CHE:'瑞士',BEL:'比利时',NLD:'荷兰',CZE:'捷克斯洛伐克',HUN:'匈牙利',GRC:'希腊',SWE:'瑞典',NOR:'挪威',HRV:'克罗地亚',SVK:'斯洛伐克',SVN:'斯洛文尼亚',ROU:'罗马尼亚',BGR:'保加利亚'};if(g.map.type==='fantasy'){for(const n of Object.values(g.nations)){const own=provincesOf(g,n.id);if(own.length){own[0].capital=true;own[0].baseIncome+=2;own[0].army+=25;}}return;}for(const p of g.map.provinces)p.capital=false;for(const [n,start] of Object.entries(starts)){const own=g.map.provinces.filter(p=>p.owner===n);if(!own.length)continue;const p=own.find(p=>p.name.includes(start))||own[Math.floor(own.length/2)];p.capital=true;p.baseIncome+=2;p.army+=40;p.wall=Math.max(1,p.wall);}}
function seedPlayer(g,p){if(g.map.type==='fantasy'){tracePlayerBorders(g);return;}for(const x of g.map.provinces.filter(x=>x.owner==='BEL'||x.owner==='NLD'))if(x.owner==='BEL'&&x.neighbors.some(i=>g.map.provinces[i].owner===FRA))x.owner=FRA;if(p===FRA){for(const x of provincesOf(g,FRA)){x.army=x.capital?85:32+Math.round(x.army/2);x.happiness=96;}}tracePlayerBorders(g);}
function tracePlayerBorders(g){for(const n of Object.values(g.nations)){if(n.id===g.player)continue;const ps=provincesOf(g,n.id);n.power=ps.reduce((a,p)=>a+p.army,0);n.relation=n.id==='GBR'?42:n.id==='ITA'?18:n.id==='DEU'?-12:Math.round(random(g)*38);}}
export function provincesOf(g,n){return g.map.provinces.filter(p=>p.owner===n);}
export function nationIncome(g,n){const nation=g.nations[n];if(!nation||!nation.alive)return {gross:0,maintenance:0,net:0,trade:0};const ps=provincesOf(g,n),mult=n===g.player?DIFFICULTIES[g.difficulty].income:1,season=n===g.player?seasonOf(g).income:1,tech=n===g.player&&g.techs.includes('industry')?1.15:1,gross=ps.reduce((s,p)=>s+Math.round((p.baseIncome+(p.industry-1)*2+(p.farm-1)*.6)*mult*tech*season*(nation.personality?.income||1)),0),trade=Object.keys(nation.trades||{}).filter(id=>g.nations[id]?.alive&&id!==n&&nationHasTradeWith(g,n,id)).length*7,army=ps.reduce((s,p)=>s+p.army,0)+(g.jobs||[]).filter(j=>j.nation===n&&j.type==='move').reduce((s,j)=>s+j.amount,0)+(g.fronts||[]).filter(f=>f.attacker===n).reduce((s,f)=>s+f.amount,0),maintenance=Math.ceil(army*.025),points=g.map.provinces.filter(p=>p.owner===n&&p.landmark?.explored).length,discovery=points*3;return {gross,trade,maintenance,net:gross+trade-maintenance+discovery,discovery};}
export function playerPopulation(g){const mult=g.techs.includes('civic')?1.08:1;return Math.round(provincesOf(g,g.player).reduce((s,p)=>s+p.population*.55*(1-(p.unrest||0)*.22)*mult,0));}
export function playerStats(g){const ps=provincesOf(g,g.player);return {provinces:ps.length,army:ps.reduce((s,p)=>s+p.army,0),population:playerPopulation(g),happiness:Math.round(ps.reduce((s,p)=>s+(p.happiness||85),0)/Math.max(1,ps.length)),income:nationIncome(g,g.player)};}
export function threat(g,a,b){return atWar(g,a,b)&&g.day>=(g.truceUntil?.[b]||0);}
export function atWar(g,a,b){return !!(a!==b&&g.nations[a]?.alive&&g.nations[b]?.alive&&g.nations[a].wars?.[b]&&g.nations[b].wars?.[a]);}
export function hasPlayerTradeWith(g,n){return nationHasTradeWith(g,g.player,n);}
export function nationHasTradeWith(g,a,b){return !!(g.nations[a]?.trades?.[b]&&g.nations[b]?.trades?.[a]);}
export function canInteract(g,id){const a=g.map.provinces[g.selected],b=g.map.provinces[id];return !!a&&isVisible(g,id)&&a.owner===g.player&&a.neighbors.includes(id)&&(b.owner===g.player||isWild(b)||atWar(g,a.owner,b.owner));}
export function select(g,id){const p=g.map.provinces[id];if(!p)return {error:'省份不存在'};g.target=null;g.selected=id;return {selected:id,own:p.owner===g.player};}
export function planMarch(g,nation,fromId,toId){
 const a=g.map.provinces[fromId],b=g.map.provinces[toId];
 if(!a||!b)return {ok:false,reason:'省份不存在'};
 if(a.owner!==nation)return {ok:false,reason:'只能从我方省份出兵'};
 if(fromId===toId)return {ok:false,reason:'部队已经在该省'};
 if(nation===g.player&&!g.visibleIds.includes(toId))return {ok:false,reason:'这片地区尚未侦察，需先夺取接壤领土'};
 const own=b.owner===nation;
 if(!own&&allied(g,nation,b.owner))return {ok:false,reason:'盟友领土只可借道，请选择其后方的目标'};
 if(!own&&g.nations[b.owner]&&Object.entries(g.warAllies||{}).some(([enemy,ids])=>ids.includes(b.owner)&&atWar(g,g.player,enemy)))return {ok:false,reason:'援军领土只可借道，请选择其后方的目标'};
 if(!own&&!isWild(b)&&!atWar(g,nation,b.owner))return {ok:false,reason:`与${g.nations[b.owner]?.name||b.nation}尚未交战，需先宣战`};
 if(!own&&!isWild(b)&&g.truceUntil?.[b.owner]>g.day)return {ok:false,reason:'停战期间不能进攻'};
 const prev=new Map([[fromId,null]]),queue=[fromId];
 while(queue.length){const cur=queue.shift();for(const id of g.map.provinces[cur].neighbors){if(prev.has(id))continue;const p=g.map.provinces[id];if(id!==toId&&!canTraverse(g,nation,p.owner))continue;prev.set(id,cur);
  if(id===toId){const path=[];for(let n=id;n!==null&&n!==undefined;n=prev.get(n))path.unshift(n);const stage=path.slice(0,-1).reverse().find(id=>g.map.provinces[id].owner===nation);if(stage===undefined)return {ok:false,reason:'没有可用于进攻的我方出发地'};return {ok:true,path,stage,viaAlly:path.some(id=>g.map.provinces[id].owner!==nation)};}
  queue.push(id);}}
 return {ok:false,reason:own?'没有可用的陆上通道':'与我方及盟友的疆域不接壤'};}
export function targets(g,fromId){const a=g.map.provinces[fromId];if(!a||a.owner!==g.player)return [];
 const reach=new Set([fromId]),queue=[fromId];
 while(queue.length){const cur=queue.shift();for(const id of g.map.provinces[cur].neighbors){if(reach.has(id)||!canTraverse(g,g.player,g.map.provinces[id].owner))continue;reach.add(id);queue.push(id);}}
 const out=[],seen=new Set();
 for(const id of reach)for(const nid of g.map.provinces[id].neighbors){if(seen.has(nid)||reach.has(nid))continue;seen.add(nid);const b=g.map.provinces[nid];
  if(isWild(b))out.push({id:nid,kind:'wild'});
  else if(atWar(g,g.player,b.owner))out.push(g.truceUntil?.[b.owner]>g.day?{id:nid,kind:'blocked',reason:'停战期间不能进攻'}:{id:nid,kind:'war'});
  else out.push({id:nid,kind:'blocked',reason:`与${g.nations[b.owner]?.name||b.nation}尚未交战，需先宣战`});}
 for(const id of reach)if(id!==fromId){const kind=g.map.provinces[id].owner===g.player?'reinforce':'blocked';out.push({id,kind,reason:kind==='blocked'?'盟友领土只供借道，不能驻军':undefined});}
 return out;}
export function recruitCost(amount){return Math.ceil(amount*3.2);}
export function activeJobs(g,id,type){return (g.jobs||[]).filter(j=>j.province===id&&(!type||j.type===type));}
export function marchDuration(g,from,to,path){const ids=path&&path.length>1?path:[from,to];let total=0;
 for(let i=0;i<ids.length-1;i++){const a=g.map.provinces[ids[i]],b=g.map.provinces[ids[i+1]];if(!a||!b)continue;total+=Math.max(4000,Math.min(8000,Math.hypot(a.cx-b.cx,a.cy-b.cy)*55));}
 return Math.min(40000,total)/(g.techs.includes('logistics')?1.25:1);}
export function buildDuration(g,p,type){return type==='recruit'?BUILD_MS:BUILD_MS;}
function addJob(g,data){const job={id:g.nextJobId++,...data};if(g.mode==='turn'){job.startedTurn=data.startedTurn??g.turn;job.dueTurn=data.dueTurn??g.turn+Math.max(1,Math.ceil(((job.due||g.clockAt)-(job.startedAt||g.clockAt))/DAY_MS));}g.jobs.push(job);updateVisibility(g);return job;}
export function recruit(g,amount,provinceId=g.selected,nation=g.player,now=g.clockAt){amount=Math.floor(amount);const p=g.map.provinces[provinceId];if(!p||p.owner!==nation)return {error:'请先选择我方省份'};if(activeJobs(g,p.id,'recruit').length)return {error:'此地军团正在训练中'};amount=Math.max(0,Math.min(amount,p.population-1,Math.floor(g.nations[nation].gold/3.2),350));if(amount<10)return {error:'至少征召 10 名士兵，或者资源不足'};g.nations[nation].gold-=recruitCost(amount);p.population-=amount;p.happiness=Math.max(35,p.happiness-Math.ceil(amount/80));const job=addJob(g,{type:'recruit',nation,province:p.id,amount,startedAt:now,due:now+buildDuration(g,p,'recruit')});log(g,'military','军团开始征召',g.mode==='turn'?`${p.name}开始训练 ${amount} 名士兵，第 4 回合完成。`:`${p.name}开始训练 ${amount} 名士兵，预计 ${Math.ceil((job.due-now)/1000)} 秒完成。`);return {success:g.mode==='turn'?`${p.name}征兵中 · 第 4 回合`:`${p.name}征兵中 · ${Math.ceil((job.due-now)/1000)}秒`,job,p};}
export function explore(g,id=g.selected,now=g.clockAt){const p=g.map.provinces[id],l=p?.landmark;if(!p||p.owner!==g.player||!l)return {error:'这里没有值得勘察的兴趣点'};if(l.explored)return {error:'这里的历史已被录入国家卷宗'};if(g.nations[g.player].gold<80)return {error:'勘探队需要 80 金币'};if(activeJobs(g,p.id,'explore').length)return {error:'勘探队已经在路上'};g.nations[g.player].gold-=80;addJob(g,{type:'explore',nation:g.player,province:id,startedAt:now,due:now+12000});log(g,'discovery','勘探队出发',g.mode==='turn'?`${p.name}的${l.name}将在第 2 回合完成勘察。`:`${p.name}的${l.name}预计 12 秒后完成勘察。`);return {success:g.mode==='turn'?'勘探进行中 · 第 2 回合':'勘探进行中 · 12秒',province:p};}
export function develop(g,type,nation=g.player,provinceId=g.selected,now=g.clockAt){const p=g.map.provinces[provinceId];if(!p||p.owner!==nation)return {error:'请先选择我方省份'};if(!['farm','industry','wall','stability'].includes(type))return {error:'无效政令'};if(activeJobs(g,p.id,'build').length)return {error:'这个省份已有工程正在进行'};const level=p[type],cost=type==='stability'?220:170+level*160;if(type!=='stability'&&level>=3)return {error:'该建设项目已达最高等级'};if(g.nations[nation].gold<cost)return {error:`国库不足，需要 ${cost} 金币`};g.nations[nation].gold-=cost;const job=addJob(g,{type:'build',nation,province:p.id,buildType:type,startedAt:now,due:now+buildDuration(g,p,type)});log(g,'story','工程开工',g.mode==='turn'?`${p.name}开始${{farm:'农业垦殖',industry:'工业发展',wall:'城防工事',stability:'安定民心'}[type]}，第 4 回合完成。`:`${p.name}开始${{farm:'农业垦殖',industry:'工业发展',wall:'城防工事',stability:'安定民心'}[type]}，20 秒后完成。`);return {success:g.mode==='turn'?`${p.name}建设中 · 第 4 回合`:`${p.name}建设中 · 20秒`,p,job};}
export function research(g,id,now=g.clockAt){const t=TECHS.find(t=>t.id===id);if(g.techs.includes(id))return {error:'此科技已完成'};if(g.jobs.some(j=>j.type==='research'))return {error:'国家研究正在进行'};if(g.techs.length>=2&&g.day<240)return {error:'继续发展国家，第 240 天解锁更深科技'};if(g.nations[g.player].gold<t.cost)return {error:`国库不足，需要 ${t.cost} 金币`};g.nations[g.player].gold-=t.cost;addJob(g,{type:'research',nation:g.player,techId:id,startedAt:now,due:now+30000});log(g,'story','学术与工业研究',g.mode==='turn'?`${t.name}已开始研究，第 5 回合生效。`:`${t.name}已开始研究，30 秒后生效。`);return {success:g.mode==='turn'?`${t.name}研究中 · 第 5 回合`:`${t.name}研究中 · 30秒`};}
function queueMove(g,nation,fromId,toId,amount,now,path=null){const plan=planMarch(g,nation,fromId,toId);if(!plan.ok)return {error:plan.reason};const route=path||plan.path,a=g.map.provinces[fromId],b=g.map.provinces[toId];if(!Array.isArray(route)||route.length<2||route[0]!==fromId||route[route.length-1]!==toId)return {error:'行军路线必须连接来源与目标'};for(let i=0;i<route.length-1;i++){const cur=g.map.provinces[route[i]],next=g.map.provinces[route[i+1]];if(!cur||!next||!cur.neighbors.includes(next.id))return {error:'行军路线包含不相邻省份'};if(i<route.length-2&&!canTraverse(g,nation,next.owner))return {error:'行军路线包含无法通行的省份'};}if(g.jobs.filter(j=>j.type==='move'&&j.from===fromId).length>=3)return {error:'该省已有 3 支军团在行军中'};const available=Math.floor(a.army);amount=Math.max(0,Math.min(Math.floor(amount),available));if(amount<1)return {error:'该省已无兵可调'};if(g.mode==='turn'&&movementPoints(g,nation)<1)return {error:'行动点不足，请结束回合'};a.army-=amount;if(g.mode==='turn')g.nations[nation].movePoints=Math.max(0,Math.round((g.nations[nation].movePoints-1)*10)/10);const job=addJob(g,{type:'move',nation,from:fromId,to:route[1],path:route.slice(),stage:plan.stage,amount,currentIndex:0,segment:0,startedAt:now,due:now+marchDuration(g,fromId,toId,route),dueTurn:g.turn});log(g,'military','军团启程',`${amount} 名士兵从${a.name}向${b.name}行军。`);return {success:g.mode==='turn'?'军团已出发 · 每回合前进一段':`军团已出发 · 预计 ${Math.ceil((job.due-now)/1000)}秒抵达`,job};}
export function transfer(g,fromId,toId,number,path=null){return queueMove(g,g.player,fromId,toId,number,g.clockAt,path);}
export function inlandProvinces(g){return provincesOf(g,g.player).filter(p=>p.neighbors.length>0&&p.neighbors.every(id=>g.map.provinces[id].owner===g.player));}
export function gatherInterior(g,toId,preset='h',now=g.clockAt){
 const target=g.map.provinces[toId];if(target?.owner!==g.player)return {error:'请先选中一个我方省份'};
 const jobs=[];
 for(const p of inlandProvinces(g)){
  if(p.id===toId||Math.floor(p.army)<1||g.jobs.filter(j=>j.type==='move'&&j.from===p.id).length>=3)continue;
  const available=Math.floor(p.army),ratio=preset==='q'?0.3:preset==='m'?0.8:preset==='all'?1:0.5;
  const amount=preset==='all'?available:Math.floor(available*ratio);
  if(amount<1)continue;
  const result=queueMove(g,g.player,p.id,toId,amount,now);
  if(!result.error)jobs.push(result.job);
 }
 if(!jobs.length)return {error:'没有可调动的内陆驻军（全部邻省都须是我方领土）'};
 return {success:`已从 ${jobs.length} 个内陆省调来 ${jobs.reduce((s,j)=>s+j.amount,0)} 人`,jobs};
}
export function recruitAll(g,now=g.clockAt){const n=g.nations[g.player];let count=0,total=0;
 for(const p of provincesOf(g,g.player).filter(p=>!activeJobs(g,p.id,'recruit').length).sort((a,b)=>a.army-b.army)){
  const raw=Math.min(50,p.population-1,Math.floor(n.gold/3.2)),amount=raw-raw%10;
  if(amount<10)continue;
  const r=recruit(g,amount,p.id,g.player,now);if(r.error)continue;count++;total+=amount;}
 return count?{success:`一键征兵：${count} 个省份开始训练，共 ${total} 人`}:{error:n.gold<32?'国库不足，无法征兵':'没有可以征兵的省份'};}
export function developAll(g,now=g.clockAt){const n=g.nations[g.player],plans=[];
 for(const p of provincesOf(g,g.player)){if(activeJobs(g,p.id,'build').length)continue;let best=null;for(const type of ['farm','industry','wall']){if(p[type]>=3)continue;const cost=170+p[type]*160;if(!best||cost<best.cost)best={type,cost};}if(best)plans.push({p,type:best.type,cost:best.cost});}
 plans.sort((a,b)=>a.cost-b.cost);let count=0,spent=0;
 for(const x of plans){if(n.gold<x.cost)continue;const r=develop(g,x.type,g.player,x.p.id,now);if(r.error)continue;count++;spent+=x.cost;}
 return count?{success:`一键升级：${count} 个省份开工，花费 ${spent} 金`}:{error:plans.length?'国库不足，无法升级建筑':'没有可升级的建筑'};}
function setOwner(g,p,owner){const n=g.nations[owner];p.owner=owner;p.encircled=false;p.desertionLoss=0;if(n){p.nation=n.name;p.nationCode=n.id;p.color=n.color;}p.capital=false;}
function ensureCapitals(g){for(const n of Object.values(g.nations)){if(!n.alive)continue;const own=provincesOf(g,n.id);if(own.length&&!own.some(p=>p.capital))own[0].capital=true;}}
function attackFactors(g,attacker){const s=seasonOf(g),labels=[];let mult=1;
 if(attacker===g.player){if(g.techs.includes('doctrine')){mult*=1.12;labels.push({text:'现代军制',value:pct(.12)});}}
 else{const a=DIFFICULTIES[g.difficulty].aggression;if(a!==1){mult*=a;labels.push({text:'敌军士气',value:pct(a-1)});}}
 if(s.battle!==1){mult*=s.battle;labels.push({text:s.name,value:pct(s.battle-1)});}
 return {mult,labels};}
export function encircled(g,id){const p=g.map.provinces[id];return !!p&&p.owner!==g.player&&!isWild(p)&&atWar(g,g.player,p.owner)&&p.neighbors.length>0&&p.neighbors.every(nid=>g.map.provinces[nid].owner===g.player);}
function defenseFactors(g,t){const labels=[];let mult=1;const terrain=TERRAIN[t.terrain]||0;if(terrain){mult*=1+terrain;labels.push({text:t.terrain,value:`防御${pct(terrain)}`});}
 if(t.wall){mult*=1+t.wall*.12;labels.push({text:`城防${t.wall}级`,value:pct(t.wall*.12)});}
 if(encircled(g,t.id)){mult*=.75;labels.push({text:'军心涣散',value:'防御-25%'});}
 if(isWild(t)){mult*=.5;labels.push({text:'野地',value:'防御-50%'});}
 return {mult,labels};}
export function battleView(g,attacker,target,amount){const A=attackFactors(g,attacker),D=defenseFactors(g,target),attack=Math.max(0,amount)*A.mult,defense=Math.max(0,target.army)*D.mult;return {attack:Math.round(attack),defense:Math.round(defense),atkLabels:A.labels,defLabels:D.labels,days:attack>0?defense/(attack*FRONT_K):Infinity,win:attack>defense*1.02};}
export function forecast(g,attacker,targetId,amount){const t=g.map.provinces[targetId];return t?battleView(g,attacker,t,amount):null;}
export function frontView(g,f){const t=g.map.provinces[f.to];return t?battleView(g,f.attacker,t,f.amount):null;}
export function frontAt(g,id){return (g.fronts||[]).find(f=>f.to===id)||null;}
export function frontsOf(g,id){return (g.fronts||[]).filter(f=>f.to===id||f.from===id);}
function openFront(g,attacker,fromId,target,amount,now){g.fronts=g.fronts||[];const mine=attacker===g.player||target.owner===g.player,exist=g.fronts.find(f=>f.attacker===attacker&&f.to===target.id);
 if(exist){exist.amount+=amount;log(g,'military','前线增援',`${amount} 名士兵抵达${target.name}前线，进攻兵力增至 ${Math.round(exist.amount)}。`);if(mine)g.notifications.push({type:'battle',title:'前线增援',text:`${target.name} · 进攻兵力 ${Math.round(exist.amount)}`,actor:attacker,defender:target.owner});return;}
 g.nextFrontId=g.nextFrontId||1;g.fronts.push({id:g.nextFrontId++,attacker,from:fromId,to:target.id,amount,startedAt:now});
 log(g,'war','前线交火',`${g.map.provinces[fromId]?.name||''}的 ${amount} 名士兵抵达${target.name}，与守军展开消耗战。`);
 if(mine)g.notifications.push({type:'battle',title:attacker===g.player?'前线交火':'敌军压境',text:`${target.name} · 攻 ${amount} / 守 ${Math.floor(target.army)}`,actor:attacker,defender:target.owner});}
function closeFront(g,f){g.fronts=(g.fronts||[]).filter(x=>x!==f);}
function retreatFront(g,f,why){const attacker=f.attacker,target=g.map.provinces[f.to],left=Math.max(0,Math.round(f.amount));closeFront(g,f);if(!target)return;
 const home=g.map.provinces[f.from]?.owner===attacker?g.map.provinces[f.from]:g.map.provinces.find(p=>p.owner===attacker&&p.neighbors.includes(target.id));if(home&&left)home.army+=left;
 const truce=why==='truce';log(g,'war',truce?'前线停火':'攻势受挫',`${target.name}方向的进攻${truce?'随停战令撤回':'消耗殆尽后撤回'}${home&&left?`，${left} 人退回${home.name}`:''}。`);
 if(attacker===g.player||target.owner===g.player)g.notifications.push({type:'battle',title:truce?'前线停火':'进攻受挫',text:`${target.name} · 撤回 ${left}`,actor:attacker,defender:target.owner});}
function captureFront(g,f,target){const attacker=f.attacker,defender=target.owner,left=Math.max(1,Math.round(f.amount));closeFront(g,f);
 setOwner(g,target,attacker);ensureCapitals(g);target.army=left;target.happiness=63;target.unrest=true;target.wall=Math.max(0,target.wall-1);
 log(g,'war','前线传来捷报',`${target.name}的守军被消耗殆尽，${g.nations[attacker]?.name||'进攻方'}占领该省，${left} 人进驻。`);
 g.notifications.push({type:'battle',title:attacker===g.player?'夺取省份':'领土失守',text:`${target.name} · 进驻 ${left}`,actor:attacker,defender});checkEliminations(g);}
function advanceFronts(g,dtDays){if(!g.fronts?.length||!(dtDays>0))return;
 for(const f of [...g.fronts]){const target=g.map.provinces[f.to];if(!target){closeFront(g,f);continue;}
  if(target.owner===f.attacker){target.army+=f.amount;closeFront(g,f);continue;}
  const truce=(f.attacker===g.player?g.truceUntil?.[target.owner]:target.owner===g.player?g.truceUntil?.[f.attacker]:0)||0;
  if(!isWild(target)&&(!atWar(g,f.attacker,target.owner)||truce>g.day)){retreatFront(g,f,'truce');continue;}
  const atk=f.amount*attackFactors(g,f.attacker).mult,def=target.army*defenseFactors(g,target).mult;
  f.amount=Math.max(0,f.amount-def*FRONT_K*dtDays);target.army=Math.max(0,target.army-atk*FRONT_K*dtDays);
  if(target.army<1)captureFront(g,f,target);else if(f.amount<1)retreatFront(g,f,'spent');}}
function resolveTurnBattle(g,job,target){const view=battleView(g,job.nation,target,job.amount),defender=target.owner,home=returnHome(g,job);if(view.win){const left=Math.max(1,Math.round(job.amount-view.defense*.72));setOwner(g,target,job.nation);target.army=left;target.happiness=63;target.unrest=true;target.wall=Math.max(0,(target.wall||0)-1);log(g,'war','战斗结束',`${target.name}已被占领，${left} 名士兵进驻。`);g.notifications.push({type:'battle',title:job.nation===g.player?'夺取省份':'领土失守',text:`${target.name} · 进驻 ${left}`,actor:job.nation,defender});}else{const left=Math.max(0,Math.round(job.amount-view.attack*.72));target.army=Math.max(0,Math.round(target.army-view.attack*.55));if(home&&left)home.army+=left;log(g,'war','进攻受挫',`${target.name}守住了阵地，进攻方剩余 ${left} 人${home&&left?`返回${home.name}`:'溃散'}。`);if(job.nation===g.player||defender===g.player)g.notifications.push({type:'battle',title:'进攻受挫',text:`${target.name} · 剩余 ${left}`,actor:job.nation,defender});}ensureCapitals(g);checkEliminations(g);}
function advanceTurnMove(g,job){const path=job.path||[],from=g.map.provinces[job.from],to=path[job.currentIndex+1],target=g.map.provinces[to];if(!from||!target||job.currentIndex<0||to!==job.to||!from.neighbors.includes(to)||(job.currentIndex+1<path.length-1&&!canTraverse(g,job.nation,target.owner))){const home=returnHome(g,job);if(home)home.army+=job.amount;log(g,'military','军团返回',`行军路线已经失效，${job.amount} 人${home?`返回${home.name}`:'溃散'}。`);return;}if(job.currentIndex+1<path.length-1){job.currentIndex++;job.segment=job.currentIndex;job.from=to;job.to=path[job.currentIndex+1];job.dueTurn=g.turn+1;return job;}if(target.owner===job.nation){target.army+=job.amount;log(g,'military','军团抵达',`${job.amount} 名士兵抵达${target.name}。`);return;}if(isWild(target)||atWar(g,job.nation,target.owner)){resolveTurnBattle(g,job,target);return;}const home=returnHome(g,job);if(home)home.army+=job.amount;}
function completeJob(g,job){const p=g.map.provinces[job.province];if(job.type==='move'){if(g.mode==='turn')return advanceTurnMove(g,job);const target=g.map.provinces[job.to],route=planMarch(g,job.nation,job.from,job.to),validRoute=route.ok&&(job.path||[]).every((id,i)=>route.path[i]===id);const home=returnHome(g,job);
if(!validRoute){if(home){home.army+=job.amount;log(g,'military','军团返回',`通行或战争状态已变化，${job.amount} 人返回${home.name}。`);}return;}
const stageId=route.stage;let base=g.map.provinces[stageId];if(!base||base.owner!==job.nation)base=home||g.map.provinces.find(x=>x.owner===job.nation);if(target.owner===job.nation)target.army+=job.amount;else if(!base||base.owner!==job.nation){if(home){home.army+=job.amount;}log(g,'war','军团返回',`前往${target.name}的 ${job.amount} 人因出发地失守返回。`);}else if(isWild(target)||atWar(g,job.nation,target.owner))openFront(g,job.nation,base.id,target,job.amount,g.clockAt);else home.army+=job.amount;checkEliminations(g);return;}if(job.type==='research'){if(!g.techs.includes(job.techId))g.techs.push(job.techId);log(g,'story','国家迈进一步',`${TECHS.find(t=>t.id===job.techId).name}研究完成，已生效。`);g.notifications.push({type:'complete',title:'研究完成',text:TECHS.find(t=>t.id===job.techId).name,actor:job.nation});return;}if(!p||p.owner!==job.nation){log(g,'story','任务中止',`${p?.name||'省份'}已经易帜，正在进行的任务停止。`);return;}if(job.type==='recruit'){p.army+=job.amount;log(g,'military','军团完成训练',`${p.name}新增驻军 ${job.amount}，当前驻军 ${p.army}。`);g.notifications.push({type:'complete',title:'军团完成训练',text:`${p.name} · 驻军 +${job.amount}`,actor:job.nation});}
 if(job.type==='build'){if(job.buildType==='stability'){p.happiness=Math.min(100,p.happiness+28);p.unrest=false;}else{p[job.buildType]++;if(job.buildType==='farm')p.population+=45;if(job.buildType==='wall')p.happiness=Math.min(100,p.happiness+3);}log(g,'story','工程竣工',`${p.name}的${{farm:'农业垦殖',industry:'工业发展',wall:'城防工事',stability:'安定民心'}[job.buildType]}已完成。`);g.notifications.push({type:'complete',title:'省份工程完工',text:p.name,actor:job.nation});}
 if(job.type==='explore'){const l=p.landmark,roll=Math.floor(createRng((g.map.seed||'1936')+':'+p.id)()*3),result=[{gold:90,pop:35,title:'风土人情'},{gold:160,pop:20,title:'古代手稿'},{gold:70,pop:45,title:'地方认同'}][roll];l.explored=true;if(!g.discovered.includes(p.id))g.discovered.push(p.id);g.nations[g.player].gold+=result.gold+(l.id==='harbor'?100:0);p.population+=result.pop;p.happiness=Math.min(100,p.happiness+10);log(g,'discovery',`发现：${l.name}`,`${result.title}。国库 +${result.gold}，人口 +${result.pop}，此后持续提供发现收入。`);g.notifications.push({type:'complete',title:`发现 ${l.name}`,text:`${result.title} · 国库 +${result.gold}`,actor:job.nation});}
}
function returnHome(g,job){return g.map.provinces[job.from]?.owner===job.nation?g.map.provinces[job.from]:g.map.provinces.find(p=>p.owner===job.nation&&p.neighbors.includes(job.from))||g.map.provinces.find(p=>p.owner===job.nation&&p.neighbors.some(id=>(job.path||[]).includes(id)));}
function recallTransit(g){let recalled=0;const returning=[];
 for(const j of g.jobs||[]){if(j.type!=='move'||j.nation!==g.player||(j.path||[j.from]).every(id=>g.map.provinces[id].owner===j.nation))continue;const plan=planMarch(g,j.nation,j.from,j.to);if(plan.ok&&(j.path||[]).every((id,i)=>plan.path[i]===id))continue;const home=returnHome(g,j);if(!home)continue;home.army+=j.amount;returning.push(j);recalled+=j.amount;}
 if(returning.length){g.jobs=g.jobs.filter(j=>!returning.includes(j));log(g,'military','借道撤回',`${recalled} 人因通行权变化返回己方省份。`);}
 return recalled;
}
function startWar(g,a,b){g.nations[a].wars[b]=true;g.nations[b].wars[a]=true;delete (g.nations[a].trades||={})[b];delete (g.nations[b].trades||={})[a];}
function declareAIWar(g,aId,bId){const a=g.nations[aId];if(!a?.alive||!g.nations[bId]?.alive||atWar(g,aId,bId)||aiPairTruce(g,aId,bId)>g.day||g.alliances.includes(aId)||(aId!==g.player&&g.alliances.includes(bId))||nationHasTradeWith(g,aId,bId)||nationHasTradeWith(g,bId,aId)||Object.values(g.warAllies||{}).some(ids=>ids.includes(aId)&&ids.includes(bId)))return false;
 startWar(g,aId,bId);a.relation=-100;log(g,'war','边境开战',`${a.name}向${g.nations[bId].name}宣战。`);g.notifications.push({type:'battle',title:'邻国开战',text:`${a.name} → ${g.nations[bId].name}`,actor:aId,defender:bId});return true;}
function aiNationPower(g,id){const own=provincesOf(g,id);const garrison=own.reduce((s,p)=>s+p.army,0);const field=(g.jobs||[]).filter(j=>j.nation===id&&j.type==='move').reduce((s,j)=>s+j.amount,0)+(g.fronts||[]).filter(f=>f.attacker===id).reduce((s,f)=>s+f.amount,0);return {army:garrison+field,provinces:own.length,gold:g.nations[id].gold};}
function aiPairTruce(g,a,b){return Math.max(g.truceUntil?.[a]||0,g.truceUntil?.[b]||0,g.nations[a].truces?.[b]||0,g.nations[b].truces?.[a]||0);}
function aiStopWar(g,a,b){const first=g.nations[a],second=g.nations[b];delete first.wars[b];delete second.wars[a];first.truces??={};second.truces??={};first.truces[b]=second.truces[a]=g.day+120;if(a===g.player||b===g.player){const enemy=a===g.player?b:a;g.truceUntil[enemy]=g.day+120;}first.relation=Math.max(-30,first.relation);log(g,'diplomatic','签署停战',`${first.name}与${second.name}停止交战，120 天内保留当前边界。`);recallTransit(g);return true;}
function aiConsiderPeace(g,n){n.aiAtWarSince??={};
 for(const enemy of Object.keys(n.wars||{})){if(!atWar(g,n.id,enemy))continue;n.aiAtWarSince[enemy]??=Math.floor(g.day);if(g.day-n.aiAtWarSince[enemy]<35)continue;
  const mine=aiNationPower(g,n.id),theirs=aiNationPower(g,enemy),underAttack=(g.fronts||[]).some(f=>f.attacker===enemy&&g.map.provinces[f.to].owner===n.id&&f.amount>g.map.provinces[f.to].army*.8);
  if(mine.army<theirs.army*.72&&underAttack)return aiStopWar(g,n.id,enemy);
 }
 n.relation=Math.min(100,n.relation+(nationHasTradeWith(g,g.player,n.id)?.2:.05));return false;
}

export function declareWar(g,n,ai=false){const other=g.nations[n];if(!other?.alive||n===g.player)return {error:'无效势力'};if(ai&&g.day<30)return {error:'暂时不会宣战'};if(atWar(g,g.player,n))return {error:'两国已经处于战争状态'};if(g.truceUntil?.[n]>g.day)return {error:`停战协议剩余 ${Math.ceil(g.truceUntil[n]-g.day)} 天`};if(allied(g,g.player,n))return {error:'请先解除同盟'};startWar(g,g.player,n);other.relation=-100;for(const a of Object.values(g.nations))if(a.id!==g.player&&a.id!==n)a.relation=Math.max(-100,a.relation-7);log(g,'diplomatic',ai?'敌国宣战':'宣战',`${g.nations[g.player].name}与${other.name}进入战争状态。`);updateVisibility(g);return {success:ai?`${other.name}向我方宣战`:`已向${other.name}宣战`,war:true};}
export function callAllies(g,targetId){const target=g.nations[targetId];if(!target?.alive||!atWar(g,g.player,targetId))return {error:'请先与该国交战'};
 g.warAllies??={};const invited=g.warAllies[targetId]??=[];let joined=0,refused=0;
 for(const id of [...(g.alliances||[])]){const ally=g.nations[id];if(!ally?.alive||id===targetId||atWar(g,g.player,id))continue;
  if(invited.includes(id)&&atWar(g,id,targetId)){joined++;continue;}  if(!atWar(g,id,targetId)&&g.truceUntil?.[targetId]>g.day){refused++;continue;}
  if(!atWar(g,id,targetId)){startWar(g,id,targetId);log(g,'diplomatic','盟友参战',`${ally.name}响应请求，向${target.name}宣战。`);}
  invited.push(id);joined++;}
 updateVisibility(g);return joined?{success:`${joined} 个盟友已参战，可借道其领土${refused?`；${refused} 个拒绝`:''}`}:{error:refused?'盟友暂时拒绝参战，请先改善关系':(g.alliances||[]).length?'没有可响应的盟友':'请先缔结同盟'};}
export function diplomacy(g,n,action){const a=g.nations[g.player],b=g.nations[n];if(!b?.alive)return {error:'该国家已退出历史舞台'};if(g.truceUntil?.[n]>g.day&&action==='war')return {error:'停战期间不能宣战'};if(action==='gift'){if(a.gold<300)return {error:'国库不足'};a.gold-=300;b.gold+=300;b.relation=Math.min(100,b.relation+20);log(g,'diplomatic','国家赠礼',`向${b.name}提供经济援助，两国关系改善。`);return {success:'关系改善 +20'};}
 if(action==='trade'){if(b.relation<10)return {error:'关系需达到 10，先提供经济援助'};if(atWar(g,g.player,n))return {error:'战争期间不能贸易'};a.trades??={};b.trades??={};a.trades[n]=true;b.trades[g.player]=true;b.trade=true;a.trade=true;b.relation=Math.min(100,b.relation+5);log(g,'diplomatic','贸易协定',`与${b.name}开辟商路，每日额外获得 7 金币。`);return {success:'贸易协定已生效'};}
 if(action==='alliance'){if(atWar(g,g.player,n))return {error:'请先停战'};if(b.relation<60)return {error:'关系需要达到 60'};if(!nationHasTradeWith(g,g.player,n))return {error:'先签署贸易协定，建立信任'};a.alliance=true;b.alliance=true;g.alliances??=[];if(!g.alliances.includes(n))g.alliances.push(n);b.relation=Math.min(100,b.relation+10);log(g,'diplomatic','缔结同盟',`与${b.name}缔结同盟，可以共同作战并借道行军。`);updateVisibility(g);return {success:'同盟已缔结'};}
 if(action==='dissolve'){
  if(!allied(g,g.player,n))return {error:'当前没有同盟'};
  g.alliances=g.alliances.filter(id=>id!==n);a.alliance=g.alliances.length>0;b.alliance=false;
  for(const [enemy,ids] of Object.entries(g.warAllies||{}))g.warAllies[enemy]=ids.filter(x=>x!==n);
  let recalled=0;const returning=[];
  for(const job of g.jobs){if(job.type==='move'&&job.nation===g.player&&job.path?.some(id=>g.map.provinces[id].owner===n)){const home=returnHome(g,job);if(home){home.army+=job.amount;recalled+=job.amount;returning.push(job);}}}
  g.jobs=g.jobs.filter(job=>!returning.includes(job));recalled+=recallTransit(g);b.relation=Math.max(-100,b.relation-30);
  log(g,'diplomatic','解除同盟',`与${b.name}解除盟约${recalled?`，借道中的 ${recalled} 人已返回己方省`:''}。`);updateVisibility(g);return {success:`已解除同盟${recalled?`，${recalled} 人撤回`:''}`};
 }
 if(action==='peace'){if(!atWar(g,g.player,n))return {error:'当前并不处于战争状态'};if(g.jobs.some(j=>j.type==='move'&&j.nation===g.player&&b.alliance))return {error:'请先等待前线战事结束'};const own=provincesOf(g,g.player).length,enemy=provincesOf(g,n).length;if(enemy>own&&random(g)>.48)return {error:'对方拒绝议和。夺取更多省份再尝试。'};delete a.wars[n];delete b.wars[g.player];delete g.warAllies[n];g.truceUntil[n]=g.day+150;g.truceUntil[g.player]=Math.max(g.truceUntil[g.player]||0,g.day+150);b.relation=0;recallTransit(g);log(g,'diplomatic','停战协定',`与${b.name}签署停战协定，150 天内保留现有边界。`);return {success:'停战协定已签署'};}
 if(action==='war')return declareWar(g,n);return {error:'无效外交指令'};
}
export function tax(g){const cooldown=90,gDay=g.lastTaxDay??-Infinity;if(g.day-gDay<cooldown)return {error:`特别税可在 ${Math.ceil(cooldown-(g.day-gDay))} 天后再次征收`};const revenue=provincesOf(g,g.player).reduce((s,p)=>s+Math.round(p.baseIncome*3),0);g.nations[g.player].gold+=revenue;g.lastTaxDay=g.day;provincesOf(g,g.player).forEach(p=>{p.happiness=Math.max(15,p.happiness-15);if(p.happiness<35)p.unrest=true;});log(g,'story','征收特别税',`国库增加 ${revenue}，全国忠诚度下降，90 天后可再次征收。`);return {success:`征收特别税 +${revenue}`,tax:true};}
export function aiDecision(g,n,now){
 const owned=provincesOf(g,n.id);if(!owned.length)return;
 const border=owned.filter(p=>p.neighbors.some(i=>g.map.provinces[i].owner!==n.id));
 const recruiter=border.filter(p=>!activeJobs(g,p.id,'recruit').length).sort((a,b)=>a.army-b.army)[0];
 let recruited=false;
 if(recruiter&&n.gold>(owned.length<=2?180:300)){
  const amount=Math.min(90,recruiter.population-1,Math.floor(n.gold/3.2));
  if(amount>=10){recruit(g,amount,recruiter.id,n.id,now);recruited=true;}
 }
 const builder=owned.filter(p=>!activeJobs(g,p.id,'build').length&&(p.farm<3||p.industry<3)).sort((a,b)=>a.baseIncome-b.baseIncome)[0];
 if(!recruited&&builder&&n.gold>700&&random(g)<.5)develop(g,random(g)>.5?'farm':'industry',n.id,builder.id,now);
 if(aiConsiderPeace(g,n))return;
 const queued=new Set(g.jobs.filter(j=>j.type==='move'&&j.nation===n.id).map(j=>j.from));
 const claimed=new Set(g.jobs.filter(j=>j.type==='move'&&j.nation===n.id).map(j=>j.to));
 const transit=new Map();
 for(const job of g.jobs)if(job.type==='move'&&job.nation===n.id){transit.set(job.to,(transit.get(job.to)||0)+job.amount);}
 const spare=new Map(owned.map(p=>[p.id,Math.max(0,Math.floor(p.army)-12)]));

 for(const f of g.fronts||[])if(f.attacker===n.id&&g.map.provinces[f.to].owner!==n.id)spare.set(f.from,0);
 const send=(source,target,amount)=>{
  if(queued.has(source.id)||target.id===source.id)return false;
  const available=Math.min(amount,spare.get(source.id)||0);
  if(available<1)return false;
  const result=queueMove(g,n.id,source.id,target.id,Math.floor(available),now);
  if(result.error)return false;
  queued.add(source.id);claimed.add(target.id);transit.set(target.id,(transit.get(target.id)||0)+result.job.amount);
  spare.set(source.id,Math.max(0,(spare.get(source.id)||0)-result.job.amount));return true;
 };
 const threats=border.map(p=>{
  const enemies=p.neighbors.map(id=>g.map.provinces[id]).filter(t=>atWar(g,n.id,t.owner));
  const pressure=enemies.reduce((sum,t)=>sum+t.army*defenseFactors(g,t).mult,0);
  const attacking=(g.fronts||[]).filter(f=>f.to===p.id&&f.attacker!==n.id).reduce((sum,f)=>sum+f.amount,0);
  const risk=enemies.some(t=>p.army<t.army*.9||g.fronts.some(f=>f.to===p.id&&f.attacker!==n.id));
    const need=risk?Math.max(0,Math.floor(pressure*.92-attacking*.7+16)-p.army-(transit.get(p.id)||0)):0;
  return {p,need,urgency:pressure+attacking*2-p.army-(transit.get(p.id)||0)};
 }).filter(t=>t.need>0).sort((a,b)=>b.urgency-a.urgency);
 for(const {p,need} of threats){
  const source=owned.filter(s=>s.id!==p.id&&!queued.has(s.id)&&((spare.get(s.id)||0)>=10)&&!g.fronts.some(f=>f.attacker===n.id&&f.from===s.id)).sort((a,b)=>{
   const da=(Euclidean(a,p)+((spare.get(a.id)||0)<need?160:0)),db=(Euclidean(b,p)+((spare.get(b.id)||0)<need?160:0));return da-db;
  })[0];
  if(source)send(source,p,Math.min(Math.ceil(need),Math.max(10,Math.floor(source.army*.65))));
 }
 function Euclidean(a,b){return Math.hypot(a.cx-b.cx,a.cy-b.cy)}
 for(const target of g.map.provinces.filter(t=>atWar(g,n.id,t.owner)&&!claimed.has(t.id))){
  const support=(transit.get(target.id)||0)+(g.fronts||[]).filter(f=>f.attacker===n.id&&f.to===target.id).reduce((sum,f)=>sum+f.amount,0);
  const sources=owned.filter(p=>!queued.has(p.id)&&p.neighbors.includes(target.id)&&p.army>=22&&(spare.get(p.id)||0)>=10&&!(g.fronts||[]).some(f=>f.attacker===n.id&&f.from===p.id));
  if(!sources.length)continue;
  const f=forecast(g,n.id,target.id,sources.reduce((sum,p)=>sum+Math.floor(p.army*.7),0)+support);
  if(f.attack<=f.defense*1.24)continue;
  const needed=Math.ceil(f.defense*1.24/attackFactors(g,n.id).mult)-Math.floor(support);
  let allocated=0,participated=0;
  for(const source of sources.sort((a,b)=>b.army-a.army)){
   if(participated>=2)break;
   const amount=Math.min(Math.floor(source.army*.7),Math.max(12,needed-allocated));
   if(send(source,target,amount)){allocated+=amount;participated++;}
   if(allocated>=needed)break;
  }
 }
 for(const target of border.slice().sort((a,b)=>a.army-b.army)){
  if(target.army>=50||claimed.has(target.id)||g.fronts.some(f=>f.to===target.id&&f.attacker!==n.id))continue;
  const source=owned.filter(s=>s.id!==target.id&&!queued.has(s.id)&&(spare.get(s.id)||0)>=Math.ceil(55-target.army)).sort((a,b)=>Math.hypot(a.cx-target.cx,a.cy-target.cy)-Math.hypot(b.cx-target.cx,b.cy-target.cy))[0]||owned.filter(s=>s.id!==target.id&&!queued.has(s.id)&&(spare.get(s.id)||0)>=10).sort((a,b)=>Math.hypot(a.cx-target.cx,a.cy-target.cy)-Math.hypot(b.cx-target.cx,b.cy-target.cy))[0];
  if(source&&send(source,target,Math.min(Math.floor(source.army*.65),Math.ceil(55-target.army))))break;
 }
 for(const source of border.slice().sort((a,b)=>a.army-b.army)){
  if((spare.get(source.id)||0)<16)continue;
  const target=source.neighbors.map(id=>g.map.provinces[id]).filter(t=>isWild(t)&&!claimed.has(t.id)).sort((a,b)=>a.army-b.army)[0];
  if(target&&source.army>target.army*1.4+15)send(source,target,Math.floor(spare.get(source.id)*.7));
 }
 if(g.day>=30&&!atWarNations(g,n.id).length&&owned.length>=3){
  const power=aiNationPower(g,n.id),targets=new Set();
  for(const p of border)for(const tid of p.neighbors){
   const target=g.map.provinces[tid],owner=target.owner;
   if(owner===n.id||owner===WILD||targets.has(owner))continue;
   if(g.alliances.includes(owner)||g.alliances.includes(n.id)||nationHasTradeWith(g,n.id,owner)||nationHasTradeWith(g,owner,n.id))continue;
   const other=aiNationPower(g,owner);
   if(power.army>other.army*1.8&&!(g.warAllies?.[owner]?.length&&power.army<other.army*3))targets.add(owner);
  }
  if(targets.size&&random(g)<.075*DIFFICULTIES[g.difficulty].aggression)declareAIWar(g,n.id,[...targets][0]);
 }
}
function advanceEconomy(g,days){for(const n of Object.values(g.nations)){if(!n.alive)continue;const factor=n.id===g.player?1:DIFFICULTIES[g.difficulty].aiIncome;n.gold=Math.max(0,n.gold+nationIncome(g,n.id).net*days*factor);}
 for(const p of g.map.provinces){if(p.owner!==g.player)continue;p.happiness=Math.min(100,Math.max(15,p.happiness+days*.2));p.population+=days*(p.farm*.35+(p.landmark?.id==='farm'?6:0));if(p.unrest&&p.happiness>70)p.unrest=false;}
 if(Math.floor(g.day/365)>g.lastAnnualLog){g.lastAnnualLog=Math.floor(g.day/365);const income=nationIncome(g,g.player);log(g,'economy','年度财政',`过去一年的预计国库净流 ${income.net>=0?'+':''}${Math.round(income.net*365)}，人口随农业与时间持续增长。`);}
 if(Math.floor(g.day/30)>Math.floor((g.day-days)/30)&&Math.floor(g.day/30)%3===0){const ps=provincesOf(g,g.player);if(ps.length){const p=ps[Math.floor(random(g)*ps.length)],gain=30+Math.floor(random(g)*50);p.population+=gain;log(g,'discovery','地方见闻',`${p.name}新农舍与商路逐渐形成，人口增长 ${gain}。`);}}
}
function applyEncirclement(g){
 for(const p of g.map.provinces){const isolated=encircled(g,p.id);
  if(!isolated){p.encircled=false;p.desertionLoss=0;continue;}
  if(!p.encircled){p.encircled=true;log(g,'war','包围成形',`${p.name}所有邻省均已由我方控制，守军防御 −25%，驻军每日最多逃散 3%。`);p.desertionLoss=0;g.notifications.push({type:'battle',title:'包围成形',text:`${p.name} · 军心涣散`,actor:g.player,defender:p.owner});}
  p.desertionLoss=(p.desertionLoss||0)+p.army*.03;
  const loss=Math.min(Math.floor(p.army),Math.floor(p.desertionLoss));
  if(loss>0){p.army-=loss;p.desertionLoss-=loss;g.deserted=(g.deserted||0)+loss;}
 }
}
export function shiftClock(g,delta){g.clockAt+=delta;g.lastTick+=delta;for(const j of g.jobs){j.startedAt+=delta;j.due+=delta;}return g;}
export function advanceTurn(g){if(g?.mode!=='turn')return [];const notifications=[];g.turnOrder=Array.isArray(g.turnOrder)&&g.turnOrder.length?g.turnOrder:orderForTurn(g,g.turn);for(const id of g.turnOrder){const n=g.nations[id];if(n?.alive&&id!==g.player)aiDecision(g,n,g.clockAt);}g.turn++;const completed=g.jobs.filter(j=>Number.isFinite(j.dueTurn)&&j.dueTurn<=g.turn).sort((a,b)=>(a.dueTurn-b.dueTurn)||(a.id-b.id));g.jobs=g.jobs.filter(j=>!completed.includes(j));for(const job of completed){const retained=completeJob(g,job);if(retained)g.jobs.push(retained);}advanceEconomy(g,1);applyEncirclement(g);g.day++;g.year=dateOf(g).getUTCFullYear();for(const n of Object.values(g.nations))n.movePoints=baseMovement(g,n.id);g.turnOrder=orderForTurn(g,g.turn);for(const n of g.notifications.splice(0))if((n.type==='battle'&&(n.actor===g.player||n.defender===g.player))||n.actor===g.player)notifications.push({title:n.title,text:n.text});updateVisibility(g);checkEliminations(g);return notifications;}
export function advanceTime(g,now){if(g?.mode==='turn'||!Number.isFinite(now)||now<=g.clockAt)return [];const start=g.clockAt,end=g.clockAt+Math.min(now-g.clockAt,15000),notifications=[];for(let target=start+STEP_MS;target<=end+1;target+=STEP_MS){const t=Math.min(target,end),delta=t-g.clockAt;const completed=g.jobs.filter(j=>j.due<=t);g.jobs=g.jobs.filter(j=>j.due>t);for(const job of completed.sort((a,b)=>a.due-b.due))completeJob(g,job);g.day+=delta/DAY_MS*g.speed;g.clockAt=t;advanceEconomy(g,delta/DAY_MS*g.speed);const dayAfter=Math.floor(g.day+1e-8),dayBefore=Math.floor(g.day-delta/DAY_MS*g.speed+1e-8);if(dayAfter>dayBefore)applyEncirclement(g);advanceFronts(g,delta/DAY_MS*g.speed);g.turn=Math.floor(g.day)+1;g.year=dateOf(g).getUTCFullYear();for(const id of Object.keys(g.aiNextThink)){if(g.aiNextThink[id]<=t){aiDecision(g,g.nations[id],t);g.aiNextThink[id]=t+(22000+Math.floor(random(g)*10000))/g.speed;}}
 for(const n of Object.values(g.nations))if(n.alive&&n.id!==g.player&&g.aiNextThink[n.id]===undefined)g.aiNextThink[n.id]=t+4000+Math.floor(random(g)*4000);
 for(const n of g.notifications.splice(0))if((n.type==='battle'&&(n.actor===g.player||n.defender===g.player))||n.actor===g.player)notifications.push(n);
 }
 g.lastTick=now;updateVisibility(g);checkEliminations(g);return notifications;
}
function checkEliminations(g){for(const n of Object.values(g.nations)){if(!n.alive)continue;if(!provincesOf(g,n.id).length){n.alive=false;if(n.id!==g.player)log(g,'war','一个国家退出历史',`${n.name}已失去全部领土，其外交关系自动终止。`);if(n.id===g.player){g.phase='defeat';save(g);}}}}
export function atWarNations(g,id=g.player){return Object.values(g.nations).filter(n=>n.alive&&n.id!==id&&atWar(g,id,n.id));}
export function checkEliminated(g,id){return !provincesOf(g,id).length;}
export function victoryProgress(g){const ps=provincesOf(g,g.player),goal=Math.min(60,Math.max(12,Math.ceil(g.map.provinces.length*.5)));return {percent:Math.min(100,Math.round(ps.length/goal*100)),provinces:ps.length,goal,remaining:Math.max(0,goal-ps.length)};}
export function save(g){try{localStorage.setItem('civ-fire-auto',JSON.stringify(g));}catch(e){console.warn('save unavailable',e);}}
export function load(){try{return normalizeGame(JSON.parse(localStorage.getItem('civ-fire-auto')))}catch{return null}}
export function manualSave(g,slot){try{localStorage.setItem(`civ-fire-${slot}`,JSON.stringify(g));return true}catch{return false}}
export function manualLoad(slot){try{const g=JSON.parse(localStorage.getItem(`civ-fire-${slot}`));return g?normalizeGame(g):null}catch{return null}}
export function meta(){try{return JSON.parse(localStorage.getItem('civ-fire-meta'))||{achievements:[],wins:0}}catch{return {achievements:[],wins:0}}}
export function achievement(g,id){const m=meta();if(!m.achievements.includes(id))m.achievements.push(id);if(provincesOf(g,g.player).length>=8&&!m.achievements.includes('first-empire'))m.achievements.push('first-empire');if(g.logs.some(l=>l.title==='边境告急')&&!m.achievements.includes('survivor'))m.achievements.push('survivor');if(victoryProgress(g).percent>=100){if(!m.achievements.includes('conqueror'))m.achievements.push('conqueror');m.wins++;}localStorage.setItem('civ-fire-meta',JSON.stringify(m));return m;}
export const ACHIEVEMENTS=[{id:'first-turn',name:'迈出第一步',desc:'第一次发布国家命令',icon:'Ⅰ'},{id:'first-army',name:'初建军团',desc:'征召第一支部队',icon:'⚔'},{id:'first-city',name:'城市之光',desc:'完成一次省份建设',icon:'⌂'},{id:'diplomat',name:'纵横家',desc:'缔结第一个同盟',icon:'◇'},{id:'first-empire',name:'疆域初成',desc:'同时统治 8 个省份',icon:'✦'},{id:'survivor',name:'烽火不灭',desc:'经历一场边境战争',icon:'盾'},{id:'researcher',name:'时代的智慧',desc:'解锁一项国家科技',icon:'§'},{id:'conqueror',name:'定鼎欧陆',desc:'实现剧本征服目标',icon:'冠'}];
export function recordFirst(g,id){const m=meta();if(!m.achievements.includes(id)){m.achievements.push(id);localStorage.setItem('civ-fire-meta',JSON.stringify(m));}}

import {seasonOf} from './seasons.js?v=20261212b';
export function seasonNotice(game){const s=seasonOf(game);return `<div class="season-note"><i>${s.icon}</i><div><strong>${s.name}</strong><small>${s.text}</small></div><span>${Math.floor(game.day)} 天</span></div>`}
export function storyQuest(g){
 const own=g.map.provinces.filter(p=>p.owner===g.player),discovered=own.filter(p=>p.landmark?.explored).length;
 const expanded=own.length;
 const tasks=[['征税养国',g.nations[g.player].gold>=1200,'国库达到 1200'],['边疆拓土',expanded>=8,'控制 8 个省份'],['探索未知',discovered>=2,'勘察 2 处兴趣点']];
 return `<div class="quest-strip">${tasks.map(([name,done,text])=>`<span class="${done?'complete':''}"><i>${done?'✓':'·'}</i><strong>${name}</strong><small>${text}</small></span>`).join('')}</div>`;
}

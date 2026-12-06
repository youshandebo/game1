export const SEASONS=[
 {name:'拓荒季',icon:'春',text:'商贸通畅，国库收入 +10%',income:1.1,battle:1},
 {name:'远征季',icon:'夏',text:'行军便利，进攻强度 +8%',income:1,battle:1.08},
 {name:'丰收季',icon:'秋',text:'人口增长加倍，民心恢复',income:1,battle:1},
 {name:'凛冬',icon:'冬',text:'税收 -8%，进攻难度提高',income:.92,battle:.9}
];
export function seasonOf(game){return SEASONS[Math.floor(Math.max(0,game.day??0)/90)%SEASONS.length]}

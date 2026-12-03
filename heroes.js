// 英雄名单（核对日期 2026-12-03，2026 第 5 赛季，共 54 名）
// 新英雄上线时在对应职责里加一行即可。cn 留空则只显示英文名。
export const ROLES = {
  tank: { cn: '重装', en: 'Tank' },
  damage: { cn: '输出', en: 'Damage' },
  support: { cn: '支援', en: 'Support' },
}

const T = [
  ['D.Va', 'D.Va'],
  ['D.Mon', ''],
  ['Domina', ''],
  ['Doomfist', '末日铁拳'],
  ['Hazard', '骇灾'],
  ['Junker Queen', '渣客女王'],
  ['Mauga', '毛加'],
  ['Orisa', '奥丽莎'],
  ['Ramattra', '拉玛刹'],
  ['Reinhardt', '莱因哈特'],
  ['Roadhog', '路霸'],
  ['Sigma', '西格玛'],
  ['Winston', '温斯顿'],
  ['Wrecking Ball', '破坏球'],
  ['Zarya', '查莉娅'],
]
const D = [
  ['Anran', ''],
  ['Ashe', '艾什'],
  ['Bastion', '堡垒'],
  ['Cassidy', '卡西迪'],
  ['Echo', '回声'],
  ['Emre', ''],
  ['Freja', '弗蕾娅'],
  ['Genji', '源氏'],
  ['Hanzo', '半藏'],
  ['Junkrat', '狂鼠'],
  ['Mei', '美'],
  ['Pharah', '法老之鹰'],
  ['Reaper', '死神'],
  ['Shion', ''],
  ['Sierra', ''],
  ['Sojourn', '索杰恩'],
  ['Soldier: 76', '士兵：76'],
  ['Symmetra', '秩序之光'],
  ['Torbjörn', '托比昂'],
  ['Tracer', '猎空'],
  ['Vendetta', ''],
  ['Venture', '探奇'],
  ['Widowmaker', '黑百合'],
]
const S = [
  ['Ana', '安娜'],
  ['Baptiste', '巴蒂斯特'],
  ['Brigitte', '布丽吉塔'],
  ['Doctrine', ''],
  ['Illari', '伊拉锐'],
  ['Jetpack Cat', ''],
  ['Juno', '朱诺'],
  ['Kiriko', '雾子'],
  ['Lifeweaver', '生命之梭'],
  ['Lúcio', '卢西奥'],
  ['Mercy', '天使'],
  ['Mizuki', ''],
  ['Moira', '莫伊拉'],
  ['Sombra', '黑影'],
  ['Wuyang', '无漾'],
  ['Zenyatta', '禅雅塔'],
]

const mk = (role) => ([en, cn]) => ({ id: en, en, cn: cn || en, role })
export const HEROES = [...T.map(mk('tank')), ...D.map(mk('damage')), ...S.map(mk('support'))]
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]))

// Original signature moves for MUSHIVERSE. Stable per card name, no player data changes.
const styles=[
 {name:'雷角・天衝破',motion:'thunder',description:'角を振り上げて雷光とともに突進'},
 {name:'月影・双刃裂',motion:'slash',description:'左右に高速移動し交差する斬撃'},
 {name:'轟地・震砕撃',motion:'quake',description:'地面を叩きつけ衝撃波を放つ'},
 {name:'翠嵐・旋空陣',motion:'cyclone',description:'旋回しながら緑の風を巻き起こす'},
 {name:'焔翼・紅蓮閃',motion:'flare',description:'炎の残像を引いて跳躍攻撃'},
 {name:'星光・白銀穿',motion:'starlight',description:'白銀の光を集中させて貫く'}
];
export function signatureFor(card){
 const name=String(card?.name||'');
 let hash=2166136261;
 for(const char of name){hash=Math.imul(hash^char.codePointAt(0),16777619)>>>0;}
 return styles[hash%styles.length];
}

// Lightweight visual archetypes; explicit card metadata takes precedence.
// These are not claims about actual 3D skeletal rigs.
export function attackStyleFor(card){
 const explicit=String(card?.attackStyle||'').toLowerCase();
 if(['horn','jaw','wing','charge'].includes(explicit))return explicit;
 const name=String(card?.name||'');
 if(/[翼羽蝶蛾蜂蜻飛]/u.test(name))return 'wing';
 if(/[顎牙鋸鎌]/u.test(name))return 'jaw';
 if(/[角兜]/u.test(name))return 'horn';
 return 'charge';
}

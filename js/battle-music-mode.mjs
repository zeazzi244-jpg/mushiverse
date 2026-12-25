// Pure battle soundtrack routing; never reads wallet or card ownership.
export function battleMusicMode(game,phase='prep'){
 if(!game||phase==='prep'||phase==='tutorial')return 'prep';
 if(phase==='result'||game.winner)return 'silent';
 const fighters=[game.player?.[0],game.cpu?.[0]];
 return fighters.some(f=>f&&Number.isFinite(f.hp)&&Number.isFinite(f.maxHp)&&f.maxHp>0&&f.hp>0&&f.hp/f.maxHp<=.30)?'crisis':'battle';
}

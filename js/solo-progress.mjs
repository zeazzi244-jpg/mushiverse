// Practice-only, device-local records. Never changes owned cards, their duplicate level, or coin wallets.
const MAX=1_000_000;
const value=n=>Number.isSafeInteger(n)&&n>=0?Math.min(MAX,n):0;
const rawCard=c=>({xp:value(c?.xp),wins:value(c?.wins),matches:value(c?.matches)});
export function normalizeSoloProgress(saved){
 const input=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
 const cards=Object.create(null);
 if(input.cards&&typeof input.cards==='object'&&!Array.isArray(input.cards)){
  for(const [name,record] of Object.entries(input.cards).slice(0,500))if(name&&name.length<=120)cards[name]=rawCard(record);
 }
 return {xp:value(input.xp),matches:value(input.matches),wins:value(input.wins),bossWins:value(input.bossWins),
  streak:value(input.streak),bestStreak:value(input.bestStreak),cards,titles:Array.isArray(input.titles)?input.titles.filter(x=>['streak3','streak5','boss'].includes(x)).slice(0,3):[]};
}
export const practiceLevel=xp=>Math.min(100,1+Math.floor(value(xp)/100));
export const xpToNext=xp=>practiceLevel(xp)===100?0:100-value(xp)%100;
export function awardSoloProgress(saved,{winner,boss=false,cardName,eligible=false,storyXp=null}={}){
 const prev=normalizeSoloProgress(saved);
 if(!eligible||!['player','cpu'].includes(winner)||typeof cardName!=='string'||!cardName||cardName.length>120)return {next:prev,xp:0,bonus:0,cardXp:0,newTitles:[]};
 const won=winner==='player';const streak=won?value(prev.streak+1):0;
 const bonus=won?(boss?20:0)+(streak%3===0?15:0)+(streak%5===0?25:0):0;
 const baseXp=won&&Number.isSafeInteger(storyXp)&&storyXp>=1&&storyXp<=500?storyXp:won?30:10;
 const xp=baseXp+bonus;
 const previous=prev.cards[cardName]??rawCard(null);
 const cardXp=won?20+(boss?10:0):5;
 const newTitles=[];
 if(won&&streak>=3&&!prev.titles.includes('streak3'))newTitles.push('streak3');
 if(won&&streak>=5&&!prev.titles.includes('streak5'))newTitles.push('streak5');
 if(won&&boss&&!prev.titles.includes('boss'))newTitles.push('boss');
 const next={...prev,xp:value(prev.xp+xp),matches:value(prev.matches+1),wins:value(prev.wins+(won?1:0)),bossWins:value(prev.bossWins+(won&&boss?1:0)),streak,bestStreak:Math.max(prev.bestStreak,streak),titles:[...new Set([...prev.titles,...newTitles])],cards:Object.assign(Object.create(null),prev.cards)};
 next.cards[cardName]={xp:value(previous.xp+cardXp),wins:value(previous.wins+(won?1:0)),matches:value(previous.matches+1)};
 return {next,xp,bonus,cardXp,newTitles,previousLevel:practiceLevel(prev.xp),level:practiceLevel(next.xp),mastery:practiceLevel(next.cards[cardName].xp)};
}
export function readSoloProgress(storage,key){
 try{return normalizeSoloProgress(JSON.parse(storage.getItem(key)??'{}'));}catch{return normalizeSoloProgress(null);}
}


// Read the same owner-scoped battle XP ledger that eligible battles update.
// The HUD has no independent XP balance and does not write or award anything.
export function playerBattleProgress(storage,owner){
 const identity=typeof owner==='string'&&owner?owner:null;
 const saved=readSoloProgress(storage,'mushiverse-solo-growth-v1:'+(identity?'user:'+identity:'guest'));
 const xp=saved.xp,level=practiceLevel(xp);
 return {owner:identity,xp,level,nextXp:level===100?null:level*100,percent:level===100?100:xp%100};
}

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

// Display may show an empty fallback when storage is unavailable, but a
// reward must never overwrite an existing unreadable progression record.
export function readSoloProgressForWrite(storage,key){
 const source=storage.getItem(key);
 if(source===null)return normalizeSoloProgress(null);
 const raw=JSON.parse(source);
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const validNumbers=(v,keys)=>keys.every(k=>!(k in v)||(Number.isSafeInteger(v[k])&&v[k]>=0));
 if(!object(raw)||!validNumbers(raw,['xp','matches','wins','bossWins','streak','bestStreak']))throw Error('Invalid saved battle progression');
 if('cards' in raw&&(!object(raw.cards)||Object.values(raw.cards).some(v=>!object(v)||!validNumbers(v,['xp','wins','matches']))))throw Error('Invalid saved battle mastery');
 if('titles' in raw&&(!Array.isArray(raw.titles)||raw.titles.some(v=>typeof v!=='string')))throw Error('Invalid saved battle titles');
 return normalizeSoloProgress(raw);
}

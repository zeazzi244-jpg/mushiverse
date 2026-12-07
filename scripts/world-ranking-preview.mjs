/* Isolated world-ranking prototype. No app import, database, network, or rewards. */
const regionNames = new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});
const minContributors = 3;
const maxContributions = 5;

function validRegion(raw) {
  const code = typeof raw==='string'?raw.trim().toUpperCase():'';
  return /^[A-Z]{2}$/u.test(code) && code!=='ZZ' && regionNames.of(code) ? code : null;
}

export function previewWorldRanking(records,{hidden=new Set(),blocked=new Set()}={}) {
  const byRecord=new Map(), ambiguous=new Set();
  for(const post of records) {
    if(typeof post?.id!=='string'||!post.id||hidden.has(post.id)||ambiguous.has(post.id))continue;
    const country=validRegion(post.countryCode);
    const row=typeof post.authorId==='string'&&post.authorId&&country&&
      post.visibility==='public'&&post.countryShared===true&&!blocked.has(post.authorId)
      ? {country,author:post.authorId} : null;
    if(byRecord.has(post.id)){
      const previous=byRecord.get(post.id);
      if(previous?.country!==row?.country||previous?.author!==row?.author){
        ambiguous.add(post.id);
        byRecord.delete(post.id);
      }
    }else byRecord.set(post.id,row);
  }
  const countries=new Map();
  for(const item of byRecord.values()) {
    if(!item)continue;
    if(!countries.has(item.country))countries.set(item.country,new Map());
    const totals=countries.get(item.country);
    totals.set(item.author,Math.min(maxContributions,(totals.get(item.author)??0)+1));
  }
  const rows=[];
  for(const [code,contributors] of countries) {
    if(contributors.size<minContributors)continue;
    rows.push({code,score:[...contributors.values()].reduce((a,b)=>a+b,0)});
  }
  rows.sort((a,b)=>b.score-a.score||a.code.localeCompare(b.code,'en'));
  let rank=0;
  return rows.map((row,index)=>{
    if(!index || row.score!==rows[index-1].score)rank=index+1;
    return {...row,rank};
  });
}

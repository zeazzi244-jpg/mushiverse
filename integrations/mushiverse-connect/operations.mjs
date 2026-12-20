import catalogue from './catalogue.mjs';
const known=['2026-07-28','2025-11-25','2025-06-18','2025-03-26'];
const serverInfo={name:'mushiverse-connect',version:'0.2.0'};
const capabilities={tools:{}};
const descriptions={
  development:'公開GitHubの開発ブランチの先頭コミット。取得できない項目はnull。',
  report:'運営レポート。日本時間の本日・今週（月曜始まり）・今月。取得不可はゼロと解釈しない。',
  members:'登録済み・確認済みアカウント、現存ユーザーの新規登録、投稿者数、国別の観察状況。',
  billing:'Apple本番の付与済み購入、失効、返金保留と購入者数。売上金額はAppleレポートが必要。',
  gacha:'購入コインと有料ガチャの抽選数、レア度別実績、アルバセラフの発行状況。',
  catalogue:'アプリのAI昆虫全400種のID、架空名、レア度。1ページ50種。',
  health:'集計DBの応答、運営上の注意点と取得できない指標。'
};
export const tools=Object.entries(descriptions).map(([key,description])=>({
  name:'mushiverse_'+key,description,
  inputSchema:{type:'object',additionalProperties:false,properties:key==='catalogue'?{page:{type:'integer',minimum:1,maximum:8,default:1}}:{}},
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},
  securitySchemes:[{type:'oauth2',scopes:['operations.read']}]
}));
function summarize(key,s,page){
  if(key==='catalogue')return {source:'app catalogue at build',total:catalogue.length,page,pages:8,items:catalogue.slice((page-1)*50,page*50)};
  if(!s?.windows?.month||!s.paid||!s.albaseraph)throw Error('missing aggregate');
  const {asOf,timezone,registered,confirmed,windows,monthlyObservationCountriesMin5Authors,paid,albaseraph}=s;
  const members={registered,confirmed,monthlyObservationCountriesMin5Authors,
    definition:'削除済み・匿名を除外。投稿者はアクティブ人数とは別。国は投稿の観察地。5人未満は非表示。'};
  const billing={creditedPurchases:paid.creditedPurchases,revokedPurchases:paid.revokedPurchases,refundHolds:paid.refundHolds,
    pendingClaimsUnknownEnvironment:paid.pendingClaimsUnknownEnvironment,
    pendingClaimsRawUnknownEnvironment:paid.pendingClaimsRawUnknownEnvironment??null,
    pendingClaimsSandboxLedgerMatched:paid.pendingClaimsSandboxLedgerMatched??null,
    pendingClaimsNote:'Sandbox台帳照合済みの保留履歴を環境未確定件数から除外。本番売上・失敗・資産に反映しない。nullは未取得。',
    failedPurchases:null,
    targetJPY:1000000,monthlyGapJPY:null,
    next:'Apple売上レポートで通貨別の返金控除後売上を照合。価格表から売上を逆算しない。未確定申請は失敗に含めない。'};
  const gacha={albaseraph,paidDraws:paid.draws,rarity:paid.rarity,initialCredits:paid.initialCredits,
    drawCoins:paid.drawCoins,walletBalance:paid.walletBalance,
    note:'残高は正の残高を持つアカウントが5件未満なら非表示。初回付与総額は返金控除前。無料分は端末管理。'};
  const development={github:s.github??null};
  billing.appleReports=s.sales??null;
  billing.monthlyGapJPY=s.sales?.month?.targetGapJPY??null;
  billing.periodNote='Apple資料は記載期間の集計。JSTの購入件数とは期間が異なることがある。複数通貨は合算しない。';
  const health={database:'集計応答あり',alerts:[
    ...(paid.refundHolds?['返金保留あり']:[]),
    ...(paid.pendingClaimsUnknownEnvironment?['環境未確定の申請あり。入金・失敗の判定は不可']:[]),
    ...(Object.values(paid.rarity).reduce((a,b)=>a+b,0)!==paid.draws?['レア度内訳に差異あり']:[])
  ]};
  const sections={members,billing,gacha,health,development};
  return {asOf,timezone,windows,...(key==='report'?sections:{[key]:sections[key]}),
    unavailable:['アクティブユーザー','無料コイン・無料抽選',...['day','week','month'].filter(k=>!s.sales?.[k]).map(k=>'Apple売上・収益 '+k),'購入失敗数','アプリ全体の稼働率・エラー',...(s.github?[]:['GitHubの最新進捗'])],
    note:'null は取得不可。日週月は日本時間の当日・月曜以降・月初以降。'};
}
export const failure=(id,code,message,data)=>({jsonrpc:'2.0',id,error:{code,message,...(data?{data}:{})}});
export function rpc(req,version,snapshot){
  const {id,method,params={}}=req;
  const modern=version===known[0];
  const ok=result=>({jsonrpc:'2.0',id,result:modern?{...result,resultType:'complete',_meta:{'io.modelcontextprotocol/serverInfo':serverInfo}}:result});
  if(!known.includes(version))return failure(id,-32022,'Unsupported protocol version',{supported:known,requested:version});
  switch(method){
    case 'server/discover':return ok({supportedVersions:known,capabilities});
    case 'initialize':return ok({protocolVersion:known.slice(1).includes(params.protocolVersion)?params.protocolVersion:known[1],serverInfo,capabilities});
    case 'ping':return ok({});
    case 'tools/list':return ok({tools});
    case 'tools/call':{
      const {name,arguments:args={}}=params;
      if(!tools.some(t=>t.name===name)||!args||Array.isArray(args)||typeof args!=='object'
        ||Object.keys(args).some(k=>name!=='mushiverse_catalogue'||k!=='page'||!Number.isInteger(args.page)||args.page<1||args.page>8))
        return failure(id,-32602,'Invalid tool or arguments');
      const data=summarize(name.slice('mushiverse_'.length),snapshot,args.page??1);
      return ok({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data});
    }
    default:return failure(id,-32601,'Method not found');
  }
}

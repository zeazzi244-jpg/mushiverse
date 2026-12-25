// Developer-only 400-card geometry / morphology inventory. Never imported by the app.
// It reads existing catalogue constants and production model functions; no assets are written.
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import {insectSpecies} from '../js/battle-insect-mesh.mjs';
import {modelFamily,MODEL_FAMILIES} from '../js/solo-insect-geometry.mjs';
import {stageVertexData,resolveSoloModelCard,soloModelScale} from '../js/solo-3d-stage.mjs';
import {modelPalette} from '../js/solo-model-palettes.mjs';
import {authoredPilotInfo,authoredPilotHighInfo,authoredPilotIndexedData} from '../js/solo-sculpt-pilots.mjs';

const root=new URL('../',import.meta.url);
const round=n=>Math.round(n*1e5)/1e5;
// Code-level template evidence from soloAnatomy, not semantic labels on each
// mesh nor visual approval. Art-directed fantasy proportions are not cm/mm.
export const FAMILY_CHECKLIST=Object.freeze({
 stag:['胴部・左右の鞘翅','左右の大顎・鋸歯','鞘翅（展開翼なし）','6脚・脛節棘・節・爪','大顎/節の個体差と実物らしい接地を確認'],
 rhino:['胴部・左右の鞘翅','頭角・胸角','鞘翅（展開翼なし）','6脚・脛節棘・節・爪','角の数・根元・体格/種別を個別確認'],
 mantis:['節状腹部・胸部','捕獲用前脚（角なし）','葉状翼は一部アート指定のみ','6脚（前脚捕獲形）','前脚の節、翅の有無、立位の自然さを確認'],
 dragonfly:['細長い節状腹部','角/大顎の強調なし','左右2組の膜翅・脈','6脚・節・爪','実物らしい翅脈・腹節・脚の配置を確認'],
 butterfly:['腹部・胸部','角/大顎の強調なし','左右2組の広い翅・翅脈','6脚・節・爪','翅模様と翅形の個体差、触角を確認'],
 moth:['腹部・胸部','角/大顎の強調なし','左右2組の広い翅・翅脈','6脚・節・爪','鱗粉質感・触角・翅形を確認'],
 bee:['腹部の縞模様・胸部','角/大顎の強調なし','片側1膜翅に簡略化（前後翅の分離未確認）','6脚・節・爪','2対の翅・腹部・花粉収集脚を個別確認'],
 cicada:['腹部・胸部','角/大顎の強調なし','片側1膜翅に簡略化（前後翅の分離未確認）','6脚・節・爪','2対の翅・翅の透明度/脈・腹節を確認'],
 grasshopper:['細長い腹部・胸部','角/大顎の強調なし','背面翼カバー（展開なし）','6脚・太い跳躍脚','後脚の位置/太さ・触角と翅長の個体差を確認'],
 longhorn:['細長い鞘翅・胸部','角/大顎の強調なし','鞘翅（展開翼なし）','6脚・節・爪・長触角','触角の節数・長さ、鞘翅形を確認'],
 ladybird:['丸い鞘翅・斑点・胸部','角/大顎の強調なし','鞘翅（展開翼なし）','6脚・節・爪','円みのある体高/脚長・斑紋位置を確認'],
 beetle:['胴部・左右の鞘翅','角/大顎の強調なし','鞘翅（展開翼なし）','6脚・節・爪','甲虫型の中の種別差・口器・鞘翅を確認'],
 waterstrider:['細長い腹部・胸部','角/大顎の強調なし','展開翼の定義なし','長い6脚・節・爪','水面に対応した脚長/足先・水面接触は別途確認'],
 waterbug:['甲殻状腹部・胸部','捕獲用前脚（角なし）','鞘翅状カバー（近似）','6脚（前脚捕獲形）','本来の半翅目の翅・口器・遊泳脚を確認'],
 generic:['汎用腹部・胸部','個別形状未定義','個別翼未定義','汎用6脚','資料照合し生物型割当から個別確認']
});
const pilotIds=new Set(['AI-093','mv-classic-094']);
function readCatalogue(){
 const window={};const context={window,URL,document:{baseURI:'https://fixture.invalid/index.html'}};
 for(const file of ['gacha-classic-cards.js','gacha-archived-cards.js','gacha-original-cards.js']){
  runInNewContext(readFileSync(new URL('js/'+file,root),'utf8'),context);
 }
 return {window,rows:[...window.mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards]};
}
function inspect(data,stride,indexed=null){
 if(!data||data.length<stride*3||data.length%stride||!data.every(Number.isFinite))throw Error('empty or malformed vertex stream');
 const positions=new Float32Array(data.length/stride*3);
 const minimum=[Infinity,Infinity,Infinity],maximum=[-Infinity,-Infinity,-Infinity];
 for(let i=0,j=0;i<data.length;i+=stride)for(let axis=0;axis<3;axis++,j++){
  positions[j]=data[i+axis];minimum[axis]=Math.min(minimum[axis],positions[j]);maximum[axis]=Math.max(maximum[axis],positions[j]);
 }
 const count=positions.length/3,triangles=indexed?indexed.length/3:count/3;
 if(!Number.isInteger(triangles)||triangles<=0)throw Error('non-triangle geometry');
 if(indexed&&(!indexed.every(i=>Number.isInteger(i)&&i>=0&&i<count)))throw Error('bad index stream');
 const hash=createHash('sha256').update(Buffer.from(positions.buffer));
 if(indexed)hash.update(Buffer.from(indexed.buffer,indexed.byteOffset,indexed.byteLength));
 return {triangles,vertices:count,bytes:data.byteLength+(indexed?.byteLength??0),min:minimum.map(round),
  max:maximum.map(round),extent:maximum.map((v,i)=>round(v-minimum[i])),positionHash:hash.digest('hex')};
}
export function buildQualityReport(){
 const {window,rows}=readCatalogue();
 if(rows.length!==400||new Set(rows.map(x=>x.id)).size!==400||new Set(rows.map(x=>x.name)).size!==400)throw Error('immutable catalogue size or uniqueness drift');
 const report=[],familyCounts={},geometryHashes=new Map();
 let pilots=0;
 for(const row of rows){
  // Exercise the same canonical resolver that battle render uses, by name and ID.
  const card=resolveSoloModelCard({id:row.name,rarity:row.rarity,species:insectSpecies({id:row.name},window)},window);
  if(card.catalogueId!==row.id||card.id!==row.name||card.rarity!==row.rarity||
     resolveSoloModelCard({id:row.id,rarity:row.rarity},window).catalogueId!==row.id)throw Error('card-model identity mismatch: '+row.id);
  if(row.legacyName&&resolveSoloModelCard({id:row.legacyName,rarity:row.rarity},window).catalogueId!==row.id)throw Error('legacy alias mismatch: '+row.id);
  const family=modelFamily(card),check=FAMILY_CHECKLIST[family],palette=modelPalette(card),scale=soloModelScale(card);
  if(!MODEL_FAMILIES.includes(family)||!check||!palette||!Number.isFinite(scale)||scale<=0)throw Error('missing model metadata: '+row.id);
  const art=row.photo??row.image;
  const artPath=art?new URL(art).pathname.replace(/^\//,''):null;
  if(!artPath||!artPath.startsWith('assets/')||!existsSync(new URL(artPath,root)))throw Error('missing existing card portrait: '+row.id);
  const authored=authoredPilotInfo(card),high=authoredPilotHighInfo(card);
  if(Boolean(authored)!==pilotIds.has(row.id)||Boolean(high)!==Boolean(authored))throw Error('unreviewed authored-scope drift: '+row.id);
  if(authored){if(authored.id!==row.id||high.id!==row.id)throw Error('pilot sculpt ID mismatch');pilots++;}
  const idle=inspect(stageVertexData(card,'idle'),10);
  const strike=inspect(stageVertexData(card,'strike'),10);
  const ko=inspect(stageVertexData(card,'knockout'),10);
  if(idle.extent.some(x=>x<=0)||idle.bytes>=1048576||strike.bytes>=1048576||ko.bytes>=1048576)throw Error('invalid geometry bounds or fallback budget: '+row.id);
  for(const p of [idle,strike,ko])if(p.extent.some(x=>x<=0))throw Error('collapsed pose: '+row.id);
  const indexed=authored?authoredPilotIndexedData(card,'idle'):null;
  const gpu=indexed?inspect(indexed.data,indexed.stride,indexed.indices):idle;
  if(indexed&&(gpu.bytes>=1048576||gpu.triangles!==high.triangleCount||idle.triangles!==authored.triangleCount))throw Error('pilot asset geometry count mismatch: '+row.id);
  const previous=geometryHashes.get(gpu.positionHash);
  geometryHashes.set(gpu.positionHash,[...(previous??[]),row.id]);
  familyCounts[family]=(familyCounts[family]??0)+1;
  const gaps=[check[4],'個別カード画像との輪郭・色・寸法の目視合否未記録','本人iPhone品質/性能未確認','正式採用未承認'];
  if(!authored)gaps.unshift('個別スカルプト未制作（生物型の手続き生成のみ）');
  if(strike.positionHash===idle.positionHash)gaps.push('攻撃時にローカル頂点変化なし（ワールド変換は別）');
  if(ko.positionHash===idle.positionHash)gaps.push('KO時にローカル頂点変化なし（ワールド変換は別）');
  if(family==='generic')gaps.push('生物型未特定');
  report.push({id:row.id,name:row.name,rarity:row.rarity,catalogueSpecies:card.species??null,modelFamily:family,cardArtPath:artPath,
   modelDefinition:authored?'authored-pilot':'procedural-family',
   modelSource:authored?'js/solo-sculpt-pilots.mjs + per-pilot high mesh':'js/solo-insect-geometry.mjs#soloAnatomy',
   templateEvidence:{body:check[0],hornOrMandible:check[1],wing:check[2],leg:check[3]},
   scale:round(scale),boundsModelUnits:gpu.extent,boundsScaledUnits:gpu.extent.map(v=>round(v*scale)),
   localGroundMinZ:gpu.min[2],gpuTriangles:gpu.triangles,gpuVertexCount:gpu.vertices,gpuBytes:gpu.bytes,
   cpuIdleTriangles:idle.triangles,cpuStrikeTriangles:strike.triangles,cpuKOTriangles:ko.triangles,
   cpuStrikeVaries:strike.positionHash!==idle.positionHash,cpuKOVaries:ko.positionHash!==idle.positionHash,
   positionHash:gpu.positionHash,qualityStatus:authored?'先行2体・試作（実機/品質未承認）':'未個別制作（手続き生成プロトタイプ）',
   adoptionStatus:'未承認',visualReviewStatus:'未確認',gaps});
 }
 if(pilots!==2)throw Error('expected two authored pilot IDs');
 const duplicates=[...geometryHashes.values()].filter(group=>group.length>1);
 const duplicateIds=new Set(duplicates.flat());
 for(const row of report)if(duplicateIds.has(row.id))row.gaps.push('頂点位置の完全一致あり（色差のみの可能性、個別形状確認）');
 return {schema:'mushiverse-solo-model-quality-report-v1',scope:'existing 400 ordinary cards; no battle or model modifications',
  limits:'Model units are stylized, not biological lengths. Template columns are source-code expectations, not per-card human inspection. No final quality or real-iPhone approval inferred.',
  ordinaryIds:report.length,authoredPilotCandidates:pilots,proceduralPending:report.length-pilots,approved:0,
  familyCounts,exactPositionDuplicateGroups:duplicates,lrAssist:{countedIn400:false,adoptionStatus:'未承認',note:'ALBA SERAPH is separate noncombat assist; excluded from these ordinary-ID rows.'},
  rows:report};
}
const csvCell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
export function reportCsv(r){
 const keys=['id','name','rarity','catalogueSpecies','modelFamily','cardArtPath','modelDefinition','modelSource','body','hornOrMandible','wing','leg','scale','boundsModelUnits','boundsScaledUnits','localGroundMinZ','gpuTriangles','gpuVertexCount','gpuBytes','cpuIdleTriangles','cpuStrikeTriangles','cpuKOTriangles','cpuStrikeVaries','cpuKOVaries','positionHash','qualityStatus','adoptionStatus','visualReviewStatus','gaps'];
 const values=r.rows.map(row=>keys.map(k=>csvCell(k in row?(Array.isArray(row[k])?row[k].join(' / '):row[k]):row.templateEvidence[k])).join(','));
 return '\ufeff'+keys.join(',')+'\n'+values.join('\n')+'\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const out=new URL('test-artifacts/solo3d-quality/',root);
 const report=buildQualityReport();mkdirSync(out,{recursive:true});
 writeFileSync(new URL('catalogue-model-quality.json',out),JSON.stringify(report,null,2)+'\n');
 writeFileSync(new URL('catalogue-model-quality.csv',out),reportCsv(report));
 console.log(JSON.stringify({ordinaryIds:report.ordinaryIds,authoredPilotCandidates:report.authoredPilotCandidates,proceduralPending:report.proceduralPending,approved:report.approved,families:report.familyCounts,exactPositionDuplicateGroups:report.exactPositionDuplicateGroups,unchangedStrike:report.rows.filter(r=>!r.cpuStrikeVaries).map(r=>r.id),unchangedKO:report.rows.filter(r=>!r.cpuKOVaries).map(r=>r.id)}));
}

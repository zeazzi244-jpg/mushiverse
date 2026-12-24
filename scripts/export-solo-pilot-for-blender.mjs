import {mkdirSync,writeFileSync} from 'node:fs';
import {stageVertexData} from '../js/solo-3d-stage.mjs';
mkdirSync('art-authoring/mesh-input',{recursive:true});
for(const [id,name] of [['AI-093','神威クワガタ'],['mv-classic-094','嵐峰角ヴォルネ']]){
 const data=stageVertexData({id:name,name,catalogueId:id,rarity:'SSR'});
 writeFileSync('art-authoring/mesh-input/'+id+'.f32',Buffer.from(data.buffer));
 console.log(id,data.length/10,'vertices',data.byteLength);
}

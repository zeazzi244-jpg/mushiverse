// Same trusted card/stat/solo round engine, separate verified RPC and public mode.
import {privateDuel} from '../online-private-duel/controller.mjs';
export async function rankedDuel(rpc,uid,input){
 const r=await privateDuel(rpc,uid,input,{rankTiming:true});
 if(!r?.ok||!r.match)return r;
 return {...r,match:{...r.match,mode:'ranked'}};
}

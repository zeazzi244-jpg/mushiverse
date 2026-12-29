import {apple} from './restore-ios-signing.mjs';
import {all} from './check-owner-testflight.mjs';
import {verifyGeneralASC} from './check-general-upload-asc.mjs';
const read=path=>apple(path,'GET');
const groups=await all('apps/6826061606/betaGroups',{'fields[betaGroups]':'name,isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled,publicLink'},read);
const facts=groups.map(g=>{const a=g.attributes??{};return {isInternalGroup:a.isInternalGroup??null,isInternalType:typeof a.isInternalGroup,hasAccessToAllBuilds:a.hasAccessToAllBuilds??null,hasAccessType:typeof a.hasAccessToAllBuilds,publicLinkEnabled:a.publicLinkEnabled??null,publicLinkPresent:typeof a.publicLink==='string'&&a.publicLink.length>0,publicLinkType:typeof a.publicLink,exactFriendGroup:g.id==='cb853442-17aa-45f3-82a7-cf927b7d9fd8',exactFriendName:a.name==='MUSHIVERSE Online Pilot 18241'};});
console.log(JSON.stringify({groupCount:groups.length,facts,writeCount:0}));
const sha='7f1b3571c677a8aa8f2601c132adca197d5d1881';
const env={GITHUB_REF:'refs/heads/dev/rikuto2-general-candidate-20261229',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_SHA:sha,GENERAL_CANDIDATE:'true',REVIEW_CANDIDATE:'true',TESTFLIGHT_INTERNAL:'false',NET_RECEIPT_INTERNAL:'false',SANDBOX_REFUND_INTERNAL:'false',REQUESTED_CANDIDATE_VERSION:'1.0.12',GENERAL_GUARD_SHA:sha};
try{await verifyGeneralASC({env,mode:'pre',get:(path,method)=>{if(method!=='GET')throw Error('WRITE_BLOCKED');return read(path)}});console.log('Preflight now passed, GET only');}
catch(e){const message=String(e?.message??'unknown');console.log('Preflight result: '+(message.startsWith('Apple ')?message.match(/HTTP \d+$/)?.[0]??'Apple read error':message));}

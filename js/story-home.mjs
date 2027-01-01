import {STORY_CHAPTERS,STORY_STAGES,storyStageStatus,storyRewardPreview,readStoryProgress,storyWalletKey} from './story-mode.mjs';
import {readSoloProgress,practiceLevel} from './solo-progress.mjs';
const key=()=> 'mushiverse-solo-growth-v1:'+(window.user?.id?'user:'+window.user.id:'guest');
const progressKey=()=>storyWalletKey(window.user?.id??null);
function mount(){
 const home=document.getElementById('profile');if(!home||document.getElementById('mvStoryHome'))return;
 const section=document.createElement('section');section.id='mvStoryHome';section.className='panel';
 section.style.cssText='margin:14px 0;padding:16px;background:#101a17;color:#f7f5eb;border:1px solid #ba9855;border-radius:16px';
 const heading=document.createElement('h2');heading.textContent='📖 ストーリーモード';heading.style.margin='0 0 8px';
 const subtitle=document.createElement('p');subtitle.textContent='本編100階クリア後、続編「残響の森」が開放。';subtitle.style.margin='0 0 12px';
 const open=document.createElement('button');open.type='button';open.textContent='冒険を始める';open.style.cssText='width:100%;padding:14px;background:#a02e37;color:white;border:0;border-radius:12px;font-weight:bold;font-size:17px';
 const details=document.createElement('div');details.hidden=true;details.style.marginTop='12px';
 const chapter=document.createElement('select');chapter.setAttribute('aria-label','ストーリーの章');chapter.style.cssText='width:100%;padding:12px;background:#192823;color:white;border-radius:10px;margin-bottom:8px';
 for(const c of STORY_CHAPTERS){const option=document.createElement('option');option.value=String(c.number);option.textContent=c.number+'章 '+c.title;chapter.append(option);}
 chapter.value='1';
 const status=document.createElement('p');status.setAttribute('role','status');status.style.fontSize='13px';
 const list=document.createElement('div');list.style.cssText='display:grid;gap:7px;max-height:350px;overflow-y:auto';
 const render=()=>{
  const xp=readSoloProgress(localStorage,key()).xp,level=practiceLevel(xp);
  const saved=readStoryProgress(localStorage,progressKey());
  status.textContent='バトルLv.'+level+' · '+saved.cleared.length+'/'+STORY_STAGES.length+'クリア · 勝利報酬は端末保存（LR対象外）';
  list.replaceChildren();
  for(const stage of STORY_STAGES.filter(s=>s.chapter===Number(chapter.value))){
   const state=storyStageStatus(stage,saved,xp),reward=storyRewardPreview(stage,saved);
   const item=document.createElement('button');item.type='button';item.disabled=state==='level-locked'||state==='stage-locked';
   item.style.cssText='text-align:left;padding:11px;border:1px solid #637c6b;border-radius:10px;background:#1a3028;color:#fff';
   item.textContent=stage.number+'階 '+stage.title+(stage.boss?' 👑':'')+' · Lv.'+stage.level+' · '+reward.coins+'コイン / '+reward.xp+'XP'+(state==='cleared'?' ✓':state==='level-locked'?' 🔒レベル不足':state==='stage-locked'?' 🔒前ステージ未クリア':'');
   item.addEventListener('click',()=>{if(typeof window.mushiverseOpenStoryBattle!=='function'){status.textContent='バトルを準備中です。もう一度押してね。';return;}window.mushiverseOpenStoryBattle(stage.id);});
   list.append(item);
  }
 };
 chapter.addEventListener('change',render);
 open.addEventListener('click',()=>{details.hidden=!details.hidden;open.textContent=details.hidden?'冒険を始める':'ステージ一覧を閉じる';if(!details.hidden){const count=readStoryProgress(localStorage,progressKey()).cleared.length;chapter.value=String(STORY_STAGES[Math.min(count,STORY_STAGES.length-1)].chapter);render();}});
 details.append(chapter,status,list);section.append(heading,subtitle,open,details);
 const intro=home.querySelector('.mvSectionIntro');if(intro)intro.insertAdjacentElement('afterend',section);else home.append(section);
 for(const event of ['mushiverse:profile-account','mushiverse:story-progress'])document.addEventListener(event,()=>{if(!details.hidden)render();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();

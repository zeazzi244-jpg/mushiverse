// A passive official navigator. Only existing navigation buttons are activated.
const COPIES={
 ja:['公式ナビゲーター','クロム','クロムに会う','やっほー！ クロムだよ。虫たちを集めて、育てて、一緒に冒険しよう！','カードの得意な手を覚えて、バトルで使ってみてね。','バトルへ','ガチャへ','カードを見る'],
 en:['Official navigator','Kuromu','Meet Kuromu','Hey, I’m Kuromu! Collect insects, train them, and let’s go on an adventure!','Learn your cards’ favorite hands and use them in battle.','Battle','Gacha','Cards'],
 ko:['공식 내비게이터','쿠로무','쿠로무 만나기','안녕! 쿠로무야. 곤충을 모으고 키워 함께 모험하자!','카드가 잘하는 가위바위보를 배워 전투에서 활용해 봐.','배틀','뽑기','카드'],
 'zh-Hans':['官方向导','库洛姆','认识库洛姆','你好！我是库洛姆。收集昆虫、培养它们，一起冒险吧！','记住卡牌擅长的手势，在战斗中试试看。','对战','扭蛋','卡牌'],
 'zh-Hant':['官方嚮導','庫洛姆','認識庫洛姆','你好！我是庫洛姆。收集昆蟲、培養牠們，一起冒險吧！','記住卡牌擅長的手勢，在對戰中試試看。','對戰','扭蛋','卡牌'],
 es:['Guía oficial','Kuromu','Conoce a Kuromu','¡Hola! Soy Kuromu. ¡Colecciona insectos, entrénalos y vamos de aventura!','Aprende la jugada favorita de cada carta y úsala en combate.','Combate','Gacha','Cartas'],
 fr:['Guide officielle','Kuromu','Rencontrer Kuromu','Salut, moi c’est Kuromu ! Collectionne des insectes, entraîne-les et partons à l’aventure !','Apprends le geste préféré de tes cartes et utilise-le au combat.','Combat','Gacha','Cartes'],
 de:['Offizielle Begleiterin','Kuromu','Kuromu treffen','Hallo, ich bin Kuromu! Sammle Insekten, trainiere sie und erlebe mit mir Abenteuer!','Lerne die Lieblingshand deiner Karten und nutze sie im Kampf.','Kampf','Gacha','Karten']
};
const keys=['role','name','invite','greeting','tip','battle','gacha','cards'];
const routes={battle:'#mvBattleNav',gacha:'nav [data-tab="gacha"]',cards:'nav [data-tab="collection"]'};
function mount(){
 const guide=document.getElementById('mvKuromuGuide');
 if(!guide||guide.dataset.bound==='true'||document.body?.dataset.gameMode!=='gacha-battle')return;
 guide.dataset.bound='true';
 const controls=document.createElement('div');controls.className='mvKuromuVoiceControls';
 const toggle=document.createElement('button');toggle.type='button';toggle.id='mvKuromuVoiceToggle';
 const preview=document.createElement('button');preview.type='button';preview.id='mvKuromuVoicePreview';
 const credit=document.createElement('small');credit.className='mvKuromuVoiceCredit';
 const author=document.createElement('span');author.textContent='Synthetic voice: Kokoro-82M v1.0 / jf_alpha (hexgrad, tempo adjusted). ';
 const license=document.createElement('a');license.href='https://huggingface.co/hexgrad/Kokoro-82M';license.textContent='Apache-2.0';license.target='_blank';license.rel='noopener noreferrer';credit.append(author,license);
 controls.append(toggle,preview,credit);guide.querySelector('.mvKuromuBody')?.append(controls);
 toggle.addEventListener('click',()=>{const voice=window.mushiverseKuromuVoice;if(!voice)return;voice.setEnabled(!voice.enabled());render()});
 preview.addEventListener('click',()=>window.mushiverseKuromuVoice?.play('battle_start','home'));
 guide.addEventListener('toggle',()=>{if(!guide.open)window.mushiverseKuromuVoice?.stop('home')});
 document.addEventListener('mushiverse:kuromu-voice-settings',()=>render());
 function render(){
  const locale=window.globalPreferredLanguage?.()||document.documentElement.lang||'ja';
  const lang=Object.hasOwn(COPIES,locale)?locale:'en';guide.lang=lang;
  const isJa=lang==='ja',on=window.mushiverseKuromuVoice?.enabled()!==false;
  toggle.textContent=isJa?'クロムのボイス '+(on?'ON':'OFF'):'Kuromu voice '+(on?'ON':'OFF');toggle.setAttribute('aria-pressed',String(on));
  preview.textContent=isJa?'ボイス試聴':'Preview voice';preview.disabled=!on;
  const values=COPIES[lang];
  keys.forEach((key,index)=>{const el=guide.querySelector('[data-kuromu-copy="'+key+'"]');if(el)el.textContent=values[index];});
 }
 for(const button of guide.querySelectorAll('[data-kuromu-go]')){
  button.addEventListener('click',()=>{
   if(document.body.dataset.screen!=='profile')return;
   const target=document.querySelector(routes[button.dataset.kuromuGo]);
   if(target&&!target.disabled){guide.open=false;target.click();}
  });
 }
 document.addEventListener('mushiverse:language-changed',render);render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function invite(navigator, kids=false){
  const window={user:{id:'private-id'}};
  const node=tag=>({tag,children:[],append(e){this.children.push(e)},replaceChildren(...els){this.children=els},
    addEventListener(name,fn){this[name]=fn},setAttribute(name,value){this[name]=value},focus(){this.focused=true},select(){this.selected=true}});
  const document={createElement:node,body:{classList:{contains:name=>kids&&name==='mv128Kids'}}};
  runInNewContext(readFileSync('www/js/app-invite.js','utf8'),{
    window,document,navigator,
    location:{href:'capacitor://localhost/index.html?ref=private-ref&post=secret#fragment'}
  });
  const mount=node('section');
  return {render:(locale='ja',native=true)=>window.mushiverseAppInvite.render(mount,locale,native),mount};
}

test('invite shares only public links on explicit tap and never includes user or URL data',async()=>{
  const sent=[];
  const {render,mount}=invite({share:async payload=>sent.push(payload)});
  render();
  const original=mount.children[0];
  render();
  assert.equal(mount.children[0],original);
  assert.equal(sent.length,0);
  const destination=mount.children[3];
  assert.equal(destination.value,'web');
  const staleButton=mount.children[6].children[0];
  await staleButton.click();
  destination.value='ios';destination.change();
  await mount.children[6].children[0].click();
  render('en',false);
  assert.equal(mount.children[3].value,'ios');
  await staleButton.click();
  mount.children[3].value='https://invalid.test/?private=secret';
  mount.children[3].change();
  assert.equal(mount.children[3].value,'web');
  await mount.children[6].children[0].click();
  assert.deepEqual(JSON.parse(JSON.stringify(sent)),[
    {title:'MUSHIVERSE',url:'https://zeazzi244-jpg.github.io/mushiverse/start.html'},
    {title:'MUSHIVERSE',url:'https://apps.apple.com/jp/app/%E3%83%A0%E3%82%B7%E3%83%90%E3%83%BC%E3%82%B9/id6826061606'},
    {title:'MUSHIVERSE',url:'https://zeazzi244-jpg.github.io/mushiverse/start.html'},
  ]);
  const html=readFileSync('www/index.html','utf8');
  assert.match(html,/script src="js\/app-invite\.js"/);
  assert.match(html,/mushiverseAppInvite\?\.render\(\$\('referralHub'\),globalPreferredLanguage\(\),NATIVE_SHELL\)/);
  assert.doesNotMatch(html,/function referralCode|mushiverse-referral-v1|searchParams\.set\('ref'/);
});

test('native share cancellation is quiet and manual copy works without clipboard permission',async()=>{
  const {render,mount}=invite({share:async()=>{throw {name:'AbortError'}}});
  render('en',true);
  const [,,,,label,field,actions,status]=mount.children;
  assert.equal(label.htmlFor,field.id);
  assert.equal(field.readOnly,true);
  assert.equal(status.role,'status');
  await actions.children[0].click();
  assert.equal(status.textContent,'');
  await actions.children[1].click();
  assert.match(status.textContent,/Copy failed/);
  assert.equal(field.focused,true);
  assert.equal(field.selected,true);
});

test('kids mode cannot share or copy; other users copy the same fixed invite URL',async()=>{
  let writes=0;
  const navigator={clipboard:{writeText:async url=>{assert.equal(url,'https://zeazzi244-jpg.github.io/mushiverse/start.html');writes++}}};
  for(const kids of [true,false]){
    const {mount,render}=invite(navigator,kids);
    for(const lang of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
      render(lang,false);
      assert.equal(mount.lang,lang);
      assert.ok(mount.children[0].textContent);
      assert.match(mount.children[3].children[1].textContent,/App Store/);
      assert.equal(mount.children[6].children.length,1);
    }
    await mount.children[6].children[0].click();
    assert.equal(writes,kids?0:1);
  }
});

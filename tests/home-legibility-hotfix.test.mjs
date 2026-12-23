import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../css/home-legibility-hotfix.css',import.meta.url),'utf8');
const link='<link rel="stylesheet" href="css/home-legibility-hotfix.css">';
test('home cascade loads after legacy inline rules and keeps existing wallet and nav elements',()=>{
 assert.equal(html.split(link).length,2);
 assert.ok(html.lastIndexOf(link)>html.lastIndexOf('</style>'));
 for(const id of ['mv116Hud','mv116Coins','mv116GoGacha','mvBattleNav'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/viewport-fit=cover/);
});
test('flow HUD and one shared safe-area offset keep all tabs clear',()=>{
 assert.match(css,/#mv116Hud\s*\{\s*position:relative!important;top:auto!important/);
 assert.match(css,/padding-top:var\(--safe-top,env\(safe-area-inset-top,0px\)\)!important/);
 assert.match(css,/padding-bottom:calc\(78px \+ var\(--safe-bottom/);
 assert.match(css,/flex-wrap:wrap!important/);
 assert.match(css,/:not\(\[data-screen="profile"\]\) #mv116Hud :is\(\.mv116HudAvatar,\.mv116HudIdentity,\.mv116HudBottom\)\{display:none!important\}/);
 assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important/);
});
test('dark readable home surfaces and compact profile, no permanently expanded settings',()=>{
 assert.match(css,/background:#08150f!important/);assert.match(css,/background:#14251d!important/);assert.match(css,/color:#f4faf5!important/);
 assert.match(css,/#mv86Cover\{[^}]*min-height:0!important/);
 assert.match(css,/#profile:not\(\.mv86Expanded\)>:is\(#mv128Settings[^}]+display:none!important;visibility:hidden!important/);
 assert.doesNotMatch(html,/#profile:not\(\.mv86Expanded\)>#mv128Settings\{display:block!important/);
});
test('coin counter remains accessible and no wallet changes are in presentation stylesheet',()=>{
 assert.match(css,/\.mv116HudCoin/);assert.match(css,/max-width:100%!important/);
 assert.doesNotMatch(css,/localStorage|fetch\(|coin_balance|wallet_update|purchase/);
});
test('home progress remains visible without a duplicate Gacha shortcut',()=>{
 assert.match(css,/\[data-screen="profile"\]\[data-game-mode="gacha-battle"\] #mv116Hud \.mv116HudAction\{display:none!important\}/);
 assert.match(css,/\.mv116HudBottom\{grid-template-columns:minmax\(0,1fr\)!important/);
});

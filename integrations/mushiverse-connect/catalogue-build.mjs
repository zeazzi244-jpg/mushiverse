import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const window={};
for(const kind of ['classic','original','archived']){
  const url=new URL('../../js/gacha-'+kind+'-cards.js',import.meta.url);
  runInNewContext(readFileSync(url,'utf8'),{window,URL,document:{baseURI:'https://local.invalid/'}},{timeout:1000});
}
const roster=[...window.mushiverseClassicCards,...window.mushiverseOriginalCards,...window.mushiverseArchivedCards]
  .map(({id,name,rarity})=>({id,name,rarity}));
assert.equal(roster.length,400);
for(const field of ['id','name'])assert.equal(new Set(roster.map(c=>c[field])).size,400);
assert(roster.every(c=>c.name && c.id && ['N','R','SR','SSR'].includes(c.rarity)));
const out=new URL('./catalogue.mjs',import.meta.url);
const code='// Generated from the app roster by catalogue-build.mjs\nexport default '+JSON.stringify(roster)+';\n';
if(process.argv.includes('--check'))assert.equal(readFileSync(out,'utf8'),code);
else writeFileSync(out,code);

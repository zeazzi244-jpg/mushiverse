import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import {privateDuel} from '../supabase/functions/online-private-duel/controller.mjs';
import {createSoloBattle} from '../js/solo-battle.mjs';

test('400 ordinary battle IDs resolve to distinct illustrated catalogue entries', async () => {
  const window = {};
  const context = { window, URL, document: { baseURI: 'https://fixture.invalid/js/' } };
  for (const kind of ['classic', 'original', 'archived']) {
    runInNewContext(readFileSync(new URL('../js/gacha-' + kind + '-cards.js', import.meta.url), 'utf8'), context);
  }
  const ids = new Set();
  for (let n = 1; n <= 400; n++) {
    const card = window.mushiverseClassicCard('mv-classic-' + String(n).padStart(3, '0'));
    assert.ok(card.name && (card.photo || card.image));
    assert.ok(['N', 'R', 'SR', 'SSR'].includes(card.rarity));
    ids.add(card.id);
    const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
    const match='00000000-0000-4000-8000-000000000003';
    const proof={card_id:n,copies:1,rarity:card.rarity};
    const state=await privateDuel(async ()=>({ok:true,server_now:new Date().toISOString(),
      match:{id:match,a,b,status:'ready',a_card:proof,b_card:proof,attempt_no:1},
      ready_check:{a_ready:false,b_ready:false,starts_at:null}}),a,{action:'status',match},{readyHandshake:true,extendedRoster:true});
    const canonical={name:card.name,rarity:card.rarity,baseRarity:card.rarity,copies:1};
    assert.deepEqual(state.match?.own,createSoloBattle(canonical,canonical).player[0],card.id);
  }
  assert.equal(ids.size, 400);
  assert.equal(window.mushiverseClassicCard('mv-classic-401'), undefined);
});

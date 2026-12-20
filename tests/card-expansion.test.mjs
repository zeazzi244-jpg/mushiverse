import test from "node:test";
import assert from "node:assert/strict";
import { EXPANSION_CARDS,statsForExistingCard,strengthOf } from "../src/battle/card-expansion.mjs";
test("40 unique fictional cards with valid combat stats",()=>{assert.equal(EXPANSION_CARDS.length,40);assert.equal(new Set(EXPANSION_CARDS.map(c=>c.id)).size,40);assert.equal(new Set(EXPANSION_CARDS.map(c=>c.name)).size,40);for(const c of EXPANSION_CARDS)assert.ok(strengthOf(c)>0);});
test("existing cards keep their identity, stats and rarity",()=>{const card={id:"legacy-1",rarity:"SSR",attack:70,ownerId:"test-owner"};const x=statsForExistingCard(card);assert.equal(x.attack,70);assert.equal(x.ownerId,"test-owner");assert.equal(x.rarity,"SSR");assert.equal(statsForExistingCard(card).strength,x.strength);assert.equal(card.defense,undefined);});
test("LR is not duplicated in expansion",()=>assert.equal(EXPANSION_CARDS.filter(c=>c.rarity==="LR").length,0));

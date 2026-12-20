import { statsForExistingCard } from "./card-expansion.mjs";
const esc = v => String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// UI-only adapter: render any legacy or expansion card without writing to the database.
export function cardStrengthMarkup(card) {
  const c=statsForExistingCard(card);
  const rarity=["N","SR","SSR","LR"].includes(c.rarity)?c.rarity:"N";
  return `<section class="mv-strength-card mv-strength-${rarity.toLowerCase()}" aria-label="${esc(c.name??"昆虫カード")} つよさ ${c.strength}"><div class="mv-strength-heading"><strong>${esc(c.name??"昆虫カード")}</strong><span>${rarity}</span></div><div class="mv-strength-score"><small>つよさ</small><b>${c.strength}</b></div><dl class="mv-strength-stats"><div><dt>HP</dt><dd>${Math.round(c.maxHp)}</dd></div><div><dt>こうげき</dt><dd>${Math.round(c.attack)}</dd></div><div><dt>ぼうぎょ</dt><dd>${Math.round(c.defense)}</dd></div><div><dt>すばやさ</dt><dd>${Math.round(c.speed)}</dd></div></dl></section>`;
}
export function decorateCardList(cards) {
  if (!Array.isArray(cards)) throw new TypeError("cards must be an array");
  return cards.map(card=>({...card, strength:statsForExistingCard(card).strength}));
}

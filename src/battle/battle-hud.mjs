// Framework-independent battle HUD, safe to mount inside the battle screen.
import { CHOICES, TURN_SECONDS, hpDisplay, remainingSeconds } from "./three-card-battle.mjs";
const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const label = { rock:"グー", scissors:"チョキ", paper:"パー" };
export function battleHudMarkup(state, now = Date.now()) {
  const side = (key, activeKey) => {
    const card = state[key][state[activeKey]], hp = hpDisplay(card);
    return `<section class="mv-fighter mv-${key}" aria-label="${key === "player" ? "自分" : "相手"}"><strong>${esc(card.name ?? "昆虫")}</strong><div class="mv-hp-track" role="progressbar" aria-valuemin="0" aria-valuemax="${hp.max}" aria-valuenow="${hp.current}"><div class="mv-hp-fill mv-hp-${hp.color}" style="width:${Math.round(hp.ratio * 100)}%"></div></div><span>${hp.current} / ${hp.max} HP</span></section>`;
  };
  const damage = state.events.filter(e => e.type === "damage").map(e => `<output class="mv-damage" aria-live="polite">-${e.amount} DAMAGE</output>`).join("");
  return `<div class="mv-battle-hud"><header class="mv-battle-top">${side("player","playerActive")}${side("enemy","enemyActive")}</header><div class="mv-battle-center">${damage}<div class="mv-countdown" aria-live="off">${remainingSeconds(state,now)}</div></div><footer class="mv-battle-controls" aria-label="じゃんけん選択">${CHOICES.map(c => `<button type="button" data-mv-choice="${c}" ${state.phase !== "choose" ? "disabled" : ""}>${label[c]}</button>`).join("")}</footer></div>`;
}
export function mountBattleHud(root, state, onChoice, now = Date.now()) {
  if (!root || typeof root.innerHTML !== "string") throw new Error("A mount element is required");
  root.innerHTML = battleHudMarkup(state, now);
  root.querySelectorAll("[data-mv-choice]").forEach(button => button.addEventListener("click", () => {
    if (state.phase === "choose") onChoice(button.dataset.mvChoice);
  }));
}
export { TURN_SECONDS };

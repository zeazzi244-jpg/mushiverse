/* MUSHIVERSE original duel motion. Visual only: never decides damage or changes wallets. */
(() => {
  'use strict';
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function animateStrike(attacker, defender, options = {}) {
    if (!attacker || !defender) return false;
    const { damage = 0, special = false, onImpact } = options;
    const duration = reduced() ? 0 : special ? 550 : 330;
    attacker.classList.add('mv-motion-attacking');
    defender.classList.add('mv-motion-defending');
    try {
      if (duration && typeof attacker.animate === 'function') {
        const sign = options.direction === 'left' ? -1 : 1;
        const move = attacker.animate([
          { transform: 'translateX(0) scale(1)' },
          { transform: 'translateX(' + (sign * 46) + 'px) scale(1.1)', offset: 0.55 },
          { transform: 'translateX(0) scale(1)' }
        ], { duration, easing: 'ease-in-out' });
        await wait(Math.round(duration * 0.55));
        if (typeof onImpact === 'function') onImpact();
        const hit = defender.animate([
          { transform: 'translateX(0)', filter: 'brightness(1)' },
          { transform: 'translateX(' + (sign * 13) + 'px)', filter: 'brightness(2.2)' },
          { transform: 'translateX(0)', filter: 'brightness(1)' }
        ], { duration: 220, easing: 'ease-out' });
        if (Number.isFinite(damage) && damage > 0) {
          const number = document.createElement('span');
          number.className = 'mv-motion-damage';
          number.textContent = '-' + Math.floor(damage);
          number.setAttribute('aria-label', 'Damage ' + Math.floor(damage));
          defender.append(number);
          setTimeout(() => number.remove(), 850);
        }
        await Promise.allSettled([move.finished, hit.finished]);
      } else if (typeof onImpact === 'function') {
        onImpact();
      }
      return true;
    } finally {
      attacker.classList.remove('mv-motion-attacking');
      defender.classList.remove('mv-motion-defending');
    }
  }
  window.MUSHIVERSEBattleMotion = Object.freeze({ animateStrike, reduced });
})();

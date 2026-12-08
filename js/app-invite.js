(() => {
  'use strict';

  // The only possible invite links. They never contain account, post, location,
  // campaign or locally persisted data. The player chooses whether to send one.
  const targets = Object.freeze({
    ios: 'https://apps.apple.com/jp/app/%E3%83%A0%E3%82%B7%E3%83%90%E3%83%BC%E3%82%B9/id6826061606',
    web: 'https://zeazzi244-jpg.github.io/mushiverse/start.html'
  });
  const strings = {
    ja: ['友だちにムシバースを紹介', '個人情報を含まないリンクです。紹介による報酬はありません。', '招待リンク', 'リンクを共有', 'リンクをコピー', 'コピーしました。', 'コピーできません。表示されたリンクを選んでコピーしてください。', '共有できません。リンクをコピーして送れます。'],
    en: ['Invite a friend to MUSHIVERSE', 'This link has no personal details. There are no referral rewards.', 'Invite link', 'Share link', 'Copy link', 'Link copied.', 'Copy failed. Select and copy the link shown here.', 'Sharing failed. You can copy the link to send it.'],
    ko: ['친구에게 MUSHIVERSE 소개하기', '개인정보가 담기지 않은 링크입니다. 소개 보상은 없습니다.', '초대 링크', '링크 공유', '링크 복사', '복사했습니다.', '복사하지 못했습니다. 표시된 링크를 선택해 복사하세요.', '공유하지 못했습니다. 링크를 복사해 보낼 수 있어요.'],
    'zh-Hans': ['邀请朋友了解 MUSHIVERSE', '链接不含个人信息，也没有邀请奖励。', '邀请链接', '分享链接', '复制链接', '已复制。', '无法复制，请选择并复制显示的链接。', '无法分享，你仍可以复制链接发送。'],
    'zh-Hant': ['邀請朋友認識 MUSHIVERSE', '連結不含個人資訊，也沒有邀請獎勵。', '邀請連結', '分享連結', '複製連結', '已複製。', '無法複製，請選取並複製顯示的連結。', '無法分享，你仍可以複製連結傳送。'],
    es: ['Invita a un amigo a MUSHIVERSE', 'El enlace no incluye datos personales y no da recompensas.', 'Enlace de invitación', 'Compartir enlace', 'Copiar enlace', 'Enlace copiado.', 'No se pudo copiar. Selecciona y copia el enlace que se muestra.', 'No se pudo compartir. Puedes copiar el enlace para enviarlo.'],
    fr: ['Invite un ami sur MUSHIVERSE', 'Ce lien ne contient aucune donnée personnelle et ne donne aucune récompense.', 'Lien d’invitation', 'Partager le lien', 'Copier le lien', 'Lien copié.', 'Copie impossible. Sélectionne puis copie le lien affiché.', 'Partage impossible. Tu peux copier le lien pour l’envoyer.'],
    de: ['Lade Freunde zu MUSHIVERSE ein', 'Der Link enthält keine persönlichen Daten. Für Einladungen gibt es keine Belohnung.', 'Einladungslink', 'Link teilen', 'Link kopieren', 'Link kopiert.', 'Kopieren fehlgeschlagen. Wähle den angezeigten Link aus und kopiere ihn.', 'Teilen fehlgeschlagen. Du kannst den Link kopieren und versenden.']
  };

  const current = new WeakMap();
  function render(mount, preference, native) {
    if (!mount) return;
    const lang = Object.hasOwn(strings, preference) ? preference : 'en';
    const url = native ? targets.ios : targets.web;
    const signature = lang + url;
    if (current.get(mount) === signature) return;
    current.set(mount, signature);
    const [title, note, field, share, copy, copied, copyFailed, shareFailed] = strings[lang];

    const heading = document.createElement('h2');
    heading.textContent = title;
    const description = document.createElement('p');
    description.textContent = note;
    const label = document.createElement('label');
    label.htmlFor = 'mvAppInviteLink';
    label.textContent = field;
    const link = document.createElement('input');
    link.id = 'mvAppInviteLink';
    link.type = 'url';
    link.readOnly = true;
    link.value = url;

    const actions = document.createElement('div');
    actions.className = 'mvAppInviteActions';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    let sending = false;
    function button(text, handler) {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'btn outline';
      control.textContent = text;
      control.addEventListener('click', async () => {
        if (sending || document.body.classList.contains('mv128Kids')) return;
        sending = true;
        status.textContent = '';
        try { await handler(); } finally { sending = false; }
      });
      actions.append(control);
    }
    if (typeof navigator.share === 'function') {
      button(share, async () => {
        try { await navigator.share({title: 'MUSHIVERSE', url}); }
        catch (error) { if (error?.name !== 'AbortError') status.textContent = shareFailed; }
      });
    }
    button(copy, async () => {
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = copied;
      } catch {
        status.textContent = copyFailed;
        link.focus();
        try { link.select(); } catch {}
      }
    });
    mount.lang = lang;
    mount.replaceChildren(heading, description, label, link, actions, status);
  }
  window.mushiverseAppInvite = Object.freeze({render});
})();

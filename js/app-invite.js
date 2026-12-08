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

  const destinationCopy = {
    ja: ['相手が使う版','Web版（ブラウザー）','iPhone版（日本のApp Store）'],
    en: ['Which version will your friend use?','Web version (browser)','iPhone version (Japan App Store)'],
    ko: ['친구가 사용할 버전','웹 버전 (브라우저)','iPhone 버전 (일본 App Store)'],
    'zh-Hans': ['对方使用的版本','网页版（浏览器）','iPhone 版（日本 App Store）'],
    'zh-Hant': ['對方使用的版本','網頁版（瀏覽器）','iPhone 版（日本 App Store）'],
    es: ['¿Qué versión usará tu amigo?','Versión web (navegador)','Versión para iPhone (App Store de Japón)'],
    fr: ['Quelle version utilisera votre ami ?','Version web (navigateur)','Version iPhone (App Store japonais)'],
    de: ['Welche Version wird dein Freund nutzen?','Webversion (Browser)','iPhone-Version (japanischer App Store)']
  };
  const current = new WeakMap();
  function render(mount, preference) {
    if (!mount) return;
    const lang = Object.hasOwn(strings, preference) ? preference : 'en';
    const previous=current.get(mount);
    if(previous?.lang===lang)return;
    // The sender's platform doesn't tell us the recipient's device or storefront.
    const state={lang,target:previous?.target??'web'};
    current.set(mount,state);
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
    link.value = targets[state.target];

    const [question,web,ios]=destinationCopy[lang];
    const destinationLabel=document.createElement('label');
    destinationLabel.htmlFor='mvAppInviteDestination';
    destinationLabel.textContent=question;
    const destination=document.createElement('select');
    destination.id=destinationLabel.htmlFor;
    for(const [key,text] of [['web',web],['ios',ios]]){
      const choice=document.createElement('option');
      choice.value=key;choice.textContent=text;destination.append(choice);
    }
    destination.value=state.target;

    const actions = document.createElement('div');
    actions.className = 'mvAppInviteActions';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    let sending = false;
    const active=()=>current.get(mount)===state&&!document.body.classList.contains('mv128Kids');
    destination.addEventListener('change',()=>{
      if(!active())return;
      state.target=Object.hasOwn(targets,destination.value)?destination.value:'web';
      destination.value=state.target;
      link.value=targets[state.target];
      status.textContent='';
    });
    function button(text, handler) {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'btn outline';
      control.textContent = text;
      control.addEventListener('click', async () => {
        if (sending || !active()) return;
        sending = true;
        status.textContent = '';
        try { await handler(targets[state.target]); } finally { sending = false; }
      });
      actions.append(control);
    }
    if (typeof navigator.share === 'function') {
      button(share, async url => {
        try { await navigator.share({title: 'MUSHIVERSE', url}); }
        catch (error) { if (active() && link.value===url && error?.name !== 'AbortError') status.textContent = shareFailed; }
      });
    }
    button(copy, async url => {
      try {
        await navigator.clipboard.writeText(url);
        if (active() && link.value===url) status.textContent = copied;
      } catch {
        if (!active() || link.value!==url) return;
        status.textContent = copyFailed;
        link.focus();
        try { link.select(); } catch {}
      }
    });
    mount.lang = lang;
    mount.replaceChildren(heading, description, destinationLabel, destination, label, link, actions, status);
  }
  window.mushiverseAppInvite = Object.freeze({render});
})();

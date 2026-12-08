(() => {
  'use strict';

  const fields = ['language','title','intro','play','first','cards','field','privacy','photo','angles',
    'safety','care','rarity','iphone','install','invite','share','copied','failed'];
  const translations = {
    ja: [
      '言語','はじめてのムシバース','架空の昆虫カードを集めよう。外で見つけた本物の昆虫も記録できます。','ブラウザーで遊ぶ',
      '最初にできること','「ガチャ」で架空の昆虫カードを集め、「図鑑」でコレクションを見よう。','外で出会った昆虫は、触らずに撮影して記録しよう。','記録を共有する前に、写真と位置情報を確認しよう。',
      '撮影のコツ','上・横・正面など違う角度から撮ると見分けやすくなります。AI判定は間違うこともあるので、図鑑でも確認しましょう。',
      '安全に観察','危険な虫には触れず、私有地に入らず、生息地を傷つけないように。希少な虫の正確な発見場所は公開しないでください。','レア度と保全状況を見る',
      'iPhoneのホーム画面に追加','Safariの共有メニューから「ホーム画面に追加」を選べます。追加されるのはWeb版で、App Store版ではありません。','友だちに紹介','リンクを共有','リンクをコピーしました。','共有できませんでした。リンクをコピーできます：'
    ],
    en: [
      'Language','Welcome to MUSHIVERSE','Collect fictional insect cards and log real insects you find outdoors.','Play in your browser',
      'What to try first','Collect fictional insect cards in Gacha and find them in your collection.','Photograph insects you find outdoors without handling them.','Check your photos and location details before you share a record.',
      'Photo tips','Take photos from different angles to make identification easier. AI can get it wrong, so check your field guide too.',
      'Observe safely','Leave dangerous insects alone, stay off private property and protect habitats. Don’t publish exact locations of rare insects.','See rarity and conservation status',
      'Add to your iPhone Home Screen','In Safari, open the Share menu and choose Add to Home Screen. This adds the web version, not the App Store app.','Invite a friend','Share link','Link copied.','Couldn’t share. You can copy this link:'
    ],
    ko: [
      '언어','MUSHIVERSE에 오신 것을 환영합니다','상상 속 곤충 카드를 모으고 야외에서 발견한 실제 곤충도 기록하세요.','브라우저에서 플레이',
      '먼저 해 볼 것','뽑기에서 상상 속 곤충 카드를 모으고 도감에서 확인하세요.','야외에서 만난 곤충은 만지지 말고 사진으로 기록하세요.','기록을 공유하기 전에 사진과 위치 정보를 확인하세요.',
      '사진 촬영 팁','다양한 각도에서 찍으면 곤충을 구별하기 쉬워요. AI가 틀릴 수 있으니 도감도 확인하세요.',
      '안전하게 관찰하기','위험한 곤충은 만지지 말고, 사유지에 들어가거나 서식지를 훼손하지 마세요. 희귀 곤충의 정확한 발견 위치는 공개하지 마세요.','희귀도와 보전 상태 보기',
      'iPhone 홈 화면에 추가','Safari의 공유 메뉴에서 홈 화면에 추가를 선택하세요. App Store 앱이 아닌 웹 버전이 추가됩니다.','친구에게 소개','링크 공유','링크를 복사했습니다.','공유할 수 없습니다. 이 링크를 복사할 수 있어요:'
    ],
    'zh-Hans': [
      '语言','欢迎来到 MUSHIVERSE','收集虚构昆虫卡片，也能记录在户外发现的真实昆虫。','在浏览器中游玩',
      '从这里开始','通过抽卡收集虚构昆虫卡片，在图鉴中查看收藏。','在户外看到昆虫时，请拍照记录，不要触碰。','分享记录前，请先检查照片和位置信息。',
      '拍摄技巧','从不同角度拍摄更容易辨认。AI 有时会认错，请同时参考图鉴。',
      '安全观察','不要触碰危险昆虫、进入私人领地或破坏栖息地。请勿公开稀有昆虫的确切发现地点。','查看稀有度与保护状况',
      '添加到 iPhone 主屏幕','在 Safari 的共享菜单中选择“添加到主屏幕”。添加的是网页版，而非 App Store 应用。','邀请好友','分享链接','链接已复制。','无法分享。你可以复制此链接：'
    ],
    'zh-Hant': [
      '語言','歡迎來到 MUSHIVERSE','收集虛構昆蟲卡片，也能記錄在戶外發現的真實昆蟲。','在瀏覽器中遊玩',
      '從這裡開始','透過抽卡收集虛構昆蟲卡片，在圖鑑中查看收藏。','在戶外看到昆蟲時，請拍照記錄，不要碰觸。','分享紀錄前，請先檢查照片和位置資訊。',
      '拍攝技巧','從不同角度拍攝更容易辨認。AI 有時會認錯，請同時參考圖鑑。',
      '安全觀察','不要碰觸危險昆蟲、進入私人土地或破壞棲地。請勿公開稀有昆蟲的確切發現地點。','查看稀有度與保育狀態',
      '加入 iPhone 主畫面','在 Safari 的分享選單中選擇「加入主畫面」。加入的是網頁版，而非 App Store App。','邀請好友','分享連結','連結已複製。','無法分享。你可以複製這個連結：'
    ],
    es: [
      'Idioma','Te damos la bienvenida a MUSHIVERSE','Colecciona cartas de insectos imaginarios y registra los insectos reales que encuentres al aire libre.','Jugar en el navegador',
      'Por dónde empezar','Consigue cartas de insectos imaginarios en la sección Gacha y búscalas en tu colección.','Fotografía los insectos que encuentres sin tocarlos.','Revisa las fotos y los datos de ubicación antes de compartir un registro.',
      'Consejos para las fotos','Haz fotos desde distintos ángulos para facilitar la identificación. La IA puede equivocarse: consulta también tu guía de campo.',
      'Observa con cuidado','No toques insectos peligrosos, no entres en propiedades privadas y respeta los hábitats. No publiques la ubicación exacta de insectos raros.','Ver rareza y estado de conservación',
      'Añadir a la pantalla de inicio del iPhone','En el menú Compartir de Safari, elige «Añadir a pantalla de inicio». Se añade la versión web, no la app de App Store.','Invita a alguien','Compartir enlace','Enlace copiado.','No se pudo compartir. Puedes copiar este enlace:'
    ],
    fr: [
      'Langue','Bienvenue dans MUSHIVERSE','Collectionne des cartes d’insectes imaginaires et note les vrais insectes que tu observes dehors.','Jouer dans le navigateur',
      'Par où commencer','Collectionne des cartes d’insectes imaginaires dans le gacha et retrouve-les dans ta collection.','Photographie les insectes que tu rencontres sans les toucher.','Vérifie les photos et les données de localisation avant de partager une observation.',
      'Conseils photo','Photographie l’insecte sous plusieurs angles pour mieux l’identifier. L’IA peut se tromper : consulte aussi ton guide.',
      'Observer en toute sécurité','Ne touche pas aux insectes dangereux, évite les propriétés privées et protège les habitats. Ne publie pas l’emplacement précis des insectes rares.','Voir la rareté et le statut de conservation',
      'Ajouter à l’écran d’accueil de l’iPhone','Dans le menu de partage de Safari, choisis « Sur l’écran d’accueil ». Tu ajoutes la version web, pas l’app de l’App Store.','Inviter un ami','Partager le lien','Lien copié.','Impossible de partager. Tu peux copier ce lien :'
    ],
    de: [
      'Sprache','Willkommen bei MUSHIVERSE','Sammle Karten mit erfundenen Insekten und dokumentiere echte Insekten, die du draußen entdeckst.','Im Browser spielen',
      'So fängst du an','Sammle im Gacha Karten mit erfundenen Insekten und sieh sie dir in deiner Sammlung an.','Fotografiere die Insekten, die du draußen findest, ohne sie anzufassen.','Prüfe deine Fotos und Standortdaten, bevor du eine Beobachtung teilst.',
      'Fototipps','Fotos aus mehreren Blickwinkeln erleichtern die Bestimmung. Die KI kann sich irren. Schau auch im Bestimmungsbuch nach.',
      'Sicher beobachten','Fasse keine gefährlichen Insekten an, betrete kein Privatgelände und schone die Lebensräume. Veröffentliche keine genauen Fundorte seltener Insekten.','Seltenheit und Schutzstatus ansehen',
      'Zum iPhone-Home-Bildschirm hinzufügen','Öffne in Safari das Teilen-Menü und wähle „Zum Home-Bildschirm“. Damit fügst du die Webversion hinzu, nicht die App aus dem App Store.','Freunde einladen','Link teilen','Link kopiert.','Teilen fehlgeschlagen. Du kannst diesen Link kopieren:'
    ]
  };

  function recognize(raw) {
    const [language, ...subtags] = String(raw ?? '').toLowerCase().split('-');
    if (language === 'zh') {
      if (subtags.includes('hant')) return 'zh-Hant';
      if (subtags.includes('hans')) return 'zh-Hans';
      return subtags.some(tag => ['tw','hk','mo'].includes(tag)) ? 'zh-Hant' : 'zh-Hans';
    }
    return Object.hasOwn(translations,language) ? language : null;
  }

  const picker = document.getElementById('language');
  const message = document.getElementById('msg');
  const share = document.getElementById('share');
  const labels = document.querySelectorAll('[data-copy]');
  let copy;
  let sharing = false;

  function setLanguage(lang) {
    copy = Object.fromEntries(fields.map((key,index) => [key,translations[lang][index]]));
    document.documentElement.lang = lang;
    document.title = copy.title;
    picker.value = lang;
    for (const element of labels) element.textContent = copy[element.dataset.copy];
    message.replaceChildren();
  }

  setLanguage([...(navigator.languages ?? []),navigator.language].map(recognize).find(Boolean) ?? 'ja');
  picker.addEventListener('change',() => setLanguage(recognize(picker.value) ?? 'ja'));
  document.getElementById('locale').hidden = false;
  document.getElementById('share-section').hidden = false;

  share.addEventListener('click',async () => {
    if (sharing) return;
    sharing = true;
    message.replaceChildren();
    const url = new URL('./start.html',location.href).href;
    try {
      if (typeof navigator.share === 'function') await navigator.share({title:'MUSHIVERSE',url});
      else {
        await navigator.clipboard.writeText(url);
        message.textContent = copy.copied;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      const link = document.createElement('a');
      link.href = url;
      link.textContent = url;
      message.append(copy.failed,' ',link);
    } finally {
      sharing = false;
    }
  });
})();

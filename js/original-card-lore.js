/* Original-card lore reads existing fictional catalogue copy, never ownership or draw state. */
(() => {
  'use strict';
  const languages = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const copy = [
    ['架空昆虫の生態','生息地','特徴','観察メモ','生態の説明は日本語の原文です。'],
    ['Fictional insect lore','Habitat','Features','Field note','The lore text is shown in its original Japanese.'],
    ['가상 곤충 생태','서식지','특징','관찰 메모','설명은 일본어 원문으로 표시됩니다.'],
    ['虚构昆虫设定','栖息地','特征','观察笔记','生态描述保留日语原文。'],
    ['虛構昆蟲設定','棲息地','特徵','觀察筆記','生態描述保留日語原文。'],
    ['Ecología de un insecto ficticio','Hábitat','Rasgos','Nota de campo','La descripción se muestra en japonés, su idioma original.'],
    ['Écologie d’un insecte fictif','Habitat','Caractéristiques','Note de terrain','La description est affichée dans le japonais d’origine.'],
    ['Lebensweise des Fantasieinsekts','Lebensraum','Merkmale','Feldnotiz','Die Beschreibung wird im japanischen Original angezeigt.']
  ];
  // Translate canonical fictional habitat labels without inventing natural-history records.
  const habitats = new Map([
    ['苔の谷',['Moss Valley','이끼 골짜기','苔藓谷','苔蘚谷','Valle del Musgo','Vallée des mousses','Moostal']],
    ['朝露の原',['Morning Dew Meadow','아침 이슬 들판','晨露原野','晨露原野','Pradera del Rocío','Prairie de la rosée','Morgentauwiese']],
    ['赤土の林道',['Red Earth Trail','붉은 흙 숲길','红土林道','紅土林道','Sendero de Tierra Roja','Sentier de terre rouge','Roterdpfad']],
    ['霜の高原',['Frost Plateau','서리 고원','霜冻高原','霜凍高原','Meseta de la Escarcha','Plateau du givre','Frosthochland']],
    ['木苺の茂み',['Bramble Thicket','산딸기 덤불','山莓灌丛','山莓灌叢','Matorral de Frambuesas','Fourré de framboisiers','Himbeerdickicht']],
    ['潮風の湿原',['Sea Breeze Marsh','바닷바람 습지','海风湿地','海風濕地','Humedal de la Brisa Marina','Marais des brises marines','Seewindmoor']],
    ['羊歯の小径',['Fern Path','고사리 오솔길','蕨叶小径','蕨葉小徑','Senda de los Helechos','Sentier des fougères','Farnpfad']],
    ['花蜜の丘',['Nectar Hill','꽃꿀 언덕','花蜜丘陵','花蜜丘陵','Colina del Néctar','Colline du nectar','Nektarhügel']],
    ['霧の森',['Mistwood','안개 숲','迷雾森林','迷霧森林','Bosque de la Niebla','Forêt des brumes','Nebelwald']],
    ['紫晶の林',['Amethyst Grove','자수정 숲','紫晶林','紫晶林','Arboleda de Amatista','Bosquet des améthystes','Amethysthain']],
    ['朱砂の岩棚',['Cinnabar Ledge','진사 바위턱','朱砂岩台','硃砂岩臺','Cornisa de Cinabrio','Corniche de cinabre','Zinnobersims']],
    ['夕暮れの河原',['Twilight Riverbank','황혼의 강기슭','暮色河滩','暮色河灘','Ribera del Crepúsculo','Rive du crépuscule','Dämmerufer']],
    ['地衣の石垣',['Lichen Stone Wall','지의류 돌담','地衣石墙','地衣石牆','Muro de Líquenes','Muret des lichens','Flechtenmauer']],
    ['月輪の樹海',['Moonring Forest','달무리 숲','月环林海','月環林海','Bosque del Halo Lunar','Forêt du halo lunaire','Mondringwald']],
    ['星見の林',['Stargazer Grove','별바라기 숲','观星林','觀星林','Arboleda de los Astrónomos','Bosquet des étoiles','Sternschauhain']],
    ['陽光の花壇',['Sunlit Flowerbed','햇살 화단','阳光花坛','陽光花壇','Parterre Soleado','Parterre ensoleillé','Sonnenbeet']],
    ['翠玉の渓谷',['Emerald Ravine','에메랄드 협곡','翠玉峡谷','翠玉峽谷','Barranco Esmeralda','Ravin d’émeraude','Smaragdschlucht']],
    ['虹晶の洞窟',['Rainbow Crystal Cave','무지개 수정 동굴','虹晶洞窟','虹晶洞窟','Cueva de Cristales Arcoíris','Grotte aux cristaux arc-en-ciel','Regenbogenkristallhöhle']]
  ]);

  function create(name, locale) {
    const card = window.mushiverseOriginalCard?.(name);
    if (!card || typeof card.id !== 'string' || !card.id.startsWith('mv-original-') ||
        typeof card.habitat !== 'string' || !card.habitat.trim() ||
        typeof card.description !== 'string' || !card.description.trim()) return null;
    const i = languages.includes(locale) ? languages.indexOf(locale) : 1;
    const [title, habitat, features, fieldNote, originalNotice] = copy[i];
    const panel = document.createElement('section');
    panel.className = 'mv90OriginalLore';
    panel.lang = languages[i];
    const heading = document.createElement('h3');
    heading.textContent = title;
    const facts = document.createElement('dl');

    function fact(label, value, lang) {
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.lang = lang;
      description.textContent = value;
      facts.append(term, description);
    }

    const localizedHabitat = i > 0 ? habitats.get(card.habitat)?.[i-1] : null;
    fact(habitat, localizedHabitat ?? card.habitat, localizedHabitat ? languages[i] : 'ja');
    const portions = card.description.match(/^([^。]+。)([^。]+。)$/u);
    if (portions) {
      fact(features, portions[1], 'ja');
      fact(fieldNote, portions[2], 'ja');
    } else {
      fact(features, card.description, 'ja');
    }
    panel.append(heading, facts);
    if (i > 0) {
      const notice = document.createElement('small');
      notice.textContent = originalNotice;
      panel.append(notice);
    }
    return panel;
  }

  window.mushiverseOriginalLore = Object.freeze({create});
})();

/* Original-card lore reads existing fictional catalogue copy, never ownership or draw state. */
(() => {
  'use strict';
  const languages = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const copy = [
    ['架空昆虫の生態','生息地','特徴','観察メモ','生態の説明は日本語の原文です。'],
    ['Fictional insect lore','Habitat','Features','Field note','Text without an English translation appears in the original Japanese.'],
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

  // Canonical sentences; new text falls back to its source rather than being mistranslated.
  const english = new Map([
    ["苔の光を翅や甲殻に宿す。","Mosslight glows in its wings and shell."],
    ["森の上を弧を描いて飛ぶ。","It arcs over the forest canopy."],
    ["枝先で翅を重ねて休む。","It rests at the tip of a branch with its wings overlapped."],
    ["二股の大あごで枯れ枝をつかむ。","It grips dead twigs with forked jaws."],
    ["一本の角が葉の間からのぞく。","A single horn peeks out between the leaves."],
    ["細い甲殻の縁が動くたびに光る。","The slender rim of its shell gleams with each movement."],
    ["丸い背が木の実に紛れる。","Its round back blends in among the berries."],
    ["長い触角で樹皮のすき間を探る。","It probes cracks in the bark with its long antennae."],
    ["四枚の細い翅で水面をかすめる。","It skims the water on four slender wings."],
    ["折りたたんだ前脚を静かに伸ばす。","It quietly extends its folded forelegs."],
    ["花から花へ飛びながら花蜜を集める。","It gathers nectar as it flies from flower to flower."],
    ["透明な翅を閉じて幹にとまる。","It perches on a trunk with its transparent wings folded."],
    ["太い後脚で葉陰から跳び出す。","It springs out from under the leaves on sturdy hind legs."],
    ["長い触角を揺らしながら夜に鳴く。","It calls at night, waving its long antennae."],
    ["腹の先にやわらかな灯りをともす。","A soft light glows at the tip of its abdomen."],
    ["細い脚で波紋のあいだを渡る。","It steps between ripples on slender legs."],
    ["朝露の粒が透ける模様を持つ。","Its pattern looks like translucent beads of morning dew."],
    ["小さな火種のような橙色の光を放つ。","It gives off an orange glow like a tiny ember."],
    ["薄い氷のような翅脈がきらめく。","Its wing veins shimmer like a thin sheet of ice."],
    ["熟した木苺のような赤紫の模様を持つ。","Its reddish-purple markings resemble ripe raspberries."],
    ["海辺の青い小石のような色をまとう。","It wears the blue of little pebbles by the shore."],
    ["羊歯の葉脈に似たすじが走る。","Streaks like the veins of a fern run along its body."],
    ["雲を透かした蜜色の光を帯びる。","It carries a honey-colored glow like light through clouds."],
    ["薄霧に溶け込む淡い翅を持つ。","Its pale wings fade into the mist."],
    ["紫水晶の断面のような模様が浮かぶ。","Its pattern recalls a cross-section of amethyst."],
    ["朱色の鉱石を思わせる斑紋がある。","It bears markings like patches of vermilion ore."],
    ["日暮れの空に似た藍色に染まる。","It takes on the indigo of a sky at dusk."],
    ["石垣に広がる地衣のような模様を持つ。","Its markings look like lichens spreading across a stone wall."],
    ["三日月の刃を思わせる銀の大あごを持つ。","Its silver jaws resemble crescent blades."],
    ["翅を開くと夜空の星座が浮かび上がる。","Constellations emerge when it spreads its wings."],
    ["陽光を集めた黄金の輪が翅を包む。","A golden ring of gathered sunlight surrounds its wings."],
    ["翡翠の結晶に似た前脚を構える。","It holds forelegs that look like jade crystals at the ready."],
    ["虹色の甲殻に星形の光が反射する。","Star-shaped glints reflect from its iridescent shell."]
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
    let usesOriginal = !localizedHabitat;
    function describe(label, original) {
      const translation = i === 1 ? english.get(original) : null;
      if (!translation) usesOriginal = true;
      fact(label, translation ?? original, translation ? 'en' : 'ja');
    }
    describe(features, portions?.[1] ?? card.description);
    if (portions) describe(fieldNote, portions[2]);
    panel.append(heading, facts);
    if (i > 0 && usesOriginal) {
      const notice = document.createElement('small');
      notice.textContent = originalNotice;
      panel.append(notice);
    }
    return panel;
  }

  window.mushiverseOriginalLore = Object.freeze({create});
})();

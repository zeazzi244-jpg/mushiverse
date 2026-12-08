/* Fictional field notes for the classic and restored series. */
(() => {
  'use strict';
  // Stable catalogue IDs only. Lore is display-only and never accesses game state.
  const entries = new Map([
    ["mv-classic-001",["木苺の茂み","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-002",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-003",["朱砂の岩棚","透明な翅を閉じて幹にとまる。",0]],
    ["mv-classic-004",["翠玉の渓谷","透明な翅を閉じて幹にとまる。",0]],
    ["mv-classic-005",["霧の森","透明な翅を閉じて幹にとまる。",0]],
    ["mv-classic-006",["地衣の石垣","透明な翅を閉じて幹にとまる。",0]],
    ["mv-classic-007",["苔の谷","透明な翅を閉じて幹にとまる。",0]],
    ["mv-classic-008",["羊歯の小径","太い後脚で葉陰から跳び出す。",0]],
    ["mv-classic-009",["羊歯の小径","太い後脚で葉陰から跳び出す。",0]],
    ["mv-classic-010",["赤土の林道","太い後脚で葉陰から跳び出す。",0]],
    ["mv-classic-011",["苔の谷","長い触角を揺らしながら夜に鳴く。",0]],
    ["mv-classic-012",["苔の谷","長い触角を揺らしながら夜に鳴く。",0]],
    ["mv-classic-013",["花蜜の丘","長い触角を揺らしながら夜に鳴く。",0]],
    ["mv-classic-014",["苔の谷","長い触角を揺らしながら夜に鳴く。",0]],
    ["mv-classic-015",["朝露の原","折りたたんだ前脚を静かに伸ばす。",0]],
    ["mv-classic-016",["朝露の原","折りたたんだ前脚を静かに伸ばす。",0]],
    ["mv-classic-017",["羊歯の小径","折りたたんだ前脚を静かに伸ばす。",0]],
    ["mv-classic-018",["星見の林","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-019",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-020",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-021",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-022",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-023",["朱砂の岩棚","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-024",["霜の高原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-025",["潮風の湿原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-026",["潮風の湿原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-027",["木苺の茂み","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-028",["夕暮れの河原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-029",["夕暮れの河原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-030",["夕暮れの河原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-031",["霧の森","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-032",["花蜜の丘","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-033",["花蜜の丘","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-034",["赤土の林道","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-035",["花蜜の丘","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-036",["地衣の石垣","長い触角で樹皮のすき間を探る。",0]],
    ["mv-classic-037",["潮風の湿原","細い脚で波紋のあいだを渡る。",0]],
    ["mv-classic-038",["花蜜の丘","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-039",["赤土の林道","長い触角を揺らしながら夜に鳴く。",0]],
    ["mv-classic-040",["羊歯の小径","太い後脚で葉陰から跳び出す。",0]],
    ["mv-classic-041",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-042",["赤土の林道","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-043",["虹晶の洞窟","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-044",["夕暮れの河原","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-045",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-046",["紫晶の林","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-047",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-048",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-049",["夕暮れの河原","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-050",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-051",["木苺の茂み","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-052",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-053",["夕暮れの河原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-054",["月輪の樹海","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-055",["夕暮れの河原","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-056",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-057",["星見の林","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-058",["潮風の湿原","折りたたんだ前脚を静かに伸ばす。",0]],
    ["mv-classic-059",["朝露の原","折りたたんだ前脚を静かに伸ばす。",0]],
    ["mv-classic-060",["潮風の湿原","折りたたんだ前脚を静かに伸ばす。",0]],
    ["mv-classic-061",["虹晶の洞窟","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-062",["花蜜の丘","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-063",["地衣の石垣","長い触角で樹皮のすき間を探る。",0]],
    ["mv-classic-064",["星見の林","長い触角で樹皮のすき間を探る。",0]],
    ["mv-classic-065",["赤土の林道","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-066",["赤土の林道","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-067",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-068",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-069",["赤土の林道","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-070",["花蜜の丘","細い甲殻の縁が動くたびに光る。",0]],
    ["mv-classic-071",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-072",["地衣の石垣","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-073",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-074",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-075",["朱砂の岩棚","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-076",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-077",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-078",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-079",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-080",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-081",["霜の高原","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-082",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-083",["月輪の樹海","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",0]],
    ["mv-classic-084",["月輪の樹海","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-085",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-086",["赤土の林道","日が差すと、砂の上を細かく向きを変えながら走る。",0]],
    ["mv-classic-087",["星見の林","日が差すと、砂の上を細かく向きを変えながら走る。",0]],
    ["mv-classic-088",["星見の林","長い触角で樹皮のすき間を探る。",0]],
    ["mv-classic-089",["陽光の花壇","森の上を弧を描いて飛ぶ。",0]],
    ["mv-classic-090",["翠玉の渓谷","四枚の細い翅で水面をかすめる。",0]],
    ["mv-classic-091",["虹晶の洞窟","二股の大あごで枯れ枝をつかむ。",2]],
    ["mv-classic-092",["赤土の林道","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-093",["赤土の林道","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-094",["赤土の林道","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-095",["赤土の林道","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-096",["潮風の湿原","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-097",["赤土の林道","一本の角が葉の間からのぞく。",0]],
    ["mv-classic-098",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-099",["霧の森","二股の大あごで枯れ枝をつかむ。",0]],
    ["mv-classic-100",["月輪の樹海","二股の大あごで枯れ枝をつかむ。",0]],
    ["AI-001",["朝露の原","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-002",["朱砂の岩棚","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-003",["霧の森","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-004",["星見の林","腹の先にやわらかな灯りをともす。",1]],
    ["AI-005",["朝露の原","長い触角で樹皮のすき間を探る。",1]],
    ["AI-006",["赤土の林道","一本の角が葉の間からのぞく。",1]],
    ["AI-007",["朝露の原","森の上を弧を描いて飛ぶ。",1]],
    ["AI-008",["朝露の原","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-009",["霧の森","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-010",["月輪の樹海","枝先で翅を重ねて休む。",1]],
    ["AI-011",["朝露の原","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-012",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-013",["潮風の湿原","四枚の細い翅で水面をかすめる。",1]],
    ["AI-014",["苔の谷","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-015",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-016",["霜の高原","腹の先にやわらかな灯りをともす。",1]],
    ["AI-017",["陽光の花壇","森の上を弧を描いて飛ぶ。",1]],
    ["AI-018",["朝露の原","一本の角が葉の間からのぞく。",1]],
    ["AI-019",["霧の森","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-020",["朝露の原","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-021",["月輪の樹海","枝先で翅を重ねて休む。",1]],
    ["AI-022",["地衣の石垣","長い触角で樹皮のすき間を探る。",1]],
    ["AI-023",["霜の高原","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-024",["羊歯の小径","太い後脚で葉陰から跳び出す。",1]],
    ["AI-025",["星見の林","腹の先にやわらかな灯りをともす。",1]],
    ["AI-026",["陽光の花壇","森の上を弧を描いて飛ぶ。",1]],
    ["AI-027",["赤土の林道","一本の角が葉の間からのぞく。",1]],
    ["AI-028",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-029",["潮風の湿原","四枚の細い翅で水面をかすめる。",1]],
    ["AI-030",["苔の谷","長い触角を揺らしながら夜に鳴く。",1]],
    ["AI-031",["羊歯の小径","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-032",["星見の林","長い触角で樹皮のすき間を探る。",1]],
    ["AI-033",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-034",["霧の森","透明な翅を閉じて幹にとまる。",1]],
    ["AI-035",["陽光の花壇","森の上を弧を描いて飛ぶ。",1]],
    ["AI-036",["朝露の原","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-037",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-038",["月輪の樹海","枝先で翅を重ねて休む。",1]],
    ["AI-039",["朝露の原","腹の先にやわらかな灯りをともす。",1]],
    ["AI-040",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-041",["霧の森","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-042",["夕暮れの河原","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-043",["星見の林","腹の先にやわらかな灯りをともす。",1]],
    ["AI-044",["紫晶の林","一本の角が葉の間からのぞく。",1]],
    ["AI-045",["朱砂の岩棚","森の上を弧を描いて飛ぶ。",1]],
    ["AI-046",["地衣の石垣","長い触角で樹皮のすき間を探る。",1]],
    ["AI-047",["赤土の林道","一本の角が葉の間からのぞく。",1]],
    ["AI-048",["夕暮れの河原","四枚の細い翅で水面をかすめる。",1]],
    ["AI-049",["朝露の原","枝先で翅を重ねて休む。",1]],
    ["AI-050",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-051",["霧の森","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-052",["朝露の原","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-053",["霧の森","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-054",["陽光の花壇","森の上を弧を描いて飛ぶ。",1]],
    ["AI-055",["星見の林","腹の先にやわらかな灯りをともす。",1]],
    ["AI-056",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-057",["木苺の茂み","一本の角が葉の間からのぞく。",1]],
    ["AI-058",["霧の森","長い触角で樹皮のすき間を探る。",1]],
    ["AI-059",["月輪の樹海","枝先で翅を重ねて休む。",1]],
    ["AI-060",["朝露の原","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-061",["紫晶の林","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-062",["星見の林","腹の先にやわらかな灯りをともす。",1]],
    ["AI-063",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-064",["星見の林","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-065",["陽光の花壇","森の上を弧を描いて飛ぶ。",1]],
    ["AI-066",["地衣の石垣","一本の角が葉の間からのぞく。",1]],
    ["AI-067",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-068",["月輪の樹海","四枚の細い翅で水面をかすめる。",1]],
    ["AI-069",["花蜜の丘","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-070",["朱砂の岩棚","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-071",["霧の森","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-072",["木苺の茂み","一本の角が葉の間からのぞく。",1]],
    ["AI-073",["月輪の樹海","森の上を弧を描いて飛ぶ。",1]],
    ["AI-074",["紫晶の林","一本の角が葉の間からのぞく。",1]],
    ["AI-075",["翠玉の渓谷","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-076",["霜の高原","腹の先にやわらかな灯りをともす。",1]],
    ["AI-077",["霧の森","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-078",["月輪の樹海","四枚の細い翅で水面をかすめる。",1]],
    ["AI-079",["地衣の石垣","一本の角が葉の間からのぞく。",1]],
    ["AI-080",["星見の林","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-081",["霜の高原","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-082",["霧の森","長い触角で樹皮のすき間を探る。",1]],
    ["AI-083",["木苺の茂み","葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",1]],
    ["AI-084",["星見の林","森の上を弧を描いて飛ぶ。",1]],
    ["AI-085",["月輪の樹海","腹の先にやわらかな灯りをともす。",3]],
    ["AI-086",["紫晶の林","一本の角が葉の間からのぞく。",1]],
    ["AI-087",["霧の森","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-088",["星見の林","四枚の細い翅で水面をかすめる。",1]],
    ["AI-089",["虹晶の洞窟","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-090",["朱砂の岩棚","細い甲殻の縁が動くたびに光る。",1]],
    ["AI-091",["赤土の林道","一本の角が葉の間からのぞく。",1]],
    ["AI-092",["虹晶の洞窟","森の上を弧を描いて飛ぶ。",1]],
    ["AI-093",["霧の森","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-094",["星見の林","一本の角が葉の間からのぞく。",1]],
    ["AI-095",["星見の林","腹の先にやわらかな灯りをともす。",1]],
    ["AI-096",["赤土の林道","一本の角が葉の間からのぞく。",1]],
    ["AI-097",["地衣の石垣","二股の大あごで枯れ枝をつかむ。",1]],
    ["AI-098",["陽光の花壇","森の上を弧を描いて飛ぶ。",1]],
    ["AI-099",["霧の森","折りたたんだ前脚を静かに伸ばす。",1]],
    ["AI-100",["赤土の林道","一本の角が葉の間からのぞく。",1]]
  ]);
  // Same language order as the Museum renderer.
  const journal = [
    ["古い観察手帳では、光の向きによる模様の変化が目印だった。","Early field journals identify this family by markings that change with the angle of the light.","초기 관찰 수첩에서는 빛의 각도에 따라 달라지는 무늬가 식별의 단서였다.","早期的观察手册用随光线角度变化的花纹来辨认这一类群。","早期的觀察手冊用隨光線角度變化的花紋來辨認這一類群。","Los primeros cuadernos identificaban a esta familia por sus dibujos cambiantes según la luz.","Les premiers carnets distinguaient cette famille à ses motifs changeant avec la lumière.","Frühe Feldnotizen erkannten diese Familie an ihren Mustern, die sich mit dem Lichteinfall verändern."],
    ["復刻手帳によると、日暮れの前に観察すると群れの通り道がわかる。","The restored journal suggests watching before dusk to find the routes the colony follows.","복원 수첩에 따르면 해지기 전에 관찰하면 무리가 다니는 길을 알 수 있다.","复刻手册记载，在日落前观察就能发现群落的行进路线。","復刻手冊記載，在日落前觀察就能發現群落的行進路線。","El cuaderno restaurado recomienda observar antes del anochecer para descubrir las rutas de la colonia.","Le carnet restauré conseille d’observer avant le crépuscule pour découvrir les chemins de la colonie.","Das restaurierte Feldbuch empfiehlt, vor Einbruch der Dämmerung auf die Wege der Kolonie zu achten."],
    ["大あごが岩を挟むと、洞窟の壁に七色の筋が走る。","When its jaws grip a rock, seven bands of color race across the cave walls.","큰턱으로 바위를 집으면 동굴 벽에 일곱 빛깔의 줄무늬가 번진다.","它用大颚夹住岩石时，洞壁会掠过七道彩光。","牠用大顎夾住岩石時，洞壁會掠過七道彩光。","Cuando sus mandíbulas sujetan una roca, siete franjas de color recorren la cueva.","Quand ses mandibules saisissent une pierre, sept bandes de couleur parcourent les parois de la grotte.","Wenn seine Kiefer einen Stein packen, huschen sieben Farbbänder über die Höhlenwände."],
    ["雲が月を隠すたびに、腹の灯りが一瞬だけ白くなる。","Its light flashes white whenever a cloud covers the moon.","달이 구름에 가릴 때마다 배 끝의 불빛이 잠깐 하얘진다.","每当云遮住月亮，腹部的灯光就会短暂变白。","每當雲遮住月亮，腹部的燈光就會短暫變白。","Su luz destella en blanco cada vez que una nube tapa la luna.","Sa lumière blanchit un instant chaque fois qu’un nuage cache la lune.","Sein Leuchten blitzt weiß auf, sobald eine Wolke den Mond verdeckt."]
  ];

  window.mushiverseHeritageLore = key => {
    const card = window.mushiverseClassicCard?.(key) ?? window.mushiverseArchivedCard?.(key);
    const entry = entries.get(card?.id);
    if (!entry) return null;
    const [habitat, feature, note] = entry;
    return {habitat,feature,note:journal[note].slice()};
  };
})();

/* Original-card lore reads existing fictional catalogue copy, never ownership or draw state. */
(() => {
  'use strict';
  const languages = ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de'];
  const copy = [
    ['架空昆虫の生態','生息地','特徴','観察メモ','生態の説明は日本語の原文です。'],
    ['Fictional insect lore','Habitat','Features','Field note','Text without an English translation appears in the original Japanese.'],
    ['가상 곤충 생태','서식지','특징','관찰 메모','번역되지 않은 내용은 일본어 원문으로 표시됩니다.'],
    ['虚构昆虫设定','栖息地','特征','观察笔记','尚未翻译的内容显示日语原文。'],
    ['虛構昆蟲設定','棲息地','特徵','觀察筆記','尚未翻譯的內容顯示日語原文。'],
    ['Ecología de un insecto ficticio','Hábitat','Rasgos','Nota de campo','El texto sin traducir se muestra en el japonés original.'],
    ['Écologie d’un insecte fictif','Habitat','Caractéristiques','Note de terrain','Le texte non traduit est affiché en japonais.'],
    ['Lebensweise des Fantasieinsekts','Lebensraum','Merkmale','Feldnotiz','Nicht übersetzte Texte erscheinen im japanischen Original.']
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
  // Values follow the non-Japanese order of the languages array above.
  const descriptions = new Map([
    ["日が差すと、砂の上を細かく向きを変えながら走る。",["When the sun comes out, it darts across the sand, zigzagging as it goes.","해가 비치면 모래 위를 이리저리 방향을 바꾸며 달린다.","阳光洒下时，它在沙面上飞奔，不断改变方向。","陽光灑下時，牠在沙面上飛奔，不斷改變方向。","Cuando sale el sol, corre en zigzag sobre la arena.","Quand le soleil paraît, il file en zigzag sur le sable.","Sobald die Sonne scheint, flitzt es im Zickzack über den Sand."]],
    ["葉の隙間に入り込むと、翅の色が周りの影と見分けにくくなる。",["When it slips between leaves, its wing color is hard to tell from the surrounding shade.","잎 사이로 들어가면 날개 빛깔이 주변 그늘과 구분하기 어려워진다.","它钻进叶隙后，翅膀的颜色便与周围的阴影难以分辨。","牠鑽進葉隙後，翅膀的顏色便與周圍的陰影難以分辨。","Entre las hojas, el color de sus alas se confunde con la sombra.","Entre les feuilles, la couleur de ses ailes se confond avec l’ombre.","Zwischen den Blättern ist seine Flügelfarbe kaum vom Schatten zu unterscheiden."]],
    ["苔の光を翅や甲殻に宿す。",["Mosslight glows in its wings and shell.","날개와 껍질에 이끼빛을 품는다.","翅膀和甲壳中蕴着苔光。","翅膀和甲殼中蘊著苔光。","Sus alas y caparazón guardan la luz del musgo.","Ses ailes et sa carapace abritent la lumière de la mousse.","In Flügeln und Panzer trägt es das Leuchten des Mooses."]],
    ["森の上を弧を描いて飛ぶ。",["It arcs over the forest canopy.","숲 위를 호를 그리며 난다.","它划着弧线飞过森林上空。","牠劃著弧線飛過森林上空。","Vuela trazando arcos sobre el bosque.","Il survole la forêt en décrivant des arcs.","Es fliegt in Bögen über die Baumkronen."]],
    ["枝先で翅を重ねて休む。",["It rests at the tip of a branch with its wings overlapped.","가지 끝에서 날개를 포개고 쉰다.","它在枝梢叠起翅膀休息。","牠在枝梢疊起翅膀休息。","Descansa en la punta de una rama con las alas superpuestas.","Il se repose au bout d’une branche, les ailes superposées.","An Zweigspitzen ruht es mit übereinandergelegten Flügeln."]],
    ["二股の大あごで枯れ枝をつかむ。",["It grips dead twigs with forked jaws.","갈라진 큰턱으로 마른 가지를 붙든다.","它用分叉的大颚夹住枯枝。","牠用分叉的大顎夾住枯枝。","Sujeta ramitas secas con sus mandíbulas bifurcadas.","Il saisit des brindilles mortes avec ses mandibules fourchues.","Mit gegabelten Kiefern packt es dürre Zweige."]],
    ["一本の角が葉の間からのぞく。",["A single horn peeks out between the leaves.","잎 사이로 뿔 하나가 살짝 보인다.","一只独角从叶间探出来。","一隻獨角從葉間探出來。","Un solo cuerno asoma entre las hojas.","Une seule corne dépasse du feuillage.","Ein einzelnes Horn ragt zwischen den Blättern hervor."]],
    ["細い甲殻の縁が動くたびに光る。",["The slender rim of its shell gleams with each movement.","움직일 때마다 껍질의 가느다란 가장자리가 빛난다.","每当它活动，甲壳细窄的边缘就会发亮。","每當牠活動，甲殼細窄的邊緣就會發亮。","El fino borde de su caparazón brilla con cada movimiento.","Le bord fin de sa carapace luit à chacun de ses mouvements.","Der schmale Panzerrand glänzt bei jeder Bewegung."]],
    ["丸い背が木の実に紛れる。",["Its round back blends in among the berries.","둥근 등이 나무 열매 사이에 섞여 눈에 띄지 않는다.","圆圆的背部混在树果中难以分辨。","圓圓的背部混在樹果中難以分辨。","Su lomo redondo se confunde con los frutos del árbol.","Son dos rond se confond avec les fruits de l’arbre.","Sein runder Rücken fällt zwischen den Baumfrüchten kaum auf."]],
    ["長い触角で樹皮のすき間を探る。",["It probes cracks in the bark with its long antennae.","긴 더듬이로 나무껍질의 틈을 더듬는다.","它用长触角探查树皮的缝隙。","牠用長觸角探查樹皮的縫隙。","Explora las grietas de la corteza con sus largas antenas.","Il sonde les fissures de l’écorce avec ses longues antennes.","Mit langen Fühlern erkundet es Spalten in der Baumrinde."]],
    ["四枚の細い翅で水面をかすめる。",["It skims the water on four slender wings.","가느다란 날개 네 장으로 수면을 스치듯 난다.","它用四片细长的翅膀掠过水面。","牠用四片細長的翅膀掠過水面。","Roza la superficie del agua con sus cuatro alas estrechas.","Il rase la surface de l’eau sur ses quatre ailes fines.","Mit vier schmalen Flügeln streicht es über die Wasseroberfläche."]],
    ["折りたたんだ前脚を静かに伸ばす。",["It quietly extends its folded forelegs.","접어 둔 앞다리를 조용히 뻗는다.","它悄悄伸出折起的前足。","牠悄悄伸出摺起的前足。","Estira en silencio las patas delanteras plegadas.","Il déplie doucement ses pattes avant.","Lautlos streckt es seine angewinkelten Vorderbeine aus."]],
    ["花から花へ飛びながら花蜜を集める。",["It gathers nectar as it flies from flower to flower.","꽃 사이를 날아다니며 꿀을 모은다.","它在花间飞舞，采集花蜜。","牠在花間飛舞，採集花蜜。","Recoge néctar al volar de flor en flor.","Il récolte le nectar en volant de fleur en fleur.","Es fliegt von Blüte zu Blüte und sammelt Nektar."]],
    ["透明な翅を閉じて幹にとまる。",["It perches on a trunk with its transparent wings folded.","투명한 날개를 접고 나무줄기에 앉는다.","它收拢透明的翅膀，停在树干上。","牠收攏透明的翅膀，停在樹幹上。","Se posa en un tronco con las alas transparentes plegadas.","Il se pose sur un tronc, les ailes transparentes repliées.","Mit angelegten durchsichtigen Flügeln sitzt es am Baumstamm."]],
    ["太い後脚で葉陰から跳び出す。",["It springs out from under the leaves on sturdy hind legs.","굵은 뒷다리로 잎 그늘에서 뛰쳐나온다.","它用粗壮的后足从叶荫中跳出来。","牠用粗壯的後足從葉蔭中跳出來。","Salta de entre las hojas con sus fuertes patas traseras.","Il jaillit de sous les feuilles grâce à ses robustes pattes arrière.","Mit kräftigen Hinterbeinen springt es aus dem Blätterschatten."]],
    ["長い触角を揺らしながら夜に鳴く。",["It calls at night, waving its long antennae.","긴 더듬이를 흔들며 밤에 운다.","它在夜里摇动长触角，发出鸣声。","牠在夜裡搖動長觸角，發出鳴聲。","Canta de noche mientras agita sus largas antenas.","Il chante la nuit en balançant ses longues antennes.","Nachts zirpt es und wiegt dabei seine langen Fühler."]],
    ["腹の先にやわらかな灯りをともす。",["A soft light glows at the tip of its abdomen.","배 끝에서 은은한 빛을 밝힌다.","它的腹部末端亮起柔和的光。","牠的腹部末端亮起柔和的光。","Enciende una luz suave en la punta del abdomen.","Une douce lumière brille au bout de son abdomen.","Am Hinterleibsende leuchtet ein sanftes Licht."]],
    ["細い脚で波紋のあいだを渡る。",["It steps between ripples on slender legs.","가느다란 다리로 잔물결 사이를 건넌다.","它用细足穿行于涟漪之间。","牠用細足穿行於漣漪之間。","Camina entre las ondas con sus patas finas.","Il chemine entre les rides de l’eau sur ses pattes fines.","Auf dünnen Beinen schreitet es zwischen den Wellenringen hindurch."]],
    ["朝露の粒が透ける模様を持つ。",["Its pattern looks like translucent beads of morning dew.","아침 이슬방울이 비치는 듯한 무늬가 있다.","身上的花纹像透亮的晨露珠。","身上的花紋像透亮的晨露珠。","Su dibujo parece hecho de gotas translúcidas de rocío.","Ses motifs évoquent des perles translucides de rosée.","Sein Muster erinnert an durchscheinende Morgentautropfen."]],
    ["小さな火種のような橙色の光を放つ。",["It gives off an orange glow like a tiny ember.","작은 불씨 같은 주황빛을 낸다.","它散发出小火星般的橙光。","牠散發出小火星般的橙光。","Emite un resplandor naranja como una pequeña brasa.","Il émet une lueur orange, pareille à une petite braise.","Es leuchtet orange wie ein winziges Stück Glut."]],
    ["薄い氷のような翅脈がきらめく。",["Its wing veins shimmer like a thin sheet of ice.","얇은 얼음 같은 날개맥이 반짝인다.","它的翅脉像薄冰一样闪烁。","牠的翅脈像薄冰一樣閃爍。","Las venas de sus alas centellean como una fina capa de hielo.","Les nervures de ses ailes scintillent comme une fine pellicule de glace.","Die Flügeladern schimmern wie eine dünne Eisschicht."]],
    ["熟した木苺のような赤紫の模様を持つ。",["Its reddish-purple markings resemble ripe raspberries.","잘 익은 산딸기 같은 자주빛 무늬를 지녔다.","它有着熟山莓般的红紫色花纹。","牠有著熟山莓般的紅紫色花紋。","Sus marcas púrpura rojizas recuerdan a frambuesas maduras.","Ses marques pourpres rappellent des framboises mûres.","Seine rotvioletten Zeichnungen erinnern an reife Himbeeren."]],
    ["海辺の青い小石のような色をまとう。",["It wears the blue of little pebbles by the shore.","바닷가의 푸른 조약돌 같은 빛깔을 띤다.","它披着海边蓝色小石般的色彩。","牠披著海邊藍色小石般的色彩。","Luce el azul de los guijarros de la orilla.","Il revêt le bleu des petits galets du rivage.","Es trägt das Blau kleiner Kiesel am Meeresufer."]],
    ["羊歯の葉脈に似たすじが走る。",["Streaks like the veins of a fern run along its body.","고사리 잎맥을 닮은 줄이 나 있다.","它身上有蕨叶叶脉般的纹路。","牠身上有蕨葉葉脈般的紋路。","Lo recorren líneas que recuerdan las nervaduras de un helecho.","Des stries semblables aux nervures d’une fougère le parcourent.","Linien wie Farnblattadern ziehen sich über seinen Körper."]],
    ["雲を透かした蜜色の光を帯びる。",["It carries a honey-colored glow like light through clouds.","구름 사이로 비치는 꿀빛 같은 광채를 띤다.","它泛着穿透云层的蜜色光芒。","牠泛著穿透雲層的蜜色光芒。","Lo envuelve una luz color miel, como la que se filtra por las nubes.","Il dégage une lueur couleur de miel qui rappelle la lumière filtrée par les nuages.","Es schimmert honigfarben wie Licht, das durch Wolken fällt."]],
    ["薄霧に溶け込む淡い翅を持つ。",["Its pale wings fade into the mist.","옅은 안개에 녹아드는 연한 빛깔의 날개를 지녔다.","浅色的翅膀融入薄雾。","淺色的翅膀融入薄霧。","Sus alas pálidas se pierden en la neblina.","Ses ailes pâles se fondent dans la brume.","Seine blassen Flügel verschwimmen im leichten Nebel."]],
    ["紫水晶の断面のような模様が浮かぶ。",["Its pattern recalls a cross-section of amethyst.","자수정 단면 같은 무늬가 드러난다.","身上浮现出紫水晶切面般的花纹。","身上浮現出紫水晶切面般的花紋。","Su dibujo recuerda el corte de una amatista.","Ses motifs évoquent une coupe d’améthyste.","Sein Muster erinnert an die Schnittfläche eines Amethysts."]],
    ["朱色の鉱石を思わせる斑紋がある。",["It bears markings like patches of vermilion ore.","주홍빛 광석을 떠올리게 하는 얼룩무늬가 있다.","身上有让人想起朱红矿石的斑纹。","身上有讓人想起朱紅礦石的斑紋。","Tiene manchas que evocan un mineral de color bermellón.","Ses taches évoquent un minerai rouge vermillon.","Seine Flecken erinnern an zinnoberrotes Gestein."]],
    ["日暮れの空に似た藍色に染まる。",["It takes on the indigo of a sky at dusk.","해 질 무렵 하늘 같은 쪽빛으로 물든다.","它染上暮色天空般的靛蓝。","牠染上暮色天空般的靛藍。","Se tiñe del índigo del cielo al anochecer.","Il se teinte de l’indigo du ciel au crépuscule.","Es nimmt das Indigoblau des Abendhimmels an."]],
    ["石垣に広がる地衣のような模様を持つ。",["Its markings look like lichens spreading across a stone wall.","돌담에 퍼지는 지의류 같은 무늬가 있다.","身上的花纹像蔓延在石墙上的地衣。","身上的花紋像蔓延在石牆上的地衣。","Sus marcas parecen líquenes extendidos por un muro de piedra.","Ses motifs ressemblent à des lichens qui s’étendent sur un mur de pierre.","Seine Zeichnung gleicht Flechten, die sich über eine Steinmauer ausbreiten."]],
    ["三日月の刃を思わせる銀の大あごを持つ。",["Its silver jaws resemble crescent blades.","초승달 모양 칼날 같은 은빛 큰턱을 지녔다.","银色的大颚宛如新月形的刀刃。","銀色的大顎宛如新月形的刀刃。","Sus mandíbulas plateadas parecen hojas en forma de media luna.","Ses mandibules argentées rappellent des lames en croissant de lune.","Seine silbernen Kiefer erinnern an mondsichelförmige Klingen."]],
    ["翅を開くと夜空の星座が浮かび上がる。",["Constellations emerge when it spreads its wings.","날개를 펼치면 밤하늘의 별자리가 떠오른다.","展开翅膀时，夜空的星座便显现出来。","展開翅膀時，夜空的星座便顯現出來。","Al desplegar las alas, aparecen constelaciones del cielo nocturno.","Quand il déploie ses ailes, les constellations du ciel nocturne apparaissent.","Wenn es die Flügel ausbreitet, treten Sternbilder hervor."]],
    ["陽光を集めた黄金の輪が翅を包む。",["A golden ring of gathered sunlight surrounds its wings.","햇빛을 모은 황금 고리가 날개를 감싼다.","凝聚阳光的金色光环环绕着它的翅膀。","凝聚陽光的金色光環環繞著牠的翅膀。","Un halo dorado de luz solar envuelve sus alas.","Un anneau doré de lumière solaire entoure ses ailes.","Ein goldener Ring aus gesammeltem Sonnenlicht umgibt seine Flügel."]],
    ["翡翠の結晶に似た前脚を構える。",["It holds forelegs that look like jade crystals at the ready.","비취 결정 같은 앞다리를 치켜든다.","它摆出架势，前足犹如翡翠晶体。","牠擺出架勢，前足宛如翡翠晶體。","Mantiene en guardia sus patas delanteras, semejantes a cristales de jade.","Il tient prêtes ses pattes avant, semblables à des cristaux de jade.","Es hält seine Vorderbeine, die Jadekristallen gleichen, in Bereitschaft."]],
    ["虹色の甲殻に星形の光が反射する。",["Star-shaped glints reflect from its iridescent shell.","무지갯빛 껍질에 별 모양 빛이 반사된다.","虹彩甲壳映出星形亮光。","虹彩甲殼映出星形亮光。","Destellos en forma de estrella se reflejan en su caparazón iridiscente.","Des reflets en forme d’étoile brillent sur sa carapace irisée.","Sternförmige Lichtreflexe tanzen auf seinem schillernden Panzer."]]
  ]);

  function create(name, locale) {
    const card = window.mushiverseOriginalCard?.(name);
    const isOriginal = card && typeof card.id === 'string' && card.id.startsWith('mv-original-') &&
      typeof card.habitat === 'string' && card.habitat.trim() &&
      typeof card.description === 'string' && card.description.trim();
    const heritage = isOriginal ? null : window.mushiverseHeritageLore?.(name);
    if (!isOriginal && !heritage) return null;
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

    const place = heritage?.habitat ?? card.habitat;
    const localizedHabitat = i > 0 ? habitats.get(place)?.[i-1] : null;
    fact(habitat, localizedHabitat ?? place, localizedHabitat ? languages[i] : 'ja');
    const portions = isOriginal ? card.description.match(/^([^。]+。)([^。]+。)$/u) : null;
    let usesOriginal = !localizedHabitat;
    function describe(label, original) {
      const translation = i > 0 ? descriptions.get(original)?.[i-1] : null;
      if (!translation) usesOriginal = true;
      fact(label, translation ?? original, translation ? languages[i] : 'ja');
    }
    describe(features, heritage?.feature ?? portions?.[1] ?? card.description);
    if (heritage) fact(fieldNote, heritage.note[i], languages[i]);
    else if (portions) describe(fieldNote, portions[2]);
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

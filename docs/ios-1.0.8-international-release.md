# MUSHIVERSE 1.0.8 — 海外配信準備（2026-12-08 JST）

目的：日本の既存配信とアプリ内課金を維持し、1.0.8で条件を満たすApp Storeの国・地域すべてを目指す。必要書類や実機確認が済んでいない地域、新規追加地域は自動で有効にしない。本書は準備資料であり、提出・販売・配信設定の変更を伴わない。

## 実際に確認できた状態

- 既存アプリ：ムシバース、Apple ID 6826061606、com.rikuto.mushiverse。公開中の1.0.6は日本だけ。1.0.8は `Prepare for Submission`。
- 最新のテスト対象: main `4f85455d1aa9499ff768facb72d3bc0d8b215852`、内部版 1.0.8（9641）。大型カプセル、Lucky Turn、図鑑400種ランキングを含む。本人限定版は審査には使えない。App Store用の旧9341にはこれらの後続差分がないので使用しない。
- App Complianceの中国本土欄で、Security Assessment と AI Generated or Synthetic Content が Missing Info。中国本土は保留。別途ゲーム承認番号やICPの適用も確認。
- DSAでは本アプリの開発者は事業者として申告済み。画面で区分は確認できたが、本人確認・公開連絡先の検証が完了したかは未確認。連絡先は本書には記載しない。
- 各国のショップ表示、購入可否、マップ範囲、位置情報の公開動作は海外実機未確認。審査用ログイン、既存の価格、地域、IAP、残高、抽選確率、LR排出はこの作業で変更していない。

## 配信手順と地域の判断

1. **共通ゲート**：App Storeの商品説明とスクリーンショットを実際の1.0.8に合わせる。英語のログイン、観察記録、図鑑、ランキング任意参加、通報・ブロック、退会、公開される位置情報をテスト。地図の主な対象は日本であることを明記。起動と無料機能を海外のストア設定で確認。年齢区分、コンテンツ権利、プライバシー情報とサポート先は実態と照合。
2. **有料機能は日本のまま**：App Storeのアプリ配信地域と7つのコイン商品の販売地域は別設定。全7商品の販売地域が日本だけであることを配信前に読取確認し、非日本ストアで購入できないことをテスト。海外で購入導線が開く場合は地域の開放を止める。日本の価格と商品は変更しない。購入でランダムなアイテムが得られる場合の確率表示はAppleの基準と各地域のルールを別途確認。
3. **地域ごとの判定**：
   - 日本：現行を維持。
   - 米国・カナダ・英国・豪州を含むその他の候補：共通ゲートと各国固有要件を満たした地域だけ。言語、地域固有表示、ガチャ、広告や未成年保護のルールは確認前に合格としない。
   - EU：事業者区分の申告済み。Appleの確認・アプリページ上の公開用連絡先表示と、データ取扱いを確かめてから候補にする。
   - 中国本土：必要な登録・審査書類およびAIGC・安全評価がそろうまで保留。
   - ブラジル、韓国など：App Store Connect上で該当する年齢区分、税務情報、追加の登録番号の有無を確認し、未確認・不足時は保留。
4. **正しいビルド**：承認後に、確認済みの最新コミットから新規App Store適格ビルドを一度だけ生成。1.0.8のレビュー情報を更新し、まず日本の配信を維持したまま1.0.8を審査に出す。既存設定は勝手に変更しない。
5. **海外へ配信**：1.0.8が日本で公開済みとストアから確認できた後に、承認された候補地域だけを追加。現行版の配信地域を先に変えると1.0.6が海外に出うるため先行変更しない。選択した地域では公開反映と海外無料プレイ、日本課金の維持を確認する。問題が出た場合は該当地域だけ止め、日本は維持。

## App Store listing draft（EN、未保存）

**Subtitle:** Insect Field Guide & Cards

**Description:** Record insect sightings and build a collection of fictional insect cards. Explore the field guide, track your collection progress, and choose whether to join the card leaderboard. The observation map focuses on Japan.

**What's New:** A larger capsule now takes center stage during card reveals. Compare your collection across the 400-card guide with an optional leaderboard, and explore updated fictional insect lore. This release also refreshes the background music and improves readability.

**日本語 What's New 案:** ガチャの丸いカプセルを大きく表示し、カードが出る前にレア度の色へ変わるようにしました。図鑑400種類を対象とした収集ランキングと、分かりやすい名前入力欄を追加しました。BGMと図鑑の説明、読みやすさも改善しました。

**Review Notes draft, add to the verified existing reviewer flow:** The app is free to use. Version 1.0.8 updates card reveals, the 400-species collection leaderboard, optional background music, and fictional card descriptions. The public collection ranking is voluntary and displays the chosen nickname and the number of unique cards. The observation map focuses on Japan. Keep the existing verified account, report/block, privacy and deletion instructions. Verify the actual seven-product Japan availability and regional limits before adding any purchase statement. Do not copy or expose review login credentials.

## Apple references

- [Manage availability for your app on the App Store](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store/)
- [Set availability for In-App Purchases](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-availability-for-in-app-purchases/)
- [EU DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements)
- [App and compliance information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information)
- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

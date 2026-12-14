# 海外向け iOS コイン販売：次期版と販売開始条件

## 次期版に入れる変更

- 通貨・税込表示などを日本円から独自換算せず、Apple が Apple アカウントのストアに返す `Product.displayPrice` をそのまま使う。
- Apple が商品を返さない場合、購入ボタンを出さず、そのストアではコインを購入できないことと無料ガチャを案内する。取得失敗とは区別する。再読み込みと未完了購入の再確認は取り除かない。
- 一部の商品だけを販売する地域でも、100コイン商品が無い理由だけで他の商品を止めない。表示は Apple が返した消耗型コイン商品に限る。購入は現行のサーバー許可と署名検証が引き続き必要。100コイン限定の所有者テストと Sandbox 条件は別に維持。
- 日本語・英語・韓国語・中国語（簡体・繁体）・スペイン語・フランス語・ドイツ語の表示を用意する。

## 本番の境界

日本の承認済みコイン7品は日本のストア限定のまま。App Store Connect の販売地域、価格、ガチャの確率、アカウント残高・返金、次期版の提出・配布は変更しない。アプリ本体の配信範囲とアプリ内課金の配信範囲は別。

## 海外販売前に必要な確認

1. 最初は販売条件を満たす1地域・100コイン1商品の小規模検証を推奨。年齢制限、現地の販売条件・表示要件、有料抽選で購入前に確認できる排出率（限定・販売停止・売り切れを含む）を確認する。不明の地域は無料利用のみとする。
2. iPhoneの StoreKit テストまたは Sandbox で、日本の価格、対象国の現地価格、販売対象外、別通貨、購入中断、付与の重複防止、未反映取引の再確認と返金を検証する。表示言語を変えても販売地域は変わらないことを確認。現金で試さない。
3. 実機確認と対象地域の承認後、必要な商品のみ App Store Connect で個別に販売対象へ追加する。広げる前に監視と停止手順を確認する。

Apple一次資料：[価格の表示](https://developer.apple.com/documentation/storekit/product/displayprice)、[商品ごとの販売地域](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-availability-for-in-app-purchases)、[App Review 3.1.1](https://developer.apple.com/app-store/review/guidelines/#in-app-purchase)。

## 100コインを実際のお金なしで試す

**段階A：Xcodeのローカルテスト（価格と画面）**
`tests/fixtures/storekit/` の日本・米国・商品なし（英国）の3ファイルを使う。日本と米国の金額は **テスト用** で、米国で開始する販売価格を示さない。Xcodeで各ファイルをターゲットに追加せずにプロジェクトから参照し、テスト用Runスキームの「Options → StoreKit Configuration」で1つずつ選ぶ。Archive・TestFlightには使わない。シミュレータのショップで、Apple側から受け取る価格と通貨・販売対象外の案内を比較する。米国のまま端末の表示言語を変え、商品の通貨が変わらないことも確認する。次の構成へ切り替える前に、ローカルテストの取引をクリアしてアプリを終了する。

ローカルのテスト取引はAppleのSandbox署名ではない。アプリの本番・Sandbox購入許可を緩めず、テスト取引の作成・返金はXcodeのTransaction Managerで再現する。通常残高への付与が起きないことを確認する。

**段階B：iPhoneのApple Sandbox（署名・重複・返金）**
ローカルStoreKit構成を外し、承認済みのSandbox向けビルド・テストアカウントを使う。対象のApple Sandboxストアで商品が取得できる場合のみ実行。まずテスト残高+100、同一取引の再確認では+0、端末の通信中断後に復旧、返金後の状態、および通常残高への影響がないことを確認する。地域別の商品が表示されなければその場で停止し、本番の販売地域をテスト目的で変更しない。生の取引トークンやアカウント情報は証跡に保存しない。

- [XcodeのStoreKitテスト設定](https://developer.apple.com/documentation/xcode/setting-up-storekit-testing-in-xcode)
- [ローカルテストとSandboxの違い](https://developer.apple.com/documentation/storekit/testing-at-all-stages-of-development-with-xcode-and-the-sandbox)

## 先行候補：米国の100コイン（2026年12月9日 JST 確認）

- App Store Connectで、アプリ本体は日本を含む173地域が「Available」。米国も「Available」。アフガニスタン・モロッコはAppleのコンテスト制限により対象外。
- 100コイン（`mushiverse.coins.100`）は承認済み。商品そのものの販売先は日本のみ。Appleの現行価格表では日本 ¥160、米国 $0.99。**米国価格は価格表上の値で、まだ販売していない。** 価格・販売地域とも変更していない。
- 商品のApple側の表示名・説明は日本語のみ。米国向けの下書き：表示名 **100 Gacha Coins** ／ 説明 **100 coins for the MUSHIVERSE gacha.** Apple側には未登録・未提出。次期版の画面自体は英語対応済み。
- 署名なしXcodeビルドと回帰テスト523件は[GitHubで合格](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/48191269711)。実際の米国ストアフロントとiPhoneでの付与・重複・返金は未確認。
- 本人限定テストは公開・審査とは別。独立した内部テスト用の配布経路を使い、公開に連動する `main` へ統合しない。米国への販売拡大は別判断とし、ローカライズ、表示要件、返金と監視の準備を確認した上で、承認された場合のみ100コイン1商品を対象にする。他の6品と既存の日本設定は維持する。

## 本人限定の実機確認（2026年12月9日 JST）

- 1.0.9（9942）の内部TestFlight：日本ストアでショップ起動、100コインのApple Sandbox購入完了、テスト用台帳への100コイン付与を確認。Sandbox返金の申請後、サーバー側で同じ購入の100テストコインが取り消されたことを確認。実課金ではない。
- 米国の実機確認は未実施。専用Sandboxアカウントを作成し、米国ストアを選ぶ。通常のApple Account自体の国は変更しない。[Appleのテスター作成手順](https://developer.apple.com/help/app-store-connect/test-in-app-purchases/create-a-sandbox-apple-account/)。
- 米国ストアで100コインが表示されない場合は、販売対象外の表示と無料利用への導線を確認し、購入は未検証として止める。表示された場合のみ、現地通貨とAppleのSandbox表示を確認して購入・付与・返金を確認する。この試験のために本番の商品の販売先・価格は変更しない。

## クラウドでの再検証（2026年12月10日 JST）

- 開発版 `3bcfb8b` に対して、課金表示とStoreKitのテストデータの検査10件、全回帰テスト525件、iOS向けファイル検査が合格。ドル価格をアプリが固定・換算せずAppleから受け取ること、商品なしと読み込みエラーを区別し、商品なしでは購入行を出さず無料ガチャを案内することをコードとテストデータで確認した。実機やiOSシミュレーターでの表示確認ではない。
- 米国用Sandboxテスターは作成済み。利用中のiPhoneにSandboxサインイン項目が出ず、Appleの米国ストアでの購入・返金は未検証。海外の本番販売は開始していない。

## 2026年12月14日　公開ストアの商品表示を再照合

この日付より前の日本限定という記録は当時の状態を示す。次の4ストアでは同じアプリIDの公開商品ページに全7商品が掲載されていた。通貨は各ページの表示を採用。StoreKitの購入、署名検証、返金の実機結果や全地域の法令適合性は別途確認が必要。

|コイン|[日本](https://apps.apple.com/jp/app/id6826061606)|[米国](https://apps.apple.com/us/app/id6826061606)|[英国](https://apps.apple.com/gb/app/id6826061606)|[シンガポール](https://apps.apple.com/sg/app/id6826061606)|
|---:|---:|---:|---:|---:|
|100|¥160|$0.99|£0.99|S$0.98|
|300|¥320|$1.99|£1.99|S$2.98|
|500|¥480|$2.99|£2.99|S$3.98|
|1,200|¥980|$5.99|£5.99|S$8.98|
|2,500|¥1,800|$9.99|£9.99|S$14.98|
|5,500|¥3,600|$22.99|£22.99|S$34.98|
|12,000|¥7,800|$49.99|£49.99|S$69.98|

米国・英国でも商品名が日本語で表示されていた。次回のストア更新では、商品説明の英語ローカライズを管理画面で確認する。この表は確認記録に限る。アプリの価格は引き続きStoreKitが返す値を表示する。

有料のランダムアイテムを扱う場合、購入前に排出確率を表示する。ゲーム機能拡大時には年齢区分アンケートの回答も見直す。[Apple審査ガイドライン 3.1.1](https://developer.apple.com/app-store/review/guidelines/#in-app-purchase) ／ [地域別の年齢区分](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)

地域別確認例として、EUのトレーダーに該当する場合は連絡先の確認・表示要件がある。ベトナムのゲーム配信についてAppleはライセンス番号と対応URLの掲載を案内している。アプリの実態・販売者の状況によって該当性が変わるため、これらの条件を満たしたとみなして地域を追加しない。[EUのトレーダー要件](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements) ／ [ベトナムのゲーム配信](https://developer.apple.com/news/?id=06h4gf33)

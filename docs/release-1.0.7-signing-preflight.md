# V47：iPhone内部テストの署名前準備

対象は既存のムシバース1.0.7（Bundle ID: `com.rikuto.mushiverse`）。審査中の1.0.6（9041）、本番、課金・LR販売ゲートを変更しない。

1. **ローカル準備。** 開発ブランチで `npm ci`、`npm run test:release`、`npm run ios:prepare`。署名なしのシミュレーターとiPhone実機は別。LinuxではiPhone用署名を行わない。
2. **既存のローカル署名が揃うMacだけ。** Xcode、解決済みSwiftパッケージ、既存Apple Development署名ID・プロビジョニングが必要。手元で使える次のビルド番号を確認・予約した上で、既存Team IDを環境変数 `APPLE_TEAM_ID` に指定し、`node scripts/archive-ios-1.0.7-local.mjs /absolute/outside-checkout/Mushiverse.xcarchive RESERVED_BUILD`。出力はリポジトリ外のみ。アーカイブを上書きせず、実物のBundle ID・バージョン・ビルド番号・署名を検証する。このスクリプトはアップロード・エクスポート・Apple認証鍵の読み込み・プロビジョニング更新を行わない。手元の条件が揃わなければ止める。
3. **既存CI署名経路は起動しない。** [main専用の署名ワークフロー](https://github.com/zeazzi244-jpg/mushiverse/blob/db10c4993001dd6c6326f79bf85ba23a681ecc0b/.github/workflows/ios-signed-archive.yml#L176-L202) の既定入力はローカル確認用ではない。エクスポート直後の要約に「No upload」と出ても、後続ステップで署名済みIPAをGitHubに保存し、App Store Connectにアップロードする。内部テストと審査候補のモードもAppleへのアップロードを伴う。承認前はどのモードも実行しない。開発ブランチに秘密設定を移さない。Xcodeやローカル署名IDがなければ、アーカイブは未作成として扱う。
4. **承認後だけ。** 署名済み成果、ビルド番号、対象アプリ、内部テスター限定を確認してから、承認された既存経路でTestFlightを使う。アップロード、App Store審査提出、正式配信、LR解放は別々の判断。LR実機は隔離アカウント・合成結果で確認し、本番発行はしない。

## 署名経路の復旧とシミュレーター確認
- 現行CIは[暗号化署名バックアップの特定アーティファクト](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/42912429942)（ID `13806334711`）に固定されている。GitHubメタデータで、失効予定は **2027年2月9日 07:12 JST** と確認した。これは成果物の期限であり、証明書の有効期限とは別。有効な別保管・代替経路は未確認。
- 次に署名経路を使う前に、期限と既存の管理された保管先を確認する。別保管を確認できない場合は、承認を得た管理者が既存の安全な保管先で復旧し、Appleへのアップロードなしでローカル署名を検証する。鍵やパスワードをチャット・Issue・コミットに添付しない。期限切れ・復旧未確認なら実機配布の準備は未完了とする。
- [開発コミット `ef13ff5` の署名なしシミュレーター成果物](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/47736153700) は **2026年12月14日 11:33 JST** ごろまで取得可能。CIでのコンパイル・梱包は確認済みで、起動・操作・iPhone実機の確認とは別。利用可能なMacで、隔離データまたはネットワークを切った状態で起動し、図鑑とアルバセラフ紹介を確認する。署名なし成果物はiPhoneにインストールできない。

関連：[iPhone実機チェックリスト](release-1.0.7-iphone-checklist.md)／[LR解放・停止・復旧手順](albaseraph-v46-operations.md)

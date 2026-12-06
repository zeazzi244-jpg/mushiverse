# V47：iPhone内部テストの署名前準備

対象は既存のムシバース1.0.7（Bundle ID: `com.rikuto.mushiverse`）。審査中の1.0.6（9041）、本番、課金・LR販売ゲートを変更しない。

1. **ローカル準備。** 開発ブランチで `npm ci`、`npm run test:release`、`npm run ios:prepare`。署名なしのシミュレーターとiPhone実機は別。LinuxではiPhone用署名を行わない。
2. **既存のローカル署名が揃うMacだけ。** Xcode、解決済みSwiftパッケージ、既存Apple Development署名ID・プロビジョニングが必要。手元で使える次のビルド番号を確認・予約した上で、既存Team IDを環境変数 `APPLE_TEAM_ID` に指定し、`node scripts/archive-ios-1.0.7-local.mjs /absolute/outside-checkout/Mushiverse.xcarchive RESERVED_BUILD`。出力はリポジトリ外のみ。アーカイブを上書きせず、実物のBundle ID・バージョン・ビルド番号・署名を検証する。このスクリプトはアップロード・エクスポート・Apple認証鍵の読み込み・プロビジョニング更新を行わない。手元の条件が揃わなければ止める。
3. **既存CI署名経路。** `.github/workflows/ios-signed-archive.yml` は main 専用。内部テストの入力はアップロードを含み、エクスポートのみでも署名済み成果をGitHubに保存する。開発ブランチに秘密設定を移さない。今回はこのワークフローを実行しない。ローカル署名IDやXcodeがない場合は、署名アーカイブを作成済みと報告しない。
4. **承認後だけ。** 署名済み成果、ビルド番号、対象アプリ、内部テスター限定を確認してから、承認された既存経路でTestFlightを使う。アップロード、App Store審査提出、正式配信、LR解放は別々の判断。LR実機は隔離アカウント・合成結果で確認し、本番発行はしない。

関連：[iPhone実機チェックリスト](release-1.0.7-iphone-checklist.md)／[LR解放・停止・復旧手順](albaseraph-v46-operations.md)

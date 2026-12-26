# 1.0.11 公開審査準備手順（未実行・本人確認必須）

2026-12-26 JST / MUSHIVERSE（既存 app ID 6826061606、Bundle ID com.rikuto.mushiverse）
この文書は運用計画と入力原稿であり、Appleへの変更・署名・提出・リリースを行うものではない。本人限定TestFlightの実機確認前は一般公開・審査提出・旧1.0.10の承認取消しをしない。

## 1. 状況（ASC GET-onlyで確認済み、実行時は再照合）

| 版 | ビルド／状態 | 扱い |
| --- | --- | --- |
| 1.0.9 | 10041 / READY_FOR_DISTRIBUTION（公開中） | 新版が安全に公開されるまで維持 |
| 1.0.10 | 10641 / PENDING_DEVELOPER_RELEASE / MANUAL | **公開しない**。承認取消しは別途許可・本人確認後 |
| 1.0.11 | 15441/15741等 INTERNAL_ONLY / App Store公開用版なし | 内部専用ビルドは審査用に転用不可 |

IAP7商品すべて APPROVED。旧・現行App Info 年齢12+、lootBox=true、gambling=false。お問い合わせ・プライバシーURLは双方HTTPS 200、既存1.0.9/1.0.10日本語メタデータに3D記載なし。最新の1.0.11メタデータ／新ビルドは未作成・未確定。
実データ根拠: read-only CI [51874303715](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/51874303715)（09:59 JST）。最新の候補本体は別途最終SHAを記録する。

## 2. 手動リリースまでのゲート

### A. 本人限定確認（先行・公開なし）
- [ ] 最終統合コミット SHA とCI run ID、同じ SHA の全必須 release/browser/native/IAP safety gate 成功を記録。過去の成功は代用しない。
- [ ] iOS署名は本人限定既存ブランチ・内部専用フラグのみ。実ASCの INTERNAL_ONLY/VALID/owner-only groupを確認。招待・外部グループ・公開リンク追加なし。
- [ ] 本人iPhone 12 Pro Maxで更新ビルド番号を確認。既存カード・コイン・アカウント・購入履歴を保持し、ログアウト／削除／実購入は不要。
- [ ] 2Dカード1対1、10秒じゃんけん、双方確定で即勝負、CPU手非公開、HP0 KO、報酬1回。準備/通常/危機/ボス/GOLDEN原本音、HOME/カードLucky Turn、ミュート・背景復帰、画面離脱時音停止を試す。
- [ ] ガチャ1/10回UI、排出率表示（抽選ボタン手前、Shop購入手前、LR条件）、確定演出、既存所持データを確認。必要な検証はfixture/Sandboxのみ、本人資産を試験のために減らさない。
- [ ] アカウントの30回SR以上/100回SSR以上保証は、現状サーバー未適用。隔離SQL/ブラウザ成功は本番適用の証明ではない。本番移行は既存データ保護・個別承認・再検証が必要。**この公開候補の保証要件が未完なら審査・公開を停止する**。端末ルートのみの保証を全体の保証と誤認させない。

### B. 新しい審査用ビルドを準備（A合格後、別途承認）
- [ ] mainへのpush（Pages自動公開がある）や旧release-triggerは触らない。最新の本人確認済みソースから独立のレビュー候補枝を作り、署名可能なexact SHAとCIを固定。本人確認版と同じ機能／資産／安全条件、署名・配布用設定の差分だけを監査する。
- [ ] 現行署名workflowは審査用uploadをmainだけに許可。したがって今は独立枝から審査用署名できない。必要なら別許可のもと、**一つの明示的なreview-only枝・workflow_dispatchのみ・review_candidate_upload=true・review_candidate_version=1.0.11・内部ﾃｽﾄ各ﾌﾗｸﾞ=false・exact SHA全CI成功**を加える。既存owner-only内部署名gateを緩めず、review branchでは通常のTestFlight/署名経路禁止。restore-ios-signing側も同じ狭い条件。テスト成功前に秘匿署名素材へアクセスしない。
- [ ] [ios upload version gate](../scripts/check-ios-upload-version.mjs) が現在の承認済版1.0.10より新しい1.0.11を照合すること、ビルド番号が既存の1.0.11 train内で新規であること。テスト用定義で購入を無効化している場合は、一般版と同じIAP・安全条件を確認してから本人確認に戻す（購入機能を裏で変えない）。
- [ ] 既存review_candidate_uploadの「uploadのみ」で新 APP_STORE_ELIGIBLE ビルドをアップロード。App Store審査提出・公開API、main→Pages展開、外部TestFlight／パブリックリンク、追加費用はすべて禁止。build VALID、1.0.11 train、署名、暗号輸出情報、アプリID、対象build番号、既存owner-onlyグループ（自動参加有無含む）をASC GETで照合。Uploadは公開でも審査提出でもない。

### C. 1.0.10を公開せず、1.0.11へ審査を切り替える（A/B合格後、旧承認取消しに別途許可）
Apple公式では一般版の新規version作成には現行版が配信可能状態である必要があり、Pending Developer Releaseの未公開版は審査・公開プロセスから取り除ける。よって以下を採る。旧1.0.10のRelease This Versionは絶対に押さない。

1. ASC既存アプリで1.0.9の公開状態と1.0.10 PENDING_DEVELOPER_RELEASEを再確認、既存審査済みの内容・メタデータの控えを安全に確保する。
2. 本人の明示承認が得られ、Bの新buildが用意できた場合のみ、1.0.10版詳細の **remove this version from review（審査から取り除く）**。Apple公式上、状態は Developer Rejected になり、従前の審査承認は失われ、再審査が必要。アプリ全体の削除・販売停止ではない。
3. Developer Rejectedで版が編集可能になったことを確認。新規1.0.11版作成UIが提供されれば同じAppレコードで作成。未公開1.0.10版の枠だけが編集可能な場合は、Appleの版変更機能で versionString を1.0.11へ修正できる可能性がある（公式APIはversionStringを更新項目に明示）。実際の資格／許可は未実行・未検証。版番号編集が不可能または状態矛盾なら、Publishや削除で迂回せずAppleサポートへ正式照会する。アプリレコードの削除や公開中1.0.9を停止しない。
4. 1.0.11の **APP_STORE_ELIGIBLE** 新buildを紐付け、日本語の更新文、説明、最新2D画像、対象年齢、プライバシー、サポート、データ削除、審査アクセス情報を確認。実機・本番の未確認機能を記載しない。
5. リリース設定は必ず **MANUAL（手動）**。Automatic・Scheduledは禁止。Add for Reviewはdraft追加に過ぎないが、Submit for Reviewは外部審査提出となる。本人確認と最終承認の記録後のみ提出可能。Appleへの送信前に最終build/metadata/Manualを照合する。
6. Apple承認後も Pending Developer Release で止める。実機・本番安全確認およびユーザーの公開指示を再確認してから、対象1.0.11だけ手動公開。Phase releaseでも手動ダウンロード可能なため内部テスト代用にしない。公開後は旧版に戻せないため、不具合は新しい修正版の審査で対応する。

## 3. 日本語入力原稿（ドラフト・実装確認後に採用）

### このバージョンの最新情報
- カードを選んで楽しめる1対1じゃんけんバトルの画面と操作を改善しました。
- 体力ゲージやダメージ、必殺技の演出を見やすく調整しました。
- バトルやガチャの音楽・効果音を改善しました。
- カードコレクションやガチャの表示、アプリの安定性を改善しました。

※ 実機とexact buildで未確認の項目は提出原稿から除外。3D／未提供の天井・SNS報酬・仮機能は記載しない。

### 審査メモ（入力前に確定するドラフト）
> 本アプリは架空の昆虫カードを収集して1対1じゃんけんバトルを楽しむゲームです。既存Appレコードの更新版で、バトルは2Dカードイラストを使用します。
> テスト手順：ログイン後、ホームの「バトル」からカードを1枚選択し、対戦開始。グー・チョキ・パーを選んで進行します。ガチャは「ガチャ」から確認でき、旧端末保存コインとアカウントコインの区別・基本排出率・LR在庫条件を表示しています。
> 課金商品は既存の消費型ムシコイン7商品で、購入済みコインとカード情報は保持されます。新しい外部決済はありません。特定カードの入手を保証するものではありません。
> 審査用ビルド: [確定番号]、本人実機結果: [確認済み日付・項目のみ]。
> 30/100回保証: [アカウント本番導入と端末双方の事実を確認してから正確な説明に置換。現時点はアカウント未適用、端末のみ。未確認のまま提出しない。]

審査用アカウントが必要な場合は専用テスト情報をApp Store Connectの保護された審査用欄だけに入力。実利用者のメール・パスワード／課金履歴をGitHub本文やログに残さない。審査用アカウントを用意できない場合は提出停止。レビュー用資料と動画は現行2Dの実画面のみ。

## 4. Apple公式手順（2026-12-26閲覧）
- [未公開の審査済み版を審査・公開プロセスから取り除く](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/remove-a-submission-from-review/)
- [既存アプリで新版を作成する前提](https://developer.apple.com/help/app-store-connect/update-your-app/create-a-new-version/)
- [版の変更項目（versionString、releaseType）](https://developer.apple.com/documentation/appstoreconnectapi/appstoreversionupdaterequest/data-data.dictionary/attributes-data.dictionary)
- [新しいビルドのアップロード](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
- [審査するビルドの選択](https://developer.apple.com/help/app-store-connect/manage-builds/choose-a-build-to-submit/)
- [審査提出とdraftの区別](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/)
- [手動リリース設定と公開](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/)
- [App Review Guidelines 3.1.1（事前の確率開示）](https://developer.apple.com/app-store/review/guidelines/)

## 5. upload-only 専用枝の準備結果（11:27 JST、未署名）
- 候補: dev/rikuto2-card-rarity-review-upload-20261226 / 1dd4886193105cc556288c57674cfa221a90265e。親は本人限定候補5248619fc0a9c44953c7ea2ef1a903c2520c5081。変更は署名・検査・テスト6ファイルのみ、runtime/asset差分なし。exact CI [51883632367](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/51883632367) release 900/900・browser全検証成功。
- 未実施の署名実行は本人実機確認後、統括から個別指示を受けること。manual dispatch時の入力は review_candidate_upload=true, review_candidate_version=1.0.11, battle_internal=false, net_receipt_internal=false, sandbox_refund_internal=false, review_owner_verified_sha=実機確認した内部source SHA, review_owner_verified_build=実機確認した内部build番号。未確認の値を入れない。review候補が本人版の確認済みsourceと異なる場合は停止（許される差分は6ガード/testファイルのみ）。
- gateは本人内部署名のexact SHA/Workflow/成功run_numberとattemptからbuild番号を計算・照合し、owner preflight/assignment stepの成功も確認。最新review候補exact CI の全release/browser必須工程が成功していなければ秘匿署名素材へ進まない。実機操作自体は自動証明できない。
- ASC GET-only audience preflightを署名前・upload直前・upload後に実行。公開中1.0.9、未公開1.0.10/MANUAL、1.0.11公開版なしを要求。全内部グループがAccount Holderのみ、外部・公開リンク・個別配布は不可。候補buildがAPP_STORE_ELIGIBLE/VALID/1.0.11/未配置でなければ保留、誤公開・自動配布で迂回しない。
- [実ASC読み取り 51883860538](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/51883860538) は11:27 JST時点で内部group 1、外部0、公開リンク0、owner以外内部0、1.0.10保留継続を確認。同時点で最新内部署名/本人実機確認をまだ終えていないこととは明確に区別。

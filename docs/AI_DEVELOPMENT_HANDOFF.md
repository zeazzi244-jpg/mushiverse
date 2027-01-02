# MUSHIVERSE 開発引き継ぎ書｜AI・通信・充電中断からの再開

更新日: 2026-12-28 (JST)
用途: りくと2、ChatGPT、その他の開発担当が、中断後に既存作業を安全に再開するための共通入口。

> **重要**: この文書は作成時点のスナップショット。再開時は必ずGitHubの最新ブランチ・コミット・PR・CI・配信状況を再取得する。推定進捗を実測と混同しない。実装済みと配信済みを混同しない。

## 1. 作業対象（新規アプリを作らない）
- GitHub: https://github.com/zeazzi244-jpg/mushiverse
- 開発ブランチ: `dev/online-three-modes-20261227`
- 開発PR: https://github.com/zeazzi244-jpg/mushiverse/pull/89
- 本書作成直前に確認したHEAD: `a22514fe250ef34b854b6663b230e66d9a743416`
- Supabase Project ID: `jhowxtdemlsmetcwhekr`
- iOS Bundle ID: `com.rikuto.mushiverse`
- ユーザーの操作環境: iPhoneのみ。追加費用を発生させない。
- りくと2がチュートリアル実装を進行中。同じファイルの同時編集は避け、作業前に最新コミットと変更ファイルを確認する。

## 2. 現在の優先順位
1. **初回チュートリアル完成**: 新規ユーザーへランダムNカード1枚を一度だけ配布、カード能力・得意手説明、CPUとの1対1バトル、10秒じゃんけん、HP・ダメージ・必殺技・KO、終了後の招待コード入力/スキップ、正規条件の双方へ無料50コイン、完了記録と中断再開。
2. **開発者専用チュートリアル再プレイ**: ホーム→詳細設定から何度でも体験。サーバー側の安全な権限判定。カード・コイン・経験値・初回完了記録の再付与/変更禁止。
3. **音響の完成**: ガチャとカード画面のBGM音量改善。ホーム→詳細設定→サウンドにBGM/効果音ON/OFF、ガチャ/カード個別音量、設定保存。チュートリアルはカード配布/説明/バトル/ピンチ/勝利に適切な音楽を適用。
4. **ガチャ豪華演出**: モンスト/パズドラの期待感を参考にした独自演出。木製筐体→ハンドル→カプセル排出→拡大→タップ開封→カード。10連は1個ずつ、未開封レア度非表示、SSR金雷、LR虹色の専用演出。抽選/付与/IAPを変更しない。
5. **オンライン対戦**: CPU、自由文字列の合言葉によるフレンド勝負、ランクマッチ。カード1枚編成、2D、10秒同時じゃんけん、両者選択後は即判定。
6. **世界向け集客・収益化改善**: 安全な配信後に着手。既存の価格や確率を勝手に変更しない。

## 3. 決定済み音楽・デザイン
- **カード画面BGMは「HEAVY METAL × EDM」へ全面刷新**。重いギターリフ、ドラム、低音、ダークなシンセ。150〜165 BPM目安、自然なループ、音割れなし、追加費用なし。現行カードBGMは不採用。
- ガチャ採用BGM: `GUITAR × EDM FUSION V4`（既存の採用済み音源を保持）。
- バトル採用BGM: `BATTLE METAL × EDM V1`。HP低下: `LAST STAND METAL × EDM`。
- 全画面は黒基調。バトル赤、ガチャ金、カード紫。カードのまま戦う2D方式。3D化は行わない。
- ガチャは豪華にしても、抽選確率・天井・購入処理・コイン消費を演出から独立させる。

## 4. 直近の確認済み技術情報
- 作成時点でPR #89はopen、HEADは `a22514fe`。
- HEAD `a22514fe` に対して確認したGitHub Actions: First partner durable receipt、Online unified V2、Billing and release regression checks、Billing and release safety、Developer tutorial replay isolated mobile QA、Verify release scripts、Referral tutorial isolated transaction and mobile、Generate iOS Xcode project は success。
- CI成功はTestFlight配信や実機検証の証拠ではない。最新TestFlightビルド・Apple処理状況は別途確認する。
- 既存の関連ファイル例: `js/first-partner-tutorial.mjs`, `js/solo-tutorial.mjs`, `js/battle-v1-preview.mjs`, `js/referral-rewards.js`, `tests/solo-tutorial.test.mjs`。編集前に現行内容を読む。
- 以前の作業コミット例: `a34e2bc`（報酬なし練習状態）、`b8bd44e`（練習テスト）、`181d31c`（バトル画面から練習を呼ぶ処理）、`6611c4e`（練習時の初回完了記録保護）。**現行HEADで実装が維持されているか必ず確認**。

## 5. 絶対に守る安全条件
- 既存ユーザーのカード・コイン・購入履歴・返金履歴を削除/初期化しない。
- 本番のApple IAP、購入署名検証、ガチャ抽選確率、サーバー資産を無断変更しない。
- 招待報酬・初回カード配布・ガチャ付与の二重処理を防ぐ。
- テストを削除/無効化して成功に見せかけない。
- 追加の有料サービス/API利用は禁止。既存の採用済み音源を優先する。
- 秘密鍵、トークン、個人情報をGitHubへ記載しない。
- 他AIが編集中のファイルを無確認で上書きしない。必要なら独立ブランチ・別ファイルで作業する。
- 実機未検証、配信未確認、テスト未実行は明確にそのまま報告する。

## 6. 中断後の再開手順（AI担当用）
1. リポジトリとPR #89を開き、最新HEAD、mainとの差分、未マージPR、変更中ファイル、CIを確認。
2. この引き継ぎ書と最新のコミット/PR説明を読み、**本書作成後の進展を優先**して更新。
3. 最優先の未完了項目を1つ選び、コード修正→関連テスト→コミットまで進める。できれば小さなコミットで中断耐性を確保。
4. 既存データや課金を守る回帰テストを実施。CIが通るか確認。
5. 必要なiOSビルド・TestFlight配信準備を進める。ただし実際のAppleアップロード完了は証拠を確認してから報告。
6. 終了時は「実際に変更したファイル／コミット／テスト結果／未完了／次の一手／推定進捗％」を簡潔に報告し、この文書を更新する。
7. 電波断や利用上限で途中終了した場合、**コミット済みの成果だけを確定済みとして扱う**。未コミット変更の存在は推測しない。

## 7. 次のAIへの短い再開指示
> `zeazzi244-jpg/mushiverse` の `dev/online-three-modes-20261227` にある `docs/AI_DEVELOPMENT_HANDOFF.md` を読み、PR #89・最新コミット・CIを確認して、最優先の未完了項目から既存資産を守りつつ実装・テスト・コミットを再開してください。過去の進捗報告より最新のGitHub実態を優先し、追加費用・本番資産変更・テスト無効化は禁止。最後に実績と残作業を報告してください。

## 8. 進捗の扱い
以前の会話でチュートリアル関連を約81%と推定したが、**これは実測値ではなく現在の達成率を保証しない**。最新のテスト・UI・TestFlight実機確認に基づいて担当AIが再評価する。

## 9. 進捗ダッシュボード（2026-12-28時点・推定）
| 項目 | 進捗 | 根拠・注意点 |
| --- | ---: | --- |
| 開発引き継ぎ書 | 100% | GitHubへの保存を確認。以後の継続更新は別途必要。 |
| 初回チュートリアル | 約95%（推定） | 17641本人限定配信確認・全CI合格。本人iPhone再確認・初回配布/招待の本番導入が残る。 |
| ガチャ演出リニューアル | 約96%（推定） | 独立候補c7d8d54・全CI988/988・Gemini監査合格。実機未検証・未配信。 |
| オンライン対戦3モード | 約45% | 暫定推定。2端末実機での正式リリース品質は未確認。 |

**進捗報告ルール**: 毎回「確認時点／全体進捗（推定なら明記）／各優先機能の％／今回の完了事項／未完了事項／次の一手／最新コミット／CI・TestFlightの確認結果」を短く記録する。上の数字は今後の開発成果を保証せず、実装・テスト・実機確認の証拠に応じて更新する。数値が未検証なら「未測定」と書く。AIが新しい作業を完了したら、同時にこの表を更新する。

## 10. 直近実績・次の一手（2026-12-28 09:23 JST）

**今回のチュートリアル／再プレイ／音響改善の進捗：推定95%。本人限定TestFlight配信準備：100%（配信を確認済み）。** 以下は検証結果と推定の区別を明確にしたスナップショットであり、一般公開済みという意味ではない。

| 項目 | 状況 | 残作業 |
| --- | --- | --- |
| 初回チュートリアル | 隔離DB・モバイル完走、再開、二重付与防止検証合格 | 本番RPC・招待DBは未配備/無効。承認後に安全に導入し新規実機完走を検証 |
| 本人専用再プレイ | 実装・権限設定済み、iPhone相当2サイズの各2回のKO再プレイで資産・初回記録不変 | 17541の本人iPhoneで確認 |
| 音量/サウンド設定 | 実装・統合CI合格。初期ガチャ55%、カード52%、BGM/SE個別、上限付き | 実機で音量確認。別途決定済みのカードBGM全面刷新（HEAVY METAL × EDM）は未実装 |
| ガチャ演出リニューアル・オンライン | 今回の統合では既存機能維持の回帰のみ。追加仕様の達成率は未測定 | 専用の次工程で検証 |

### コミットと検証の証拠
- PR #89 チュートリアル再プレイ実装: `a22514fe250ef34b854b6663b230e66d9a743416`。既存PRのCI全合格。 [再プレイQA](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52188612031)
- 17441互換の実配信候補（PR89は旧ベースなので直接署名しない）: `f387d5b22efb72606629c93061c8f6414c44ccb2`、`dev/rikuto2-card-rarity-tutorial-replay-sound-20261228`。主な変更: `js/first-partner-tutorial.mjs`、`js/developer-tutorial-replay.mjs`、`js/battle-v1-preview.mjs`、`js/central-sound-settings.js`、`js/screen-ambience.js`、`js/battle-sfx.mjs`、iOS音響ブリッジ、関連CSS・テスト。
- [本人限定branchの回帰CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52189869433): 985/985合格、失敗0、スキップ0。400カード実画面と全モバイル検証も成功。[再プレイQA](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52189869367)。[同一アプリソースのiOS非署名ビルド](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52189027717)成功、承認済み7音源のバイト一致。重複した非署名実行はキャンセルされたがアプリソースは同一。
- [署名CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52192844011)で1.0.12（17541）Apple VALID・INTERNAL_ONLY・READY_FOR_BETA_TESTINGを確認。直後のグループ確認が一時HTTP 422となったため再アップロードせず、[既存ビルドの再確認CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52194296054)でAccount Holderのみのグループへの割り当てを成功確認。外部テスター配信・一般公開・審査提出なし。
- 本人専用再プレイ権限だけ本人の明示承認に基づきサーバーで設定、対象1件確認。カード/コイン/IAP7商品/購入・返金履歴/初回記録は変更していない。新規ユーザー初回配布・招待報酬の本番導入は未承認につき保留。

**次の一手:** 本人はTestFlight 17541でホーム→詳細設定→「チュートリアルをもう一度遊ぶ」を確認する。開発側は新規配布・招待の本番導入計画を分離し、明示承認・安全確認完了までは有効化しない。既存審査/一般配信候補に非干渉。カードBGM刷新と新ガチャ演出は別の候補ブランチで後続実装する。


## 11. 直近実績・次の一手（2026-12-28 11:24 JST）

**優先：17641本人iPhoneで4ターン勝利を確認。** 17541で26ターン敗北・再挑戦なしを実機で確認したため、初心者100%勝利型へ変更。初回と開発者再プレイの専用ルートのみ、グー→チョキ→パー→必殺技KO。誤操作は選び直し、10秒経過は再設定、プレイヤーHP不変、最後以外はCPUがKOされない。通常戦の算出・カード/コイン・XP・購入歴・IAP・本番DBは非干渉。
- コミット `bbb95a2332695a7af60296c1e7d6e0e03e6b948a`、`dev/tutorial-guided-victory-20261228` / 署名branch `dev/rikuto2-card-rarity-internal-20261226` 同一SHA。回帰987/987、失敗0・スキップ0、400カード×3得意手×2レベル=2400条件、初回/再プレイ実画面成功。[隔離CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52202326717)・[再プレイCI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52202326693)・[署名branch CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52203517106)。ユーザー報告のGemini独立監査条件を満たした。
- [署名・配信CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52207643272) 成功。1.0.12（17641）Apple VALID、INTERNAL_ONLY、IN_BETA_TESTING、外部NOT_APPLICABLE、Account Holderのみのグループ割当確認済み。11:09本人の明示再承認後に本人限定配信だけを実行。一般公開・本番DB・16841・ガチャV2未変更。本人iPhoneのインストール・勝利はまだ確認されていない。
- ガチャV2隔離枝 `dev/rikuto2-card-rarity-gacha-cinema-v2-20261228`、`c7d8d54a57298d34a8cc4230535095e7d7e283b5`、[全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52202926470) 988/988、失敗/スキップ0、[署名無しiOS](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52202566567) 同一Swiftソース合格。[変更19ファイル](https://github.com/zeazzi244-jpg/mushiverse/compare/f387d5b22efb72606629c93061c8f6414c44ccb2...c7d8d54a57298d34a8cc4230535095e7d7e283b5) に抽選・天井・価格・IAP7・残高・購入履歴の差分なし。10連秘匿→順番タップ、SKIP後追加消費なし、レア別タイミング、LR専用演出、Guitar×EDM音響テスト成功。Gemini監査合格（ユーザー報告）。未配信、実機60fps/サイレントスイッチ未確認。本人の新たな承認前に署名branchへ混ぜない。
- **次の一手**：本人はTestFlight 17641へ上書き更新し、ホーム→詳細設定→「チュートリアルをもう一度遊ぶ」で4ターン必殺技勝利・誤操作救済・カード/コイン/XP不変を確認。初回カード配布・招待報酬の本番スキーマと有効化は未承認につき保留。カードBGM全面刷新も別工程。実機・本番導入の完了をCI成功と混同しない。


## 12. 自由選択・効果音改善と配信（2026-12-28 11:58 JST）
- 本人は17641で4ターン勝利を確認したが、他の手を押しても反応が分かりにくいと指摘。3手自由タップ、正誤問わず採用済み3種SE、誤選択時も両手とRPS結果表示、HP・ターン・資産不変で10秒やり直し。正解4回で必殺技KO、効果音OFFを尊重。
- `5a9d0a0e0a0a7a77ee9849f510f40a7ef1439573`（`dev/tutorial-guided-victory-20261228` および本人限定署名branch同一）。[隔離CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52209791565)と[再プレイ](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52209791593)全成功、987/987・失敗/スキップ0、400カード×3得意手×2レベルの2400条件、初回と再プレイの実画面タップ・音響検証成功。[署名branch CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52210848923)・[再プレイ](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52210848913)全成功。
- [署名配信](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52212306035)全成功。1.0.12（17741）Apple VALID / INTERNAL_ONLY / IN_BETA_TESTING / external NOT_APPLICABLE、Account Holder-onlyグループ割当確認。本人iPhone確認は未完了。公開・審査提出・本番DB・資産・IAP7・16841は変更なし、ガチャV2は隔離未配信、年齢指定13+はユーザーの決定で維持。
- 配信100%（実測）、初回本番導入・本人実機含むチュートリアル全体約95%（推定）。次の一手：本人が17741へ上書き更新、3手タップ・SE・誤操作の結果とHP不変・4回成功の必殺技KOを確認。未承認の本番初回配布・招待導入には触れない。


## 13. 初回カード・招待報酬のサーバー証明（2026-12-28 12:18 JST）
- 12:04 JST 本人が17741の自由選択・効果音チュートリアルの実機確認完了を報告した（「できていた」）。
- 初回・招待の隔離候補 `dev/rikuto2-card-rarity-onboarding-proof-20261228` / `8ebe116263ff637947031008fc7456ea0756d028`（17741を起点）。新規アカウントに対する初回Nカードの冪等付与と、サーバー側4ターン手順証明（認証・順序・必殺技・再送・中断復帰）、招待報酬の証明必須・双方50無料コイン原子的付与を実装。手順証明は人間操作の絶対証明ではない。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52214883557) 全3ジョブ成功、988/988、失敗・スキップ0。全400カード・ブラウザ回帰成功。[初回SQL](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52214883554)、[招待SQL](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52214883562)、[再プレイQA](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52214883555) 成功。同時請求・二重付与・既存資産保護も合格。
- 本番確認は読み取り専用。初回/招待の必要スキーマ・RPCは未導入。コード・CI完了、本番導入と新規ユーザーの実機検証は未完了。次は本人承認の上でスキーマのみOFFで準備、互換クライアントとEdgeの承認・検証・有効化は別工程。本番DB・既存資産・IAP7・16841・公開・ガチャV2は未変更。旧クライアントでは証明RPC未実装のため稼働させない。

## 14. 本番スキーマのみ導入（2026-12-28 12:20 JST）
- 12:19 JST本人の明示承認「許可します」（OFFのまま追加）後、`onboarding_referral_proof_disabled_20261228` migration 適用成功。8ebe116の2 SQL候補を同時導入、最後に無効・空の証明/報酬テーブルを検証。既存テーブルの直接DMLは実行していない。
- 本番再読取: onboarding/referral とも enabled=false、partner/proof/identity/code/claim/ledger/attempt 全0、9テーブルRLS有効、anon/auth直接アクセス0、初回RPCはauthenticatedのみ、紹介RPCはservice_roleのみ。既存のカード/抽選記録/有償・無償ウォレット/購入履歴/IAPカタログ/課金設定等13テーブルの前後全行指紋一致（カード排出記録362、IAP7商品を維持）。
- Supabase security advisor: 当該privateテーブルは直接アクセス禁止のため「RLSポリシーなし」INFOは設計通り。初回3RPCの認証済SECURITY DEFINER警告は明示auth.uid、確認済アカウント・所有者限定、空search_path、anon/service権限なしをSQL・隔離CIで検証。現段階は機能OFF。
- 未導入: referral Edge、HMAC秘密/保管・削除方針、正式月次上限、互換クライアントの署名/実機、一般向け有効化。既存の審査/公開、署名branch、ガチャV2、課金・ユーザー資産は非干渉。起動スイッチは別承認までOFF。

## 15. 月次上限・招待停止アカウント検証（2026-12-28 13:00 JST頃）
- 隔離枝 `dev/rikuto2-card-rarity-referral-monthly-20261228` commit `acce4a679372c08cae736f5675f9759e29da8c7d`（8ebe116起点、4ファイル内容完全一致）。月10人（UTC暦月）、前月の履歴再送と当月上限、招待者・被招待者のBAN拒否を実装。既存50+50原子的決済・並列再送・課金/既存資産保護維持。新SQL `supabase/candidates/referral_monthly_guard_v2.sql` は既存候補の関数置換だけで、rolloutの変更を含まない。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52219880186) 3/3ジョブ成功、988/988、失敗0、スキップ0、400カードと全実ブラウザ成功。[招待専用CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52219880132) 実PostgreSQLの同時請求・月跨ぎ・BAN・資産保護および実モバイル成功。
- 本番の既存基盤はOFFのまま。新upgrade SQL未適用、referral-rewards Edge未登録（read-only一覧確認）、秘密未設定。次は明示承認で月上限SQLと無効状態Edgeのみ準備。HMACを生メールとして保存しない。退会後の不正対策用疑似識別子・報酬履歴の保持期限は正式な利用者向け方針と技術検証が必要。未承認の機能ON/配信、一般公開、既存資産・課金・16841・ガチャV2/V3への変更なし。

## 16. 月上限と招待APIの無効状態準備（2026-12-28 13:31 JST）
- 本人が「OFFのまま準備を許可」と明示承認。migration `referral_monthly_guard_disabled_20261228` を適用、月10人(UTC)とBAN拒否を含む関数置換を確認。既存の初回・招待rollout双方false、partner/proof/identity/code/claim/ledger/attemptすべて0。SQLの無効RPC確認は `unavailable`。直接client/anon実行不可、service_roleだけ許可。
- 新Edge `referral-rewards` v1をJWT認証必須で配置。acce4a6のindex.tsとidentity.mjsをread-back完全一致確認。既存21 Edgeのversion/source fingerprintは不変。新規Edge配信状態ACTIVEは配置済みの意味で、報酬機能はDBのOFFにより停止。HMAC秘密・開放時刻・Edge有効化の設定変更なし。実HTTP認証・新規ユーザー実機は未検証。
- 本番既存資産等13テーブルの前後全行指紋完全一致。課金7商品・審査16841・ガチャV2/V3・既存ユーザーのカード/コイン/購入履歴に影響なし。CI988/988、実ブラウザ・隔離PostgreSQL成功（第15節）。一般公開や新TestFlightの配信は行っていない。次工程は保持/削除方針と互換クライアント、明示承認のもとで安全な本人限定実機試験。実報酬ONは別承認まで禁止。

## 17. 本人限定 初回〜招待テスト・三手SE・対戦HUD（2026-12-28 15:18 JST）
- 13:36本人承認の仮Nカード→実4ターン勝利→招待入力・仮50+50・重複0・skip、13:39三手SE約2.1倍振幅（上限、連打対策、BGMダック、OFF尊重）、13:45両者の公開得意手/つよさをCPU/初回/本人再生/合言葉/ランク/フレンドのプレイ・決着で常時表示。現在の選択は秘匿、戦闘計算式無変更。最終 `d07b5171aca860130a0259fdf15195c2a669c065`、隔離 `dev/rikuto2-card-rarity-onboarding-pilot-20261228` と本人署名枝完全同一。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52227048564) 988/988失敗/skip0、全ブラウザ/400カード。[実DBオンライン3/3](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52227048545)成功、[署名枝全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52228666462)、[native unsigned](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52228666447)、[owner replay](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52228666434)、[初回SQL](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52228666473)、[招待SQL](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52228666511)成功。本人権限read-only確認1有効アカウント、初回/招待rollout双方false。
- [署名と配信](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52229762814) 初回17841はexport/upload長時間停滞後failure、Apple read-onlyで17841未掲載確認（3回、最終15:07:56）し同一workflowのfailed jobだけ再実行。attempt2 job161537884940成功、1.0.12（17842）Apple EXPORT SUCCEEDED / VALID / INTERNAL_ONLY / IN_BETA_TESTING / external NOT_APPLICABLE / Account Holder-only groupのみ確認。本人端末インストールは未確認。実カード/コイン/XP/初回履歴を変更せず、公開・審査提出・本番機能ON・16841・他AIガチャを変更していない。
- 次の一手：本人は17842を上書き更新、サインアウトせずホーム→詳細設定→「初回・招待のテスト（本人限定）」→必殺技KO→「テストコードを入れる」→「テストで受け取る」。仮+50/+50、実残高不変、三手音量と得意手/つよさ確認。新規プレイヤーXP表示は別候補で検証中、17842には未収録。
- 15:05 JST本番read-only集計：登録8・認証済6・直近7日ログイン3・本日新規0（ダウンロード数ではない）。

## 18. プレイヤーLv・バトルXP（2026-12-28 15:29 JST）
- 本人決定：ホームの収集Lvを撤去し、既存のバトルXPによるプレイヤーLvへ。隔離候補 `dev/rikuto2-card-rarity-player-xp-20261228` 最終 `de3139df4d5f37db2aebdfcb9269a0625b12c5e4`（17842 d07b517起点）。既存owner別端末保存を引継ぎ、100XPごとLv上昇・最大100、バトル後即時表示更新。収集数・収集率・収集達成・既存XP計算/報酬は維持。ガチャ/初回・再プレイのXP追加なし。サーバー移行なし。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52238234233) release/browser/card-front 全3ジョブ成功。989/989合格・失敗/skip/cancel0、全400カード、320/390/428実ブラウザ、所有者分離・既存経験値・バトル後更新・ガチャ非加算確認。旧収集レベルUIの2件は正式仕様の「収集Lv非表示・達成維持」に沿って更新、テスト無効化なし。
- コード・CI 100%完了（実測）。本人限定TestFlight 17842には未収録、次版署名・配信・実機確認は未実施。次版は本人の明示承認後。一般公開・本番DB・課金/IAP7・実資産・審査16841・他AIブランチを変更していない。

## 19. 17842 本人限定実機確認（2026-12-28 15:52 JST）
- 本人iPhoneでストーリー1階勝利、結果+20XP、バトルLv12→12をスクショ確認（旧ホームXP3900は収集XP）。通常開発者練習は4ターンVICTORY、HP96/96、CPU HP0/60、両者得意手・強さを確認。本人限定の別入口「初回・招待のテスト」からランダムNカード紹介→勝利→招待テスト画面を本人スクショ確認、15:51本人「うけとれた」、実カード/コイン残高確認依頼後15:52「大丈夫そう」と報告。音量の実機評価・再送防止の本人実測は別。実報酬OFF、一般公開/本番資産未変更。
- 次版XP候補de3139dの本人限定配信を15:36本人が明示承認。署名枝CI3件全成功、15:49 [署名run #178](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52242492991) 開始。署名/Apple配信結果は確認中、未配信扱い。

## 20. XP版 本人限定TestFlight配信完了（2026-12-28 15:58 JST）
- `de3139df4d5f37db2aebdfcb9269a0625b12c5e4` 署名枝fast-forward、[署名枝全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52240874506)、[再プレイ](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52240874419)、[native unsigned](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52240874511) 成功。隔離CI 989/989・失敗0、実画面/全400合格。本人15:36配信承認範囲を厳守。
- [署名run #178](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52242492991) job161554962961 成功（06:55:38 UTC EXPORT SUCCEEDED、06:58:02 VALID、INTERNAL_ONLY、IN_BETA_TESTING、external NOT_APPLICABLE、06:58:06 Account Holder-onlyグループのみ確認）。1.0.12（17941 Apple 本人限定）配信完了、iPhone実機未確認。
- 次：17941上書き更新（再ログイン・再インストール不要）、ホーム上部プレイヤーLv/XP→通常ストーリーまたはCPU1戦→XP上昇確認。3900は旧収集XPであり直接加算されるわけではない。ユーザー通知済み。一般公開・16841・本番DB・課金/資産・他AIガチャ変更なし。

- 16:13 JST 本人が「ふえたよ」と報告し、17941のホーム上部バトルXP増加を実機確認。コード・CI・本人限定配信・本人実機確認完了（実測）。一般公開・本番の招待報酬ONは別工程。

## 21. V5ガチャ隔離統合候補（2026-12-28 16:38 JST）
- 16:18本人指示「v5つくろうよ」。別AI `dev/gacha-v5-presentation-20261228` のV2 c7d8d54は保持し、実機確認済み17941 `de3139d` を起点に `dev/rikuto2-card-rarity-gacha-v5-integration-20261228` / `1b398ac7b01a1eb38ed082fc5d7eef8ebc39193b` を作成。V5試作ZIP26項目CRC正常。仮抽選・仮カード・デモ音源は導入せず、提供4種SVGの役物、6色保留/変化、有限役物落下・衝撃波、既存の雷/煙/暗転/逆転等、既存音響グラフ内の単発衝撃SEを安全に統合。カードは正式400種、Guitar×EDM V4既存、NEW2050ms/所持900msの演出時間差、既存の手動開封3秒ゲートは維持。未来カード秘匿、SKIP、離脱、低モーション、資産保護。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52247317336) 3/3 jobs成功。991/991合格、失敗/skip/cancel0。実ブラウザ320/390/428、400カード、開封/SKIP/音声・所持/未所持時間差、現カードのみ保留、既存資産・ログイン分離合格。録画デモの採用BGM約82.286秒、音声ピーク-5.1dB。試作SVGは商用品質を本人実機で確認予定、物理iPhoneの音量・発熱・滑らかさ等は未確認。既存手動3秒カードゲートは変更しないため総開封時間は共通、演出自体に時間差。
- 変更10ファイル: assets/gacha/v5/mech_{albaseraph,beetle,logo,stag}.svg、css/gacha-cinematic-cues.css、js/{forest-gacha-audio.js,gacha-cinematic-cues.mjs,gacha-pachinko.mjs}、tests/{gacha-cinematic-cues.test.mjs,gacha-cinematic-mobile.py}。全GitHub readback一致、比較ahead1/behind0、抽選/IAP/天井/価格/残高/購入履歴/XP/チュートリアルのコードなし。本番/他AI/一般公開/16841変更なし。
- 本人限定配信は未実施。15:36 XP配信とは別のV5配信の明示承認後、現在の17941署名枝に安全にfast-forwardし、署名枝全CI→owner-only TestFlight実機へ。ガチャ演出コードとCIは合格、本人の商用品質評価と実機確認は未完。16:32本人「操作必要になったら言って」につき承認/実機の段階のみ通知。

## 22. 引き継ぎ①〜④・自由合言葉の隔離実装（2026-12-28 17:07 JST）
- 16:48本人指示 引き継ぎ①バトル②チュートリアル③ガチャV5④CPU/フレンド/ランク、既存枝/資産保護、本番無断配信なし。①②は17842実機確認済み、XP 17941実機済み。③V5（1b398ac）についてreview-only baseline `review/rikuto2-17941-baseline-20261228` への [Draft PR #92](https://github.com/zeazzi244-jpg/mushiverse/pull/92) 作成、main未merge。16:48本人限定配信承認後、署名枝を非force fast-forward、[署名枝全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52251059210) 全成功、17:06 [署名 #179](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52253526707) 本人限定開始。Apple処理確認前なので未配信扱い。
- ④は17941基点の専用隔離枝 `dev/rikuto2-card-rarity-custom-passphrase-20261228` / `6f0107b70e677ac2b63424ffbd40e18e8bb1c5d0` 、[Draft PR #93](https://github.com/zeazzi244-jpg/mushiverse/pull/93)。任意合言葉1〜64文字、日本語/絵文字対応、NFC/trim、大文字小文字区別、SHA-256→DB秘密pepper付き鍵のみ格納。既存6文字コード互換、旧コード経路迂回拒否、RLS、作成・参加共有制限5分内ではなく5回/分・20回/時、既存資産不変。実画面で絵文字変換による消失を検出・修正し最新で再検証。追加専用flag OFF、SQL候補のみ、本番未適用。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52252288521) 最新SHA全3ジョブ成功、989/989・失敗/取消/skip0、400カード・実ブラウザ。[実PostgreSQL15＋2モバイル](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52252288452) private/ranked/social全3/3成功。変更5ファイル: js/online-room-ui.js, supabase/candidates/online_private_passphrase_v3.sql, tests/online-room-mobile-server.mjs, tests/online-room-mobile.py, .github/workflows/online-unified-ui-isolated.yml。既存V5の10ファイルとパス重複0で統合可能。最新V5基点の別新規隔離枝へ統合と再CIを開始。オンラインの本番スキーマ適用・専用flag ON・実Realtime/2iPhone・400種サーバー所有権は未確認で稼働と誤認しない。一般公開・16841・本番資産IAP・他AI枝非干渉。

## 23. ①〜④ 隔離統合候補と検証完了（2026-12-28 17:14 JST）
- V5 `1b398ac` 起点の**新規** `dev/rikuto2-card-rarity-full-v5-online-isolated-20261228`、オンライン差分5ファイルを完全一致移植 `4cab654ef4b067030b9adf0b6627fd1dbdafde83`、CI trigger枝名だけ追記、最終 `8c7b0e8f1ecf3fa9b5cf847707a4c9b3c21cb55d`。V5側10ファイルと差分パス重複0、ahead2/behind0、移植5/5 readback一致。
- [Draft PR #94](https://github.com/zeazzi244-jpg/mushiverse/pull/94) review-only V5 base・未merge。[統合全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52253721268) 3/3、991/991、失敗/取消/skip0、400カードと全実ブラウザ成功。[統合実PG15＋2モバイル](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52253721399) private/ranked/social 3/3成功。CI結果PR本文記録済み。
- コード・隔離統合検証完了（実測100%）、本番DB/flag/既存資産/課金/署名枝/16841変更なし。実稼働OFF。オンラインの実Realtime本番環境・全400種サーバー所有権・物理iPhone2台・本番適用承認は残。V5の本人限定署名は別作業 #179、オンライン統合版は未配信。本人から追加配信・DB承認がないため待機。

## 24. V5本人限定TestFlight 18041配信（2026-12-28 17:20 JST）
- `1b398ac7b01a1eb38ed082fc5d7eef8ebc39193b` [署名run #179](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52253526707) job161590146533、08:17:21 UTC EXPORT SUCCEEDED、08:19:54 VALID / INTERNAL_ONLY、08:19:56 IN_BETA_TESTING / external NOT_APPLICABLE、08:20:11 Account Holder-only groupへの割当をApple確認。1.0.12（18041 Apple本人限定配信）。16:48本人配信承認内。989→991/991、失敗/skip/cancel0・全400/全実画面。本人インストールは未確認。
- 本人操作依頼: TestFlight 18041上書き更新、ガチャ演出・音量・10連手動開封/SKIP、資産を確認。追加課金は不要。V5物理iPhoneの品質評価は本人待ち。オンライン統合PR #94 8c7b0e8は別候補で未配信・本番OFF、一般公開/16841/DB/既存資産/IAP等変更なし。

- 17:25 JST 本人「ひらいた」、17:27 JST 本人「かわっている」「いい感じ」。18041のガチャ演出が実機で変わり、本人の好評価を確認。手動10連/SKIP/音量・熱・資産不変の各個別実機確認については未報告（CIでは合格）。

## 25. 本番互換オンラインOFF基盤（2026-12-28 17:50 JST）
- 本番メタデータread-only：対戦/ランク/social関連の新テーブル・22公開RPC未導入、auth helpers/roles必要欄/receipt等の型互換。auth8登録6確認済、eligible app_metadata 0、existing follows1。個別所有者は不読。サーバー確定receipt 4216 entries: 通常ID1〜100が4215（100種）、LR ID101が1（別枠）。通常400種中300種の権威所有証明は未整備、端末のカードや既存資産は勝手に移行/付与/削除しない。LR戦闘所有は別検証。
- 専用隔離枝 `dev/rikuto2-card-rarity-online-off-foundation-20261228` / [Draft PR #95](https://github.com/zeazzi244-jpg/mushiverse/pull/95)。実コード `dd27e2b14f383bc49eab2317788439b2b02a2326`、文書修正最新 `e0f61aea1c574caef54d63dd6d8f0dba444328e3`。`supabase/candidates/online_foundation_off_production_v1.sql` blob `0f019cf874faaece96ec3900f637e60f4fa277fb` 156114文字完全一致。単一transaction、5新規schema/28新規table全RLS、22新規公開RPCの全caller EXECUTEを撤去、機能全OFF・既存auth/asset/IAP/購入/紹介/follows未変更。旧PVP/fixture bootstrap除外、衝突・失敗でabort、再適用不可。試験用権限はdisposable fixtureだけ。一切の本番書込は未実施。
- [全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52258923933) 991/991失敗/skip/cancel0、実画面/400全成功。[本番形状PG15＋2モバイル](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52258924187) 3/3合格、OFF/RLS/全RPC閉鎖、保護10fixture指紋不変、権威所有・偽ID拒否・再適用衝突rollback確認。
- 17:50本人に新規OFF DDLのみ本番導入の明示承認を依頼。承認前は本番読取のみ。承認されてもこのSQLのみ（既存13等保護表の前後全行fingerprint・新規table/RLS/RPC権限/flagを再照合）、公開/配信/課金/資産/Edge/Realtime/auth metadata/実報酬・オンライン有効化は別承認。実iPhone2台・実Realtime・300種＋LRの所有証明、現行課金/紹介と統合の残課題を別途解決。

## 26. 本番オンラインOFF基盤配置（2026-12-28 17:56 JST）
- 本人17:54の明示承認「OFFのまま準備を許可」。直前read-onlyで5候補schema・22候補RPCなし、旧PVPなし、auth.uid/jwtありを確認。`dd27e2b` の正確なSQL Git blob `0f019cf874faaece96ec3900f637e60f4fa277fb` 156114文字を migration `online_foundation_off_20261228` として適用成功。追加DDLのみ、機能有効化・caller grant・Edge・Realtime・auth metadata・配信は一切実施せず。
- 再読取：新規5schema/28table全RLS、anon/auth/service_roleの直接テーブルアクセス0。22公開RPC定義、caller EXECUTE0。private/ranked/combat/passphrase・ranked combat/social/payout・従来onboarding/referralすべてfalse。旧PVPなし。新テーブル28のうち3 singleton（battle config、ranked config、private pepper）各1、他25テーブル0。
- 既存保護35項目（auth authorization metadata、既存onboarding/referral、カード/LR・coin wallet/earned/paid draw・IAP7/購入/返金/設定・follows等）の全件数と内容aggregate fingerprintが導入前後完全一致。IAP7、登録8、既存カード/コイン/購入履歴/16841不変。security advisor対象新28は既定拒否RLS・ポリシーなしINFOのみ、当該新RPCのanon/auth SECURITY DEFINER実行可能警告0（既存他警告は範囲外・変更なし）。
- オンライン機能はまだ稼働しない。次はowner-only認証・実通信検証用の限定候補、サーバー所有権100種のみ確証/通常300種+LR未証明を安全に解決、実2iPhone、Realtimeとpolling選択・レート/不正・block統合・既存招待との整合。既存OFF基盤を変更/有効化する場合は別承認。本人報告済み。

## 27. 本人限定オンライン通信テストOFF基盤（2026-12-28 18:14 JST）
- [隔離Draft PR #96](https://github.com/zeazzi244-jpg/mushiverse/pull/96) `ee41a668380603b2280aea65f49a99a4ba43bad4`、[全回帰](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52262381620) 991/991失敗/skip/cancel0、実ブラウザ/400、[実PG15・2モバイル4系統](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52262381736) 4/4合格。本人+最大3承認テスターの期限付きallowlist、owner含む異なる2者、旧RPC拒否、独立名RPC/Edgeスイッチ、本人限定私的対戦・無報酬/ランクOFF。auth確認/期限/blocks/負荷制限、server receipt100種のみ。端末300種/LRは範囲外で資産保持。
- 本人18:13明示承認『本人限定の土台をOFFで準備』。直前read-onlyで基盤全flag OFF・22旧RPC caller権限0・部屋0・pilot未導入。候補SQL `supabase/candidates/online_private_pilot_off_v1.sql` Git blob `36511d1e41df071521890367911cf3103dbff2d8` 8588文字exactを migration `online_private_pilot_off_20261228` として適用成功。再読取: pilot enabled=false、expiryなし・allowlist0・budget0、3新規表全RLS、全caller直接アクセス0、2新規公開RPC全caller権限0。既存63項目（従前35＋オンライン28）の行数・aggregate fingerprint完全一致。新3 tableのadvisorはRLSポリシーなしINFOのみ、当該新RPCのanon/auth実行警告0。既存auth/資産・設定/flag/旧RPC/本番課金変更なし。
- 次は本人と別の登録済み協力アカウントが必要（本人テスター指定・別途権限と認証metadata承認・別Edge配置と環境switch・期間限定許可を別承認）。rank/payout/一般公開はOFF、現在1.2秒polling、実Realtime未実装/物理2iPhone未検証。今回Edge/権限/auth metadata/flag有効化/TestFlight配信なし。18:14本人に協力者の有無を確認。実機テスト前には新pilotクライアントの本人限定ビルドが必要。

## 28. 2人限定の外部βテスト準備（2026-12-28 18:38 JST）
- 本人が指定した登録済み協力者はread-only照合で本人と別の確認済・非匿名・非BANアカウント、両者ともclassic100種のserver receipt証明を確認。現friend eligibleは双方false。個人識別情報はこの共有文書に記載しない。18:20本人「2人限定TestFlightを準備」。外部テスターはInternal Onlyビルド不可、外部β審査とメール招待が別工程。一般公開と既存審査は触れない。
- 外部β候補 `dev/rikuto2-card-rarity-online-pilot-external-beta-20261228` / `c0fa3987aa2bda7a6ee6b2026dd5d835ddc199aa` [Draft PR #97](https://github.com/zeazzi244-jpg/mushiverse/pull/97)。pilot製品`ee41a668` と完全一致、変更8ファイルは署名guard/CI/docs/testsのみ。既存owner-only署名run・Apple内部build VALID/INTERNAL_ONLY・本人実機確認入力・同一製品diff0・exact全CI/online4matrixを必須、未確認時fail-closed。Apple pre/post GET専用、公開リンク/外部group/個別割当なし、既存App Store version/build association hash一致、候補beta review attachmentなしを確認するupload-only候補。[全CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52266572801) 997/997失敗/skip/cancel0・実画面/400、[実PG15/2モバイル4系統](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52266572815) 4/4合格。Apple向け操作未実行。
- 本人限定署名枝 `dev/rikuto2-card-rarity-internal-20261226` の18041 `1b398ac` → `ee41a668380603b2280aea65f49a99a4ba43bad4` 非force FF、[署名枝CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52265657545)全成功。18:38本人限定pilot版（オンラインOFF）の署名・配信承認を依頼。外部候補uploadにはその版の本人実機確認が必須、実機後も外部β審査/招待/本番gate/Edgeは別承認。一般公開/16841/資産/課金/他AI枝を変更していない。
- 18:36本人は既存IAP7維持の24,000/48,000コイン（仮15,000/30,000円）高額2商品準備を承認した。価格帯はAppleの実選択可否未確定。別隔離枝で販売OFFのまま、署名・付与・返金・二重付与・価格表示と既存7互換の検証に着手。実Apple商品作成・本番DB・課金販売開始は別承認。

## 29. オンライン内部本人限定確認版18141配信（2026-12-28 18:49 JST）
- 18:39本人明示承認「本人限定版を配信して確認」。`ee41a668380603b2280aea65f49a99a4ba43bad4` 署名枝CI52265657545成功（991/991・実画面/400、別pilot実DB/2browser4/4）。[署名run #180](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52268349793) job161638830142 成功。09:46:51 UTC EXPORT SUCCEEDED、09:48:55 VALID/INTERNAL_ONLY、09:48:56 IN_BETA_TESTING/external NOT_APPLICABLE、09:48:58 Account Holder-only group割当確認。1.0.12（18141 Apple本人限定配信）。本人実機未確認。
- 本人操作要求: 18141に上書きupdate、ログイン・バトル画面、オンラインOFF状態・既存機能の起動確認。本人確認後のみ同一製品の外部βguard c0fa3987aa2bda7a6ee6b2026dd5d835ddc199aa PR#97で内部SHA・ビルド番号・本人確認proof入力可能。外部upload/審査/友達招待/本番gateは未実施で別承認。実通信OFF、既存資産・既存7商品/一般公開/16841に変更なし。本人へ通知済。

## 30. 高額コイン2商品 OFF候補および価格点確認（2026-12-28 18:57 JST）
- 本人18:36選択：既存IAP7・価格維持、24,000/48,000コイン2種の準備。候補SKU `mushiverse.coins.24000`, `mushiverse.coins.48000`、税込想定15,000円/30,000円。隔離実装 `961169f7229b3f32be184fa0748d4f293d4286ae` [Draft PR #98](https://github.com/zeazzi244-jpg/mushiverse/pull/98)（18041起点、12ファイル変更）。Swift/Edge販売ゲート既定false、価格/購入総額を確認表示、サーバー署名+本人token+既存checkout許可厳密照合、二重付与防止・比例返金/復元、候補SQLのみ。既存7商品・価格・抽選・天井・LR・資産・購入履歴無変更。追加費用0、Apple/DB/配信未操作。
- 全6/6 workflow成功、993/993 fail0。[実PG17/Edge型/回帰](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52269204957)、[実ブラウザ・全400](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52269204944)、[native unsigned compile](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52269212274)、[Billing regression](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52269212261)、Release scripts 52269212262、Billing safety 52269212341成功。
- Apple GET限定隔離監査 `688f97bfa849ad8987430cfe7c060a3da374463c` [価格確認CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52270818111)：既存7/7承認済み消耗型IAPのJapan共通価格点662、15,000円・30,000円は7/7 exact可、近接14,980/15,400、29,980/30,400。未作成SKU自身への価格設定は未実施、新SKU登録0、GETのみ。18:57本人にApple新2商品下書き登録（販売・審査提出なし）の明示承認を依頼。DB/Edge/IAP審査/販売開始や実購入は別承認・署名検証が必要。オンライン18141/外部β候補と隔離。

## 31. 18141本人実機確認（2026-12-28 19:12 JST）
- 19:09にTestFlight18141のログイン/バトル画面確認を依頼、19:12 JST 本人「正常」と報告、`ee41a668380603b2280aea65f49a99a4ba43bad4` の同一製品本人内部版18141実機確認済み。オンラインはまだOFFで実対戦は未確認。外部β候補`c0fa3987aa2bda7a6ee6b2026dd5d835ddc199aa` / PR#97 のupload-only実行承認を依頼。外部β審査提出、友達への招待、通信gate ON、公開、16841には触れない。
- 高額2商品は19:02本人がApple下書き登録のみ明示承認、既存7商品不変のGET/ガード専用枝 `audit/rikuto2-apple-iap-drafts-20261228`、preflight52272688409合格。限定登録run52273138455実行中、結果未確認。販売・審査提出・DB/Edge変更なし。

## 32. 高額2商品のApple下書き価格確認・外部βアップロード開始（2026-12-28 19:29 JST）
- 19:02本人明示承認範囲内で新SKUのみ作成。24,000コイン（ID 6853069197）¥15,000、日本語商品名/説明一致、draft PREPARE_FOR_SUBMISSION、48,000コイン（ID 6853072561）¥30,000、draft version未生成・日本語メタデータ未設定。最新[GET監査](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52275374550)成功、両方availability未設定・未提出、既存7商品/アプリ審査fingerprintは原値一致。外部βアップロードとの競合回避のためApple IAP書込を一時停止。外部β結果後に48kのみ安全にdraft metadata登録再開。販売開始、既存7変更、審査提出、本番DB/Edge変更なし。
- 19:12本人が友達用外部テスト版upload-onlyを明示承認。19:28に本人18141実機確認proofを入力し、隔離候補c0fa3987aa2bda7a6ee6b2026dd5d835ddc199aa (PR#97、997/997、実PG/ブラウザ4/4) を[署名workflow #181](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52275970676)へdispatch、queued確認。Apple処理結果は未確認、Beta App Review・テスター招待・本番通信ON・公開は未実施。署名/Apple VALID、外部β適格性、既存審査関連付けとグループ無変更を確認してから別承認を依頼。

## 33. 友達用外部β18241 アップロード完了・審査承認（2026-12-28 19:42 JST）
- [署名run #181](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52275970676) job161664228627 SUCCESS、10:33:56 UTC EXPORT SUCCEEDED、10:36:03 Apple build 18241 (1.0.12) VALID / APP_STORE_ELIGIBLE、10:36:37 upload-only post guard SUCCESS。外部テスター/ベータ審査/一般App Store審査への関連なし、既存審査関連付け保全。製品SHAは内部本人確認済み18141と一致、guard候補c0fa3987aa2bda7a6ee6b2026dd5d835ddc199aa。997/997、実PG/ブラウザ4/4。
- 19:42本人「友達用審査・限定招待を許可」。18241のBeta App Reviewのみ申請・合格後に指定済み友人1名を招待（メールは非公開、公開リンクなし）。既存一般App Store審査・16841・リリース・本番DB/Edge/通信ON・IAP既存7は変更禁止。IAP 48kメタデータの承認済み書込みを先に完了/監査するため、Beta審査は隔離準備/GETのみ開始。Appleへの審査書込み・外部招待は未実行。必須review専用認証が不足なら安全に停止。

## 34. 高額2商品Apple下書き登録完了（2026-12-28 19:47 JST）
- 19:02本人承認範囲の新規2SKUのみ登録。24,000コイン（6853069197）¥15,000、48,000コイン（6853072561）¥30,000、双方日本語名/説明・draft version1件 PREPARE_FOR_SUBMISSION、availability未設定、未提出/未販売。IAP全体状態 MISSING_METADATA（販売審査準備の追加要件は未実施）。
- 最終48k専用コミット0d1c5cce7eec2397592191d63d5b9bcd33dbc373 [Apple実測CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52278769013)成功、mock7/7失敗0。48k版1回+日本語情報1回のみPOST。24k全状態、48k価格/availability、既存7商品および審査fingerprint前後一致。価格・新商品重複作成なし。本人承認の下書き作業100%。Appleへの書込み終了。販売開始・審査提出・本番DB/Edge/課金フラグは別承認。隔離の実装候補PR#98は未配備。
- 友達用18241のBeta App Review準備を再開可能。一般審査・公開・本番通信・既存ユーザー資産には変更なし。

## 35. バトル準備4タブ修正 / β審査メタデータ監査（2026-12-28 19:58 JST）
- 本人19:51指摘：バトル準備中に下部ナビが消えて不便。18141/18241の製品ee41a668起点、隔離枝 dev/rikuto2-card-rarity-battle-prep-nav-20261228、head b18ce80aa6e5ab341961c3377cf266e70593a438 [Draft PR #100](https://github.com/zeazzi244-jpg/mushiverse/pull/100)。準備1〜3段階で下部4タブ（ホーム/バトル/ガチャ/カード）、他タブ遷移時に準備close/音響cleanup、再入場、safe area/末尾余白、戦闘中は従来通り非表示。[CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52279987557) 全3job成功、991/991失敗・skip0、実ブラウザ320x568/390x844/428x926全成功。iPhone実機確認・署名/配信は未実施。既存18241は変更しない。
- 18241外部βレビューGET監査 [52279145496](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52279145496)成功：READY_FOR_BETA_SUBMISSION、外部グループ/テスター0、autoNotifyEnabled=true、βレビュー連絡先/説明/What to Test未設定。旧一般審査用連絡先四項目完備かつdemo必須（個人デモ認証は閲覧しない）。実guest320/428 [52280086190](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52280086190) CPUお試し/確率/図鑑合格、認証後機能は不可。専用reviewアカウントや既存連絡先再利用を本人に19:56確認依頼。レビュー前にオンラインOFF、既存全資産と一般審査保護・自動通知OFF、未承認account/Apple writeは停止。隔離PR#99候補7c7806cで1001/1001回帰合格、メタデータ案/GET監査を準備、外部β審査・招待未実施。

## 36. 友達用18241 Beta審査情報・閉鎖グループ準備（2026-12-29 09:08 JST）
- 12/28 20:16本人が審査専用第三アカウントの作成と旧一般審査連絡先再利用を承認。12/29 08:35本人が正規Dashboardで専用Authアカウントを作成、MCP GETで1件確認済authenticated・非管理・confirmed・資産/付与/購入/初回/allowlist/特権0。既存8 users/identities維持、旧identity指紋一致、旧1 userは専用作成前の夜間正常変動あり、80全表一致とは主張しない。個人ログイン・パスワードは取得しない。専用loginパスワードは本人だけ保有、ローカルAuth-only検証候補（mock合格）はクラウドbrowser loopback接続拒否のため未実測。新サイト/トンネルなし。管理用メール変更は本人保留、関与しない。
- [審査メタデータ限定候補PR#102](https://github.com/zeazzi244-jpg/mushiverse/pull/102) c174457743819a4bd71fde4f1549437a1bd7b2bd、[1013/1013+GET CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52410782999)成功。承認済旧contact4、ja/enのβ説明とWhatToTest、18241自動通知OFF、閉鎖外部groupだけ準備。[#182](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52411354095)は外部group hasAccessToAllBuilds=null guard停止。GET [52412689464](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52412689464)により上記metadata全部成功・group1/公開linkOFF/0 tester/0 build、旧一般審査/内部group fingerprint一致、未審査を確認。
- exact添付専用修正 [PR#103](https://github.com/zeazzi244-jpg/mushiverse/pull/103) 2b08db9e13d2e3b3939d76e17ea709ab2627f93e、[1010/1010+GET](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52413119130)成功。[#183](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52413601931)成功、署名skip。09:04:33 JST、既存MUSHIVERSE Online Pilot 18241に18241のみ関連付け/0テスター/公開link=false/保護fingerprint一致/metadata再書込なし/group再作成なし/reviewSubmitted=false/inviteSent=false。本人にApp Store Connect Beta Test Information審査専用ログイン情報の入力を依頼。現在β審査提出・友人招待・本番通信ON・一般公開は未実施。専用パスワード実認証は未確認。

## 37. 18241 友達用β審査提出完了（2026-12-29 09:41 JST）
- 本人が専用審査情報を登録。Apple GETでdemoAccountRequired=true、専用ユーザー名ハッシュ一致、旧連絡先4項目維持、説明/WhatToTest ja/en完備。専用パスワードの実Authログインは未確認、取得・記録なし。
- 提出専用 [PR #104](https://github.com/zeazzi244-jpg/mushiverse/pull/104) head 6540092486cb832644623c799a7f76c1512be3e6、[CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52418495559) 1009/1009合格、失敗・skip0。本人12/28 19:42友達用β審査/限定招待承認の範囲内で [#184](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52418857867) 成功、署名skip。Apple実測 submissionId=03885c47-8d45-4c3b-9b89-88181fb18d9c、betaReviewState=WAITING_FOR_REVIEW、externalBuildState=WAITING_FOR_BETA_REVIEW。保護fingerprint da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973 不変、外部tester0、公開linkOFF、自動通知OFF、inviteSent=false、appStoreReviewSubmitted=false。
- β審査提出100%（実測）、友人との実機対戦未完。次はGET専用審査結果確認、承認後だけ指定友人1名限定招待。本番通信OFF、一般公開・既存資産・課金・既存アプリ審査は非操作。重複提出禁止。

## 38. 新公式アイコンの採用（2026-12-29 10:40 JST）
- 本人が指定した森・茶色カブトムシと黒クワガタ・背後5色カード・金色枠・MUSHIVERSE／ムシバース文字の画像を新公式アイコンとする。旧雷アイコンへ戻さない。原画像1254×1254、比率/画風を維持して1024/512/192px RGB PNGに形式変換し、iOS AppIcon・起動画面・Webアイコン・共通ヘッダーへ統一。新マスターPNG SHA256 `675897a01f7f4422e1f0e06a64a6ddcd839912c8335caa49a02eb8eaed5ab4a2`。詳細と派生ハッシュは [公式アイコン記録](https://github.com/zeazzi244-jpg/mushiverse/blob/dev/rikuto2-card-rarity-icon-20261229/docs/OFFICIAL_APP_ICON_20261229.md)。
- 隔離枝 dev/rikuto2-card-rarity-icon-20261229, [PR #105](https://github.com/zeazzi244-jpg/mushiverse/pull/105), 72fc6ce6de4dbf326c2e9c66d5ddd5cca58c6dc3。7ファイルのみ（5 PNG、既存画像ハッシュテスト更新＋マスター検証、仕様記録）。ベースはバトル準備4タブ修正b18ce80。 [CI 52427377187](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52427377187) 実行中。審査中18241は保持、署名・配信・一般公開は未実施。次期ビルドへ反映する。

- 10:51 JST、[CI 52427377187](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52427377187) release/card-front/browser 3/3成功、991/991（失敗/skip/cancel0）、400/400画像とカード情報検証、320/390/428実画面ヘッダー・通常機能回帰成功、iOS構造チェック合格。署名枝 dev/rikuto2-card-rarity-internal-20261226 は ee41a668、候補72fc6ceまで ahead3/behind0、非force FF可能。次期本人限定TestFlight（新公式アイコンと準備4タブのみ変更）の配信承認待ち。18241の友達用β審査には触れない、一般公開なし。

- 11:08 JST、本人が「本人限定TestFlightを進める」を選択。既存本人限定署名枝 dev/rikuto2-card-rarity-internal-20261226 のee41a668を72fc6ceへ非force fast-forward、署名枝の [カード/全回帰CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52430714427) と [開発者チュートリアルCI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52430714673) 進行中。全合格後に既存本人限定署名ワークフロー実行。一般公開・外部18241β審査・本番通信OFFの状態は維持。署名・アップロード未実施。

## 39. 新公式アイコン／バトル準備4タブ本人限定18641配信（2026-12-29 11:27 JST）
- 署名枝72fc6ce6de4dbf326c2e9c66d5ddd5cca58c6dc3、[署名枝CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52430714427) release/card-front/browser3/3、991/991 fail/skip/cancel0、[再プレイCI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52430714673)4/4合格。11:17本人限定フラグだけで [署名#185](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52431880483) 開始、11:25 EXPORT SUCCEEDED、11:27:44 Apple `1.0.12 (18641)` buildID d832ed88-7b0d-4d22-9fe4-11aab37767b8 VALID / INTERNAL_ONLY / IN_BETA_TESTING / external NOT_APPLICABLE、11:27:47 Account Holder-only groupへの限定割当をApple確認。署名成功。本人実機インストール未確認。本人へTestFlight上書き更新、iPhoneホームの新アイコン／ゲーム内ロゴ／準備4タブ・ログイン維持を確認依頼済み。
- 友達用18241は同日11:26:26 [独立GET監査](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52419381042) WAITING_FOR_REVIEW、外部tester0、公開linkOFF、旧一般審査保護fingerprint一致。18641は本人限定、18241への変更・外部配信・一般公開・本番通信・既存資産／IAP変更なし。

- 12:17 JST、18641の新アイコン・準備4タブ表示を確認依頼したところ本人から「表示されてる」「素晴らしい」と報告。本人実機表示確認済み。ログイン維持等の個別実機テストについては今回追加報告なし。新公式アイコンを後続統合で必ず維持する。

## 40. 18241継続審査監査・18641差分厳密確認（2026-12-29 12:30 JST）
- 18641追加後、旧GET監査 52419381042 attempt4 が `PROTECTED_STATE_CHANGED` でfail-closed。別候補3835cf0437a52106e047893fcd0a2579f28ab72c [CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52441430300) 2/2、1017/1017 fail/skip/cancel0。実Apple GET 12:30:56、18241 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、invitationReady=false、現fingerprint 2f47ad95410d16d298a3a43a7e880f5efece2fbf2a2cf3c067e2123dce6e0ee3。承認済18641の正確な本人限定group関係1件のみ除外して旧fingerprint da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973 完全一致。approvedOwner18641Only=true、tester0、公開linkOFF、自動通知OFF、個別割当なし、一般審査attachmentなし、Apple書込0。基準値リセットせず、新監査のGET-only job162225197834を使い継続。承認後のみ指定友人1名招待。通信OFF・一般公開・資産・課金非操作。

## 41. iPhone系WebKit通信対戦追加検証（2026-12-29 13:05 JST）
- 18241 Beta App Review待ち中、本人実機表示確認済18641製品72fc6ce6de4dbf326c2e9c66d5ddd5cca58c6dc3起点の隔離枝 `dev/rikuto2-online-webkit-20261229` [Draft PR #107](https://github.com/zeazzi244-jpg/mushiverse/pull/107) head `212c68d262256426ad84a8d1eff571df4cb1a37d`。2ファイルのみ（既存2モバイルテストにWebKit engine選択追加、独立workflow）。Chromium既定と既存全シナリオを維持、製品コード・資産・Apple・本番DB/Edge/flag/配信非変更。
- [CI 52445303883](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52445303883) job162238012796、全回帰991/991、失敗/skip/cancel0、PG15隔離fixture既定OFF/RLS/権限・owner/peer/期限・self/outsider拒否合格。WebKit 2モバイル実画面（320/390/428）、未公開手・合言葉・切断復帰/再起動/再試行、KO・資産fingerprint一致まで成功。iPhone実機2台・実Supabase/Edge通信は未確認、一般公開・通信ON・追加配信なし。本人に報告済。

## 42. 2人限定通信の起動・緊急停止の隔離検証（2026-12-29 13:09 JST）
- 本人が次工程を希望、18241審査待ち中の追加検証。本人実機表示確認済18641製品72fc6ce起点の隔離枝 dev/rikuto2-online-pilot-lifecycle-20261229 [Draft PR #108](https://github.com/zeazzi244-jpg/mushiverse/pull/108)、head f75d2fd160b16ef19fe49eeef416934608de33c9、追加2ファイル（SQL隔離fixture、CIのみ）。
- [CI 52446402777](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52446402777) job162241574090、13:09:26 JST全成功。991/991 fail/skip/cancel0。PG15隔離fixtureで権限付与だけではOFF、2合成アカウントのみ許可、第三者拒否、期限切れ・相手取消が既存対戦中もfail-closed、緊急OFF後の手・heartbeat拒否、既存部屋/結果/資産指紋不変、新RPC権限撤去、DB transaction rollback、従来OFF/RLS・pilot test再実行成功。実2iPhone・本番Edge/通信・有効化はまだ未実施。審査18241、配信、既存資産/課金、本番DBは一切変更なし。

## 43. 本人18641と友達18241の混在接続互換性（2026-12-29 14:53 JST）
- 18241審査待ち中、本人18641製品72fc6ceと友達18241署名元c0fa3987を別々にビルド。比較：製品ee41a668→72fc6ceは3コミット、アイコン・準備ナビのみ、オンライン処理共通。隔離枝 dev/rikuto2-online-mixed-builds-20261229 [PR #109](https://github.com/zeazzi244-jpg/mushiverse/pull/109) head 1780877aff5c6e9984a2f237bf57b83ce65db3b2、テスト/CIのみ。
- [実測CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52459692208) job162285323564、991/991失敗/skip/cancel0、WebKit2独立端末相当・異なる配信元とicon bytes照合・隔離PG15・合言葉・手秘匿・切断復帰・KO・資産fingerprint保持すべて成功。初回実機テストは本人18641を維持し友達は18241を予定（アイコン/準備ナビ差は正常）。Apple審査合格かつ別途の本番2人通信有効化承認後にのみ実2iPhone確認。Apple・DB・IAP・既存資産・公開・署名操作なし。

## 44. じゃんけん3ボタンの大音量・iOSネイティブ効果音修正（2026-12-29 15:07 JST）
- 本人14:56「このボタンのデュクシが聞こえない」「相当大きくていい」、15:01「効果音も直してから一般版を準備」。18641 72fc6ce起点、隔離枝 dev/rikuto2-loud-hand-sfx-20261229 [Draft PR #110](https://github.com/zeazzi244-jpg/mushiverse/pull/110) head c7a5854c28ef389de30e8a87a43c4edaac828fbd、6ファイル。iOS AVAudioPlayer独立hand playerでWKWebViewの音声再生制限を回避、オリジナル3種の区別できる0.19秒インパクト、PCM peak 0.82（実測0.8200018、clipなし）、既定音量実効0.9375、BGMを0.24秒間0.30倍に抑制、連打/古い要求/消音/背景遷移を止める。WebAudio経路も強化、従来BGM素材・勝負ルール・他画面維持。
- [CI 52461254627](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52461254627) 2/2合格、997/997 fail/skip/cancel0、WebKit実ボタン native-bridge mock 3種各1回・消音・fixture資産保全、準備3サイズ回帰、Swift waveform実生成/ピーク計測、署名なしiOS simulator BUILD SUCCEEDED。実iPhone音量と聴感未確認。本人限定署名/配信承認後に実機確認、一般向け候補はその後準備（一般公開は別承認）。18241/Apple/DB/資産/課金/他AI枝変更なし。

## 45. 効果音本人限定署名開始と新規／招待／お知らせ統合準備（2026-12-29 15:29 JST）
- 本人15:12「本人限定TestFlightを進める」明示承認。署名枝の旧チュートリアル実画面が意図的に旧周波数310/860/430 Hz、旧ピーク範囲を期待して失敗したため、新430/980/650・.30–.34に厳密期待値を修正（developer-tutorial-replay-mobile.py と first-partner-tutorial-mobile.pyのみ、プロダクトdiff0、テスト無効化なし）。最終head a5a519990df3be8b60d1e46eb7b1657f07da3b68、署名枝へ非force FF・同一確認。最終[CI 52463079134](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52463079134) 2/2と[署名枝CI 52463115140](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52463115140) 3/3、直前 replay 52462646060合格。15:28 [署名#186](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52464639293) battle_internalのみ実行、queued、Apple処理/本人配信未確認。18241 friend review 15:26 WAITING_FOR_REVIEW、一般審査/公開非操作。新owner build追加後GET監査は厳密差分更新要。
- 本人15:18新規登録確認済みの者に無料100プレゼント、15:24招待した人・された人各100（別枠、新規招待例合計200）、15:20ホーム・プロフィール左ベルに新着未読数、15:28それら完了後一般版アップデートを希望。新規[Draft PR #112](https://github.com/zeazzi244-jpg/mushiverse/pull/112) f51a5e225e19de3d78b35db78ec0a0deada0c4f5 [CI](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52464347007)2/2、996/996失敗・skip0、PG15合成12同時claim→無料100一回、旧・未確認・匿名・ban・同一メール拒否・上限/stop/rollbackと保護9指紋維持、Home3幅・アカウント切替成功。既定OFF、DDL/有効化/本番/Apple未実施。招待100候補・ベル候補は各隔離開発中。一般版への統合・実機確認・Apple審査が必要、公開は最終確認後。既存IAP7/価格/確率/天井/LR/既存資産・本番DB一切非変更。

## 46. 招待100+100の隔離検証完了・4機能統合開始（2026-12-29 15:36 JST）
- 本人15:24双方各100無料コイン決定、新規100とは別。隔離[PR #113](https://github.com/zeazzi244-jpg/mushiverse/pull/113) head 19661d2b1e4f904cc5984c576208b856beef2aed、[CI 52465105918](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52465105918) 3/3、993/993失敗/skip0、実PG17並行12同一claim→1付与+11再送、月上限10件直前の8並行→7成功1上限、自己/レート/整数オーバーフローrollback・既存50履歴維持・18件新100台帳・保護10fingerprint一致、旧50/新100ブラウザ2/2成功。実本番双方OFF・0台帳（read-only）、候補migration/Edge/有効化/配信なし。
- 一般候補用の新隔離枝 dev/rikuto2-public-update-four-features-20261229 に、効果音#110最終a5a5199、新規#112最終f51a5e2、招待#113最終19661d2、ホーム#111最終確認後の4機能を統合する作業開始。既存V5/公式アイコン/タブ/資産/IAP/音楽/認証維持、Work Mode #106は別枝保持。統合時に新規+招待の合成ユーザー同時受取検証も追加、両報酬既定OFF、本番・署名・配信・Apple変更なし。実機/一般版審査・別承認まで公開しない。ユーザーに招待CI合格を報告済。

## 47. お知らせベルと4機能統合の全CI成功（2026-12-29 15:46 JST）
- [PR #111](https://github.com/zeazzi244-jpg/mushiverse/pull/111) final 5e4aa9afff68fa59b03c182d5b336efd5a42c01a、[CI 52464678103](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52464678103)4/4、999/999。本人指定位置のプロフィール左に金ベル、未読赤数字2→1→0、0非表示、項目開封のみ既読・端末アカウント別・reload、8言語、320/390/428各2、既存400カード、全ブラウザ合格。告知データは未公開・空、承認済告知をsourceで後日追加可能、リモート配信/端末間同期未実装。
- 4機能一般版統合隔離枝 dev/rikuto2-public-update-four-features-20261229 [PR #114](https://github.com/zeazzi244-jpg/mushiverse/pull/114) final 2274e14560d8a697de5efe893ce6b1868fb82345、[全CI 52465816935](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52465816935) 11/11、1012/1012失敗/skip0。SFX a5a5199・ベル5e4aa9a・新規f51a5e2・招待19661d2、index/公開bundle allowlist結合、共存PG17・24同時請求で新規招待者200/紹介者100を各一度のみ、旧50・カード/課金資産/保護行不変、独立stop。400カード・各報酬PG/モバイル・Home6・音WebKit・署名なしiOS・旧全ブラウザー合格。#106の追加演出は統合せず既存V5維持、他AI枝非干渉。
- 15:46本人へ新規100・招待100+100の本番サーバー基盤のOFF準備のみ承認依頼（exact reviewed SQL、実配布なし）。基盤作成/Edge/起動日時/実機/Apple配信・一般審査・公開は未実施。両報酬OFF、既存本番DB/資産/IAP/16841/18241非変更。#186効果音本人版Apple処理待ち（15:41 Verify TestFlight processing）。

## 48. 新規100・招待100+100 本番データ基盤OFF配置（2026-12-29 15:53 JST）
- 本人15:50「OFFのまま準備を許可」(15:46に確認した新規/招待サーバー土台のみ)。統合2274e14560d8a697de5efe893ce6b1868fb82345から正確なreview候補SQL: `supabase/candidates/welcome_reward_100_off_v1.sql` blob 93dbd48de4eda90a218df675eae48e35bf29e37b 7672文字、`supabase/candidates/referral_rewards_100_off_v2.sql` blob 90a053e8d221ce26313d5cd87aa8615d6c2c6972 20897文字。PG17.11直前read-onlyで対象schema/RPC/rollout100未設置、wallet PK/auth列揃い、legacy/social/payout OFF、旧run_v1 prosrc MD5 08617c671755683c4d3f2a702d22014d、ledger旧CHECK50、claims/ledger0一致。migration welcome_reward_100_off_20261229 と referral_rewards_100_off_20261229 を順番にexact適用、両成功。
- 再読取: Welcome config enabled=false、starts_at NULL、daily_limit100、receipts0、RLS2、caller/schema/table/function access0・PUBLIC EXECUTE0。Referral rollout100 false、open_at NULL、新ゲートRLS、旧legacy/social/payout/onboarding全OFF、claims/ledger/social receipts0、50/100制約、service_role専用RPC（SECDEF内側/invoker外側）以外実行不可、直接表権限0、PUBLIC実行0。既存71表データfingerprint（auth/paid/wallet/draw/referral/online他）導入前→welcome後→referral後すべて完全一致、独立26表 fingerprint 8320a5319c0dcd2c5fca3817c1b5ddfe 一致。既存資産・課金・購入履歴・IAP7変更なし。
- Edge未配備、cutoff設定なし、付与0・有効化/一般公開/Apple変更なし。今後必要: welcome pseudonymous email digestと既存紹介HMACの保持方針/プライバシー確認、別途同意でEdgeをOFF配備、限定実機検証→開始時刻/有効化承認。（旧アカウントへの遡及付与禁止。）#186効果音本人限定は15:53時点Apple処理中、18241別監視。本人へOFF配置完了通知済。

## 49. 効果音本人限定18741 Apple配信確認（2026-12-29 16:02 JST）
- 署名#186 run52464639293、head a5a519990df3be8b60d1e46eb7b1657f07da3b68、owner-only preflight/直前確認/署名export成功。GitHub処理ステップは遅延し最終完了未確認のため、正確なbuild番号18741（140+186*100+1）を独立GETのみで検証。隔離枝 dev/rikuto2-owner18741-readonly-20261229 最終a1bf61649fe082cdf73cbafc9ce4646ccfbf3eb8 [CI 52469292314](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52469292314) job162316793694成功、16:02:43 Apple 1.0.12 18741 build ID 24ee6afa-97c5-47cc-a8a5-2e6938852af1 VALID/INTERNAL_ONLY/IN_BETA_TESTING/external NOT_APPLICABLE/Account Holder-only group1/個別0、書込0。本人にTestFlight上書きと3手の効果音実際の聴感確認を依頼済。新機能統合版はまだ署名未実施。
- 18241の旧監査は18741のowner group関係追加を差分未承認として扱うため、別隔離枝 dev/rikuto2-review-beta-status-owner18741-20261229 head 338f885865d75b674649c88b1b49873cf762dfdc [GET-only CI 52469743735](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52469743735) を準備。既存18641/新18741のexact2関係のみ除外、旧中間fingerprint 2f47ad…0ee3と原baseline da958…6973双方一致必須。一般審査関係・外部グループと個別割当は維持、合格後に監視更新。現在CI実行中。公開/通信/報酬有効化なし。

## 50. 友達用18241独立監査更新（2026-12-29 16:06 JST）
- [CI 52469743735](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52469743735) head 338f885865d75b674649c88b1b49873cf762dfdc、mock/read-only 2/2、1020/1020 fail/skip0。GET job162318252158 16:06:07: 18241 WAITING_FOR_REVIEW / WAITING_FOR_BETA_REVIEW、invitationReady=false。actualFingerprint 9d4001826dbc817532458f436c84b2cfcd7d44cdfab2155862181ba6a8693ad0 から18741と18641の本人限定exact2関係のみ除外し、中間2f47ad95410d16d298a3a43a7e880f5efece2fbf2a2cf3c067e2123dce6e0ee3 と元da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973一致。approvedOwner18641Only/approvedOwner18741Only=true、tester0/linkOFF/autoNotify false/individualなし/general attachmentなし/write0。既存監視を新GET jobへ更新済、旧監査rerun禁止。審査合格/招待条件厳守、再提出/追加配信/一般公開/本番ONなし。署名#186の最終processing stepはなお遅延中、18741自体は独立GETで配信確認済、再アップロード禁止。

## 51. 実機効果音再強化・Work Mode V5統合（2026-12-29 16:44 JST）
- 本人16:38「もう少し大きくてもいいかなと思う」=18741グーチョキパー効果音実機聴取済、増量希望。隔離 [PR115](https://github.com/zeazzi244-jpg/mushiverse/pull/115) d1f15e740fc98ac69ceff9f3bffe0940c6bbd62f: PCM .82→.92、default gain .9375→1、decay42→49ms、BGM duck .30→.15(240ms)、web上限.40、音色・長さ190ms・手別一発・mute/interrupt維持。CI52474777222 native Swift wave peak .920011 RMS .15148/.16213/.15986、既定音量の旧比約+2dB、WebKit/unsigned iOS合格。ただし2旧ソーステストが固定乘数文字列を期待しrelease 1011/1013、無効化せず下記合体で従来のvolume()*2.1を維持し手のみ2.5/2.1付加へ修正。
- 本人16:40 Work Mode報告画像、[PR106](https://github.com/zeazzi244-jpg/mushiverse/pull/106) 4724f99528a0cb0c044e10da7541d276494494e4 (共通72fc6ce) 照合、既存専用枝非改変。33 exact変更（6 wav、9 SVG、ガチャsource/tests）、3重複のみ統合（indexのガチャ演出7hunk、Swift画面BGMクラス2hunkのみ、bundle allowlist両方追加保持）、古い他branch CI triggerはコピー不要。統合 [PR116](https://github.com/zeazzi244-jpg/mushiverse/pull/116) branch dev/rikuto2-public-gacha-v5-combined-20261229、merge4fe5688（first d1f15e7/second 4724f99）、効果音の旧ソーステスト修復 final **5acd64c80f8b539005273362124b0e28ff0d1e8d**、[全11 CI run52475322520](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52475322520) 待ち。通常公開、署名、Edge、設定ON、購入・資産、18241変更なし。引き継ぎファイルの正しい参照先は **dev/online-three-modes-20261227** の本ファイル（72fc6ce/mainには存在しない）。本人へ約85%推定と操作不要を通知済。

## 52. 一般版候補・小画面HUD修正（2026-12-29 17:00 JST）
- 本人16:47「一般でアップデートしよう」、16:50約90%推定と残り小画面、16:51再テスト目安5–10分を報告。5acd64c CI52475322520: 1019/1019 fail/skip0、10/11 CI（unsigned iOS・wave+2dB・WebKit・400カード・報酬PG/同時claim・ホームベル成功）。既存home-legibility実機サイズtestのみ320px HUD237px（上限160）で失敗。閾値を維持し、95f61f4 CI52476294963で167.39pxに圧縮、なお7.39px超過。最終 **a29dcbd7b48398703a53a3dde9e3c92e5b4ab9f2** [CI52477324245](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52477324245) にて余白のみ削減、17:00前の早期home-notices job162343153069合格（320=155.39px、390/428=151px、既存160基準・44pxタップ・safe-area、contrast、設定、XP/coin/4タブ、ベル未読6端末条件合格）。全11CI残り待ち。署名枝a5a5199から非force FF可能確認済、まだ移動/署名/Apple操作なし。本人実機確認後に一般審査・公開承認を取り、OFF報酬の有効化は別途。新規100/招待100双方の実稼働を公開前に確認。友達18241独立監視。

## 53. V5一般版候補の全CI合格（2026-12-29 17:07 JST）
- [PR116](https://github.com/zeazzi244-jpg/mushiverse/pull/116) exact a29dcbd7b48398703a53a3dde9e3c92e5b4ab9f2、[run52477324245](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52477324245) 11/11 全合格、Node1019/1019 fail/skip0、browser job162343152930全40 steps成功/skip0（V4ファイル82.286s、カードShadow Archive57.6s、10連手動・既所持短縮・SSR/LR・skip・高演出一回、旧wallet/カード不変、全battle/KO/owner isolation/ホーム/チュートリアル）。home-notices job162343153069 strict HUD 155.39/151/151px、44px操作、ベル未読6条件合格。native Swift 3ピーク.920011、RMS約+2dB、unsigned BUILD SUCCEEDED。PG17 +100 welcome/+100 referral 両立24同時、招待者100+新規招待200各一度、旧50・paid/card/IAP保全。全400カード一致。実機での音量・振動・発熱/ログイン・報酬OFF表示は未確認。
- 17:07本人へ最新版a29dcbdの**本人限定TestFlightのみ**の許可を質問済。署名枝dev/rikuto2-card-rarity-internal-20261226はa5a5199でa29dcbdへFF可能。許可後にexact署名枝CIを通してbattle_internalのみ署名。新ビルドの独立Apple GET、本人確認を待つ。友達18241/本人18741を一般版として再利用しない。一般審査/本番配信、報酬Edge配備・有効化は別の承認と検証が必要。既存カード/コイン/課金/購入履歴/確率・オンラインOFFは維持。

## 54. 統合版本人限定TestFlightの承認（2026-12-29 17:11 JST）
- 本人がa29dcbd7b48398703a53a3dde9e3c92e5b4ab9f2の本人限定TestFlight許可（17:11、全11CI合格後の選択）。既存専用署名枝 dev/rikuto2-card-rarity-internal-20261226 をa5a5199からexact a29dcbdへ非force FF。署名枝CI 52479262496 release/card-front合格、browser待ち、replay CI52479262454 / referral52479262485 / unsigned-ios52479262690 全成功。17:14時点、GitHubの署名workflowフォーム準備（専用branch, battle_internalのみON、他全OFF、version空）、**未実行**。ブラウザCI完全合格後1回だけdispatch、既存の重複runを確認すること。#186は最終処理step失敗でも18741の独立Apple GETは配信確認済み、再uploadしない。
- 今回は一般配信候補の実機用（V5・音量強化、お知らせ/コンパクト、報酬OFF）。一般審査/本番配信・報酬Edge/有効化・友達18241変更なし。新ビルドのApple独立GETで本人のみを検証してから本人へ更新指示、後続は本人実機確認。

## 55. 本人限定署名run #187 実行開始（2026-12-29 17時台 JST）
- 署名枝exact a29dcbd、CI52479262496 3/3全成功（browser全step合格）、replay/referral/unsigned独立CI合格。既存署名run重複0を照合してGitHub正規UIでbattle_internalのみON、sandbox/net/review全OFF、version空、対象本人限定branchを確認し1回dispatch。 [run52481853800](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52481853800) #187、job162358144034 archive実行中、attempt1なら18841。本人へ開始通知済。再dispatch禁止。Appleの独立GET専用候補aec6729b53a018c8f26b6692ec37a3052e045b1f（署名run/head/branch/attempt/export・owner前後の証明必須）は準備済、export成功後に新枝dev/rikuto2-owner18841-readonly-20261229を作成し、実Apple VALID/INTERNAL_ONLY/IN_BETA_TESTING・安全なowner group1個・individual0を確認してから配信完了通知。
- 18241は独立GET run52469743735 job162358337150、17:29:27 JST WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、invitationReady false・旧fingerprint厳密一致・公開linkOFF・tester0・書込0。新18841の実Apple GET確定後は3つ目の承認済owner関係のみを慎重に差し引く新監査へ移行する。一般版審査・公開・実報酬有効化・友人招待なし。既存資産/課金設定不変。

## 56. 統合18841 本人限定TestFlight配信確認（2026-12-29 17:35 JST）
- 署名#187 run52481853800 exact a29dcbd7b48398703a53a3dde9e3c92e5b4ab9f2、archive/owner audience/preupload recheck/export成功。独立監査dev/rikuto2-owner18841-readonly-20261229 commit aec6729b53a018c8f26b6692ec37a3052e045b1f [GET run52482859009](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52482859009) job162361536610成功。17:35:45 Apple GET build 18841 id e3577b68-55a1-47a6-a234-e2e23ebd839b VALID/INTERNAL_ONLY/IN_BETA_TESTING/NOT_APPLICABLE，ownerOnlyAssigned true，Account Holder group1/individual0，write0。本人へTestFlight 1.0.12(18841)更新＋音量/10連V5/ベル・ホーム/ログイン確認を依頼済。新規・招待100はOFF、本番審査/公開なし。最終署名ログが遅延しても再upload不要。
- 18241監査：厳密に18841 owner group関係1件を先に除外、以前の実fingerprint 9d4001826dbc817532458f436c84b2cfcd7d44cdfab2155862181ba6a8693ad0、次に18741を除外2f47ad95410d16d298a3a43a7e880f5efece2fbf2a2cf3c067e2123dce6e0ee3、最後に18641除外元da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973一致の新監査を作成。隔離枝 dev/rikuto2-review-beta-status-owner18841-20261229 head 41683a3c9349d8401a66eb4d6ea37267e3c6af7a [CI52483217058](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52483217058) mock/GET待ち。書込、公開、通信、報酬ONなし。旧友達審査は17:29 WAITING、今後この厳格監査の成功後のみ監視更新。

## 57. 18841署名完了・友達18241監査更新（2026-12-29 17:38 JST）
- 署名#187 run52481853800 最終 SUCCESS、export/Apple processing/owner confirmation成功、独立GET併用で18841配信済。本人に実機依頼済、再upload・公開なし。
- [CI52483217058](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52483217058) exact 41683a3c9349d8401a66eb4d6ea37267e3c6af7a 2/2、1023/1023 fail/skip0。17:37:53 GET 18241 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、invitationReady false、actualFingerprint149709dbda782907a88c8e5006dddf287fc634bdd3da10d9c1ac393b13c78651。18841/18741/18641のexact3 owner関係以外を除外せず各中間/原指紋一致、3 approved flags true/関係数3、tester0/linkOFF/autoNotify false、individual/一般審査attachmentなし、write0。既存hourly監視を新GET job162362726326へ更新済。審査結果未変化、招待・本番通信・報酬ON/一般公開なし。

## 58. 18841本人検証・収集ランキング不一致修正（2026-12-29 17:57 JST）
- 本人17:52 TestFlight画像で図鑑395/400・総11230、ランキング自身390/400・公開390/400の差を報告。17:53「よろしく頼む」「他の項目はOK」＝18841の音量、V5、ベル/ホーム他は本人合格、収集差のみ残り。実コード原因：ranking collection(user)が端末raw walletのみ、図鑑renderは初回相棒+現アカウントepoch/履歴検証済mushiverseDuelCardCountsの名前を併合。カード消去なし・ランキング数値の不一致。
- [Draft PR117](https://github.com/zeazzi244-jpg/mushiverse/pull/117) isolated dev/rikuto2-ranking-ownership-20261229 exact **29a4556cdfb602b8af8fd7b82eb34c7805406ac1** base18841 a29dcbd7、index.html共通readCollectionOwnership（端末/初回相棒/verified receipt count union、図鑑/ホーム/実績/ランキング共通）、auth UID/待機・他owner隔離維持、duel-inventory/相棒/ストレージのイベントで即再集計。既存opt-inのみ同期、未参加auto登録なし、未取得履歴で自動減少禁止、同時syncの再要求保持。コイン、カード、購入履歴、抽選/確率、IAP、DB/Apple書込なし。
- [CI52486091240](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52486091240) 早期home-notices job162372335488 PASS: 実画面端末390＋サーバー5→395、相棒1→396、ランキング/図鑑/ホーム一致、重複ID/名前除去、未参加/他アカウント/取得障害の降格なし、コイン/カード不変、HUD/ベル合格。本人へ修正再現合格を報告済。全11CI待ち、新exact版の本人限定配信はまだ未承認/未実行。一般版はランキング実機確認＋別途承認後。

## 59. 収集ランキング修正全CI合格（2026-12-29 18:27 JST）
- [Draft PR117](https://github.com/zeazzi244-jpg/mushiverse/pull/117) exact **1abd8496b51d3834928906077d593342eb59317e**。29a4556後は従来VMテストの共通所有数projection実行前提と静的表示検証を整備、既存assert維持・共通集計テスト追加。製品差分なし、テスト無効化なし。
- [CI52486788972](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52486788972) 最新attempt **11/11成功**、release job162383861573 1020/1020 fail0 skip0 cancel0、browser162383865678/home-notices162383792574 実画面端末390＋verified server5→395＋相棒1→396、共通ランキング/図鑑/ホーム一致、重複・未参加・他ユーザー・無履歴降格防止、資産不変。loud-sfx初回のUbuntu apt timeoutのみ再実行、job162383789903実グー/チョキ/パー各1cue・mute・コイン不変合格、400種カード、iOS unsigned、PGや報酬OFF統合含む全工程成功。本人限定TestFlightのexact修正版配信承認を依頼済、未署名/未配信。一般公開なし、100報酬OFF維持。
- 18241 GET監査 [52483217058](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52483217058) latest job162388588185 18:26:44 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、invitationReady false、protected fingerprint原一致・actual 149709dbda782907a88c8e5006dddf287fc634bdd3da10d9c1ac393b13c78651、厳密owner3関係のみ、tester0/linkOFF/autoNotify false/individualなし/一般審査attachmentなし/write0。招待なし・監視継続。

## 60. 一般版アップロード専用準備・署名開始（2026-12-29 18:34 JST）
- 本人18:27「一般ですすめて」、ランキング修正版の本人限定再配信は省き1.0.12一般候補の準備を許可。実機確認は18841のランキング以外、修正395種類は自動テストのみ。一般審査提出・公開は別途承認、最終公開は本人判断。
- [Draft PR118](https://github.com/zeazzi244-jpg/mushiverse/pull/118) isolated dev/rikuto2-general-candidate-20261229 exact **7f1b3571c677a8aa8f2601c132adca197d5d1881**, verified product1abd8496から6つの配信専用ファイルのみ追加/変更、製品差分なし。元の内部署名job不変。専用手動general+review_candidate両true/version1.0.12、内部3mode false、exact CI・base18841署名証明・差分許可6件・Apple GET保護、18241closed group維持。一般候補のAppStore審査紐付け/提出/配信なし、資産・課金・報酬/通信OFF不変。
- [CI52491811258](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52491811258) job162391578045 SUCCESS、1023/1023 fail/skip/cancel0（既存1020＋新3 mock）、iOS/コインrelease gate成功。GitHub UIで上記manual入力のみ確認、1回実行。署名 [#188 run52492371311](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52492371311) queued、exact7f1b357、予定18941（実ログ確認後確定）、まだApple upload未確認。再実行・公表は確認後。18241監視は継続。

## 61. 一般版のApple事前確認修正・再開（2026-12-29 18:42 JST）
- #188 52492371311 はexact CI/diff/owner baseline成功後、Apple GET preflightのみ Unknown or public group distribution で停止。build number割当、署名、export、uploadすべてSKIPPED。18941は配信されていない。GET診断 [52493131129](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52493131129) で内部groupはhasAccessToAllBuilds=true、閉鎖18241外部groupはAPI明示null（publicLinkEnabled=false、リンク無し、exact group/name）。内部はbool必須、exact外部だけ明示nullを非適用値として認め、外部auto=true/不明欠落/リンク・他ビルド・tester/autoNotify禁止、既存group hash差分監査維持。
- PR118最新 exact **370e8eabddda14834550f9f9dea0668139c01bc7**（チェック2ファイルのみ、製品変更なし）。[CI52493257905](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52493257905) 1023/1023 fail/skip/cancel0、独立[GET52493284992](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52493284992) exact診断1acdd932 18:40:56 preflight now passed, writeCount0。新head/重複なし確認後、UI同じ2チェックとversion1.0.12で1回再開。
- 署名 [#189 run52493667303](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52493667303) exact370e8eab、in_progress、予定19041（実ログで確定）。本人に事前確認解消・再開を報告。審査提出/公開、本番資産/報酬/通信、18241グループ変更一切なし。upload完了後にApple GETで検証し一般審査提出は別途本人承認。

## 62. 一般版1.0.12 (19041) Appleアップロード完了（2026-12-29 18:52 JST）
- [署名#189 run52493667303](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52493667303) exact370e8eabddda14834550f9f9dea0668139c01bc7 job162397885373 SUCCESS、全必須step成功。Apple GET 18:52:02 build19041/id6ba8b716-93a0-42a6-bac2-5510e9f50866 VALID/APP_STORE_ELIGIBLE、internal IN_BETA_TESTING/external READY_FOR_BETA_SUBMISSION/autoNotify true（候補の通常状態、18241側のautoNotify false維持）。deviceInstallationVerified=false。18:52:38 post GET合格：外部テスター/β審査・AppStore審査紐付け無し、一般審査未提出/公開無し、既存AppVersion/group指紋保護（候補の自動owner group関係のみ別扱い）。再upload禁止。
- 本人に19041アップロード完了と、一般App Review提出の別途承認を依頼済。公開は本人判断。新規/招待100/通信はOFF、既存資産・IAP7価格/課金・購入履歴不変。ランキング修正の新実機未確認、本人18:27一般候補を選択、1023/1023全合格。18241の監査に新候補の自動owner関係があれば厳密1関係差分を検証し更新、指紋単純変更禁止。

## 63. 19041一般審査提出の本人承認・事前調査（2026-12-29 19:03 JST）
- 本人18:58「一般版の審査提出を進める」、続けて「できるようになったら教えて」。1.0.12(19041) 一般App Review提出を明示承認、最終公開MANUAL、本人判断。提出・審査の進展を通知。新規・招待報酬/通信OFF、IAP7/追加下書き/カード・コイン・購入履歴不変。
- Apple GET [52496383701](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52496383701) exact930080c4 19:00:30：1.0.12 draft ad159757-29ff-4e8d-8d7e-cce53e4ab776 PREPARE_FOR_SUBMISSION/MANUAL/buildなし。既存1.0.11 READY_FOR_DISTRIBUTION、11 version、既存審査10 COMPLETE。JA loc e512e42d-b392-4aa3-a80e-6f0a18752c87 metadata complete、7 screenshot all COMPLETE、既存Review detail連絡先完備/dedicated demo名あり（以前の一般審査アカウント）、password値未読。新規draft不要。build19041 VALID/APP_STORE_ELIGIBLE、暗号化exempt。
- 新隔離枝 dev/rikuto2-general-review-submit-19041-20261229 exact6311227965b32e561c9115dcf8f5aded6cb57f0e：既存version/metadata/課金を保護し、一般レビュー対象19041のみ、whatsNew更新→正確なbuild attach→new review submission→single version item→submit true、その後WAITING_FOR_REVIEW + MANUALをGET検証。公開APIなし、既存レビューアカウント変更なし、パスワード存在のみランナー内確認・ログなし、再実行禁止。新mock CI [52496948909](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52496948909) 待ち、まだApple書込なし。CI合格後、手動workflowのgeneral_review_submitだけtrue/その他 false/version空欄で一回提出。部分失敗時はGET確認し重複POST禁止。
- 18241監査を19041のexact auto owner relation1件のみ除外する新branch dev/rikuto2-review-beta-status-general19041-20261229 exact97e6d91bf39e89c3cddf46813ac1b406ba29b7e8 に更新。[CI52496317779](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52496317779) 2/2、1025/1025 fail/skip0、19:00:12 GET WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW, invitationReady false、fingerprint 1c867a62f5cf7fdb4fc74b559265f832ea57fe7ceb27a000450d7837d45742b2→19041厳密差分除去149709dbda782907a88c8e5006dddf287fc634bdd3da10d9c1ac393b13c78651→以前3段→原一致、関係4のみ、tester0/linkOFF/autoNotify false/write0。hourly監視更新済。一般審査提出後は、version ID/MANUAL/build/stateの承認済差分だけ厳密に正規化し旧保護を維持する必要あり。友人招待/通信ONなし。

## 64. 一般審査の途中状態と失敗した動画特定（2026-12-29 19:27 JST）
- #190 run52498092415 exact63112279、1026/1026 CI合格・本番GET guard成功。19:10:47 JA更新内容保存/既存審査連絡先・パスワード存在確認、19:10:53 1.0.12 MANUALへbuild19041紐付け、19:10:54 submission ID **1a544437-3792-4e93-a401-0116fe2fb3b3**作成、item POSTがHTTP409で停止。GET52499145921 exact994bcb92で唯一の下書きREADY_FOR_REVIEW/items0、version PREPARE_FOR_SUBMISSION/MANUAL/19041 attach exact、notesMatch true。公開/審査送信なし。#190再実行禁止。
- #191 run52500278213 exacte4e36ed778759d211d35704a3d1f83ca4fb31fc8、CI52499420776 1028/1028、既存下書きだけのitem POST再試行もHTTP409、診断 **STATE_ERROR.ASSET_STATE_INVALID.APP_PREVIEW** 19:24:02。原因はApple側の紹介動画失敗データ。GET [52500627297](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52500627297) exacta2792ccd23b4bdaaf21d4af56aa3afa1e564d8b7 19:25:41、draft preview set931f4383-f46a-4c31-8657-06feba6c7837: 正常0d892584-69e1-4b37-8db4-efc1707593b0 COMPLETE/20,006,218 bytes/動画URL有、失敗7a59313e-a3a3-432b-92bf-7de4b57bb2ca asset/video FAILED/ASSET_FAILED/1,392,729 bytes/動画URLなし。公開1.0.11の正常a49cb328-dbe8-40bb-808a-8cdb2fc46437 COMPLETEは別ID。本人に失敗下書きのみ整理・正常動画1本+スクショ保持と報告。
- 新隔離枝 dev/rikuto2-general-review-preview-repair-19041-20261229 exact35194fabb859989b3ef5e2552247c8a9bc2f6ee1：既存下書き/正確ビルド/過去審査/metadata検査後、draft唯一FAILED・再生URLなしだけDELETE、正常draftと公開previewおよび7スクショを前後再確認、既存SIDのみitem→submit（新draft/公開/IAP書込なし）。CI待ち。削除対象は未公開の失敗placeholderのみ、カード・コイン・購入・正常previewに変更なし。
- 友人18241の新監査 branch dev/rikuto2-review-beta-status-general-review19041-20261229 exactc9b3e57823c3a3a277820d8f985efc08f5fa616c [52500722639](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52500722639) 2/2、1026/1026 fail/skip0。19:26:30 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW, invitationReady false、actualFingerprint c34f2c5f60a2d05a2e6f352ded585977b5d378210f2e60e8fe06d77209eba7c2。一般1.0.12の明示承認済MANUAL/19041 attachment/stateのみ元に戻す→1c867a62f5cf7fdb4fc74b559265f832ea57fe7ceb27a000450d7837d45742b2→4 owner差分除去各中間/原一致。関係数4/全5 approved flag true、tester0/linkOFF/notifyOFF/no individual/18241 no App Store attachment/write0。監視更新済。

## 65. 一般版1.0.12（19041）審査提出完了（2026-12-29 19:44 JST）
- 本人18:58「一般版の審査提出を進める」承認、19:44本人へ提出完了通知。**一般版の提出工程100%完了、Apple審査待ち・手動公開**。公開操作は本人判断、まだ一般配信していない。
- #192 [52502031826](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52502031826) exact35194fabb859989b3ef5e2552247c8a9bc2f6ee1、1030/1030。19:34:24 失敗下書きpreviewのみ削除、正しいdraft/公開preview・7スクショ保持、既存SID item一件作成成功。plain GETに関連version省略され提出前guard停止。公式include GET [52502365564](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52502365564) exact054ed48303d95cfe4018a20728fcbdede825b60bで唯一正確なitemの紐付け確認。
- 最終branch dev/rikuto2-general-review-finalize-19041-20261229 exact b1f4f17a0cc10679f35cdc748c9e835b960d8395、[CI52502583475](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52502583475) 1032/1032 pass,fail/skip/cancel0。#193 run52503557538、19:43:49 正確な既存item・MANUAL確認後 submitted=true PATCH一度。直後別version list stateのguard EXACT_VERSION_MANUAL_STATE で停止したが、再GETで実提出成功を確認。#190〜193再実行・重複投稿禁止。
- **確定証拠** [GET52502365564](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52502365564) 最新attempt job162431736690、19:44:31–32：version **1.0.12**（ad159757-29ff-4e8d-8d7e-cce53e4ab776）WAITING_FOR_REVIEW、build **19041**（6ba8b716-93a0-42a6-bac2-5510e9f50866）exact attached、MANUAL、SID1a544437-3792-4e93-a401-0116fe2fb3b3 WAITING_FOR_REVIEW、唯一item関係も正確、notesMatch true/writeCount0。一般版を再ビルド/アップロード/再提出しない。承認時本人へ通知、公開操作は本人。
- 友達用18241監査はexact e4cebb714a21e61c883b51a8b8d19d6c574063d1 [52502617674](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52502617674) 2/2、1026/1026 fail/skip0。19:39:16 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、invitationReady false、実fingerprint7190980045767b4072c0fbbe7500265504b069ef238911d819c6c7cdb26493ea、承認済一般READY_FOR_REVIEWのexact version/build/SID/itemと4 owner relationのみ正規化し元fingerprint一致。tester0、linkOFF、autoNotify false、write0。次回は同run read-only最新attemptで監視、承認後に指定友人のみ。オンライン、100 welcome/referral報酬はOFF、既存課金/カード・コイン・履歴・確率・天井の設定変更なし。

## 66. アルバセラフ助っ人の履歴ページ修正（2026-12-29 20:36 JST）
- 本人のストーリー19準備2/3スクショで助っ人欄消失。read-only監査で本人のLR有効証明 (card_id101/rarity LR/valid edition/UUID) 1件、最新50件より古い2ページ目(0-based page1)を確認。消失・資産喪失なし。旧UIは読み込まれたページのみ `mushiverseHasDuelSeraph` で判定。既存助っ人攻撃×2・防御×3、1枚編成、通常/ストーリーを維持。
- [PR120](https://github.com/zeazzi244-jpg/mushiverse/pull/120) isolated dev/rikuto2-alba-assist-history-20261229 exact **00c9d1303efee73d2a3bae99aa8f5f6632923c5b** based on submitted 19041 product 370e8eab. 既存認証済 read-only unified_status ページを別に照合、現在owner/epochの有効証明だけ復旧、未知・失敗・上限超過は再確認導線。画面をブロックせず進行中戦闘の倍率変更なし、アカウント切替で証明・リクエスト解除。元の残高・UI履歴・抽選/課金/確率/天井/LR限定3枚/本番DBやEdge変更なし。既存チュートリアルの助っ人無効維持。
- [CI52512115539](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52512115539) 2/2成功、1028/1028 pass fail/skip/cancel0、実ブラウザ390/428でStory19、通常、最新ページにLRなし→過去ページにLRありの復旧、再refresh、別アカウントへの漏れなし、資産不変、既存署名/課金guard成功。iPhone未配信。
- 20:37 本人が「本人限定TestFlightを進める」選択。193の一般提出19041は維持。新規owner専用枝 dev/rikuto2-alba-owner-testflight-20261229 exact **aed5ff6d84c00731a4d206ce531f19d5ac8ed3a4**（上のproduct以降は署名専用workflow/guard/check/testのみ）。専用CI成功後の一回手動実行、battle_internalのみON、他フラグ全OFF/version空。既存Account Holder singleton group preflight、一般1.0.12 exact MANUAL/19041付け保持・新ビルド未存在GET、内部限定署名、後段GETで内部group1/外部0/individual0/一般紐付け0確認を要求。本番審査中の19041を取り下げない。追加費用・既存資産/購入/本番フラグ変更禁止。

## 67. アルバセラフ修正版本人限定19541・Apple処理待ち（2026-12-29 20:53 JST）
- 本人20:37限定TestFlight承認、署名枝 exact aed5ff6d84c00731a4d206ce531f19d5ac8ed3a4 [CI52512787215](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52512787215) 2/2、1031/1031合格、fail/skip/cancel0、Story19・通常バトル実ブラウザ成功。**#194 run52513110551** exact、job162463550402、署名/Archive/owner preflight/general build19041維持/未存在確認/exportすべて成功、一般job skipped。20:44:37 GET build19541 unused,true/generalAttached19041/manual true/writeCount0。20:47:08 Xcode「Uploaded package is processing」成功。20:51 GET processingタイムアウトで停止。二重アップロード・#194再実行禁止。
- 独立GET専用枝 dev/rikuto2-owner19541-readonly-20261229 **34fd37d73be41dbe546dc1332e60e52f632f9dd9** [run52514804509](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52514804509) job162469211096 success、20:53:07 19541 visible=false/writeCount0、既存一般exact1.0.12/19041 MANUAL確認済み。Apple処理待ち、次のGET専用確認を予定済。VALID/INTERNAL_ONLY/owner group一件/individual0/external none/一般attachなし確認後のみ本人へ更新可能通知。友達18241審査待ちの厳格監査には実19541 ID確定後に唯一の正確なowner relationを追加正規化する。既存カード/コイン/購入履歴/確率/本番報酬/通信/公開は不変。

## 68. 本人限定19541配信完了（2026-12-29 21:01 JST）
- 19541 Apple独立GET run52514804509 attempt2 job162473227234 成功。21:00:49 build ID **5ab5075f-e5d2-4448-b14f-2c4100a0d55a** VALID INTERNAL_ONLY、21:01:24 **IN_BETA_TESTING/NOT_APPLICABLE、ownerOnlyAssigned=true/group1/individual0/generalAttached19041/MANUAL/noGeneralAttachment=true/writeCount0**。本人へTestFlight1.0.12(19541)更新＋ストーリー19話で虫選択後ALBA助っ人表示を確認依頼済み。実機確認は未受領。#194のprocessingタイムアウトはアップロード不成功ではない。再アップロード禁止。
- 友達18241審査監視を、新しい厳格なGET専用枝 dev/rikuto2-review-beta-status-owner19541-20261229 exact **8adeb1e7fb798d9aa02c0f99c3ac91554b917b26** へ切替準備（CI待ち）。19541の独立署名・Apple GET証明、INTERNAL_ONLY/owner group唯一/individual0/externalなし/一般紐付けなしを検査し、唯一の19541関係を除いた上で以前の19041 WAITING時実指紋458701050c2edc0847110a36da1eaaf4c263e023b12bb6cf3492138d6677fcf2 と旧一般状態・4関係・baselineの厳密比較維持。一般公開、友人招待、報酬/通信ONの書込なし。

- 21:05:31 友達18241審査GET [run52516397526](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52516397526) exact 8adeb1e7fb798d9aa02c0f99c3ac91554b917b26、2/2、1027/1027 fail/skip/cancel0。WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、invitationReady false、actualFingerprint e296d0d08b91a3da0ceaca64e6298235f6eb94cfae9247987f20931bd0125098、唯一19541の関係除外→458701050c2edc0847110a36da1eaaf4c263e023b12bb6cf3492138d6677fcf2→既存一般19041と4関係の厳密比較→原 baseline da958b29fd722b05f486ce3a110428b908f92e41c7dd12e12d36fd75c7fa6973一致。6 flags true/count5、tester0/linkOFF/notifyOFF/individual0/18241一般attachなし/write0。今後同runのread-only最新attemptのみで監視更新済み。本人19541実機確認待ち。

## 69. 一般版公開・友達限定配信・初回オンライン実機試験（2026-12-30 09:26 JST）
- 03:23 一般版1.0.12/19041 APPROVED、PENDING_DEVELOPER_RELEASE/MANUALを独立GETで確認。本人08:00手動公開、GET run52502365564 job162874279595 READY_FOR_DISTRIBUTION/COMPLETE/APPROVED・write0。09:34日本のApp Storeで最新1.0.12表示を確認、一般公開完了。19541のALBA助っ人修正は未一般公開。本人08:06『アルバセラフの助っ人』使用可能と実機確認、19541合格。
- 友達用18241は12/29 23:28 APPROVED。12/30 08:15/08:25本人が正確な閉鎖外部グループMUSHIVERSE Online Pilot 18241に指定2名を個別招待、スクショで招待済みと唯一ビルドを確認。公開リンクなし。友達1名のインストール・起動を確認し、今回実機試験相手を本人が選択。
- 09:06本人OFF配備承認。新規Edge online-private-pilot v1、JWT必須、固定OFF＋既存環境変数ゲート、7ファイル実GET完全一致。既存22 Edgeソース・JWT設定不変、allowlist0/新旧RPC grant0、DBフラグOFF。09:08明示的に本人と選択友人の2アカウント・最長2時間のみ許可。本人09:19環境変数保存、既存Edge自動版更新のみソース不変。新Edge v3は正確な二者＋絶対期限2026-12-30T02:20:00Z・環境変数・認証・DBゲートの多重制限。限定DBトランザクション、2人の期限付きallowlist・資格metadata・厳密新RPC grantのみ付加、旧RPC拒否0・一般ランク/報酬/ソーシャルOFF。第三者拒否、自分との試合拒否、本人100/友人75対象種、実DBロール能力2許可/部外者拒否確認。資産・購入処理変更なし。期限自動終了は11:20 JST、期限後解除処理予定。今回の試合記録は削除しない。
- 09:26 本人『できたよ』。独立read-only DBで指定2人のprivate match finished/11 rounds/勝者記録済み/切断勝ちなし。実機で初の1対1オンライン対戦成功。本人の改善要望『いきなりスタートしてびっくりした』『必殺技が使えなかった』。双方の準備OK→3秒→BATTLE、および必殺技ゲージと状態の明示の方針合意。

## 70. 開始前準備と必殺技の統合候補（2026-12-30 09:37 JST）
- [PR121](https://github.com/zeazzi244-jpg/mushiverse/pull/121) f2daa8e872fc4a73cb498d8a2f51efb8010c93d8 [CI52646529696](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52646529696) 2/2・1032/1032。両者カード表示・準備OK、サーバー3秒カウントダウン、両者確定前の開始/旧クライアントの早期初期化拒否・第三者拒否・重複ready idempotent・旧10秒じゃんけん維持。新RLSテーブルとOFF専用候補SQL。既存テストを無効化しない。
- [PR122](https://github.com/zeazzi244-jpg/mushiverse/pull/122) 394963a9192d1f8efd1ffed97af85b24c8a71f4b [CI52646639672](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52646639672) 7/7・1035/1035。元の必殺技は100%ゲージになるまでボタン非表示、勝利時にのみ発動。改善はチャージ中常時表示・100%金・選択緑・発動表示、ゲージ/既存ダメージ/勝敗計算を維持、両座席発動・あいこ/負けにゲージ維持確認、既存4モード回帰。
- [統合PR123](https://github.com/zeazzi244-jpg/mushiverse/pull/123) dev/rikuto2-online-ready-special-integration-20261230 exact **65f0cec61bf31098750e23e00051a6bde6db03ed** [CI52647139923](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52647139923) **3/3、1039/1039 fail/skip/cancel0**。実390/428ブラウザ+隔離PG15、開始前双方承認/片方の3秒超待機、3秒、KO/reconnect、両座席の必殺技発動とゲージ消費を同じ統合経路で確認。保護fixture fingerprints一致。既存署名/課金/カード/確率/天井/採用済BGM変更なし。現行オンライン限定試験を停止・変更せず、新候補は未配備・未署名・未配信。現試験終了後に本番OFFを検証してから、個別承認のもと候補SQL/Edge OFF配備、双方新TestFlight配布の準備。一般公開や報酬ONは禁止。本人への成功報告と現テスト終了タイミングの選択依頼済み。

## 71. 限定対戦停止・30秒・修正版1.0.13準備（2026-12-30 09:58 JST）
- 本人09:39に現在の限定試験終了を選択。2試合/23ターンの履歴を維持し、DB pilot/battle OFF、allowlist二者無効、資格metadata解除、新旧RPC grant0、EdgeハードOFFを確認済み。
- 本人の実機指摘：相手の手が分からない、ダメージ後の次の10秒が早すぎる。09:43「待ち時間30秒に変えよう」。[PR124](https://github.com/zeazzi244-jpg/mushiverse/pull/124) exact 584b1122846b1bdbdf88f28fada880653fb24ee4 [CI52648476515](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52648476515) 3/3、1040/1040、fail/skip/cancel0。未確定の手の秘匿、両者確定の同時公開、大きな双方の手と結果の3秒表示、次の最大30秒の手選択、両者確定時即判定、CPU/チュートリアル10秒維持。実ブラウザ2台相当+隔離PG15で検証。
- 本人09:48「修正版1.0.13の限定TestFlightを準備」承認。製品候補812fce8e7b49da806b97d9fd1422bbf0dc4be5dc [CI52648907594](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52648907594) 4/4、未署名iOS成功。新 ready/30s 候補SQLをOFFのまま適用、ready_checks 0件/RLS ON、pilot/battle OFF、active players0/旧2試合23ターン保存。Edge online-private-pilot v5、JWT必須＋ハードOFF、7ソース完全一致、他22 Edge不変。通信再ON不可。
- 署名専用隔離枝 dev/rikuto2-online-1.0.13-upload-20261230 exact 6a1efe60c7e2583f18b56e6fecbbc3df3633d843 [guard CI52649350905](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52649350905) 成功。署名配備 [#195 run52649964712](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52649964712) 実行中。Apple事前監査、署名ガード成功、Archive中。一般配信job/既存署名job skipped。実Apple VALID・APP_STORE_ELIGIBLE・本人内部グループのみを確認後に通知。友人外部審査・配布、一般提出/公開、通信ON、報酬ONはこの承認に含まない。
- 09:57 本人「全てはムシキングを参考にして作って欲しい」。今後の全体設計基準として、直感的なじゃんけん、相手の手と判定の明瞭さ、HP/ダメージ/必殺技の迫力、得意手・カード情報の見やすさ、収集と物語、子供にも分かる操作感を優先。ムシバースの独自画像・名称・音楽・キャラクターと既存400カード、資産/購入履歴/確率/天井/採用済BGM・新公式森金枠アイコン・2Dカード形式は保持。他作品の音楽/画像等の複製や3D復活、現行署名候補への割込みはしない。

## 72. 1.0.13（19641）本人限定TestFlight到着（2026-12-30 10:05 JST）
- [run52649964712](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52649964712) job162932568140 success、他2job skipped。10:00:56 upload succeeded、10:03:02 Apple VALID、build19641 ID 0bc3e730-232d-4cc7-b593-c5b30fc25ef0、APP_STORE_ELIGIBLE、内部IN_BETA_TESTING、外部READY_FOR_BETA_SUBMISSION、deviceInstallationVerified=false。10:03:51 独立post GET のgroupHash/attachmentHashがpreと同一、ownerOnly=true、外部配布・審査・一般版紐付けなし。本人には更新を案内済み。既存対戦OFF、友人再試験用の新しい一名限定閉鎖グループ・ベータ審査は明示承認待ち。一般公開・通信再ON・追加費用・資産変更なし。

## 73. 1.0.13（19641）友人用閉鎖ベータ審査提出（2026-12-30 10:12 JST）
- 本人10:08選択承認。新規独立の閉鎖外部グループ MUSHIVERSE Online Pilot 19641 ID2501575e-7505-4628-8d8d-36d0eec2a48e、19641のみ・テスター0・公開リンクOFF・自動通知OFF。旧18241グループ、内部本人グループ、App Storeの1.0.12/19041と全一般紐付けの監査ハッシュ一致。2言語What’s New更新、6件の限定Apple操作以外なし。旧グループへの配信、一般公開、通信再ON、資産変更なし。
- [run52652255832](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52652255832) exact 5dae4c03b36b4b42aa79b775bc96e365f4e98087 dev/rikuto2-beta-review-19641-20261230、job162940115084 success。10:11:32 GET確認 WAITING_FOR_REVIEW / WAITING_FOR_BETA_REVIEW。attempt1のみ書込み、以後同一runの再実行はGET限定。審査承認を監視、本人へ通知後のみ選択済み友人1名を招待、通信再ONは別承認。重複提出禁止。
- 別ワークモードの独立PR125/4ab527d56141bb83b753285e5b18b876a0ff5a33 はHPゲージ約0.46秒、攻撃・被弾・必殺技SE・合言葉コピー、ローカル10/10。本人10:10からの指示として812fce8の1.0.13製品基準へ新規独立枝で安全統合、最大30秒/結果3秒、READY・手同時公開、再受信二重発火なし、既存素材・BGM/公式アイコン維持、全テスト・未署名iOSまで依頼するコピペを渡した。ワークモード直接送信不可、PR125未配信。19641の署名枝、審査、サーバーには干渉しない。

## 74. ワークモード対戦演出統合・次のビルド候補（12/30 10:19 JST）
- [PR126](https://github.com/zeazzi244-jpg/mushiverse/pull/126) dev/online-impact-19641-20261230 exact 01a4446205de519ebcc22e539fff6891c78fbcc5 / base812fce8e7b49da806b97d9fd1422bbf0dc4be5dc、[CI52652881212](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52652881212) 4/4、full regression1040/1040 fail/cancel/skip0、pilot/pilot-special二端末実画面＋保護fixture確認成功、iOS unsigned成功。PR billing/release CI52652894275および52652891757も3/3成功。Work報告：攻撃側踏み込み・実HP減少数値・0.46秒HPゲージ・既存SE同期・重複演出抑止・合言葉コピーと再接続。実iPhone2台の通信遅延・打撃音のタイミングは未検証。候補は未署名・未配信、19641の既存ベータ審査は継続。本人へ確認済報告。

## 75. 種別レア度固定・強さ上限の本人承認（2026-12-30 10:47 JST）
- 実機でNo.027ロクサ図鑑N/Lv45/145、バトルSSR/Lv45/265を発見。固定カタログと歴史的サーバー報酬レア度で表示・能力予算が異なる。読み取り集計：本人のクラシック100種中56種が基本レア度より高い歴史的取得記録、7種がSSR。正当取得・カード数・購入・履歴を削除しない。
- 本人10:35「レア度はそのままN 強さは別」、10:36「レアな昆虫はレアじゃないと意味ない」、10:37 ダブり強化率考慮。固定表示の独立候補 aa380a19f334e389483aa10325b89f376f395854 [CI52656398628](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52656398628) 5/5成功、既存能力維持の段階を完了。
- 最新の本人10:42明示選択「全400種類に上限を適用する」、ロクサ含め既存戦闘能力調整を承認。固定種別 N130→155、R160→190、SR195→235、SSR240→300、Lv1 SSR > Lv100 SR、LR助っ人専用維持。所有・枚数・ガチャ確率・天井・購入・歴史的取得レア度は不変。ダブり初期成長が少し速く後半緩やかなカーブ。ロクサLv45の上限側計算145。レア度ではなく実際の能力が種別の固定予算で成長。
- 次版隔離枝 dev/rikuto2-rarity-power-cap-20261230 exact 969c846c385956a3e4d4f3a5dadf84270ce3b56a [CI52657383516](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52657383516) 実行中。400×100レベル=4万通り、全400カード/2端末相当/iOS未署名検証。CPUと信用済みEdgeクラシックID1〜100の固定階層で同一能力計算、DB照合用の元のreceipt rarityは維持して歴史的証明を破壊しない。現19641のApple限定審査継続、本番サーバーOFF、資産・署名枝・審査・配信には変更なし。既存テストの無効化禁止。今後のガチャ抽選に関する仕様変更は別途監査し、本人承認なしに確率変更しない。

## 76. 全400種の強さ上限・検証完了（2026-12-30 10:54 JST）
- 最終 exact **134daf9809398c9e764dcde7793ad50914066f63** dev/rikuto2-rarity-power-cap-20261230 [CI52657651092](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52657651092) **5/5、1045/1045 fail/skip/cancel0**。全400species×100レベルの4万通り、種別下限上限、レベル単調性、100クラシックIDの一致、歴史SSR証明のN能力上書き阻止、400/400現実画像・全カード表面、2画面幅の図鑑・CPU選択/対戦準備、2端末相当pilot/pilot-special、未署名iOS成功。旧訓練iframeでも不正なレア度上書き防止、元テストの勝利判定/HP・偽tier拒否を維持。ロクサはN・Lv45・145、N155/R190/SR235/SSR300、SSR最小240、LR助っ人専用。本人へ完了報告済み。次版候補のみ、19641既存審査・署名枝・本番通信・配信・ガチャ確率・カード/資産/購入履歴変更なし。

## 77. 強さ調整版の本人限定TestFlight署名開始（2026-12-30 11:03 JST）
- 本人10:58明示選択「本人限定TestFlightを準備する」。製品134daf9809398c9e764dcde7793ad50914066f63の5/5・1045/1045・四万ケース合格を厳格検証。新署名専用隔離枝 dev/rikuto2-cap-owner-testflight-20261230 exact d2eb9123250ba0cd628780ee9c946eeec72cbd68、[run52659454550](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52659454550) #196実行中、19741見込み。cap-owner-guard成功、cap-owner-signed実行中、既存署名/一般job skipped。初回pushのみ・exact diff・元の製品CI5件・既存Appleグループおよび一般版紐付けhash維持・INTERNAL_ONLY必須、既存19641友人審査と旧グループに変更なし。通信OFFのまま。本人実機未確認。
- 19741の実Apple ID確定後、19641外部ベータのread-only監視で新本人限定関係を厳密に除外する必要あり。旧グループ・新外部グループ、一般審査、通信/招待は触れず、19641の審査自然進行のみ確認。

## 78. 次一般版へのワークモード進化分統合（2026-12-30 11:08 JST）
- 本人11:05「ワークモードで進化した部分も次の一般公開でだして」。19641友人審査と新本人限定署名は別進行。一般提出・公開の即時操作はせず、次の総合候補へ全変更を安全統合、本人の最終公開操作を保持。
- ワークモードPR126対戦演出は強さ上限候補134dafに統合済み。PR127 exact48590a1110e50e25e3f48b80757b1a95b33f20b4は「開始後に登録・メール認証した新規ユーザーのみ、ホームベルから1回100無償コインを手動受取」。既存配布OFF/開始日未設定、既存ユーザーは対象外。本番配布の開始・ガチャ・課金データ変更なし。
- 新一般統合枝 dev/rikuto2-next-general-integrated-20261230 exact b5656036a136233c7ab352510ddb283fc1a96ee3 [CI52660183759](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52660183759) 検証中。PR127手動claimにアカウント境界・ベル未読バッジ・表示整合を追加。6job、明示ボタンまで付与なし・一回100・OFF無表示・owner切替/遅延応答・既存残高不変・全400カード/2端末/iOS unsigned。Workのプロフィール内フレンド機能は開発依頼直後、完了PR未確認。完成後改めて差分統合と全回帰。新一般版の署名/審査提出/公開、報酬・オンライン有効化は今回未実行。

## 79. 19741強さ調整版の本人限定配信完了（2026-12-30 11:23 JST）
- [署名#196 run52659454550](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52659454550) exact d2eb9123250ba0cd628780ee9c946eeec72cbd68、guard/signed成功、他2job skipped。独立GET [run52662229592](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52662229592) exact cafa200ee54326c69496bfed0a70c39d965df76a job162973124339 11:22:36 success、19741 ID482a7de7-19b1-4f46-bf19-51a656293de4 VALID INTERNAL_ONLY/IN_BETA_TESTING/NOT_APPLICABLE、ownerOnly=true/candidateGroups1/individual0/candidate generalなし。旧グループ・一般版hash一致、友人19641 external WAITING_FOR_BETA_REVIEW、審査WAITING_FOR_REVIEW、公開リンクOFF/通知OFF/テスター0。書込0。本人へTestFlight更新・ロクサN Lv45/145確認を依頼、実機確認待ち。新GET限定同一runの再実行に19641承認監視を切替。通信OFFを維持。二重アップロード禁止。

## 80. 次一般版のワークモード完成分・初回体験（2026-12-30 11:26 JST）
- PR127新規登録者ベル手動100コイン integrated b5656036 [CI52660183749](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52660183749) 6/6、明示ボタンまでstatusのみ・0付与、受取後+100一回、OFF/owner切替/遅延応答・旧資産保護。PR128/fff653d Work 52659733109成功、プロフィール自己紹介直下のフレンド人数・申請/承認ボタンをc2d4e92にexact統合；既存ヘッダー導線も継続テスト。PR129/8e1669a Work 52660284434 4/4、対戦カードごとの確定手バッジ、必殺金衝撃波・reduced motion遵守。35ee59b統合CI52661069501 6/6成功。本人がWorkで指定したグー赤/チョキ黄/パー青、6b25ffb CSSを反映した最終 e22e4bb68b5f761328e33f4bf92123f361f8649d [CI52661815871](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52661815871) 6/6成功、実画面で両座席のボタンと結果の指定色確認。Workの動画リンクは映像音声を閲覧できず、追加改善は提供映像待ち（現在完成分は統合済）。
- 本人11:23「それを進めて」：優先①新規ユーザー初回体験。一般候補 dev/rikuto2-next-general-integrated-20261230 exact da5eb1a9738131e78ccb74e1c6c7417169eadf4dへ、チュートリアル完了→任意招待コード（スキップ/後日入力可）→サーバー確認で対象readyの場合だけHomeベルを一度案内。認証アカウント境界・15秒期限・他モーダル回避、OFF/対象外・失敗時は開かない。受取は明示ボタンのみ・自動付与禁止。既存テストに実チュートリアル成功/失敗招待、ベル案内のwrong owner/OFF・statusのみを追加。総合CI実行中。本人に進捗報告。報酬/通信OFF、署名19741本人限定・19641の既存外部審査・一般版未変更、全資産・課金・確率維持。

## 81. 初回体験完了・Work動画の追加演出統合（2026-12-30 11:33 JST）
- da5eb1 の [総合CI52662685325](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52662685325) 全6/6成功、1045/1045 fail0、初回チュートリアル・任意招待・ベル案内・フレンドの実画面、個別カード・2端末相当・署名なしiOS BUILD SUCCEEDED。既存資産・配布/通信OFF維持。本人に完了報告済み。
- Workは本人提供17秒画面収録をもとに f0f62acb1c6f06091df6e1495c4a5f9999ddd5c9 [CI52661882547](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52661882547) 4/4確認済み。両者確定手→0.28秒後踏み込み→0.12秒後に接触SE・ダメージ数値・0.46秒HP減少、3秒結果表示とオンライン30秒を維持。変更関数の元ハンクがda5eb1と完全一致することを確認し、種別レア度/強さ修正を保持したまま一般統合枝 exact 23ce1c5b0c7b697be105c7a1d794deabf8d02f0b へ統合。総合CI再実行。別Workで本人はHP減少の新規オリジナル効果音を希望、完成差分未確認。著作権のある元音源・楽曲を複製しない。19741/19641/本番/一般版は未操作。

## 82. 専用HP削減音の統合（2026-12-30 11:40 JST）
- 23ce1c5b0c7b697be105c7a1d794deabf8d02f0b [CI52663699997](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52663699997) 6/6成功、全回帰・iOS未署名・実画面各項目確認。Work本人指示は新規オリジナルHP減少効果音＋ゲージの視認性改善。Work 9dc03af306c850527849371bfd1543948210dcf6 [CI52663619580](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52663619580) success。6発の短い下降電子効果音を既存Audioエンジン・音量設定・停止条件に従って0.46秒で再生し、着弾音と連動。音楽や既存曲の再現ではない。battle-sfx.mjs元blob一致、online-room-ui.js対象関数一致確認し、既存レア度・強さ等保持で一般統合候補 exact 875fb2603cb404d16590508fbc0b3611eb024f61 [CI52664486086](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52664486086) 検証中。Workの追加ゲージ視認性修正完了待ち。実iPhoneの音量/音ズレ未確認。本番・署名・配信・一般審査は未操作。本人に新演出検証合格と効果音統合を報告済み。

## 83. 視認できるHPゲージ統合（2026-12-30 11:45 JST）
- Work 4dd80be4a2adf01f22d2423f9ae1ed902a1e9282 [CI52664156437](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52664156437) 4/4成功。太さ18px、50%以下黄・25%以下赤、0.46秒ゲージ減少、失ったHP分斜線表示、残HP数字維持。2端末KO時に双方の斜線表示とHP0を確認。元CSS/テストblob一致、JS対象ハンク一致、種別固定レア度を維持して次一般候補 exact c1ae286e0af0893d1b8b7ece857c6be5bfd8b139 へ統合。875fb260総合CIは5/6合格、iPhone未署名のみ進行中（11:45）。新候補の6ジョブを再確認。Work最新完了項目統合済、実iPhone・署名・一般審査・本番有効化は未確認か未実施。

## 84. 次一般版の統合候補検証完了（2026-12-30 11:50 JST）
- 最終 exact c1ae286e0af0893d1b8b7ece857c6be5bfd8b139 [CI52665017050](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52665017050) **6/6 success、1045/1045 fail/skip0**、iOS署名なし BUILD SUCCEEDED（job162982379096）。400種固定レア度と強さ上限、オンライン手公開/最大30秒・必殺/攻撃・0.46秒HP減少音と斜線、プロフィールフレンド、新規100コインの明示受取・ベル未読・初回体験と招待案内の統合検証完了。Work最新依頼分（4dd80be）まで網羅、実iPhone音量と通信遅延は未検証。本人19741/友人19641を別扱い維持。一般版署名/審査・公開未実行、通信・新規歓迎・招待100配布の本番フラグOFFのまま。次工程は本人の一般版提出準備または本人限定実機確認の明示選択。最終公開は本人操作、課金IAP/所持資産/確率保護。

## 85. 次一般版1.0.13の署名・審査提出開始（2026-12-30 12:04 JST）
- 本人12:01明示選択「一般版の署名・審査提出を進める」、手動公開は本人、報酬/通信OFFを継続。製品 exact c1ae286e0af0893d1b8b7ece857c6be5bfd8b139（総合CI6/6・1045/1045）から新隔離 dev/rikuto2-general-1.0.13-upload-20261230 exact 3a53120c02d5bbd213091ef0bca6661edd8a5696、[署名run52667692648](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52667692648) #197（19841見込）。署名前のguardテスト、exact 6job/ファイル差分検証成功。署名/Appleアップロード実行中、一般審査未提出。App Store eligible専用、一回pushのみ、19841未存在、既存一般19041/live/手動・19741本人限定・19641/18241友人関係を厳格保護するGET事前後検証。署名後は独立して1.0.13 MANUAL draft、既存メタデータ/審査情報引継ぎの確認、exact 19841 attach→一般レビューのみ提出→独立GET待ちへ。既存Appleリリース・IAP・カード・報酬・通信への操作なし。本人への承認通知・監視登録済。

## 86. 19841署名・アップロード完了、Apple処理待ち（2026-12-30 12:12 JST）
- [run52667692648 #197](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52667692648) job162991285079 exact 3a53120c、署名前/直前監査合格、12:07:59 Archive成功、12:10:37 App Store eligible export/upload成功。現在Verify TestFlight processing実行中。再アップロード禁止。一般審査未提出、一般公開未実行。本人へ報告済み。
- 一般審査用 exact commit 72024571659d1896bd4b78034920d25a95af46ab（未push）を準備。署名run全成功・Apple post監査を確認後のみ dev/rikuto2-general-1.0.13-review-19841-20261230 にpush。新規MANUAL 1.0.13 draftのみ、既存JA媒体/レビュー情報/全旧関係保護、正確19841紐付け・単独App Review項目・一回提出。Apple処理待ちのため現時点で未実行。友人審査監視は19841の確定IDと新MANUAL draftの承認済み差分のみ正規化更新予定。

## 87. 19841 Apple処理完了、一般審査提出工程開始（2026-12-30 12:17 JST）
- 署名run52667692648 全guard/signed成功、job162991285079 12:12:42 **19841 ID650b439c-ed13-4fc7-86ef-b49bad7fc974 VALID/APP_STORE_ELIGIBLE**、12:13:16 post GET owner group1/no external/individual/beta review/一般紐付け0、旧関係/一般版hash一致、19641 WAITING_FOR_REVIEW、write0。実機最新音量未確認。再アップロード禁止。
- 本人12:01の承認に基づき準備済み exact 72024571659d1896bd4b78034920d25a95af46ab を新隔離枝 dev/rikuto2-general-1.0.13-review-19841-20261230 にpush、[run52669505183](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52669505183) 実行開始。署名成功proof後にのみ1.0.13 MANUAL draft→媒体/JAメタデータ/審査情報確認→正確19841紐付け→唯一App Review項目→submit true。現時点一般審査提出結果未確認。公開は本人。本人へApple処理完了と提出開始を通知。

## 88. 1.0.13一般審査下書き・既存項目の最終提出（2026-12-30 12:25 JST）
- 初回run52669505183 guard success後、旧審査数の保守的チェックで書込前停止。独立GET run52669788474 exact4dce69e6f2a528728b66296d1d80d56f16d97a25 job162998000286 確認：1.0.13なし、現在表示されるiOS審査履歴10件全COMPLETE、前回19041もAPPROVED、公開版/JA/審査情報を保護。正確10IDで再開した run52670277973 exact2e82fcce630ba4e4443032ba3f539cd8d804154b、12:22:16 draft **0bc0ef11-5d80-4944-88b8-503794be553e** MANUAL/19841、12:22:29 exact build添付・メタデータ/7スクショ/previewと審査情報合格、12:22:37 SID **bdb526c1-4fc7-4289-8039-b8b6f81633b5** 新規、item POST応答成功後 sparse GETの関係が欠落し停止。submit true未実行。重複draft/item再作成禁止。
- 既存SID唯一項目と明示include appStoreVersion / appStoreVersionForReviewからexact MANUAL版・READY_FOR_REVIEWの厳格確認後のみ一回PATCH submitted:trueのfinalize専用枝 dev/rikuto2-general-19841-finalize-20261230 exact66fa4dbcddb4999f619c4a2f1e3bbd228fa397cc push済。公開APIなし。本番フラグOFF、既存資産/課金不変。
- 友人19641監視更新：新GET専用 [run52670339345](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52670339345) exactcc7cde255545848f3042e783fe09622ed17edd25 job162999823949 12:22:32 success、19641 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、旧18241/19741/全既存版を保護。承認済19841自動owner関係と新MANUAL1.0.13 exact ID/attached trueのみ正規化、publicLink/autoNotify OFF、tester0、write0。新GET監視に更新、次回13:30。本人へ審査経過は提出確定時に通知予定。

## 89. 一般版1.0.13（19841）Apple審査提出完了（2026-12-30 12:27 JST）
- 本人12:01承認の一般署名・提出は**100%完了**。最終 [run52670577472](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52670577472) exact66fa4dbcddb4999f619c4a2f1e3bbd228fa397cc job163000628044 success。12:24:14 明示includeで唯一item YmRiNTI2YzEtNGZjNy00Mjg5LTgwMzktYjhiNmY4MTYzM2I1fDZ8ODk5Mjk5NTc2 と exact 1.0.13 (version0bc0ef11-5d80-4944-88b8-503794be553e)、19841 (build650b439c-ed13-4fc7-86ef-b49bad7fc974)、SID bdb526c1-4fc7-4289-8039-b8b6f81633b5、MANUAL/READY_FOR_REVIEW確認。12:24:25 submitted=true一度成功。12:24:29 **versionState=WAITING_FOR_REVIEW, submissionState=WAITING_FOR_REVIEW、manualRelease=true/publicRelease=false**を独立GET関係照合。署名・審査送信・作成ジョブ再実行禁止。本人へ完了通知済み。公開ボタンは本人、未配信。
- 新一般審査GET専用監視 dev/rikuto2-general19841-review-readonly-20261230 exact1cc385077766b98ce5947df2040f25e92e6f096a [run52671756576](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52671756576) 初回実行中。exact submission/唯一itemとbuild/MANUAL、公開前旧版hash保護、GETのみ。30分毎、次回13:00、承認→本人に公開可能通知、公開しない。別系統の19641友人審査は12:22待機確認、13:30次回。19741本人限定維持。本番報酬/通信OFF、カード・コイン・課金・確率保護。

## 90. クロム公式ナビゲーター（2026-12-30 13:42 JST）
- 本人が新しいDJクロム画像を提供し「公式ナビゲーターとして登場」を選択。審査中19841の成果 c1ae286e0af0893d1b8b7ece857c6be5bfd8b139 を基点に次期版の隔離枝 dev/rikuto2-kuromu-navigator-20261230、[PR #130](https://github.com/zeazzi244-jpg/mushiverse/pull/130) draft、最終 d788e277d882381427a9a7f00b2c8719fcfd5498 を作成。提供画像を assets/navigator/kuromu-dj.jpeg に同じGit blob d02f2a86bd20de9dfa4f5c8f0a35e08ea0024a7c で格納（Library読取の366193バイト画像）。ホームの開閉式「クロムに会う」案内、自己紹介、得意手のヒント、バトル/ガチャ/カードへの既存ナビのみに連動。8言語・4タブ・ストーリー上位維持。課金/抽選/書込/広告/通信/音源の新規処理なし。新規ファイル以外の変更はindexのホーム表示許可リスト・配置・参照のみ。画像以外の既存資産不変。
- 初回CIで新規(.mjs)が既存配布プライバシー許可リスト外、提供画像メタサイズと読取実体サイズ差の2件を検出。テスト無効化や許可リスト緩和なし、.jsへ改名し実画像Git blob SHAとビルドコピー一致をテスト。最終 [run52680702094](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52680702094) job163033828213 1047/1047合格、failure/skip/cancel0；job163033827652 320/390/428pxナビ開閉・画像ロード・画面範囲・既存カード/ガチャ遷移、既存通知6ケース合格。job163033828104 13:43:14 JST **BUILD SUCCEEDED**（署名なしiOS・web整合性成功）、最終3/3ジョブ合格。実機確認未実施。署名、審査、公開、配備、本番DB変更なし。一般19841審査待ちのまま、別途本人限定テストを希望する場合のみ次期版の署名準備。旧版への上書きは禁止。

## 91. 友人ベータ前の実版組合せ・保存データ引継ぎ検証（2026-12-30 14:52 JST）
- 審査待ち19641の友人（招待未実施）について、本人端末の19741/19841/19641の実インストール版は未確認。混在版を同じ1.0.13のみで安全判断しない。旧18241の一般アプリ上書き警告は本人と友人にインストール中止・削除禁止を案内済。承認＝通信ON/上書き安全ではない。
- 19641の準備・必殺バックエンドを実PostgreSQL fixtureに限定して再現し、別originの実web source正確19641（812fce8e7b49da806b97d9fd1422bbf0dc4be5dc）、19741（d2eb9123250ba0cd628780ee9c946eeec72cbd68）、19841（3a53120c02d5bbd213091ef0bca6661edd8a5696）をowner側/19641をguest側に配備。test-only branch dev/rikuto2-pilot-build-pair-qa-20261230 exact b938c5d7b7df3db1ff760c15025231bd277fee48 [run52689810690](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52689810690) **6/6合格**、通常3・必殺3。初回の2件失敗は新しい460ms HPアニメーションの終了前に0を即判定したもの；待ち最大1800ms後に双方HP0/残HP一致を確認する既存新実装同等の厳格アサーション追加。相互準備3秒、手秘匿/即時公開/結果待ち、同時選択、再接続、両者必殺チャージ/発動・KO結果/最終HP一致、実30秒無選択→無効試合（31.11/31.09/30.31秒観測、無結果加算）、合言葉、保護テーブル指紋不変。production/Apple書き込み・署名/招待なし。
- 19041→19641、19041→19841、19841→19641のexact source同一originブラウザ保存データ引継ぎ test-only dev/rikuto2-saved-data-transition-qa-20261230 exact 903baca2e960b8804a1ed197695ee86ec62d6a13、[run52689645822](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52689645822) **3/3合格**。初回だけseed、同一browser contextでbundle入替、テストアカウントのカード重複/旧コイン871/Story2/100/XP/チュートリアル/プロフィール/別アカウントとゲストを保持、アカウント切替・表示一致、mock wallet write0。実Apple署名バイナリのインストールやWKWebView/Keychain保存・実機資産の安全性は未確認。友人へ旧版上書きを促さず、同一新ビルドか資産保護検証済みの経路を選ぶ。承認通知後に実機ビルドと指定テスター・配備版を個別に再確認、本番フラグOFF継続。データ削除・ユーザー資産/IAP7/確率/天井変更禁止。

## 92. クロム専用ボイスD正式採用・次期版隔離検証（2026-12-30 15:55 JST）
- 本人の声調整：A/Bの初回試作ではB選択→「もっとゆっくり」「自然っぽく」→C→さらに自然さを希望→ローカル日本語Kokoro-82M jf_alphaで自然なD（speed 0.92, tempo 0.86）→E高音化比較→15:43「Dの方がいい」と決定。採用は**D**のみ。6セリフ（準備はいい？ バトルスタート！／いけいけっ！ 必殺技！／やったね！ ナイスバトル！／さあ、なにが出るかな？／きたー！ エスエスアールだよ！／えっ、伝説のアルバセラフ！？ すごすぎる！）。無料のローカル合成、追加費用0、モデル/学習データは配布せず、生成音声のみ、Apache-2.0モデル/voiceの出典と仕様を manifest/credits/ホーム案内に明記。
- クロムナビPR130の exact d788e277 を基点の dev/rikuto2-kuromu-voice-20261230 [PR131](https://github.com/zeazzi244-jpg/mushiverse/pull/131) draft、最終 **07fc4d5c0e6858108b67b1f8aea98b5736dcd9eb**。6MP3をローカル同梱、SHA256検査、ホーム試聴/独立ON・OFF、CPU READY→開始/本人必殺（通常）、勝利は承認済KOナレーション終了後、オンライン準備→開始と新規サーバー確定の本人必殺/KO勝利、ガチャ開始と確定済カプセルのSSR/LRのみ・未開封非表示・結果二重音なし・SKIP停止。ミュート・アカウント切替・閉じる・バックグラウンドで停止、音声だけ独立チャンネル、iOS AVAudioPlayer許可リスト/サイズ/時間検査・main queue世代管理・native fallback、既存BGM/SE/KO音源のバイト不変。音声合成サービスへの実行時通信なし。経済/抽選/確率/カード/コイン/課金/本番DB/フラグ/一般審査19841/署名枝は変更なし。
- 初回run52697227221：1052/1052・実Home/ガチャ/KO成功、iOS SPMキャッシュ欠落による環境エラー→同署名なしjob再試行でBUILD SUCCEEDED。別実対戦追試でオンライン必殺音声が任意impactアニメの条件に縛られて未発火するケース検出。確定結果の新規turn・同match・本人発動に直接連動へ修正、結果の二重発火なし。最終 [run52698194762](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52698194762) **3/3**、job163090947806 1052/1052、fail/skip/cancel0、job163090947248 Home試聴/音声独立設定・ガチャSSR/LR確定声1回、320/390/428幅、既存通常/BOSS KO、V5保持、job163090947856 15:55:35 **BUILD SUCCEEDED** 署名なしiOS web integrity成功。exact productと同ファイルの別QA dev/rikuto2-kuromu-voice-battle-qa-20261230 exact 48ce4f720b5b838193addc2f447aabc39dd3d4c6 [run52698217426](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52698217426) **2/2**、CPU実ブラウザ開始・既存KO維持、実PG隔離オンライン両席サーバー確定の必殺実声効果・再発火なし・保護指紋不変。実際のiPhoneスピーカーでの確認・TestFlight署名配信は未実施。審査中一般19841は引き続き待機、本人の許可後にのみ次期版限定TestFlight準備。

## 93. クロム入り本人限定TestFlight署名準備（2026-12-30 16:10 JST）
- 本人16:06「クロム入り本人限定TestFlightを準備」を明示選択。確定製品 07fc4d5c0e6858108b67b1f8aea98b5736dcd9eb（1052/1052、3/3、追加対戦QA2/2）から隔離署名枝 dev/rikuto2-kuromu-owner-testflight-20261230 exact **10a6cf86685a97267b49a247ca03c0a3bed5bae6**。6ファイル限定署名ガード、初回pushのみ、Apple GET前後監査。一般19841 exact 1.0.13/ID0bc0ef11-5d80-4944-88b8-503794be553e/MANUAL/唯一レビューitem・既存19641/18241/19741・外部グループと旧版指紋を厳格に維持。署名run [52700582310](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52700582310) #198（19941見込）、job163098743816 guard成功、署名job163098858784開始、一般/既存署名job skipped。実際のupload/Apple VALID/INTERNAL_ONLY/owner唯一配信は未確認。再実行・重複アップロード禁止。処理完了後独立GET確認、本人にのみ通知。配信・一般審査・友達招待・本番フラグ・資産/課金への変更なし。既存19641/19841監視を維持。新19941の正確なID確定後のみ友人監視の署名済owner新規関係を厳格正規化。16:20から署名状況のフォロー予約済。

## 94. クロム入り本人限定TestFlight 1.0.13（19941）利用可能（2026-12-30 16:21 JST）
- [署名run52700582310](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52700582310) #198、exact10a6cf86685a97267b49a247ca03c0a3bed5bae6、guard成功、job163098858784 16:10:23 19941確定、16:10:39 /16:14:27 pre GET candidate未存在・旧groups/一般19841審査待ち・手動・19641審査待ち・write0、archive成功、16:17:19 Apple upload成功、16:19:42 **19941 ID66fd1cea-11d5-4566-8bfd-fc5d9233a37a VALID/INTERNAL_ONLY**。16:19:43 READY_FOR_BETA_TESTING / NOT_APPLICABLE、post厳格guardで未配信として安全停止。再署名/再upload禁止。
- 独立GET read-only branch dev/rikuto2-kuromu19941-readonly-20261230 exact **f387e6c52865f1c01386508c6b1a95357e8299a9** [run52702264532](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52702264532) job163104277584 16:21:57 **VALID INTERNAL_ONLY / IN_BETA_TESTING / NOT_APPLICABLE、ownerOnly true、candidateGroups1、ready true、external0/linkOFF/no individual/no candidate review/no general attach、旧group/hash維持、write0**。一般19841の唯一審査item READY_FOR_REVIEW/WAITING_FOR_REVIEW/MANUAL、19641 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW維持。本人へTestFlight1.0.13（19941）更新可能を通知。ホーム「クロムに会う」→ボイス試聴・バトル/ガチャのD声・既存BGM/SEを実機で確認すること。アプリ削除禁止。物理iPhoneの検証は本人報告待ち。
- 19941の署名確認監視を終了。19641監視は上記runの最新GET-only jobへ更新し、今回の exact owner関係だけ正規化。一般監視は変更なし。19941対19641混在対戦は未検証、招待/上書きを促さず別途安全確認。一般公開・本番対戦/報酬フラグ・資産/IAP7・サーバー変更なし。

## 95. クロムCPU対戦ボイス実機不具合と修正候補（2026-12-30 17:25 JST）
- 19941本人実機報告：16:39 ホームのD声試聴は聞こえる、17:15 CPUバトル中の声は聞こえない。BGM・じゃんけん音が聞こえたか質問中。無音根因は未特定、修正版の物理スピーカー確認未実施。
- 隔離 [PR #132](https://github.com/zeazzi244-jpg/mushiverse/pull/132) dev/rikuto2-kuromu-battle-audibility-20261230 exact **f9728fe70f3c2747098f40d67722112438f98e4b**。Dの6音源・既存KO/BGM/SEのファイル不変。音声中のBGM独立ダック（通常の短時間SEダックに影響されず、切替後も持続し完了/停止で復元）、端末音量尊重で声を最大1.25倍、実入力でWebAudio予備経路を準備、KOナレーション終了を待って勝利声を再試行（離脱/非表示/mute時停止）。
- [run52711199098](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52711199098) **3/3**、job163133584536 全1053/1053 fail0 skip0 cancel0、job163133584139 Home/ガチャ/320・390・428px/通常BOSS KO実ブラウザ/CPU開始・勝利ボイス呼出しnative bridge fixture/ミュート・離脱合格、job163133584429 17:25:31 **BUILD SUCCEEDED** 署名なしiOS。先行runの音声バス接続同一性3失敗は既存一系統に独立音声減衰を統合して修正、既存テスト無効化なし。実機で音声が聞こえるかは未確認。
- 本人へ修正版の本人限定TestFlightの選択を尋ねた。署名/アップロード/外部招待は未実施。19941現配信、19841一般審査、19641限定ベータ審査・本番フラグ維持。17:21:53 GET-only旧審査WAITING/グループ不変/書込0確認済み。資産/コイン/抽選確率/天井/IAP7/課金/本番DB/追加費用の変更なし。

## 96. クロム音声修正版 本人限定署名準備（2026-12-30 17:47 JST）
- 本人17:44「修正版を本人限定TestFlightにする」を明示選択。PR132製品 exact f9728fe70f3c2747098f40d67722112438f98e4b（1053/1053、3/3、実CPU/BOSS音声呼出し確認、署名なしiOS成功）から隔離署名枝 dev/rikuto2-kuromu-battle-owner-testflight-20261230 exact **f85d1b9d358245ac61960d0bdbf86b88f33379f6**。許可した署名ガード6ファイルのみ、初回pushだけ。直前19941 ID66fd1cea-11d5-4566-8bfd-fc5d9233a37a VALID INTERNAL_ONLY/唯一owner groupを従来19741/19641/19841と共に厳格保護、旧関係指紋は正規化した正確な追加ID以外不変。一般審査の手動公開・唯一item、友人19641の閉鎖group/審査維持。
- [署名run52714727154](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52714727154) #199（20041見込）、job163145372295 guard合格、署名job163145510776開始。一般署名job/general candidate skipped。実際のAppleアップロード・有効化は未確認。再署名/再upload禁止。処理完了とowner限定の独立GET証明後のみ本人へ通知。19941/20041と19641混在未検証、外部招待・本番フラグ・資産/抽選/課金等は変更なし。

## 97. クロム音声修正版 1.0.13（20041）本人限定利用可能（2026-12-30 17:56 JST）
- [署名run52714727154](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52714727154) #199、exact f85d1b9d358245ac61960d0bdbf86b88f33379f6、job163145510776 17:47:08 20041採番、17:48:01/17:51:15 pre GET candidate未存在・旧group/一般19841審査待ち・手動/19641審査待ち/writes0、署名archive合格、17:53:36 **Apple upload成功**、17:55:41 20041 ID9843c0a6-9e79-41b4-9b1e-6d4e35f7104a VALID INTERNAL_ONLY、17:55:42 READY_FOR_BETA_TESTINGによりpost guardは安全停止。再署名・再アップロード禁止。
- 独立GET-only branch dev/rikuto2-kuromu20041-readonly-20261230 exact **a0ccd0862c3954407141e016a8ae074f84c517c7** [run52716219509](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52716219509) job163150406257 17:56:51 SUCCESS **VALID INTERNAL_ONLY IN_BETA_TESTING/NOT_APPLICABLE、ownerOnly true、candidateGroups1、ready true、external0/linkOFF/no external assignment/no candidate App Store attach、旧19941を含むgroupと旧版指紋不変、writes0**。19641はWAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、一般19841はWAITING_FOR_REVIEW/手動、唯一item READY_FOR_REVIEW。本人にTestFlight1.0.13（20041）への上書き更新可能とCPU開始/勝利声の確認を通知。物理iPhoneの修正確認は未完了。旧版からの混在試験は未実施、外部配信しない。
- 20041監視を終了、19641ベータ監視は上記最新GET-only runへ切替、一般監視変更なし。追加費用・本番DB/コイン/カード/課金/確率/天井/IAP7・公開・友人招待・サーバー設定の変更なし。

## 98. クロム音声の再生復帰修正候補（2026-12-30 19:24 JST）
- 20041本人実機報告19:12：開始・必殺技のクロム音声を聞けた、勝利時未確認。19:16：その後クロムのみ喋らない、BGM・効果音は正常。端末側の根因は未確定、勝利時と反復の物理確認未完了。
- 隔離 [PR #133](https://github.com/zeazzi244-jpg/mushiverse/pull/133) dev/rikuto2-kuromu-voice-recovery-20261230 exact **d74ec7365bdf772990defe089ed7bdcb1a50c84c**、PR132製品から4ファイルのみ。ネイティブ再生拒否時にローカル代替再生へ移行（stale/inactive・ミュート・離脱・置換時の再生は防止）、中断終了イベントが欠落した場合の永続停止を解除し、アプリactive時の新しい発話でOSの音声セッション取得を試行する。既存D音源/KO/BGM/SE/ゲーム資産/抽選/課金は不変。
- [run52729263494](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52729263494) **3/3**。job163194338776 1056/1056 pass、fail/skip/cancel0（ネイティブ拒否時復帰、別試合、ミュート/閉鎖/置換、stale/inactive）。job163194339653 実Home/ガチャ/320・390・428px/通常・BOSS CPU/KO/ミュート合格。job163194339181 19:23:31 **BUILD SUCCEEDED** 署名なし。音声拒否シナリオはテスト環境、実機の音響確認未実施。署名・アップロード・公開未実施。本人へ限定TestFlight準備の選択を質問。19:22:32 GET-onlyで旧一般19841/限定19641は審査待ち、20041 owner限定維持、write0。引き続き一般審査/限定審査/サーバー/資産/IAP7/購入/確率/天井変更なし。

## 99. クロム音声復帰修正版・本人限定署名開始（2026-12-30 19:43 JST）
- 本人19:41「本人限定TestFlightを準備する」を明示承認。PR133製品 exact d74ec7365bdf772990defe089ed7bdcb1a50c84c（1056/1056、3/3、実画面・署名なしiOS成功）から隔離署名枝 dev/rikuto2-kuromu-recovery-owner-testflight-20261230 exact **319bbd010d1211b39cafd7a84b00a6e48e75e433**。差分6ファイル・初回pushだけのガード。直前20041 exact ID9843c0a6-9e79-41b4-9b1e-6d4e35f7104a VALID INTERNAL_ONLY/唯一owner groupを19941/19741・19641/19841と共に厳格保護。今回も一般手動公開、旧group指紋、既存review item、友人限定審査を保護。
- [署名run52733225751](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52733225751) #200（20141見込）。job163207750456 guard SUCCESS、署名job163207860667 queued、一般/旧署名job skipped。実Appleのupload/VALID/本人限定配信は未確認。再署名・再upload禁止。独立GET-onlyで実build IDと唯一owner関係を再確認してから本人へ通知。監視予約済。一般公開・友人招待・本番フラグ・資産/カード/コイン/課金/抽選等の変更なし。

## 100. クロム音声復帰修正版 1.0.13（20141）本人限定配信完了（2026-12-30 19:53 JST）
- [署名run52733225751](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52733225751) #200、exact 319bbd010d1211b39cafd7a84b00a6e48e75e433 job163207860667 SUCCESS。20141採番、19:46:39 archive成功、19:46:52 pre GET candidate未存在/旧group/既存review不変/write0、19:49:14 export/upload成功、19:51:40 Apple **VALID INTERNAL_ONLY** build ID644defb1-1b09-4a45-a5c7-56e75cfadf92、19:52:21 post SUCCESS ownerOnly true、candidateGroups1、external0/linkOFF、既存groupと一般審査維持、writes0。再署名/再upload禁止。
- 独立GET-only branch dev/rikuto2-kuromu20141-readonly-20261230 exact **6d4ef948f8e0adf5278986f0c9036ed6368592a8** [run52734890768](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52734890768) job163213375012 19:53:37 SUCCESS、**VALID INTERNAL_ONLY IN_BETA_TESTING/NOT_APPLICABLE、autoNotify true、ready true、ownerOnly true、candidateGroups1、external0/publicLink OFF、旧20041/19941/19741関係及び旧group/旧版不変、writes0**。一般19841 WAITING_FOR_REVIEW/manual、限定19641 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW。本人へTestFlight上書き更新、CPUを複数回プレイし開始/必殺/勝利クロム音声、アプリ削除なしを案内。実機音響・20141/19641混在は未検証。限定ベータ監視を新GET-only runに切替、署名監視終了予定。一般公開や外部招待、本番フラグ・カード/コイン/購入/課金/確率/天井/IAP7・追加費用変更なし。

## 101. クロム音声復帰修正版 20141 本人実機確認（2026-12-30 19:56 JST）
- 19:54 本人がストーリーでの確認を希望。同CPU対戦経路の開始/必殺/勝利ボイス確認を案内。19:56「声の確認ができた」、開始・必殺技・勝利時の3つともと確認したところ「きこえた」と回答。本人の実機聴取確認を完了として記録。長時間連続利用・ガチャ/オンライン・別機種での物理確認は未報告。確定製品はPR133 d74ec7365bdf772990defe089ed7bdcb1a50c84c、署名済み20141。
- 次の一般版にはこの確定製品のクロムDボイスと復帰修正を引き継ぐ。現行一般19841と限定ベータ19641の審査を維持し、署名・一般審査提出・公開は別途本人承認を待つ。20141 INTERNAL_ONLYは一般審査にそのまま使用不可。本番フラグ/資産/購入/カード/コイン/確率/天井/IAP7は変更なし。

## 102. 一般版1.0.13（19841）公開確認・限定19641保留（2026-12-31 08:22 JST）
- 12/30 23:22:45 JST 独立GET-only run52734890768 job163328115624：一般19841 PENDING_DEVELOPER_RELEASE、submission COMPLETE、item APPROVED、manualGeneral true。限定19641 APPROVED/BETA_APPROVED、招待・公開リンク・本番設定変更なし、writes0。本人12/31 07:28「今は一般公開だけ進める」、限定対戦招待は保留。
- 本人12/31 07:30「配信準備完了になった」。[独立GET-only確認](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52671756576) job163616977811 07:31:33、19841 READY_FOR_DISTRIBUTION、submission COMPLETE、item APPROVED、published true、oldVersionsUnchanged true、writes0。本人08:22 App Storeの1.0.13表示も確認。署名済み20141は本人限定のまま。限定19641審査承認済・招待保留。

## 103. クロム入り1.0.14一般版候補を準備（2026-12-31 08:24 JST）
- 本人08:22:54「進めて」と承認。公開19841製品 c1ae286e0af0893d1b8b7ece857c6be5bfd8b139 の子孫、実機確認済み20141の製品 d74ec7365bdf772990defe089ed7bdcb1a50c84c を使用。隔離枝 dev/rikuto2-kuromu-general-1.0.14-20261231 exact **6087e80a28a60797441aeaeea20d55747e59008d** [draft PR134](https://github.com/zeazzi244-jpg/mushiverse/pull/134)。d74ec736との差分は Xcode MARKETING_VERSION 1.0.14の2行および隔離CI新規のみ。
- [隔離CI run52861543271](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52861543271) 全7ジョブ実行中（全回帰、クロム音声/ガチャ実画面、カード/固定レア、歓迎/通知/招待/チュートリアル、PG隔離オンライン2種、署名なしiOS）。未完了のため合格とは未判定。終了後にログ確認、一般版署名・審査提出は別途本人承認。公開中の1.0.13、既存カード/コイン/購入/IAP7/確率/天井、BGM/SE、正式アイコン・4タブ、本番DB・課金/報酬/オンライン設定の変更なし。限定19641の招待・公開リンクOFF維持。

## 104. クロム入り1.0.14一般版候補 CI全合格（2026-12-31 08:28 JST）
- [PR134](https://github.com/zeazzi244-jpg/mushiverse/pull/134) exact **6087e80a28a60797441aeaeea20d55747e59008d**、[run52861543271](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52861543271) 全7/7 SUCCESS。full-regression job163644061158 1056/1056、fail/cancel/skip=0。kuromu-mobile job163644061051 Home・確定ガチャ、320/390/428各画面、通常/BOSS KO・消音、ガチャSSR/LR・未開封秘匿を合格。fixed-species job163644061194、welcome-notice job163644060743、PG隔離pilot jobs163644061102/163644061115（両端末・必殺ゲージ、10保護指紋を維持）全成功。ios-unsigned job163644061150 08:28:20 BUILD SUCCEEDED、bundle com.rikuto.mushiverse / version1.0.14確認、署名/アップロードなし。
- 候補準備100%。本人限定20141の実機開始・必殺・勝利音声確認済、1.0.14の新ビルド自体は実機未確認。本人へ一般版の署名・審査提出を選択確認。一般公開1.0.13・限定19641保留・本番設定/資産/IAP7/コイン/カード/確率/天井の変更なし。一般版は手動公開、本人承認前に署名/Apple操作を開始しない。

## 105. クロム1.0.14一般署名開始・オンラインWork分担（2026-12-31 08:46 JST）
- 本人08:42:22「一般版の署名・審査提出を進める」を明示承認。製品6087e80a28a60797441aeaeea20d55747e59008d（CI 7/7、1056/1056）から隔離署名枝 dev/rikuto2-general-1.0.14-upload-20261231 exact **0480dcc194dd8d52ef4b1597d17e535d132a2d81**。差分は署名ワークフロー、トリガー、GET-only事前事後監査、exact CI guard、署名許可、否定テストの6ファイルのみ。現行19841 READY_FOR_DISTRIBUTION/手動、旧版指紋、19741/19941/20041/20141本人限定、19641 BETA_APPROVED/招待0/公開リンクOFFを検証する。
- [署名run52864592603](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52864592603) #201（20241見込）guard job163654437849 SUCCESS、signed job163654598205 in_progress、他2ジョブ skipped。署名・Apple upload・実build ID・審査は未確認。完了後実buildのApple VALID/APP_STORE_ELIGIBLE確認、1.0.14に限り手動公開の一般審査へ提出する承認取得済み。重複署名/upload禁止。公開ボタンは本人が押す。監視予約済み。
- 本人08:43「オンラインでの勝負を進めたい、ワークモードに指示出して」。既存Work会話への直接送信は非対応のため、本人にコピペ用具体指示を送付。PR134製品を基点に新隔離枝で自由合言葉・公開/非公開ルーム・準備OK・30秒同時手・結果と必殺同期・再接続・レート・実画面テスト、既存PR126/129・クロム音声維持。署名枝や本番、資産、IAP、確率・天井、外部配信は変更禁止。一般署名と並行・分離。限定19641の招待は保留継続。

## 106. クロム入り1.0.14（20241）一般版署名・アップロード完了（2026-12-31 08:57 JST）
- [署名run52864592603](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52864592603) #201 exact 0480dcc194dd8d52ef4b1597d17e535d132a2d81、guard163654437849・signed163654598205 SUCCESS、他2 skipped。08:46:23/08:50:59 pre GET 候補未存在、08:50:38 ARCHIVE SUCCEEDED、08:53:43 EXPORT SUCCEEDED、08:57:25 Apple VALID、build **20241 / bdaad45b-c8a0-4d23-8d7b-2320f9c54baa**、08:57:37 post APP_STORE_ELIGIBLE ownerOnly true candidateGroups1 external0 publicLink false、protected20141 true、19641 APPROVED、現行19841 READY_FOR_DISTRIBUTION、oldGroups/AppStore不変、未attach、writes0。再署名/再upload禁止。

## 107. 1.0.14（20241）Apple一般審査提出完了（2026-12-31 09:07 JST）
- 初回review branch f3a1cff183ee0a47921073f5a1e39a7087aaf1d8 run52866403881、guard成功、既存審査履歴の想定11件と実10件相違で書き込み前停止。GET-only history branch e9e76cc77ca3dfb9360c98f19b5bee7e2f172127、run52866565116 job163661221622 成功：実iOS審査10件すべてCOMPLETE/APPROVED、1.0.14 draft0、20241 VALID、writes0。確認済み10件の厳格ID比較へ限定修正（旧履歴の書き換えなし）。
- **[審査提出run52866704725](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52866704725)** branch dev/rikuto2-general-20241-review-verified-history-20261231 exact 6ca452aecf4bc7345f8e7e075754469c00d1879a job163661662210 SUCCESS。09:02:26 manual version作成 ID68c54414-a7ee-4a36-aec5-d5925aa8df78、09:03:05 exact build attach、09:03:11 review submission IDc6febe60-8dde-4578-884f-8d30d8b8645b、item ID YzZmZWJlNjAtOGRkZS00NTc4LTg4NGYtOGQzMGQ4Yjg2NDVifDZ8ODk5Mzk5NDc2、09:04:19 exact single READY_FOR_REVIEW、09:04:24 submitted:true、09:05:43 version/submission WAITING_FOR_REVIEW、item READY_FOR_REVIEW、manual true・publicRelease false。旧 metadata/スクショ/preview/デモ連絡の非公開継承確認、クロムのリリースノートのみ新規。旧公開、限定ベータ、業務/資産DB変更なし。
- [独立GET-only run52867570147](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/52867570147) branch dev/rikuto2-general20241-review-readonly-20261231 exact 492c246bb67fa1c804195ee7d340cbd5ac5fbe61 job163664573775 09:07:16 SUCCESS、version/submission WAITING_FOR_REVIEW、item READY_FOR_REVIEW、manualRelease true、approvedForManualRelease false、published false、oldVersionsUnchanged true、writes0。本人へ審査提出100%完了を通知。30分間隔GET-only監視、承認時のみ本人に手動公開案内。署名/審査再実行・自動公開禁止、1.0.13公開・限定19641招待保留維持。

## 108. 次の一般版の必須項目：App Storeカテゴリ修正（2026-12-31 14:29 JST、本人決定）
- 現在ストアでライフスタイルとして表示されているとの本人報告。次回の一般アップデートではプライマリカテゴリを「ゲーム」、ゲームのサブカテゴリを「カード」「ストラテジー」に変更することを正式決定。Apple公式 https://developer.apple.com/jp/app-store/categories/ に沿って、App Store ConnectとXcodeのカテゴリを一致させ、実際に設定保存・公開ストア表示を確認。公開前のチェックリストに必須化する。
- 審査中の一般1.0.14（20241）には変更せず、取り下げもしない。限定20242の署名・ベータ審査とは別作業。次回一般版の署名・審査提出許可時にカテゴリ修正を含め、本人の手動公開を維持する。税金カテゴリ、年齢13+、IAP・資産・本番オンライン設定は変更しない。

## 109. 新オンライン限定版20242の署名とBeta App Review提出完了（2026-12-31 14:41 JST）
- 本人が14:12に「2人限定の署名・審査を許可」。本人＋川ちゃん用。招待・2時間サーバー有効化・一般公開は未承認、サーバーOFF。PR #136 product c818c3294fd1b091ddd653273f020dfca5968d72、CI 52902933985 10/10成功、全1,056件合格・失敗/スキップ0。手順コミット69d5f63944048d96aff665601d415ffa62a4a90c。実機2台の通信・音声タイミング未確認。
- 署名branch dev/rikuto2-online-20242-upload-20261231 SHA0399cf3bb0c854318a4411846bdb9bdfe30c6e47、run52907005815 guard163795116186/signed163795230325 SUCCESS。14:20:08 ARCHIVE成功、14:23:05 EXPORT成功、14:32:17 VALID APP_STORE_ELIGIBLE build 20242 ID e2aa7f16-bde3-49e4-b3cf-c7d73bda0656、14:33:17 post ownerOnly true, external0, noCandidateAppStoreAttachment, oldGroups/AppStore unchanged, writes0。再署名・再upload禁止。
- 審査branch dev/rikuto2-beta-review-20242-20261231 SHA3ecb92397b0e23c00307f733dab210e3ed6e0cb7、run52909972412 job163804799732 SUCCESS、14:39:40 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW。閉鎖group MUSHIVERSE Online Pilot 20242 ID5d09d01a-363f-46ad-ac8c-53e50a42f7b7、assigned true、外部tester0、publicLink false、autoNotify false、ja/en-US、writes6（対象限定審査準備のみ）、既存App Store/グループ不変。独立GET-only branch dev/rikuto2-beta20242-readonly-20261231 SHA99545964c380d6d1523afce0bfaeebd4a575a450、run52910150986 job163805393616 SUCCESS 14:41:09同状態、writes0。30分ごとに独立監視。審査・uploadの再実行禁止。承認後、別途本人承認で川ちゃん限定招待、双方20242を確認後に2時間テスト開始。一般版20241は別監視・本人手動公開。

## 110. 20242実機受入前の接続先・限定条件の再照合（2026-12-31 14:43 JST、読み取り専用）
- 20242の製品c818c329のindex.htmlは既存mushi-logのSupabase URLを使用、online-room-ui.jsも同一dbを通じpilotLobby RPCとonline-private-pilot Edgeを呼ぶ。署名CIはverify-web（ソースとwww/index.html完全一致検証）成功、endpoint rewrite指示なし。署名IPAはartifactとして保存されていないので実物のバイナリ直接照合は未実施。Work手順69d5f63の「隔離DB」とは別プロジェクトか、既存本番上の限定pilot schemaかを明確化すること。Supabase接続のプロジェクト一覧は既存mushi-log 1件のみ。別プロジェクトの存在は確認できていない。
- GET/SQL READ ONLYの結果：mushiverse_online_pilot.config/ready_checksおよびv1 lobby/combat存在。live combat定義はready_checks、3秒開始、30秒選択、23秒加算（3秒表示＋次30秒）のマーカー全て有り。Edge online-private-pilot v5は認証付き、ready handshake及びpilot enable flag有り。pilot enabled false、active allowlist0、valid0、通常のprivate/combat/passphrase/ranked全false、ranked enabled count0、公開directory関数なし。対象RPCはanon/authenticated/service_roleのEXECUTE全false。既存データ・設定変更0。
- 審査承認後にもまだ自動招待・有効化しない。まず同一版の本番接続先と隔離要件の相違を解消（別DBを選ぶなら候補再検証、既存DBの専用pilotを使うなら本人がその限定範囲を明示承認）。必要な認証・RPC権限の再開は対象2人と期限を厳密に限定し、期限後拒否と即時停止、手の隠蔽、資産非変更を確認してから。本人と川ちゃん両端末同一20242か適切な後継版、上書きでログイン・カード・残高維持確認、双方準備後だけ2時間開始。一般/public/rankはOFF維持。全候補の機器テストは未確認。次一般版カテゴリは次回App Info recordでゲーム／カード・ストラテジーを確認後提出、JP listing公開後確認。

## 111. 一般1.0.14（20241）Apple承認、本人の手動公開待ち（2026-12-31 14:59 JST）
- GET-only run52867570147 latest job163812794935 SUCCESS 14:59:56 JST：versionState/includedVersionState PENDING_DEVELOPER_RELEASE、submissionState COMPLETE、itemState APPROVED、manualRelease true、approvedForManualRelease true、published false、oldVersionsUnchanged true、writes0。本人へ公開可能をDM通知。公開は本人がApp Store Connectから実施、AIは公開しない。承認監視完了。本人公開申告後にGETでREADY_FOR_DISTRIBUTION確認。次回一般版の必須カテゴリ変更は§108、§110。限定20242はGET-only run52910150986 job163812562291 14:59:20 WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、外部0、publicLink false、autoNotify false、writes0、監視継続。

## 112. 一般1.0.14（20241）本人手動公開完了（2026-12-31 15:19 JST）
- 本人が15:19に手動リリース実行・配信準備完了を申告。GET-only run52867570147 latest job163820822339 SUCCESS 15:19:31 JST：version/included READY_FOR_DISTRIBUTION、submission COMPLETE、item APPROVED、manualRelease true、published true、oldVersionsUnchanged true、writes0。本人へ正式配信完了通知、JP listingの反映待ちは別。旧監視完了。限定20242は別の閉鎖ベータ審査待ち、招待・テスト有効化は未承認。次の一般版カテゴリ変更 (§108) を必須とする。

## 113. 一般1.0.14のクロム音声実機確認（2026-12-31 15:28 JST）
- 本人が一般版1.0.14への更新後にストーリー戦のクロム音声を確認するよう案内し、15:28「声聞こえます」と申告。一般版の音声再生を本人iPhoneで確認済み。個々のセリフ、ガチャ/オンライン音声、長時間再生、他端末までは別検証。限定20242は15:29:43 GET-only run52910150986 job163824763731 SUCCESS WAITING_FOR_REVIEW/WAITING_FOR_BETA_REVIEW、外部0、publicLink false、autoNotify false、writes0。引き続き監視。

## 114. 次回一般版のApp Store素材刷新（2026-12-31 16:14 JST）
- 本人より現App Store「プレビュー」が旧デザイン（旧ガチャ動画・旧ホーム画像）のため最新画像作成依頼。公開済み1.0.14 20241 の製品ソース 6087e80a28a60797441aeaeea20d55747e59008d を一切改変せず、完全オフライン・架空テストデータに限定してモバイル画面撮影。専用capture branch dev/rikuto2-appstore-screenshot-capture-20261231、run52921385332/52921603962 SUCCESS、実画面6枚。撮影画像を深緑・金の統一キャプションで組版したRGB JPEG 1320×2868 5枚を本人に納品。iPhone実機の新規スクリーン撮影ではなく正確な公開版WebViewソースの隔離表示。
- 納品順: MUSHIVERSE_AppStore_01_battle.jpg、02_gacha.jpg、03_cards.jpg、04_detail.jpg、05_kuromu.jpg（いずれも同一接頭辞）。次回一般版準備の際に、現行機能との一致を再確認→旧スクリーンショット差し替え、旧App Preview動画を除去または新しい実操作映像に変更、カテゴリ Games/Card/Strategy（§108）を併せて更新。Apple規格1320×2868 RGBを検証済み。まだApp Store Connectには何も書き込んでいない。素材は本人とのチャットに添付済み、公開や審査提出は別途本人承認、手動公開維持。オンライン未公開を宣伝しない。

## 115. 限定20242ベータ審査承認（2027-01-01 00:29 JST）
- GET-only run52910150986 job164072557944 SUCCESS（2026-12-31 15:29:30 UTC）：review APPROVED、external BETA_APPROVED、assigned true、外部tester0、publicLink false、autoNotify false、ownerOnly true、旧groups/App Store変更なし、writes0。本人へ通知済み、審査監視終了。
- 次は§110のサーバー接続先・隔離条件を再確認し、本人と指定テスターの2人専用テスト準備・閉鎖招待の明示承認を得る。承認前に招待・有効化・サーバー設定変更は行わない。2時間枠は同一ビルドと両端末の準備完了後に別途承認、期限切れ停止を検証。一般オンライン・公開ルーム・ランク戦OFF、既存資産・課金・確率・天井・一般配信保護。追加費用なし。

## 116. 限定20242 テスター招待・通知完了（2027-01-01 07:11 JST）
- 本人07:06「2人限定の準備・招待を許可」。現行DB専用pilotのOFF維持・既存資産不変・2時間開始別承認を確認。事前read-onlyでpilot enabled0、active/valid allowlist0、normal/private/combat/passphrase/rank ON0、active players0、新pilot RPC callable0、過去の対象2認証済みアカウント（指定テスター1を照合）確認。サーバー設定DB書込み0。現行製品は同一mushi-logであり、別プロジェクトへの変更なし。
- 閉鎖招待branch dev/rikuto2-beta20242-closed-invite-20270101 SHA6bec9bc813f09715f16956653d580c02983dd64f [run53046143231](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53046143231) job164257158549 SUCCESS 07:09:18 JST：対象既存外部テスターの照合済み1名のみgroupに割当、publicLink false、autoNotify false、内部本人以外0、一般/旧群不変、Apple write1。メール・実テスターIDはログに出していない。
- 通知branch dev/rikuto2-beta20242-closed-notify-20270101 SHA b2b3fe1b50ea81cb2bd6534cc2a223200a2e6d86 [run53046319711](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53046319711) job164257742779 SUCCESS：07:10:51 exact build通知受付、07:11:01 APPROVED/IN_BETA_TESTING、外部1（指定者のみ）、内部本人のみ、公開リンクOFF/自動通知OFF、一般/旧群維持、Apple write1。再実行禁止。配信通知完了を本人に伝えた。事後SQL read-only pilot/allowlist/normal active0再確認。
- 次は本人・指定テスターとも既存アプリ削除せずTestFlightから1.0.14(20242)へ上書き更新、設定の同じbuild番号とログイン・カード・残高の保持を両端末確認。双方準備完了して別の明示承認を受けるまで2時間開始禁止。§110の限定範囲でAPI/Edge/DBの厳密な2人・2時間ゲートを検証し一般/公開/rank OFF、資産・課金・確率・天井・追加費用なし。実機確認は未実施。

## 117. 20242本人＋指定テスターの2時間実機テスト開始（2027-01-01 09:23 JST）
- 本人09:20「2人とも準備OK・テスト開始を許可」。旧試験の認証済み2アカウント（slot1本人、slot2指定テスター）照合、双方100対象種、ブロック0、事前pilot/core flag OFF、active0、旧RPC callable0、関連21表RLS ON・anon/auth直接アクセス0。実機の更新・資産保持は本人申告、まだ実対戦結果未報告。
- live Edge v5は旧製品(一部固定レア未反映)かつhard OFFと確認。専用online-private-pilotだけ、PR136 c818c329の7ソースに認証済み対象2 UID・絶対UTC期限2027-01-01 02:26の防護を追加しv6配備、GETで7ファイル完全一致/JWT true確認。実UIDはGitに保存しない。既存環境flagを維持。DB共有advisory xact lockで正確な2slotの期限/active、対象2人の今回限り資格metadataを付加、旧RPCアクセス不能のまま専用pilot lobby/authenticated・combat/service_roleのみ付与。必要なprivate core内部flagsをON、公開/ランク・旧RPCアクセスOFF。開始09:23:53.934886 JST、DB期限11:23:53.934886 JST（UTC02:23:53.934886）、admitted2・第三者0・pair2・ranked false、旧RPC callable0。カード/コイン/IAP/購入履歴/確率/天井を変更せず。
- 11:24 JSTまでにDB期限で使用不可、Edge絶対期限も11:26。11:24自動停止・権限復旧・実績集計の監視を予約し、本人に2人ともアプリ再開→フレンド勝負→合言葉→双方準備OKを案内済み。試合履歴は保持。一般対戦・公開・ランクの開放禁止。終了後OFF、対象資格キー除去、専用RPC剥奪、Edge hard OFF検証。新テスト再開は新規本人承認。

## 118. 20242実機対戦初回成功・次回表示改善（2027-01-01 09:29 JST）
- 本人09:28「確認できた」「正常だった」（相手の手、HP、クロム音声）。サーバーread-only実績1試合完了、16ターン、必殺技2回、KO1、全16ターン両手記録、切断勝利0。09:29実機スクリーンショット：ターン4パー対グー勝ち・ダメージ24・相手HP59/107、残り29秒、双方必殺ゲージ98%、選択表示確認。通信の切断復帰と双方の画面一致は追加実機確認待ち。初回対戦は成功と記録し、物理端末の全シナリオ完了とは区別。
- 手表示が共通虫アイコンで直感性が低いことを本人と確認。次回一般更新ではグー（赤）・チョキ（黄色）・パー（青）の識別できる手マークを選択ボタン・双方確定表示・結果に統一。既存の選択/秘匿/勝敗判定・30秒・HP/ダメージ・カード資産は変更しない。スクリーンショットの見づらい改行・上部の収まりも次候補で確認。現在テスト稼働中の製品や本番ゲートは変更しない。

## 119. オンライン実機の閉じるボタンと手アイコン修正候補（2027-01-01 09:33 JST）
- 本人09:29「閉じるのボタンが変な位置」実機画像で右相手カードの横にfloatが割込み、両カード幅を圧迫・第15手のチョキ/パーの文字折返し。次版で修正する旨を通知。隔離枝 dev/rikuto2-online-layout-20270101 final候補 aef871412cf7ddd2d95f26d6e989d73d8c7291d2（PR136 product c818c329から）。JSでdialog headerを独立flex＋sticky上端、タイトル横右上に閉じる、CSSでfloat解除・body全幅・同幅カードを維持。手アイコンはグローバル装飾emoji変換の影響を受けないCSS疑似要素、赤グー✊・黄チョキ✌・青パー✋の境界色とラベルを選択・確定・結果・得意手に維持。手の秘匿・通信・判定・クリック処理は変更していない。
- 既存2モバイル実画面試験に320/390/428でのheader/close位置・44px・stage幅・両カード同幅・3種類glyph・双方確定glyphの追加検証を入れた。既存テスト有効維持。隔離CI run53062841228（全10ジョブ、署名なし含む）待ち。一般20241・限定20242の配信済みバイナリやサーバー/資産は変更なし。候補の合格後でも再署名・審査・公開を自動実行しない。本人に対戦通信復帰の実機確認を案内済み。

## 120. 20242限定実機通信試験成功・停止完了（2027-01-01 09:38 JST）
- 本人09:36「できた」（川ちゃんとのWi-Fi→4G回線切替後に対戦継続）。独立SQL read-only 2試合完了、51ターン、51ユニーク、51双方手記録、必殺技7、KO2、切断勝利0、追加attempt1。本人報告とサーバー実績から実機復帰成功を記録。09:37「限定テストを終了して修正版へ進む」承認。共有lock・今回expiry正確一致でconfig OFF/expiry null、限定slot2 active false、今回追加資格metadataキー除去、専用2RPC grant revoke、内部core private/combat/passphrase OFF、ranked OFF維持。Edge v7 exact PR136 7ソース（hard OFF、UID定数除去、JWT true）配備・GET一致。事後read-only pilot/core ON0、active/admitted0、資格キー0、RPC callable0、2試合51ターン履歴不変。11:24終了監視完了。一般公開/資産/課金/抽選変更なし。
- 表示修正候補 aef871412cf7ddd2d95f26d6e989d73d8c7291d2 [CI 53062841228](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53062841228) 10/10 SUCCESS、full job164311732480 1056/1056 fail/cancel/skip0、pilot job164311732690/mixed job164311732458/public/ranked/pilot-special全成功（320/390/428追加geometry/手glyphと実PG2端末、protected fixture保護）、unsigned job164311732484 BUILD SUCCEEDED。Kuromu/gacha/home/固定レア維持。物理iPhoneで修正表示は未確認。本人へTestFlightを選ぶか次一般版を準備するか質問、09:39「次の一般版1.0.15を準備」選択。署名/審査/公開はまだ行わない。一般オンライン解放は別途安全確認・承認とする。§108カテゴリ、§114画像素材・旧preview動画更新を次一般版にまとめる。

## 121. 次回一般版1.0.15候補・ストア素材準備完了（2027-01-01 09:48 JST）
- 本人09:39「次の一般版1.0.15を準備」。隔離branch dev/rikuto2-general-1.0.15-20270101 exact **ca0c75a6b05c4a13dc8aaeb6b7ceea6c05e5c725**（layout aef8714を基にMARKETING_VERSION 1.0.15の2行と隔離CI追加）。[CI run53063781968](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53063781968) 10/10 SUCCESS、full job164314808094 1056/1056 fail/cancel/skip0、全2モバイル/320/390/428・fixed-species・Kuromu・gacha/home・回線復帰合格、unsigned iOS job164314808242 09:44:42 BUILD SUCCEEDED（仮検証build20341、署名実番号は事前GET照合）。公開1.0.14 productとの差分はオンラインUI/サーバー候補/テスト/CIのみ＋version。現在の一般対戦/public/rankはOFFのまま、一般オンライン開放は別承認、本人手動公開維持。
- App Store Connect独立GET-only run53064115947（ref dev/rikuto2-general15-store-readonly-20270101 SHA50caf78b9ae3c8a2550aa2f5656f5667d8dfeb49）現在1.0.14 READY_FOR_DISTRIBUTION/LIFESTYLE、既存1.0.15 PREPARE_FOR_SUBMISSION・manual true・build未attach、draft App Infoは既にGAMES/GAMES_CARD、Strategyは未設定。次の書込時には既存draftを使い新規重複版作らない。AppleカテゴリGETでGAMES_CARD・GAMES_STRATEGY有効確認。日本語1locale、両版の旧媒体iPhone65 1枚/61 5枚/iPad Pro 1枚/旧iPhone61動画1本。現時点でApple書込0、次回draftだけに新画像を置き旧動画除去・旧スクショ差替、検証後に審査。現行版媒体・カテゴリ変更なし。
- iPhone画像は§114の正確な5枚（1320×2868）維持。候補実ソースは同画面に差分なし。iPad用追加5枚（2064×2752 RGB JPEG）を隔離branch dev/rikuto2-general15-ipad-capture-20270101 exact b6c8efee50f0c55d5da0e0bc65f0f9458419144d run53064098323 job164315835715 SUCCESSから作成。オフライン・架空テストprofile/assetのみ、実候補UIをiPad相当viewportでcapture、画面そのものに深緑・金キャプションを組版。実物理iPad撮影ではない。ファイル名MUSHIVERSE_iPad_01_battle.jpg〜05_kuromu.jpg、5枚を本人チャット納品済み。iPhoneとiPad各5枚。署名・審査提出の明示承認待ち、公開は本人。旧Apple素材の置換も審査前に正確なdraft scoped mutation時に行う。

## 122. オンラインでのLRアルバセラフ助っ人追加の本人決定（2027-01-01 09:46 JST）
- 本人が限定版オンラインで助っ人を選択できなかったと報告。現pilotの対象はclassic100種、LRは主戦虫として選べない。本人がフレンド勝負とランク戦双方で助っ人使用を希望、正規に引いた世界限定3人の特権、CPU同様攻撃2倍・防御3倍を明示選択（希少性と競争バランスの注意は説明済み）。主戦1枚・LR助っ人のみ。正規獲得/シリアルのサーバー照合、偽local所有拒否、双方選択/表示、公正な確定・重複バフなし、戦績/資産/抽選/IAP維持。現1.0.15候補と分離した隔離開発のみ開始、既存本番/公開/rank設定やLR配布/所有/抽選に変更なし。別候補合格後に一般版への統合を確認する。

## 123. 一般1.0.15署名・ストア更新開始／オンラインLR助っ人候補合格（2027-01-01 09:58 JST）
- 本人09:49「1.0.15の署名・審査提出を進める」選択。確定product ca0c75a6b05c4a13dc8aaeb6b7ceea6c05e5c725から署名隔離branch dev/rikuto2-general-1.0.15-upload-20270101 SHA53716e37fdcd9e4583e419901f1b46bee09bbdfb。厳格6ファイルのみ（製品無変更）、exact 10/10 CI、1回push、閉鎖20242群（外部1/公開リンクOFF）、20241公開、既存1.0.15 draft/manual/未attach保護。署名 run53064970345 #203 guard job164318689030 SUCCESS、signed job164318930282進行中、Apple処理/VALID/実build ID未確認。再upload禁止。一般公開操作は本人。
- ストア用iPad確定素材§121に加え、同一1.0.15製品のiPhone画面から同じ深緑・金キャプションで再組版した5枚1320×2868 RGB JPEGを作成。オフラインcapture run53065420936 exact ecfcea16b612584e966b668084c64f6002ac8ce6 job164320178644 SUCCESS、actual iPhone artifact 18370837461、iPad artifact 18370513678。両方の画像/形式を視覚と寸法で確認。既存draft限定媒体更新branch dev/rikuto2-general15-store-media-20270101 SHA5756da2920021e6b4fe23d5b0f2c629f1fa0c89e run53065587168進行中。現行/旧版とのasset ID分離を検証し、新10画像完全処理確認後のみdraft旧set/旧動画を除去、draftだけGAMES_CARD/GAMES_STRATEGYに変更。成功未確認。媒体/カテゴリ検証後にのみ正確な署名済みbuildを既存draftへattach・一般審査提出。一般公開・公開オンライン・ランク/本番資産/IAP変更なし。
- アルバセラフ助っ人独立枝 dev/rikuto2-online-alba-assist-off-20270101 final **9147cca5c704b1f966a3ccc059a599d2137ba724** [CI 53065540294](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53065540294) 3/3成功、1058/1058（既存1056+専用2）、実PG15・Edge両席/正規LRのみ/偽造・重複シリアル拒否/回線復帰・重複手・決着1回/旧方式互換、2端末相当実画面LR選択・rank KO/レート/再戦合格。主戦虫LR不可、正規所持者助っ人のみattack×2/defense×3、候補SQL既定OFF、保護データ無変更。本人へ検証合格通知、1.0.15本候補には含めないことを本人が選択済み。実機iPhone・本番適用・署名未実施。次回別承認。

## 124. 1.0.15（20441）署名・ストア設定・一般審査提出完了（2027-01-01 10:03 JST）
- [署名run53064970345](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53064970345) exact53716e37fdcd9e4583e419901f1b46bee09bbdfb #203 guard164318689030/signed164318930282 SUCCESS。実番号20441、09:52/09:54事前候補0・既存draft manual/未attach/旧group不変、09:53:59 ARCHIVE成功、09:55:46 EXPORT成功、09:58:08 VALID、build ID **561170d6-174c-4f9d-8218-e679fbd7c419**、APP_STORE_ELIGIBLE、候補owner内部1/external0、公開リンクOFF、20242限定group外部1維持、AppStore不変、Apple監査writes0。再upload禁止。
- iPhone媒体最終capture run53065420936 exact ecfcea16b612584e966b668084c64f6002ac8ce6 job164320178644 SUCCESS（1320×2868 RGB JPEG 5枚）、iPad run53064098323 job164315835715 SUCCESS（2064×2752 RGB JPEG 5枚）。[draft媒体更新 run53065587168](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53065587168) exact5756da2920021e6b4fe23d5b0f2c629f1fa0c89e job164320715544 SUCCESS、09:57:21 draft version **7c784c78-d7ac-40da-8049-9ac34e3850c2** locale f12309a4-caa4-4803-8196-2e5847e946bb appInfo 2f8f050f-1af4-47c7-94b1-1b098b4ee984。旧版とdraft asset ID分離確認→新画像10枚COMPLETE→draft旧画像・旧動画の削除のみ。09:57:56 GAMES/GAMES_CARD/GAMES_STRATEGY、APP_IPHONE_67 5枚、APP_IPAD_PRO_3GEN_129 5枚、preview0、manual true、現行1.0.14カテゴリ/媒体完全一致、draftのみ27件Apple書込成功。新しいリリースノート。本人へ通知済み。
- 初回review branch 00d196c2a83143bebfb25d5b0f2c629f1fa0c89e run53065935896 は既存履歴件数不一致で全書込前停止。独立GET-only run53066082228 job164322302853 SUCCESS：実帰属の旧審査10件すべてCOMPLETE、draft PREPARE_FOR_SUBMISSION/manual/build null、20441 VALID APP_STORE_ELIGIBLE。現履歴の厳格ID比較のみ修正。誤って既存審査を変更していない。
- [一般審査提出 run53066208741](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53066208741) branch dev/rikuto2-general-20441-review-verified-history-20270101 exact **be980d05668a5a80637a8df8da99abc9a3ddb6ef** job164322708352 SUCCESS。10:02:30 preflight新画像10/旧動画なし/カテゴリGAMES CARD STRATEGY/manual確認、10:02:44 exact build attach・review submission作成 **495bfe6e-e394-438c-ab56-33248598d2c7**、唯一item **NDk1YmZlNmUtZTM5NC00MzhjLWFiNTYtMzMyNDg1OThkMmM3fDZ8ODk5NDk2NDc1**、10:03:01 READY_FOR_REVIEW、10:03:05 submitted true、10:03:18 WAITING_FOR_REVIEW/READY_FOR_REVIEW、manual true/publicRelease false。本人へ提出完了通知。現行1.0.14公開、本番対戦・公開・rank OFF、LR別候補、コイン/カード/IAP/確率/天井変更なし。一般審査監視のみ許可、公開は本人。再署名/審査再送禁止。

## 125. 1.0.15一般審査独立監視（2027-01-01 10:05 JST）
- [GET-only run53066504268](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53066504268) branch dev/rikuto2-general20441-review-readonly-20270101 exact **06c5496b5a712cbb2208df44ac65e08b9ccbc3a7** job164323691395 SUCCESS、10:05:51 WAITING_FOR_REVIEW、includedVersion WAITING_FOR_REVIEW、submission WAITING_FOR_REVIEW、item READY_FOR_REVIEW、manualRelease true、approvedForManualRelease false、published false、新画像10、preview0、GAMES/CARD/STRATEGY、旧限定群不変、writes0。30分毎48hまでの独立GET-only監視を予約。承認時のみ本人へ手動リリース通知、公開は本人。署名/審査の再実行禁止。現行1.0.14と限定20242の状態、資産保護、一般オンライン/RP OFF維持。1.0.15申請にLR助っ人別候補は含めず。


## 126. LRオンライン助っ人：次の実機テスト経路の受入条件（2027-01-01 14:44 JST）
- §123の1058/1058は通常private/ranked/social候補の隔離検証であり、20242で本人と川ちゃんが使った専用限定pilotのLR検証ではない。候補9147ccaの `js/online-room-ui.js` L33–57はpilot capability成立時に `online_pilot_lobby_v1` / `online-private-pilot` を選び、rank gateをfalseにする。 `supabase/candidates/online_alba_assist_off_v1.sql` は通常private/ranked/socialの関数を変更し、専用pilot関数・Edgeは変更しない。専用CIもfoundation/ranked/Albaのみ。20242の旧pilotをそのまま再開しても助っ人追加の受入テストにならない。2台で完了済みの2試合51ターン・回線切替・基本同期は再確認不要。
- 次の署名/招待を提案する前に、どの経路を実際に使用するかを確定する。通常private/rankedを本番OFFの隔離テスト用経路にするか、専用pilotに同等のサーバー所有照合・バフ・表示を別途実装する。選定した入口そのものから、実PG+Edge+2ブラウザで真正LR所有者と非所有者の試合を確認。正規LR所有者のみが通常主戦虫＋助っ人を使用可、非所有者・偽造・別シリアル・主戦虫としてLR選択は拒否。双方の画面に「アルバセラフ 助っ人 攻撃×2・防御×3」を表示し、再接続・重複送信・再戦で効果が二重化しないことを確認。フレンドとランク双方に対して同じ条件、rankの勝敗/RPにも回帰テスト。倍率は本人決定通り変更しない。現候補のHUD L299は倍率なしバッジ、選択UI L223だけ倍率あり。
- 同SQL L30–37のselected_cardは-100〜100（classic100種、負IDは助っ人要求）限定で、全400種対応と報告しない。全体対応を主張する前に100超の正規カード所有・選択・戦闘・再接続をサーバー権威で検証。LR101は主戦虫対象外。既存カードデータを変更せず、未実装なら対象制限を見える化する。
- 1.0.15（20441）の審査は14:31 JSTもWAITING_FOR_REVIEW。今回の経路確認は公開済み1.0.14や審査中1.0.15への変更ではない。本番/公開/rank/限定pilot OFF、正式LR候補の既定OFF、追加費用なし。署名/招待/本番有効化は別承認。本人の手動公開後にGames/Card/Strategy、iPhone/iPad新10画像、旧動画除去に加え、JPストアの説明文・サブタイトルが実際にバトルゲームの現状と一致するか確認する。台湾ストアにも古い情報のキャッシュがある場合、反映待ちと区別する。

## 127. 招待コード100+100のEdge API OFF更新（2027-01-02 09:34 JST）
- 本人09:31「招待コードシステムほしい」、09:33「OFFのままサーバー準備を許可」。双方100無料ムシコイン・新規認証＋チュートリアル完了・自己招待/二重付与防止・月10名上限の既存§46/48候補を再利用。1.0.15（20441）の審査は09:31 GETでWAITING_FOR_REVIEW、変更禁止。
- 1.0.15製品 exact ca0c75a6b05c4a13dc8aaeb6b7ceea6c05e5c725 の js/referral-rewards.js はHome・初回任意入力・コード発行/コピー・読み取りstatusでprotocol2を交渉する。既存サーバーv2は50のみ、DB 100基盤は既設OFF、既存コード/claim/ledgerは0。サーバー更新前に referral100 enabled=false/open_at=null、legacy=false、onboarding=false、social=false/social_payout=false、4 RPCのanon/authenticated実行不可・service_role専用を確認。
- 明示許可に基づき既存 referral-rewards のみ v2→v3 に更新（JWT true保持）。製品の exact index.ts blob 602c0342201cd7a6fad68ea86930781e67517c9d、identity.mjs blob ad74545d368773071859d690e0831db607046efc（旧内容同一）、2ファイル、独立GETで完全一致、bundle SHA 8917236df5b21f2fdfd92facbe9daf09de306a5a5a27d51e97aaa8b89aa56d57。DB書込0・OFF全維持・16保護テーブルの件数とハッシュ全一致・4 RPC不変、招待コード/claim/ledger/identity/attempts全0。旧コード/50履歴は保護。秘密値の参照・更新なし。
- **有効化は未承認・未実施**。現状 onboarding rolloutもOFF、partnersおよびlesson_proofが0件。既存 first_partner_v1 / proof_begin_v1 / proof_step_v1 のauthenticated実行権限はありanon不可。100本番公開には、正規のチュートリアル完了証明が実端末の新規登録から作成されることを隔離環境で確認、招待用secretの安定性・環境フラグ・DB開始日時の一致・旧50との排他・ロールバック、既存アカウントの招待コード発行と新規のみ一度の入力、無償wallet反映、Gmail alias/自己/重複/rate拒否を再点検（§46の既存合格テストを活用）。審査中の版、一般公開、オンライン、歓迎100、IAP7・確率/天井・購入履歴・カード・既存残高は変更しない。報酬実ONは別途明示承認。

## 128. 1.0.15一般公開完了（2027-01-02 12:33 JST）
- 初代GET-only監視run53066504268は再実行不可となったため、同一読み取り専用script blob246a10085e05a033428d7628498cbf8501c1aa53を固定して監視workflowのみ更新、commit **df098c19e42e169cb8c9aa7a930d7efedf7a8a82** [run53233495971](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53233495971)。11:31 job164860202104 IN_REVIEW、12:01 job164869953548 item APPROVED/submission COMPLETE、12:31 job164880081701 PENDING_DEVELOPER_RELEASE / manualRelease true / approvedForManualRelease true。本人に手動公開可能を通知し審査監視終了。
- 本人12:33「配信準備完になった」。独立GET job **164881357383** SUCCESS、12:33:59、20441/version 7c784c78-d7ac-40da-8049-9ac34e3850c2 READY_FOR_DISTRIBUTION、includedVersion同一、submission COMPLETE、item APPROVED、published true、manualRelease true、新画像10、preview0、GAMES/CARD/STRATEGY、限定群不変、writes0。本人操作による一般公開完了を確認。Dotはリリース・Apple書込を行わず。公開ストアのキャッシュ反映および実iPhone更新の確認は別。1.0.15が一般版の新基準。
- 本番オンライン公開・rank・限定pilot・招待報酬100+100はOFF維持の既存条件、LR助っ人別候補は未同梱。以後も既存カード/コイン/IAP7/購入履歴/抽選確率・天井保護、無追加費用。アップデート後の実機確認と、招待コード連携の隔離検証を次に進める。

## 129. 一般フレンド勝負を優先・本番未配備経路（2027-01-02 12:40 JST）
- 本人がオンライン開放時期を確認し、まずフレンド勝負を先行する方針に同意。Workモードが使えると報告のため、一般1.0.15（20441）起点・隔離環境で実経路の実装と安全性検証・本番OFF維持の指示を本人へ送付。Workモードへ直接送信不可、本人コピペで引継ぐ。
- exact公開製品ca0c75a6b05c4a13dc8aaeb6b7ceea6c05e5c725 `js/online-room-ui.js` はpilot capability失敗時に通常 `battle_private_lobby_v2`、`online-private-duel` と `ranked_lobby_v2` / `online-ranked-duel` を呼ぶ。公開ルームの `publicAvailable` はpilot経路でのみ設定されるため、通常公開ルームが使えると主張しない。通常フレンド勝負の最終確認が必要。
- 12:38〜12:40の本番読み取り：pilot config enabled=false/expires_at=null、online_v2 private/ranked/combat/passphrase=false、ranked_v2 enabled/combat=false。public `battle_private_lobby_v2`、`online_pilot_lobby_v1`、`ranked_lobby_v2`、`request_friend_rematch` はanon/authenticated/service_roleいずれもEXECUTE=false。Edge一覧には旧専用 `online-private-pilot` v7のみ、通常 `online-private-duel` と `online-ranked-duel` は未配備。単純なフラグONでは利用不可。通常経路を隔離PG＋Edge＋2端末相当で検証し、権限とOFF導入・停止・復旧を準備する。本人が過去に実施した2人pilot試験の成功は通常一般経路の成功と混同しない。
- フレンドのみ優先、公開ルーム/rank/本番すべてOFF維持。全400種の所有選択を実際に検証し100番以降未対応なら補う。LR助っ人は§126の別候補、既存カード/コイン/IAP7/購入履歴/確率・天井保護。追加費用0円。開放日は未確定、配備・権限・フラグの変更/署名/審査には別途明示承認。

## 130. 1.0.16通常フレンド候補の隔離CI緑・残る実経路（2027-01-02 14:48 JST）
- Workモードの dev/1.0.16-general-friend-battle でクライアント400種台帳対応、所有レシートから `private_roster` を作る phase1 が追加された。head fdc357e6ad79f983b2a7d8cb2bce493f2e0049cf の run53244686599 は400種クライアントテスト、1,057回帰、Edge fixture成功後、隔離PGが SQL L117/329 の単独 `$` でsyntax error。実際のログ確認後、ブランチhead/ファイルSHAを照合し、2箇所を `$$` に訂正。修正commit **9b8a8f7333ea999862b8c6297814bf7d1bfc9156**、本番書込0、署名/配備なし。
- [CI run53256071763](https://github.com/zeazzi244-jpg/mushiverse/actions/runs/53256071763) 2/2 SUCCESS、edge-bundle job164924138039、isolated job164924138238。400カードクライアントテスト合格、1,057/1,057 regression、既存friend server fixture、phase1 authenticated RPC/ownership/races/limits、phase2 2アカウントのlobby-to-combat/KO/hidden hands/reconnect/duplicates/zero asset mutations成功。**ただし phase2の実テストは厳格10秒で合格しており、30秒合格ではない。**
- 追加確認：`supabase/candidates/online_private_phase2_v2.sql` L86,123,151 に10秒の締切、L111〜112で旧 `mushiverse_friend_duel.owned()` を使う。`supabase/functions/online-private-duel/controller.mjs` の `card()` はid>100拒否・classicNames/classicRarityForIdのみ。index.ts は readyHandshake optionを有効化していない。従ってphase1の400種ロビー対応は、101〜400を実際に戦闘初期化できる証拠ではない。次は安定ID・正式台帳・正規所持の再照合を戦闘時まで統一し、範囲外/LR主戦/他人カード拒否、101〜400を含む通常経路の実戦KO、双方ready→3秒→30秒締切→結果3秒→次30秒、必殺技、再接続と再戦まで隔離PG+Edge+クライアント実入口で検証。旧pilot/rank/CPUの挙動を変更しない。自由合言葉・実機確認・配備OFF/停止手順も未完了。現行1.0.15公開、署名・一般開放・本番設定未変更。本人へ進捗と残作業を通知済み。

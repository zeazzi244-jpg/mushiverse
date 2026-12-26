# MUSHIVERSE 招待報酬候補（2026-12-26）
未配信・未公開。ユーザー仕様書の招待部分のみ。SNS報酬は対象外。
- 新規アカウントは、招待コード入力により招待者・被招待者それぞれ50無料ムシコイン。スキップ、後日ホームで入力可。初回チュートリアルの実終了イベント `mushiverse:first-tutorial-complete` に認証済み `detail.owner` が一致する場合のみ一度案内。チュートリアル完了フラグとローカルの案内済みキーは別。適用済みの真実は常にサーバー。
- ホームのプロフィール内「友達招待・無料報酬」から自分のコード発行／コピー／招待コード確認。キッズ表示中は非公開。既存価格・確率・天井・カード・課金・IAP7に変更なし。
- 専用 Edge Function `referral-rewards` は実JWTを `auth.getUser` で照合。確認済みメールかつ非匿名アカウント。クライアントは action / code のみ、UID・額・残高は送らない。
- `supabase/candidates/referral_rewards_v1.sql` は**自動適用されない候補**。サービスロールだけが private schema のRPCを呼べる。公開テーブルから読めない。128-bit UUID由来の20桁hexコード、本人につき1個。招待の成立・双方50のearned wallet加算・一意のledgerは同じDBトランザクション。既存paid walletは触らない。
- 同一UID・正規化された同一確認済みメール（Gmailのdot/plus/googlemailのみ同一化、他サービスは同一化しない）の再利用、自己招待、招待者1日10成立、被招待者1時間8試行、同時処理・再送を防ぐ。新規対象はcutover以降の作成アカウント。後日入力を妨げる期間期限は設けない。異なるメールで作られた複数アカウントを同一人と完全識別できないため不正防止の限界あり。配信前に実使用状況・レート上限・不審なアカウントの監査体制を別途承認する。
- 検証済みメールのHMAC（SHA-256）を保存し、生メールは保存しない。同一アカウントの確認済みメール変更時は無条件で新しい報酬識別子を作成せず保留。削除時はauth UIDが消え、再登録不正抑制用の不可逆HMAC/イベント履歴は保持する。この保持期間・開示・削除運用は**本番配信前のプライバシー承認必須**。別途監査・保持期間設計がなければ展開しない。
- 必須環境変数 `MUSHIVERSE_REFERRAL_OPEN_AT`（ISO UTC cutover）と `MUSHIVERSE_REFERRAL_IDENTITY_KEY`（32バイト乱数hex、サービス専用の安定秘密、クライアントに配布しない）。未設定・未配信は利用不可。公開版のホーム導線は正当なstatus応答が取得できたときだけ表示、初回終了時にも未配信・通信エラーでは案内を表示せず妨げない。秘密ローテーションは既存識別子との整合移行が必要。Supabase既存プロジェクトで費用追加しない。
- DB候補・Edge Functionは隔離試験のみ。生産DBにマイグレーション／APIを適用せず、ユーザー実在資産を変更しない。実機テストは別途。UIで成功を表示するのはサーバーが確認済み50のreceiptを返した時だけ。成功後は既存統合walletを再読込し、localStorageにはコインを付与しない。
- 開発確認：SQL隔離Postgres fixture・レート制限/原子的rollback/同時再送、実ブラウザでホーム・スキップ・イベント契約・認証切替・オフライン。実際の初回チュートリアル結果イベントはチュートリアル側の統合CIで確認する。
参考： [Supabase Edge authorization headers](https://supabase.com/docs/guides/functions/auth-headers) / [Database Functions Security](https://supabase.com/docs/guides/database/functions#security-definer-vs-invoker)

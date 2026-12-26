# 06 フレンド・招待機能 V2 (隔離候補)
- 元仕様: 2026-12-27版 06_フレンド・招待機能詳細仕様書（同名の旧版ではない）。
- 適用順序：既存の disposable fixture (online-private-phase1-bootstrap)、online_private_phase2_v2、online_ranked_foundation_v2、online_ranked_combat_v2、online_ranked_access_v2、online_ranked_privacy_v2、social_friends_referral_v2.sql。
- **本番・自動 migrations へ適用禁止。新規 private schema の6表のみ、RLS default deny と全テーブルACL剥奪。** APIは auth.uid()を使う SECURITY DEFINER、固定空 search_path、private helper非公開。旧候補のサーバー管理 eligibility が必要。Social enabled() は通常 false。既存の認証初期化・ストレージ・課金・フォロー台帳・カード所有証跡は変更しない。
- IDは8文字32文字集合の暗号学的乱数・完全一致、独立検索/申請/招待/コード入力の滑動窓（5/分、30/日）、拒否24h、送信 pending30、受信100、friend200の保守的上限。相互承認・ブロックは両方向で遮断、hidden の last_active_at は一切公開しない。既存フォロー非破壊保持、任意移行は別承認。06仕様の新規ブロックは検索・申請・直接対戦を遮断する。合言葉・ランクの旧ブロック判定との全モード統合は既存候補への別改修が必要であり、本候補で勝手に変更しない。
- Private room に宛先を初期予約（b は対象、b_card は承認時まで未設定）。通常の合言葉参加 RPC は b IS NULL の条件で遮断、view_room はコードを非公開とする。既存 V2 admission lock を共有、承認時に両者カード所有を再確認、レート変動なし。ブロック・削除時の pending/ready/playing direct room を原子的に終了し、過去の結果は残す。再戦は KO から15秒以内に双方同意、同じ人の再送は締切を延長しない。既存V2で実証済みのカード所有権範囲は classic 1..100 のみ。400種全件の権威ある所有権と実端末通信は未確認。
- 招待台帳はアカウント生涯一件、自己・循環・重複を拒否、UTC月10件の pending予約、11件目以降 capped。50+50は台帳の額であって残高ではない。実支払を実装しないため自動付与不可能。資格確定の trusted_completion は既存サーバーにCPU/チュートリアル完了の信頼できるイベントが見つからないため常に false。service_role のみ qualification RPCを呼べるが fail-closed。端末ハッシュはプライバシー承認後に信頼済みサーバー入力のみ、クライアント入力不可。同じハッシュを確認した場合保留。実イベントの連携は未完成。
- 既存のオンライン候補の private view_room() をコンパクトな表示対応に置換するが、既存本番表や既存候補表のDDLは変更しない。候補の battle_rooms と battle_active_players への新規対戦操作のみ、隔離fixtureで試験する。
- TestFlight実機、未デプロイのSQL、Gemini独立監査は別途必要。既存16841審査に干渉しない。

# MUSHIVERSE Android プレビュー

iOS と共有するゲームコードから、Android のオフライン試作版を作ります。試作版は Android の別アプリ ID `com.rikuto.mushiverse.androidpreview` のみで、ストア用リリースの生成を無効にしています。iOS の設定、既存プレイヤーデータ、本番の課金やサーバーは変更しません。

- 初回のみ、端末に試作用コインを150枚付与。無料ガチャ、コレクション、CPUバトルを試せます。
- ログイン、端末間同期、Google Play課金、プッシュ通知は含まれません。
- 試作版のデータは端末内のみ。試作アンインストール時は消えます。
- 公開ストアへの提出や APK の一般配布は行いません。

## Debug ビルド

Node 24、JDK 21、Android SDK Platform 36 がある環境で：

```sh
npm ci
npm run android:preview
bash android/gradlew -p android assembleDebug
```

Android Studio または `adb` で `android/app/build/outputs/apk/debug/app-debug.apk` を開発用端末に入れます。Android フォルダは再生成可能で、このブランチには保存しません。既存の Web/iOS をビルドするコマンドは従来どおりです。

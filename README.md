# 訪問市区町村マップ / Timeline Municipality Mapper

Google Timeline（端末エクスポート版 `Timeline.json` 等）から訪問した市区町村・国を地図上に可視化する、完全ブラウザ完結型の Web アプリケーションです。

## 特徴

- **完全クライアントサイド処理**: Timeline JSON はブラウザ内のみで解析され、外部サーバーへ一切送信されません
- **市区町村・国レベルの塗り分け**: 日本の市区町村境界および世界の国境を Leaflet.js で色付け表示
- **訪問頻度の可視化**: 訪問回数が多いほど濃い色で表示
- **手動編集**: クリックで訪問地の追加・除外が可能（ブラウザの `localStorage` に自動保存）
- **統計表示 & 画像書き出し**: 訪問都道府県数・市区町村数・ランキング表示、PNG 画像出力

## 使い方

### 1. スマホからタイムライン JSON をエクスポート
- **Android**: 設定 → 位置情報 → 位置情報サービス → タイムライン →「タイムライン データをエクスポート」
- **iPhone**: Google マップアプリ → プロフィールアイコン →「あなたのタイムライン」→「…」→「位置情報とプライバシーの設定」→「タイムライン データをエクスポート」

### 2. ブラウザで開いて JSON を読み込む
- GitHub Pages（`https://mgeog.github.io/timeline-to-visited-places-map/`）またはローカル開発サーバーを開く
- ファイル選択欄からエクスポートした JSON ファイルを選択すると、ブラウザ内で自動解析・地図描画されます

## ローカル開発

```bash
npm install
npm run dev
```

本番ビルド:

```bash
npm run build
```

## GitHub Pages へのデプロイ

`main` ブランチへプッシュすると、`.github/workflows/deploy.yml` により自動でビルド・デプロイされます。
初回のみ、GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定してください。

## クレジット・ライセンス

- アプリケーションコード: MIT License（詳細は [LICENSE](LICENSE) を参照）
- 第三者地図データ: 詳細は [DATA_SOURCES.md](DATA_SOURCES.md) を参照
  - 市区町村境界データ: 「[国土数値情報（行政区域データ）](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-v3_1.html)」（国土交通省）を [SmartNews SMRI](https://github.com/smartnews-smri/japan-topography) が加工・簡素化
  - 国境データ: [Natural Earth Data](https://www.naturalearthdata.com/)
  - 背景地図タイル: [OpenStreetMap](https://www.openstreetmap.org/) contributors
- プライバシー情報: [PRIVACY.md](PRIVACY.md) を参照

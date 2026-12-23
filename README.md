# 岐阜統一戦記

岐阜県の42市町村を、武力ではなく予算・産業・住民の支持で統一していく内政シミュレーションゲーム。
プレイヤーは県内ひとつの市町村の首長となり、連携協定と合併を重ねて県内統一を目指す。
遊び方は「県内統一」（42市町村すべて）と「圏域制覇」（スタート地点の圏域だけ・30分ほど）から選べる。

- 遊ぶ：GitHub Pages で公開
- 仕様書：[docs/spec-v0.1.md](docs/spec-v0.1.md)

## 構成

| ファイル | 内容 |
| --- | --- |
| `index.html` | 画面のHTML。下の CSS・JS を読み込む |
| `css/style.css` | スタイル |
| `js/logic.js` | ゲームロジック（画面に依存しない部分）。`window.GameLogic` に公開し、Node からは `require` できる |
| `js/map-data.js` | 地図データ（`MAP`：市町村の形・隣接・面積） |
| `js/sound.js` | 効果音。音のファイルは使わず Web Audio でその場で作る。`window.Sfx` に公開。メニューでオンにしたときだけ鳴る（最初はオフ） |
| `js/bgm.js` | BGM。季節ごとの4曲と決戦の1曲を Web Audio でその場で演奏する。`window.Bgm` に公開。メニューでオンにしたときだけ鳴る（最初はオフ） |
| `js/fx.js` | 季節の演出。地図の上に桜・雪などを canvas で舞わせる。`window.Fx` に公開 |
| `js/battle.js` | 住民投票の決戦（運動員の陣取り）の画面。`window.Battle` に公開 |
| `js/record.js` | 記録と振り返りの画面（実績・制覇した市町村・歩みのグラフと地図の早送り・評定・年度のまとめ・ライバルの首長・圏域制覇） |
| `js/version.js` | 版の番号（`window.BUILD`）。修正を出すたびに1つ増やす。タイトルとメニューに各桁を並べた「ver. 0.0.7」の形で出る（10 → 0.1.0）。遊ぶ人に向けた更新情報（`window.UPDATES`）もここに書く |
| `js/ui.js` | 画面の処理・描画・セーブ |
| `docs/spec-v0.1.md` | ゲーム仕様書 v0.1 |
| `AGENTS.md` | AIエージェント（Codex・Claude Code）向けの作業の決まり。版の番号の上げ方など。`CLAUDE.md` はこれを読み込むだけ |
| `docs/images.md` | 画像（イラスト）の依頼書。置き場所・サイズ・描く内容・著作権の決まり |
| `img/` | イラスト（`docs/images.md` のとおりに置く）。ないファイルは画面に出さない |
| `tools/balance.js` | バランス確認。人に近い考え方のボットに何度も遊ばせ、スタート地点ごとの勝率を測る（`node tools/balance.js 100 21507`） |

JS は `logic.js` → `map-data.js` → `sound.js` → `bgm.js` → `fx.js` → `battle.js` → `icons.js` → `version.js` → `record.js` → `ui.js` の順に通常の `<script>` で読み込む（`file://` で開けるよう ES Modules や `fetch` は使わない）。

ビルド不要。ローカルでは `index.html` をブラウザで開けば遊べる。
セーブはブラウザの localStorage（キー `gifu-toitsu-v1`）に保存される。遊びをまたいで残る記録（実績など）は `gifu-toitsu-v1-record` に分けて保存し、「最初からやり直す」でも消えない。

## 出典

- 地図：国土数値情報（行政区域データ）を加工して作成
- 人口：岐阜県の統計を丸めた概数。そのほかの数値はゲーム用
- 登場する陣営・人材・出来事は架空。偉人アドバイザーは岐阜ゆかりの歴史人物

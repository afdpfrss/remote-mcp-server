# remote-mcp-server — 認証つきクラウド MCP サーバー

自社のデータ(FAQ・マニュアル・問い合わせ)を、Claude などの AI から**安全に**使えるようにする、Cloudflare Workers 上のリモート MCP サーバーの見本です。トークン認証、権限(スコープ)ごとのツール出し分け、操作ログまで入っています。

**紹介ページ**: https://remote-mcp-server.suno12.workers.dev/ (何ができるか・仕組み・その場で試せる画面・接続方法・ツール一覧。スマホ対応、動きを減らす設定にも対応)

![紹介ページ(トップ)](docs/images/page-hero.jpg)
![紹介ページ(仕組み・スクロールで切り替わる)](docs/images/page-how.jpg)
![紹介ページ(接続方法)](docs/images/page-connect.jpg)

![MCP Inspector から接続してツール一覧を表示](docs/images/01-inspector-tools.png)
![search_faq を呼んで、FAQ が返ってくる](docs/images/02-search-faq.png)

## ライブデモ(誰でも試せます)

- 紹介ページ: **https://remote-mcp-server.suno12.workers.dev/**(ページの「試す」で、このデモを実際に呼べます)
- MCP の URL: **https://remote-mcp-server.suno12.workers.dev/mcp**(Cloudflare Workers + D1 に公開中)
- 読み取り専用のデモトークン(FAQ・マニュアルの検索だけ。架空データ・公開前提): `mcp_uqJRH5eamOAE6ffD43q-UxYcHaWVeYYZd0tfi2no9rs`
- トークンなしは 401、デモトークンでは書き込み系のツール(`create_inquiry` など)は一覧に出ません

```bash
# Claude Code から接続
claude mcp add --transport http mirai-demo https://remote-mcp-server.suno12.workers.dev/mcp \
  --header "Authorization: Bearer mcp_uqJRH5eamOAE6ffD43q-UxYcHaWVeYYZd0tfi2no9rs"
# 接続後に「返品の期限を FAQ で調べて」と聞くと search_faq が呼ばれます

# curl で直接
curl -s -X POST https://remote-mcp-server.suno12.workers.dev/mcp \
  -H "Authorization: Bearer mcp_uqJRH5eamOAE6ffD43q-UxYcHaWVeYYZd0tfi2no9rs" -H "content-type: application/json" -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_faq","arguments":{"query":"返品の期限"}}}'
```

![デプロイ先での実行結果(401・ツール一覧・search_faq)](docs/images/03-live-demo.png)

無料枠の範囲(Workers 無料プラン・D1 無料枠)で公開しています。枠を超えた場合は、その日は止まるだけです(課金されません)。

> 題材は架空の会社「ミライ家電株式会社」の社内 FAQ・製品マニュアルです。**サンプルデータはすべて架空**で、実在の会社・製品とは関係ありません。

## こんな業務・ご依頼に

- 「社内の FAQ やマニュアルを、Claude / ChatGPT に聞いて答えてもらいたい(ファイルを毎回貼りたくない)」
- 「自社の業務データ(顧客対応の記録・在庫・案件など)を AI から読み書きできるようにしたい。ただし権限は分けたい」
- 「MCP サーバーを作って、クラウドに置いて、チームで共有したい」

## アピールする技術

| 技術 | この作品での使いどころ |
|---|---|
| MCP(Model Context Protocol)/ Streamable HTTP | AI とデータをつなぐ標準の仕組み。リモート(URL)で公開 |
| Cloudflare Workers + TypeScript | サーバーレスで動く MCP サーバー本体。`agents` の `createMcpHandler` を使用 |
| Cloudflare D1(SQLite) | FAQ・マニュアル・問い合わせ・トークン・監査ログの保存 |
| 認証(Bearer トークン) | トークンは SHA-256 のハッシュだけを DB に保存。失効も可能 |
| 権限設計(スコープ) | トークンごとに使えるツールを制限。持っていない権限のツールは一覧にも出ない |
| 監査ログ | 誰が・いつ・どのツールを呼んだかを記録(入力の中身は残さない) |
| Zod による入力検証 | 件数・文字数・受付番号の形式を検証し、SQL にはバインド変数だけで渡す |
| Vitest + Workers ランタイムでのテスト | 認証・権限・各ツール・監査ログ・紹介ページとの整合を 22 件のテストで確認 |
| Workers の静的アセット(無料) | 紹介ページ(`public/`)を Worker と同じデプロイで配信。HTML/CSS/JS だけ・外部 CDN なし。写真は WebP+srcset。Lighthouse はモバイルで 4 項目とも 100(2026-12-22 測定) |

## 機能一覧

MCP のツール(トークンのスコープに応じて表示):

| ツール | 内容 | 必要なスコープ |
|---|---|---|
| `search_faq` | 日本語の質問で FAQ を検索(関連度順) | `faq:read` |
| `list_manuals` | マニュアルの一覧と章の見出し | `manual:read` |
| `get_manual` | マニュアルを取得(章の指定も可) | `manual:read` |
| `search_manual` | マニュアル全体から該当する章を探す | `manual:read` |
| `create_inquiry` | 解決しない問い合わせを登録(優先度つき) | `inquiry:write` |
| `get_inquiry` | 受付番号で状況を確認 | `inquiry:read` |

## 使い方(ローカルで動かす)

```bash
npm install
npx tsx scripts/gen-seed.ts      # サンプルデータから seed.sql を作る(作成済み)
npm run db:local                 # ローカルの D1 に表とデータを入れる
npm run dev                      # http://localhost:4314/mcp で起動
npm run client                   # SDK のクライアントでツールを呼んで確認
```

ローカル確認用のデモトークンは `demo-reader-token`(FAQ・マニュアルの読み取りだけ)と `demo-support-token`(問い合わせの登録・確認も可)です。**本番では使いません**(下の「デプロイ」参照)。

MCP Inspector で確かめる場合:

```bash
npx @modelcontextprotocol/inspector
# サーバーを追加 → Streamable HTTP / URL: http://localhost:4314/mcp
# Settings の Custom Headers に  Authorization: Bearer demo-support-token
```

## 構成

```mermaid
flowchart LR
  C["Claude Desktop / claude.ai<br/>ChatGPT など(MCP クライアント)"] -- "HTTPS + Bearer トークン<br/>(Streamable HTTP)" --> W
  subgraph CF["Cloudflare"]
    W["Worker<br/>src/index.ts"] --> A{"認証<br/>src/auth.ts"}
    A -- "失敗" --> R["401"]
    A -- "成功 + スコープ" --> S["MCP サーバー(リクエストごとに生成)<br/>src/server.ts"]
    S --> D[("D1<br/>faqs / manual_sections / inquiries<br/>api_tokens / audit_log")]
  end
```

- `public/index.html` — 紹介ページ(`/`)。`public/img/` は Pexels の写真([CREDITS.md](CREDITS.md))。静的アセットとして配信され、`/mcp` と `/health` だけ Worker が処理
- `src/index.ts` — 入口。`/mcp` で認証し、通ったら MCP ハンドラへ渡す
- `src/auth.ts` — Bearer トークンをハッシュ化して D1 と照合
- `src/server.ts` — ツール定義。トークンのスコープに応じて登録するツールを変える。呼び出しは監査ログに記録
- `src/search.ts` — 日本語向けの簡易検索(語 + 2 文字の並びで一致を数える)
- `schema.sql` / `seed.sql` — テーブル定義とサンプルデータ(`src/sample-data.ts` から生成)
- `scripts/issue-token.ts` — 本番用トークンの発行。`scripts/client.ts` — 動作確認クライアント

設計の要点: サーバーは**ステートレス**(リクエストごとに生成)なので、セッション管理が要らず、Workers の無料枠でも動きます。検索は件数の少ない FAQ 向けの簡易方式です。データが増えたら D1 の全文検索や Vectorize(ベクトル検索)への切り替えを想定しています(本作では実装していません)。

## Claude からの接続手順

**Claude Desktop**(`claude_desktop_config.json`。`mcp-remote` 経由でヘッダーを付けます):

```json
{
  "mcpServers": {
    "mirai-support": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://<あなたのWorker>.workers.dev/mcp",
               "--header", "Authorization: Bearer ${MCP_TOKEN}"],
      "env": { "MCP_TOKEN": "発行したトークン" }
    }
  }
}
```

**Claude Code**:

```bash
claude mcp add --transport http mirai-support https://<あなたのWorker>.workers.dev/mcp \
  --header "Authorization: Bearer 発行したトークン"
```

**claude.ai のカスタムコネクタについて(正直なところ)**: claude.ai のカスタムコネクタは、認証なし、または OAuth での接続が前提で、任意の Bearer ヘッダーを付ける欄が見当たりません(2026-12 時点の確認範囲)。この作品は Bearer トークン方式なので、claude.ai の画面から直接つなぐには **OAuth 対応が必要**です。Cloudflare は `@cloudflare/workers-oauth-provider`(`OAuthResourceServer`)を公式に用意しており、本作の `createMcpHandler` を包む形で追加できます。OAuth 版が必要なご依頼は、別途お受けします(本作には含みません)。

## デプロイ(自分の Cloudflare アカウントで)

```bash
npx wrangler login
npx wrangler d1 create remote-mcp-db            # 出力された database_id を wrangler.jsonc に書く
npx wrangler d1 execute remote-mcp-db --remote --file=schema.sql
npx wrangler d1 execute remote-mcp-db --remote --file=seed.sql   # ※下記の注意
npx wrangler deploy
```

**注意**: `seed.sql` には**デモトークンが入っています**。本番では、デモトークンの行を消してから流すか、流した後に失効させてください:

```bash
npx wrangler d1 execute remote-mcp-db --remote --command "UPDATE api_tokens SET revoked = 1 WHERE name LIKE 'demo-%'"
npx tsx scripts/issue-token.ts support-team "faq:read manual:read inquiry:write inquiry:read"
# 表示された INSERT 文を --remote --command で実行。表示されたトークンを利用者に渡す
```

公開デモの構成: 本番の D1 にはデモトークン(demo-reader / demo-support)を入れず、読み取り専用のトークン1つだけを登録しています。

費用の目安: Workers と D1 の**無料枠**(Workers 1日 10 万リクエスト、D1 の読み取り・書き込みの無料枠あり。条件は変わるので公式の料金ページで確認)で、社内の小さな利用なら足ります。

## セキュリティ

- **認証**: `Authorization: Bearer` のトークンがなければ 401。トークンは `mcp_` + 乱数 256 ビットで、DB には SHA-256 ハッシュだけを保存(漏えいしても元のトークンは分からない)。`revoked` を 1 にすれば即時に無効
- **権限**: トークンごとにスコープを持ち、持たないツールは登録されない(一覧に出ず、直接呼んでも実行されない — テストで確認)。読み取り専用のトークンと、書き込みもできるトークンを分けて配れる
- **入力の検証**: Zod で型・長さ・形式を検証。SQL はすべてバインド変数
- **ログ**: 監査ログ(`audit_log`)に、トークン名・ツール名・成否・時刻を記録。**入力の中身(質問文・個人名など)は残さない**。Cloudflare のログ(`observability`)も有効
- **残る課題(本作の範囲外)**: トークンの有効期限・自動ローテーション、レート制限(Cloudflare のレート制限ルールで追加可能)、利用者ごとの OAuth ログイン

## テスト

```bash
npm test          # Vitest(Workers ランタイム上)22 件
npm run typecheck # 型チェック
```

確かめた内容: トークンなし・不正・失効で 401 / DB に平文のトークンがない / 読み取り専用トークンには書き込みツールが見えず、直接呼んでも登録されない / 日本語の検索(返品の期限、返金の上限など)/ 存在しないマニュアルのエラー / 空の検索語・不正な受付番号の拒否 / 登録した問い合わせを確認できる / 監査ログに入力内容が残らない。紹介ページについては、ツール一覧が `server.ts` の登録と一致すること・参照する画像がすべて存在すること・外部スクリプトがないこと・alt と幅高さがあること、`/health` と `/mcp` の 401 が変わっていないことをテストしています。デプロイ後に実ブラウザ(Chrome)で、ページの「試す」から `search_faq` とツール一覧が動くこと、コンソールにエラーがないこと、スマホ幅で横にはみ出さないことも確認しました。さらに `wrangler dev`(ポート 4314)で起動し、MCP SDK のクライアント(`npm run client`)と MCP Inspector から、実際にツールを呼んで結果を確認しました(スクリーンショットは `docs/images/`)。

## 制作について

個人制作(Suno12)。設計・実装に Claude Code(AI)を活用しています。Cloudflare Workers(無料プラン)に実際にデプロイして動作を確認しています(上のライブデモ)。ご依頼は、クラウドワークス / ランサーズ / ココナラの Suno12 までお願いします。

ライセンス: 閲覧のみ・無断利用禁止(`LICENSE` を参照)。依存ライブラリのライセンス: `agents` MIT、`@modelcontextprotocol/server`・`client` Apache-2.0、`zod` MIT

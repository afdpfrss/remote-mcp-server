// 本番用のトークンを発行する。平文は画面に1度だけ表示し、DB にはハッシュだけを入れる。
// 例: npx tsx scripts/issue-token.ts support-team "faq:read manual:read inquiry:write"
//     → 表示された SQL を `wrangler d1 execute remote-mcp-db --remote --command "..."` で実行
import { createHash, randomBytes } from "node:crypto";

const [name, scopes] = process.argv.slice(2);
if (!name || !scopes) {
  console.error('使い方: tsx scripts/issue-token.ts <名前> "<スコープ(空白区切り)>"');
  process.exit(1);
}
const token = "mcp_" + randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
console.log(`トークン(この場で控える。再表示できません):\n${token}\n`);
console.log("登録用 SQL:");
console.log(`INSERT INTO api_tokens VALUES ('${hash}', '${name.replace(/'/g, "''")}', '${scopes}', 0, '${new Date().toISOString()}');`);

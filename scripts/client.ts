// MCP SDK のクライアントで、動いているサーバーのツールを呼ぶ確認用スクリプト。
// 使い方: npm run client -- [URL] [トークン]
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const url = process.argv[2] ?? "http://localhost:4314/mcp";
const token = process.argv[3] ?? "demo-support-token";

const client = new Client({ name: "check-script", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));

const { tools } = await client.listTools();
console.log("ツール:", tools.map((t) => t.name).join(", "));

const show = async (name: string, args: Record<string, unknown>) => {
  const r = await client.callTool({ name, arguments: args });
  console.log(`\n> ${name} ${JSON.stringify(args)}`);
  console.log((r.content as { text: string }[])[0].text);
};
await show("search_faq", { query: "フィルターの交換時期" });
await show("get_manual", { manual_id: "ap-300", section: 3 });
await show("create_inquiry", { subject: "ランプが赤く直らない", body: "掃除しても改善しません", contact_name: "試験 太郎" });
await client.close();

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { callTool, rpc, setupDb } from "./helpers";

const READER = "demo-reader-token";
const SUPPORT = "demo-support-token";
const resultText = (r: { body: any }) => r.body.result.content[0].text as string;

beforeAll(setupDb);

describe("認証", () => {
  it("トークンなしは 401", async () => {
    const r = await rpc("tools/list", {});
    expect(r.status).toBe(401);
  });
  it("不正なトークンは 401", async () => {
    const r = await rpc("tools/list", {}, "wrong-token");
    expect(r.status).toBe(401);
  });
  it("失効したトークンは 401", async () => {
    await env.DB.prepare("UPDATE api_tokens SET revoked = 1 WHERE name = 'demo-reader'").run();
    expect((await rpc("tools/list", {}, READER)).status).toBe(401);
    await env.DB.prepare("UPDATE api_tokens SET revoked = 0 WHERE name = 'demo-reader'").run();
  });
  it("DB に平文のトークンは入っていない", async () => {
    const { results } = await env.DB.prepare("SELECT token_hash FROM api_tokens").all<{ token_hash: string }>();
    for (const r of results) expect(r.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("権限(スコープ)", () => {
  it("読み取り専用トークンには、書き込みツールが見えない", async () => {
    const r = await rpc("tools/list", {}, READER);
    const names = r.body.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual(["get_manual", "list_manuals", "search_faq", "search_manual"]);
  });
  it("サポート担当トークンは問い合わせの登録・確認もできる", async () => {
    const r = await rpc("tools/list", {}, SUPPORT);
    const names = r.body.result.tools.map((t: { name: string }) => t.name);
    expect(names).toContain("create_inquiry");
    expect(names).toContain("get_inquiry");
  });
  it("見えないツールを直接呼んでも実行されない", async () => {
    const r = await callTool("create_inquiry", { subject: "a", body: "b", contact_name: "c" }, READER);
    expect(r.body.error ?? r.body.result?.isError).toBeTruthy();
    const { results } = await env.DB.prepare("SELECT id FROM inquiries").all();
    expect(results.length).toBe(0);
  });
});

describe("ツール", () => {
  it("search_faq: 返品の期限を日本語で探せる", async () => {
    const r = await callTool("search_faq", { query: "返品の期限" }, READER);
    expect(resultText(r)).toContain("30日以内");
  });
  it("search_faq: 社内の返金の権限を探せる", async () => {
    const r = await callTool("search_faq", { query: "返金 上限" }, READER);
    expect(resultText(r)).toContain("1万円");
  });
  it("search_faq: 該当なしのときは案内を返す", async () => {
    const r = await callTool("search_faq", { query: "zzzzqqqq" }, READER);
    expect(resultText(r)).toContain("見つかりませんでした");
  });
  it("get_manual: 章を指定して取得できる", async () => {
    const r = await callTool("get_manual", { manual_id: "ap-300", section: 3 }, READER);
    expect(resultText(r)).toContain("12か月");
  });
  it("get_manual: 存在しない ID はエラー", async () => {
    const r = await callTool("get_manual", { manual_id: "nothing" }, READER);
    expect(r.body.result.isError).toBe(true);
  });
  it("入力の検証: 空の検索語は拒否される", async () => {
    const r = await callTool("search_faq", { query: "" }, READER);
    expect(r.body.error ?? r.body.result?.isError).toBeTruthy();
  });
  it("create_inquiry → get_inquiry: 登録して状況を確認できる", async () => {
    const c = await callTool("create_inquiry", { subject: "ランプが赤い", body: "掃除しても直りません", contact_name: "試験 太郎", priority: "normal" }, SUPPORT);
    const id = /INQ-[0-9A-F]{8}/.exec(resultText(c))![0];
    const g = await callTool("get_inquiry", { id }, SUPPORT);
    expect(resultText(g)).toContain("ランプが赤い");
    expect(resultText(g)).toContain("open");
  });
  it("get_inquiry: 形式の違う受付番号は拒否される(SQL に渡らない)", async () => {
    const r = await callTool("get_inquiry", { id: "x' OR '1'='1" }, SUPPORT);
    expect(r.body.error ?? r.body.result?.isError).toBeTruthy();
  });
});

describe("監査ログ", () => {
  it("誰がどのツールを呼んだかが残る(入力内容は残さない)", async () => {
    await callTool("search_faq", { query: "秘密の検索語" }, READER);
    const { results } = await env.DB.prepare("SELECT * FROM audit_log WHERE token_name = 'demo-reader' AND tool = 'search_faq'").all();
    expect(results.length).toBeGreaterThan(0);
    expect(JSON.stringify(results)).not.toContain("秘密の検索語");
  });
});

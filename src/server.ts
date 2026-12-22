import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Principal, Scope } from "./auth";
import { queryTerms, score } from "./search";

const text = (t: string): { content: { type: "text"; text: string }[]; isError?: boolean } => ({ content: [{ type: "text", text: t }] });
const fail = (t: string) => ({ ...text(t), isError: true as boolean });

/**
 * リクエストごとに MCP サーバーを作る(ステートレス)。
 * 呼び出し元のトークンが持つスコープに応じて、使えるツールだけを登録する。
 * → 権限のないツールは「一覧に出ない」ので、AI が誤って呼ぶこともない。
 */
export function createServer(env: Env, who: Principal): McpServer {
  const server = new McpServer({ name: "mirai-support-mcp", version: "1.0.0" });
  const has = (s: Scope) => who.scopes.includes(s);

  /** 監査ログ: 誰が・どのツールを呼んだか(入力の中身は残さない) */
  const audited =
    <A, R extends { isError?: boolean | undefined }>(tool: string, fn: (args: A) => Promise<R>) =>
    async (args: A): Promise<R> => {
      let result: R;
      try {
        result = await fn(args);
      } catch (e) {
        await log(env, who, tool, false);
        throw e;
      }
      await log(env, who, tool, !result.isError);
      return result;
    };

  if (has("faq:read")) {
    server.registerTool(
      "search_faq",
      {
        description: "社内 FAQ を検索する。返品・保証・修理・使い方・注文・社内ルールなどの質問に使う。",
        inputSchema: z.object({
          query: z.string().min(1).max(200).describe("検索したい内容(例: 返品の期限)"),
          limit: z.number().int().min(1).max(10).default(3).describe("返す件数"),
        }),
      },
      audited("search_faq", async ({ query, limit }) => {
        const { results } = await env.DB.prepare("SELECT id, category, question, answer, tags FROM faqs").all<{
          id: string; category: string; question: string; answer: string; tags: string;
        }>();
        const terms = queryTerms(query);
        const hits = results
          .map((f) => ({ f, s: score(terms, [{ text: f.question, weight: 3 }, { text: f.tags, weight: 2 }, { text: f.answer, weight: 1 }]) }))
          .filter((x) => x.s > 0)
          .sort((a, b) => b.s - a.s);
        // 一番良い一致の4割に届かないものは、ノイズとして除く
        hits.splice(0, hits.length, ...hits.filter((x) => x.s >= hits[0].s * 0.4).slice(0, limit));
        if (hits.length === 0) return text("該当する FAQ は見つかりませんでした。問い合わせの登録を検討してください。");
        return text(hits.map(({ f }) => `[${f.id}] (${f.category}) ${f.question}\n${f.answer}`).join("\n\n"));
      }),
    );
  }

  if (has("manual:read")) {
    server.registerTool(
      "list_manuals",
      { description: "取得できるマニュアルの一覧(ID・タイトル・章の見出し)を返す。" },
      audited("list_manuals", async () => {
        const { results } = await env.DB.prepare(
          "SELECT manual_id, manual_title, section_no, heading FROM manual_sections ORDER BY manual_id, section_no",
        ).all<{ manual_id: string; manual_title: string; section_no: number; heading: string }>();
        const byId = new Map<string, { title: string; headings: string[] }>();
        for (const r of results) {
          const m = byId.get(r.manual_id) ?? { title: r.manual_title, headings: [] };
          m.headings.push(`${r.section_no}. ${r.heading}`);
          byId.set(r.manual_id, m);
        }
        return text([...byId].map(([id, m]) => `${id}: ${m.title}\n  ${m.headings.join(" / ")}`).join("\n"));
      }),
    );

    server.registerTool(
      "get_manual",
      {
        description: "マニュアルの本文を取得する。section を指定すると、その章だけを返す。",
        inputSchema: z.object({
          manual_id: z.string().min(1).max(50).describe("list_manuals で分かるマニュアル ID(例: ap-300)"),
          section: z.number().int().min(1).optional().describe("章の番号(省略すると全章)"),
        }),
      },
      audited("get_manual", async ({ manual_id, section }) => {
        const sql = "SELECT manual_title, section_no, heading, body FROM manual_sections WHERE manual_id = ?" + (section ? " AND section_no = ?" : "") + " ORDER BY section_no";
        const stmt = env.DB.prepare(sql);
        const { results } = await (section ? stmt.bind(manual_id, section) : stmt.bind(manual_id)).all<{
          manual_title: string; section_no: number; heading: string; body: string;
        }>();
        if (results.length === 0) return fail(`マニュアル「${manual_id}」${section ? `の第${section}章` : ""}は見つかりません。list_manuals で ID を確かめてください。`);
        return text(`# ${results[0].manual_title}\n\n` + results.map((r) => `## ${r.section_no}. ${r.heading}\n${r.body}`).join("\n\n"));
      }),
    );

    server.registerTool(
      "search_manual",
      {
        description: "マニュアル全体から、キーワードに合う章を探す。",
        inputSchema: z.object({ query: z.string().min(1).max(200), limit: z.number().int().min(1).max(10).default(3) }),
      },
      audited("search_manual", async ({ query, limit }) => {
        const { results } = await env.DB.prepare("SELECT manual_id, manual_title, section_no, heading, body FROM manual_sections").all<{
          manual_id: string; manual_title: string; section_no: number; heading: string; body: string;
        }>();
        const terms = queryTerms(query);
        const hits = results
          .map((r) => ({ r, s: score(terms, [{ text: r.heading, weight: 3 }, { text: r.body, weight: 1 }]) }))
          .filter((x) => x.s > 0)
          .sort((a, b) => b.s - a.s)
          .slice(0, limit);
        if (hits.length === 0) return text("該当する章は見つかりませんでした。");
        return text(hits.map(({ r }) => `${r.manual_id} 第${r.section_no}章「${r.heading}」(${r.manual_title})\n${r.body}`).join("\n\n"));
      }),
    );
  }

  if (has("inquiry:write")) {
    server.registerTool(
      "create_inquiry",
      {
        description: "FAQ で解決しない問い合わせを登録する。安全に関わる内容(発煙・発熱)は priority を high にする。",
        inputSchema: z.object({
          subject: z.string().min(1).max(100).describe("件名"),
          body: z.string().min(1).max(2000).describe("内容"),
          contact_name: z.string().min(1).max(50).describe("お客様のお名前"),
          priority: z.enum(["low", "normal", "high"]).default("normal"),
        }),
      },
      audited("create_inquiry", async ({ subject, body, contact_name, priority }) => {
        const id = "INQ-" + crypto.randomUUID().slice(0, 8).toUpperCase();
        await env.DB.prepare(
          "INSERT INTO inquiries (id, subject, body, contact_name, priority, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)",
        ).bind(id, subject, body, contact_name, priority, who.tokenName, new Date().toISOString()).run();
        return text(`問い合わせを登録しました。受付番号: ${id}(優先度: ${priority})`);
      }),
    );
  }

  if (has("inquiry:read")) {
    server.registerTool(
      "get_inquiry",
      {
        description: "受付番号から、問い合わせの状況を確認する。",
        inputSchema: z.object({ id: z.string().regex(/^INQ-[0-9A-F]{8}$/, "受付番号の形式は INQ-XXXXXXXX") }),
      },
      audited("get_inquiry", async ({ id }) => {
        const r = await env.DB.prepare("SELECT id, subject, priority, status, created_at FROM inquiries WHERE id = ?")
          .bind(id).first<{ id: string; subject: string; priority: string; status: string; created_at: string }>();
        if (!r) return fail(`受付番号 ${id} は見つかりません。`);
        return text(`${r.id}\n件名: ${r.subject}\n優先度: ${r.priority}\n状況: ${r.status}\n登録: ${r.created_at}`);
      }),
    );
  }

  return server;
}

async function log(env: Env, who: Principal, tool: string, ok: boolean) {
  await env.DB.prepare("INSERT INTO audit_log (at, token_name, tool, ok) VALUES (?, ?, ?, ?)")
    .bind(new Date().toISOString(), who.tokenName, tool, ok ? 1 : 0).run();
}

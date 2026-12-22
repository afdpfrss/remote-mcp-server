// サンプルデータから seed.sql を作る: npx tsx scripts/gen-seed.ts
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { faqs, manuals } from "../src/sample-data";

const q = (s: string | number) => (typeof s === "number" ? String(s) : `'${s.replace(/'/g, "''")}'`);
const lines: string[] = [];
for (const f of faqs) lines.push(`INSERT OR REPLACE INTO faqs VALUES (${[f.id, f.category, f.question, f.answer, f.tags].map(q).join(", ")});`);
for (const m of manuals) m.sections.forEach((s, i) => lines.push(`INSERT OR REPLACE INTO manual_sections VALUES (${[m.id, m.title, i + 1, s.heading, s.body].map(q).join(", ")});`));

// ローカル確認用のデモトークン(本番では使わない。本番は scripts/issue-token.ts で発行)
const demo = [
  { token: "demo-reader-token", name: "demo-reader", scopes: "faq:read manual:read" },
  { token: "demo-support-token", name: "demo-support", scopes: "faq:read manual:read inquiry:write inquiry:read" },
];
for (const d of demo) {
  const h = createHash("sha256").update(d.token).digest("hex");
  lines.push(`INSERT OR REPLACE INTO api_tokens VALUES (${[h, d.name, d.scopes].map(q).join(", ")}, 0, '2026-12-22T00:00:00Z');`);
}
writeFileSync(new URL("../seed.sql", import.meta.url), lines.join("\n") + "\n");
console.log(`seed.sql: ${lines.length} statements`);

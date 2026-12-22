import { describe, expect, it } from "vitest";
import { exports } from "cloudflare:workers";
import html from "../public/index.html?raw";
import serverSrc from "../src/server.ts?raw";

// 紹介ページ(public/index.html)と、実際に登録されているツールがずれていないかを確かめる
const toolNames = [...serverSrc.matchAll(/^\s+"([a-z_]+)",\s*$/gm)].map((m) => m[1]);
const images = Object.keys(import.meta.glob("../public/img/*.webp")).map((p) => p.split("/").pop());

describe("紹介ページ", () => {
  it("server.ts のツールがすべてページの一覧に載っている", () => {
    expect(toolNames.length).toBe(6);
    for (const name of toolNames) expect(html).toContain(`<code>${name}</code>`);
  });
  it("ページが参照している画像ファイルがすべて存在する", () => {
    const used = [...html.matchAll(/\/img\/([a-z0-9-]+\.webp)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(8);
    for (const f of new Set(used)) expect(images).toContain(f);
  });
  it("外部の CDN・外部スクリプトを使っていない", () => {
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+href="https?:/);
  });
  it("画像に alt と幅・高さがあり、動きを止める設定(reduced-motion)がある", () => {
    const imgs = html.match(/<img [^>]*>/g) ?? [];
    expect(imgs.length).toBeGreaterThan(4);
    for (const tag of imgs) {
      expect(tag).toMatch(/alt="[^"]+"/);
      expect(tag).toMatch(/width="\d+"/);
      expect(tag).toMatch(/height="\d+"/);
    }
    expect(html).toContain("prefers-reduced-motion");
  });
});

describe("Worker の入口(変更していない部分)", () => {
  it("/health は JSON を返す", async () => {
    const r = await exports.default.fetch("http://example.com/health");
    expect((await r.json() as any).mcp).toBe("/mcp");
  });
  it("/mcp はトークンなしで 401 のまま", async () => {
    const r = await exports.default.fetch("http://example.com/mcp", { method: "POST", body: "{}" });
    expect(r.status).toBe(401);
  });
});

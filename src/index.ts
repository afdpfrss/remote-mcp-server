import { createMcpHandler } from "agents/mcp/server";
import { authenticate } from "./auth";
import { createServer } from "./server";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return Response.json({ name: "mirai-support-mcp", mcp: "/mcp", auth: "Bearer token" });
    }

    if (url.pathname !== "/mcp") return new Response("Not Found", { status: 404 });

    // CORS のプリフライトは認証なしで通す(認証は実リクエストで行う)
    if (request.method !== "OPTIONS") {
      const who = await authenticate(request, env.DB);
      if (!who) {
        return new Response(JSON.stringify({ error: "unauthorized" }), {
          status: 401,
          headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="mcp"' },
        });
      }
      const handler = createMcpHandler(() => createServer(env, who), {
        route: "/mcp",
        authContext: { props: { tokenName: who.tokenName } },
      });
      return handler(request, env, ctx);
    }
    return createMcpHandler(() => { throw new Error("unreachable"); }, { route: "/mcp" })(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;

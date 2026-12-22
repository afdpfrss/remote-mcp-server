export type Scope = "faq:read" | "manual:read" | "inquiry:write" | "inquiry:read";

export interface Principal {
  tokenName: string;
  scopes: Scope[];
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Authorization: Bearer <token> を検証する。平文のトークンは保存せず、ハッシュで照合する。 */
export async function authenticate(request: Request, db: D1Database): Promise<Principal | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return null;
  const hash = await sha256Hex(match[1]);
  const row = await db
    .prepare("SELECT name, scopes FROM api_tokens WHERE token_hash = ? AND revoked = 0")
    .bind(hash)
    .first<{ name: string; scopes: string }>();
  if (!row) return null;
  return { tokenName: row.name, scopes: row.scopes.split(/\s+/).filter(Boolean) as Scope[] };
}

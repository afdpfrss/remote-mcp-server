-- 架空のサンプル会社「ミライ家電株式会社」の社内 FAQ・マニュアル・問い合わせ
CREATE TABLE IF NOT EXISTS faqs (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS manual_sections (
  manual_id TEXT NOT NULL,
  manual_title TEXT NOT NULL,
  section_no INTEGER NOT NULL,
  heading TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (manual_id, section_no)
);

CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'open',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- API トークン。平文は保存せず SHA-256 のハッシュだけを持つ
CREATE TABLE IF NOT EXISTS api_tokens (
  token_hash TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  scopes TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 監査ログ。誰が・いつ・どのツールを呼んだか(入力の中身は残さない)
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  token_name TEXT NOT NULL,
  tool TEXT NOT NULL,
  ok INTEGER NOT NULL
);

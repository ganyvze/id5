-- Cloudflare D1 数据库初始化脚本
-- 执行命令：wrangler d1 execute idv-tactical-db --remote --file=./migrations/0001_init.sql

CREATE TABLE IF NOT EXISTS app_config (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

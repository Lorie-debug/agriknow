-- =====================================================================
--  AgriKnow - PostgreSQL schema for Supabase
--  Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
--  Converted from the MySQL schema. Includes the tables the server needs
--  that were missing from the old dump (user_photos, password_resets,
--  admin_requests) and a new rate_limits table (serverless-safe).
-- =====================================================================

CREATE TABLE admins (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      varchar(60)  NOT NULL UNIQUE,
  email         varchar(190) UNIQUE,                       -- NULL allowed, many NULLs are fine
  password_hash varchar(255) NOT NULL,                     -- bcrypt hash (cost 12)
  display_name  varchar(100),
  role          text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          varchar(100) NOT NULL,
  email         varchar(190) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,                     -- bcrypt hash (cost 12), never plain text
  location      varchar(150) NOT NULL DEFAULT '',
  bio           varchar(500) NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  joined_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);
CREATE INDEX idx_users_joined ON users (joined_at);

CREATE TABLE user_photos (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data    bytea  NOT NULL,
  version bigint NOT NULL
);

CREATE TABLE posts (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('question', 'tip', 'experience')),
  title      varchar(100) NOT NULL,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_posts_created ON posts (created_at);
CREATE INDEX idx_posts_user    ON posts (user_id);
CREATE INDEX idx_posts_type    ON posts (type);

CREATE TABLE comments (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  post_id    integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       varchar(300) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_comments_post ON comments (post_id, created_at);
CREATE INDEX idx_comments_user ON comments (user_id);

CREATE TABLE post_helpful (
  post_id    integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX idx_helpful_user ON post_helpful (user_id);

CREATE TABLE info_articles (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  icon       varchar(30)  NOT NULL DEFAULT 'book',         -- id of a symbol in public/icons.svg
  title      varchar(120) NOT NULL,
  summary    varchar(300) NOT NULL,
  admin_id   integer REFERENCES admins(id) ON DELETE SET NULL,   -- NULL = built-in article
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_info_admin ON info_articles (admin_id);

CREATE TABLE info_points (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  article_id integer NOT NULL REFERENCES info_articles(id) ON DELETE CASCADE,
  "position" smallint NOT NULL DEFAULT 0,
  text       varchar(500) NOT NULL
);
CREATE INDEX idx_points_article ON info_points (article_id, "position");

CREATE TABLE sessions (
  token_hash char(64) PRIMARY KEY,
  user_id    integer REFERENCES users(id)  ON DELETE CASCADE,
  admin_id   integer REFERENCES admins(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX idx_sessions_expires ON sessions (expires_at);
CREATE INDEX idx_sessions_user    ON sessions (user_id);
CREATE INDEX idx_sessions_admin   ON sessions (admin_id);

CREATE TABLE password_resets (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind       text NOT NULL CHECK (kind IN ('user', 'admin')),
  account_id integer NOT NULL,
  code_hash  char(64) NOT NULL,
  attempts   smallint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_resets_account ON password_resets (kind, account_id);

CREATE TABLE admin_requests (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name     varchar(100) NOT NULL,
  username      varchar(60)  NOT NULL,
  email         varchar(190) NOT NULL,
  password_hash varchar(255) NOT NULL DEFAULT '',
  reason        varchar(300) NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_by  integer REFERENCES admins(id) ON DELETE SET NULL,
  reviewed_by   integer REFERENCES admins(id) ON DELETE SET NULL,
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_adminreq_status ON admin_requests (status, created_at);

CREATE TABLE report_exports (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id   integer REFERENCES admins(id) ON DELETE SET NULL,
  format     text NOT NULL CHECK (format IN ('xlsx', 'pdf')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Login / reset throttling. Lives in the database because serverless
-- functions (Vercel) do not share memory between requests.
CREATE TABLE rate_limits (
  k text PRIMARY KEY,
  n integer NOT NULL,
  t timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
--  Views used by the reports (counts are cast to int)
-- ---------------------------------------------------------------------
CREATE VIEW v_post_stats WITH (security_invoker = true) AS
SELECT p.id, p.type, p.title, p.created_at, u.id AS user_id, u.name AS author,
       (SELECT COUNT(*) FROM post_helpful h WHERE h.post_id = p.id)::int AS helpful_count,
       (SELECT COUNT(*) FROM comments c     WHERE c.post_id = p.id)::int AS comment_count
FROM posts p JOIN users u ON u.id = p.user_id;

CREATE VIEW v_farmer_stats WITH (security_invoker = true) AS
SELECT u.id, u.name, u.email, u.location, u.status, u.joined_at,
       (SELECT COUNT(*) FROM posts p    WHERE p.user_id = u.id)::int AS post_count,
       (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.id)::int AS comment_count,
       (SELECT COUNT(*) FROM post_helpful h JOIN posts p ON p.id = h.post_id WHERE p.user_id = u.id)::int AS helpful_received
FROM users u;

CREATE VIEW v_unanswered_questions WITH (security_invoker = true) AS
SELECT id, type, title, created_at, user_id, author, helpful_count, comment_count
FROM v_post_stats
WHERE type = 'question' AND comment_count = 0;

-- ---------------------------------------------------------------------
--  Lock the tables away from Supabase's public API.
--  Only your Express server (connecting with the database password) uses them.
-- ---------------------------------------------------------------------
ALTER TABLE admins          ENABLE ROW LEVEL SECURITY;
ALTER TABLE users           ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_photos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts           ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments        ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_helpful    ENABLE ROW LEVEL SECURITY;
ALTER TABLE info_articles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE info_points     ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_requests  ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_exports  ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits     ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

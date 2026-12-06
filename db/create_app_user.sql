-- =====================================================================
--  Least-privilege MySQL account for the website (do NOT run the site as root).
--  1. Change 'CHANGE_ME_STRONG_PASSWORD' below.
--  2. Run this in Workbench while connected as root.
--  3. Put the same user/password in your .env file.
-- =====================================================================
CREATE USER IF NOT EXISTS 'agriknow_app'@'127.0.0.1' IDENTIFIED BY 'Agriculture2026';
GRANT SELECT, INSERT, UPDATE, DELETE ON agriknow.* TO 'agriknow_app'@'127.0.0.1';
FLUSH PRIVILEGES;

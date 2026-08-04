-- Jalankan ini sekali di database MySQL kamu (phpMyAdmin di hPanel Hostinger,
-- atau `mysql -h ... -u ... -p nama_db < schema.sql`).

-- discord_id adalah identitas asli (stabil, dari akun Discord yang login) —
-- satu baris per discord_id, di-upsert (INSERT ... ON DUPLICATE KEY UPDATE)
-- supaya cuma menyimpan rekor pribadi tertinggi. Nullable karena boleh ada
-- baris lama/legacy yang belum terhubung ke akun Discord manapun.
-- name cuma label tampilan (username Discord saat submit), boleh berubah.
CREATE TABLE IF NOT EXISTS scores (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  discord_id VARCHAR(32)  NULL UNIQUE,
  name       VARCHAR(30)  NOT NULL,
  avatar     VARCHAR(255) NULL,
  stars      INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_scores_stars (stars DESC)
);

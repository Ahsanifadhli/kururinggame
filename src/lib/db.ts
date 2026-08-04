import mysql from 'mysql2/promise';
import { RowDataPacket } from 'mysql2';

// Single shared pool across requests. In dev, Next's module cache can be
// wiped on hot-reload, so stash the pool on globalThis to avoid leaking a
// fresh pool (and its connections) on every file change.
declare global {
  var _mysqlPool: mysql.Pool | undefined;
}

function createPool(): mysql.Pool {
  return mysql.createPool({
    host:     process.env.MYSQL_HOST,
    port:     Number(process.env.MYSQL_PORT ?? 3306),
    user:     process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    // Hostinger's remote MySQL (and most managed MySQL) expects TLS when
    // reached over the public internet; set MYSQL_SSL=false for a local/
    // same-host connection where the driver default (no TLS) is fine.
    ssl: process.env.MYSQL_SSL === 'false' ? undefined : { rejectUnauthorized: false },
    waitForConnections: true,
    connectionLimit:    5,
    queueLimit:         0,
  });
}

export const pool = globalThis._mysqlPool ?? (globalThis._mysqlPool = createPool());

export interface Score {
  id:         number;
  discord_id: string | null;
  name:       string;
  avatar:     string | null;
  stars:      number;
  created_at: string;
}

// Shared by the /api/scores route AND the leaderboard page's server
// component — the page must call this directly rather than fetch() its own
// API route, since a self-referential HTTP fetch during `next build`'s
// static generation has no live server to hit yet and silently freezes the
// page with empty data.
export async function getTopScores(limit = 10): Promise<Score[]> {
  const [rows] = await pool.query<(Score & RowDataPacket)[]>(
    'SELECT id, name, avatar, stars, created_at FROM scores ORDER BY stars DESC LIMIT ?',
    [limit]
  );
  return rows;
}

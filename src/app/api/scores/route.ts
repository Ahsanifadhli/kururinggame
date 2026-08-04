import { NextRequest, NextResponse } from 'next/server';
import { RowDataPacket } from 'mysql2';
import { pool, Score, getTopScores } from '@/lib/db';
import { auth } from '@/lib/auth';

// Connection-level failures (host unreachable, DNS, etc.) surface as an
// AggregateError with a blank top-level .message — the real reason is in
// .code (e.g. ECONNREFUSED / ENOTFOUND / ER_ACCESS_DENIED_ERROR).
function dbErrorMessage(err: unknown): string {
  const e = err as { message?: string; code?: string };
  return e.message || e.code || 'Unknown database error';
}

// GET /api/scores — ambil top 10 (dipakai client-side, mis. buat hitung rank di /play)
export async function GET() {
  try {
    return NextResponse.json(await getTopScores());
  } catch (err) {
    return NextResponse.json({ error: dbErrorMessage(err) }, { status: 500 });
  }
}

// POST /api/scores — submit skor baru. Identitas diambil dari sesi Discord
// yang login di server (bukan dari body request) supaya tidak bisa dipalsukan
// atas nama pemain lain.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.discordId) {
    return NextResponse.json({ error: 'Belum login' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (typeof body?.stars !== 'number') {
    return NextResponse.json({ error: 'stars wajib diisi' }, { status: 400 });
  }

  const discordId = session.user.discordId;
  const name      = (session.user.name ?? 'Player').slice(0, 30);
  const avatar    = session.user.image ?? null;
  const stars     = Math.max(0, Math.floor(body.stars));

  try {
    // One row per discord_id: only raise the stored score, never lower it,
    // and keep the display name/avatar fresh in case they changed either.
    const [existingRows] = await pool.query<(Pick<Score, 'stars'> & RowDataPacket)[]>(
      'SELECT stars FROM scores WHERE discord_id = ?',
      [discordId]
    );
    const existingBest = existingRows[0]?.stars ?? null;
    const isNewBest = existingBest === null || stars > existingBest;

    await pool.query(
      `INSERT INTO scores (discord_id, name, avatar, stars) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), avatar = VALUES(avatar), stars = GREATEST(stars, VALUES(stars))`,
      [discordId, name, avatar, stars]
    );

    const [rows] = await pool.query<(Score & RowDataPacket)[]>(
      'SELECT id, name, avatar, stars, created_at FROM scores WHERE discord_id = ?',
      [discordId]
    );
    return NextResponse.json({ ...rows[0], isNewBest }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: dbErrorMessage(err) }, { status: 500 });
  }
}

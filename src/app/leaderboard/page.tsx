import Link from 'next/link';
import styles from './page.module.css';
import { getTopScores } from '@/lib/db';

export const metadata = { title: 'Leaderboard — Kururing Game' };
export const revalidate = 60; // ISR: update tiap 60 detik

const MEDAL: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default async function LeaderboardPage() {
  const scores = await getTopScores().catch(() => []);
  const lastUpdate = new Date().toLocaleString('id-ID', {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta',
  });

  return (
    <>
      <nav className="nav">
        <Link href="/" className="nav-logo">KURURING</Link>
        <div className="nav-links">
          <Link href="/"     className="nav-link">Home</Link>
          <Link href="/play" className="nav-link">Play</Link>
        </div>
      </nav>

      <main className="section">
        <div className={styles.header}>
          <h1 className={styles.title}>
            🏆 <span className="text-gradient">Leaderboard</span>
          </h1>
          <p className="muted">Top 10 pemain terbaik Kururing Game</p>
          <p className={styles.updated}>Terakhir diperbarui: {lastUpdate}</p>
        </div>

        {scores.length === 0 ? (
          <div className={`card ${styles.empty}`}>
            <p style={{ fontSize: 48 }}>😴</p>
            <p style={{ fontSize: 18, fontWeight: 600 }}>Belum ada skor</p>
            <p className="muted">Jadilah yang pertama masuk leaderboard!</p>
            <Link href="/play" className="btn btn-primary" style={{ marginTop: 16 }}>
              ▶ Main Sekarang
            </Link>
          </div>
        ) : (
          <div className={`card ${styles.tableCard}`}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 60, textAlign: 'center' }}>No.</th>
                  <th>Nama</th>
                  <th style={{ textAlign: 'right' }}>Bintang ⭐</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((s, i) => (
                  <tr key={s.id} className={i < 3 ? styles.topRow : ''}>
                    <td className={styles.rank} style={{ textAlign: 'center' }}>
                      {MEDAL[i + 1] ?? <span className={styles.rankNum}>{i + 1}</span>}
                    </td>
                    <td className={styles.name}>
                      {i === 0 && <span className={styles.crown}>👑</span>}
                      {s.avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element -- tiny remote avatar, not worth the next/image remotePatterns setup
                        <img src={s.avatar} alt="" className={styles.avatar} referrerPolicy="no-referrer" />
                      ) : (
                        <span className={styles.avatarFallback}>{s.name.charAt(0).toUpperCase()}</span>
                      )}
                      {s.name}
                    </td>
                    <td className={styles.stars} style={{ textAlign: 'right' }}>
                      <span className={styles.starBadge}>{s.stars}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className={styles.cta}>
          <Link href="/play" className="btn btn-primary">▶ Main & Submit Skor</Link>
        </div>
      </main>

      <footer className="footer">
        <p className="muted">Kururing Game &copy; 2026 — Dibuat dengan 💜 menggunakan Next.js</p>
        <p className="muted footer-credit">
          Dibuat oleh{' '}
          <a href="https://github.com/Ahsanifadhli/" target="_blank" rel="noopener noreferrer">
            Ahsani Fadhli
          </a>
        </p>
      </footer>
    </>
  );
}

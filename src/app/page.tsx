import Link from 'next/link';
import styles from './page.module.css';

export const metadata = {
  title: 'Kururing Game — Kumpulkan Bintang!',
};

const features = [
  { icon: '⭐', title: '3 Bintang Aktif',    desc: 'Selalu ada 3 bintang yang bisa dikumpulkan secara bersamaan di arena.' },
  { icon: '🛡', title: 'Shield Power-Up',    desc: 'Aktifkan shield dan jadi kebal dari musuh selama 5 detik penuh.' },
  { icon: '❄', title: 'Freeze Power-Up',    desc: 'Bekukan musuh di tempat selama 3 detik — manfaatkan untuk ambil bintang!' },
  { icon: '⚡', title: 'Speed Power-Up',    desc: 'Bergerak 2× lebih cepat dan tinggalkan jejak afterimage yang keren.' },
  { icon: '❤️', title: '3 Nyawa',           desc: 'Kamu punya 3 kesempatan. Setiap kena musuh, animasi tabrakan muncul 5 detik.' },
  { icon: '🏆', title: 'Leaderboard Global', desc: 'Submit skor ke leaderboard server dan bersaing dengan pemain lain!' },
];

export default function HomePage() {
  return (
    <>
      <nav className="nav">
        <Link href="/" className="nav-logo">KURURING</Link>
        <div className="nav-links">
          <Link href="/play"        className="nav-link">Play</Link>
          <Link href="/leaderboard" className="nav-link">Leaderboard</Link>
        </div>
      </nav>

      {/* ── Hero ─────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroBg} aria-hidden />
        <div className={styles.heroContent}>
          <p className={`${styles.badge} fade-up`}>🎮 Browser Game</p>
          <h1 className={`${styles.title} fade-up anim-d1`}>
            <span className="text-gradient">KURURING</span> GAME
          </h1>
          <p className={`${styles.sub} fade-up anim-d2`}>
            Kumpulkan bintang, hindari musuh, aktifkan power-up!<br/>
            Daftarkan namamu di <strong>leaderboard global</strong>.
          </p>
          <div className={`${styles.heroActions} fade-up anim-d3`}>
            <Link href="/play" className="btn btn-primary btn-lg">
              ▶ Main Sekarang
            </Link>
            <Link href="/leaderboard" className="btn btn-outline btn-lg">
              🏆 Leaderboard
            </Link>
          </div>

          {/* Controls preview */}
          <div className={`${styles.controls} fade-up anim-d4`}>
            {[
              ['← ↑ ↓ →', 'Gerak'],
              ['WASD',     'Alternatif'],
              ['SPACE',    'Power-Up'],
              ['ESC',      'Menu'],
            ].map(([k, v]) => (
              <div key={k} className={styles.key}>
                <kbd>{k}</kbd>
                <span>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ─────────────────────────────────────── */}
      <section className={`section ${styles.featureSection}`}>
        <h2 className={`center ${styles.sectionTitle}`}>Fitur Game</h2>
        <div className={styles.grid}>
          {features.map((f, i) => (
            <div key={i} className={`card ${styles.featureCard} fade-up`}
                 style={{ animationDelay: `${i * 0.08}s` }}>
              <span className={styles.featureIcon}>{f.icon}</span>
              <h3 className={styles.featureTitle}>{f.title}</h3>
              <p className="muted">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────── */}
      <section className={`section center ${styles.cta}`}>
        <h2 className={styles.ctaTitle}>Siap Bermain?</h2>
        <p className="muted" style={{ marginBottom: 28 }}>
          Buktikan kemampuanmu dan masuk ke leaderboard!
        </p>
        <Link href="/play" className="btn btn-primary btn-lg">
          ▶ Mulai Game
        </Link>
      </section>

      <footer className="footer">
        <p className="muted">Kururing Game &copy; 2026 — Dibuat dengan 💜 menggunakan Next.js</p>
        <p className="muted footer-credit">
          Dibuat oleh{' '}
          <a href="https://github.com/Ahsanifadhli/" target="_blank" rel="noopener noreferrer">
            Ahsanifadhli
          </a>
        </p>
      </footer>
    </>
  );
}

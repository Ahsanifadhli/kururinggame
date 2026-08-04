'use client';

import { useState, useCallback, useEffect, useSyncExternalStore } from 'react';
import { useSession, signIn } from 'next-auth/react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import GameErrorBoundary from '@/components/GameErrorBoundary';
import styles from './page.module.css';

// Load GameCanvas hanya di client (butuh browser API). `loading` mengisi
// jeda saat chunk-nya masih diunduh — tanpa ini, kalau chunk telat/gagal
// dimuat halamannya cuma kosong tanpa indikasi apa pun.
const GameCanvas = dynamic(() => import('@/components/GameCanvas'), {
  ssr:     false,
  loading: () => (
    <div className={styles.canvasLoading}>
      <div className={styles.spinner} />
      <p>Memuat game…</p>
    </div>
  ),
});

// Skor "menunggu" dipakai untuk membawa hasil main terakhir melewati
// redirect OAuth Discord (halaman reload penuh, state React hilang) —
// begitu kembali dan sudah login, skor ini otomatis disubmit.
const PENDING_KEY = 'herta_pending_stars';

type AutoResult =
  | { status: 'submitting'; stars: number }
  | { status: 'done'; stars: number; isNewBest: boolean; bestStars: number; rank: number | null }
  | { status: 'error'; stars: number }
  | { status: 'needs-login'; stars: number };

// Kontrol game (WASD/panah) butuh keyboard fisik — HP/tablet tidak didukung.
function detectMobile(): boolean {
  const mobileUA = /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent);
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 500;
  return mobileUA || (hasTouch && smallScreen);
}

// No real external store to subscribe to — this value never changes after
// mount — but useSyncExternalStore is the React-blessed way to read a
// browser-only value without a server/client hydration mismatch.
const noopSubscribe = () => () => {};
const getServerSnapshot = () => false;

export default function PlayPage() {
  const { status: sessionStatus } = useSession();
  const [autoResult, setAutoResult] = useState<AutoResult | null>(null);
  const isMobile = useSyncExternalStore(noopSubscribe, detectMobile, getServerSnapshot);

  const submitScore = useCallback(async (stars: number) => {
    setAutoResult({ status: 'submitting', stars });
    try {
      const res = await fetch('/api/scores', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ stars }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();

      const lb  = await fetch('/api/scores').then(r => r.json());
      const idx = lb.findIndex((s: { id: number }) => s.id === data.id);

      setAutoResult({
        status:    'done',
        stars,
        isNewBest: data.isNewBest,
        bestStars: data.stars,
        rank:      idx === -1 ? null : idx + 1,
      });
    } catch {
      setAutoResult({ status: 'error', stars });
    }
  }, []);

  const handleGameOver = useCallback((stars: number) => {
    if (sessionStatus === 'authenticated') {
      submitScore(stars);
    } else {
      sessionStorage.setItem(PENDING_KEY, String(stars));
      setAutoResult({ status: 'needs-login', stars });
    }
  }, [sessionStatus, submitScore]);

  // Begitu login Discord selesai (redirect balik ke halaman ini), submit
  // skor yang sempat "ditahan" sebelum login tadi.
  useEffect(() => {
    if (sessionStatus !== 'authenticated') return;
    const pending = sessionStorage.getItem(PENDING_KEY);
    if (pending) {
      sessionStorage.removeItem(PENDING_KEY);
      // Reacting to an external event (OAuth redirect finishing) by kicking
      // off a network request is exactly what this effect is for — the
      // request's own state updates happen after an await, not
      // synchronously here.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      submitScore(Number(pending));
    }
  }, [sessionStatus, submitScore]);

  return (
    <>
      <nav className="nav">
        <Link href="/" className="nav-logo">KURURING</Link>
        <div className="nav-links">
          <Link href="/"            className="nav-link">Home</Link>
          <Link href="/leaderboard" className="nav-link">Leaderboard</Link>
        </div>
      </nav>

      <main className={styles.main}>
        {isMobile ? (
          <div className={styles.blockScreen}>
            <p className={styles.blockIcon}>🖥️🚫📱</p>
            <h1 className={styles.blockTitle}>Khusus Laptop / Komputer</h1>
            <p className={styles.blockText}>
              Kururing Game dikontrol pakai keyboard (panah / WASD / SPACE), jadi
              belum bisa dimainkan di HP atau tablet. Buka halaman ini di
              laptop atau komputer untuk mulai bermain.
            </p>
            <Link href="/" className="btn btn-outline">← Kembali ke Home</Link>
          </div>
        ) : (
          <div className={styles.canvasWrap}>
            <GameErrorBoundary>
              <GameCanvas onGameOver={handleGameOver} />
            </GameErrorBoundary>
          </div>
        )}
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

      {/* ── Toast game-over: login prompt, progress, atau hasil ── */}
      {autoResult && (
        <div className={styles.toast}>
          <button className={styles.toastClose} onClick={() => setAutoResult(null)} aria-label="Tutup">×</button>

          {autoResult.status === 'needs-login' && (
            <>
              <p className={styles.toastText}>
                Kamu dapat <strong style={{ color: '#fcd34d' }}>{autoResult.stars} ⭐</strong> — login
                Discord dulu buat simpan skormu ke leaderboard.
              </p>
              <div className={styles.toastActions}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => signIn('discord', { callbackUrl: '/play' })}
                >
                  Login dengan Discord
                </button>
              </div>
            </>
          )}

          {autoResult.status === 'submitting' && (
            <p className={styles.toastText}>Menyimpan skor…</p>
          )}

          {autoResult.status === 'done' && (
            <>
              {autoResult.isNewBest ? (
                <p className={styles.toastText}>
                  🏆 Rekor baru! <strong style={{ color: '#fcd34d' }}>{autoResult.stars} ⭐</strong>
                  {autoResult.rank && <> — peringkat <strong>#{autoResult.rank}</strong></>}
                </p>
              ) : (
                <p className={styles.toastText}>
                  Kamu dapat <strong>{autoResult.stars} ⭐</strong> — rekor pribadimu masih{' '}
                  <strong style={{ color: '#fcd34d' }}>{autoResult.bestStars} ⭐</strong>, coba lagi!
                </p>
              )}
              <div className={styles.toastActions}>
                <Link href="/leaderboard" className="btn btn-outline btn-sm">🏆 Leaderboard</Link>
              </div>
            </>
          )}

          {autoResult.status === 'error' && (
            <>
              <p className={styles.toastText}>Gagal menyimpan skor ke server.</p>
              <div className={styles.toastActions}>
                <button className="btn btn-primary btn-sm" onClick={() => submitScore(autoResult.stars)}>
                  Coba Lagi
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

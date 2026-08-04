'use client';

import { Component, ReactNode } from 'react';
import styles from '@/app/play/page.module.css';

interface Props { children: ReactNode }
interface State { hasError: boolean }

// Kalau chunk GameCanvas gagal dimuat (network hiccup, dsb.), React tanpa
// error boundary akan crash total dan halaman jadi kosong tanpa pesan apa
// pun — ini menangkapnya dan kasih tombol coba lagi.
export default class GameErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('GameCanvas gagal dimuat:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.canvasLoading}>
          <p>Gagal memuat game. Cek koneksi internetmu.</p>
          {/* next/dynamic caches a rejected import forever for the same
              component reference, so resetting local state alone would just
              hit the same rejection again — a full reload forces a fresh
              module fetch. */}
          <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
            Coba Lagi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

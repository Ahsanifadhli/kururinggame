'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { GameEngine, GameStats, POWERUP_ICONS, POWERUP_COLORS, POWERUP_DURATION } from '@/lib/game/engine';
import styles from './GameCanvas.module.css';

interface Props {
  onGameOver?: (stars: number) => void;
}

export default function GameCanvas({ onGameOver }: Props) {
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const engineRef  = useRef<GameEngine | null>(null);
  const [stats, setStats] = useState<GameStats | null>(null);
  const prevState  = useRef<string>('loading');

  // Init engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, (s) => setStats(s));
    engineRef.current = engine;
    engine.loadAssets().then(() => engine.start());

    return () => { engine.destroy(); engineRef.current = null; };
  }, []);

  // Game over callback
  useEffect(() => {
    if (!stats) return;
    if (prevState.current !== 'game_over' && stats.state === 'game_over') {
      onGameOver?.(stats.stars);
    }
    prevState.current = stats.state;
  }, [stats, onGameOver]);

  // Keyboard input
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Prevent page scroll for arrow keys / space
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      engineRef.current?.handleKeyDown(e.code);
    };
    const up = (e: KeyboardEvent) => engineRef.current?.handleKeyUp(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup',   up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startPlaying();
  }, []);

  return (
    <div className={styles.wrapper}>
      {/* Canvas — game world rendered here */}
      <canvas
        ref={canvasRef}
        width={1024}
        height={768}
        className={styles.canvas}
      />

      {/* HUD overlay — only shown during playing */}
      {stats?.state === 'playing' && (
        <div className={styles.hud}>
          {/* Lives */}
          <div className={styles.hudLeft}>
            {[0,1,2].map(i => (
              <span key={i} className={styles.heart} style={{ opacity: i < stats.lives ? 1 : 0.25 }}>❤️</span>
            ))}
          </div>

          {/* Stars - center */}
          <div className={styles.hudCenter}>
            <span className={styles.starCount}>⭐ {stats.stars}</span>
          </div>

          {/* Power-up slots + high score - right */}
          <div className={styles.hudRight}>
            <span className={styles.hiScore}>Best: {stats.highScore}</span>
            <div className={styles.slots}>
              {[0,1,2].map(i => {
                const pu = stats.powerupCharges[i];
                return (
                  <div key={i} className={styles.slot} style={{
                    borderColor: pu ? POWERUP_COLORS[pu] : 'rgba(255,255,255,0.15)',
                    background: pu ? `${POWERUP_COLORS[pu]}18` : 'rgba(255,255,255,0.04)',
                  }}>
                    {pu && <span style={{ color: POWERUP_COLORS[pu] }}>{POWERUP_ICONS[pu]}</span>}
                  </div>
                );
              })}
            </div>
            {stats.hasCharge && !stats.activePowerup && (
              <span className={styles.spaceHint}>SPACE: Aktifkan</span>
            )}
            {stats.activePowerup && (
              <div className={styles.puBar}>
                <div className={styles.puBarFill} style={{
                  width: `${(stats.powerupTimeLeft / stats.powerupDuration) * 100}%`,
                  background: POWERUP_COLORS[stats.activePowerup],
                }}/>
                <span className={styles.puLabel} style={{ color: POWERUP_COLORS[stats.activePowerup] }}>
                  {POWERUP_ICONS[stats.activePowerup]} {stats.powerupTimeLeft.toFixed(1)}s
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Notification overlay */}
      {stats?.notif && stats.state === 'playing' && (
        <div
          className={styles.notif}
          style={{ color: stats.notif.color, opacity: stats.notif.alpha }}
        >
          {stats.notif.text}
        </div>
      )}

      {/* Start button overlay (menu state) */}
      {stats?.state === 'menu' && (
        <div className={styles.menuOverlay}>
          <button className={styles.playBtn} onClick={handleStart}>
            ▶ MAIN SEKARANG
          </button>
        </div>
      )}

      {/* Game over overlay — name input handled by parent */}
      {stats?.state === 'game_over' && (
        <div className={styles.goOverlay}>
          <button className={styles.menuBtn} onClick={() => engineRef.current?.handleKeyDown('KeyM')}>
            ☰ Menu Utama
          </button>
          <button className={styles.playBtn} onClick={handleStart}>
            ↺ Main Lagi
          </button>
        </div>
      )}
    </div>
  );
}

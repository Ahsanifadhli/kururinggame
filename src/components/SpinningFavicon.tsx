'use client';

import { useEffect } from 'react';

const ICON_SRC   = '/favicon-herta.png';
const SIZE       = 48;
const DEG_PER_TICK = 10;
const TICK_MS       = 90; // ~11 updates/s — smooth enough for a tiny tab icon, cheap on CPU

// Browsers don't support animated favicons natively, so this repaints a
// rotated frame onto an offscreen canvas and swaps the <link rel="icon">
// href on an interval — the classic "spinning favicon" trick.
export default function SpinningFavicon() {
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width  = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }

    const img = new Image();
    img.src = ICON_SRC;

    let angle = 0;
    let timer: ReturnType<typeof setInterval> | null = null;

    const drawFrame = () => {
      angle = (angle + DEG_PER_TICK) % 360;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.translate(SIZE / 2, SIZE / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.drawImage(img, -SIZE / 2, -SIZE / 2, SIZE, SIZE);
      ctx.restore();
      link!.href = canvas.toDataURL('image/png');
    };

    const start = () => { if (!timer) timer = setInterval(drawFrame, TICK_MS); };
    const stop  = () => { if (timer) { clearInterval(timer); timer = null; } };

    img.onload = () => { if (!document.hidden) start(); };

    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return null;
}

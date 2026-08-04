import type { Metadata } from 'next';
import { Inter, Orbitron } from 'next/font/google';
import SpinningFavicon from '@/components/SpinningFavicon';
import AuthProvider from '@/components/AuthProvider';
import './globals.css';

const inter    = Inter({ subsets: ['latin'], variable: '--font-inter' });
const orbitron = Orbitron({ subsets: ['latin'], variable: '--font-orbitron', weight: ['400','700','900'] });

export const metadata: Metadata = {
  title:       'Kururing Game — Kumpulkan Bintang!',
  description: 'Kururing Game berbasis web. Kumpulkan bintang, hindari musuh, aktifkan power-up! Daftar di leaderboard.',
  keywords:    ['kururing game', 'web game', 'browser game', 'kumpulkan bintang'],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${inter.variable} ${orbitron.variable}`}>
      <body>
        <SpinningFavicon />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import { Bebas_Neue, DM_Sans } from 'next/font/google';
import Nav from '@/components/Nav';
import './globals.css';

const bebas = Bebas_Neue({ weight: '400', subsets: ['latin'], variable: '--font-bebas' });
const dm = DM_Sans({ subsets: ['latin'], variable: '--font-dm' });

export const metadata: Metadata = {
  title: { default: 'AniDojo', template: '%s · AniDojo' },
  description: 'Log every anime you watch, rate it, review it and keep lists. A diary for anime fans.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bebas.variable} ${dm.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <Nav />
        <main className="flex-1">{children}</main>
        <footer className="mt-20 border-t border-line px-6 py-8 text-center text-xs text-muted">
          AniDojo · anime data from <a className="underline hover:text-cream" href="https://anilist.co">AniList</a>
        </footer>
      </body>
    </html>
  );
}

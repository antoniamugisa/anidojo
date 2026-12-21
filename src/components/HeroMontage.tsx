import Image from 'next/image';
import { browse } from '@/lib/anilist';

const SLIDES = 6; // matches the 36s cycle and keyframes in globals.css
const SLIDE = 6; // seconds each banner leads

// This week's trending banners, crossfading with a slow zoom. Pure CSS; the
// animation stops for people who prefer reduced motion (see globals.css).
export default async function HeroMontage() {
  const { items } = await browse('trending', 1, 12);
  const banners = items.filter((a) => a.banner);
  if (!banners.length) return null;
  const slides = Array.from({ length: SLIDES }, (_, i) => banners[i % banners.length]);
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden bg-ink">
      {slides.map((a, i) => (
        <div
          key={i}
          className="montage-slide absolute inset-0"
          style={{ animationDelay: `${i * SLIDE}s` }}
        >
          <Image src={a.banner!} alt="" fill unoptimized priority={i === 0} sizes="100vw" className="object-cover" />
        </div>
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-ink/50 via-ink/25 to-ink" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-ink)_55%,transparent)_0%,transparent_45%)]" />
      {/* Titles ride above the gradients on the same timing as their banners. */}
      {slides.map((a, i) => (
        <p key={i} className="montage-slide absolute right-4 bottom-6 text-[11px] uppercase tracking-[0.14em] text-cream/80 sm:right-8" style={{ animationDelay: `${i * SLIDE}s` }}>
          {a.title}
        </p>
      ))}
    </div>
  );
}

// AniList already hosts every cover at 100, 230 and 460px wide, so posters pick
// the smallest of those that fills the slot instead of going through Vercel's
// image optimizer, whose free transformations a growing catalogue used up.
// Banners and the logo come in one size and are marked `unoptimized`.
const COVER = /^(https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/anime\/cover\/)(?:small|medium|large)\/(.+)$/;

export default function imageLoader({ src, width }: { src: string; width: number }) {
  const m = src.match(COVER);
  if (!m) return src;
  const size = width <= 100 ? 'small' : width <= 230 ? 'medium' : 'large';
  return `${m[1]}${size}/${m[2]}`;
}

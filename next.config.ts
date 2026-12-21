import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  turbopack: { root: __dirname },
  // No Vercel image optimization: see src/lib/image-loader.ts. The widths are
  // AniList's own cover sizes, so each srcset lists exactly those three files.
  images: { loader: 'custom', loaderFile: './src/lib/image-loader.ts', imageSizes: [100, 230], deviceSizes: [460] },
};

export default nextConfig;

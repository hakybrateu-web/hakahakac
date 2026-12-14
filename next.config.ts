import type { NextConfig } from "next";

// STATIC_EXPORT=1 is used by scripts/build-static.mjs to produce the `out/` folder for Cloudflare Pages.
const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" as const } : {}),
  images: { unoptimized: true }, // images are pre-optimized (WebP, responsive sizes) by scripts/optimize-images.mjs
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
};

export default nextConfig;

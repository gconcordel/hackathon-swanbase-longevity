import type { NextConfig } from "next";

const STATIC = process.env.NEXT_PUBLIC_STATIC === "1";

const nextConfig: NextConfig = {
  ...(STATIC && { output: "export", basePath: process.env.NEXT_PUBLIC_BASE_PATH, images: { unoptimized: true } }),
  cacheComponents: !STATIC,
  partialPrefetching: !STATIC,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

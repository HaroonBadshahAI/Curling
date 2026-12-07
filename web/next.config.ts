import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cueline is an interactive editor: pages are client-driven and every API
  // route reads per-project state from disk, so request-time rendering is the
  // right default. (Cache Components / partial prefetching are not used.)
  // Native module used to draw captions for the MP4 export.
  serverExternalPackages: ["@napi-rs/canvas"],
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
    ] }];
  },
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

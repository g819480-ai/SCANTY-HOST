import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // No next/image usage exists in this app (bot art and payment proofs
  // are plain <img> tags pointing at external hosts such as Cloudinary /
  // ibb.co / GitHub). Disable Vercel Image Optimization explicitly so
  // external images can never be routed through Vercel's optimizer
  // (transformations + global cache reads/writes) by accident.
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  serverExternalPackages: [
    "whatsmulti",
    "@whiskeysockets/baileys",
    "ws",
  ],
};

export default nextConfig;

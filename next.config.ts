import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",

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

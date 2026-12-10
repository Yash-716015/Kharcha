import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native module / large worker-based library: load them from node_modules at runtime.
  serverExternalPackages: ["better-sqlite3", "pdfjs-dist"],
};

export default nextConfig;

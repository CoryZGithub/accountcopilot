import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const nextConfig: NextConfig = {
  basePath,
  ...(basePath && { output: "export", images: { unoptimized: true } }),
  reactStrictMode: true,
  devIndicators: false,
};

export default nextConfig;

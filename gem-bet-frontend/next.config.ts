import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only enable static export for production builds
  // In development mode, allow dynamic routes without generateStaticParams
  ...(process.env.NODE_ENV === 'production' ? { output: 'export' } : {}),
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  reactStrictMode: true,
  // Note: headers() is not supported with static export
  // Headers will need to be configured at the hosting level
};

export default nextConfig;


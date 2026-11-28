/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ["images.unsplash.com"],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // Optimize for low-RAM build environments (e.g. Render 512MB free tier containers)
  experimental: {
    webpackBuildWorker: false,
    cpus: 1,
  },
  webpack: (config) => {
    config.parallelism = 1;
    return config;
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_BACKEND_API_URL;
    if (backendUrl) {
      const cleanUrl = backendUrl.replace(/\/+$/, "");
      return [
        {
          source: "/api/v1/:path*",
          destination: cleanUrl.endsWith("/api/v1") ? `${cleanUrl}/:path*` : `${cleanUrl}/api/v1/:path*`,
        },
      ];
    }
    return [];
  },
};

export default nextConfig;

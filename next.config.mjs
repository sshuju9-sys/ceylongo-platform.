/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // ESLint is not configured yet (planned for Phase 7); do not block builds on it.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;

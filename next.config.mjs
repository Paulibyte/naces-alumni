/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: '22mb' } },
  serverExternalPackages: ['pg', 'bcryptjs', 'sharp'],
  // The service worker must always be fresh, so updates reach installed apps quickly
  async headers() {
    return [{ source: '/sw.js', headers: [
      { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
      { key: 'Service-Worker-Allowed', value: '/' },
    ] }];
  },
};
export default nextConfig;

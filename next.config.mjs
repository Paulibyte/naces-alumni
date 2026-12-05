/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: '22mb' } },
  serverExternalPackages: ['pg', 'bcryptjs', 'sharp'],
};
export default nextConfig;

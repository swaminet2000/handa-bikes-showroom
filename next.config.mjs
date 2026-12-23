/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['firebase-admin', 'mongodb'],
  images: {
    unoptimized: true,
  },
};


export default nextConfig;

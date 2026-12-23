/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['firebase-admin', 'mongodb'],
  images: {
    unoptimized: true,
  },
};

// Test once again

export default nextConfig;

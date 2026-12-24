const createNextIntlPlugin = require('next-intl/plugin');

const withNextIntl = createNextIntlPlugin('./src/i18n/request.js');
/** @type {import('next').NextConfig} */
const storageOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL && new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['192.168.1.59'],

  outputFileTracingIncludes: {
    '/*': [
      './public/fonts/**/*',
      './certificados_plantillas/**/*',
    ],
  },

  async redirects() {
    return [
      {
        source: '/webmail',
        destination: 'https://dino.hostinglabs.net:2096/',
        permanent: false,
      },
    ];
  },

  images: {
    remotePatterns: [
      ...(storageOrigin
        ? [{ protocol: storageOrigin.protocol.slice(0, -1), hostname: storageOrigin.hostname, port: storageOrigin.port, pathname: '/storage/v1/object/public/**' }]
        : []),
      {
        protocol: 'https',
        hostname: 'images.pexels.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.pixabay.com',
      },
    ],
  },
};

module.exports = withNextIntl(nextConfig);
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The database library contains native code, so it must not be bundled.
  serverExternalPackages: ['@libsql/client', 'libsql'],
};

export default nextConfig;

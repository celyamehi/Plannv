/** @type {import('next').NextConfig} */
const nextConfig = {
  // Le build échoue en cas d'erreur TypeScript ou ESLint : aucun bug connu ne part en ligne
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'iwhxbwikjfyvzuasybvs.supabase.co' },
      { protocol: 'https', hostname: 'tnfnsgztpsuhymjxqifp.supabase.co' },
    ],
  },
  experimental: {
    // Améliorer la stabilité des rendus côté serveur
    optimizePackageImports: ['@supabase/auth-helpers-nextjs'],
  },
  // Configuration pour éviter les problèmes de boucle de redirection
  async redirects() {
    return []
  },
  // Configuration pour les en-têtes de sécurité
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
        ],
      },
    ]
  },
}

module.exports = nextConfig

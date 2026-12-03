import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  site: 'https://amberlydigital.com',
  // PERF_OPT: Added prefetch to speed up navigation. Remove the `prefetch` block if you don't want it.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },
  redirects: {
    '/services/custom-websites': '/services/saas-product-development',
    '/services/web-development': '/services/saas-product-development',
    '/services/ai-email-automation': '/services/ai-automation-integration',
    '/services/ai-image-gen': '/free-image-generation',
    '/services/ai-video-gen': '/free-video-generation',
    '/services/startup-mvp-development': '/services/mvp-development',
    '/tools': '/ai-studio',
    '/blog/how-tradies-win-more-google-maps-calls': '/blog',
    '/blog/hidden-cost-of-missed-calls': '/blog',
    '/blog/how-tradies-win-more-emergency-jobs': '/blog',
    '/blog/7-google-business-profile-mistakes-tradies-make': '/blog',
    '/blog/how-chatgpt-is-changing-local-search': '/blog',
    '/blog/how-homeowners-find-tradies-in-2026': '/blog',
    '/blog/5-checks-tradies-must-make': '/blog',
    '/blog/why-some-tradies-get-calls-while-others-get-clicks': '/blog',
    '/blog/how-to-generate-more-5-star-reviews': '/blog',
    '/blog/why-nearby-tradies-get-more-calls': '/blog',
  },
  output: 'server',
  adapter: cloudflare({
    imageService: 'compile'
  }),
  integrations: [
    react(),
  ],
  vite: {
    plugins: [
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  },
});

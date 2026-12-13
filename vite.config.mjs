import { defineConfig } from 'vite';

const reviewPort = process.env.CF_LOCAL_STOCK_REVIEW_PORT;
if (reviewPort && (!/^[1-9]\d{0,4}$/.test(reviewPort) || Number(reviewPort) > 65535)) {
  throw new Error('Invalid CF_LOCAL_STOCK_REVIEW_PORT');
}

export default defineConfig({
  base: './',
  server: {
    proxy: reviewPort && process.env.VITE_CABLEFLOW_AUTH_MODE === 'local'
      ? { '/api/master-stock/': 'http://127.0.0.1:' + reviewPort }
      : undefined,
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/reference-data/**',
      ],
    },
  },
});

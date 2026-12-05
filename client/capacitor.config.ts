import type { CapacitorConfig } from '@capacitor/cli';

const DEFAULT_PRODUCTION_URL = 'https://togetherly-production-8be23fe7.up.railway.app';
const liveServerUrl = (
  process.env.CAPACITOR_SERVER_URL ??
  process.env.VITE_API_BASE_URL ??
  DEFAULT_PRODUCTION_URL
).trim();

const config: CapacitorConfig = {
  appId: 'app.togetherly.couple',
  appName: 'TOGETHERLY',
  webDir: 'dist',
  backgroundColor: '#fff7fa',
  server: liveServerUrl
    ? {
        url: liveServerUrl,
        cleartext: true,
        allowNavigation: ['*'],
      }
    : {
        androidScheme: 'https',
        allowNavigation: ['*'],
      },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;

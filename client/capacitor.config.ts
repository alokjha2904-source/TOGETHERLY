import type { CapacitorConfig } from '@capacitor/cli';

const liveServerUrl = process.env.CAPACITOR_SERVER_URL || process.env.VITE_API_BASE_URL || '';

const config: CapacitorConfig = {
  appId: 'app.togetherly.couple',
  appName: 'TOGETHERLY',
  webDir: 'dist',
  backgroundColor: '#fff7fa',
  server: liveServerUrl
    ? {
        url: liveServerUrl,
        cleartext: liveServerUrl.startsWith('http://'),
      }
    : {
        androidScheme: 'https',
      },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;

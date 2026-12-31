import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ilmsafar.app',
  appName: 'Ilm Safar',
  webDir: 'dist',
  android: {
    backgroundColor: '#050816',
    allowMixedContent: false,
  },
};

export default config;

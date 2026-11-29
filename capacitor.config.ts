import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.daratech.telegram',
  appName: 'Telegram Web',
  webDir: 'dist',
  server: {
    url: 'https://tg-teal-xi.vercel.app',
    cleartext: false,
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    Keyboard: {
      resize: 'native',
      style: 'dark',
      resizeOnFullScreen: true,
      hideFormAccessoryBar: true,
    },
    StatusBar: {
      style: 'dark',
      overlaysWebView: true,
    },
  },
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    preferredContentMode: 'mobile',
    scheme: 'App',
  },
};

export default config;

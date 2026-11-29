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
      resize: 'body',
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
    contentInset: 'always',
    preferredContentMode: 'mobile',
    scheme: 'Telegram Web',
  },
};

export default config;

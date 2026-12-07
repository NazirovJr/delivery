const fs = require('fs')
const path = require('path')

// Ids and accounts are ours. Set EAS_PROJECT_ID after `eas init`,
// and put our own Firebase google-services.json next to this file.
const easProjectId = process.env.EAS_PROJECT_ID
const googleServicesFile = path.join(__dirname, 'google-services.json')

const config = {
  expo: {
    name: 'Dastras Офис',
    slug: 'dastras-office',
    description: 'Dastras office app: orders, dispatch, couriers and chats.',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './lib/assets/images/icon.png',
    assetBundlePatterns: ['**/*'],
    scheme: 'dastras-office',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    plugins: [
      'expo-router',
      [
        'expo-splash-screen',
        {
          backgroundColor: '#f5f7fc',
          image: './lib/assets/images/splashTransparent.png',
          imageWidth: 1,
          resizeMode: 'contain',
          dark: {
            backgroundColor: '#0a0f1f',
            image: './lib/assets/images/splashTransparent.png',
          },
        },
      ],
      'expo-asset',
      'expo-font',
      'expo-localization',
      'expo-secure-store',
      'expo-web-browser',
    ],
    platforms: ['ios', 'android'],
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'tj.dastras.office',
      infoPlist: {
        UIBackgroundModes: ['remote-notification'],
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      versionCode: 1,
      package: 'tj.dastras.office',
      adaptiveIcon: {
        foregroundImage: './lib/assets/images/appIcon.png',
        backgroundColor: '#ffffff',
      },
    },
    experiments: { typedRoutes: true },
  },
}

if (fs.existsSync(googleServicesFile)) {
  config.expo.android.googleServicesFile = './google-services.json'
}
if (process.env.EAS_OWNER) config.expo.owner = process.env.EAS_OWNER
config.expo.extra = { eas: easProjectId ? { projectId: easProjectId } : {} }

module.exports = config

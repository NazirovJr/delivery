const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID || process.env.GOOGLE_MAPS_API_KEY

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
      [
        'expo-image-picker',
        { photosPermission: 'The app accesses your photos to upload pictures of merchants and dishes.' },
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
      buildNumber: '1',
      infoPlist: {
        UIBackgroundModes: ['remote-notification'],
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      versionCode: 1,
      // The persisted Apollo cache (orders, customer phones and addresses) must not go into cloud/ADB backups.
      allowBackup: false,
      package: 'tj.dastras.office',
      // No feature records audio, draws over other apps or takes photos with the camera;
      // libraries and the Expo template add these to the merged manifest.
      blockedPermissions: [
        'android.permission.RECORD_AUDIO',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.CAMERA'
      ],
      config: { googleMaps: { ...(googleMapsApiKey ? { apiKey: googleMapsApiKey } : {}) } },
      adaptiveIcon: {
        foregroundImage: './lib/assets/images/adaptive-icon.png',
        monochromeImage: './lib/assets/images/adaptive-icon.png',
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
config.expo.extra = {
  eas: easProjectId ? { projectId: easProjectId } : {},
  ...require('../../packages/core/maps-config')(googleMapsApiKey)
}

module.exports = config

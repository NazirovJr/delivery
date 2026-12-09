const iosGoogleMapsApiKey =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_IOS ||
  process.env.IOS_GOOGLE_MAPS_API_KEY ||
  process.env.GOOGLE_MAPS_API_KEY
const androidGoogleMapsApiKey =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID ||
  process.env.ANDROID_GOOGLE_MAPS_API_KEY ||
  process.env.GOOGLE_MAPS_API_KEY

const fs = require('fs')
const path = require('path')

// Dastras: ids and accounts are ours. Set EAS_PROJECT_ID after `eas init`.
const easProjectId = process.env.EAS_PROJECT_ID
const googleServicesFile = path.join(__dirname, 'google-services.json')

module.exports = {
  expo: {
    name: 'Dastras Courier',
    description:
      'Dastras courier app: take delivery orders in Panjakent.',
    version: '1.0.0',
    slug: 'dastras-courier',
    orientation: 'portrait',
    icon: './lib/assets/images/icon.png',
    assetBundlePatterns: ['lib/assets/**/*'],
    scheme: 'dastras-courier',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    plugins: [
      'expo-router',
      [
        'expo-location',
        {
          locationAlwaysAndWhenInUsePermission:
            'Dastras Courier uses your precise location during active deliveries so customers and dispatchers can follow delivery progress even when the app is not in use.',
          isIosBackgroundLocationEnabled: true,
          isAndroidBackgroundLocationEnabled: true,
          isAndroidForegroundServiceEnabled: true
        }
      ],
      [
        'expo-splash-screen',
        {
          // Solid per-theme background, no visible logo. The plugin requires an
          // image to generate the native splashscreen_logo drawable, so we pass
          // a 1x1 transparent PNG — only the background color shows. The animated
          // pin / wordmark is drawn by the JS AnimatedSplash component, whose
          // first frame uses these same colors so the handoff shows no flash.
          backgroundColor: '#f4f8f5', // light
          image: './lib/assets/images/splashTransparent.png',
          imageWidth: 1,
          resizeMode: 'contain',
          dark: {
            backgroundColor: '#0b1225', // dark
            image: './lib/assets/images/splashTransparent.png'
          }
        }
      ],
      [
        'expo-build-properties',
        {
          android: {
            // Google Play requires new releases to target Android 16 (API 36).
            compileSdkVersion: 36,
            targetSdkVersion: 36,
            buildToolsVersion: '36.0.0'
          }
        }
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'The app accesses your photos for license, vehicle plate and profile image. Please allow these to continue using the app.'
        }
      ],
      'expo-font',
      'expo-secure-store',
      // new-order channel sound (packages/core/device/push.ts)
      ['expo-notifications', { sounds: ['./lib/assets/sound/beep3.mp3'] }]
    ],
    platforms: ['ios', 'android'],
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'tj.dastras.courier',
      buildNumber: '1',
      config: {
        ...(iosGoogleMapsApiKey ? { googleMapsApiKey: iosGoogleMapsApiKey } : {})
      },
      icon: './lib/assets/images/icon.png',
      infoPlist: {
        NSLocationWhenInUseUsageDescription:
          '$(PRODUCT_NAME) uses your precise location while you use the app to support pickup and delivery navigation.',
        NSLocationAlwaysAndWhenInUseUsageDescription:
          '$(PRODUCT_NAME) shares your precise location during active deliveries so customers and dispatchers can follow delivery progress even when the app is not in use.',
        UIBackgroundModes: ['location', 'fetch', 'remote-notification'],
        ITSAppUsesNonExemptEncryption: false
      }
    },
    android: {
      versionCode: 1,
      // The persisted Apollo cache (orders, customer phones and addresses) must not go into cloud/ADB backups.
      allowBackup: false,
      ...(fs.existsSync(googleServicesFile) ? { googleServicesFile: './google-services.json' } : {}),
      config: {
        googleMaps: {
          ...(androidGoogleMapsApiKey ? { apiKey: androidGoogleMapsApiKey } : {})
        }
      },
      package: 'tj.dastras.courier',
      // No feature records audio, draws over other apps or takes photos with the camera;
      // libraries and the Expo template add these to the merged manifest.
      blockedPermissions: [
        'android.permission.RECORD_AUDIO',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.CAMERA'
      ],
      icon: './lib/assets/images/appIcon.png',
      adaptiveIcon: {
        foregroundImage: './lib/assets/images/appIcon.png',
        backgroundColor: '#ffffff'
      }
    },
    ...(process.env.EAS_OWNER ? { owner: process.env.EAS_OWNER } : {}),
    extra: {
      eas: easProjectId ? { projectId: easProjectId } : {},
      ...require('../../packages/core/maps-config')(androidGoogleMapsApiKey)
    },
    experiments: {
      typedRoutes: true
    }
  }
}

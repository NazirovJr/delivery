const fs = require('fs')
const path = require('path')

// Dastras: ids and accounts are ours. Set EAS_PROJECT_ID after `eas init`,
// and put our own Firebase google-services.json next to this file.
const easProjectId = process.env.EAS_PROJECT_ID
const googleServicesFile = path.join(__dirname, 'google-services.json')

const config = {
  "expo": {
    "name": "Dastras Store",
    "slug": "dastras-store",
    "description": "Dastras store app: accept and prepare orders.",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./lib/assets/images/icon.png",
    "assetBundlePatterns": [
      "**/*"
    ],
    "scheme": "dastras-store",
    "userInterfaceStyle": "automatic",
    "newArchEnabled": true,
    "plugins": [
      "expo-router",
      [
        "expo-splash-screen",
        {
          "backgroundColor": "#f4f8f5",
          "image": "./lib/assets/images/splashTransparent.png",
          "imageWidth": 1,
          "resizeMode": "contain",
          "dark": {
            "backgroundColor": "#0b1225",
            "image": "./lib/assets/images/splashTransparent.png"
          }
        }
      ],
      [
        "expo-image-picker",
        {
          "photosPermission": "The app accesses your photos for license, vehicle plate and profile image. Please allow these to continue using the app."
        }
      ],
      "expo-asset",
      "expo-font",
      "expo-localization",
      "expo-secure-store",
      "expo-web-browser",
      "expo-audio",
      "expo-video",
      ["expo-notifications", { "sounds": ["./lib/assets/sound/beep3.mp3"] }]
    ],
    "platforms": [
      "ios",
      "android"
    ],
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "tj.dastras.store",
      "buildNumber": "1",
      "infoPlist": {
        "NSLocationWhenInUseUsageDescription": "$(PRODUCT_NAME) uses your location for features like finding orders nearby and tracking customer orders!",
        "UIBackgroundModes": [
          "audio",
          "remote-notification"
        ],
        "ITSAppUsesNonExemptEncryption": false,
        "UIRequiresFullScreen": true,
        "NSBluetoothAlwaysUsageDescription": "We use Bluetooth to connect to your thermal printer.",
        "NSBluetoothPeripheralUsageDescription": "We use Bluetooth to connect to your thermal printer."
      }
    },
    "android": {
      "versionCode": 1,
      // The persisted Apollo cache (orders, customer phones and addresses) must not go into cloud/ADB backups.
      "allowBackup": false,
      "permissions": [
        "BLUETOOTH",
        "BLUETOOTH_CONNECT",
        "BLUETOOTH_SCAN",
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION"
      ],
      "package": "tj.dastras.store",
      "blockedPermissions": [
        "android.permission.RECORD_AUDIO",
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.CAMERA"
      ],
      "adaptiveIcon": {
        "foregroundImage": "./lib/assets/images/appIcon.png",
        "backgroundColor": "#ffffff"
      }
    },
    "experiments": {
      "typedRoutes": true
    }
  }
}

if (fs.existsSync(googleServicesFile)) {
  config.expo.android.googleServicesFile = './google-services.json'
}
if (process.env.EAS_OWNER) config.expo.owner = process.env.EAS_OWNER
config.expo.extra = { eas: easProjectId ? { projectId: easProjectId } : {} }

module.exports = config

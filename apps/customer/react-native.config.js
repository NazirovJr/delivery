// otp-input pulls in the abandoned clipboard module, which does not compile on RN 0.81.
// The patched otp-input never calls it (clipboard polling is disabled), so skip linking.
module.exports = {
  dependencies: {
    '@react-native-community/clipboard': {
      platforms: { android: null, ios: null }
    }
  }
}

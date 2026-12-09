// Build-time Google Maps key check for app.config.js; returns the flag the app reads at runtime
// (see device/maps.ts). The public config drops android.config, so the key itself is not readable there.
let warned = false;

module.exports = function checkMapsKey(androidKey) {
  const profile = process.env.EAS_BUILD_PROFILE;
  if (!androidKey) {
    const msg =
      "Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID: without a Google Maps key the map is blank on Android " +
      "(EAS: `eas env:create --name EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID --environment preview --environment production`, see docs/release.md).";
    if (profile === "staging" || profile === "production") throw new Error(msg);
    if (!warned) {
      warned = true;
      process.stderr.write(`\n[maps] WARNING: ${msg}\n\n`);
    }
  }
  return { googleMapsAndroid: !!androidKey };
};

module.exports = function(api) {
  api.cache(true)
  const isProduction = process.env.NODE_ENV === 'production'
  return {
    presets: ['babel-preset-expo'],
    // The react-native-worklets plugin (Reanimated 4) is added by babel-preset-expo
    plugins: [
      isProduction && ['transform-remove-console', { exclude: ['error'] }]
    ].filter(Boolean)
  }
}

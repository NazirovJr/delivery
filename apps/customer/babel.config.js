module.exports = function(api) {
  api.cache(true)
  const isProduction = process.env.NODE_ENV === 'production'
  return {
    presets: ['babel-preset-expo'],
    // babel-preset-expo adds the worklets plugin itself (SDK 54)
    plugins: [
      isProduction && ['transform-remove-console', { exclude: ['error'] }]
    ].filter(Boolean)
  }
}

// Metro helper: the package is symlinked into the app, so watch its real folder
// and resolve react / react-native from the app, not from packages/.
module.exports = function withDastrasCore(config, appDir) {
  config.watchFolders = [...(config.watchFolders ?? []), __dirname];
  config.resolver.nodeModulesPaths = [...(config.resolver.nodeModulesPaths ?? []), require("path").join(appDir, "node_modules")];
  return config;
};

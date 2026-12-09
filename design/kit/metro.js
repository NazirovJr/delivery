// Metro helper: the kit is a symlinked local package, so watch its real folder
// and resolve react / react-native from the app, not from design/.
module.exports = function withDastrasKit(config, appDir) {
  config.watchFolders = [...(config.watchFolders ?? []), __dirname];
  config.resolver.nodeModulesPaths = [...(config.resolver.nodeModulesPaths ?? []), require("path").join(appDir, "node_modules")];
  return config;
};

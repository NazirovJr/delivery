/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

// eslint-disable-next-line no-undef
const config = getDefaultConfig(__dirname);

// config.resolver.disableHierarchicalLookup = true;

const withDastrasKit = require("@dastras/kit/metro");

module.exports = withNativeWind(withDastrasKit(config, __dirname), { input: "./global.css" });



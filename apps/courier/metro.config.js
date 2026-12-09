/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
// const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

// eslint-disable-next-line no-undef
// const config = getDefaultConfig(__dirname);
const config = getSentryExpoConfig(__dirname);

// config.resolver.disableHierarchicalLookup = true;

const withDastrasKit = require("@dastras/kit/metro");

const withDastrasCore = require("@dastras/core/metro");

module.exports = withNativeWind(withDastrasCore(withDastrasKit(config, __dirname), __dirname), { input: "./global.css" });

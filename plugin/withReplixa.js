'use strict';

const {
  createRunOncePlugin,
  withAppBuildGradle,
  withGradleProperties,
  withPodfile,
  withPodfileProperties,
  withXcodeProject,
} = require('expo/config-plugins');

const {
  IOS_DEPLOYMENT_TARGET,
  IOS_SDK_VERSION,
  KOTLIN_VERSION,
  addCompileSdk,
  addReplixaPod,
  atLeast,
  setKotlinVersion,
} = require('./transforms');
const pkg = require('../package.json');

/**
 * Options:
 * - `iosSdkVersion`: release tag of the Replixa iOS SDK podspec.
 * - `kotlinVersion`: Android Kotlin version, 2.4.0 or later.
 */
const withReplixa = (config, options = {}) => {
  const { iosSdkVersion = IOS_SDK_VERSION, kotlinVersion = KOTLIN_VERSION } =
    options || {};

  config = withPodfile(config, (mod) => {
    mod.modResults.contents = addReplixaPod(
      mod.modResults.contents,
      iosSdkVersion
    );
    return mod;
  });

  config = withPodfileProperties(config, (mod) => {
    // Only raise an explicit lower value: without one, Expo's own default
    // (16.4 in SDK 58) applies and must not be lowered.
    const current = mod.modResults['ios.deploymentTarget'];
    if (current) {
      mod.modResults['ios.deploymentTarget'] = atLeast(
        current,
        IOS_DEPLOYMENT_TARGET
      );
    }
    return mod;
  });

  config = withXcodeProject(config, (mod) => {
    const configurations = mod.modResults.pbxXCBuildConfigurationSection();
    for (const { buildSettings } of Object.values(configurations)) {
      const current = buildSettings?.IPHONEOS_DEPLOYMENT_TARGET;
      if (current) {
        buildSettings.IPHONEOS_DEPLOYMENT_TARGET = atLeast(
          String(current),
          IOS_DEPLOYMENT_TARGET
        );
      }
    }
    return mod;
  });

  config = withGradleProperties(config, (mod) => {
    mod.modResults = setKotlinVersion(mod.modResults, kotlinVersion);
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error(
        'react-native-replixa: only a Groovy app/build.gradle is supported'
      );
    }
    mod.modResults.contents = addCompileSdk(mod.modResults.contents);
    return mod;
  });

  return config;
};

module.exports = createRunOncePlugin(withReplixa, pkg.name, pkg.version);

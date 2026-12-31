'use strict';

// Pure functions behind the Expo config plugin.

const IOS_SDK_VERSION = '1.0.0';
const IOS_DEPLOYMENT_TARGET = '16.0';
const KOTLIN_VERSION = '2.5.0';
const MIN_KOTLIN_VERSION = '2.4.0';

const BEGIN = '// @generated begin react-native-replixa';
const END = '// @generated end react-native-replixa';

/** Compares dotted versions numerically. */
function compareVersions(a, b) {
  const left = String(a).split(/[.-]/).map(Number);
  const right = String(b).split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference !== 0) {
      return Math.sign(difference);
    }
  }
  return 0;
}

function atLeast(current, minimum) {
  return current && compareVersions(current, minimum) >= 0 ? current : minimum;
}

function podLine(version) {
  return (
    "pod 'Replixa', :podspec => " +
    `'https://raw.githubusercontent.com/replixaio/replixa-ios-sdk/${version}/Replixa.podspec'`
  );
}

function addReplixaPod(podfile, version = IOS_SDK_VERSION) {
  if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
    throw new Error(`react-native-replixa: invalid iosSdkVersion "${version}"`);
  }
  const block = new RegExp(
    `[ \\t]*# ${BEGIN.slice(3)}\\n[\\s\\S]*?# ${END.slice(3)}\\n`
  );
  const cleaned = podfile.replace(block, '');
  if (/^\s*pod\s+['"]Replixa['"]/m.test(cleaned)) {
    // The app declares the pod itself; leave its choice alone.
    return cleaned;
  }
  const anchor = /^([ \t]*)use_expo_modules!.*\n/m;
  const match = cleaned.match(anchor);
  if (!match) {
    throw new Error(
      'react-native-replixa: could not find "use_expo_modules!" in the Podfile. ' +
        `Add this line inside your app target yourself: ${podLine(version)}`
    );
  }
  const indent = match[1];
  return cleaned.replace(
    anchor,
    `${match[0]}${indent}# ${BEGIN.slice(3)}\n` +
      `${indent}${podLine(version)}\n` +
      `${indent}# ${END.slice(3)}\n`
  );
}

function setGradleProperty(properties, key, minimum) {
  const existing = properties.find(
    (item) => item.type === 'property' && item.key === key
  );
  if (existing) {
    existing.value = atLeast(existing.value, minimum);
  } else {
    properties.push({ type: 'property', key, value: minimum });
  }
  return properties;
}

function setKotlinVersion(properties, version = KOTLIN_VERSION) {
  if (compareVersions(version, MIN_KOTLIN_VERSION) < 0) {
    throw new Error(
      `react-native-replixa: kotlinVersion must be ${MIN_KOTLIN_VERSION} or later`
    );
  }
  return setGradleProperty(properties, 'android.kotlinVersion', version);
}

/** Compiles the app against API 37.2, which the Replixa SDK needs. */
function addCompileSdk(buildGradle) {
  if (buildGradle.includes(BEGIN)) {
    return buildGradle;
  }
  return (
    `${buildGradle.replace(/\n*$/, '\n')}\n${BEGIN}\n` +
    'android {\n' +
    '    compileSdk {\n' +
    '        version = release(37) {\n' +
    '            minorApiLevel = 2\n' +
    '        }\n' +
    '    }\n' +
    '}\n' +
    `${END}\n`
  );
}

module.exports = {
  IOS_SDK_VERSION,
  IOS_DEPLOYMENT_TARGET,
  KOTLIN_VERSION,
  compareVersions,
  atLeast,
  podLine,
  addReplixaPod,
  setKotlinVersion,
  addCompileSdk,
};

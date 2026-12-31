// Applies the README's "React Native CLI" native setup to a freshly generated
// app. Usage: node scripts/setup-cli-app.js <app directory>
'use strict';

const { readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const {
  IOS_DEPLOYMENT_TARGET,
  IOS_SDK_VERSION,
  KOTLIN_VERSION,
  addCompileSdk,
  podLine,
} = require('../plugin/transforms');

const app = process.argv[2];
if (!app) {
  throw new Error('usage: setup-cli-app.js <app directory>');
}

function edit(file, changes) {
  const path = join(app, file);
  let contents = readFileSync(path, 'utf8');
  for (const [pattern, replacement] of changes) {
    if (!contents.match(pattern)) {
      throw new Error(`${file}: did not find ${pattern}`);
    }
    contents = contents.replace(pattern, replacement);
  }
  writeFileSync(path, contents);
}

edit('ios/Podfile', [
  [/^platform :ios,.*$/m, `platform :ios, '${IOS_DEPLOYMENT_TARGET}'`],
  [
    /^([ \t]*)config = use_native_modules!.*$/m,
    (line, indent) => `${line}\n${indent}${podLine(IOS_SDK_VERSION)}`,
  ],
]);

const project = readdirSync(join(app, 'ios')).find((name) =>
  name.endsWith('.xcodeproj')
);
edit(`ios/${project}/project.pbxproj`, [
  [
    /IPHONEOS_DEPLOYMENT_TARGET = [\d.]+;/g,
    `IPHONEOS_DEPLOYMENT_TARGET = ${IOS_DEPLOYMENT_TARGET};`,
  ],
]);

edit('android/build.gradle', [
  [/kotlinVersion = "[^"]+"/, `kotlinVersion = "${KOTLIN_VERSION}"`],
  [
    /classpath\("org\.jetbrains\.kotlin:kotlin-gradle-plugin"\)/,
    'classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:$kotlinVersion")',
  ],
]);

const gradle = join(app, 'android/app/build.gradle');
writeFileSync(gradle, addCompileSdk(readFileSync(gradle, 'utf8')));

console.log(`Native setup applied to ${app}`);

const {
  addCompileSdk,
  addReplixaPod,
  atLeast,
  setKotlinVersion,
} = require('../transforms');
const withReplixa = require('../../app.plugin');

const PODFILE = `target 'App' do
  use_expo_modules!

  config = use_native_modules!(config_command)
end
`;
const BUILD_GRADLE = `android {
    compileSdk rootProject.ext.compileSdkVersion
}
`;
const count = (text, part) => text.split(part).length - 1;

/** Runs the handler that the plugin registered for one native file. */
async function runMod(config, platform, name, modResults) {
  const result = await config.mods[platform][name]({
    ...config,
    modResults,
    modRequest: { platform, modName: name, projectRoot: '/tmp/app' },
  });
  return result.modResults;
}

describe('transforms', () => {
  it('adds the pod once, and replaces it on a version change', () => {
    const once = addReplixaPod(PODFILE);
    expect(once).toContain('use_expo_modules!\n  # @generated begin');
    expect(once).toContain('replixa-ios-sdk/1.0.1/Replixa.podspec');
    expect(addReplixaPod(once)).toBe(once);
    const upgraded = addReplixaPod(once, '1.1.0');
    expect(count(upgraded, "pod 'Replixa'")).toBe(1);
    expect(upgraded).toContain('replixa-ios-sdk/1.1.0/');
  });

  it('keeps a pod line the app wrote itself', () => {
    const own = PODFILE.replace(
      'end\n',
      "  pod 'Replixa', :path => '..'\nend\n"
    );
    expect(addReplixaPod(own)).toBe(own);
  });

  it('explains what to add when the Podfile is unfamiliar', () => {
    expect(() => addReplixaPod("target 'App' do\nend\n")).toThrow(
      /pod 'Replixa'/
    );
    expect(() => addReplixaPod(PODFILE, "1.0.0'; system('x')")).toThrow(
      /invalid iosSdkVersion/
    );
  });

  it('raises versions but never lowers them', () => {
    expect(atLeast(undefined, '16.0')).toBe('16.0');
    expect(atLeast('15.1', '16.0')).toBe('16.0');
    expect(atLeast('16.4', '16.0')).toBe('16.4');
    const kotlin = [
      { type: 'property', key: 'android.kotlinVersion', value: '2.2.0' },
    ];
    expect(setKotlinVersion(kotlin)[0].value).toBe('2.5.0');
    expect(() => setKotlinVersion([], '2.3.21')).toThrow(/2\.4\.0/);
  });

  it('appends compileSdk 37.2 once', () => {
    const once = addCompileSdk(BUILD_GRADLE);
    expect(once).toContain('minorApiLevel = 2');
    expect(addCompileSdk(once)).toBe(once);
  });
});

describe('config plugin', () => {
  const apply = (options) => withReplixa({ name: 'app', slug: 'app' }, options);

  it('edits the Podfile and Gradle files through Expo mods', async () => {
    const config = apply();

    const podfile = await runMod(config, 'ios', 'podfile', {
      contents: PODFILE,
    });
    expect(podfile.contents).toContain("pod 'Replixa'");

    const unset = await runMod(config, 'ios', 'podfileProperties', {});
    expect(unset).toEqual({});
    const low = await runMod(config, 'ios', 'podfileProperties', {
      'ios.deploymentTarget': '15.1',
    });
    expect(low['ios.deploymentTarget']).toBe('16.0');

    const properties = await runMod(config, 'android', 'gradleProperties', []);
    expect(properties).toEqual([
      { type: 'property', key: 'android.kotlinVersion', value: '2.5.0' },
    ]);

    const gradle = await runMod(config, 'android', 'appBuildGradle', {
      language: 'groovy',
      contents: BUILD_GRADLE,
    });
    expect(gradle.contents).toContain('release(37)');
  });

  it('raises the Xcode deployment target', async () => {
    const section = {
      A: { buildSettings: { IPHONEOS_DEPLOYMENT_TARGET: '15.1' } },
      B: { buildSettings: {} },
      A_comment: 'Debug',
    };
    const project = await runMod(apply(), 'ios', 'xcodeproj', {
      pbxXCBuildConfigurationSection: () => section,
    });
    expect(
      project.pbxXCBuildConfigurationSection().A.buildSettings
        .IPHONEOS_DEPLOYMENT_TARGET
    ).toBe('16.0');
    expect(section.B.buildSettings).toEqual({});
  });

  it('refuses a Kotlin build script', async () => {
    await expect(
      runMod(apply(), 'android', 'appBuildGradle', {
        language: 'kt',
        contents: '',
      })
    ).rejects.toThrow(/Groovy/);
  });
});

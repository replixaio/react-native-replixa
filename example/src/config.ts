// Your workspace's public widget key. It is not a secret. Expo reads the
// environment variable; the build script writes the key for the CLI app.
// Declared here because the app has no Node types.
declare const process: { env: Record<string, string | undefined> };

export const WEBSITE_ID: string =
  process.env.EXPO_PUBLIC_REPLIXA_WEBSITE_ID || 'YOUR_WIDGET_KEY';

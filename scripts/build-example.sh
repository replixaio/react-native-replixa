#!/usr/bin/env bash
# Builds and runs an example app on your Mac. Works with macOS's bash 3.2.
#
#   scripts/build-example.sh cli  ios|android   plain React Native 0.89
#   scripts/build-example.sh expo ios|android   Expo SDK 58 development build
#
# REPLIXA_WEBSITE_ID=wk_... puts your widget key in the example. Add the app ID
# io.replixa.rnexample to your workspace's mobile apps first.
# Expo SDK 58 needs Xcode 26.4 or later for iOS; the CLI app builds with 26.3.
set -euo pipefail

kind="${1:-}"
platform="${2:-}"
case "$kind:$platform" in
  cli:ios | cli:android | expo:ios | expo:android) ;;
  *)
    echo "usage: $0 cli|expo ios|android" >&2
    exit 1
    ;;
esac

root="$(cd "$(dirname "$0")/.." && pwd)"
package_version="$(node -p "require('$root/package.json').version")"
tarball="$root/react-native-replixa-$package_version.tgz"

set_key() {
  if [ -n "${REPLIXA_WEBSITE_ID:-}" ]; then
    KEY="$REPLIXA_WEBSITE_ID" node -e '
      const fs = require("fs");
      const file = process.argv[1];
      const key = JSON.stringify(process.env.KEY);
      fs.writeFileSync(file, fs.readFileSync(file, "utf8").split("\x27YOUR_WIDGET_KEY\x27").join(key));
    ' "$1"
  fi
}

cd "$root"
npm ci
npm pack

if [ "$kind" = expo ]; then
  cd "$root/example"
  export EXPO_PUBLIC_REPLIXA_WEBSITE_ID="${REPLIXA_WEBSITE_ID:-}"
  npm install
  npm install --no-save "$tarball"
  npx expo prebuild --clean --platform "$platform"
  npx expo "run:$platform"
else
  app="$root/example-cli/ReplixaCliExample"
  if [ ! -d "$app" ]; then
    mkdir -p "$root/example-cli"
    (cd "$root/example-cli" &&
      npx @react-native-community/cli@latest init ReplixaCliExample \
        --version 0.89.1 --package-name io.replixa.rnexample --skip-install)
    (cd "$app" && npm install)
    node "$root/scripts/setup-cli-app.js" "$app"
  fi
  mkdir -p "$app/src"
  cp "$root/example/src/"* "$app/src/"
  set_key "$app/src/config.ts"
  printf "export { default } from './src/App';\n" >"$app/App.tsx"
  cd "$app"
  npm install "$tarball"
  if [ "$platform" = ios ]; then
    bundle install
    (cd ios && bundle exec pod install)
  fi
  npx react-native "run-$platform"
fi

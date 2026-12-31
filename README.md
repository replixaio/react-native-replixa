# react-native-replixa

<p align="center">
  <img src="docs/banner.webp" width="100%" alt="Replixa for React Native: one inbox for every conversation">
</p>

[Replixa](https://replixa.io) in-app customer chat for React Native and Expo.

This is a thin wrapper: the chat screens are the native Replixa SDKs for
[iOS](https://github.com/replixaio/replixa-ios-sdk) and
[Android](https://github.com/replixaio/replixa-android-sdk). Colours, texts and
team photos come from your widget settings in the Replixa dashboard.

<p align="center">
  <img src="docs/demo.webp" width="320" alt="Replixa chat: welcome, typing, conversation and attachments">
</p>

## Requirements

| | Minimum |
| --- | --- |
| React Native | 0.88, New Architecture |
| Expo (optional) | SDK 58, development build. **Expo Go is not supported** |
| iOS | 16.0, built with Xcode 26 or later (Expo SDK 58 itself needs 26.4) |
| Android | `minSdk` 24, `compileSdk` 37.2, Kotlin 2.4 (2.5.0 recommended), JDK 17 |

You also need a Replixa workspace, its widget key (`wk_...`), and your bundle ID
and application ID in the workspace's list of mobile apps.

## Install with Expo

```sh
npx expo install react-native-replixa
```

Add the config plugin to `app.json`, then build a development build:

```json
{
  "expo": {
    "plugins": ["react-native-replixa"]
  }
}
```

```sh
npx expo prebuild --clean
npx expo run:ios      # or: npx expo run:android
```

The plugin:

- adds the `pod 'Replixa'` line to the Podfile, and raises an iOS deployment
  target below 16.0;
- sets `android.kotlinVersion=2.5.0` in `gradle.properties`;
- sets `compileSdk` 37.2 in `android/app/build.gradle`.

Plugin options, both optional:

```json
["react-native-replixa", { "iosSdkVersion": "1.0.1", "kotlinVersion": "2.5.0" }]
```

## Install with React Native CLI

```sh
npm install react-native-replixa
```

### iOS setup

In `ios/Podfile`, set the platform and tell CocoaPods where the native SDK is:

```ruby
platform :ios, '16.0'

target 'YourApp' do
  config = use_native_modules!
  pod 'Replixa', :podspec => 'https://raw.githubusercontent.com/replixaio/replixa-ios-sdk/1.0.1/Replixa.podspec'
  # ...
end
```

Set the app target's **iOS Deployment Target** to 16.0 in Xcode, then:

```sh
cd ios && bundle exec pod install
```

The extra line is needed because the CocoaPods trunk is read-only, so the SDK is
not published there, and a library's podspec cannot name a download location
for its own dependency. Without the line, `pod install` fails with "Unable to
find a specification for `Replixa`". To upgrade the native SDK, change the
version in the URL.

### Android setup

In `android/build.gradle`, raise Kotlin and make sure the Gradle plugin really
uses that version:

```groovy
buildscript {
    ext {
        kotlinVersion = "2.5.0"
    }
    dependencies {
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:$kotlinVersion")
    }
}
```

In `android/app/build.gradle`, compile against API 37.2:

```groovy
android {
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }
}
```

Install the platform `platforms;android-37.2` with the SDK Manager and build
with JDK 17 or later. `minSdk` and `targetSdk` do not change.

The library adds `com.squareup.okhttp3:okhttp-urlconnection:5.5.1` to your app:
the SDK uses OkHttp 5, and the OkHttp 4 cookie jar that React Native 0.88
declares does not run on it.

## Widget key and app IDs

The SDK needs your widget key, and your workspace must allow your app.

### 1. Get your widget key

1. Sign in to the [Replixa dashboard](https://dashboard.replixa.io).
2. Open **Settings › Website**, then **Install guide**.
3. Copy the value after **Your widget key**. It starts with `wk_`.

The key is public: it is safe to ship in your app. It is the same key that your
website's install code uses.

### 2. Register your app

1. Open **Settings › Website › Mobile apps** and select **Add app**.
2. For iOS, choose **iOS** and enter the **Bundle ID** (`ios.bundleIdentifier` in `app.json`, or Xcode: target › General › Identity).
3. For Android, choose **Android** and enter the **Application ID** (`android.package` in `app.json`, or `applicationId` in `android/app/build.gradle`).
4. Select **Save changes**.

Add one entry per platform: the two IDs can differ. An app that is not listed
cannot connect.

### 3. Use the key

Pass it to `configure` once, when your app starts:

```ts
await Replixa.configure('wk_xxxxxxxxxxxxxxxx');
```

With Expo you can keep it in `.env` instead of the source code:

```sh
EXPO_PUBLIC_REPLIXA_WEBSITE_ID=wk_xxxxxxxxxxxxxxxx
```

```ts
await Replixa.configure(process.env.EXPO_PUBLIC_REPLIXA_WEBSITE_ID!);
```

## Usage

```ts
import { Replixa } from 'react-native-replixa';

// Once, when your app starts. Listeners go first: events are not replayed.
const events = Replixa.addEventListener((event) => {
  if (event.type === 'messageReceived') {
    console.log(event.message.senderName, event.message.text);
  }
});
await Replixa.configure('YOUR_WIDGET_KEY', { colorScheme: 'system' });

// From your own button. The SDK draws no floating button.
await Replixa.openChat({ presentation: 'sheet' });

// Unread badge.
const unread = Replixa.addUnreadCountListener(setBadge);

// Later
unread.remove();
events.remove();
```

### Identifying users

The signature must be computed **on your server**. Never put the workspace's
identity secret in the app: anyone can extract it and pose as any customer.

```js
// Server (Node.js)
import { createHmac } from 'node:crypto';

function replixaSignature(secret, userId, email) {
  const signatureTs = Math.floor(Date.now() / 1000);
  const payload = `v1\n${userId ?? ''}\n${email.trim().toLowerCase()}\n${signatureTs}`;
  const signature = createHmac('sha256', secret).update(payload).digest('hex');
  return { signature, signatureTs };
}
```

```ts
// App
const result = await Replixa.identify({
  userId: user.id,
  email: user.email,
  name: user.name,
  signature: user.replixaSignature,
  signatureTs: user.replixaSignedAt, // seconds, not milliseconds
});
if (!result.verified) {
  // Stored as unverified.
}

// On sign out
await Replixa.reset();
```

The signature is accepted from 24 hours before to 5 minutes after the server's
clock.

## API

All functions are also named exports.

| Function | Description |
| --- | --- |
| `configure(websiteId, options?)` | Call once before anything else. |
| `openChat({ presentation? })` | `fullScreen` (default), `sheet` or `push`. Does nothing if the chat is open. |
| `closeChat()` | Closes the chat, however it was opened. |
| `identify(user)` | Resolves to `{ verified, ignoredFields? }`. `ignoredFields` is iOS only. |
| `setCustomData(data)` | Strings, numbers and booleans, merged with earlier calls. |
| `reset()` | Forgets the visitor. Call on sign out. |
| `getUnreadCount()` | Messages that arrived while the chat was not on screen. |
| `addUnreadCountListener(fn)` | Current count, then changes. Returns `{ remove() }`. |
| `addEventListener(fn)` | See below. Returns `{ remove() }`. |

### Options of `configure`

| Option | Default |
| --- | --- |
| `apiUrl` | `https://api.replixa.io/v1`. HTTPS only |
| `colorScheme` | `workspace`; or `system`, `light`, `dark` |
| `locale` | device language |
| `logLevel` | iOS `warning`, Android `error`. Android treats `warning` as `error` |
| `welcomeMessage` | none; used only when your workspace has no welcome message |

On Android, calling `configure` again with the same widget key may not apply new
options until the app restarts.

### Presentations

The chat is presented natively, above your React Native UI. It is **not** a
React Navigation (or Expo Router) route: it does not appear in navigation state,
and `navigation.goBack()` does not close it. Use `closeChat()`.

| | iOS | Android |
| --- | --- | --- |
| `fullScreen` | The SDK's own presentation | The SDK's own activity; Back closes it |
| `sheet` | System page sheet; swipe down to close | Bottom sheet; swipe down on the handle, tap above it, or Back |
| `push` | Slides from the trailing side; swipe from the leading edge to go back | Slides from the trailing side; system Back gesture or button |

`push` follows `I18nManager.isRTL`. In every mode the header button is the SDK's
own **close** button: the native SDKs offer no way to replace it with a back
arrow.

### Events

`ready`, `chatOpened`, `chatClosed`, `messageReceived` (`message`),
`unreadChanged` (`count`), `error` (`error`).

### Errors

Rejected calls throw `ReplixaError` with `code`, `message` and `details`
(`status`, `apiCode`, `requestId`, `reason` when known).

| `code` | Meaning |
| --- | --- |
| `NOT_LINKED` | The native code is not in the app: rebuild; not Expo Go |
| `NOT_CONFIGURED` | Call `configure` first |
| `INVALID_WEBSITE_ID`, `INVALID_API_URL`, `INVALID_ARGUMENT` | Check the value you passed |
| `NETWORK` | No connection |
| `SERVER` | The API refused; see `details.apiCode` |
| `VERIFICATION_REQUIRED` | The automatic bot check failed; try again later |
| `MESSAGE_FAILED`, `SESSION_ENDED` | Sent in `error` events |
| `PRESENTATION_FAILED` | iOS: no screen to present from |
| `UNKNOWN` | Anything else |

## Not included

No embedded chat view component, and no push notifications (the native SDKs 1.0
have none).

## Privacy

The native SDKs send chat data to Replixa. Declare it in your privacy notice and
store forms; see the privacy guides of the
[iOS](https://github.com/replixaio/replixa-ios-sdk/blob/main/docs/guides/privacy-and-data.md)
and
[Android](https://github.com/replixaio/replixa-android-sdk/blob/main/docs/guides/privacy-and-data.md)
SDKs.

## Developing this library

```sh
npm ci
npm test && npm run typecheck && npm run lint
npm pack --dry-run
```

To run the example on a Mac, first add the app ID `io.replixa.rnexample` to your
workspace's mobile apps, for both iOS and Android (see
[Widget key and app IDs](#widget-key-and-app-ids)):

```sh
export REPLIXA_WEBSITE_ID=wk_...
scripts/build-example.sh cli ios        # or: cli android
scripts/build-example.sh expo android   # or: expo ios (Xcode 26.4+)
```

## License

The wrapper is [MIT](LICENSE) licensed. The native SDKs are under the Replixa SDK License.

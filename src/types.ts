export type ReplixaColorScheme = 'workspace' | 'system' | 'light' | 'dark';

export type ReplixaLogLevel = 'none' | 'error' | 'warning' | 'info' | 'debug';

export type ReplixaPresentation = 'fullScreen' | 'sheet' | 'push';

export interface ReplixaOptions {
  /** Replixa API base URL, HTTPS, including `/v1`. Leave it out normally. */
  apiUrl?: string;
  /** Default: `workspace` (the colour mode of your widget settings). */
  colorScheme?: ReplixaColorScheme;
  /** BCP 47 tag such as `en` or `ar`. Default: the device language. */
  locale?: string;
  /**
   * Default: the native SDK's own (`warning` on iOS, `error` on Android).
   * Android has no `warning` level and treats it as `error`.
   */
  logLevel?: ReplixaLogLevel;
  /** Used only when your workspace has no welcome message of its own. */
  welcomeMessage?: string;
}

export interface OpenChatOptions {
  /** Default: `fullScreen`. */
  presentation?: ReplixaPresentation;
}

export interface ReplixaUser {
  userId?: string;
  email?: string;
  name?: string;
  phone?: string;
  avatarUrl?: string;
  /** HMAC-SHA256 computed by YOUR SERVER. Never ship the identity secret. */
  signature?: string;
  /** Unix time in SECONDS at which your server signed. */
  signatureTs?: number;
}

export interface IdentifyResult {
  /** True only when the server accepted the signature. */
  verified: boolean;
  /**
   * iOS only: names of the fields that were invalid and therefore not sent.
   * The Android SDK drops invalid fields without reporting them.
   */
  ignoredFields?: string[];
}

export type ReplixaCustomData = Record<string, string | number | boolean>;

export interface ReplixaMessagePreview {
  senderName?: string;
  text: string;
  hasAttachments: boolean;
  /** ISO 8601. */
  createdAt: string;
}

export interface ReplixaSubscription {
  remove(): void;
}

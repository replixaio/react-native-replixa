import { I18nManager } from 'react-native';

import NativeReplixa, { type Spec } from './NativeReplixa';
import { ReplixaError, toReplixaError } from './errors';
import { parseEvent, type ReplixaEvent } from './events';
import type {
  IdentifyResult,
  OpenChatOptions,
  ReplixaCustomData,
  ReplixaOptions,
  ReplixaSubscription,
  ReplixaUser,
} from './types';

export { ReplixaError } from './errors';
export type { ReplixaErrorCode, ReplixaErrorDetails } from './errors';
export type { ReplixaEvent } from './events';
export type * from './types';

const COLOR_SCHEMES = ['workspace', 'system', 'light', 'dark'];
const LOG_LEVELS = ['none', 'error', 'warning', 'info', 'debug'];
const PRESENTATIONS = ['fullScreen', 'sheet', 'push'];

function native(): Spec {
  if (!NativeReplixa) {
    throw new ReplixaError(
      'NOT_LINKED',
      'react-native-replixa is not part of this app binary. Rebuild the app. ' +
        'Expo Go is not supported: use a development build.'
    );
  }
  return NativeReplixa;
}

async function call<T>(run: (module: Spec) => Promise<T>): Promise<T> {
  try {
    return await run(native());
  } catch (error) {
    throw toReplixaError(error);
  }
}

function invalid(message: string): never {
  throw new ReplixaError('INVALID_ARGUMENT', message);
}

function optionalString(
  source: object,
  key: string
): Record<string, string> | undefined {
  const value = (source as Record<string, unknown>)[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    invalid(`${key} must be a string`);
  }
  return { [key]: value };
}

function oneOf(value: unknown, allowed: string[], name: string): void {
  if (value !== undefined && !allowed.includes(value as string)) {
    invalid(`${name} must be one of: ${allowed.join(', ')}`);
  }
}

/** Call once, as early as possible, before every other function. */
export async function configure(
  websiteId: string,
  options: ReplixaOptions = {}
): Promise<void> {
  if (typeof websiteId !== 'string') {
    throw new ReplixaError('INVALID_WEBSITE_ID', 'websiteId must be a string');
  }
  oneOf(options.colorScheme, COLOR_SCHEMES, 'colorScheme');
  oneOf(options.logLevel, LOG_LEVELS, 'logLevel');
  const payload = {
    ...optionalString(options, 'apiUrl'),
    ...optionalString(options, 'colorScheme'),
    ...optionalString(options, 'locale'),
    ...optionalString(options, 'logLevel'),
    ...optionalString(options, 'welcomeMessage'),
  };
  return call((module) => module.configure(websiteId, payload));
}

/**
 * Shows the chat natively, above the React Native UI. It is not a React
 * Navigation route. Does nothing when the chat is already open.
 */
export async function openChat(options: OpenChatOptions = {}): Promise<void> {
  const presentation = options.presentation ?? 'fullScreen';
  oneOf(presentation, PRESENTATIONS, 'presentation');
  return call((module) => module.openChat(presentation, I18nManager.isRTL));
}

export async function closeChat(): Promise<void> {
  return call((module) => module.closeChat());
}

/** Links the chat to your signed-in user. */
export async function identify(user: ReplixaUser): Promise<IdentifyResult> {
  const { signatureTs } = user;
  // The signature covers this exact number, so it is never rounded here.
  if (signatureTs !== undefined && !Number.isSafeInteger(signatureTs)) {
    invalid('signatureTs must be an integer number of seconds');
  }
  const payload = {
    ...optionalString(user, 'userId'),
    ...optionalString(user, 'email'),
    ...optionalString(user, 'name'),
    ...optionalString(user, 'phone'),
    ...optionalString(user, 'avatarUrl'),
    ...optionalString(user, 'signature'),
    ...(signatureTs === undefined ? undefined : { signatureTs }),
  };
  return call(
    async (module) => (await module.identify(payload)) as IdentifyResult
  );
}

/** Merged with earlier calls. Other value types are dropped. */
export async function setCustomData(data: ReplixaCustomData): Promise<void> {
  const payload = Object.fromEntries(
    Object.entries(data).filter(
      ([, value]) =>
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        Number.isFinite(value)
    )
  );
  return call((module) => module.setCustomData(payload));
}

/** Call when your user signs out. */
export async function reset(): Promise<void> {
  return call((module) => module.reset());
}

export async function getUnreadCount(): Promise<number> {
  return call((module) => module.getUnreadCount());
}

/**
 * Listens to SDK events. Past events are not replayed, so subscribe before
 * `configure` to receive `ready`.
 */
export function addEventListener(
  listener: (event: ReplixaEvent) => void
): ReplixaSubscription {
  return native().onEvent((raw) => {
    const event = parseEvent(raw);
    if (event) {
      listener(event);
    }
  });
}

/** Calls `listener` with the current unread count, then on every change. */
export function addUnreadCountListener(
  listener: (count: number) => void
): ReplixaSubscription {
  let active = true;
  let last: number | undefined;
  let generation = 0;

  const publish = (count: number) => {
    if (active && count !== last) {
      last = count;
      listener(count);
    }
  };

  // A read that finishes after a newer event must not overwrite it.
  const refresh = () => {
    const started = ++generation;
    getUnreadCount().then(
      (count) => {
        if (started === generation) {
          publish(count);
        }
      },
      () => {}
    );
  };

  const subscription = addEventListener((event) => {
    if (event.type === 'unreadChanged') {
      generation++;
      publish(event.count);
    } else if (event.type === 'ready') {
      // The stored count is restored while the SDK loads.
      refresh();
    }
  });
  refresh();

  return {
    remove() {
      active = false;
      subscription.remove();
    },
  };
}

export const Replixa = {
  configure,
  openChat,
  closeChat,
  identify,
  setCustomData,
  reset,
  getUnreadCount,
  addEventListener,
  addUnreadCountListener,
};

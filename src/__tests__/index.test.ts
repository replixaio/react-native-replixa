import * as sdk from '../index';

type Handler = (event: unknown) => void;

const mockHandlers = new Set<Handler>();
const mockMethod = () => jest.fn<Promise<unknown>, unknown[]>();
const mockNative = {
  configure: mockMethod(),
  openChat: mockMethod(),
  closeChat: mockMethod(),
  identify: mockMethod(),
  setCustomData: mockMethod(),
  reset: mockMethod(),
  getUnreadCount: mockMethod(),
  onEvent: jest.fn((handler: Handler) => {
    mockHandlers.add(handler);
    return { remove: () => mockHandlers.delete(handler) };
  }),
};
const mockI18n = { isRTL: false };
let mockLinked = true;

jest.mock('react-native', () => ({
  get I18nManager() {
    return mockI18n;
  },
  TurboModuleRegistry: { get: () => null },
}));
jest.mock('../NativeReplixa', () => ({
  __esModule: true,
  get default() {
    return mockLinked ? mockNative : null;
  },
}));

const emit = (event: unknown) => mockHandlers.forEach((h) => h(event));
const flush = () =>
  new Promise<void>((resolve) => {
    setImmediate(() => resolve());
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockHandlers.clear();
  mockLinked = true;
  mockI18n.isRTL = false;
  for (const fn of Object.values(mockNative)) {
    if (fn !== mockNative.onEvent) {
      (fn as ReturnType<typeof mockMethod>).mockResolvedValue(undefined);
    }
  }
  mockNative.getUnreadCount.mockResolvedValue(0);
});

describe('configure', () => {
  it('sends only the options that were given', async () => {
    await sdk.configure('wk_0123456789abcdef', {
      locale: 'ar',
      colorScheme: 'dark',
    });
    expect(mockNative.configure).toHaveBeenCalledWith('wk_0123456789abcdef', {
      locale: 'ar',
      colorScheme: 'dark',
    });
  });

  it('rejects unknown enum values before reaching native code', async () => {
    await expect(
      sdk.configure('wk_0123456789abcdef', { logLevel: 'loud' as any })
    ).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(mockNative.configure).not.toHaveBeenCalled();
  });

  it('turns a native rejection into a ReplixaError', async () => {
    mockNative.configure.mockRejectedValue({
      code: 'INVALID_WEBSITE_ID',
      message: 'bad key',
    });
    const error = await sdk.configure('nope').catch((e) => e);
    expect(error).toBeInstanceOf(sdk.ReplixaError);
    expect(error).toMatchObject({ code: 'INVALID_WEBSITE_ID' });
  });
});

describe('openChat', () => {
  it('defaults to fullScreen', async () => {
    await sdk.openChat();
    expect(mockNative.openChat).toHaveBeenCalledWith('fullScreen', false);
  });

  it.each(['sheet', 'push'] as const)('passes %s and RTL', async (mode) => {
    mockI18n.isRTL = true;
    await sdk.openChat({ presentation: mode });
    expect(mockNative.openChat).toHaveBeenCalledWith(mode, true);
  });

  it('rejects an unknown presentation', async () => {
    await expect(
      sdk.openChat({ presentation: 'popup' as any })
    ).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(mockNative.openChat).not.toHaveBeenCalled();
  });

  it('closes', async () => {
    await sdk.closeChat();
    expect(mockNative.closeChat).toHaveBeenCalled();
  });
});

describe('identify', () => {
  it('forwards the signed user and returns the result', async () => {
    mockNative.identify.mockResolvedValue({ verified: true });
    const user = {
      userId: 'u1',
      email: 'jane@example.com',
      signature: 'a'.repeat(64),
      signatureTs: 1798700000,
    };
    await expect(sdk.identify(user)).resolves.toEqual({ verified: true });
    expect(mockNative.identify).toHaveBeenCalledWith(user);
  });

  it('refuses a non-integer timestamp and a non-string field', async () => {
    await expect(sdk.identify({ signatureTs: 1.5 })).rejects.toMatchObject({
      code: 'INVALID_ARGUMENT',
    });
    await expect(sdk.identify({ userId: 7 as any })).rejects.toMatchObject({
      code: 'INVALID_ARGUMENT',
    });
    expect(mockNative.identify).not.toHaveBeenCalled();
  });

  it('keeps server error details', async () => {
    mockNative.identify.mockRejectedValue({
      code: 'SERVER',
      message: 'slow down',
      userInfo: { status: 429, apiCode: 'RATE_LIMITED', requestId: 'r1' },
    });
    await expect(sdk.identify({})).rejects.toMatchObject({
      code: 'SERVER',
      details: { status: 429, apiCode: 'RATE_LIMITED', requestId: 'r1' },
    });
  });
});

it('setCustomData drops values the SDKs do not accept', async () => {
  await sdk.setCustomData({
    plan: 'pro',
    seats: 3,
    trial: false,
    bad: Number.NaN,
    nested: {} as any,
  });
  expect(mockNative.setCustomData).toHaveBeenCalledWith({
    plan: 'pro',
    seats: 3,
    trial: false,
  });
});

it('reset reaches native code', async () => {
  await sdk.reset();
  expect(mockNative.reset).toHaveBeenCalled();
});

describe('events', () => {
  it('delivers parsed events until removed', () => {
    const listener = jest.fn();
    const subscription = sdk.addEventListener(listener);
    emit({ type: 'ready' });
    emit({ type: 'somethingNew' });
    emit({ type: 'error', error: { code: 'NETWORK', message: 'offline' } });
    emit({
      type: 'messageReceived',
      message: { text: 'Hi', hasAttachments: false, createdAt: '2026-12-31' },
    });
    subscription.remove();
    emit({ type: 'chatOpened' });

    expect(listener.mock.calls.map(([e]) => e.type)).toEqual([
      'ready',
      'error',
      'messageReceived',
    ]);
    expect(listener.mock.calls[1][0].error).toBeInstanceOf(sdk.ReplixaError);
  });

  it('reports the unread count, then changes without repeats', async () => {
    mockNative.getUnreadCount.mockResolvedValue(2);
    const listener = jest.fn();
    const subscription = sdk.addUnreadCountListener(listener);
    await flush();
    emit({ type: 'unreadChanged', count: 2 });
    emit({ type: 'unreadChanged', count: 3 });
    subscription.remove();
    emit({ type: 'unreadChanged', count: 4 });
    expect(listener.mock.calls).toEqual([[2], [3]]);
  });

  it('does not let a slow first read overwrite a newer event', async () => {
    let finish: (count: number) => void = () => {};
    mockNative.getUnreadCount.mockReturnValue(
      new Promise<number>((resolve) => {
        finish = resolve;
      })
    );
    const listener = jest.fn();
    sdk.addUnreadCountListener(listener);
    emit({ type: 'unreadChanged', count: 5 });
    finish(0);
    await flush();
    expect(listener.mock.calls).toEqual([[5]]);
  });

  it('reads the count again when the SDK becomes ready', async () => {
    const listener = jest.fn();
    sdk.addUnreadCountListener(listener);
    await flush();
    mockNative.getUnreadCount.mockResolvedValue(4);
    emit({ type: 'ready' });
    await flush();
    expect(listener.mock.calls).toEqual([[0], [4]]);
  });
});

it('reports a missing native module as NOT_LINKED', async () => {
  mockLinked = false;
  await expect(sdk.openChat()).rejects.toMatchObject({ code: 'NOT_LINKED' });
  expect(() => sdk.addEventListener(() => {})).toThrow(sdk.ReplixaError);
});

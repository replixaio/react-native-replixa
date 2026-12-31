import { toReplixaError, type ReplixaError } from './errors';
import type { ReplixaMessagePreview } from './types';

export type ReplixaEvent =
  | { type: 'ready' }
  | { type: 'chatOpened' }
  | { type: 'chatClosed' }
  | { type: 'messageReceived'; message: ReplixaMessagePreview }
  | { type: 'unreadChanged'; count: number }
  | { type: 'error'; error: ReplixaError };

/** Validates a native event. Unknown or malformed events become `undefined`. */
export function parseEvent(raw: unknown): ReplixaEvent | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const event = raw as Record<string, any>;
  switch (event.type) {
    case 'ready':
    case 'chatOpened':
    case 'chatClosed':
      return { type: event.type };
    case 'messageReceived': {
      const message = event.message;
      if (typeof message?.text !== 'string') {
        return undefined;
      }
      return {
        type: 'messageReceived',
        message: {
          senderName:
            typeof message.senderName === 'string'
              ? message.senderName
              : undefined,
          text: message.text,
          hasAttachments: message.hasAttachments === true,
          createdAt: String(message.createdAt ?? ''),
        },
      };
    }
    case 'unreadChanged':
      return typeof event.count === 'number'
        ? { type: 'unreadChanged', count: event.count }
        : undefined;
    case 'error':
      return { type: 'error', error: toReplixaError(event.error) };
    default:
      return undefined;
  }
}

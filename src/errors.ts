export type ReplixaErrorCode =
  /** The native module is not in the app binary (Expo Go, or not rebuilt). */
  | 'NOT_LINKED'
  | 'NOT_CONFIGURED'
  | 'INVALID_WEBSITE_ID'
  | 'INVALID_API_URL'
  | 'INVALID_ARGUMENT'
  | 'NETWORK'
  | 'SERVER'
  | 'VERIFICATION_REQUIRED'
  | 'MESSAGE_FAILED'
  | 'SESSION_ENDED'
  | 'PRESENTATION_FAILED'
  | 'UNKNOWN';

const CODES: readonly string[] = [
  'NOT_LINKED',
  'NOT_CONFIGURED',
  'INVALID_WEBSITE_ID',
  'INVALID_API_URL',
  'INVALID_ARGUMENT',
  'NETWORK',
  'SERVER',
  'VERIFICATION_REQUIRED',
  'MESSAGE_FAILED',
  'SESSION_ENDED',
  'PRESENTATION_FAILED',
  'UNKNOWN',
] satisfies ReplixaErrorCode[];

export interface ReplixaErrorDetails {
  /** HTTP status of a `SERVER` error. */
  status?: number;
  /** Replixa API error code, for example `RATE_LIMITED`. */
  apiCode?: string;
  /** Android only: quote it to support. */
  requestId?: string;
  /** Why a session ended or a bot check failed. */
  reason?: string;
}

export class ReplixaError extends Error {
  readonly code: ReplixaErrorCode;
  readonly details: ReplixaErrorDetails;

  constructor(
    code: ReplixaErrorCode,
    message: string,
    details: ReplixaErrorDetails = {}
  ) {
    super(message);
    this.name = 'ReplixaError';
    this.code = code;
    this.details = details;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function pickDetails(source: unknown): ReplixaErrorDetails {
  const details: ReplixaErrorDetails = {};
  if (!isRecord(source)) {
    return details;
  }
  if (typeof source.status === 'number') {
    details.status = source.status;
  }
  for (const key of ['apiCode', 'requestId', 'reason'] as const) {
    const value = source[key];
    if (typeof value === 'string') {
      details[key] = value;
    }
  }
  return details;
}

/** Turns a native rejection or a native error event into a `ReplixaError`. */
export function toReplixaError(value: unknown): ReplixaError {
  if (value instanceof ReplixaError) {
    return value;
  }
  const source = isRecord(value) ? value : {};
  const code =
    typeof source.code === 'string' && CODES.includes(source.code)
      ? (source.code as ReplixaErrorCode)
      : 'UNKNOWN';
  const message =
    typeof source.message === 'string' ? source.message : 'Replixa error';
  // Rejections carry the details in `userInfo`, events carry them inline.
  return new ReplixaError(
    code,
    message,
    pickDetails(isRecord(source.userInfo) ? source.userInfo : source)
  );
}

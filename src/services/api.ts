import {
  isProOnly,
  meteredActions,
  type LimitCode,
  type MeteredAction,
  type UsageSnapshot,
} from '../types/plans';
import { getAccountId } from '../lib/accountScope';
import { sessionHeader } from '../lib/sessionHeader';
import {
  applyUsage,
  formatResetIn,
  getAccountState,
  getLicenseKey,
} from '../utils/account';

export class HookLabApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** Set on 429 responses: why the request was turned away. */
    public readonly code?: LimitCode,
  ) {
    super(message);
    this.name = 'HookLabApiError';
  }
}

const actionNouns: Record<MeteredAction, string> = {
  generate: 'cuts',
  rewrite: 'rewrites',
  expand: 'scripts and outlines',
  ideas: 'idea sets',
  ask: 'questions',
  voice: 'voice updates',
  plan: 'weekly plans',
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isScore = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const parseErrorMessage = (value: unknown): string | null => {
  if (!isRecord(value)) {
    return null;
  }

  const error = value.error;

  return typeof error === 'string' && error.trim().length > 0 ? error : null;
};

export const readJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    throw new HookLabApiError("Couldn't read the reply. Try again.", 500);
  }
};

const isUsageSnapshot = (value: unknown): value is UsageSnapshot =>
  isRecord(value) &&
  meteredActions.includes(value.action as MeteredAction) &&
  (value.plan === 'free' || value.plan === 'pro') &&
  isScore(value.used) &&
  isScore(value.limit) &&
  isScore(value.resetAt);

export const readUsageHeader = (response: Response): UsageSnapshot | null => {
  try {
    const usage: unknown = JSON.parse(
      response.headers.get('X-HookLab-Usage') ?? 'null',
    );
    return isUsageSnapshot(usage) ? usage : null;
  } catch {
    return null;
  }
};

export const postJson = async (
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> => {
  const licenseKey = getLicenseKey();

  try {
    return await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(licenseKey ? { 'X-HookLab-License': licenseKey } : {}),
        ...(await sessionHeader()),
        ...headers,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new HookLabApiError(
      "Couldn't reach HookLab. Check your connection and try again.",
      0,
    );
  }
};

export const throwApiError = (status: number, payload: unknown): never => {
  if (status === 503) {
    throw new HookLabApiError(
      "We couldn't check your allowance. Please try again shortly.",
      status,
    );
  }

  if (status === 401) {
    throw new HookLabApiError(
      'Your session ended. Sign in again to continue.',
      status,
    );
  }

  if (isRecord(payload) && payload.code === 'pro_only') {
    const add = getAccountState().status?.billingOpen
      ? 'Get Pro or add your Pro key'
      : 'Add your Pro key';
    throw new HookLabApiError(
      `This is a Pro feature. ${add} ${getAccountId() ? 'in Settings' : 'on the You page'} to use it.`,
      status,
      'pro_only',
    );
  }

  if (status === 429) {
    const code = isRecord(payload) ? payload.code : undefined;
    const usage = isRecord(payload) ? payload.usage : undefined;

    if (code === 'daily_limit' && isUsageSnapshot(usage)) {
      applyUsage(usage);
      throw new HookLabApiError(
        `You've used today's ${usage.limit} ${usage.plan === 'pro' ? '' : 'free '}${actionNouns[usage.action]}. They reset in ${formatResetIn(usage.resetAt)}.${
          usage.plan === 'free' && !isProOnly(usage.action)
            ? ' Everything you already made still works.'
            : ''
        }`,
        status,
        'daily_limit',
      );
    }

    if (code === 'shared_network') {
      throw new HookLabApiError(
        'Many people on your network used HookLab today. Try mobile data, or come back tomorrow.',
        status,
        'shared_network',
      );
    }

    if (code === 'slow_down') {
      throw new HookLabApiError(
        'That was fast. Wait a few seconds and try again.',
        status,
        'slow_down',
      );
    }

    throw new HookLabApiError(
      'HookLab is at its AI limit right now. Try again in a few minutes.',
      status,
      'busy',
    );
  }

  if (status === 400) {
    throw new HookLabApiError(
      parseErrorMessage(payload) ?? 'Check the input and try again.',
      status,
    );
  }

  throw new HookLabApiError(
    'Something went wrong on our end. Try again.',
    status,
  );
};

/** One metered request. Usage is applied only when it succeeded, like the charge. */
export const postMetered = async <T>(
  path: string,
  body: unknown,
  isValid: (value: unknown) => value is T,
): Promise<T> => {
  const response = await postJson(path, body);
  const payload = await readJson(response);
  if (!response.ok) throwApiError(response.status, payload);
  if (!isValid(payload)) {
    throw new HookLabApiError(
      'Something went wrong on our end. Try again.',
      500,
    );
  }
  const usage = readUsageHeader(response);
  if (usage) applyUsage(usage);
  return payload;
};

/** A message that is safe to show, whatever was thrown. */
export const errorMessage = (error: unknown): string =>
  error instanceof HookLabApiError
    ? error.message
    : 'Something went wrong on our end. Try again.';

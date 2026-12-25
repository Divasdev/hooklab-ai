import {
  createHash,
  createPublicKey,
  verify,
  type JsonWebKey,
} from 'node:crypto';
import type { IncomingMessage } from 'node:http';

/**
 * Who is signed in, checked on the server. The browser sends its Supabase access
 * token; an id it names itself is never used.
 *
 * Projects with signing keys (ES256, RS256) publish the public half, so a token
 * is checked here without a request each time. Older projects sign with a shared
 * secret, which must not leave Supabase: those tokens are checked by asking the
 * project's sign-in service. So is a token whose key isn't published yet.
 * https://supabase.com/docs/guides/auth/jwts (read on 2026-12-25)
 */
type Env = Record<string, string | undefined>;

export type SessionCheck =
  | { ok: true; userId: string }
  | {
      ok: false;
      reason:
        /** No token was sent: a guest. */
        | 'none'
        /** Forged, expired, signed out, or from another project. */
        | 'invalid'
        /** The sign-in service didn't answer. */
        | 'unreachable';
    };

interface AccountService {
  url: string;
  key: string;
}

export const getAccountService = (env: Env): AccountService | null => {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  return url && key && /^https?:\/\//.test(url) ? { url, key } : null;
};

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const timeoutMs = 3000;
/** Supabase asks not to keep its keys longer than this. */
const keysLastMs = 10 * 60_000;
const answersLastMs = 60_000;
const refused: SessionCheck = { ok: false, reason: 'invalid' };
const unreachable: SessionCheck = { ok: false, reason: 'unreachable' };

const readToken = (request: IncomingMessage): string | null => {
  const header = request.headers.authorization ?? '';
  return /^Bearer ([\w-]+\.[\w-]+\.[\w-]*)$/.exec(header)?.[1] ?? null;
};

const decode = (part: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(part, 'base64url').toString('utf8'),
    );
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

type PublishedKey = JsonWebKey & { kid?: string; alg?: string };
const publishedKeys = new Map<string, { keys: PublishedKey[]; at: number }>();

const findKey = async (
  { url }: AccountService,
  kid: unknown,
  now: number,
): Promise<PublishedKey | null> => {
  const known = publishedKeys.get(url);
  const find = (keys: PublishedKey[]) =>
    keys.find((key) => typeof kid === 'string' && key.kid === kid) ?? null;
  if (known && now - known.at < keysLastMs) return find(known.keys);

  const response = await fetch(`${url}/auth/v1/.well-known/jwks.json`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Keys: ${response.status}`);
  const { keys } = (await response.json()) as { keys?: PublishedKey[] };
  const list = Array.isArray(keys) ? keys : [];
  publishedKeys.set(url, { keys: list, at: now });
  return find(list);
};

/** The key decides how a token is checked, never the token's own header. */
const isSignedBy = (
  key: PublishedKey,
  alg: unknown,
  token: string,
): boolean => {
  const end = token.lastIndexOf('.');
  const kind = key.kty === 'EC' ? 'ES256' : key.kty === 'RSA' ? 'RS256' : null;
  if (!kind || alg !== kind || (key.alg && key.alg !== kind)) return false;
  try {
    return verify(
      'sha256',
      Buffer.from(token.slice(0, end)),
      {
        key: createPublicKey({ key, format: 'jwk' }),
        ...(kind === 'ES256' ? { dsaEncoding: 'ieee-p1363' as const } : {}),
      },
      Buffer.from(token.slice(end + 1), 'base64url'),
    );
  } catch {
    return false;
  }
};

const answers = new Map<string, { userId: string; until: number }>();

/** Knows about sign-outs too, which a signature can't tell. */
const askService = async (
  service: AccountService,
  token: string,
  sub: string,
): Promise<SessionCheck> => {
  const response = await fetch(`${service.url}/auth/v1/user`, {
    headers: { apikey: service.key, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status >= 500 || response.status === 429) return unreachable;
  if (!response.ok) return refused;
  const user = (await response.json()) as { id?: unknown };
  return user.id === sub ? { ok: true, userId: sub } : refused;
};

/**
 * With `strict` the sign-in service is always asked, so a session that was
 * signed out a minute ago can't start or cancel a subscription.
 */
export const checkSession = async (
  request: IncomingMessage,
  {
    env = process.env,
    now = Date.now(),
    strict = false,
  }: { env?: Env; now?: number; strict?: boolean } = {},
): Promise<SessionCheck> => {
  if (!request.headers.authorization) return { ok: false, reason: 'none' };
  const service = getAccountService(env);
  // Without accounts on this site there is nobody to be signed in as.
  if (!service) return { ok: false, reason: 'none' };
  const token = readToken(request);
  if (!token || token.length > 8000) return refused;

  const [head, body] = token.split('.');
  const header = decode(head);
  const claims = decode(body);
  const { sub, exp, nbf, iss, role } = claims ?? {};
  if (
    !header ||
    typeof sub !== 'string' ||
    !uuid.test(sub) ||
    typeof exp !== 'number' ||
    exp * 1000 <= now ||
    (typeof nbf === 'number' && nbf * 1000 > now + 60_000) ||
    role !== 'authenticated'
  ) {
    return refused;
  }

  try {
    if (strict) return await askService(service, token, sub);
    if (header.alg === 'ES256' || header.alg === 'RS256') {
      const key = await findKey(service, header.kid, now);
      if (key) {
        return isSignedBy(key, header.alg, token) &&
          iss === `${service.url}/auth/v1`
          ? { ok: true, userId: sub }
          : refused;
      }
    }
    const id = createHash('sha256').update(token).digest('hex');
    const known = answers.get(id);
    if (known && known.until > now) return { ok: true, userId: known.userId };
    const answer = await askService(service, token, sub);
    if (answer.ok) {
      if (answers.size > 1000) answers.clear();
      const until = Math.min(exp * 1000, now + answersLastMs);
      answers.set(id, { userId: sub, until });
    }
    return answer;
  } catch {
    return unreachable;
  }
};

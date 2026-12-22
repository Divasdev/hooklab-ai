const setting = (value: string | undefined): string => value?.trim() ?? '';

/** A secret or service-role key would let anyone past every access rule. */
const isPrivilegedKey = (key: string): boolean => {
  if (key.startsWith('sb_secret_')) return true;
  try {
    const claims = JSON.parse(
      atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')),
    ) as { role?: unknown };
    return claims.role === 'service_role';
  } catch {
    return false;
  }
};

export interface SupabaseConfig {
  url: string;
  key: string;
  /** What is wrong, in words for whoever is setting the site up. */
  problem: string | null;
}

export const readSupabaseConfig = (
  rawUrl: string | undefined,
  rawKey: string | undefined,
): SupabaseConfig => {
  const url = setting(rawUrl).replace(/\/+$/, '');
  const key = setting(rawKey);
  const invalid = (problem: string): SupabaseConfig => ({
    url: '',
    key: '',
    problem,
  });

  if (!url || !key) {
    return invalid(
      'VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are not both set.',
    );
  }
  if (
    !/^https:\/\/[^/]+$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)
  ) {
    return invalid(
      'VITE_SUPABASE_URL must be the project address, such as https://abc.supabase.co.',
    );
  }
  if (isPrivilegedKey(key)) {
    return invalid(
      'VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Replace it with the publishable key, and rotate the secret key.',
    );
  }
  return { url, key, problem: null };
};

/** Accounts are optional: without these settings HookLab runs for guests only. */
export const supabaseConfig = readSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const accountsAvailable = supabaseConfig.problem === null;
